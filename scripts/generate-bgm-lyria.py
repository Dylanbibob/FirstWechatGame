#!/usr/bin/env python3
"""
Lyria BGM Generator for 《灵阵破煞》 (*Lingzhen Posha*)

Generates 3 seamless Guofeng loops (`bgm-hub.mp3`, `bgm-combat.mp3`, `bgm-boss.mp3`)
for `public/assets/audio/` using either:
  1. Gemini API `models/lyria-realtime-exp` (`google-genai` SDK + `GEMINI_API_KEY` or `GOOGLE_API_KEY`), or
  2. Vertex AI `lyria-002` (`GOOGLE_CLOUD_PROJECT` + ADC / `gcloud auth application-default login`).

Audio is crossfade-looped and encoded via `ffmpeg` to 64-96 kbps MP3 (35-45s per loop,
total <= 1,050 KB across all 3 tracks so the WeChat Mini Game main package stays well under 4 MB).

Usage:
  python scripts/generate-bgm-lyria.py
  python scripts/generate-bgm-lyria.py --provider gemini --duration 38 --bitrate 72k
  python scripts/generate-bgm-lyria.py --dry-run
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import wave
from dataclasses import dataclass
from pathlib import Path

MAX_TOTAL_BYTES = 1050 * 1024  # 1,050 KB budget for all 3 BGM MP3s combined


@dataclass(frozen=True)
class TrackSpec:
    mode: str
    filename: str
    bpm: int
    prompt: str
    negative_prompt: str


TRACK_SPECS: tuple[TrackSpec, ...] = (
    TrackSpec(
        mode="hub",
        filename="bgm-hub.mp3",
        bpm=78,
        prompt=(
            "Serene Chinese Guofeng xianxia sanctuary instrumental loop, "
            "delicate guzheng pentatonic arpeggios, airy bamboo dizi flute melody, "
            "warm low bronze temple pad, meditative, seamless calm atmosphere, no vocals"
        ),
        negative_prompt="vocals, singing, speech, harsh distortion, modern EDM drop",
    ),
    TrackSpec(
        mode="combat",
        filename="bgm-combat.mp3",
        bpm=126,
        prompt=(
            "Energetic Chinese Guofeng action battle instrumental loop, "
            "driving taiko and war drums groove, crisp pipa and guzheng ostinato, "
            "heroic erhu and bamboo flute phrasing, D minor pentatonic, seamless loop, no vocals"
        ),
        negative_prompt="vocals, singing, speech, slow ambient, silence",
    ),
    TrackSpec(
        mode="boss",
        filename="bgm-boss.mp3",
        bpm=148,
        prompt=(
            "Intense dark Guofeng xianxia boss battle instrumental loop, "
            "thunderous war drums, urgent pipa tremolo, dramatic brass and erhu tension, "
            "ominous bronze bell accents, high stakes tribulation atmosphere, no vocals"
        ),
        negative_prompt="vocals, singing, cheerful pop, major key acoustic folk",
    ),
)


def check_environment(provider: str) -> tuple[str, list[str]]:
    """Return resolved provider ('gemini' or 'vertex') and a list of missing prerequisites."""
    missing: list[str] = []

    if shutil.which("ffmpeg") is None:
        missing.append("ffmpeg binary in PATH")

    gemini_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
    gcp_project = os.environ.get("GOOGLE_CLOUD_PROJECT")

    has_genai = False
    try:
        import google.genai  # type: ignore  # noqa: F401
        has_genai = True
    except ImportError:
        pass

    has_google_auth = False
    try:
        import google.auth  # type: ignore  # noqa: F401
        has_google_auth = True
    except ImportError:
        pass

    if provider == "gemini" or (provider == "auto" and gemini_key):
        if not gemini_key:
            missing.append("GEMINI_API_KEY or GOOGLE_API_KEY environment variable")
        if not has_genai:
            missing.append("Python package `google-genai` (pip install google-genai)")
        return "gemini", missing

    if provider == "vertex" or (provider == "auto" and gcp_project):
        if not gcp_project:
            missing.append("GOOGLE_CLOUD_PROJECT environment variable")
        if not has_google_auth and shutil.which("gcloud") is None:
            missing.append("`google-auth` Python package or `gcloud` CLI for Vertex OAuth token")
        return "vertex", missing

    # Auto mode with neither set
    missing.append(
        "GEMINI_API_KEY / GOOGLE_API_KEY (for Gemini `models/lyria-realtime-exp`) "
        "or GOOGLE_CLOUD_PROJECT (for Vertex AI `lyria-002`)"
    )
    if not has_genai:
        missing.append("Python package `google-genai` (pip install google-genai)")
    return "none", missing


async def generate_with_gemini_lyria(spec: TrackSpec, raw_wav: Path, duration_sec: int) -> None:
    """Stream 48kHz stereo PCM from `models/lyria-realtime-exp` and write WAV."""
    from google import genai  # type: ignore
    from google.genai import types  # type: ignore

    api_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
    client = genai.Client(api_key=api_key, http_options={"api_version": "v1alpha"})

    # Capture extra 2.0s so ffmpeg can crossfade tail into head for a seamless loop
    capture_sec = duration_sec + 2
    sample_rate = 48000
    channels = 2
    sample_width = 2
    target_bytes = capture_sec * sample_rate * channels * sample_width
    pcm_buffer = bytearray()

    async with client.aio.live.music.connect(model="models/lyria-realtime-exp") as session:
        await session.set_weighted_prompts(
            prompts=[types.WeightedPrompt(text=spec.prompt, weight=1.0)]
        )
        await session.set_music_generation_config(
            config=types.LiveMusicGenerationConfig(
                bpm=spec.bpm,
                temperature=1.0,
            )
        )
        await session.play()

        async for message in session.receive():
            server_content = getattr(message, "server_content", None)
            if not server_content or not getattr(server_content, "audio_chunks", None):
                continue
            for chunk in server_content.audio_chunks:
                if getattr(chunk, "data", None):
                    pcm_buffer.extend(chunk.data)
            if len(pcm_buffer) >= target_bytes:
                break

        await session.pause()

    if len(pcm_buffer) < sample_rate * channels * sample_width * 10:
        raise RuntimeError(f"Lyria stream returned insufficient audio bytes ({len(pcm_buffer)})")

    with wave.open(str(raw_wav), "wb") as wf:
        wf.setnchannels(channels)
        wf.setsampwidth(sample_width)
        wf.setframerate(sample_rate)
        wf.writeframes(bytes(pcm_buffer[:target_bytes]))


def _get_vertex_access_token() -> str:
    try:
        import google.auth  # type: ignore
        import google.auth.transport.requests  # type: ignore

        creds, _ = google.auth.default(scopes=["https://www.googleapis.com/auth/cloud-platform"])
        creds.refresh(google.auth.transport.requests.Request())
        if creds.token:
            return str(creds.token)
    except Exception:
        pass

    gcloud_bin = shutil.which("gcloud")
    if gcloud_bin:
        out = subprocess.check_output([gcloud_bin, "auth", "print-access-token"], text=True).strip()
        if out:
            return out

    raise RuntimeError("Unable to acquire Google Cloud OAuth access token for Vertex AI")


def generate_with_vertex_lyria(spec: TrackSpec, raw_wav: Path, duration_sec: int) -> None:
    """Invoke Vertex AI `lyria-002` publisher endpoint and save WAV."""
    project = os.environ["GOOGLE_CLOUD_PROJECT"]
    location = os.environ.get("GOOGLE_CLOUD_LOCATION", "us-central1")
    token = _get_vertex_access_token()

    url = (
        f"https://{location}-aiplatform.googleapis.com/v1/"
        f"projects/{project}/locations/{location}/publishers/google/models/lyria-002:predict"
    )
    payload = {
        "instances": [
            {
                "prompt": spec.prompt,
                "negative_prompt": spec.negative_prompt,
            }
        ],
        "parameters": {"sample_count": 1},
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            body = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        detail = err.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Vertex lyria-002 HTTP {err.code}: {detail}") from err

    predictions = body.get("predictions") or []
    if not predictions or "bytesBase64Encoded" not in predictions[0]:
        raise RuntimeError(f"Unexpected Vertex lyria-002 response: {body}")

    audio_bytes = base64.b64decode(predictions[0]["bytesBase64Encoded"])
    raw_wav.write_bytes(audio_bytes)
    _ = duration_sec


def encode_seamless_mp3(raw_wav: Path, out_mp3: Path, duration_sec: int, bitrate: str) -> None:
    """Trim/crossfade tail into head for seamless looping and encode to 64-96 kbps MP3."""
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    fade_sec = 1.5
    body_sec = max(20.0, float(duration_sec) - fade_sec)

    # Crossfade the final `fade_sec` tail onto the opening `fade_sec` for click-free looping.
    filter_complex = (
        f"[0:a]atrim=start=0:duration={body_sec:.2f},asetpts=PTS-STARTPTS[main];"
        f"[0:a]atrim=start={body_sec:.2f}:duration={fade_sec:.2f},asetpts=PTS-STARTPTS[tail];"
        f"[main][tail]acrossfade=d={fade_sec:.2f}:c1=tri:c2=tri,loudnorm=I=-16:TP=-1.5:LRA=9[out]"
    )
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(raw_wav),
        "-filter_complex",
        filter_complex,
        "-map",
        "[out]",
        "-ar",
        "44100",
        "-ac",
        "2",
        "-c:a",
        "libmp3lame",
        "-b:a",
        bitrate,
        str(out_mp3),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg failed for {out_mp3.name}:\n{proc.stderr}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate Guofeng BGM loops via Google Lyria")
    parser.add_argument(
        "--provider",
        choices=("auto", "gemini", "vertex"),
        default="auto",
        help="Lyria backend provider (default: auto-detect env vars)",
    )
    parser.add_argument(
        "--duration",
        type=int,
        default=40,
        help="Target loop duration in seconds (35-45 recommended, default: 40)",
    )
    parser.add_argument(
        "--bitrate",
        default="72k",
        help="MP3 bitrate for ffmpeg libmp3lame (64k-96k recommended, default: 72k)",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=Path("public/assets/audio"),
        help="Output directory for bgm-*.mp3",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Inspect environment/credentials and print track specs without calling APIs",
    )
    args = parser.parse_args()

    resolved_provider, missing = check_environment(args.provider)
    print(f"[lyria-bgm] Resolved provider: {resolved_provider}")
    for spec in TRACK_SPECS:
        print(f"  - {spec.mode}: {spec.filename} ({spec.bpm} BPM) -> {spec.prompt[:72]}...")

    if missing:
        print("[lyria-bgm] Missing prerequisites:", file=sys.stderr)
        for item in missing:
            print(f"  * {item}", file=sys.stderr)
        return 0 if args.dry_run else 2

    if args.dry_run:
        print("[lyria-bgm] Dry run successful; all prerequisites satisfied.")
        return 0

    if not (35 <= args.duration <= 45):
        print(f"[lyria-bgm] Warning: duration {args.duration}s is outside recommended 35-45s range.")

    total_bytes = 0
    with tempfile.TemporaryDirectory(prefix="lyria_bgm_") as tmp_dir:
        tmp_path = Path(tmp_dir)
        for spec in TRACK_SPECS:
            raw_wav = tmp_path / f"{spec.mode}.wav"
            out_mp3 = args.out_dir / spec.filename
            print(f"[lyria-bgm] Generating {spec.mode} via {resolved_provider}...")

            if resolved_provider == "gemini":
                asyncio.run(generate_with_gemini_lyria(spec, raw_wav, args.duration))
            else:
                generate_with_vertex_lyria(spec, raw_wav, args.duration)

            encode_seamless_mp3(raw_wav, out_mp3, args.duration, args.bitrate)
            size = out_mp3.stat().st_size
            if size < 16 * 1024:
                raise RuntimeError(f"Generated MP3 {out_mp3} is unexpectedly small ({size} bytes)")
            total_bytes += size
            print(f"[lyria-bgm] Wrote {out_mp3} ({size / 1024:.1f} KB)")

    print(
        f"[lyria-bgm] Total BGM size: {total_bytes / 1024:.1f} KB "
        f"(budget: {MAX_TOTAL_BYTES / 1024:.1f} KB)"
    )
    if total_bytes > MAX_TOTAL_BYTES:
        print("[lyria-bgm] ERROR: Total MP3 size exceeds 1,050 KB budget; try --bitrate 64k.", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
