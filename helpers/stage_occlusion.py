"""How much of each stage item does the speaker's silhouette cover?

Every stage item (edit-data.json `stage[]`) and hero word (`captions.hero[]`)
is measured against the person matte, so the agent knows BEFORE the render which
graphics sit under the speaker's body:

    uv run python helpers/stage_occlusion.py <edit> [--items 0,3] [--samples 3]
    uv run python helpers/stage_occlusion.py --selftest

Per item: N sample frames across its window (25/55/85% for 3). Each is rendered
ALONE and transparent with the StagePlayground composition (`background:"none"`,
`videoFrom` = item start, item shifted to start 0 and every absolute time prop
— at, endAt, drawStart, drawEnd, counterAt, priceAt, growStart, growEnd, dimAt,
strikeAt, replaceAt, sendAt, enterAt, anything ending in `At` — moved by -start).
The camera is 1.0x while an item is up (makeRoom), so the raw-framing
silhouette of fg_full.mov at frame round(start*30)+local (alpha >= 128) is the
right mask.

Metrics per sample:
  cover_px    % of the item's visible pixels (alpha > 32) under the silhouette.
  cover_text  % of the item's TEXT-LIKE pixels under the silhouette. Text is
              approximated, not OCR'd: luminance (item composited over mid-grey)
              -> 3x3 morphological gradient > 40 = edge pixel; edge density in a
              15x15 window > 0.22 = text-ish region (thin lines/borders and
              smooth 3D shading stay under it, glyph clusters go over it); mask
              = those edge pixels dilated 5x5, kept inside alpha > 32.

Verdict = worst over samples:
  ok     cover_px <= 25 and cover_text <= 5
  move   otherwise, but cover_px <= 45   (reposition / resize; text hit or a
         body-sized overlap the layout can dodge)
  front  cover_px > 45                   (bring the item in FRONT of the speaker
         `depth:"front"`, or re-lay it out — most of it is hidden)
Hero words (`captions.hero[]` with a `box` {x,y,w,h} in frame px; the hero
words are not renderable alone, so no box = "nobox"): ok when the silhouette
covers <= 30% of the box AND the upper half of the box is clear (<= 5%), else
front. Their window is start..end (or start+0.8s).

Output: a table on stdout, verify/occlusion/report.json, and for every flagged
item a side-by-side PNG (worst sample: item render | same with the silhouette in
red) in verify/occlusion/. Work files (slim public dir, bundle, renders) live in
verify/occlusion/_work/ and the bundle is reused while the sources are unchanged.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np

FPS = 30
ALPHA_VIS = 32          # item pixel counts as "visible" above this alpha
SIL_THR = 128           # silhouette threshold on the matte alpha
TIME_KEYS = {"at", "endAt", "drawStart", "drawEnd", "counterAt", "priceAt", "growStart", "growEnd",
             "dimAt", "strikeAt", "replaceAt", "sendAt", "enterAt"}
BIG_FILE = 100 * 1024 * 1024   # not needed for a transparent render — kept out of the bundle


# ---------------------------------------------------------------- metric math ----
def text_mask(rgba: np.ndarray) -> np.ndarray:
    """Boolean mask of text-like pixels of an HxWx4 uint8 RGBA (see module docstring)."""
    a = rgba[..., 3].astype(np.float32) / 255.0
    rgb = rgba[..., :3].astype(np.float32)
    lum = rgb @ np.array([0.114, 0.587, 0.299], np.float32)  # cv2 loads BGR
    lum = lum * a + 128.0 * (1.0 - a)
    k = np.ones((3, 3), np.uint8)
    grad = cv2.dilate(lum, k) - cv2.erode(lum, k)
    edge = (grad > 40).astype(np.float32)
    dens = cv2.boxFilter(edge, -1, (15, 15))
    core = (edge > 0) & (dens > 0.22)
    grown = cv2.dilate(core.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    return grown & (rgba[..., 3] > ALPHA_VIS)


def cover(item_rgba: np.ndarray, sil: np.ndarray) -> dict | None:
    """cover_px / cover_text in % (None when the item shows < 200 visible pixels)."""
    vis = item_rgba[..., 3] > ALPHA_VIS
    n = int(vis.sum())
    if n < 200:
        return None
    tm = text_mask(item_rgba)
    nt = int(tm.sum())
    return {
        "cover_px": round(100.0 * float((vis & sil).sum()) / n, 1),
        "cover_text": round(100.0 * float((tm & sil).sum()) / nt, 1) if nt else 0.0,
        "vis_px": n,
        "text_px": nt,
    }


def verdict(px: float, text: float) -> str:
    if px <= 25 and text <= 5:
        return "ok"
    return "move" if px <= 45 else "front"


def hero_cover(box: dict, sil: np.ndarray) -> tuple[float, float]:
    """(% of the box under the silhouette, % of the box's upper half under it)."""
    h, w = sil.shape
    x0, y0 = max(0, int(box["x"])), max(0, int(box["y"]))
    x1, y1 = min(w, int(box["x"] + box["w"])), min(h, int(box["y"] + box["h"]))
    if x1 <= x0 or y1 <= y0:
        return 0.0, 0.0
    reg = sil[y0:y1, x0:x1]
    up = reg[: max(1, reg.shape[0] // 2)]
    return round(100.0 * float(reg.mean()), 1), round(100.0 * float(up.mean()), 1)


def hero_verdict(px: float, upper: float) -> str:
    return "ok" if px <= 30 and upper <= 5 else "front"


def shift_times(o, dt: float):
    """Deep copy with every absolute time prop moved by -dt (seconds)."""
    if isinstance(o, dict):
        return {k: (round(v - dt, 4) if (k in TIME_KEYS or k.endswith("At")) and isinstance(v, (int, float)) and not isinstance(v, bool)
                    else shift_times(v, dt)) for k, v in o.items()}
    if isinstance(o, list):
        return [shift_times(v, dt) for v in o]
    return o


def sample_frames(total: int, n: int) -> list[int]:
    fr = [0.55] if n == 1 else [0.25 + (0.85 - 0.25) * i / (n - 1) for i in range(n)]
    return sorted({max(0, min(total - 1, round(f * (total - 1)))) for f in fr})


# ---------------------------------------------------------------- IO -------------
def silhouette(matte: Path, frame: int, size: tuple[int, int]) -> np.ndarray:
    w, h = size
    t = frame / FPS + 0.5 / FPS
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.4f}", "-i", str(matte), "-frames:v", "1",
                        "-vf", "alphaextract,format=gray", "-f", "rawvideo", "-"], capture_output=True, check=True)
    a = np.frombuffer(r.stdout, np.uint8)
    if a.size != w * h:
        raise RuntimeError(f"matte frame {frame}: got {a.size} bytes, expected {w * h}")
    return a.reshape(h, w) >= SIL_THR


