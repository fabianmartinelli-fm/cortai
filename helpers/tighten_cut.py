"""Tighten the pauses inside an already rendered Phase-1 cut, then carry Phase 2.

Finds silences longer than --max-pause INSIDE a take of the current cut (acoustic
gate from speech_regions.py on cut.mp4, minus every transcript word, so a quiet
word is never mistaken for a pause), splits that range in two in SOURCE time
(cut time -> source time through the EDL's jcut_timeline) and lets the J-cut
re-join the halves. Never cuts inside a word; keeps `--trail` after the last word
(SKILL.md: >= 250 ms) and `--lead-pad` (30 ms) before the next onset.

A pause that touches a J-cut junction (the overlap zone where two takes are
summed, or a silence spanning two takes) is NOT a pause to cut: it is skipped and
listed.

Heard pause after the cut. The J-cut overlaps the two halves by `lead` frames and
trims the outgoing tail by <= 2 frames, so the pause you HEAR is
    trail + lead_pad - lead - tail.
The helper extends the trail (never below --trail) so the heard residual is at
least --residual seconds (default 0.10 — what the existing J-cut junctions give).

--apply: backs up edl.json (edit/edl.pre-tighten.bak.json), writes the split EDL,
re-renders Phase 1 (render.py --no-subtitles --voice-master), runs verify_cut.py,
then retime_edit.py --apply so edit-data.json, transcript, segments.json,
captions.json and remotion/public/cut.mp4 follow the new timeline.

Usage:
    python helpers/tighten_cut.py <edit> [--max-pause 0.35]            # dry run
    python helpers/tighten_cut.py <edit> --max-pause 0.30 --apply
"""
from __future__ import annotations

import argparse
import copy
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SKILL = HERE.parent
sys.path.insert(0, str(HERE))
from speech_regions import speech_regions  # noqa: E402
from retime_edit import probe_fps  # noqa: E402


def probe_duration(video: Path) -> float:
    return float(subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of",
         "default=nk=1:nw=1", str(video)], capture_output=True, text=True).stdout.strip() or 0)


def word_gaps(cut: Path, words: list[dict], noise: str, min_silence: float):
    """Silent gaps between words, in cut time: [(ps, pe)]. Edge gaps (before the
    first / after the last word) are not returned."""
    dur = probe_duration(cut)
    regions = speech_regions(cut, noise, min_silence, min_speech=0.05)
    sil, cur = [], 0.0
    for a, b in regions:
        if a > cur:
            sil.append((cur, a))
        cur = max(cur, b)
    if cur < dur:
        sil.append((cur, dur))
    ws = sorted((w["start"], w["end"]) for w in words)
    gaps = []
    for a, b in sil:
        pos = a
        for s, e in ws:           # carve every word out of the silence
            if e <= pos or s >= b:
                continue
            if s > pos:
                gaps.append((pos, s))
            pos = max(pos, e)
        if b > pos:
            gaps.append((pos, b))
    first = ws[0][0] if ws else 0
    last = ws[-1][1] if ws else dur
    return [(a, b) for a, b in gaps if a >= first - 1e-6 and b <= last + 1e-6 and a > 0 and b < dur - 1e-3]


def plan_cuts(edl: dict, cut: Path, words: list[dict], a) -> tuple[list[dict], list[dict], float]:
    jt = edl.get("jcut_timeline")
    if not jt or "audio_start_in_output" not in jt[0] or len(jt) != len(edl["ranges"]):
        sys.exit("edl.json has no valid jcut_timeline — re-render Phase 1 with the J-cut first")
    fps = probe_fps(cut)
    cfg = edl.get("jcut") if isinstance(edl.get("jcut"), dict) else {}
    lead = int(cfg.get("lead_frames", 5)) / fps
    tail_est = int(cfg.get("tail_trim_frames", 2)) / fps
    trail = max(a.trail, a.residual + lead + tail_est - a.lead_pad)
    A = [j["audio_start_in_output"] for j in jt]
    ends = [A[i + 1] if i + 1 < len(A) else A[i] + jt[i]["audio_duration"] for i in range(len(A))]

    cuts, skipped = [], []
    for ps, pe in word_gaps(cut, words, a.noise, a.min_silence):
        L = pe - ps
        if L <= a.max_pause:
            continue
        i = max(k for k in range(len(A)) if A[k] <= ps + 1e-6)
        lo = A[i] + (lead if i > 0 else 0.0)     # the first `lead` of a take is the J-cut overlap
        if ps < lo - 1e-6 or pe > ends[i] + 1e-6:
            skipped.append({"ps": ps, "pe": pe, "why": "spans a J-cut junction (already a cut)"})
            continue
        p1, p2 = ps + trail, pe - a.lead_pad
        r = edl["ranges"][i]
        s1 = r["start"] + (p1 - A[i])
        s2 = r["start"] + (p2 - A[i])
        s1 = math.ceil(s1 * fps - 1e-6) / fps       # keep the trail: round the first edge OUT
        s2 = math.floor(s2 * fps + 1e-6) / fps      # keep the lead pad: round the second edge IN
        if (s2 - s1) * fps < 1 - 1e-6:
            skipped.append({"ps": ps, "pe": pe, "why": "no whole frame left to remove between trail and lead pad"})
            continue
        # what is HEARD afterwards: both kept margins minus the J-cut overlap and tail trim
        we = r["start"] + (ps - A[i])
        wo = r["start"] + (pe - A[i])
        heard = (s1 - we) + (wo - s2) - lead - tail_est
        if L - heard < a.min_cut:
            skipped.append({"ps": ps, "pe": pe, "why": f"would shorten the heard pause by only {(L - heard) * 1000:.0f} ms"})
            continue
        removed = s2 - s1
        cuts.append({"range": i, "ps": ps, "pe": pe, "len": L, "s1": round(s1, 6), "s2": round(s2, 6),
                     "removed": removed, "heard_after": heard, "saves": removed + lead + tail_est})
    return cuts, skipped, fps


