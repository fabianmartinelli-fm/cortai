"""Audit what is SAID in a rendered cut, not only how it sounds.

verify_cut.py measures pauses, clicks and levels. It cannot hear a false start.
On a delivered Reel (01/12/2026) a restart, "Copiar dando...", survived the cut:
the aligner had glued it onto the previous word ("vez?" stretched 1.2 s across
it), so the source transcript, the cut transcript and every numeric check all
read clean. Only an isolated transcription of that stretch heard it.

Two checks, both on cut.mp4:

1. Hidden speech. Speech regions (silencedetect) are matched against the cut's
   word times. A suspect window is either a speech region that starts well
   inside a stretched word (a word longer than STRETCH_S that keeps going after
   its own sound ended) or a speech region that no word covers. Each window is
   cut out and transcribed ALONE, with no sentence around it for the language
   model to complete from. Words heard there that the transcript does not have
   are reported with their time on the cut.

2. Plan vs cut. The words of the source transcripts inside each EDL range are
   what the edit meant to keep. They are diffed against the cut transcript;
   runs of missing or extra words are reported. Single-word spelling
   differences ("Petição" / "Repetição") are listed as notes, not failures.

Exit 1 on any hidden speech or a missing/extra run of 2+ words.

Usage:
    python helpers/audit_speech.py <edit_dir> [--cut cut.mp4] [--language pt]
    python helpers/audit_speech.py <edit_dir> --no-isolate     # plan diff only, no model load

Writes <edit_dir>/verify/audit_speech.json.
"""
from __future__ import annotations

import argparse
import difflib
import json
import re
import subprocess
import sys
import tempfile
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from speech_regions import speech_regions  # noqa: E402

STRETCH_S = 0.8          # a word longer than this may be hiding speech
LATE_ONSET_S = 0.35      # a region starting this far after the word start is a new utterance
UNCOVERED_MIN_S = 0.25   # speech with no word over it, at least this long
COVER_SHARE = 0.3        # a region counts as covered when words span this share of it
PAD_S = 0.15             # context around an isolated window (silence, not words)
REGION_NOISE = "-33dB"
REGION_MIN_SIL = 0.10


def norm(tok: str) -> str:
    t = unicodedata.normalize("NFKD", tok.lower())
    t = "".join(c for c in t if not unicodedata.combining(c))
    return re.sub(r"[^\w]", "", t)


def words_of(transcript: Path) -> list[dict]:
    data = json.loads(transcript.read_text())
    return [w for w in data.get("words", []) if w.get("type", "word") == "word"
            and (w.get("text") or w.get("word") or "").strip()]


def text_of(w: dict) -> str:
    return (w.get("text") or w.get("word") or "").strip()


def overlap(a0: float, a1: float, b0: float, b1: float) -> float:
    return max(0.0, min(a1, b1) - max(a0, b0))


def find_suspects(words: list[dict], regions: list[tuple[float, float]]) -> list[dict]:
    out: list[dict] = []
    for w in words:
        s, e = float(w["start"]), float(w["end"])
        if e - s < STRETCH_S:
            continue
        for r0, r1 in regions:
            if r0 >= s + LATE_ONSET_S and r0 < e - 0.1:
                out.append({"start": r0, "end": min(r1, e + 0.3), "why": f'dentro de "{text_of(w)}" ({e - s:.2f}s)'})
    for r0, r1 in regions:
        if r1 - r0 < UNCOVERED_MIN_S:
            continue
        covered = sum(overlap(r0, r1, float(w["start"]), float(w["end"])) for w in words
                      if float(w["end"]) - float(w["start"]) < STRETCH_S)
        if covered < COVER_SHARE * (r1 - r0):
            out.append({"start": r0, "end": r1, "why": "fala sem palavra no transcript"})
    out.sort(key=lambda x: x["start"])
    merged: list[dict] = []
    for x in out:
        if merged and x["start"] <= merged[-1]["end"] + 0.1:
            merged[-1]["end"] = max(merged[-1]["end"], x["end"])
        else:
            merged.append(dict(x))
    return merged


def isolate(cut: Path, suspects: list[dict], language: str | None) -> None:
    """Transcribes every suspect window on its own; one model load for all."""
    import whisperx  # deferred: the plan-only path never pays torch's import
    from transcribe import _whisperx_device, WHISPERX_MODEL
    device, compute = _whisperx_device()
    model = whisperx.load_model(WHISPERX_MODEL, device, compute_type=compute, language=language)
    with tempfile.TemporaryDirectory() as tmp:
        for i, s in enumerate(suspects):
            a0 = max(0.0, s["start"] - PAD_S)
            wav = Path(tmp) / f"s{i}.wav"
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{a0:.3f}", "-t", f"{s['end'] + PAD_S - a0:.3f}",
                            "-i", str(cut), "-vn", "-ac", "1", "-ar", "16000", str(wav)], check=True)
            res = model.transcribe(whisperx.load_audio(str(wav)), batch_size=4, language=language)
            s["heard"] = " ".join(seg.get("text", "").strip() for seg in res.get("segments", [])).strip()


