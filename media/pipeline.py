"""Reel → transcript + stills.

    fetch      yt-dlp (Instagram link) or a plain download (signed link to an uploaded video)
    stills     ffmpeg decodes key frames only (cheap), then we keep the sharpest distinct ones
    transcript faster-whisper on CPU, reading the audio straight out of the video file

Stills and transcription run at the same time: ffmpeg is a separate process, and Whisper
releases the GIL while it computes.
"""

from __future__ import annotations

import glob
import io
import logging
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from urllib.parse import urlparse

import numpy as np
from PIL import Image

log = logging.getLogger("media")

MAX_DURATION = int(os.environ.get("MAX_DURATION_SEC", "300"))
MAX_BYTES = int(os.environ.get("MAX_VIDEO_MB", "150")) << 20
STILLS = 6
STILL_WIDTH = 640
REEL_HOSTS = {"instagram.com", "www.instagram.com", "m.instagram.com"}


class MediaError(Exception):
    """A final, explainable failure: unavailable | too_long | bad_request."""

    def __init__(self, code: str, detail: str = ""):
        super().__init__(detail or code)
        self.code = code
        self.detail = detail


@dataclass
class Still:
    jpeg: bytes
    width: int
    height: int


@dataclass
class Result:
    caption: str = ""
    author: str = ""
    transcript: str = ""
    language: str = ""
    duration: float = 0.0
    stills: list[Still] = field(default_factory=list)


# ---- Sources ----


def check_reel_url(url: str) -> str:
    u = urlparse(url)
    if u.scheme != "https" or (u.hostname or "").lower() not in REEL_HOSTS:
        raise MediaError("bad_request", "only https Instagram links are accepted")
    return url


def check_video_url(url: str) -> str:
    """Uploaded videos come from our own bucket as signed R2 links; nothing else is fetched."""
    u = urlparse(url)
    allowed = os.environ.get("VIDEO_HOST_SUFFIX", ".r2.cloudflarestorage.com")
    if u.scheme != "https" or not (u.hostname or "").endswith(allowed):
        raise MediaError("bad_request", "video links must point at the upload bucket")
    return url


def fetch_reel(url: str, workdir: str) -> tuple[str, dict]:
    import yt_dlp  # heavy import, only needed here

    opts = {
        # Small is plenty for 640px stills and speech; keep audio.
        "format": "bv*[height<=720]+ba/b[height<=720]/bv*+ba/b",
        "merge_output_format": "mp4",
        "outtmpl": os.path.join(workdir, "src.%(ext)s"),
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "max_filesize": MAX_BYTES,
        "socket_timeout": 20,
        "retries": 2,
        "match_filter": yt_dlp.utils.match_filter_func(f"duration <=? {MAX_DURATION}"),
    }
    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=True) or {}
    except yt_dlp.utils.DownloadError as e:
        raise MediaError("unavailable", _short(str(e))) from None
    if (info.get("duration") or 0) > MAX_DURATION:
        raise MediaError("too_long")
    files = [f for f in glob.glob(os.path.join(workdir, "src.*")) if not f.endswith((".part", ".ytdl"))]
    if not files:
        raise MediaError("unavailable", "no video in that post")
    return files[0], info


def fetch_video(url: str, workdir: str) -> str:
    path = os.path.join(workdir, "upload")
    req = urllib.request.Request(url, headers={"User-Agent": "potatoes-media"})
    with urllib.request.urlopen(req, timeout=30) as res, open(path, "wb") as out:
        total = 0
        while chunk := res.read(1 << 20):
            total += len(chunk)
            if total > MAX_BYTES:
                raise MediaError("too_long", "video file too large")
            out.write(chunk)
    return path


def probe_duration(path: str) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
        capture_output=True, text=True, timeout=30,
    )
    try:
        return float(out.stdout.strip())
    except ValueError:
        raise MediaError("unavailable", "not a video we can read") from None


# ---- Stills ----


def decode_keyframes(path: str, outdir: str) -> list[str]:
    """Key frames only: no full decode of every frame, so this is fast even on long videos."""
    os.makedirs(outdir, exist_ok=True)
    pattern = os.path.join(outdir, "k%04d.jpg")
    cmd = [
        "ffmpeg", "-nostdin", "-v", "error", "-skip_frame", "nokey", "-i", path,
        "-map", "0:v:0", "-vf", f"scale={STILL_WIDTH}:-2", "-fps_mode", "vfr", "-q:v", "3",
        "-frames:v", "400", pattern,
    ]
    subprocess.run(cmd, check=False, capture_output=True, timeout=120)
    frames = sorted(glob.glob(os.path.join(outdir, "k*.jpg")))
    if len(frames) >= STILLS:
        return frames
    # Few key frames (unusual encodes): sample ~2 frames a second instead.
    cmd = [
        "ffmpeg", "-nostdin", "-v", "error", "-i", path, "-map", "0:v:0",
        "-vf", f"fps=2,scale={STILL_WIDTH}:-2", "-q:v", "3", "-frames:v", "400",
        os.path.join(outdir, "s%04d.jpg"),
    ]
    subprocess.run(cmd, check=False, capture_output=True, timeout=180)
    return sorted(glob.glob(os.path.join(outdir, "*.jpg")))