def split_ranges(edl: dict, cuts: list[dict]) -> list[dict]:
    by = {}
    for c in cuts:
        by.setdefault(c["range"], []).append(c)
    out = []
    for i, r in enumerate(edl["ranges"]):
        pieces, start = [], r["start"]
        for c in sorted(by.get(i, []), key=lambda c: c["s1"]):
            pieces.append((start, c["s1"]))
            start = c["s2"]
        pieces.append((start, r["end"]))
        for k, (s, e) in enumerate(pieces):
            n = copy.deepcopy(r)
            n["start"], n["end"] = round(s, 6), round(e, 6)
            if k:
                n.pop("chapter", None)      # the section-opener marker stays on the first half
            out.append(n)
    return out


def run(cmd: list[str], cwd: Path | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("edit", type=Path)
    ap.add_argument("--max-pause", type=float, default=0.35, help="cut pauses longer than this (s)")
    ap.add_argument("--residual", type=float, default=0.10, help="heard pause to leave after the cut (s)")
    ap.add_argument("--trail", type=float, default=0.25, help="min kept after the last word (SKILL.md: 250 ms)")
    ap.add_argument("--lead-pad", type=float, default=0.03, help="kept before the next onset (30 ms)")
    ap.add_argument("--min-cut", type=float, default=0.06, help="skip cuts removing less than this (s)")
    ap.add_argument("--noise", default="-33dB")
    ap.add_argument("--min-silence", type=float, default=0.10)
    ap.add_argument("--apply", action="store_true")
    a = ap.parse_args()

    edit = a.edit.resolve()
    edl_path, cut = edit / "edl.json", edit / "cut.mp4"
    tr_path = edit / "transcripts" / "cut.json"
    for p in (edl_path, cut, tr_path):
        if not p.exists():
            sys.exit(f"missing: {p}")
    edl = json.loads(edl_path.read_text())
    words = [w for w in json.loads(tr_path.read_text())["words"] if w.get("type") == "word"]

    cuts, skipped, fps = plan_cuts(edl, cut, words, a)
    old_total = edl.get("total_duration_s") or probe_duration(cut)
    saves = sum(c["saves"] for c in cuts)
    print(f"pauses > {a.max_pause}s inside a take: {len(cuts)} to cut, {len(skipped)} skipped")
    print("   #  take  cut time (pause)    len   | source cut          removes  heard-after")
    for n, c in enumerate(cuts, 1):
        print(f"  {n:2d}  {c['range']:3d}  {c['ps']:7.2f} -> {c['pe']:7.2f}  {c['len']:5.2f}s | "
              f"{c['s1']:8.3f} -> {c['s2']:8.3f}  {c['removed']:5.2f}s  ~{c['heard_after']:.2f}s")
    for s in skipped:
        print(f"  skip {s['ps']:7.2f} -> {s['pe']:7.2f} ({s['pe'] - s['ps']:.2f}s): {s['why']}")
    print(f"estimated duration: {old_total:.2f}s -> ~{old_total - saves:.2f}s (-{saves:.2f}s; "
          f"J-cut lead/tail-trim make the exact figure land a few frames off)")

    if not a.apply:
        print("DRY RUN — nothing written. Re-run with --apply.")
        return
    if not cuts:
        print("nothing to cut.")
        return

    bak = edit / "edl.pre-tighten.bak.json"
    if bak.exists():
        sys.exit(f"{bak} already exists — a previous tighten was not carried through retime. "
                 "Move it away (it is the 'old EDL' for retime_edit.py) and re-run.")
    shutil.copy2(edl_path, bak)
    new = {k: v for k, v in edl.items() if k != "jcut_timeline"}
    new["ranges"] = split_ranges(edl, cuts)
    new["total_duration_s"] = round(old_total - saves, 3)
    edl_path.write_text(json.dumps(new, ensure_ascii=False, indent=2))
    print(f"edl.json: {len(edl['ranges'])} -> {len(new['ranges'])} ranges (backup {bak.name})")

    print("re-rendering Phase 1 ...")
    r = run(["uv", "run", "python", "helpers/render.py", str(edl_path), "-o", str(cut),
             "--no-subtitles", "--voice-master"], cwd=SKILL)
    if r.returncode:
        print((r.stdout + r.stderr)[-2500:])
        sys.exit(f"render failed — the OLD edl is at {bak}; restore it with: cp {bak} {edl_path}")
    print("\n".join(r.stdout.strip().splitlines()[-4:]))

    v = run([sys.executable, str(HERE / "verify_cut.py"), str(edl_path), str(cut)])
    print("verify_cut:", "clean" if v.returncode == 0 else "FLAGS (review below)")
    print("\n".join(v.stdout.strip().splitlines()[-25:]))

    rt = run([sys.executable, str(HERE / "retime_edit.py"), str(edit), "--old-edl", str(bak), "--apply"])
    print(rt.stdout.strip() or rt.stderr.strip())
    if rt.returncode:
        sys.exit("retime_edit failed — cut.mp4 is already the NEW render; Phase 2 still describes the old one")
    bak.rename(edit / "edl.pre-tighten.done.json")     # old EDL kept, no longer blocks the next run


if __name__ == "__main__":
    main()
