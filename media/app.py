"""HTTP front of the media service. Internal only (Railway private network), token-protected.

    GET  /health   200 once the Whisper model is loaded
    POST /extract  {"reelUrl": "..."} or {"videoUrl": "..."}
                   200 {caption, author, transcript, language, durationSec, frames: [{jpeg, width, height}]}
                   422 {code: unavailable | too_long, detail}   400 {code: bad_request}   500 {code: error}
"""

from __future__ import annotations

import base64
import hmac
import json
import logging
import os
import socket
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pipeline

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("media")

TOKEN = os.environ.get("MEDIA_TOKEN", "").encode()
# Jobs running at once; transcription inside them is serialized anyway.
_jobs = threading.BoundedSemaphore(int(os.environ.get("MAX_JOBS", "2")))
_ready = threading.Event()


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "potatoes-media"

    def do_GET(self):
        if self.path == "/health":
            self._json(200 if _ready.is_set() else 503, {"status": "ok" if _ready.is_set() else "loading"})
        else:
            self._json(404, {"code": "not_found"})

    def do_POST(self):
        if self.path != "/extract":
            return self._json(404, {"code": "not_found"})
        if not TOKEN or not hmac.compare_digest(self.headers.get("Authorization", "").encode(), b"Bearer " + TOKEN):
            return self._json(401, {"code": "unauthorized"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 8192:
                raise ValueError
            body = json.loads(self.rfile.read(length))
            reel_url, video_url = body.get("reelUrl"), body.get("videoUrl")
            if not (isinstance(reel_url, str) or isinstance(video_url, str)):
                raise ValueError
        except (ValueError, json.JSONDecodeError, AttributeError):
            return self._json(400, {"code": "bad_request", "detail": "expected JSON with reelUrl or videoUrl"})

        if not _jobs.acquire(timeout=300):
            return self._json(503, {"code": "busy"})
        try:
            res = pipeline.process(reel_url, video_url)
        except pipeline.MediaError as e:
            status = 400 if e.code == "bad_request" else 422
            return self._json(status, {"code": e.code, "detail": e.detail})
        except Exception:
            log.exception("extract failed")
            return self._json(500, {"code": "error", "detail": "processing failed"})
        finally:
            _jobs.release()

        self._json(200, {
            "caption": res.caption,
            "author": res.author,
            "transcript": res.transcript,
            "language": res.language,
            "durationSec": res.duration,
            "frames": [
                {"jpeg": base64.b64encode(s.jpeg).decode("ascii"), "width": s.width, "height": s.height}
                for s in res.stills
            ],
        })

    def _json(self, status: int, payload: dict):
        data = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, fmt, *args):  # one line per request, without the default noise
        log.info("%s %s", self.command, self.path)


class Server(ThreadingHTTPServer):
    # Railway's private network is IPv6; "::" also accepts IPv4 on Linux (dual-stack).
    address_family = socket.AF_INET6
    daemon_threads = True


def main():
    if not TOKEN:
        raise SystemExit("MEDIA_TOKEN must be set")
    # Load Whisper before reporting healthy, so the first job doesn't pay for it.
    threading.Thread(target=lambda: (pipeline.whisper(), _ready.set()), daemon=True).start()
    port = int(os.environ.get("PORT", "8080"))
    server = Server(("::", port), Handler)
    log.info("listening on :%d", port)
    server.serve_forever()


if __name__ == "__main__":
    main()
