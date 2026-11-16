#!/usr/bin/env python3
"""Eye-contact correction of a SOURCE, before the EDL exists.

  uv run python helpers/eye_contact.py <source> --edit-dir <edit>                  # analyse (default)
  uv run python helpers/eye_contact.py <source> --edit-dir <edit> --apply          # writes <edit>/stable/<name>.mp4
  ... [--strength 0.8] [--start s --duration s]   partial strength / work on an excerpt only

Needs the `eyes` extra: `uv sync --extra eyes` (MediaPipe Face Landmarker, Apache-2.0;
the ~4MB model downloads once to ~/.cache/cortai/models/).

Why this exists: a speaker who reads a phone teleprompter looks a few degrees off the
lens for the whole take, and the viewer reads it as "reading", not "talking to me".
Nothing in the grade or the cut can fix that, so the source itself is corrected.

What it does, and what it refuses to do:
  - Per frame, MediaPipe gives eye corners, lids, iris centre/radius, the eyeBlink and
    eyeLook blendshapes and the head pose. Gaze is the iris centre in the eye's own frame
    (corner-to-corner axis, in eye widths), the mean of both eyes.
  - The "on the lens" target is the neutral iris position (an anatomical prior, or the
    speaker's own when --lens-at names a moment they look into the lens) moved by the eye
    rotation the head pose needs to point at the camera, so a turned or bobbing head is
    not "corrected" into a stare.
  - Only the LOW-frequency drift is corrected: a centred (zero-lag) Gaussian over open-eye
    frames, bridged across blinks. Micro-saccades and reading flicks stay in the pixels,
    because the correction is a smooth displacement added on top of the real eye, never a
    resynthesis. Default strength 0.8 leaves a little of the original offset.
  - The displacement is a local cv2.remap confined to the eye aperture: the iris disc moves
    rigidly, only sclera stretches, no pixel is sampled across a lid margin, and on vertical
    moves the upper lid follows. Skin, lashes and the rest of the face are not touched.
    A vertical move is capped by the sclera visible under the iris: on a hooded eye that is
    looking down the lower lid already cuts the iris and a warp could only pinch it, so that
    part stays uncorrected (reported as "vertical part capped").
  - Blink sync: the correction is multiplied, frame by frame, by the lid openness of the
    real eye. It fades to 0 as the lid closes and comes back as it reopens, at the exact
    frames of the real blink (closed frames are copied untouched), with a 4-frame rise
    limit after a blink so the gaze settles instead of snapping.
  - A deliberate look-away (large sustained offset, e.g. looking at a screen being shown)
    fades the correction out instead of fighting it. No face, a turned head, a low
    landmark confidence: no correction, with smooth ramps at the edges.

Analysis (no flag) prints the gaze drift and a verdict `on-lens` / `drifting` (drifting =
median low-frequency offset >= DRIFT_MIN eye widths on open frames) and writes a debug
sheet. --apply also writes the corrected file and RE-MEASURES it with the landmarker
(numbers first, Hard Rule 12): offset before/after, blinks before/after with per-blink
timing, eye-region temporal jitter, high-frequency gaze kept, % corrected/skipped, and a
before/after contact sheet of the eyes (incl. just before/during/after a blink).
Reports land in <edit>/verify/.

Chaining with stabilize_light.py: pass the light-stabilised `<edit>/stable/<name>.mp4`
as the source. The output path is the same file, so the light-only version is kept as
`<edit>/stable/<name>.light.mp4` and reused as input on a re-run (never corrected twice).
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw

os.environ.setdefault("GLOG_minloglevel", "2")       # MediaPipe / TFLite start-up chatter
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")

sys.path.insert(0, str(Path(__file__).resolve().parent))
from stabilize_light import probe  # noqa: E402

MODEL_URL = ("https://storage.googleapis.com/mediapipe-models/face_landmarker/"
             "face_landmarker/float16/latest/face_landmarker.task")
MODEL_PATH = Path.home() / ".cache" / "cortai" / "models" / "face_landmarker.task"
DET_W = 720                 # landmarker input width; landmarks are normalised, mapped back to full res

# MediaPipe 478-point mesh. "A" = the eye on the IMAGE left (subject's right).
EYES = {
    "A": {"corners": (33, 133), "iris": 468, "ring": (469, 470, 471, 472),
          "lids": ((159, 145), (158, 153), (160, 144)),
          "contour": (33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7),
          "upper": (33, 246, 161, 160, 159, 158, 157, 173, 133)},
    "B": {"corners": (362, 263), "iris": 473, "ring": (474, 475, 476, 477),
          "lids": ((386, 374), (385, 380), (387, 373)),
          "contour": (362, 398, 384, 385, 386, 387, 388, 466, 263, 249, 390, 373, 374, 380, 381, 382),
          "upper": (362, 398, 384, 385, 386, 387, 388, 466, 263)},
}
NEEDED = sorted({i for e in EYES.values() for k in ("corners", "ring", "contour") for i in e[k]}
                | {e["iris"] for e in EYES.values()} | {i for e in EYES.values() for p in e["lids"] for i in p})

K_EYE = 0.36                # iris shift per unit sin(eye rotation), in eye widths (~10mm arm / ~28mm eye)
# Iris centre vs the corner line when looking along the head's forward axis (eye widths, +down).
# Anatomical prior (pupil ~1mm above the canthal line). The eyeLook blendshapes were tried as a
# per-speaker calibration and rejected: on hooded lids eyeLookDown reads the lid, not the eye,
# and the intercept put the target BELOW a speaker who was visibly reading under the lens.
# --lens-at <t> (a moment the speaker looks into the lens) replaces this prior and is always better.
NEUTRAL_Y = -0.035
SIGMA_S = 0.35              # low-frequency drift: centred Gaussian sigma, seconds
DRIFT_MIN = 0.03            # verdict threshold, eye widths (~5 deg)
AWAY_LO, AWAY_HI = 0.13, 0.20   # look-away fade: full correction below LO, none above HI (eye widths)
MAX_SHIFT = 0.11            # hard cap of the applied shift, eye widths
LID_FOLLOW = 1.0            # upper lid margin follows a vertical iris move 1:1, fading out over the lid skin
V_ROOM = 0.6                # vertical move capped to this fraction of the sclera visible under the iris
OPEN_LO, OPEN_HI = 0.55, 0.85   # openness ratio -> blink gate 0..1
SETTLE_FRAMES = 4           # rise limit of the gate after a blink
YAW_MAX, PITCH_MAX = 28.0, 22.0


# ------------------------------------------------------------------ io ----
def ensure_model() -> Path:
    if MODEL_PATH.exists() and MODEL_PATH.stat().st_size > 1_000_000:
        return MODEL_PATH
    import requests
    print(f"downloading Face Landmarker model -> {MODEL_PATH}")
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    r = requests.get(MODEL_URL, timeout=120)
    r.raise_for_status()
    tmp = MODEL_PATH.with_suffix(".part")
    tmp.write_bytes(r.content)
    tmp.replace(MODEL_PATH)
    return MODEL_PATH


def decode(src: Path, info: dict, start: float, dur: float | None):
    """Yield full-res (H, W, 3) uint8 RGB frames of [start, start+dur)."""
    W, H = info["w"], info["h"]
    chain = [c for c in (info["pre"],) if c]
    chain += [f"scale={W}:{H}:flags=accurate_rnd:in_range={info['range']}:in_color_matrix=bt709", "format=rgb24"]
    cmd = ["ffmpeg", "-v", "fatal"] + (["-ss", f"{start:.3f}"] if start else []) + ["-i", str(src)]
    cmd += (["-t", f"{dur:.3f}"] if dur else []) + ["-vf", ",".join(chain), "-f", "rawvideo", "-"]
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE)
    size = W * H * 3
    try:
        while True:
            b = p.stdout.read(size)
            if len(b) < size:
                break
            yield np.frombuffer(b, np.uint8).reshape(H, W, 3)
    finally:
        p.stdout.close()
        p.kill()
        p.wait()


def encoder(src: Path, out: Path, info: dict, start: float, dur: float | None) -> subprocess.Popen:
    W, H = info["w"], info["h"]
    a_in = (["-ss", f"{start:.3f}"] if start else []) + (["-t", f"{dur:.3f}"] if dur else []) + ["-i", str(src)]
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
           "-r", info["fps_str"], "-i", "-"] + a_in + [
           "-map", "0:v", "-map", "1:a?", "-c:a", "copy",
           "-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p,"
           "setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv",
           "-c:v", "libx264", "-crf", "12", "-preset", "medium",
           "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv",
           "-movflags", "+faststart", str(out)]
    return subprocess.Popen(cmd, stdin=subprocess.PIPE)


# ----------------------------------------------------------- landmarks ----
def landmarks(src: Path, info: dict, start: float, dur: float | None, cache: Path | None) -> dict:
    """Per-frame landmark pass. Cached in `cache` (keyed on source size+mtime+window)."""
    key = f"{src.stat().st_size}:{src.stat().st_mtime_ns}:{start}:{dur}"
    if cache and cache.exists():
        z = np.load(cache, allow_pickle=False)
        if str(z["key"]) == key:
            return {k: z[k] for k in z.files if k != "key"}
    import mediapipe as mp
    from mediapipe.tasks.python import BaseOptions
    from mediapipe.tasks.python.vision import FaceLandmarker, FaceLandmarkerOptions, RunningMode
    opts = FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path=str(ensure_model())),
                                 running_mode=RunningMode.VIDEO, num_faces=1,
                                 min_face_detection_confidence=0.5, min_face_presence_confidence=0.5,
                                 min_tracking_confidence=0.5, output_face_blendshapes=True,
                                 output_facial_transformation_matrixes=True)
    W, H = info["w"], info["h"]
    dw = min(DET_W, W)
    dh = round(H * dw / W)
    pts, bs, mats, ok = [], [], [], []
    names = None
    with FaceLandmarker.create_from_options(opts) as lm:
        for i, f in enumerate(decode(src, info, start, dur)):
            small = cv2.resize(f, (dw, dh), interpolation=cv2.INTER_AREA)
            r = lm.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(small)),
                                    int(round(i * 1000 / info["fps"])))
            if r.face_landmarks:
                L = r.face_landmarks[0]
                pts.append([(L[j].x * W, L[j].y * H) for j in NEEDED])
                b = r.face_blendshapes[0]
                names = names or [c.category_name for c in b]
                bs.append([c.score for c in b])
                mats.append(np.asarray(r.facial_transformation_matrixes[0], np.float32))
                ok.append(True)
            else:
                pts.append(np.full((len(NEEDED), 2), np.nan))
                bs.append(np.zeros(52))
                mats.append(np.eye(4, dtype=np.float32))
                ok.append(False)
            if (i + 1) % 300 == 0:
                print(f"  ... landmarks {i + 1} frames", flush=True)
    d = {"pts": np.asarray(pts, np.float32), "bs": np.asarray(bs, np.float32),
         "mat": np.asarray(mats, np.float32), "ok": np.asarray(ok), "idx": np.asarray(NEEDED),
         "bs_names": np.asarray(names or [""] * 52)}
    if cache:
        cache.parent.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(cache, key=np.asarray(key), **d)
    return d


def P(d: dict, j: int) -> np.ndarray:
    """(n, 2) track of mesh point j."""
    return d["pts"][:, int(np.where(d["idx"] == j)[0][0])]


# ------------------------------------------------------------- features ----
def features(d: dict) -> dict:
    """Gaze (eye widths, mean of both eyes), openness, eye geometry and head pose per frame."""
    n = len(d["ok"])
    eyes = {}
    for k, e in EYES.items():
        a, b = P(d, e["corners"][0]), P(d, e["corners"][1])
        w = np.linalg.norm(b - a, axis=1)
        u = (b - a) / np.maximum(w, 1e-6)[:, None]
        v = np.stack([-u[:, 1], u[:, 0]], 1)                       # image-down perpendicular
        mid = (a + b) / 2
        iris = P(d, e["iris"])
        rel = iris - mid
        g = np.stack([(rel * u).sum(1), (rel * v).sum(1)], 1) / np.maximum(w, 1e-6)[:, None]
        r = np.mean([np.linalg.norm(P(d, j) - iris, axis=1) for j in e["ring"]], 0)
        op = np.mean([((P(d, lo) - P(d, up)) * v).sum(1) for up, lo in e["lids"]], 0) / np.maximum(w, 1e-6)
        # sclera below the iris: lower-lid margin under the iris centre minus the iris bottom (px).
        # Room for a vertical move without pushing the iris into (or dragging it off) the lower lid.
        cont = np.stack([P(d, j) for j in e["contour"]], 1)                 # (n, m, 2)
        lowr = cont[:, len(e["upper"]) - 1:] - mid[:, None]
        lu, lv = (lowr * u[:, None]).sum(2), (lowr * v[:, None]).sum(2)
        iu = (rel * u).sum(1)
        room = np.full(n, np.nan)
        for t in range(n):
            if np.isfinite(iu[t]):
                o = np.argsort(lu[t])
                room[t] = np.interp(iu[t], lu[t][o], lv[t][o]) - ((rel[t] * v[t]).sum() + r[t])
        eyes[k] = {"w": w, "u": u, "v": v, "g": g, "r": r, "open": op, "iris": iris, "mid": mid, "room": room}
    names = [str(s) for s in d["bs_names"]]
    bsv = lambda nm: d["bs"][:, names.index(nm)] if nm in names else np.zeros(n)  # noqa: E731
    blink = np.maximum(bsv("eyeBlinkLeft"), bsv("eyeBlinkRight"))

    # head pose -> where the camera is, seen from the head (radians, image-aligned: +x right, +y down)
    R = d["mat"][:, :3, :3]
    t = d["mat"][:, :3, 3]
    c = -t / np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-6)
    ch = np.einsum("nji,nj->ni", R, c)                              # R^T c
    cam_yaw = np.arctan2(ch[:, 0], ch[:, 2])
    cam_pitch = np.arctan2(-ch[:, 1], ch[:, 2])                     # mediapipe y is up
    g = (eyes["A"]["g"] + eyes["B"]["g"]) / 2
    open_ = (eyes["A"]["open"] + eyes["B"]["open"]) / 2
    return {"eyes": eyes, "g": g, "open": open_, "blink": blink,
            "cam": np.stack([cam_yaw, cam_pitch], 1), "ok": d["ok"].copy(), "n": n}


def gauss_fill(x: np.ndarray, m: np.ndarray, sigma: float) -> np.ndarray:
    """Centred (zero-lag) Gaussian average of x over the frames where m, evaluated everywhere."""
    r = int(3 * sigma) + 1
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    mw = m.astype(np.float64)
    xs = np.where(m[:, None], x, 0.0) if x.ndim == 2 else np.where(m, x, 0.0)
    den = np.convolve(np.pad(mw, r), k, "valid")
    if x.ndim == 2:
        num = np.stack([np.convolve(np.pad(xs[:, i], r), k, "valid") for i in range(x.shape[1])], 1)
        return num / np.maximum(den, 1e-9)[:, None]
    return np.convolve(np.pad(xs, r), k, "valid") / np.maximum(den, 1e-9)


def smoothstep(lo: float, hi: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def blink_events(open_ratio: np.ndarray, blink: np.ndarray, ok: np.ndarray) -> list[list[int]]:
    """Runs of closed frames: [first, last] (inclusive)."""
    closed = ok & ((open_ratio < 0.5) | (blink > 0.5))
    ev, s = [], None
    for i, c in enumerate(closed):
        if c and s is None:
            s = i
        if not c and s is not None:
            ev.append([s, i - 1])
            s = None
    if s is not None:
        ev.append([s, len(closed) - 1])
    return ev


def plan(F: dict, fps: float, strength: float, lens_at: list[float] | None = None) -> dict:
    """Target, drift, gates and the per-frame correction (eye widths, image u/v axes)."""
    n, ok = F["n"], F["ok"].copy()
    yaw, pitch = np.degrees(F["cam"][:, 0]), np.degrees(F["cam"][:, 1])
    ok &= (np.abs(yaw) < YAW_MAX) & (np.abs(pitch) < PITCH_MAX)
    ok &= np.isfinite(F["g"]).all(1) & np.isfinite(F["open"])
    for e in F["eyes"].values():
        ok &= np.nan_to_num(e["w"]) > 18
    ref = float(np.median(F["open"][ok])) if ok.any() else 1.0
    ratio = np.nan_to_num(F["open"] / ref)
    gate_b = smoothstep(OPEN_LO, OPEN_HI, ratio) * (1 - smoothstep(0.35, 0.6, F["blink"]))
    gate_b[~ok] = 0
    usable = ok & (gate_b > 0.95)

    # neutral iris position (looking along the head's forward axis), then the head-pose term
    tgt_head = K_EYE * np.stack([np.sin(F["cam"][:, 0]), np.sin(F["cam"][:, 1])], 1)
    g_rel = F["g"] - tgt_head
    g0 = np.array([0.0, NEUTRAL_Y])
    lens_frames = []
    for t in lens_at or []:
        i = int(round(t * fps))
        lens_frames += [j for j in range(i - int(0.2 * fps), i + int(0.2 * fps) + 1) if 0 <= j < n and usable[j]]
    if lens_frames:
        g0 = np.median(g_rel[lens_frames], 0)
    target = g0[None] + tgt_head
    off = np.nan_to_num(F["g"] - target)
    drift = gauss_fill(off, usable, SIGMA_S * fps)
    mag = np.linalg.norm(drift, axis=1)
    away = 1 - smoothstep(AWAY_LO, AWAY_HI, mag)
    away = gauss_fill(away, np.ones(n, bool), 0.12 * fps)
    conf = ok.astype(float) * smoothstep(0.5, 1.0, gauss_fill(ok.astype(float), np.ones(n, bool), 0.15 * fps))
    gate = gate_b.copy()
    for i in range(1, n):                      # settle: rise limited after a blink, closing is immediate
        gate[i] = min(gate_b[i], gate[i - 1] + 1.0 / SETTLE_FRAMES) if gate_b[i] > gate[i - 1] else gate_b[i]
    corr = -strength * drift * (away * conf * gate)[:, None]
    cm = np.linalg.norm(corr, axis=1)
    corr *= np.minimum(1, MAX_SHIFT / np.maximum(cm, 1e-9))[:, None]
    # A vertical move needs visible sclera under the iris to stretch or squeeze; where the lower
    # lid already cuts the iris (hooded eye, looking down) a warp can only pinch the iris into a
    # drop shape, so the vertical part is capped by that room (both eyes) and the cap is reported.
    room = np.minimum(*(np.nan_to_num(F["eyes"][k]["room"]) / np.maximum(F["eyes"][k]["w"], 1) for k in ("A", "B")))
    vmax = V_ROOM * np.maximum(room, 0)
    want_v = corr[:, 1].copy()
    corr[:, 1] = np.clip(corr[:, 1], -vmax, vmax)
    v_capped = np.abs(want_v) > np.abs(corr[:, 1]) + 0.004
    return {"ok": ok, "usable": usable, "ratio": ratio, "gate": gate, "away": away, "conf": conf,
            "g0": g0, "target": target, "off": off, "drift": drift, "corr": corr, "ref_open": ref, "v_capped": v_capped,
            "blinks": blink_events(ratio, F["blink"], ok)}


# ---------------------------------------------------------------- warp ----
def warp_eye(img: np.ndarray, d: dict, e: str, i: int, F: dict, c: np.ndarray) -> None:
    """In-place local warp of one eye: iris moved by c (eye widths, along the eye's u/v axes).

    The iris disc translates RIGIDLY (weight 1 on the whole disc, so it never pinches into a
    drop shape). Between the disc and the lid margins the weight is the harmonic blend
    d_margin / (d_margin + d_disc): 1 on the iris, 0 on the margin, so only sclera stretches.
    No pixel samples across a margin (|move| < distance to it), so lashes never smear into the
    eye. Sideways moves anchor every margin (lids do not move sideways with the eye). Vertical
    moves anchor only the lower margin: the upper lid margin travels with the iris, as a real
    lid does, fading to 0 over ~0.3 eye widths of lid skin."""
    E = F["eyes"][e]
    w, u, v = float(E["w"][i]), E["u"][i], E["v"][i]
    dh, dv = float(c[0] * w), float(c[1] * w)                     # px along u (sideways) and v (down)
    if abs(dh) < 0.05 and abs(dv) < 0.05:
        return
    H, W = img.shape[:2]
    cont = np.array([P(d, j)[i] for j in EYES[e]["contour"]], np.float32)
    nu = len(EYES[e]["upper"])
    upper = cont[:nu]
    lower = np.concatenate([cont[nu - 1:], cont[:1]])
    x0, y0 = np.floor(cont.min(0) - [0.45 * w, 0.6 * w]).astype(int)
    x1, y1 = np.ceil(cont.max(0) + [0.45 * w, 0.35 * w]).astype(int)
    x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, W), min(y1, H)
    if x1 - x0 < 8 or y1 - y0 < 8:
        return
    roi = img[y0:y1, x0:x1]
    h_, w_ = roi.shape[:2]
    off = np.array([x0, y0], np.float32)
    feather = max(1.0, 0.035 * w)

    def dist_to(line: np.ndarray, closed: bool = False) -> np.ndarray:
        m = np.ones((h_, w_), np.uint8)
        cv2.polylines(m, [np.round((line - off) * 4).astype(np.int32)], closed, 0, 1, cv2.LINE_8, shift=2)
        return cv2.distanceTransform(m, cv2.DIST_L2, 3)

    inside = np.zeros((h_, w_), np.uint8)
    cv2.fillPoly(inside, [np.round((cont - off) * 4).astype(np.int32)], 1, lineType=cv2.LINE_8, shift=2)
    ins = inside.astype(np.float32)
    du, dl = dist_to(upper), dist_to(lower)
    yy, xx = np.mgrid[0:h_, 0:w_].astype(np.float32)
    ic = E["iris"][i] - off
    r = max(float(E["r"][i]), 0.12 * w)
    disc = np.zeros((h_, w_), np.uint8)
    cv2.circle(disc, (int(round(ic[0] * 4)), int(round(ic[1] * 4))), int(round((r + 1) * 4)), 1, -1, cv2.LINE_8, shift=2)
    disc &= inside
    ddisc = cv2.distanceTransform(1 - disc, cv2.DIST_L2, 3)
    dm = dist_to(cont, True)
    rad_l = np.exp(-((xx - ic[0]) ** 2) / (2 * (0.5 * w) ** 2))  # lid follow fades sideways

    wh = ins * dm / (dm + ddisc + 1e-3)
    wh = np.minimum(wh, 0.8 * dm / max(abs(dh), 1e-3))
    wv = ins * dl / (dl + ddisc + 1e-3)
    wv = np.minimum(wv, 0.8 * dl / max(abs(dv), 1e-3))
    above = (1 - ins) * (du < dl)
    wv = wv + LID_FOLLOW * above * (1 - smoothstep(0.0, 0.3 * w, du)) * rad_l
    wh = cv2.GaussianBlur(wh, (0, 0), 0.5 * feather)
    wv = cv2.GaussianBlur(wv, (0, 0), 0.5 * feather)
    mx = xx - u[0] * dh * wh - v[0] * dv * wv
    my = yy - u[1] * dh * wh - v[1] * dv * wv
    roi[:] = cv2.remap(roi, mx.astype(np.float32), my.astype(np.float32), cv2.INTER_CUBIC,
                       borderMode=cv2.BORDER_REFLECT)


# ------------------------------------------------------------- reports ----
def eye_box(F: dict, i: int) -> tuple[int, int, int, int]:
    """Both eyes, tight: outer corners +0.25 eye width, 0.55 above / 0.35 below the corner lines."""
    a, b = F["eyes"]["A"], F["eyes"]["B"]
    w = (a["w"][i] + b["w"][i]) / 2
    x0, x1 = a["mid"][i][0] - 0.75 * w, b["mid"][i][0] + 0.75 * w
    ys = (a["mid"][i][1], b["mid"][i][1])
    return int(max(x0, 0)), int(max(min(ys) - 0.55 * w, 0)), int(x1), int(max(ys) + 0.35 * w)


def pick_sheet_frames(pl: dict, n: int) -> list[tuple[int, str]]:
    cm = np.linalg.norm(pl["corr"], axis=1)
    out: list[tuple[int, str]] = []
    full = [b for b in pl["blinks"] if b[0] > 3 and b[1] < n - 4]
    if full:
        b = max(full, key=lambda b: cm[max(b[0] - 6, 0)])      # a blink inside a corrected stretch
        out += [(b[0] - 3, "before blink"), ((b[0] + b[1]) // 2, "blink"), (b[1] + 2, "reopening"), (b[1] + 6, "settled")]
    order = np.argsort(-cm)
    for q in np.linspace(0, n - 1, 6).astype(int)[1:-1]:
        win = order[np.abs(order - q) < n / 8][:1]
        if len(win):
            out.append((int(win[0]), "corrected"))
    seen, res = set(), []
    for i, lab in sorted(out):
        if 0 <= i < n and i not in seen:
            seen.add(i)
            res.append((i, lab))
    return res


def sheet(rows: list[tuple[str, np.ndarray, np.ndarray | None]], out: Path) -> None:
    cw = 900                    # upscaled on purpose: a 4-6px iris move must be visible on the sheet
    ims = []
    for lab, a, b in rows:
        pa = Image.fromarray(a).resize((cw, int(a.shape[0] * cw / a.shape[1])), Image.LANCZOS)
        row = Image.new("RGB", (cw * (2 if b is not None else 1) + 6, pa.height + 26), "#111")
        row.paste(pa, (0, 26))
        if b is not None:
            row.paste(Image.fromarray(b).resize(pa.size, Image.LANCZOS), (cw + 6, 26))
        dr = ImageDraw.Draw(row)
        dr.text((6, 6), lab, fill="#ffd400")
        if b is not None:
            dr.text((cw + 12, 6), "after", fill="#00e5ff")
        ims.append(row)
    W = max(i.width for i in ims)
    canvas = Image.new("RGB", (W, sum(i.height + 4 for i in ims)), "#000")
    y = 0
    for i in ims:
        canvas.paste(i, (0, y))
        y += i.height + 4
    out.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out, quality=90)


def offset_stats(off: np.ndarray, m: np.ndarray) -> dict:
    mag = np.linalg.norm(off[m], axis=1) if m.any() else np.zeros(1)
    deg = np.degrees(np.arcsin(np.clip(mag / K_EYE, 0, 1)))
    return {"mean": float(mag.mean()), "p95": float(np.percentile(mag, 95)),
            "mean_deg": float(deg.mean()), "p95_deg": float(np.percentile(deg, 95)),
            "mean_xy": [float(v) for v in off[m].mean(0)] if m.any() else [0.0, 0.0]}


def hf_std(g: np.ndarray, m: np.ndarray, fps: float) -> float:
    lf = gauss_fill(g, m, SIGMA_S * fps)
    return float(np.linalg.norm((g - lf)[m], axis=1).std()) if m.any() else 0.0


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("source", type=Path)
    ap.add_argument("--edit-dir", type=Path, required=True)
    ap.add_argument("--apply", action="store_true", help="write the corrected file (default: analyse only)")
    ap.add_argument("--strength", type=float, default=0.8, help="fraction of the low-frequency drift removed (0-1)")
    ap.add_argument("--start", type=float, default=0.0, help="excerpt start, s (test runs)")
    ap.add_argument("--duration", type=float, default=None, help="excerpt length, s (test runs)")
    ap.add_argument("--lens-at", type=lambda s: [float(v) for v in s.split(",")], default=None,
                    help="time(s) in the excerpt, comma-separated, where the speaker looks INTO the lens: calibrates the target")
    ap.add_argument("--name", help="output stem (default: source stem)")
    a = ap.parse_args()
    src, edit = a.source.resolve(), a.edit_dir.resolve()
    excerpt = bool(a.start or a.duration)
    stem = a.name or src.stem.removesuffix(".light")
    out = (edit / "verify" / f"eye_contact_excerpt_{a.start:g}s.mp4") if excerpt else (edit / "stable" / f"{stem}.mp4")
    light = edit / "stable" / f"{stem}.light.mp4"
    if a.apply and not excerpt and src == out.resolve():
        if not light.exists():
            src.rename(light)
            print(f"keeping the light-only version as {light}")
        src = light
    elif light.exists() and src == out.resolve():
        src = light                                  # analysis of an already-corrected file: read the input it came from
    info = probe(src)
    fps = info["fps"]
    vdir = edit / "verify"
    tag = f"_{a.start:g}s" if excerpt else ""
    print(f"{src.name}: {info['w']}x{info['h']} {fps:.2f}fps {info['n']} frames" +
          (f", excerpt {a.start:g}s +{a.duration or 'end'}" if excerpt else ""))

    d = landmarks(src, info, a.start, a.duration, vdir / f"eye_contact_landmarks_{stem}{tag}.npz")
    F = features(d)
    n = F["n"]
    pl = plan(F, fps, a.strength, a.lens_at)
    face = float(F["ok"].mean())
    lf = np.linalg.norm(pl["drift"][pl["usable"]], axis=1) if pl["usable"].any() else np.zeros(1)
    drifting = float(np.median(lf)) >= DRIFT_MIN
    corrected = np.linalg.norm(pl["corr"], axis=1) > 0.004
    rep: dict = {"source": str(src), "frames": n, "fps": fps, "strength": a.strength,
                 "face_frames_pct": round(100 * face, 1), "usable_pct": round(100 * float(pl["usable"].mean()), 1),
                 "neutral_g0": pl["g0"].round(4).tolist(),
                 "drift_lf_median": float(np.median(lf)), "drift_lf_p95": float(np.percentile(lf, 95)),
                 "offset_before": offset_stats(pl["off"], pl["usable"]),
                 "blinks": len(pl["blinks"]), "lookaway_pct": round(100 * float((pl["away"] < 0.5)[pl["ok"]].mean()), 1),
                 "corrected_pct": round(100 * float(corrected.mean()), 1),
                 "skipped_pct": round(100 * float((~pl["ok"]).mean()), 1),
                 "vertical_capped_pct": round(100 * float(pl["v_capped"][pl["ok"]].mean()), 1)}
    ob = rep["offset_before"]
    print(f"  face {rep['face_frames_pct']}%  usable (open, frontal) {rep['usable_pct']}%  blinks {rep['blinks']}")
    print(f"  gaze offset from lens: mean {ob['mean']:.3f} ew ({ob['mean_deg']:.1f} deg)  p95 {ob['p95']:.3f} ew "
          f"({ob['p95_deg']:.1f} deg)  mean x/y {ob['mean_xy'][0]:+.3f}/{ob['mean_xy'][1]:+.3f} (+x right, +y down)")
    print(f"  low-frequency drift: median {rep['drift_lf_median']:.3f} ew  p95 {rep['drift_lf_p95']:.3f} ew;  "
          f"look-away {rep['lookaway_pct']}%  would correct {rep['corrected_pct']}%  skip {rep['skipped_pct']}%")
    print(f"  vertical part capped by lid room on {rep['vertical_capped_pct']}% of frames (lower lid cuts the iris)")
    rep["verdict"] = "drifting" if drifting else "on-lens"
    print(f"VERDICT: {rep['verdict']}  (drifting = median low-frequency offset >= {DRIFT_MIN} eye widths)")

    frames = pick_sheet_frames(pl, n)
    want = {i for i, _ in frames}
    crops_b: dict[int, np.ndarray] = {}
    crops_a: dict[int, np.ndarray] = {}

    if not a.apply:
        for i, f in enumerate(decode(src, info, a.start, a.duration)):
            if i in want and pl["ok"][i]:
                im = f.copy()
                for e in ("A", "B"):
                    E = F["eyes"][e]
                    w = float(E["w"][i])
                    tp = E["mid"][i] + (pl["target"][i][0] * E["u"][i] + pl["target"][i][1] * E["v"][i]) * w
                    cv2.circle(im, tuple(np.round(E["iris"][i]).astype(int)), max(2, int(E["r"][i])), (255, 61, 113), 2)
                    cv2.drawMarker(im, tuple(np.round(tp).astype(int)), (0, 229, 255), cv2.MARKER_CROSS, int(0.15 * w), 2)
                x0, y0, x1, y1 = eye_box(F, i)
                crops_b[i] = im[max(y0, 0):y1, max(x0, 0):x1]
            if i > max(want, default=0):
                break
        rows = [(f"t={a.start + i / fps:.2f}s {lab}  iris (pink) / lens target (cyan)", crops_b[i], None)
                for i, lab in frames if i in crops_b]
        if rows:
            sheet(rows, vdir / f"eye_contact_debug{tag}.jpg")
            print(f"debug sheet: {vdir / f'eye_contact_debug{tag}.jpg'}")
    else:
        out.parent.mkdir(parents=True, exist_ok=True)
        print(f"applying (strength {a.strength}) -> {out}")
        enc = encoder(src, out, info, a.start, a.duration)
        jit_b, jit_a, prev_b, prev_a = [], [], None, None
        box0 = None
        done = 0
        for i, f in enumerate(decode(src, info, a.start, a.duration)):
            if i >= n:
                break
            g = f.copy()
            if np.linalg.norm(pl["corr"][i]) > 0.004:
                for e in ("A", "B"):
                    warp_eye(g, d, e, i, F, pl["corr"][i])
            enc.stdin.write(g.tobytes())
            if pl["ok"][i]:
                box = eye_box(F, i)
                box0 = box0 or box
                x0, y0, x1, y1 = box0                      # fixed box: temporal jitter of the eye region
                yb = f[y0:y1, x0:x1].mean(2)
                ya = g[y0:y1, x0:x1].mean(2)
                if prev_b is not None and prev_b.shape == yb.shape:
                    jit_b.append(float(np.abs(yb - prev_b).mean()))
                    jit_a.append(float(np.abs(ya - prev_a).mean()))
                prev_b, prev_a = yb, ya
                if i in want:
                    x0, y0, x1, y1 = box
                    crops_b[i], crops_a[i] = f[y0:y1, x0:x1].copy(), g[y0:y1, x0:x1].copy()
            else:
                prev_b = prev_a = None
            done += 1
            if done % 300 == 0:
                print(f"  ... {done}/{n} frames", flush=True)
        enc.stdin.close()
        enc.wait()
        if enc.returncode:
            sys.exit("ffmpeg encode failed")

        print("re-measuring the output with the landmarker ...")
        oinfo = probe(out)
        d2 = landmarks(out, oinfo, 0.0, None, None)
        F2 = features(d2)
        n2 = F2["n"]
        m = pl["usable"][:n2] & F2["ok"]
        off_after = np.nan_to_num(F2["g"] - pl["target"][:n2])
        ratio2 = np.nan_to_num(F2["open"] / pl["ref_open"])
        bl2 = blink_events(ratio2, F2["blink"], F2["ok"] & pl["ok"][:n2])
        bl1 = [b for b in pl["blinks"]]
        pairs = []
        for b in bl1:
            near = [c for c in bl2 if c[0] <= b[1] + 2 and c[1] >= b[0] - 2]
            pairs.append([b, near[0] if near else None])
        dstart = [abs(p[0][0] - p[1][0]) for p in pairs if p[1]]
        dend = [abs(p[0][1] - p[1][1]) for p in pairs if p[1]]
        rep["offset_after"] = offset_stats(off_after, m)
        rep["offset_before_same_frames"] = offset_stats(pl["off"][:n2], m)
        rep["blinks_after"] = len(bl2)
        rep["blink_timing_max_diff_frames"] = [max(dstart, default=0), max(dend, default=0)]
        rep["blinks_unmatched"] = sum(1 for p in pairs if not p[1])
        rep["jitter_before"], rep["jitter_after"] = float(np.mean(jit_b or [0])), float(np.mean(jit_a or [0]))
        rep["jitter_ratio"] = rep["jitter_after"] / max(rep["jitter_before"], 1e-6)
        rep["hf_gaze_std_before"] = hf_std(F["g"][:n2], m, fps)
        rep["hf_gaze_std_after"] = hf_std(F2["g"], m, fps)
        rep["frames_out"], rep["fps_out"] = oinfo["n"], oinfo["fps"]
        rep["output"] = str(out)
        b0, a0 = rep["offset_before_same_frames"], rep["offset_after"]
        print(f"  offset  before mean {b0['mean']:.3f} ew ({b0['mean_deg']:.1f} deg) p95 {b0['p95']:.3f} ({b0['p95_deg']:.1f} deg)"
              f"  ->  after mean {a0['mean']:.3f} ew ({a0['mean_deg']:.1f} deg) p95 {a0['p95']:.3f} ({a0['p95_deg']:.1f} deg)")
        print(f"  blinks  before {len(bl1)}  after {len(bl2)}  unmatched {rep['blinks_unmatched']}  "
              f"max timing diff start/end {rep['blink_timing_max_diff_frames']} frames")
        print(f"  eye-region jitter {rep['jitter_before']:.3f} -> {rep['jitter_after']:.3f} (x{rep['jitter_ratio']:.3f});  "
              f"HF gaze std {rep['hf_gaze_std_before']:.4f} -> {rep['hf_gaze_std_after']:.4f} (micro-saccades kept)")
        print(f"  frames out {oinfo['n']} @ {oinfo['fps']:.3f}fps  (in {n} @ {fps:.3f}fps)")
        fails = []
        if len(bl2) != len(bl1) or rep["blinks_unmatched"]:
            fails.append("blink count changed")
        if max(rep["blink_timing_max_diff_frames"]) > 1:
            fails.append("blink timing moved")
        if rep["jitter_ratio"] > 1.15:
            fails.append("eye-region flicker")
        if oinfo["n"] != n or abs(oinfo["fps"] - fps) > 1e-3:
            fails.append("frame count/fps changed")
        if drifting and a0["mean"] > 0.85 * b0["mean"]:
            fails.append("offset barely reduced")
        rep["apply_verdict"] = "FAIL: " + ", ".join(fails) if fails else "PASS"
        print(f"APPLY VERDICT: {rep['apply_verdict']}")
        rows = []
        for i, lab in frames:
            if i in crops_b:
                rows.append((f"t={a.start + i / fps:.2f}s {lab}  corr {np.linalg.norm(pl['corr'][i]):.3f} ew  "
                             f"open {pl['ratio'][i]:.2f}  before", crops_b[i], crops_a[i]))
        if rows:
            sheet(rows, vdir / f"eye_contact_sheet{tag}.jpg")
            print(f"contact sheet: {vdir / f'eye_contact_sheet{tag}.jpg'}")
        if not excerpt and not fails:
            print(f"next: point the EDL `sources` at {out}")
        elif not excerpt:
            print(f"do NOT use {out}: cut from {src}")
    vdir.mkdir(parents=True, exist_ok=True)
    (vdir / f"eye_contact_report{tag}.json").write_text(json.dumps(rep, indent=1))
    np.savez_compressed(vdir / f"eye_contact_curves{tag}.npz", off=pl["off"], drift=pl["drift"], corr=pl["corr"],
                        gate=pl["gate"], away=pl["away"], conf=pl["conf"], ratio=pl["ratio"], ok=pl["ok"])
    print(f"report: {vdir / f'eye_contact_report{tag}.json'}")


if __name__ == "__main__":
    main()
