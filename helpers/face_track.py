"""Face / eye-line tracking pre-pass for the Phase-2 dynamic camera.

Detects the largest frontal face per frame (OpenCV Haar), takes the eye-line
point (~42% down the face box), fills gaps, and smooths the path. Outputs a
normalized per-frame point that Remotion uses to keep the eyes at a fixed
target while zoomed in (a gentle follow, no black edges).

Output JSON: {fps, width, height, count, points: [[cx,cy], ...]}  (cx,cy in 0..1)

Usage:
    python helpers/face_track.py cut.mp4 -o remotion/public/track.json
"""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

import cv2


def detect(video: Path) -> tuple[float, int, int, list]:
    cap = cv2.VideoCapture(str(video))
    fps = cap.get(cv2.CAP_PROP_FPS) or 24.0
    W = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    H = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    cascade = cv2.CascadeClassifier(
        os.path.join(cv2.data.haarcascades, "haarcascade_frontalface_default.xml"))

    DW = 480  # detect on a downscaled frame for speed
    scale = DW / W if W else 1.0
    raw: list[tuple[float, float] | None] = []
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        small = cv2.resize(frame, (DW, int(H * scale)))
        gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
        faces = cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=5,
                                         minSize=(60, 60))
        if len(faces):
            x, y, w, h = max(faces, key=lambda f: f[2] * f[3])
            cx = (x + w / 2) / DW
            cy = (y + h * 0.42) / (H * scale)
            raw.append((cx, cy))
        else:
            raw.append(None)
    cap.release()
    return fps, W, H, raw


def fill_and_smooth(raw: list, win: int, dead: float = 0.035, alpha: float = 0.06) -> list[list[float]]:
    # default center if nothing ever detected
    known = [p for p in raw if p is not None] or [(0.5, 0.42)]
    # forward/backward fill
    filled: list[tuple[float, float]] = []
    last = known[0]
    for p in raw:
        if p is not None:
            last = p
        filled.append(last)
    # back-fill leading Nones
    first = next((p for p in raw if p is not None), known[0])
    for i, p in enumerate(raw):
        if p is None:
            filled[i] = first
        else:
            break
    # moving-average smooth (kills detector noise)
    n = len(filled)
    avg: list[tuple[float, float]] = []
    for i in range(n):
        a = max(0, i - win)
        b = min(n, i + win + 1)
        seg = filled[a:b]
        avg.append((sum(s[0] for s in seg) / len(seg), sum(s[1] for s in seg) / len(seg)))
    # Camera operator pass: the camera must not follow every micro-move of the
    # head. Measured on a delivered Reel: the raw path changed direction 20
    # times in the first 59 frames (~6 px/frame) and the picture visibly
    # shook. So: a DEAD ZONE (the target only moves once the face drifts more
    # than `dead` of the frame from where the camera is looking) and a slow
    # exponential follow (`alpha` per frame ≈ 0.6s time constant at 30fps).
    # Deterministic forward pass, so every render of a frame gets the same path.
    out: list[list[float]] = []
    cx, cy = avg[0]
    tx, ty = cx, cy
    for (fx, fy) in avg:
        if abs(fx - tx) > dead:
            tx = fx - dead if fx > tx else fx + dead
        if abs(fy - ty) > dead:
            ty = fy - dead if fy > ty else fy + dead
        cx += (tx - cx) * alpha
        cy += (ty - cy) * alpha
        out.append([round(cx, 4), round(cy, 4)])
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description="Face/eye tracking pre-pass (OpenCV)")
    ap.add_argument("video", type=Path)
    ap.add_argument("-o", "--output", type=Path, required=True)
    ap.add_argument("--smooth", type=float, default=0.5,
                    help="smoothing window in seconds (default 0.5)")
    ap.add_argument("--dead", type=float, default=0.035,
                    help="dead zone as a fraction of the frame (default 0.035 ≈ 38px at 1080): the camera ignores smaller drifts")
    ap.add_argument("--follow", type=float, default=0.06,
                    help="follow speed per frame, 0–1 (default 0.06 ≈ 0.6s time constant at 30fps)")
    args = ap.parse_args()

    fps, W, H, raw = detect(args.video.resolve())
    win = max(1, int(fps * args.smooth))
    points = fill_and_smooth(raw, win, args.dead, args.follow)
    detected = sum(1 for p in raw if p is not None)

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps({
        "fps": fps, "width": W, "height": H,
        "count": len(points), "detected": detected,
        "points": points,
    }))
    print(f"{args.output} — {len(points)} frames, {detected} with a face "
          f"({100*detected//max(1,len(points))}%)")


if __name__ == "__main__":
    main()
