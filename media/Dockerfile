FROM python:3.12-slim

# ffmpeg: merging reel streams and pulling stills.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Bake the Whisper model into the image so a fresh container doesn't download it.
ARG WHISPER_MODEL=small
ENV WHISPER_MODEL=${WHISPER_MODEL} WHISPER_DIR=/models PYTHONUNBUFFERED=1
RUN python -c "import os; from faster_whisper import WhisperModel; WhisperModel(os.environ['WHISPER_MODEL'], device='cpu', compute_type='int8', download_root='/models')"

# Fail the build if this mix of versions can't read audio; at runtime that would look like silent reels.
RUN ffmpeg -v error -f lavfi -i sine=d=1 -c:a aac /tmp/tone.m4a \
 && python -c "from faster_whisper.audio import decode_audio; assert len(decode_audio('/tmp/tone.m4a')) > 8000" \
 && rm /tmp/tone.m4a

# The model is in the image now: never go back to Hugging Face at runtime.
ENV HF_HUB_OFFLINE=1

COPY *.py .
RUN useradd --system --uid 10001 media && chown -R media /app /models
USER media

EXPOSE 8080
CMD ["python", "app.py"]
