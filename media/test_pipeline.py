"""Run: python -m unittest -v  (needs numpy, pillow and ffmpeg; not yt-dlp or Whisper)."""

import os
import subprocess
import tempfile
import unittest

import numpy as np
from PIL import Image, ImageFilter

import pipeline


def write_jpeg(path, img):
    img.save(path, "JPEG", quality=90)


def pattern(seed, w=640, h=1136):
    rng = np.random.default_rng(seed)
    return Image.fromarray(rng.integers(0, 255, (h // 8, w // 8, 3), dtype=np.uint8)).resize((w, h), Image.NEAREST)


class UrlChecks(unittest.TestCase):
    def test_reel_links(self):
        pipeline.check_reel_url("https://www.instagram.com/reel/abc12345/")
        for bad in ["http://www.instagram.com/reel/a/", "https://instagram.com.evil.example/reel/a/",
                    "file:///etc/passwd", "https://169.254.169.254/"]:
            with self.assertRaises(pipeline.MediaError, msg=bad):
                pipeline.check_reel_url(bad)

    def test_video_links_only_from_the_bucket(self):
        pipeline.check_video_url("https://acct.r2.cloudflarestorage.com/bucket/recipe-uploads/x?X-Amz-Signature=1")
        for bad in ["https://example.com/x.mp4", "http://acct.r2.cloudflarestorage.com/x"]:
            with self.assertRaises(pipeline.MediaError, msg=bad):
                pipeline.check_video_url(bad)


class Speech(unittest.TestCase):
    def test_drops_segments_stuck_on_a_word(self):
        self.assertEqual(pipeline.join_speech([" Add oil. ", "", "बज़ा बज़ा बज़ा बज़ा बज़ा", "Mix, mix, mix well."]),
                         "Add oil. Mix, mix, mix well.")

    def test_stops_at_the_budget_and_keeps_what_it_has(self):
        now = iter([0, 10, 95, 200])
        with self.assertLogs("media", "WARNING"):
            self.assertEqual(pipeline.join_speech(["one", "two", "three"], budget=90, clock=lambda: next(now)), "one two")


class Stills(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()

    def frames(self, imgs):
        paths = []
        for i, img in enumerate(imgs):
            p = os.path.join(self.dir, f"k{i:04d}.jpg")
            write_jpeg(p, img)
            paths.append(p)
        return paths

    def test_prefers_sharp_frames_and_skips_blank_ones(self):
        sharp = pattern(1)
        blurry = sharp.filter(ImageFilter.GaussianBlur(12))
        black = Image.new("RGB", sharp.size)
        paths = self.frames([blurry, sharp, black])
        got = pipeline.choose_stills(paths, k=1)
        self.assertEqual(len(got), 1)
        with open(paths[1], "rb") as f:
            self.assertEqual(got[0].jpeg, f.read())

    def test_skips_near_duplicates_and_keeps_time_order(self):
        a, b = pattern(1), pattern(2)
        paths = self.frames([a, a, a, b, b, b])
        got = pipeline.choose_stills(paths, k=6)
        self.assertEqual(len(got), 2)
        self.assertEqual((got[0].width, got[0].height), (640, 1136))

    def test_keyframes_from_a_real_video(self):
        video = os.path.join(self.dir, "v.mp4")
        subprocess.run(
            ["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=720x1280:rate=30:duration=12",
             "-f", "lavfi", "-i", "sine=frequency=440:duration=12", "-g", "30", "-shortest",
             "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", video],
            check=True,
        )
        self.assertAlmostEqual(pipeline.probe_duration(video), 12, delta=0.5)
        frames = pipeline.decode_keyframes(video, os.path.join(self.dir, "frames"))
        self.assertGreaterEqual(len(frames), 6)
        stills = pipeline.choose_stills(frames)
        self.assertTrue(1 <= len(stills) <= 6)
        self.assertEqual(stills[0].width, 640)


if __name__ == "__main__":
    unittest.main()


class HandleTest(unittest.TestCase):
    def test_prefers_username_over_display_name(self):
        info = {"uploader": "Chef Priya Sharma", "channel": "priyacooks", "uploader_id": "123456"}
        self.assertEqual(pipeline.instagram_handle(info), "priyacooks")

    def test_skips_numeric_ids_and_names(self):
        self.assertEqual(pipeline.instagram_handle({"uploader": "Chef Priya", "uploader_id": "123456"}), "")
        self.assertEqual(pipeline.instagram_handle({"channel": "@the.cook_99"}), "the.cook_99")

