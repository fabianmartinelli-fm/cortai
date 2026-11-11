#!/usr/bin/env python3
"""Pick the edit's accent colour from the footage itself.

The reference look: the graphics share the colour of the light in the room (a
purple LED strip behind the speaker -> purple panels). This reads sampled
frames, ignores skin, greys and near-black, and returns the dominant saturated
hue as a screen-ready accent.

    uv run python helpers/palette.py <video> [--json]

Exit 0 always. `accent` is null when the room has no colour worth matching
(a white wall, a grey office): the caller then keeps its default.
"""
import argparse
import colorsys
import json
import subprocess
import sys

import numpy as np

W, H, N = 96, 170, 16
# Skin sits around hue 10-40 deg at moderate saturation. Excluded so a
# close-up face never votes for an orange accent.
SKIN_HUE = (8 / 360, 42 / 360)
MIN_SHARE = 0.035  # the winning hue must cover this share of the sampled pixels


def frames(video: str) -> np.ndarray:
    dur = float(subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", video],
        capture_output=True, text=True, check=True).stdout)
    out = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", video, "-vf", f"fps={N / max(dur, 1):.4f},scale={W}:{H}",
         "-frames:v", str(N), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        capture_output=True, check=True).stdout
    return np.frombuffer(out, np.uint8).reshape(-1, 3).astype(float) / 255


def pick(rgb: np.ndarray) -> dict:
    mx, mn = rgb.max(1), rgb.min(1)
    v, c = mx, mx - mn
    s = np.where(mx > 0, c / np.maximum(mx, 1e-9), 0)
    r, g, b = rgb.T
    h = np.zeros(len(rgb))
    m = c > 1e-6
    hr = ((g - b) / np.maximum(c, 1e-9)) % 6
    hg = (b - r) / np.maximum(c, 1e-9) + 2
    hb = (r - g) / np.maximum(c, 1e-9) + 4
    h = np.where(mx == r, hr, np.where(mx == g, hg, hb)) / 6
    h = np.where(m, h % 1, 0)

    skin = (h >= SKIN_HUE[0]) & (h <= SKIN_HUE[1]) & (s < 0.72)
    keep = (s > 0.38) & (v > 0.22) & ~skin
    share = keep.mean()
    if share < MIN_SHARE:
        return {"accent": None, "reason": f"sem cor dominante (so {share:.1%} de pixels saturados fora da pele)"}

    bins = 36
    hist = np.bincount((h[keep] * bins).astype(int) % bins, weights=(s * v)[keep], minlength=bins)
    hist = hist + np.roll(hist, 1) + np.roll(hist, -1)  # neighbours vote together
    top = int(hist.argmax())
    sel = keep & (((h * bins).astype(int) % bins) == top)
    if sel.mean() < MIN_SHARE / 3:
        sel = keep
    hue = float(np.angle(np.exp(2j * np.pi * h[sel]).mean()) / (2 * np.pi) % 1)
    # screen-ready: vivid enough to read on a dark panel, never neon-white
    acc = colorsys.hsv_to_rgb(hue, 0.78, 0.98)
    hexa = "#" + "".join(f"{round(x * 255):02x}" for x in acc)
    return {"accent": hexa, "hue_deg": round(hue * 360), "share": round(float(share), 3),
            "reason": f"matiz dominante {round(hue * 360)} graus em {share:.1%} do quadro"}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    res = pick(frames(a.video))
    if a.json:
        print(json.dumps(res, ensure_ascii=False))
    else:
        print(f"accent: {res['accent'] or '(nenhum, manter padrao)'}\n  {res['reason']}")


if __name__ == "__main__":
    if len(sys.argv) == 2 and sys.argv[1] == "--selftest":
        purple = np.tile([0.55, 0.15, 0.9], (4000, 1))
        skin = np.tile([0.8, 0.6, 0.5], (6000, 1))
        assert 260 <= pick(np.vstack([purple, skin]))["hue_deg"] <= 290
        assert pick(np.tile([0.8, 0.8, 0.8], (5000, 1)))["accent"] is None
        print("ok")
    else:
        main()