def setup_bundle(edit: Path, work: Path) -> Path:
    remo = edit / "remotion"
    bundle = work / "bundle"
    srcs = [p for p in list((remo / "src").rglob("*")) + [remo / "public" / "edit-data.json", remo / "public" / "person_box.json"] if p.is_file()]
    newest = max(p.stat().st_mtime for p in srcs)
    stamp = bundle / "index.html"
    if stamp.exists() and stamp.stat().st_mtime > newest:
        return bundle
    slim = work / "public"
    shutil.rmtree(slim, ignore_errors=True)
    for p in (remo / "public").rglob("*"):
        if p.is_file() and p.stat().st_size < BIG_FILE:
            dst = slim / p.relative_to(remo / "public")
            dst.parent.mkdir(parents=True, exist_ok=True)
            try:
                os.link(p, dst)
            except OSError:
                shutil.copy2(p, dst)
    shutil.rmtree(bundle, ignore_errors=True)
    print("bundling remotion (once) …", file=sys.stderr)
    subprocess.run(["npx", "remotion", "bundle", f"--public-dir={slim}", f"--out-dir={bundle}", "--log=error"], cwd=remo, check=True)
    return bundle


def render_still(remo: Path, bundle: Path, props: dict, frame: int, out: Path) -> None:
    pf = out.with_suffix(".json")
    pf.write_text(json.dumps(props))
    subprocess.run(["npx", "remotion", "still", str(bundle), "StagePlayground", str(out), f"--frame={frame}", "--gl=angle",
                    "--image-format=png", f"--props={pf}", "--log=error", "--timeout=120000"], cwd=remo, check=True,
                   capture_output=True)


