"""Measure the EDITING LANGUAGE of a reference Reel/TikTok/Short (not its content).

"Faz igual a esse vídeo": extracts pace, cut rhythm, zoom habit, text bands,
loudness, music bed and colour so the editor can emulate the style. Every
value is labelled `measured`, `estimated` or `unknown` in reference.json.

Usage (from the skill dir):
    uv run python helpers/measure_reference.py <video-or-url> --out <dir>
    uv run python helpers/measure_reference.py ref.mp4 --out refs/x --transcribe --language pt
Writes <out>/reference.json, <out>/reference.md, <out>/contact_sheet.png.
URLs go through helpers/ingest_url.py; if the download fails (Instagram often
needs login) the script stops and asks for the file.
"""
from __future__ import annotations

import argparse
import json
import re
import statistics as st
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from speech_regions import speech_regions  # noqa: E402

SAMPLE_FPS = 6          # analysis rate for energy / face / text / colour
SPIKE_RATIO, SPIKE_FLOOR = 5.0, 2.5
MOVE_RATIO = 2.5
SCENE_THR = 0.25        # ffmpeg scene score for a hard cut
BANDS = {"topo": (0.0, 0.3), "meio": (0.3, 0.6), "legenda": (0.6, 0.85), "rodape": (0.85, 1.0)}


def M(v, how="measured"):
    return {"value": v, "how": how}


def sh(cmd):
    return subprocess.run(cmd, capture_output=True, text=True)


def ingest(src: str, out: Path) -> Path:
    if not re.match(r"https?://", src):
        p = Path(src).expanduser()
        if not p.exists():
            sys.exit(f"arquivo não encontrado: {p}")
        return p
    r = subprocess.run([sys.executable, str(HERE / "ingest_url.py"), src, "--dest", str(out / "source")],
                       capture_output=True, text=True)
    try:
        return Path(json.loads(r.stdout)["path"])
    except Exception:
        sys.exit("Não consegui baixar esse link (Instagram costuma exigir login). "
                 "Baixe o vídeo e passe o arquivo: measure_reference.py <arquivo.mp4> --out <dir>\n"
                 + (r.stderr or "")[-300:])


def probe(path: Path) -> dict:
    d = json.loads(sh(["ffprobe", "-v", "error", "-print_format", "json", "-show_format",
                       "-show_streams", str(path)]).stdout)
    v = next(s for s in d["streams"] if s["codec_type"] == "video")
    n, den = (v.get("avg_frame_rate") or "0/1").split("/")
    return {"duration": float(d["format"]["duration"]), "w": v["width"], "h": v["height"],
            "fps": float(n) / float(den or 1),
            "has_audio": any(s["codec_type"] == "audio" for s in d["streams"])}


def scene_changes(path: Path, dur: float) -> list[float]:
    r = sh(["ffmpeg", "-hide_banner", "-i", str(path), "-vf",
            f"select='gt(scene,{SCENE_THR})',showinfo", "-an", "-f", "null", "-"])
    ts = sorted(float(t) for t in re.findall(r"pts_time:([\d.]+)", r.stderr))
    out: list[float] = []
    for t in ts:                      # merge flashes closer than 0.25s
        if 0.15 < t < dur - 0.15 and (not out or t - out[-1] > 0.25):
            out.append(round(t, 2))
    return out


def spike_cuts(sig, dur, ratio=None, floor=SPIKE_FLOOR):
    ratio = ratio or SPIKE_RATIO
    """Cut = one-frame spike: diff > ratio x median of +-5 neighbours AND > floor.
    Catches same-background jump cuts; slides/fades make wide bumps and fail the ratio."""
    d = np.array([x for _, x in sig])
    out = []
    for k in range(len(d)):
        nb = np.concatenate([d[max(0, k - 5):k], d[k + 1:k + 6]])
        near = np.concatenate([d[max(0, k - 2):k], d[k + 1:k + 3]])
        if len(nb) and d[k] > floor and d[k] > ratio * max(float(np.median(nb)), 0.3) and d[k] >= near.max():
            t = round(sig[k][0], 2)
            if 0.15 < t < dur - 0.15 and (not out or t - out[-1] > 0.2):
                out.append(t)
    return out


