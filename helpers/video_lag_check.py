"""Measure how many frames Remotion's OffthreadVideo draws a cut late, and compare with src/lag.ts.

Every cut-bound overlay (titles, layouts, transitions, the hard zoom step,
caption windows) is placed at round(t*fps) + VIDEO_LAG. If VIDEO_LAG is wrong,
all of them land on the wrong frame. It was 1 for a long time; re-measured on
03/12/2026 (Remotion 4.0.482) it is 0, so a frame of every new take showed the
old zoom. This helper measures instead of trusting a constant.

It copies the Remotion project to a temp dir (node_modules symlinked, the real
project untouched), turns every overlay and the camera off, renders a few frames
around N cuts from public/segments.json, and finds the frame where the picture
changes in the render and in public/cut.mp4.

    python helpers/video_lag_check.py <edit>/remotion [--cuts 3]

Exit 0 when the measured lag equals VIDEO_LAG in src/lag.ts, 1 otherwise.
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

OFF_LISTS = ("layouts", "chapters", "hits", "transitions", "pointers", "stage", "inserts", "behind",
             "effects", "splitInserts")


def frames(video: Path, a: int, b: int) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(video), "-vf",
                          f"select='between(n\\,{a}\\,{b})',scale=96:170,format=gray",
                          "-fps_mode", "passthrough", "-f", "rawvideo", "-"], capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, 170, 96).astype(float)


def spike(x: np.ndarray, first: int) -> int:
    return first + 1 + int(np.argmax(np.abs(np.diff(x, axis=0)).mean(axis=(1, 2))))


def main() -> int:
    ap = argparse.ArgumentParser(description="Mede o atraso de quadro do OffthreadVideo nos cortes")
    ap.add_argument("remotion", type=Path)
    ap.add_argument("--cuts", type=int, default=3)
    a = ap.parse_args()
    proj = a.remotion.resolve()
    declared = int(re.search(r"VIDEO_LAG\s*=\s*(-?\d+)", (proj / "src" / "lag.ts").read_text()).group(1)) \
        if (proj / "src" / "lag.ts").exists() else 1
    ed = json.loads((proj / "public" / "edit-data.json").read_text())
    fps = ed.get("fps", 30)
    segs = json.loads((proj / "public" / "segments.json").read_text())["segments"]
    cuts = [round(s["start"] * fps) for s in segs[1:]]
    if not cuts:
        print("sem cortes em segments.json")
        return 1
    pick = [cuts[int(i * (len(cuts) - 1) / max(1, a.cuts - 1))] for i in range(min(a.cuts, len(cuts)))]

    with tempfile.TemporaryDirectory() as tmp:
        t = Path(tmp) / "p"
        shutil.copytree(proj, t, ignore=shutil.ignore_patterns("node_modules", "out", "*.mp4"), symlinks=True)
        (t / "node_modules").symlink_to(proj / "node_modules")
        src_cut, dst_cut = proj / "public" / "cut.mp4", t / "public" / "cut.mp4"
        try:   # the bundler does not follow symlinks: hard link, or copy across volumes
            dst_cut.hardlink_to(src_cut.resolve())
        except OSError:
            shutil.copy2(src_cut, dst_cut)
        ed.setdefault("camera", {})["enabled"] = False
        for k in ("hook", "captions"):
            ed.setdefault(k, {})["enabled"] = False
        for k in OFF_LISTS:
            if k in ed:
                ed[k] = []
        ed.pop("followCta", None)
        ed.pop("world", None)
        (t / "public" / "edit-data.json").write_text(json.dumps(ed))
        results = []
        for c in pick:
            out = t / f"c{c}.mp4"
            pr = subprocess.run(["npx", "remotion", "render", "Reels", str(out), f"--frames={c - 4}-{c + 4}"],
                                cwd=t, capture_output=True, text=True)
            if pr.returncode:
                print((pr.stderr or pr.stdout)[-1500:])
                return 2
            r = spike(frames(out, 0, 8), c - 4)
            s = spike(frames(proj / "public" / "cut.mp4", c - 4, c + 4), c - 4)
            results.append(r - s)
            print(f"  corte no quadro {c}: cut.mp4 muda em {s}, render em {r} → atraso {r - s:+d}")
    lags = sorted(set(results))
    ok = lags == [declared]
    print(f"VIDEO_LAG declarado {declared}; medido {lags}  → {'OK' if ok else 'DIFERENTE: corrija src/lag.ts'}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
