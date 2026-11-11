#!/usr/bin/env python3
"""Turn a narration file into a footage file, so a faceless edit runs through
the same pipeline as a filmed one.

The rest of the skill (transcription, the silence cut, the J-cut, voice
levels, voice master, loudnorm, segments.json) works on a video with an audio
track. A black 1080x1920 picture under the narration is all it needs: Phase 1
then cuts the pauses and slips of the voice exactly as it would for a take, and
Phase 2 covers the black picture with the `world` layer.

    uv run python helpers/audio_to_video.py <audio> --dest <videos_dir> [--size 1080x1920] [--fps 30]

Prints the path of the .mp4 it wrote. The audio is re-encoded once to AAC
48 kHz; the source file is left untouched.
"""
import argparse
import pathlib
import subprocess
import sys


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("audio")
    ap.add_argument("--dest", required=True)
    ap.add_argument("--size", default="1080x1920")
    ap.add_argument("--fps", type=int, default=30)
    a = ap.parse_args()

    src = pathlib.Path(a.audio).expanduser()
    if not src.is_file():
        sys.exit(f"arquivo de áudio não encontrado: {src}")
    dest = pathlib.Path(a.dest).expanduser()
    dest.mkdir(parents=True, exist_ok=True)
    out = dest / f"{src.stem}.mp4"
    if out.exists():
        sys.exit(f"já existe: {out} — apague ou escolha outro --dest")

    dur = float(subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(src)],
        capture_output=True, text=True, check=True).stdout)
    # -t pins the length to the audio; -shortest alone can drop the last frames
    subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "lavfi", "-i", f"color=c=black:s={a.size}:r={a.fps}", "-i", str(src),
         "-t", f"{dur:.3f}", "-c:v", "libx264", "-tune", "stillimage", "-pix_fmt", "yuv420p",
         "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
         "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", str(out)],
        check=True)
    print(out)


if __name__ == "__main__":
    main()
