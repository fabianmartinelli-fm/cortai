"""Measure background noise and voice defects on a SOURCE, and clean the noise when it needs it.

Runs on the source before the EDL, like stabilize_light.py: with no flag it only
measures; --apply writes <edit>/clean/<name>.mp4 (picture copied untouched, same
frames) and the EDL `sources` then point at that file.

Method (adapted from editonny's denoise.py, MIT, which chose it by measured
comparison against anlmdn, noisereduce and a spectral gate on phone speech):

    highpass 80 Hz -> afftdn with a noise profile sampled from the source's OWN pauses

The pauses come from speech_regions.py (silencedetect), trimmed 60 ms at both
ends, longest first, up to 2 s. That clip is put in front of the audio, afftdn
learns it between `sn start` and `sn stop` (asendcmd), and the clip is cut off
again. afftdn's fixed delay is measured on the file itself by cross-correlation
and removed, so the voice stays on the same sample as the picture.

  verdict by speech-to-noise distance: >= 30 dB clean, 20-30 light, < 20 strong
  light:  nr 10, nf = noise RMS of the clip + 3 dB, clamped to [-80, -20]
  strong: nr 20, same nf (afftdn's default nf -50 would silently cancel the profile)

Also reported, never fixed here:
  clipping: runs of 3+ samples stuck at the file's peak when the peak is near full scale
            (definite / possible / none, with times to listen). Strong limiting can look
            like this, so "possible" is a listen-to, not a verdict.
  echo: not measured (say so; the editor cannot hear the room).

Usage:
    python helpers/denoise_audio.py <source> --edit-dir <edit>                 # measure only
    python helpers/denoise_audio.py <source> --edit-dir <edit> --apply         # mode from the verdict
    python helpers/denoise_audio.py <source> --edit-dir <edit> --apply --mode light|strong

Writes <edit>/verify/noise_<stem>.json. Exit 1 when --apply's checks fail.
"""
from __future__ import annotations

import argparse
import json
import math
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from speech_regions import speech_regions  # noqa: E402

SR = 48000
WIN = 2400                 # 50 ms
PAUSE_TRIM_S = 0.06
PAUSE_MIN_S = 0.10
PROFILE_MAX_S = 2.0
PROFILE_MIN_S = 0.3
NF_MIN, NF_MAX = -80, -20
NR = {"light": 10, "strong": 20}
CLEAN_DB, LIGHT_DB = 30.0, 20.0
MAX_LAG = 4800             # afftdn delay search, samples
SYNC_TOL = 8               # the 80 Hz highpass alone shifts ~3 samples


def decode(path: Path, channels: int = 2) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vn", "-ac", str(channels), "-ar", str(SR),
                          "-f", "f32le", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32)
    return x.reshape(-1, channels) if channels > 1 else x


def db(x: float) -> float:
    return 20.0 * math.log10(max(float(x), 1e-9))


def win_rms(mono: np.ndarray) -> np.ndarray:
    n = len(mono) // WIN
    return np.sqrt(np.mean(mono[: n * WIN].reshape(n, WIN) ** 2, axis=1) + 1e-18)


def pauses_of(regions: list[tuple[float, float]], dur: float) -> list[tuple[float, float]]:
    out, cur = [], 0.0
    for a, b in regions + [(dur, dur)]:
        s, e = cur + PAUSE_TRIM_S, a - PAUSE_TRIM_S
        if e - s >= PAUSE_MIN_S:
            out.append((s, e))
        cur = b
    return out