def _gray(img: Image.Image, width: int = 160) -> np.ndarray:
    h = max(1, img.height * width // img.width)
    return np.asarray(img.convert("L").resize((width, h), Image.BILINEAR), dtype=np.float32)


def sharpness(g: np.ndarray) -> float:
    """Variance of the Laplacian: blurry frames (mid-motion, transitions) score low."""
    lap = -4 * g[1:-1, 1:-1] + g[:-2, 1:-1] + g[2:, 1:-1] + g[1:-1, :-2] + g[1:-1, 2:]
    return float(lap.var())


def dhash(g: np.ndarray) -> int:
    small = np.asarray(Image.fromarray(g.astype(np.uint8)).resize((9, 8), Image.BILINEAR), dtype=np.int16)
    bits = (small[:, 1:] > small[:, :-1]).flatten()
    return int(np.packbits(bits).view(">u8")[0])


def choose_stills(paths: list[str], k: int = STILLS) -> list[Still]:
    """Split the video into k stretches and take the sharpest usable frame from each, skipping
    near-duplicates. Keeps time order, so the last still tends to be the finished dish."""
    scored = []
    for p in paths:
        with Image.open(p) as img:
            g = _gray(img)
            mean = float(g.mean())
            if mean < 25 or mean > 235 or g.std() < 12:  # black/white/flat frames
                continue
            scored.append((p, sharpness(g), dhash(g), img.size))
    if not scored:
        return []

    picked: list[tuple[str, int, tuple[int, int]]] = []
    n = len(scored)
    for i in range(min(k, n)):
        segment = scored[i * n // min(k, n): (i + 1) * n // min(k, n)]
        for cand in sorted(segment, key=lambda c: c[1], reverse=True):
            if all(bin(cand[2] ^ h).count("1") > 8 for _, h, _ in picked):
                picked.append((cand[0], cand[2], cand[3]))
                break
    out = []
    for p, _, (w, h) in picked:
        with open(p, "rb") as f:
            out.append(Still(f.read(), w, h))
    return out


# ---- Speech ----

_model = None
_model_lock = threading.Lock()
# One transcription at a time: Whisper already uses every core.
_whisper_slot = threading.Semaphore(1)


def whisper():
    global _model
    with _model_lock:
        if _model is None:
            from faster_whisper import WhisperModel

            _model = WhisperModel(
                os.environ.get("WHISPER_MODEL", "small"),
                device="cpu",
                compute_type="int8",
                cpu_threads=os.cpu_count() or 2,
                download_root=os.environ.get("WHISPER_DIR"),
            )
        return _model


# Noisy or fast Hindi speech makes Whisper redo each stretch several times. Past this many
# seconds, go with what we have: the caption and stills carry the rest.
SPEECH_BUDGET = 90

_STUCK = re.compile(r"(\S+)(?:\s+\1){4,}")  # the same word five times in a row


def join_speech(texts, budget: float = SPEECH_BUDGET, clock=time.monotonic) -> str:
    """Joins segments as Whisper produces them, minus the ones where it got stuck on a word."""
    deadline = clock() + budget
    kept = []
    for text in texts:
        text = text.strip()
        if text and not _STUCK.search(text):
            kept.append(text)
        if clock() > deadline:
            log.warning("transcript cut short after %.0fs", budget)
            break
    return " ".join(kept)


def transcribe(path: str) -> tuple[str, str]:
    with _whisper_slot:
        try:
            segments, info = whisper().transcribe(
                path,
                beam_size=1,  # greedy: several times faster on CPU, fine for recipe speech
                vad_filter=True,  # skip music-only stretches (and Whisper's made-up text there)
                condition_on_previous_text=False,  # stops repetition loops over background music
            )
            return join_speech(s.text for s in segments), info.language or ""
        except Exception as e:  # no audio stream, unreadable audio: carry on without speech
            log.warning("no transcript: %s: %s", type(e).__name__, _short(str(e)))
            return "", ""


# ---- Job ----


_HANDLE = re.compile(r"^[A-Za-z0-9._]{1,30}$")


def instagram_handle(info: dict) -> str:
    """The creator's @username (yt-dlp's `channel`), never their display name; "" if unknown."""
    for key in ("channel", "uploader_id"):
        value = str(info.get(key) or "").strip().lstrip("@")
        if _HANDLE.match(value) and not value.isdigit():
            return value
    return ""


def process(reel_url: str | None, video_url: str | None) -> Result:
    started = time.monotonic()
    workdir = tempfile.mkdtemp(prefix="reel-")
    try:
        res = Result()
        if reel_url:
            path, info = fetch_reel(check_reel_url(reel_url), workdir)
            res.caption = (info.get("description") or "").strip()
            res.author = instagram_handle(info)
        elif video_url:
            path = fetch_video(check_video_url(video_url), workdir)
        else:
            raise MediaError("bad_request", "send reelUrl or videoUrl")
        fetched = time.monotonic()

        res.duration = probe_duration(path)
        if res.duration > MAX_DURATION:
            raise MediaError("too_long")

        with ThreadPoolExecutor(max_workers=1) as pool:
            frames = pool.submit(decode_keyframes, path, os.path.join(workdir, "frames"))
            res.transcript, res.language = transcribe(path)
            res.stills = choose_stills(frames.result())

        log.info(
            "processed %.0fs video: fetch %.1fs, total %.1fs, %d words, %d stills",
            res.duration, fetched - started, time.monotonic() - started,
            len(res.transcript.split()), len(res.stills),
        )
        return res
    finally:
        shutil.rmtree(workdir, ignore_errors=True)  # the video is never kept


def _short(s: str, n: int = 300) -> str:
    s = " ".join(s.split())
    return s if len(s) <= n else s[: n - 1] + "…"
