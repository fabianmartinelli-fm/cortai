#!/usr/bin/env python3
"""Offset of one file's audio against another's, at the head, middle and tail.

Answers the question in shortform.md → "Keeping Remotion's audio": is the offset
between Remotion's render and `cut.mp4` CONSTANT (keep Remotion's track, with
its SFX) or does it drift (re-mux the voice from `cut.mp4`)?

    uv run python helpers/audio_offset.py out/render.mp4 ../cut.mp4
    uv run python helpers/audio_offset.py --selftest

Positive offset = the first file's audio is LATE against the second. The lag
search is bounded (±300ms by default): an unbounded correlation on speech locks
onto a similar syllable seconds away and reports nonsense.
"""
import argparse
import subprocess
import sys

import numpy as np

SR = 8000


def load(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vn", "-ac", "1", "-ar", str(SR),
                          "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def offset_ms(a, b, max_lag_ms=300):
    """Lag of `a` against `b` in ms, searched only inside ±max_lag_ms."""
    n = min(len(a), len(b))
    a, b = a[:n] - a[:n].mean(), b[:n] - b[:n].mean()
    size = 1 << (2 * n - 1).bit_length()
    corr = np.fft.irfft(np.fft.rfft(a, size) * np.conj(np.fft.rfft(b, size)), size)
    m = int(SR * max_lag_ms / 1000)
    window = np.concatenate([corr[-m:], corr[:m + 1]])  # lags -m..+m
    return (int(np.argmax(window)) - m) * 1000.0 / SR


def selftest():
    rng = np.random.default_rng(0)
    b = rng.standard_normal(SR * 6).astype(np.float32)
    a = np.concatenate([np.zeros(int(SR * 0.040), dtype=np.float32), b])[:len(b)]
    got = offset_ms(a, b)
    assert abs(got - 40.0) < 0.5, got
    assert abs(offset_ms(b, a) + 40.0) < 0.5
    print("selftest ok")


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("files", nargs="*")
    ap.add_argument("--max-lag-ms", type=float, default=300)
    ap.add_argument("--window", type=float, default=15.0, help="seconds per window")
    ap.add_argument("--selftest", action="store_true")
    args = ap.parse_args()
    if args.selftest:
        return selftest()
    if len(args.files) != 2:
        ap.error("two files: the one under test, then the reference")
    a, b = load(args.files[0]), load(args.files[1])
    n = min(len(a), len(b))
    win = int(min(args.window, n / SR / 3) * SR)
    if win < SR * 2:
        raise SystemExit("clip too short to measure (under 6s)")
    starts = {"head": 0, "middle": (n - win) // 2, "tail": n - win}
    got = {k: offset_ms(a[s:s + win], b[s:s + win], args.max_lag_ms) for k, s in starts.items()}
    for k, v in got.items():
        print(f"{k:7s} {v:+7.1f} ms")
    spread = max(got.values()) - min(got.values())
    edge = max(abs(v) for v in got.values()) >= args.max_lag_ms - 1
    if edge:
        print("verdict: UNMEASURED (a window hit the lag bound; raise --max-lag-ms)")
        sys.exit(2)
    print(f"spread  {spread:7.1f} ms")
    print("verdict: CONSTANT (keep this file's audio)" if spread <= 10 else
          "verdict: DRIFT (re-mux the voice from the reference)")


if __name__ == "__main__":
    main()