def measure(src: Path) -> dict:
    stereo = decode(src, 2)
    mono = stereo.mean(axis=1)
    dur = len(mono) / SR
    regions = speech_regions(src, "-33dB", 0.10)
    pauses = pauses_of(regions, dur)
    pause_total = sum(e - s for s, e in pauses)
    rms = win_rms(mono)
    t = (np.arange(len(rms)) + 0.5) * WIN / SR
    in_speech = np.zeros(len(rms), bool)
    for a, b in regions:
        in_speech |= (t >= a) & (t < b)
    speech_db = db(np.median(rms[in_speech])) if in_speech.any() else None
    fallback = pause_total < PROFILE_MIN_S
    if not fallback:
        in_pause = np.zeros(len(rms), bool)
        for a, b in pauses:
            in_pause |= (t >= a) & (t < b)
        noise_db = db(np.median(rms[in_pause]))
    else:   # almost no pauses: the quietest 10% of windows, read 3 dB higher (they catch the noise's dips)
        q = np.sort(rms)[: max(6, len(rms) // 10)]
        noise_db = db(np.median(q)) + 3.0
    gap = (speech_db - noise_db) if speech_db is not None else None
    verdict = "clean" if gap is None or gap >= CLEAN_DB else ("light" if gap >= LIGHT_DB else "strong")
    if fallback and verdict == "strong":
        verdict = "light"
    return {"source": str(src), "duration_s": round(dur, 2), "speech_db": round(speech_db, 1) if speech_db else None,
            "noise_db": round(noise_db, 1), "speech_to_noise_db": round(gap, 1) if gap is not None else None,
            "pauses_s": round(pause_total, 2), "profile": "pausas" if not fallback else "janelas mais quietas",
            "verdict": verdict, "clipping": clipping(stereo), "echo": "não medido",
            "_pauses": pauses, "_stereo": stereo}


def clipping(stereo: np.ndarray) -> dict:
    peak = float(np.max(np.abs(stereo))) if len(stereo) else 0.0
    if peak < 0.89:     # below -1 dBFS: nothing reaches the ceiling
        return {"verdict": "none", "peak_dbfs": round(db(peak), 2), "runs": 0, "times": []}
    runs, times = 0, []
    for ch in range(stereo.shape[1]):
        hot = np.abs(stereo[:, ch]) >= peak * 0.999
        edges = np.diff(np.concatenate(([0], hot.astype(np.int8), [0])))
        starts, ends = np.where(edges == 1)[0], np.where(edges == -1)[0]
        long_ = starts[(ends - starts) >= 3]
        runs += len(long_)
        times += [round(s / SR, 2) for s in long_[:20]]
    verdict = "definite" if runs >= 20 else ("possible" if runs >= 3 else "none")
    return {"verdict": verdict, "peak_dbfs": round(db(peak), 2), "runs": int(runs), "times": sorted(set(times))[:10]}


def write_wav(path: Path, x: np.ndarray) -> None:
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(x.shape[1])
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def noise_clip(stereo: np.ndarray, pauses: list[tuple[float, float]]) -> np.ndarray:
    if sum(e - s for s, e in pauses) >= PROFILE_MIN_S:
        pieces, total = [], 0
        for s, e in sorted(pauses, key=lambda p: p[0] - p[1]):   # longest first
            seg = stereo[int(s * SR): int(e * SR)]
            pieces.append(seg)
            total += len(seg)
            if total >= PROFILE_MAX_S * SR:
                break
        clip = np.concatenate(pieces)[: int(PROFILE_MAX_S * SR)]
    else:
        mono = stereo.mean(axis=1)
        rms = win_rms(mono)
        idx = np.sort(np.argsort(rms)[: max(6, min(len(rms) // 10, int(PROFILE_MAX_S * SR / WIN)))])
        clip = np.concatenate([stereo[i * WIN:(i + 1) * WIN] for i in idx])
    fade = min(240, len(clip) // 4)
    if fade:
        ramp = np.linspace(0, 1, fade, dtype=np.float32)[:, None]
        clip = clip.copy()
        clip[:fade] *= ramp
        clip[-fade:] *= ramp[::-1]
    return clip


def pre_emph(x: np.ndarray) -> np.ndarray:
    return np.append(x[0], x[1:] - 0.95 * x[:-1])


def lag_of(ref: np.ndarray, out: np.ndarray) -> tuple[int, float]:
    """Samples `out` lags `ref` by, over a 20 s window from the middle; and the correlation there."""
    n = min(len(ref), len(out))
    w = min(20 * SR, n - 2 * MAX_LAG)
    if w <= SR:
        w = n - 2 * MAX_LAG
    s = max(MAX_LAG, n // 2 - w // 2)
    a = pre_emph(ref[s:s + w])
    b = pre_emph(out[s - MAX_LAG:s + w + MAX_LAG])
    size = 1 << int(math.ceil(math.log2(len(a) + len(b))))
    c = np.fft.irfft(np.fft.rfft(b, size) * np.conj(np.fft.rfft(a, size)), size)[: 2 * MAX_LAG + 1]
    k = int(np.argmax(c))
    corr = float(c[k] / (np.linalg.norm(a) * np.linalg.norm(b[k:k + len(a)]) + 1e-12))
    return k - MAX_LAG, corr


def apply(src: Path, m: dict, mode: str, out_dir: Path) -> dict:
    stereo, pauses = m["_stereo"], m["_pauses"]
    clip = noise_clip(stereo, pauses)
    nf = int(min(NF_MAX, max(NF_MIN, round(db(np.sqrt(np.mean(clip ** 2))) + 3.0
                                           + (3.0 if m["profile"] != "pausas" else 0.0)))))
    nr = NR[mode]
    out_dir.mkdir(parents=True, exist_ok=True)
    dst = out_dir / f"{src.stem}.mp4"
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        nz, voice, raw = tmp / "noise.wav", tmp / "voice.wav", tmp / "clean.raw"
        write_wav(nz, clip)
        write_wav(voice, stereo)
        stop = max(0.0, len(clip) / SR - 0.06)
        graph = (f"[0:a][1:a]concat=n=2:v=0:a=1,highpass=f=80:p=2,"
                 f"asendcmd=c='0.0 afftdn sn start;{stop:.4f} afftdn sn stop',afftdn=nr={nr}:nf={nf}[o]")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(nz), "-i", str(voice), "-filter_complex", graph,
                        "-map", "[o]", "-f", "f32le", "-ac", "2", "-ar", str(SR), str(raw)], check=True)
        out = np.fromfile(raw, dtype=np.float32).reshape(-1, 2)[len(clip):]
        lag, corr = lag_of(stereo.mean(axis=1), out.mean(axis=1))
        lag = max(0, lag)
        clean = out[lag:lag + len(stereo)]
        if len(clean) < len(stereo):
            clean = np.concatenate([clean, np.zeros((len(stereo) - len(clean), 2), np.float32)])
        cw = tmp / "clean.wav"
        write_wav(cw, clean)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-i", str(cw), "-map", "0:v:0", "-c:v", "copy",
                        "-map", "1:a:0", "-c:a", "aac", "-b:a", "320k", "-ar", str(SR), "-movflags", "+faststart",
                        "-shortest", str(dst)], check=True)
    # checks on the written file: same frame count, voice on the same sample, noise actually lower
    after = decode(dst, 2)
    lag2, corr2 = lag_of(stereo.mean(axis=1), after.mean(axis=1))
    am = after.mean(axis=1)
    noise_after = db(np.median(np.concatenate([win_rms(am[int(s * SR):int(e * SR)]) for s, e in pauses])))\
        if pauses else None
    frames = [frame_count(p) for p in (src, dst)]
    ok = abs(lag2) <= SYNC_TOL and corr2 > 0.4 and frames[0] == frames[1]
    return {"output": str(dst), "mode": mode, "nr": nr, "nf": nf, "afftdn_delay": int(lag),
            "sync_lag_samples": int(lag2), "sync_corr": round(corr2, 3), "frames": frames,
            "noise_after_db": round(noise_after, 1) if noise_after is not None else None,
            "reduction_db": round(m["noise_db"] - noise_after, 1) if noise_after is not None else None,
            "verdict": "PASS" if ok else "FAIL"}


def frame_count(p: Path) -> int:
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=nb_frames",
                          "-of", "default=nw=1:nk=1", str(p)], capture_output=True, text=True).stdout.strip()
    return int(out) if out.isdigit() else -1


def main() -> None:
    ap = argparse.ArgumentParser(description="Mede ruído/estouro da fonte e limpa o ruído quando precisa")
    ap.add_argument("source", type=Path)
    ap.add_argument("--edit-dir", type=Path, required=True)
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--mode", choices=["auto", "light", "strong"], default="auto")
    ap.add_argument("--out-dir", type=Path, default=None, help="default: <edit>/clean")
    args = ap.parse_args()

    src = args.source.resolve()
    m = measure(src)
    c = m["clipping"]
    print(f"{src.name}: fala {m['speech_db']} dB, ruído {m['noise_db']} dB ({m['profile']}, {m['pauses_s']}s de pausa)"
          f" → distância {m['speech_to_noise_db']} dB")
    print(f"  ruído: {m['verdict']}   (>=30 limpo, 20–30 leve, <20 forte)")
    print(f"  estouro: {c['verdict']} (pico {c['peak_dbfs']} dBFS, {c['runs']} trechos travados no teto"
          + (f"; ouvir em {', '.join(str(t) for t in c['times'])}s" if c["times"] else "") + ")")
    print("  eco: não medido")
    report = {k: v for k, v in m.items() if not k.startswith("_")}

    if args.apply:
        mode = m["verdict"] if args.mode == "auto" else args.mode
        if mode == "clean":
            print("APPLY: fonte limpa, nada a fazer (use --mode light para forçar)")
        else:
            r = apply(src, m, mode, (args.out_dir or args.edit_dir / "clean").resolve())
            report["apply"] = r
            print(f"  aplicado {mode}: nr {r['nr']}, nf {r['nf']}; ruído {m['noise_db']} → {r['noise_after_db']} dB"
                  f" (−{r['reduction_db']} dB); sync {r['sync_lag_samples']} amostras (corr {r['sync_corr']});"
                  f" quadros {r['frames'][0]}→{r['frames'][1]}")
            print(f"APPLY VERDICT: {r['verdict']}  → {r['output']}")
    out = args.edit_dir / "verify" / f"noise_{src.stem}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, ensure_ascii=False, indent=2))
    sys.exit(1 if report.get("apply", {}).get("verdict") == "FAIL" else 0)


if __name__ == "__main__":
    main()