def judge_suspects(words: list[dict], suspects: list[dict]) -> list[dict]:
    findings = []
    for s in suspects:
        heard = [t for t in (norm(x) for x in s.get("heard", "").split()) if t]
        near = [norm(text_of(w)) for w in words
                if overlap(s["start"] - 0.4, s["end"] + 0.4, float(w["start"]), float(w["end"])) > 0]
        pool = list(near)
        extra = []
        for t in heard:
            if t in pool:
                pool.remove(t)
            else:
                extra.append(t)
        if extra:
            findings.append({"kind": "fala_escondida", "start": round(s["start"], 2), "end": round(s["end"], 2),
                             "heard": s.get("heard", ""), "extra": extra, "why": s["why"]})
    return findings


def plan_diff(edit: Path, edl_path: Path, cut_words: list[dict]) -> tuple[list[dict], list[dict]]:
    edl = json.loads(edl_path.read_text())
    cache: dict[str, list[dict]] = {}
    expected: list[str] = []
    for r in edl.get("ranges", []):
        src = r["source"]
        if src not in cache:
            t = edit / "transcripts" / f"{src}.json"
            if not t.exists():
                return [], [{"kind": "aviso", "msg": f"sem transcript da fonte {src}: comparação com o plano pulada"}]
            cache[src] = words_of(t)
        for w in cache[src]:
            # by START, not midpoint: a word the aligner stretched past the range end is still kept
            if r["start"] - 0.05 <= float(w["start"]) < r["end"]:
                expected.append(text_of(w))
    actual = [text_of(w) for w in cut_words]
    a = [norm(x) for x in expected]
    b = [norm(x) for x in actual]
    sm = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
    fails, notes = [], []
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op == "equal":
            continue
        at = float(cut_words[min(j1, len(cut_words) - 1)]["start"]) if cut_words else 0.0
        exp, got = " ".join(expected[i1:i2]), " ".join(actual[j1:j2])
        size = max(i2 - i1, j2 - j1)
        item = {"kind": {"delete": "faltou", "insert": "sobrou", "replace": "trocado"}[op],
                "at": round(at, 2), "plano": exp, "corte": got}
        similar = difflib.SequenceMatcher(a="".join(a[i1:i2]), b="".join(b[j1:j2])).ratio() >= 0.6
        if op == "replace" and (size == 1 or similar):
            notes.append(item)    # spelling / hand-fixed name ("Fabiano" -> "o Fabian"), not lost speech
        elif size >= 2:
            fails.append(item)
        else:
            notes.append(item)
    return fails, notes


def main() -> None:
    ap = argparse.ArgumentParser(description="Audita o que é falado no corte (fala escondida + plano x corte)")
    ap.add_argument("edit_dir", type=Path)
    ap.add_argument("--cut", type=Path, default=None, help="default: <edit>/cut.mp4")
    ap.add_argument("--edl", type=Path, default=None, help="default: <edit>/edl.json")
    ap.add_argument("--language", default="pt")
    ap.add_argument("--no-isolate", action="store_true", help="pula a transcrição isolada (sem carregar modelo)")
    args = ap.parse_args()

    edit = args.edit_dir.resolve()
    cut = (args.cut or edit / "cut.mp4").resolve()
    edl = (args.edl or edit / "edl.json").resolve()
    tr = edit / "transcripts" / f"{cut.stem}.json"
    if not tr.exists():
        from transcribe import transcribe_one
        transcribe_one(cut, edit, language=args.language)
    words = words_of(tr)

    regions = speech_regions(cut, REGION_NOISE, REGION_MIN_SIL)
    suspects = find_suspects(words, regions)
    hidden: list[dict] = []
    if suspects and not args.no_isolate:
        isolate(cut, suspects, args.language)
        hidden = judge_suspects(words, suspects)

    fails, notes = plan_diff(edit, edl, words) if edl.exists() else ([], [{"kind": "aviso", "msg": "sem edl.json"}])

    print(f"audit_speech — {cut.name}: {len(words)} palavras, {len(regions)} trechos de fala, {len(suspects)} suspeito(s)")
    for s in suspects:
        print(f"  suspeito {s['start']:7.2f}–{s['end']:.2f}s  {s['why']}" + (f'  → ouvido isolado: "{s["heard"]}"' if "heard" in s else ""))
    for h in hidden:
        print(f"  FALA ESCONDIDA {h['start']:.2f}–{h['end']:.2f}s: \"{h['heard']}\" (fora do transcript: {' '.join(h['extra'])})")
    for f in fails:
        print(f"  {f['kind'].upper():8} em {f['at']:.2f}s  plano: \"{f['plano']}\"  corte: \"{f['corte']}\"")
    for n in notes:
        if "msg" in n:
            print(f"  aviso: {n['msg']}")
        else:
            print(f"  nota {n['kind']} em {n['at']:.2f}s  plano: \"{n['plano']}\"  corte: \"{n['corte']}\"")
    if suspects and args.no_isolate:
        print("  (transcrição isolada pulada: suspeitos não foram ouvidos)")

    bad = len(hidden) + len(fails)
    verdict = "clean" if not bad else f"{bad} achado(s): ouvir cada trecho e corrigir o EDL"
    print(f"VERDICT: {verdict}")
    out = edit / "verify" / "audit_speech.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"cut": str(cut), "suspects": suspects, "hidden": hidden, "plan_fails": fails,
                               "notes": notes, "verdict": verdict}, ensure_ascii=False, indent=2))
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
