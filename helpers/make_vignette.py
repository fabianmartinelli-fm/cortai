#!/usr/bin/env python3
"""Bake the fixed vignette overlay PNG (black + alpha) at the edit's resolution.

Why an overlay and not `vignette` in the Phase-1 grade: zoomCuts/zoomAuto crop
the graded picture, so a baked-in vignette is cropped away as zoom accumulates
and the look fades along the take. The PNG goes to remotion/public/vignette.png
and edit-data.json gets `"vignette": {"hideDuring": ["uiWorld"]}`.

  uv run python helpers/make_vignette.py remotion/public/vignette.png [--size 1080x1920] [--angle 0.698] [--strength 1.0]

`--angle` is ffmpeg's vignette angle in radians (default PI/4.5 ~ 0.698, smaller =
tighter/darker edges); `--strength` scales the final alpha (1.0 = as ffmpeg draws it).
"""
import argparse
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("out", type=Path)
    ap.add_argument("--size", default="1080x1920")
    ap.add_argument("--angle", type=float, default=3.141592653589793 / 4.5)
    ap.add_argument("--strength", type=float, default=1.0)
    a = ap.parse_args()
    with tempfile.TemporaryDirectory() as td:
        g = Path(td) / "g.png"
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=white:s={a.size}",
             "-vf", f"vignette={a.angle}:eval=init,format=gray", "-frames:v", "1", str(g)],
            check=True)
        gray = np.asarray(Image.open(g).convert("L"), dtype=np.float32)
    alpha = np.clip((255.0 - gray) * a.strength, 0, 255).astype(np.uint8)
    rgba = np.zeros((*alpha.shape, 4), np.uint8)
    rgba[..., 3] = alpha
    a.out.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(rgba, "RGBA").save(a.out)
    print(f"{a.out}  {a.size}  max alpha {alpha.max()}")


if __name__ == "__main__":
    main()
