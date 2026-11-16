#!/usr/bin/env python3
"""Check that a motion loop (remotion src/loops) closes and never jumps.

    uv run python helpers/loop_check.py loop.mp4 [--cycle 3]
    uv run python helpers/loop_check.py --remotion <edit>/remotion --loop gridTunnel [--tone light] [--cycle 3]
    uv run python helpers/loop_check.py --selftest

The video must hold exactly ONE loop (12 s by default: the LoopBench
composition renders that). --remotion renders it for you (LoopBench, half
scale) into a temp file first.

Frames are read as small greyscale images; d[i] = mean |frame i+1 - frame i|,
taken CIRCULARLY, so the last entry is the loop point itself (frame N-1 → 0).

  seam    d at the loop point vs the motion around it (median of the steps
          2–7 frames each side). FAIL above 1.8× (and +0.5 grey levels): a seam
          that steps more than its neighbours is a jump seen every 12 s.
  jumps   any single-frame spike: d[i] well above its own neighbourhood while
          both neighbours stay low.
  --cycle a designed snap (a pop, a burst, a step) repeats every cycle. A spike
          that recurs at the same phase in >= 75 % of the cycles is reported
          as designed, not failed. The loop point is held to the same rule,
          so a pop that lands on 0 s passes when it also lands on 3, 6, 9 s.

Exit 1 when the seam or any jump FAILs. Look at the frames before "fixing" a
flag (contact_sheet.py at 11.9 11.95 0 0.05): a hold at the loop point or a
designed snap can trip a detector.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

W = 160  # analysis width (px); small on purpose: the check is about motion, not detail


def read_frames(video: Path) -> tuple[np.ndarray, float]:
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate",
         "-of", "json", str(video)], check=True, capture_output=True, text=True)
    st = json.loads(probe.stdout)["streams"][0]
    num, den = (int(x) for x in st["r_frame_rate"].split("/"))
    h = int(round(W * st["height"] / st["width"] / 2) * 2)
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(video), "-vf", f"scale={W}:{h}:flags=area", "-f", "rawvideo",
         "-pix_fmt", "gray", "-"], check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, W).astype(np.float32), num / den


def analyse(frames: np.ndarray, fps: float, cycle: float | None) -> dict:
    n = len(frames)
    d = np.array([np.abs(frames[(i + 1) % n] - frames[i]).mean() for i in range(n)])
    d2 = np.array([np.abs(frames[(i + 2) % n] - frames[i]).mean() for i in range(n)])
    gmed = float(np.median(d))
    floor = max(0.25 * gmed, 0.15)  # a still loop must not divide by ~0

    def neighbourhood(i: int) -> float:
        idx = [(i + k) % n for k in range(-7, 8) if abs(k) > 1]
        return float(np.median(d[idx]))

    def high(i: int) -> bool:
        return d[i % n] > 3.0 * max(neighbourhood(i % n), floor) + 1.0

    def spike(i: int) -> bool:
        if not high(i):
            return False
        # a step that stays (jump) ...
        if max(d[(i - 1) % n], d[(i + 1) % n]) < 0.6 * d[i]:
            return True
        # ... or one odd frame that comes back (i+1 differs from both sides)
        for j in (i, i - 1):
            if high(j) and high(j + 1) and d2[j % n] < 0.5 * min(d[j % n], d[(j + 1) % n]):
                return True
        return False

    cf = int(round(cycle * fps)) if cycle else 0

    def designed(i: int) -> bool:
        if not cf or cf >= n:
            return False
        others = [(i + k * cf) % n for k in range(1, n // cf)]
        hits = sum(max(d[(j - 1) % n], d[j], d[(j + 1) % n]) >= 0.5 * d[i] for j in others)
        return bool(others) and hits >= 0.75 * len(others)

    seam_i = n - 1
    seam_ratio = d[seam_i] / max(neighbourhood(seam_i), floor)
    spikes = [i for i in range(n) if spike(i)]
    return {
        "frames": n, "fps": fps, "median_step": gmed, "seam_step": float(d[seam_i]), "seam_ratio": float(seam_ratio),
        # the seam is held tighter than a jump: a loop point that steps 2× its
        # neighbours (a colour swap on every ring, say) is visible every 12 s
        "seam_fail": (seam_i in spikes or (seam_ratio > 1.8 and d[seam_i] > neighbourhood(seam_i) + 0.5)) and not designed(seam_i),
        "jumps": [(i, float(d[i]), designed(i)) for i in spikes if i != seam_i],
    }


def report(name: str, r: dict) -> bool:
    bad = [j for j in r["jumps"] if not j[2]]
    ok = not r["seam_fail"] and not bad
    print(f"{name}: {r['frames']} frames @ {r['fps']:.0f} fps · median step {r['median_step']:.2f}")
    print(f"  seam   step {r['seam_step']:.2f} = {r['seam_ratio']:.2f}× its neighbourhood  {'FAIL' if r['seam_fail'] else 'ok'}")
    for i, v, des in r["jumps"]:
        print(f"  jump   frame {i}→{(i + 1) % r['frames']} ({i / r['fps']:.2f} s) step {v:.2f}  {'designed (recurs every cycle)' if des else 'FAIL'}")
    if not r["jumps"]:
        print("  jumps  none")
    print(f"  {'PASS' if ok else 'FAIL'}")
    return ok


def render(remotion: Path, loop: str, tone: str, out: Path) -> None:
    props = json.dumps({"ids": [loop], "tone": tone})
    subprocess.run(["npx", "remotion", "render", "src/index.ts", "LoopBench", str(out), f"--props={props}",
                    "--scale=0.5", "--log=error"], cwd=remotion, check=True)


def selftest() -> None:
    fps, n = 30, 360
    yy, xx = np.mgrid[0:90, 0:W].astype(np.float32)

    def clip(f):
        return np.stack([f(i / fps) for i in range(n)])

    smooth = clip(lambda t: 128 + 100 * np.sin(xx / 12 - 2 * np.pi * t / 3))
    assert report("selftest smooth", analyse(smooth, fps, None))
    broken = clip(lambda t: 128 + 100 * np.sin(xx / 12 - 2 * np.pi * t / 5))  # 5 s does not divide 12
    assert not report("selftest bad period", analyse(broken, fps, None))
    glitch = smooth.copy()
    glitch[200] += 60
    assert not report("selftest glitch", analyse(glitch, fps, None))
    # a hard pop every 3 s (a designed snap that also lands on the loop point)
    pop = clip(lambda t: np.where((t % 3) < 1.5, 200.0, 40.0) + 0 * xx)
    assert report("selftest designed pop", analyse(pop, fps, 3))
    print("selftest ok")


def main() -> None:
    ap = argparse.ArgumentParser(description="Seam + single-frame-jump check for a 12 s motion loop")
    ap.add_argument("video", nargs="*", type=Path)
    ap.add_argument("--cycle", type=float, default=None, help="shortest designed cycle in seconds (snaps recur)")
    ap.add_argument("--remotion", type=Path, help="remotion project dir: render the loop with LoopBench first")
    ap.add_argument("--loop", action="append", default=[], help="loop id (repeatable) with --remotion")
    ap.add_argument("--tone", default="dark")
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args()
    if a.selftest:
        selftest()
        return
    jobs = [(str(v), v) for v in a.video]
    tmp = tempfile.TemporaryDirectory()
    for lid in a.loop:
        out = Path(tmp.name) / f"{lid}.mp4"
        render(a.remotion, lid, a.tone, out)
        jobs.append((lid, out))
    if not jobs:
        ap.error("give a video, or --remotion with --loop")
    ok = True
    for name, v in jobs:
        frames, fps = read_frames(v)
        ok &= report(name, analyse(frames, fps, a.cycle))
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