def text_boxes(gray: np.ndarray):
    """Text-like regions: morphological gradient -> Otsu -> wide close -> filter."""
    H, W = gray.shape
    g = cv2.morphologyEx(gray, cv2.MORPH_GRADIENT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    _, b = cv2.threshold(g, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)
    b = cv2.morphologyEx(b, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (max(9, W // 40), 3)))
    cs, _ = cv2.findContours(b, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    boxes = []
    for c in cs:
        x, y, w, h = cv2.boundingRect(c)
        fill = cv2.countNonZero(b[y:y + h, x:x + w]) / (w * h)
        if w > 0.12 * W and 0.012 * H < h < 0.09 * H and w / h > 3 and fill > 0.55:
            boxes.append((x, y, w, h))
    return boxes


def biggest_face(cascade, gray):
    f = cascade.detectMultiScale(gray, 1.15, 5, minSize=(max(24, gray.shape[1] // 14),) * 2)
    return max(f, key=lambda r: r[2] * r[3]) if len(f) else None


def video_pass(path: Path, info: dict):
    cap = cv2.VideoCapture(str(path))
    fps = info["fps"] or 30.0
    cstep = max(1, int(fps // 20))                 # cut-signal stride (>=20 fps)
    step = cstep * max(1, round(fps / cstep / SAMPLE_FPS))
    sig, small_prev = [], None
    cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
    rows, i = [], 0
    while True:
        if not cap.grab():
            break
        if i % cstep == 0 and i % step:
            ok, fr = cap.retrieve()
            if ok:
                sm = cv2.GaussianBlur(cv2.cvtColor(cv2.resize(fr, (96, 96 * fr.shape[0] // fr.shape[1]),
                                                              interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY), (3, 3), 0)
                if small_prev is not None:
                    sig.append((i / fps, float(np.mean(cv2.absdiff(sm, small_prev)))))
                small_prev = sm
        if i % step == 0:
            ok, fr = cap.retrieve()
            if not ok:
                break
            s = 480 / fr.shape[1]
            fr = cv2.resize(fr, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
            gray = cv2.cvtColor(fr, cv2.COLOR_BGR2GRAY)
            hsv = cv2.cvtColor(fr, cv2.COLOR_BGR2HSV)
            sm = cv2.GaussianBlur(cv2.resize(gray, (96, 96 * gray.shape[0] // gray.shape[1]),
                                             interpolation=cv2.INTER_AREA), (3, 3), 0)
            if small_prev is not None:
                sig.append((i / fps, float(np.mean(cv2.absdiff(sm, small_prev)))))
            small_prev = sm
            face = biggest_face(cascade, gray)
            H, W = gray.shape
            tb = text_boxes(gray)
            rows.append({
                "t": i / fps,
                "face": None if face is None else (face[0] + face[2] / 2) / W,
                "face_y": None if face is None else (face[1] + face[3] / 2) / H,
                "face_h": None if face is None else face[3] / H,
                "text": [(y + h / 2) / H for (_, y, _, h) in tb],
                "v": float(hsv[..., 2].mean()), "s": float(hsv[..., 1].mean()),
                "warm": float(fr[..., 2].mean() - fr[..., 0].mean()),
            })
        i += 1
    cap.release()
    return rows, sig


def face_h_at(path: Path, t: float, fps: float):
    cap = cv2.VideoCapture(str(path))
    cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
    cap.set(cv2.CAP_PROP_POS_MSEC, max(0.0, t) * 1000)
    ok, fr = cap.read()
    cap.release()
    if not ok:
        return None
    s = 480 / fr.shape[1]
    g = cv2.cvtColor(cv2.resize(fr, None, fx=s, fy=s), cv2.COLOR_BGR2GRAY)
    f = biggest_face(cascade, g)
    return None if f is None else f[3] / g.shape[0]


def zoom_cuts(path: Path, cuts: list[float], fps: float):
    """Cut whose face height jumps >=18% across the cut (estimate: Haar can miss)."""
    z, checked = [], 0
    for t in cuts:
        a, b = face_h_at(path, t - 0.12, fps), face_h_at(path, t + 0.12, fps)
        if a and b:
            checked += 1
            r = b / a
            if r >= 1.18 or r <= 0.85:
                z.append({"t": t, "ratio": round(r, 2)})
    return z, checked


def audio_stats(path: Path, dur: float):
    r = sh(["ffmpeg", "-hide_banner", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"])
    lufs = re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)
    lra = re.findall(r"LRA:\s+(-?[\d.]+) LU", r.stderr)
    tp = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", r.stderr)
    reg = speech_regions(path, "-33dB", 0.10)
    speech = sum(b - a for a, b in reg)
    # 50 ms RMS windows (mono 16k) -> level percentiles to guess a music bed
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vn", "-ac", "1", "-ar", "16000",
                          "-f", "s16le", "-"], capture_output=True).stdout
    x = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
    n = len(x) // 800
    db = 20 * np.log10(np.sqrt((x[:n * 800].reshape(n, 800) ** 2).mean(1)) + 1e-9) if n else np.array([-90.0])
    p10, p90 = float(np.percentile(db, 10)), float(np.percentile(db, 90))
    quiet = float((db < -50).mean())
    bed = p10 > -42 and quiet < 0.02 and (p90 - p10) < 25
    return {
        "loudness_lufs": M(float(lufs[-1]) if lufs else None),
        "loudness_range_lu": M(float(lra[-1]) if lra else None),
        "true_peak_dbfs": M(float(tp[-1]) if tp else None),
        "speech_share": M(round(speech / dur, 2) if dur else None),
        "speech_regions": M(len(reg)),
        "level_p10_dbfs": M(round(p10, 1)), "level_p90_dbfs": M(round(p90, 1)),
        "music_bed": M(bool(bed), "estimated"),
    }


def wpm(path: Path, out: Path, language, dur: float):
    from transcribe import transcribe_one
    p = transcribe_one(path, out, language=language, verbose=False)
    words = [w for w in json.loads(p.read_text()).get("words", []) if w.get("type") == "word"]
    return M(round(len(words) / (dur / 60), 0), "estimated") if dur else M(None, "unknown")


def build(path: Path, out: Path, a) -> dict:
    info = probe(path)
    dur = info["duration"]
    rows, sig = video_pass(path, info)
    cuts = spike_cuts(sig, dur, a.cut_ratio)
    scenes = scene_changes(path, dur)
    edges = [0.0] + cuts + [dur]
    shots = [b - a_ for a_, b in zip(edges, edges[1:])]

    # camera motion: shot median diff (cut frames excluded) vs the video's own 10th percentile
    base = max(float(np.percentile([x for _, x in sig], 10)), 0.3) if sig else 0.3
    def shot_med(a_, b):
        v_ = [x for t, x in sig if a_ + 0.15 < t < b - 0.05]
        return float(np.median(v_)) if v_ else None
    en = [e for e in (shot_med(a_, b) for a_, b in zip(edges, edges[1:])) if e is not None]
    moving = sum(1 for e in en if e > MOVE_RATIO * base)
    zc, zchecked = zoom_cuts(path, cuts, info["fps"])

    faces = [r for r in rows if r["face"] is not None]
    txt = [r for r in rows if r["text"]]
    band_share = {k: round(sum(1 for r in rows if any(lo <= y < hi for y in r["text"])) / len(rows), 2)
                  for k, (lo, hi) in BANDS.items()}
    n = max(1, len(rows))
    m = lambda k: float(np.mean([r[k] for r in rows])) if rows else 0.0  # noqa: E731

    res = {
        "source": str(path),
        "legend": "measured = calculado direto; estimated = heurística; unknown = não deu pra medir",
        "basic": {"duration_s": M(round(dur, 2)), "resolution": M(f"{info['w']}x{info['h']}"),
                  "aspect": M(round(info["w"] / info["h"], 3)), "fps": M(round(info["fps"], 2))},
        "cuts": {
            "count": M(len(cuts)), "per_minute": M(round(len(cuts) / dur * 60, 1)),
            "shot_len_min_s": M(round(min(shots), 2)), "shot_len_median_s": M(round(st.median(shots), 2)),
            "shot_len_max_s": M(round(max(shots), 2)), "times_s": M(cuts),
            "scene_changes_ffmpeg": M(len(scenes)), "scene_threshold": M(SCENE_THR),
            "method": M("spike de diferença de quadro (>5x mediana vizinha, máximo local, piso 2.5), ~20 fps", "measured"),
        },
        "camera": {
            # unknown on purpose: frame diff cannot separate camera shake from subject motion (handheld talking head)
            "moving_shot_share": M(None, "unknown"), "moving_shot_share_naive": M(round(moving / len(en), 2), "unknown"),
            "baseline_diff_p10": M(round(base, 2)), "median_shot_diff": M(round(float(np.median(en)), 2) if en else None),
            "punch_in_cuts": M(zc, "estimated"), "punch_in_share": M(
                round(len(zc) / zchecked, 2) if zchecked else None, "estimated" if zchecked else "unknown"),
            "cuts_with_face_on_both_sides": M(zchecked, "estimated"),
        },
        "face": {
            "presence_share": M(round(len(faces) / n, 2), "estimated"),
            "typical_x": M(round(float(np.median([r["face"] for r in faces])), 2) if faces else None,
                           "estimated" if faces else "unknown"),
            "typical_y": M(round(float(np.median([r["face_y"] for r in faces])), 2) if faces else None,
                           "estimated" if faces else "unknown"),
            "typical_height_frac": M(round(float(np.median([r["face_h"] for r in faces])), 2) if faces else None,
                                     "estimated" if faces else "unknown"),
        },
        "text": {"frame_share": M(round(len(txt) / n, 2), "estimated"), "band_share": M(band_share, "estimated"),
                 "ocr": M(None, "unknown")},
        "color": {"brightness_0_255": M(round(m("v"), 0)), "saturation_0_255": M(round(m("s"), 0)),
                  "cast": M("quente" if m("warm") > 8 else "frio" if m("warm") < -8 else "neutro", "estimated"),
                  "warm_minus_cool": M(round(m("warm"), 1))},
        "audio": audio_stats(path, dur) if info["has_audio"] else {"has_audio": M(False)},
    }
    res["audio"]["words_per_minute"] = wpm(path, out, a.language, dur) if a.transcribe and info["has_audio"] \
        else M(None, "unknown")

    ts = [(i + 0.5) * dur / 12 for i in range(12)]
    sheet = out / "contact_sheet.png"
    r = sh([sys.executable, str(HERE / "contact_sheet.py"), str(path), "--times", *[f"{t:.2f}" for t in ts],
            "--cols", "4", "-o", str(sheet)])
    res["contact_sheet"] = M(str(sheet) if r.returncode == 0 else None, "measured" if r.returncode == 0 else "unknown")
    return res


def v(d, *k):
    for x in k:
        d = d[x]
    return d["value"]


def guide(r: dict) -> str:
    cpm, med = v(r, "cuts", "per_minute"), v(r, "cuts", "shot_len_median_s")
    ritmo = ("muito rápido" if cpm >= 25 else "rápido" if cpm >= 12 else "moderado" if cpm >= 4
             else "quase sem cortes (plano longo)")
    L = [f"# Guia de estilo da referência ({v(r, 'basic', 'duration_s')}s, {v(r, 'basic', 'resolution')}, "
         f"{v(r, 'basic', 'fps')} fps)", "", "## O que copiar", "",
         f"- **Ritmo de corte ({ritmo}):** {v(r, 'cuts', 'count')} cortes, {cpm}/min; plano mediano {med}s "
         f"(mín {v(r, 'cuts', 'shot_len_min_s')}s, máx {v(r, 'cuts', 'shot_len_max_s')}s)."]
    pi, sh_ = v(r, "camera", "punch_in_cuts"), v(r, "camera", "punch_in_share")
    L.append(f"- **Zoom:** estimativa de {len(pi)} cortes com punch-in"
             + (f" ({round(sh_ * 100)}% dos cortes com rosto dos dois lados)" if sh_ is not None else "")
             + ("; alterne enquadramento aberto e fechado a cada corte." if pi else "; sem hábito de punch-in."))
    if v(r, "face", "presence_share") >= 0.2:
        L.append(f"- **Rosto:** presente em {round(v(r, 'face', 'presence_share') * 100)}% do tempo, "
                 f"centro ~({v(r, 'face', 'typical_x')}, {v(r, 'face', 'typical_y')}), "
                 f"ocupa ~{round((v(r, 'face', 'typical_height_frac') or 0) * 100)}% da altura (estimado).")
    bs = v(r, "text", "band_share")
    if v(r, "text", "frame_share") >= 0.15:
        top = max(bs, key=bs.get)
        L.append(f"- **Texto na tela:** em {round(v(r, 'text', 'frame_share') * 100)}% dos quadros; faixa mais usada: "
                 f"{top} ({round(bs[top] * 100)}%). Legenda na faixa {BANDS['legenda'][0]}-{BANDS['legenda'][1]} da altura (estimado).")
    else:
        L.append("- **Texto na tela:** pouco ou nenhum (estimado).")
    a = r["audio"]
    if "loudness_lufs" in a:
        L.append(f"- **Loudness:** {v(a, 'loudness_lufs')} LUFS integrado, pico {v(a, 'true_peak_dbfs')} dBFS, "
                 f"fala em {round(v(a, 'speech_share') * 100)}% do tempo.")
        L.append("- **Música sob a voz:** " + ("sim, há cama musical contínua (estimado)." if v(a, "music_bed")
                                                else "não detectada (estimado)."))
        if v(a, "words_per_minute"):
            L.append(f"- **Fala:** ~{int(v(a, 'words_per_minute'))} palavras/min (estimado).")
    L.append(f"- **Cor:** brilho {v(r, 'color', 'brightness_0_255')}/255, saturação {v(r, 'color', 'saturation_0_255')}/255, "
             f"tom {v(r, 'color', 'cast')} (estimado).")
    L += ["", "## Não copiar", "",
          "- Conteúdo, roteiro e falas, texto das legendas, marca e logotipos, música e voz originais. "
          "Só a linguagem de edição acima.", "",
          "Valores `unknown` no reference.json não foram medidos (ex.: leitura do texto em OCR)."]
    return "\n".join(L) + "\n"


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("source", help="arquivo de vídeo ou URL")
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--transcribe", action="store_true", help="estima palavras/min (WhisperX, lento)")
    ap.add_argument("--language", default=None)
    ap.add_argument("--cut-ratio", type=float, default=None,
                    help=f"sensibilidade do corte por spike (padrão {SPIKE_RATIO}; 3.5 acha mais cortes e mais falsos)")
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    res = build(ingest(a.source, a.out), a.out, a)
    (a.out / "reference.json").write_text(json.dumps(res, ensure_ascii=False, indent=2))
    (a.out / "reference.md").write_text(guide(res))
    c, ca = res["cuts"], res["audio"]
    print(f"{v(res, 'basic', 'duration_s')}s {v(res, 'basic', 'resolution')} {v(res, 'basic', 'fps')}fps | "
          f"cortes {c['count']['value']} ({c['per_minute']['value']}/min, mediana {c['shot_len_median_s']['value']}s) | "
          f"punch-in {len(res['camera']['punch_in_cuts']['value'])} | rosto {res['face']['presence_share']['value']} | "
          f"texto {res['text']['frame_share']['value']} | "
          f"LUFS {ca.get('loudness_lufs', {}).get('value')} | música {ca.get('music_bed', {}).get('value')}")
    print(f"-> {a.out}/reference.json, reference.md, contact_sheet.png")


if __name__ == "__main__":
    main()
