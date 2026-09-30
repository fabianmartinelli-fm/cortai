"""Where the speaker IS in every frame — from the person matte.

Reads the alpha of the full-length matte (person_matte.py → fg_full.mov) and
writes, per frame, the silhouette bounding box and a row profile (left/right
edge of the person on N horizontal bands). Coordinates are normalised to the
SOURCE frame (0…1 of cut.mp4), before the dynamic camera; the Stage maps them
through the same camera so stage components can lay out AROUND the speaker:
labels never land inside the silhouette, objects can pass behind it.

    uv run python helpers/person_box.py remotion/public/fg_full.mov \
        -o remotion/public/person_box.json [--rows 32]

Regenerate it whenever the matte is regenerated.
"""
from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path

import numpy as np

W, H = 108, 192  # analysis size: 1/10 of 1080×1920, plenty for layout


def frames_alpha(path: Path):
    cmd = ["ffmpeg", "-v", "error", "-i", str(path), "-vf", f"alphaextract,scale={W}:{H}:flags=area",
           "-f", "rawvideo", "-pix_fmt", "gray", "-"]
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE)
    size = W * H
    while True:
        buf = p.stdout.read(size)
        if len(buf) < size:
            break
        yield np.frombuffer(buf, dtype=np.uint8).reshape(H, W)
    p.wait()


def analyse(a: np.ndarray, rows: int, thr: int = 128):
    m = a >= thr
    ys, xs = np.nonzero(m)
    if not len(xs):
        return None, [None] * rows
    box = [round(xs.min() / W, 3), round(ys.min() / H, 3), round((xs.max() + 1) / W, 3), round((ys.max() + 1) / H, 3)]
    prof = []
    band = H / rows
    for r in range(rows):
        seg = m[int(r * band):int((r + 1) * band)]
        cols = np.nonzero(seg.any(axis=0))[0]
        prof.append([round(cols.min() / W, 3), round((cols.max() + 1) / W, 3)] if len(cols) else None)
    return box, prof


def main() -> None:
    ap = argparse.ArgumentParser(description="Per-frame person silhouette box + row profile from a matte")
    ap.add_argument("matte", type=Path)
    ap.add_argument("-o", "--output", type=Path, required=True)
    ap.add_argument("--rows", type=int, default=32)
    ap.add_argument("--fps", type=float, default=30.0)
    args = ap.parse_args()

    boxes, profiles = [], []
    for a in frames_alpha(args.matte):
        b, pr = analyse(a, args.rows)
        boxes.append(b)
        profiles.append(pr)
    out = {"fps": args.fps, "frames": len(boxes), "rows": args.rows, "box": boxes, "profile": profiles}
    args.output.write_text(json.dumps(out, separators=(",", ":")))
    print(f"{args.output} — {len(boxes)} frames, {args.rows} rows")


def _selftest() -> None:
    a = np.zeros((H, W), np.uint8)
    a[60:192, 30:78] = 255  # a torso-ish block
    b, pr = analyse(a, 4)
    assert b == [round(30 / W, 3), round(60 / H, 3), round(78 / W, 3), 1.0], b
    assert pr[0] is None and pr[3] == [round(30 / W, 3), round(78 / W, 3)], pr


if __name__ == "__main__":
    _selftest()
    main()