def side_by_side(rgba: np.ndarray, sil: np.ndarray, out: Path) -> None:
    a = rgba[..., 3:4].astype(np.float32) / 255.0
    bg = np.full(rgba.shape[:2] + (3,), (26, 22, 18), np.float32)  # BGR #12161a
    left = rgba[..., :3].astype(np.float32) * a + bg * (1 - a)
    red = np.zeros_like(left)
    red[..., 2] = 255
    right = np.where(sil[..., None], left * 0.45 + red * 0.55, left)
    both = np.concatenate([left, right], axis=1).astype(np.uint8)
    both = cv2.resize(both, (both.shape[1] // 2, both.shape[0] // 2), interpolation=cv2.INTER_AREA)
    cv2.imwrite(str(out), both)


# ---------------------------------------------------------------- main -----------
def run(edit: Path, only: set[int] | None, n: int, workers: int) -> dict:
    remo = edit / "remotion"
    data = json.loads((remo / "public" / "edit-data.json").read_text())
    W, H = data["width"], data["height"]
    matte = remo / "public" / (data.get("matte") or {}).get("src", "fg_full.mov")
    out_dir = edit / "verify" / "occlusion"
    work = out_dir / "_work"
    work.mkdir(parents=True, exist_ok=True)
    stage = data.get("stage", [])
    todo = [i for i in range(len(stage)) if only is None or i in only]
    rows = []
    if todo:
        bundle = setup_bundle(edit, work)
        jobs = []
        for i in todo:
            s = stage[i]
            start = s["start"]
            total = max(1, round((s["end"] - start) * FPS))
            v0 = round(start * FPS)
            item = {**s, "start": 0, "end": round(s["end"] - start, 4), "props": shift_times(s.get("props", {}), start)}
            props = {"background": "none", "videoFrom": v0, "items": [item]}
            for fr in sample_frames(total, n):
                jobs.append((i, fr, v0, props))

        def one(job):
            i, fr, v0, props = job
            png = work / f"item{i:02d}_f{fr:04d}.png"
            render_still(remo, bundle, props, fr, png)
            img = cv2.imread(str(png), cv2.IMREAD_UNCHANGED)
            if img is None or img.ndim != 3 or img.shape[2] != 4:
                raise RuntimeError(f"{png}: not an RGBA PNG")
            sil = silhouette(matte, v0 + fr, (W, H))
            m = cover(img, sil)
            return i, fr, png, img, sil, m

        with ThreadPoolExecutor(workers) as ex:
            res = list(ex.map(one, jobs))
        for i in todo:
            s = stage[i]
            smp = [r for r in res if r[0] == i]
            ms = [(r[1], r[5], r) for r in smp if r[5]]
            row = {"index": i, "kind": "stage", "component": f"{s['kind']}/{s['component']}", "depth": s.get("depth", "front"),
                   "start": s["start"], "end": s["end"], "samples": [{"frame": r[1], "png": r[2].name, **(r[5] or {"cover_px": None, "cover_text": None})} for r in smp]}
            if ms:
                worst = max(ms, key=lambda t: (t[1]["cover_px"], t[1]["cover_text"]))
                row["cover_px"] = max(t[1]["cover_px"] for t in ms)
                row["cover_text"] = max(t[1]["cover_text"] for t in ms)
                row["verdict"] = verdict(row["cover_px"], row["cover_text"])
                if row["verdict"] != "ok":
                    p = out_dir / f"item{i:02d}_{s['component']}_{row['verdict']}.png"
                    side_by_side(worst[2][3], worst[2][4], p)
                    row["image"] = p.name
            else:
                row.update(cover_px=None, cover_text=None, verdict="empty")
            rows.append(row)

    hero = (data.get("captions") or {}).get("hero") or []
    for j, h in enumerate(hero):
        st = h.get("start", h.get("at"))
        en = h.get("end", (st or 0) + 0.8)
        row = {"index": f"h{j}", "kind": "hero", "component": str(h.get("text", h.get("word", "hero"))), "depth": "front",
               "start": st, "end": en}
        box = h.get("box")
        if not box or st is None:
            row.update(cover_px=None, cover_text=None, verdict="nobox")
        else:
            total = max(1, round((en - st) * FPS))
            v0 = round(st * FPS)
            vals = [hero_cover(box, silhouette(matte, v0 + fr, (W, H))) for fr in sample_frames(total, n)]
            row["cover_px"] = max(v[0] for v in vals)
            row["cover_text"] = max(v[1] for v in vals)   # for hero: % of the UPPER half covered
            row["verdict"] = hero_verdict(row["cover_px"], row["cover_text"])
        rows.append(row)

    report = {"edit": str(edit), "samples": n, "items": rows}
    (out_dir).mkdir(parents=True, exist_ok=True)
    (out_dir / "report.json").write_text(json.dumps(report, indent=1, ensure_ascii=False))
    return report


def table(report: dict) -> str:
    L = [f"{'#':>3}  {'component':<20} {'depth':<7} {'window (s)':<13} {'cover_px':>8} {'cover_txt':>9}  verdict"]
    for r in report["items"]:
        f = lambda v: "—" if v is None else f"{v:.1f}"
        win = f"{r['start']:.2f}-{r['end']:.2f}" if r["start"] is not None else "?"
        L.append(f"{str(r['index']):>3}  {r['component'][:20]:<20} {r['depth']:<7} {win:<13} {f(r['cover_px']):>8} {f(r['cover_text']):>9}  {r['verdict']}"
                 + (f"  -> {r['image']}" if r.get("image") else ""))
    return "\n".join(L)


def _selftest() -> None:
    H, W = 200, 100
    # item: opaque 100x100 card at the top, a block of "text" (hard stripes) inside it
    img = np.zeros((H, W, 4), np.uint8)
    img[0:100, :, :3] = 40
    img[0:100, :, 3] = 255
    for y in range(10, 40, 4):
        img[y:y + 2, 10:90, :3] = 255           # stripes = high edge density
    sil = np.zeros((H, W), bool)
    sil[:, 50:] = True                           # right half covered
    m = cover(img, sil)
    assert m and abs(m["cover_px"] - 50.0) < 0.1, m
    assert 35 < m["cover_text"] < 65, m           # text spans the full width -> ~half covered
    sil0 = np.zeros((H, W), bool)
    sil0[150:, :] = True                         # silhouette far below the item
    m0 = cover(img, sil0)
    assert m0["cover_px"] == 0 and m0["cover_text"] == 0, m0
    # solid card with no text: cover_text must stay 0 (no edges inside)
    plain = img.copy()
    plain[..., :3] = 40
    assert cover(plain, sil)["text_px"] == 0
    assert cover(np.zeros((H, W, 4), np.uint8), sil) is None
    # verdicts
    assert verdict(10, 0) == "ok" and verdict(25, 5) == "ok"
    assert verdict(20, 6) == "move" and verdict(40, 0) == "move" and verdict(46, 0) == "front"
    # hero
    hs = np.zeros((100, 100), bool)
    hs[60:, :] = True
    px, up = hero_cover({"x": 0, "y": 40, "w": 100, "h": 40}, hs)
    assert (px, up) == (50.0, 0.0) and hero_verdict(px, up) == "front"
    assert hero_verdict(*hero_cover({"x": 0, "y": 10, "w": 100, "h": 40}, hs)) == "ok"
    # time shifting
    sh = shift_times({"at": 10.0, "typeSpeed": 3.2, "points": [{"x": 1, "at": 12.5}], "meter": {"at": 11, "endAt": 13, "toValue": 12}, "foo": {"replaceAt": 9}, "xAt": 20}, 8.0)
    assert sh == {"at": 2.0, "typeSpeed": 3.2, "points": [{"x": 1, "at": 4.5}], "meter": {"at": 3.0, "endAt": 5.0, "toValue": 12}, "foo": {"replaceAt": 1.0}, "xAt": 12.0}, sh
    assert sample_frames(100, 3) == [25, 54, 84] and sample_frames(1, 3) == [0]
    print("selftest ok")


def main() -> None:
    ap = argparse.ArgumentParser(description="Speaker-silhouette occlusion of stage items and hero words")
    ap.add_argument("edit", type=Path, nargs="?", help="edit folder (contains remotion/)")
    ap.add_argument("--items", help="comma-separated stage indices (default: all)")
    ap.add_argument("--samples", type=int, default=7)
    ap.add_argument("--workers", type=int, default=3, help="parallel still renders")
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args()
    if a.selftest:
        _selftest()
        return
    if not a.edit:
        ap.error("edit folder required")
    only = {int(x) for x in a.items.split(",")} if a.items else None
    rep = run(a.edit.resolve(), only, a.samples, a.workers)
    print(table(rep))
    print(f"\nreport: {a.edit / 'verify/occlusion/report.json'}")


if __name__ == "__main__":
    main()
