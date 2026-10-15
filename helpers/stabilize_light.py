#!/usr/bin/env python3
"""Light + white-balance stabilization of a SOURCE, before the EDL exists.

  uv run python helpers/stabilize_light.py <source> --edit-dir <edit>            # --check (default)
  uv run python helpers/stabilize_light.py <source> --edit-dir <edit> --apply    # writes <edit>/stable/<name>.mp4
  ... [--left x,y,w,h] [--right x,y,w,h]   override the auto-picked anchors (full-res pixels)

Why this exists: phone auto-exposure and auto-white-balance HUNT during a take
(measured on IMG_9984: wall luma 114-135, U/V swinging every 2-3 s). Cuts then
juxtapose different exposure/WB and the look "starts wrong and corrects along the
take". A static grade cannot fix a moving target, so the source itself is
normalized: two static wall patches (left + right of the speaker) are measured
per frame in linear light, smoothed, and turned into per-channel gains toward
each patch's own median; the gain is interpolated across x between the two patch
centres (flat outside), so a light that brightens one side more is compensated
too. Gains are clipped to 0.7-1.4.

It works on the SOURCE and is continuous along it (no cuts yet), which keeps
render.py's per-segment grade (Hard Rule 7) intact: point the EDL `sources` at
`stable/<name>.mp4` and cut as usual.

--check measures the anchors and prints a verdict (`stable` / `drifting`:
anchor Y std > 1.5 or U/V std > 1.0). --apply also writes the stabilized file
and re-measures a THIRD static block that was never used as an anchor (the
control patch) before/after, so the improvement is independent evidence.
Reports and plots land in <edit>/verify/.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
from render import TONEMAP_CHAIN, _color_tags, is_hdr_source, wide_gamut_chain  # noqa: E402

LOW_W = 360           # analysis width; patch means over textureless walls survive the downscale
GRID_R, GRID_C = 12, 8
GAIN_LO, GAIN_HI = 0.7, 1.4
Y_STD_MAX, UV_STD_MAX = 1.5, 1.0   # above either => drifting
TO_LIN = ((np.arange(256) / 255.0) ** 2.2).astype(np.float32)
BINS = 4096
TO_GAM = np.clip((np.linspace(0, 1, BINS) ** (1 / 2.2)) * 255 + 0.5, 0, 255).astype(np.uint8)


# ---------------------------------------------------------------- probing ----
def probe(src: Path) -> dict:
    j = json.loads(subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
         "stream=width,height,r_frame_rate,nb_frames,duration:stream_side_data=rotation",
         "-of", "json", str(src)], capture_output=True, text=True, check=True).stdout)
    s = j["streams"][0]
    w, h = int(s["width"]), int(s["height"])
    rot = 0
    for sd in s.get("side_data_list", []):
        if "rotation" in sd:
            rot = int(float(sd["rotation"]))
    if abs(rot) % 180 == 90:        # ffmpeg autorotates on decode: work in DISPLAY orientation
        w, h = h, w
    num, den = s["r_frame_rate"].split("/")
    fps = float(num) / float(den)
    dur = float(s.get("duration") or 0)
    n = int(s["nb_frames"]) if s.get("nb_frames", "N/A").isdigit() else round(dur * fps)
    # Decode chain: HDR / wide-gamut SDR land on Rec.709 first (same chains as render.py),
    # so the normalized file is already in the one colour space that may leave Phase 1.
    if is_hdr_source(src):
        pre, rng = TONEMAP_CHAIN, "tv"
    elif wide_gamut_chain(src):
        pre, rng = wide_gamut_chain(src), "tv"
    else:
        pre, rng = "", ("pc" if _color_tags(src).get("color_range") == "pc" else "tv")
    return {"w": w, "h": h, "fps": fps, "fps_str": s["r_frame_rate"], "n": n, "dur": dur, "pre": pre, "range": rng}


def frames_rgb(src: Path, pre: str, rng: str, w: int, h: int, fps_filter: str | None = None):
    """Yield (h, w, 3) uint8 RGB frames, area-downscaled (or native when w,h = display size)."""
    chain = [c for c in (pre, fps_filter) if c]
    chain.append(f"scale={w}:{h}:flags=area+accurate_rnd:in_range={rng}:in_color_matrix=bt709")
    chain.append("format=rgb24")
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-i", str(src), "-vf", ",".join(chain),
                          "-f", "rawvideo", "-"], stdout=subprocess.PIPE)
    size = w * h * 3
    try:
        while True:
            b = p.stdout.read(size)
            if len(b) < size:
                break
            yield np.frombuffer(b, np.uint8).reshape(h, w, 3)
    finally:
        p.stdout.close()
        p.kill()
        p.wait()


# ----------------------------------------------------------- anchor choice ----
def _luma(rgb: np.ndarray) -> np.ndarray:
    return rgb[..., 0] * 0.2126 + rgb[..., 1] * 0.7152 + rgb[..., 2] * 0.0722


def pick_blocks(samples: np.ndarray, lw: int, lh: int) -> tuple[list[dict], np.ndarray]:
    """Rank grid blocks by how well they work as light anchors.

    static      mean |frame-to-frame change| of the block's log-luma AFTER removing the
                frame's global drift (median over all blocks), so exposure hunting of the
                whole scene does not count as motion but a speaker walking through does
    textureless low spatial std inside the block (a wall, not a bookshelf)
    mid-bright  median Y 60-220, never near clipping
    off-centre  outside the ellipse where the speaker stands
    """
    Y = _luma(samples.astype(np.float32))                      # (n, lh, lw)
    ys = np.linspace(0, lh, GRID_R + 1).astype(int)
    xs = np.linspace(0, lw, GRID_C + 1).astype(int)
    n = len(Y)
    m = np.empty((n, GRID_R, GRID_C), np.float32)
    sd = np.empty_like(m)
    hi = np.empty_like(m)
    for r in range(GRID_R):
        for c in range(GRID_C):
            blk = Y[:, ys[r]:ys[r + 1], xs[c]:xs[c + 1]].reshape(n, -1)
            m[:, r, c], sd[:, r, c], hi[:, r, c] = blk.mean(1), blk.std(1), np.percentile(blk, 95, axis=1)
    lm = np.log(np.maximum(m, 1.0))
    d = lm - np.median(lm, 0)
    res = d - np.median(d.reshape(n, -1), 1)[:, None, None]
    motion = np.abs(np.diff(res, axis=0)).mean(0) * 100        # % of luma per sample step
    out = []
    for r in range(GRID_R):
        for c in range(GRID_C):
            cx, cy = (c + 0.5) / GRID_C, (r + 0.5) / GRID_R
            ok = (60 <= np.median(m[:, r, c]) <= 220 and hi[:, r, c].max() < 245
                  and np.median(sd[:, r, c]) <= 8
                  and ((cx - 0.5) / 0.30) ** 2 + ((cy - 0.5) / 0.40) ** 2 >= 1)
            out.append({"r": r, "c": c, "ok": bool(ok), "cx": cx,
                        "score": float(motion[r, c] + 0.15 * np.median(sd[:, r, c])),
                        "y": float(np.median(m[:, r, c])), "motion": float(motion[r, c])})
    return sorted((b for b in out if b["ok"]), key=lambda b: b["score"]), m


def best_pair(ranked: list[dict], m: np.ndarray, top: int = 6) -> tuple[dict | None, dict | None]:
    """Cross-validate the anchors: among the `top` steadiest candidates per side, take the
    pair whose interpolated gain leaves the LEAST residual luma wobble on every other usable
    block. Measured on IMG_9984: ceiling anchors fix the ceiling (Y std 4.3 -> 0.6) but only
    3.5 -> 2.2 on the wall, wall anchors the reverse, so "steadiest block" alone is not enough
    - the pair that explains the rest of the frame is the one worth anchoring on."""
    left = [b for b in ranked if b["cx"] < 1 / 3][:top] or [None]
    right = [b for b in ranked if b["cx"] > 2 / 3][:top] or [None]
    if left == [None] and right == [None]:
        return None, None

    def g(b):
        v = m[:, b["r"], b["c"]]
        return np.median(v) / v

    best, pick = np.inf, (None, None)
    for lb in left:
        for rb in right:
            used = [b for b in (lb, rb) if b]
            if len(used) == 2:
                w = np.clip((np.array([b["cx"] for b in ranked]) - lb["cx"]) / (rb["cx"] - lb["cx"]), 0, 1)
                gm = g(lb)[:, None] * (1 - w)[None] + g(rb)[:, None] * w[None]
            else:
                gm = g(used[0])[:, None] * np.ones((1, len(ranked)))
            res = [np.std(m[:, b["r"], b["c"]] * gm[:, i]) for i, b in enumerate(ranked) if b not in used]
            if res and np.mean(res) < best:
                best, pick = float(np.mean(res)), (lb, rb)
    return pick


def block_rect(b: dict, W: int, H: int) -> tuple[int, int, int, int]:
    """Full-res x,y,w,h of a grid block, shrunk 10% per side away from its neighbours."""
    bw, bh = W / GRID_C, H / GRID_R
    return (int(b["c"] * bw + bw * 0.1), int(b["r"] * bh + bh * 0.1), int(bw * 0.8), int(bh * 0.8))


def overlaps(a, b) -> bool:
    return not (a[0] + a[2] <= b[0] or b[0] + b[2] <= a[0] or a[1] + a[3] <= b[1] or b[1] + b[3] <= a[1])


def choose_regions(info: dict, src: Path, left, right) -> dict[str, tuple]:
    W, H = info["w"], info["h"]
    lw = LOW_W if W >= LOW_W else W
    lh = round(H * lw / W / 2) * 2
    step = f"fps={60 / max(info['dur'], 1):.5f}"
    samples = np.stack(list(frames_rgb(src, info["pre"], info["range"], lw, lh, step)))
    ranked, m = pick_blocks(samples, lw, lh)
    reg: dict[str, tuple] = {}
    lb, rb = best_pair(ranked, m) if ranked and not (left and right) else (None, None)
    if left:
        reg["left"] = left
    elif lb:
        reg["left"] = block_rect(lb, W, H)
    if right:
        reg["right"] = right
    elif rb:
        reg["right"] = block_rect(rb, W, H)
    for b in ranked:   # control: a third static block, never an anchor, not touching one
        r = block_rect(b, W, H)
        if not any(overlaps(r, (a[0] - 40, a[1] - 40, a[2] + 80, a[3] + 80)) for a in reg.values()):
            reg["control"] = r
            break
    return reg


# -------------------------------------------------------------- measuring ----
def to_yuv(rgb: np.ndarray) -> np.ndarray:
    """Gamma RGB (0-255, ..., 3) -> BT.709 limited-range Y,U,V (same scale for before and after)."""
    yp = rgb[..., 0] * 0.2126 + rgb[..., 1] * 0.7152 + rgb[..., 2] * 0.0722
    return np.stack([16 + yp * 219 / 255,
                     128 + (rgb[..., 2] - yp) / 1.8556 * 224 / 255,
                     128 + (rgb[..., 0] - yp) / 1.5748 * 224 / 255], -1)


def measure(src: Path, pre: str, rng: str, info: dict, regions: dict) -> dict[str, dict]:
    W, H = info["w"], info["h"]
    lw = LOW_W if W >= LOW_W else W
    lh = round(H * lw / W / 2) * 2
    kx, ky = W / lw, H / lh
    boxes = {}
    for k, (x, y, w, h) in regions.items():
        x0, y0 = int(x / kx), int(y / ky)
        boxes[k] = (x0, y0, max(x0 + 1, round((x + w) / kx)), max(y0 + 1, round((y + h) / ky)))
    gam = {k: [] for k in boxes}
    lin = {k: [] for k in boxes}
    for f in frames_rgb(src, pre, rng, lw, lh):
        for k, (x0, y0, x1, y1) in boxes.items():
            p = f[y0:y1, x0:x1].reshape(-1, 3)
            gam[k].append(p.mean(0))
            lin[k].append(TO_LIN[p].mean(0))
    return {k: {"gamma": np.array(gam[k]), "lin": np.array(lin[k]), "yuv": to_yuv(np.array(gam[k]))} for k in boxes}


def stats(yuv: np.ndarray) -> dict:
    med = np.median(yuv, 0)
    return {"Y_std": float(yuv[:, 0].std()), "U_std": float(yuv[:, 1].std()), "V_std": float(yuv[:, 2].std()),
            "Y_range": [float(yuv[:, 0].min()), float(yuv[:, 0].max())],
            "max_excursion": [float(np.abs(yuv[:, i] - med[i]).max()) for i in range(3)]}


def verdict(meas: dict, anchors: list[str]) -> str:
    for k in anchors:
        s = stats(meas[k]["yuv"])
        if s["Y_std"] > Y_STD_MAX or max(s["U_std"], s["V_std"]) > UV_STD_MAX:
            return "drifting"
    return "stable"


# ----------------------------------------------------------------- gains ----
def smooth(m: np.ndarray) -> np.ndarray:
    """Median over 5 frames, then mean over 9: kills sensor noise and flicker, keeps the slow hunt."""
    pad = np.pad(m, ((2, 2), (0, 0)), mode="edge")
    med = np.median(np.stack([pad[i:i + len(m)] for i in range(5)]), 0)
    pad = np.pad(med, ((4, 4), (0, 0)), mode="edge")
    return np.mean(np.stack([pad[i:i + len(m)] for i in range(9)]), 0)


def gains(lin: np.ndarray) -> np.ndarray:
    return np.clip(np.median(lin, 0) / smooth(lin), GAIN_LO, GAIN_HI)


def apply_gains(src: Path, out: Path, info: dict, gl: np.ndarray, gr: np.ndarray | None, xl: float, xr: float | None):
    W, H, n = info["w"], info["h"], len(gl)
    wx = (np.clip((np.arange(W) - xl) / (xr - xl), 0, 1) if gr is not None else np.zeros(W)).astype(np.float32)
    enc = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
           "-r", info["fps_str"], "-i", "-", "-i", str(src), "-map", "0:v", "-map", "1:a?", "-c:a", "copy",
           "-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p,"
           "setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv",
           "-c:v", "libx264", "-crf", "12", "-preset", "medium",
           "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv",
           "-movflags", "+faststart", str(out)]
    e = subprocess.Popen(enc, stdin=subprocess.PIPE)
    base = ((np.arange(W)[:, None] * 3 + np.arange(3)[None, :]) * 256).astype(np.int32)[None]   # (1,W,3)
    gr_ = gr if gr is not None else gl
    done = 0
    for i, f in enumerate(frames_rgb(src, info["pre"], info["range"], W, H)):
        if i >= n:
            break
        g = gl[i][None, :] * (1 - wx[:, None]) + gr_[i][None, :] * wx[:, None]                  # (W,3)
        # one 256-entry LUT per column x channel (gain is constant down a column): a single gather per frame
        lut = TO_GAM[np.clip(TO_LIN[None, None, :] * g[:, :, None] * (BINS - 1), 0, BINS - 1).astype(np.int32)]
        e.stdin.write(np.take(lut.reshape(-1), base + f).tobytes())
        done += 1
        if done % 300 == 0:
            print(f"  ... {done}/{n} frames", flush=True)
    e.stdin.close()
    e.wait()
    if e.returncode:
        sys.exit("ffmpeg encode failed")
    return done


# ---------------------------------------------------------------- outputs ----
def draw_boxes(src: Path, info: dict, regions: dict, out: Path) -> None:
    t = info["dur"] / 2
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", str(src), "-frames:v", "1",
                          "-vf", ",".join(c for c in (info["pre"], "format=rgb24") if c), "-f", "rawvideo", "-"],
                         capture_output=True).stdout
    # a decode-time rotation can differ from the probed size on odd files: fall back to a plain frame size
    im = Image.frombytes("RGB", (info["w"], info["h"]), raw[: info["w"] * info["h"] * 3])
    d = ImageDraw.Draw(im)
    colors = {"left": "#00e5ff", "right": "#ffd400", "control": "#ff3d71"}
    lw = max(3, info["w"] // 200)
    for k, (x, y, w, h) in regions.items():
        d.rectangle([x, y, x + w, y + h], outline=colors[k], width=lw)
        d.text((x + 6, y + 6), k, fill=colors[k])
    im.thumbnail((720, 1280))
    out.parent.mkdir(parents=True, exist_ok=True)
    im.save(out, quality=88)


def plot(before: dict, after: dict | None, out: Path) -> bool:
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        return False
    keys = list(before)
    fig, axes = plt.subplots(len(keys), 1, figsize=(12, 3 * len(keys)), sharex=True, squeeze=False)
    for ax, k in zip(axes[:, 0], keys):
        ax.plot(before[k]["yuv"][:, 0], label="before", color="#e4572e", lw=1.4)
        if after:
            ax.plot(after[k]["yuv"][:, 0], label="after", color="#6366F1", lw=1.4)
        ax.set_title(f"Y - {k}" + ("  (control, not an anchor)" if k == "control" else ""))
        ax.legend(loc="upper right")
    axes[-1, 0].set_xlabel("frame")
    fig.tight_layout()
    fig.savefig(out, dpi=100)
    return True


def parse_box(s: str | None):
    return tuple(int(v) for v in s.split(",")) if s else None


def fmt(s: dict) -> str:
    return (f"Y std {s['Y_std']:.2f}  U std {s['U_std']:.2f}  V std {s['V_std']:.2f}  "
            f"max excursion Y/U/V {s['max_excursion'][0]:.1f}/{s['max_excursion'][1]:.1f}/{s['max_excursion'][2]:.1f}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("source", type=Path)
    ap.add_argument("--edit-dir", type=Path, required=True)
    ap.add_argument("--apply", action="store_true", help="write <edit>/stable/<name>.mp4 (default is --check only)")
    ap.add_argument("--left", help="anchor override x,y,w,h in full-res pixels")
    ap.add_argument("--right", help="anchor override x,y,w,h in full-res pixels")
    ap.add_argument("--name", help="output stem (default: source stem)")
    a = ap.parse_args()
    src, edit = a.source.resolve(), a.edit_dir.resolve()
    info = probe(src)
    print(f"{src.name}: {info['w']}x{info['h']} (display) {info['fps']:.2f}fps {info['n']} frames, source range {info['range']}")

    reg = choose_regions(info, src, parse_box(a.left), parse_box(a.right))
    anchors = [k for k in ("left", "right") if k in reg]
    if not anchors:
        sys.exit("no static, textureless, mid-bright wall block found - pass --left/--right x,y,w,h")
    for k, r in reg.items():
        print(f"  {k:8s} x,y,w,h = {','.join(map(str, r))}")
    if len(anchors) == 1:
        print("  only one side qualified: single anchor, gain constant across x")
    draw_boxes(src, info, reg, edit / "verify" / "stabilize_anchors.jpg")

    before = measure(src, info["pre"], info["range"], info, reg)
    n = len(before[anchors[0]]["lin"])
    rep: dict = {"source": str(src), "frames": n, "regions": {k: list(v) for k, v in reg.items()},
                 "before": {k: stats(before[k]["yuv"]) for k in before}}
    for k in before:
        print(f"  before {k:8s} {fmt(rep['before'][k])}")
    v = verdict(before, anchors)
    rep["verdict"] = v
    print(f"VERDICT: {v}  (drifting = anchor Y std > {Y_STD_MAX} or U/V std > {UV_STD_MAX})")

    after = None
    if a.apply:
        if v == "stable":
            print("  note: stable source, applying anyway because --apply was passed")
        gl = gains(before["left"]["lin"]) if "left" in before else None
        gr = gains(before["right"]["lin"]) if "right" in before else None
        if gl is None:
            gl, gr = gr, None
        xl = reg["left"][0] + reg["left"][2] / 2 if "left" in reg else reg["right"][0] + reg["right"][2] / 2
        xr = reg["right"][0] + reg["right"][2] / 2 if gr is not None else None
        out = edit / "stable" / f"{a.name or src.stem}.mp4"
        out.parent.mkdir(parents=True, exist_ok=True)
        print(f"applying -> {out}")
        done = apply_gains(src, out, info, gl, gr, xl, xr)
        after = measure(out, "", "tv", info, reg)
        rep["after"] = {k: stats(after[k]["yuv"]) for k in after}
        rep["output"] = str(out)
        rep["gain_range"] = {"left": [gl.min(0).round(3).tolist(), gl.max(0).round(3).tolist()]}
        for k in after:
            print(f"  after  {k:8s} {fmt(rep['after'][k])}")
        oi = probe(out)
        print(f"  output: {oi['w']}x{oi['h']} {oi['fps']:.2f}fps {oi['n']} frames {oi['dur']:.3f}s "
              f"(source {info['w']}x{info['h']} {info['fps']:.2f}fps {info['n']} frames {info['dur']:.3f}s)")
        print(f"next: point the EDL `sources` at {out}")
    (edit / "verify").mkdir(parents=True, exist_ok=True)
    (edit / "verify" / "stabilize_report.json").write_text(json.dumps(rep, indent=1))
    if plot(before, after, edit / "verify" / "stabilize_light.png"):
        print(f"plot: {edit / 'verify' / 'stabilize_light.png'}")
    print(f"anchors preview: {edit / 'verify' / 'stabilize_anchors.jpg'}")


if __name__ == "__main__":
    main()
