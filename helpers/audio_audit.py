#!/usr/bin/env python3
"""Audit the sound of a delivered video by measurement. The editor cannot listen.

    uv run python helpers/audio_audit.py <edit>/final.mp4
    uv run python helpers/audio_audit.py --selftest

Prints integrated loudness, true peak, the silence at the head and at the tail,
and any dropout in the middle, each with a verdict. Exit 1 when one FAILs:

  loudness   -15 .. -13 LUFS          (target -14)
  true peak  <= -1.0 dBTP
  tail       <= 0.5 s of silence      (a soundtrack that ran out before the picture)
  dropout    no digital silence >= 0.3 s between the head and the tail
"""
import argparse
import re
import subprocess
import sys

SILENCE_DB = -55


def measure(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-vn", "-af",
                        f"ebur128=peak=true,silencedetect=noise={SILENCE_DB}dB:d=0.3", "-f", "null", "-"],
                       capture_output=True, text=True)
    if r.returncode:
        raise SystemExit("ffmpeg could not read the audio: " + r.stderr[-300:])
    err = r.stderr
    dur = [float(h) * 3600 + float(m) * 60 + float(s) for h, m, s in re.findall(r"Duration: (\d+):(\d+):([\d.]+)", err)][0]
    lufs = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", err)[-1])
    peak = float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", err)[-1])
    starts = [float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", err)]
    ends = [float(x) for x in re.findall(r"silence_end: (-?[\d.]+)", err)]
    spans = [(max(0.0, s), ends[i] if i < len(ends) else dur) for i, s in enumerate(starts)]
    return dur, lufs, peak, spans


def verdicts(dur, lufs, peak, spans):
    head = next((e - s for s, e in spans if s <= 0.02), 0.0)
    tail = next((e - s for s, e in spans if e >= dur - 0.05), 0.0)
    mid = [(s, e) for s, e in spans if s > 0.02 and e < dur - 0.05]
    rows = [
        ("loudness", f"{lufs:.1f} LUFS", -15.0 <= lufs <= -13.0),
        ("true peak", f"{peak:.1f} dBTP", peak <= -1.0),
        ("head", f"{head:.2f} s silent", True),
        ("tail", f"{tail:.2f} s silent", tail <= 0.5),
        ("dropout", ", ".join(f"{s:.2f}-{e:.2f}" for s, e in mid) or "none", not mid),
    ]
    return rows


def selftest():
    ok = verdicts(30.0, -14.2, -1.6, [])
    assert all(r[2] for r in ok)
    bad = verdicts(30.0, -11.0, -0.4, [(0.0, 0.2), (12.0, 12.6), (27.0, 30.0)])
    assert [r[2] for r in bad] == [False, False, True, False, False], bad
    print("selftest ok")


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("video", nargs="?")
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args()
    if a.selftest:
        return selftest()
    if not a.video:
        ap.error("a video file is required")
    rows = verdicts(*measure(a.video))
    for name, value, ok in rows:
        print(f"{name:10s} {value:28s} {'ok' if ok else 'FAIL'}")
    sys.exit(0 if all(r[2] for r in rows) else 1)


if __name__ == "__main__":
    main()
