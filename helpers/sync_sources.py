"""Measure the time offset (and clock drift) of extra cameras / external mics against a primary, by audio.

    python helpers/sync_sources.py <primary> <other> [<other>...] --edit-dir <edit>
    python helpers/sync_sources.py A=cam_a.mp4 B=cam_b.mp4 LAV=lav.wav --edit-dir edit/

Names: `NAME=path` sets the key, otherwise the file stem. Use the SAME keys as the EDL
`sources`, because render.py looks them up here.

Writes <edit>/synchronization.json:
    {"primary": "A", "sources": {"B": {"offset_s": 3.217, "scale": 1.0, "confidence": 0.8,
     "verdict": "ok", ...}}}
Convention (render.py relies on it):   other_time = offset_s + scale * primary_time

Method (adapted from editonny's sync_cameras.py, MIT; rewritten, not copied):
  1. coarse: 10 ms loudness envelopes (noise floor clipped, 1 s trend removed), FFT
     cross-correlation over +-max-lag, normalised by overlap. Confidence compares the
     winning peak with the best peak outside its 1 s neighbourhood.
  2. fine: GCC-PHAT, band-limited to 150-3800 Hz, in 6 s windows of speech at the head,
     middle and tail of the overlap. Sample accurate (16 kHz, parabolic interpolation).
  3. head vs tail disagree => the two clocks run at different rates. A `scale` is
     written only when that drift exceeds one frame over the overlap; below it the
     offset is taken at the middle of the overlap, which halves the worst-case error.

Exit 0 all good, 1 any low confidence (file still written), 2 usage / decode error.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import sys
from pathlib import Path

import numpy as np

HOP = 0.01
ENV_SR, FINE_SR = 8000, 16000
WIN_S, MARGIN_S = 6.0, 0.3
BAND = (150.0, 3800.0)
MIN_SHARP = 6.0          # GCC-PHAT peak / rms of the rest, below this the window is discarded
MIN_CONF = 0.25          # 1 - second_peak/peak on the coarse curve
MIN_CORR = 0.2


def die(msg: str) -> None:
    print(f"erro: {msg}", file=sys.stderr)
    sys.exit(2)


def decode(path: Path, sr: int, start: float = 0.0, dur: float | None = None) -> np.ndarray:
    cmd = ["ffmpeg", "-v", "error", "-nostdin"]
    if start > 0:
        cmd += ["-ss", f"{start:.6f}"]
    if dur is not None:
        cmd += ["-t", f"{dur:.6f}"]
    # first_pts=0: leading silence when the audio stream starts after t=0, same clock as render's -ss
    cmd += ["-i", str(path), "-vn", "-map", "0:a:0", "-ac", "1",
            "-af", f"aresample={sr}:async=1:first_pts=0", "-f", "f32le", "-"]
    p = subprocess.run(cmd, capture_output=True)
    if p.returncode or not p.stdout:
        die(f"sem áudio legível em {path.name}: {p.stderr.decode(errors='replace').strip()[-300:]}")
    return np.frombuffer(p.stdout, dtype=np.float32).astype(np.float64)


def window(path: Path, start: float, dur: float) -> np.ndarray:
    """dur seconds at FINE_SR from `start`; silence-padded where the file does not reach (start<0 or past the end)."""
    need = int(round(dur * FINE_SR))
    pad = int(round(max(0.0, -start) * FINE_SR))
    x = decode(path, FINE_SR, max(0.0, start), dur - pad / FINE_SR) if pad < need else np.zeros(0)
    x = np.concatenate([np.zeros(pad), x])
    return np.pad(x, (0, max(0, need - len(x))))[:need]


def feature(x: np.ndarray) -> np.ndarray:
    w = int(ENV_SR * HOP)
    n = len(x) // w
    db = 10 * np.log10((x[: n * w].reshape(n, w) ** 2).mean(1) + 1e-12)
    floor, loud = np.percentile(db, 10), np.percentile(db, 95)
    e = np.clip(db, max(floor + 3.0, loud - 45.0), None)
    k = int(1.0 / HOP)
    trend = np.convolve(np.pad(e, (k // 2, k - 1 - k // 2), mode="edge"), np.ones(k) / k, mode="valid")
    f = e - trend
    sd = f.std()
    return (f - f.mean()) / sd if sd > 1e-9 else np.zeros_like(f)


def coarse(fp: np.ndarray, fx: np.ndarray, max_lag_s: float) -> dict:
    """lag L (seconds) such that an event at t in p appears at t+L in x."""
    n, m = len(fp), len(fx)
    size = 1 << math.ceil(math.log2(n + m))
    raw = np.fft.irfft(np.conj(np.fft.rfft(fp, size)) * np.fft.rfft(fx, size), size)
    lags = np.arange(-(n - 1), m)
    vals = np.concatenate([raw[size - (n - 1):], raw[:m]])
    overlap = np.minimum(n, m - lags) - np.maximum(0, -lags)
    ok = (overlap >= max(int(5 / HOP), int(0.2 * min(n, m)))) & (np.abs(lags) * HOP <= max_lag_s)
    if not ok.any():
        die("gravações curtas demais ou max-lag pequeno demais: menos de 5 s de sobreposição")
    curve = np.where(ok, vals / np.maximum(overlap, 1), -np.inf)
    b = int(np.argmax(curve))
    lag = int(lags[b])
    far = ok & (np.abs(lags - lag) > int(1.0 / HOP))
    second = float(curve[far].max()) if far.any() else 0.0
    conf = float(np.clip(1 - max(second, 0.0) / curve[b], 0, 1)) if curve[b] > 0 else 0.0
    a0, a1 = max(0, -lag), min(n, m - lag)
    corr = float(np.corrcoef(fp[a0:a1], fx[a0 + lag:a1 + lag])[0, 1]) if a1 - a0 > 10 else 0.0
    return {"lag": lag * HOP, "confidence": conf, "corr": corr, "overlap": (a1 - a0) * HOP, "lo": a0 * HOP, "hi": a1 * HOP}


def parab(y0: float, y1: float, y2: float) -> float:
    den = y0 - 2 * y1 + y2
    return float(np.clip(0.5 * (y0 - y2) / den, -0.5, 0.5)) if abs(den) > 1e-12 else 0.0


def gcc_phat(a: np.ndarray, b: np.ndarray, max_k: int) -> tuple[float, float]:
    """Samples k in [0, max_k] with b[i+k] ~ a[i]; fractional, plus peak sharpness."""
    size = 1 << math.ceil(math.log2(len(a) + len(b)))
    R = np.conj(np.fft.rfft(a * np.hanning(len(a)), size)) * np.fft.rfft(b, size)
    R /= np.abs(R) + 1e-12
    f = np.fft.rfftfreq(size, 1 / FINE_SR)
    R[(f < BAND[0]) | (f > BAND[1])] = 0
    mag = np.abs(np.fft.irfft(R, size)[: max_k + 1])
    k = int(np.argmax(mag))
    rest = np.concatenate([mag[: max(0, k - 32)], mag[k + 33:]])
    sharp = float(mag[k] / (np.sqrt(np.mean(rest ** 2)) + 1e-12)) if rest.size else 0.0
    frac = parab(mag[k - 1], mag[k], mag[k + 1]) if 0 < k < len(mag) - 1 else 0.0
    return k + frac, sharp


def centers(env_p: np.ndarray, t0: float, t1: float) -> list[float]:
    """One 6 s window centre each at head, middle and tail of [t0,t1], placed on the loudest stretch of the primary."""
    span = t1 - t0
    if span < WIN_S + 1:
        return [(t0 + t1) / 2] if span > 2 else []
    lin = np.concatenate([[0.0], np.cumsum(10 ** (env_p / 10))])
    w = int(WIN_S / HOP)
    out = []
    for lo, hi in ((0.0, 0.15), (0.425, 0.575), (0.85, 1.0)):
        a, b = t0 + span * lo + WIN_S / 2, t0 + span * hi - WIN_S / 2
        cand = np.arange(int(a / HOP), max(int(a / HOP), int(b / HOP)) + 1, 10)
        cand = cand[(cand - w // 2 >= 0) & (cand + w // 2 <= len(env_p))]
        if cand.size:
            out.append(float(cand[np.argmax([lin[c + w // 2] - lin[c - w // 2] for c in cand])]) * HOP)
    return out


def fine(P: dict, X: dict, lag: float, lo: float, hi: float, line: tuple[float, float] | None = None) -> list[dict]:
    """GCC-PHAT rows {at, d}: d = other_time - primary_time at the window centre.

    `line=(a, b)` (d = a + b t from a first pass) time-stretches the other window by
    1+b before correlating, so drift does not smear the peak inside the 6 s window."""
    rows = []
    m = 0.05 if line else MARGIN_S
    max_k = int(round(2 * m * FINE_SR))
    for tc in centers(P["env"], lo + 0.2, hi - 0.2):
        sp = tc - WIN_S / 2
        a = window(P["path"], sp, WIN_S)
        if line:
            dc, g = line[0] + line[1] * tc, 1 + line[1]
            tau = sp - m + np.arange(int(round((WIN_S + 2 * m) * FINE_SR))) / FINE_SR
            other = tau + dc + line[1] * (tau - tc)              # other-source time of each primary instant
            raw0 = other[0] - 0.05
            raw = window(X["path"], raw0, (other[-1] - other[0]) + 0.1)
            b = np.interp((other - raw0) * FINE_SR, np.arange(len(raw)), raw)
            base = dc - m
        else:
            b = window(X["path"], sp + lag - m, WIN_S + 2 * m)
            base = lag - m
        if np.sqrt(np.mean(a ** 2)) < 1e-5 or np.sqrt(np.mean(b ** 2)) < 1e-5:
            continue
        k, sharp = gcc_phat(a, b, max_k)
        rows.append({"at": round(tc, 3), "d": base + k / FINE_SR, "sharp": round(sharp, 1)})
    return rows


def measure(P: dict, X: dict, fps: float, max_lag: float) -> dict:
    c = coarse(P["feat"], X["feat"], max_lag)
    rows = fine(P, X, c["lag"], c["lo"], c["hi"])
    good = [r for r in rows if r["sharp"] >= MIN_SHARP]
    if len(good) >= 2 and max(r["at"] for r in good) - min(r["at"] for r in good) >= 20:
        b0, a0 = np.polyfit([r["at"] for r in good], [r["d"] for r in good], 1)
        if abs(b0) > 1e-5:      # >0.6 ms/min: re-measure with the other window stretched, no in-window smear
            rows = fine(P, X, c["lag"], c["lo"], c["hi"], (float(a0), float(b0))) or rows
            good = [r for r in rows if r["sharp"] >= MIN_SHARP]
    notes: list[str] = []
    scale, off, drift_ms = 1.0, c["lag"], 0.0
    if good:
        t = np.array([r["at"] for r in good])
        d = np.array([r["d"] for r in good])
        if len(good) >= 2 and t.max() - t.min() >= 20:
            b, a = np.polyfit(t, d, 1)          # d(t) = a + b t, other = a + (1+b) t_primary
            drift = abs(b) * c["overlap"]
            drift_ms = b * 60_000.0
            if drift > 1 / fps:
                scale, off = 1 + float(b), float(a)
                notes.append(f"deriva de relógio {drift_ms:+.1f} ms/min ({drift * 1000:.0f} ms no trecho): scale aplicado")
            else:
                off = float(a + b * (c["lo"] + c["hi"]) / 2)
            worst = float(np.max(np.abs(d - (a + b * t))))
            if worst > 0.015:
                notes.append(f"offset não linear ({worst * 1000:.0f} ms de resíduo): câmera parou ou perdeu quadros? sincronize em pedaços")
        else:
            off = float(np.median(d))
    else:
        notes.append("nenhuma janela de fala nítida nos dois lados: só o offset grosso (~10 ms de incerteza)")
    if abs(off - c["lag"]) > 0.05:
        notes.append(f"offset fino {off:+.3f} s difere do grosso {c['lag']:+.3f} s: confira por palmas")
    conf = round(c["confidence"], 3)
    low = conf < MIN_CONF or c["corr"] < MIN_CORR or not good
    return {"offset_s": round(off, 6), "scale": round(scale, 9), "confidence": conf,
            "verdict": "low" if low else ("drift" if scale != 1.0 else "ok"),
            "correlation": round(c["corr"], 3), "coarse_s": round(c["lag"], 4),
            "overlap_s": round(c["overlap"], 1), "drift_ms_per_min": round(drift_ms, 2),
            "windows": [{**r, "d": round(r["d"], 6), "used": r["sharp"] >= MIN_SHARP} for r in rows],
            "notes": notes}


def probe_fps(path: Path) -> float:
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate",
                        "-of", "csv=p=0", str(path)], capture_output=True, text=True).stdout.strip()
    try:
        n, _, d = r.partition("/")
        return float(n) / float(d or 1) or 30.0
    except ValueError:
        return 30.0


def parse(items: list[str]) -> dict[str, Path]:
    out: dict[str, Path] = {}
    for it in items:
        name, sep, rest = it.partition("=")
        path = Path(rest if sep and rest and "/" not in name else it).expanduser()
        name = name if sep and rest and "/" not in name else path.stem
        if name in out:
            die(f"duas fontes com a chave {name!r}: use NOME=arquivo")
        if not path.is_file():
            die(f"arquivo não encontrado: {path}")
        out[name] = Path(os.path.abspath(path))
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("sources", nargs="+", help="primary first, then the others; NAME=path or path")
    ap.add_argument("--edit-dir", type=Path, required=True)
    ap.add_argument("--max-lag", type=float, default=600.0, help="search +-seconds (default 600)")
    args = ap.parse_args()
    srcs = parse(args.sources)
    if len(srcs) < 2:
        die("precisa de pelo menos duas gravações (primária + outra)")
    names = list(srcs)
    primary = names[0]

    data = {}
    for n, p in srcs.items():
        env = decode(p, ENV_SR)
        data[n] = {"path": p, "feat": feature(env), "env": 10 * np.log10(
            (env[: len(env) // 80 * 80].reshape(-1, 80) ** 2).mean(1) + 1e-12)}
    fps = probe_fps(srcs[primary])

    res = {primary: {"file": str(srcs[primary]), "offset_s": 0.0, "scale": 1.0, "confidence": 1.0, "verdict": "primary"}}
    for n in names[1:]:
        res[n] = {"file": str(srcs[n]), **measure(data[primary], data[n], fps, args.max_lag)}
    args.edit_dir.mkdir(parents=True, exist_ok=True)
    out = args.edit_dir / "synchronization.json"
    out.write_text(json.dumps({"primary": primary, "convention": "other_time = offset_s + scale * primary_time",
                               "sources": res}, ensure_ascii=False, indent=2))

    print(f"sincronia contra {primary} ({srcs[primary].name}), fps {fps:g}:")
    print(f"  {'fonte':<12}{'offset_s':>11}{'quadros':>9}{'scale':>13}{'conf':>7}{'corr':>7}  veredito")
    for n in names[1:]:
        r = res[n]
        print(f"  {n:<12}{r['offset_s']:>+11.4f}{r['offset_s'] * fps:>+9.1f}{r['scale']:>13.9f}"
              f"{r['confidence']:>7.2f}{r['correlation']:>7.2f}  {r['verdict']}")
        for note in r["notes"]:
            print(f"      ! {note}")
    print(f"  salvo em {out}")
    sys.exit(1 if any(r["verdict"] == "low" for r in res.values()) else 0)


if __name__ == "__main__":
    main()
