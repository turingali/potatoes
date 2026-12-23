# Potatoes media service

Turns a cooking video into text and pictures for the recipe importer in `../backend`. It does no
recipe work itself and is only reachable on Railway's private network.

`POST /extract` with `Authorization: Bearer $MEDIA_TOKEN` and either `{"reelUrl": "https://www.instagram.com/reel/…/"}`
or `{"videoUrl": "<signed R2 link>"}` returns:

```json
{ "caption": "…", "author": "…", "durationSec": 74.2, "language": "en",
  "transcript": "…", "frames": [{ "jpeg": "<base64>", "width": 720, "height": 1280 }] }
```

Errors are JSON `{"code": …}`: `unavailable` and `too_long` (422), `bad_request` (400), `unauthorized` (401), `error` (500).

- Downloads with yt-dlp (720p at most, 5 minutes at most). Only instagram.com and R2 links are fetched.
- Transcribes with faster-whisper (`small`, int8, CPU), baked into the image, one at a time.
- Picks up to 6 stills from keyframes: sharp, not near-duplicates (dHash), not blank, spread over the video.
- `GET /health` is 503 until the Whisper model has loaded.

| Env var | Default |
|---|---|
| `MEDIA_TOKEN` | Required. Same value as on the `api` service |
| `PORT` | `8080` |
| `MAX_JOBS` | `2` videos at a time |
| `MAX_DURATION_SEC` | `300` |
| `WHISPER_MODEL` | `small` (set at build time; baked into the image) |

## Run locally

```bash
docker build -t potatoes-media . && docker run -p 8080:8080 -e MEDIA_TOKEN=dev potatoes-media
python -m unittest -v   # needs ffmpeg, numpy and pillow
```

## Railway

New service from this repo, root directory `media`; it builds the Dockerfile (`railway.json`). Set
`MEDIA_TOKEN`. On `api`, set `MEDIA_URL=http://<service>.railway.internal:8080` and the same `MEDIA_TOKEN`.
Instagram often blocks downloads from datacenter IPs; when it does, imports fail with `fetch_failed` and
the app offers to upload the video instead.
