"""Carry Phase 2 along after a Phase-1 re-render changed the cut timeline.

Real incident this automates: one false start removed from the EDL, the cut got
0.9s shorter after 24.13s, and every Phase-2 time plus the transcript had to be
shifted by hand.

Inputs: the EDL BEFORE the change (a copy that still carries its
`jcut_timeline`) and the current edit dir, already re-rendered (edl.json with its
new `jcut_timeline`, cut.mp4, clips_graded/). The helper

  1. matches old ranges to new ranges (same source, overlapping source spans) and
     builds a piecewise old-cut-time -> new-cut-time map. Time inside a removed
     stretch collapses to a point (a START goes to the next kept content, an END to
     the previous kept content); a shortened range maps linearly.
     Two maps: PICTURE ownership (Phase-2 times: layouts, chapters, hits...) and
     AUDIO ownership (transcript words — the J-cut lead puts a take's first word
     before its first picture frame).
  2. remaps every time field of remotion/public/edit-data.json (generic walk:
     keys start/end/at/endSec/cut/time/t, `cues` values, `hits` items; known
     non-time numbers are skipped; any OTHER numeric key is reported, untouched)
     and every word of transcripts/cut.json;
  3. drops list items (windows, layouts, chapters...) that collapse to < 2 frames
     and reports them; words inside removed content are dropped;
  4. sets durationSec from the decoded frame count of the new cut.mp4;
  5. regenerates segments.json as references/shortform.md specifies (frame counts
     of clips_graded/seg_*_v.mp4, asserted against jcut_timeline and cut.mp4),
     captions.json (captions_for_remotion.py), track.json length, and copies
     cut.mp4 into remotion/public/.

Nothing is written until every check passes. Backups of every rewritten JSON go to
<edit>/retime_bak/<stamp>/<name>.bak.json. The previous remotion/public/cut.mp4 is
backed up as cut.bak.mp4 in the same folder. applied.json blocks double application.

Usage:
    python helpers/retime_edit.py <edit> --old-edl <old edl copy>            # dry run
    python helpers/retime_edit.py <edit> --old-edl <old edl copy> --apply
"""
from __future__ import annotations

import argparse
import bisect
import glob
import hashlib
import json
import shutil
import subprocess
import sys
import time
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
EPS = 1e-6

# --- edit-data.json vocabulary ------------------------------------------------
TIME_KEYS = {"start", "end", "at", "endSec", "startSec", "cut", "time", "t"}
END_KEYS = {"end", "endSec"}
TIME_DICTS = {"cues"}      # {name: seconds}
TIME_LISTS = {"hits"}      # [seconds, ...]
# Known numeric keys that are NOT times. Anything numeric outside both sets is
# reported as unknown and left untouched.
SKIP_KEYS = {
    "width", "height", "fps", "fontSize", "zoom", "zooms", "x", "y", "w", "h",
    "focusY", "focusX", "selectionY", "selectionX", "maxFontPx", "paddingTop",
    "paddingBottom", "pushIn", "targetX", "targetY", "volume", "opacity", "scale",
    "size", "count", "index", "order", "zIndex", "rotation", "angle", "blur",
    "radius", "gap", "padding", "version", "confidence", "durationSec",
}


def isnum(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


# --- media probes ---------------------------------------------------------------
def probe_fps(video: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
         "stream=r_frame_rate", "-of", "default=nw=1:nk=1", str(video)],
        capture_output=True, text=True).stdout.strip()
    n, _, d = out.partition("/")
    return float(n) / float(d or 1)


def nb_frames(video: Path, count: bool = False) -> int:
    key = "nb_read_frames" if count else "nb_frames"
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0",
         *(["-count_frames"] if count else []), "-show_entries", f"stream={key}",
         "-of", "default=nw=1:nk=1", str(video)], capture_output=True, text=True)
    try:
        return int(r.stdout.strip())
    except ValueError:
        sys.exit(f"ffprobe could not count frames of {video}: {r.stderr.strip()[-200:]}")


# --- span model -----------------------------------------------------------------
def spans(edl: dict, mode: str) -> list[tuple[str, float, float, float]]:
    """(source, src_lo, src_hi, out_lo) tiles of the output timeline.

    mode "video": the picture each take OWNS (starts at video_start_in_output,
    skipping the J-cut lead). mode "audio": the audio each take owns, from its
    own audio start to the next take's audio start.
    """
    rs, jt = edl["ranges"], edl.get("jcut_timeline")
    out = []
    if jt:
        if len(jt) != len(rs) or "video_start_in_output" not in jt[0]:
            sys.exit("jcut_timeline missing/stale in an EDL — re-render Phase 1 first")
        for i, (r, j) in enumerate(zip(rs, jt)):
            a, v = j["audio_start_in_output"], j["video_start_in_output"]
            if mode == "video":
                out.append((r["source"], r["start"] + (v - a), r["start"] + (v - a) + j["video_duration"], v))
            else:
                nxt = jt[i + 1]["audio_start_in_output"] if i + 1 < len(jt) else a + j["audio_duration"]
                out.append((r["source"], r["start"], r["start"] + (nxt - a), a))
    else:  # butt-join: ranges concatenated end to end
        cum = 0.0
        for r in rs:
            d = r["end"] - r["start"]
            out.append((r["source"], r["start"], r["end"], cum))
            cum += d
    return out


class TMap:
    """Piecewise old-time -> new-time map (slope 1 inside a piece)."""

    def __init__(self, old: list, new: list, new_total: float):
        pieces = []
        for so, olo, ohi, oout in old:
            cand = []
            for sn, nlo, nhi, nout in new:
                if sn != so:
                    continue
                a, b = max(olo, nlo), min(ohi, nhi)
                if b - a > 1e-4:
                    cand.append((oout + a - olo, oout + b - olo, nout + a - nlo))
            cand.sort()
            cursor = -1e18
            for a, b, n in cand:   # a new range overlapping another in source: first wins
                if a < cursor:
                    n += cursor - a
                    a = cursor
                if b - a > 1e-4:
                    pieces.append((a, b, n))
                    cursor = b
        pieces.sort()
        self.p, self.total = pieces, new_total
        self.los = [x[0] for x in pieces]

    def locate(self, t: float):
        i = bisect.bisect_right(self.los, t + 2e-3) - 1
        if i >= 0 and t <= self.p[i][1] + 2e-3:   # edges carry 6-dp rounding of the EDL
            return i, True
        return i, False

    def __call__(self, t: float, side: str = "start") -> float:
        i, inside = self.locate(t)
        if inside:
            lo, _, n = self.p[i]
            return min(self.total, n + max(0.0, t - lo))
        if side == "start":     # removed stretch: START moves to the next kept content
            return self.p[i + 1][2] if i + 1 < len(self.p) else self.total
        if i < 0:               # END moves back to the previous kept content
            return 0.0
        lo, hi, n = self.p[i]
        return min(self.total, n + hi - lo)

    def shift_at(self, t: float):
        i, inside = self.locate(t)
        return (self.p[i][2] - self.p[i][0]) if inside else None

    def invert(self, tn: float):
        for lo, hi, n in self.p:
            if n - EPS <= tn <= n + (hi - lo) + EPS:
                return lo + (tn - n)
        return None

    def describe(self) -> list[str]:
        rows, cur = [], None
        prev_hi = 0.0
        for lo, hi, n in self.p:
            sh = round(n - lo, 4)
            if lo - prev_hi > 0.02:
                rows.append(f"  removed  old {prev_hi:8.3f} -> {lo:8.3f}  ({lo - prev_hi:6.3f}s collapse)")
                cur = None
            if cur is not None and abs(cur[2] - sh) < 5e-4 and abs(cur[1] - lo) < 0.02:
                cur[1] = hi
            else:
                cur = [lo, hi, sh]
                rows.append(cur)
            prev_hi = hi
        out = []
        for r in rows:
            out.append(r if isinstance(r, str) else
                       f"  old {r[0]:8.3f} -> {r[1]:8.3f}   shift {r[2]:+8.3f}s")
        return out


# --- edit-data walk -------------------------------------------------------------
class Walker:
    def __init__(self, tmap: TMap, fps: float):
        self.m, self.fps = tmap, fps
        self.changed = 0
        self.in_gap = []                      # point events that fell into removed content
        self.dropped = []                     # list items collapsed < 2 frames
        self.unknown = defaultdict(list)      # key -> [paths]

    def mapt(self, v: float, side: str, path: str) -> float:
        _, inside = self.m.locate(v)
        if not inside:
            self.in_gap.append(f"{path}={v}")
        nv = round(self.m(v, side), 4)
        if abs(nv - v) > 1e-9:
            self.changed += 1
        return nv

    def walk(self, node, path: str, key: str = "", sib_starts=frozenset()):
        if isinstance(node, dict):
            out = {}
            for k, v in node.items():
                p = f"{path}.{k}" if path else k
                if k in TIME_KEYS and isnum(v):
                    side = "start"
                    # an END that touches a sibling's START (chapters tile) moves with it
                    if k in END_KEYS and not any(abs(v - s) < 1e-3 and s != node.get("start") for s in sib_starts):
                        side = "end"
                    out[k] = self.mapt(v, side, p)
                elif k in TIME_DICTS and isinstance(v, dict):
                    out[k] = {kk: (self.mapt(vv, "start", f"{p}.{kk}") if isnum(vv) else vv)
                              for kk, vv in v.items()}
                elif k in TIME_LISTS and isinstance(v, list):
                    out[k] = [self.mapt(x, "start", f"{p}[{i}]") if isnum(x) else x
                              for i, x in enumerate(v)]
                elif isinstance(v, (dict, list)):
                    out[k] = self.walk(v, p, k)
                else:
                    if isnum(v) and k not in SKIP_KEYS:
                        self.unknown[k].append(p)
                    out[k] = v
            return out
        if isinstance(node, list):
            if node and all(isnum(x) for x in node):
                if key not in SKIP_KEYS and key not in TIME_LISTS:
                    self.unknown[key + "[]"].append(path)
                return node
            starts = frozenset(x["start"] for x in node if isinstance(x, dict) and isnum(x.get("start")))
            res = []
            for i, item in enumerate(node):
                new = self.walk(item, f"{path}[{i}]", key, starts)
                if (isinstance(item, dict) and isnum(item.get("start")) and isnum(item.get("end"))
                        and item["end"] - item["start"] >= 2 / self.fps - 1e-9
                        and new["end"] - new["start"] < 2 / self.fps - 1e-9):
                    self.dropped.append(f"{path}[{i}] old {item['start']}->{item['end']}"
                                        f" ({item.get('src') or item.get('title') or item.get('layout') or ''})".rstrip())
                    continue
                res.append(new)
            return res
        return node


def retime_transcript(tr: dict, amap: TMap):
    words = tr.get("words", [])
    out, dropped, shifted = [], [], 0
    for w in words:
        if not (isnum(w.get("start")) and isnum(w.get("end"))):
            out.append(w)
            continue
        mid = (w["start"] + w["end"]) / 2
        sh = amap.shift_at(mid)
        if sh is None:
            dropped.append(w)
            continue
        nw = dict(w)
        nw["start"], nw["end"] = round(w["start"] + sh, 4), round(w["end"] + sh, 4)
        shifted += abs(sh) > 1e-9
        out.append(nw)
    # spacing elements: keep them between the surrounding (new) words
    real = [w for w in out if w.get("type") == "word"]
    fixed = []
    for w in out:
        if w.get("type") == "spacing":
            prev = max((x["end"] for x in real if x["end"] <= w["end"] + EPS), default=0.0)
            nxt = min((x["start"] for x in real if x["start"] >= w["start"] - EPS), default=w["end"])
            w = dict(w, start=round(max(w["start"], prev), 4), end=round(min(max(w["end"], w["start"]), nxt), 4))
            if w["end"] < w["start"]:
                w["end"] = w["start"]
        fixed.append(w)
    new = dict(tr, words=fixed)
    if tr.get("text") is not None and tr["text"] == "".join(x.get("text", "") for x in words):
        new["text"] = "".join(x.get("text", "") for x in fixed)
    return new, dropped, shifted


# --- segments -------------------------------------------------------------------
def build_segments(edit: Path, edl: dict, fps: float, cut: Path):
    jt = edl.get("jcut_timeline")
    pat = "seg_*_v.mp4" if jt else "seg_*.mp4"
    segs = sorted(p for p in glob.glob(str(edit / "clips_graded" / pat))
                  if jt or not p.endswith(("_v.mp4", "_a.mp4")))
    if len(segs) != len(edl["ranges"]):
        sys.exit(f"{len(segs)} segments for {len(edl['ranges'])} ranges — clips_graded is dirty, re-render Phase 1")
    per = [nb_frames(Path(s)) for s in segs]
    if jt:
        if "video_frames" not in jt[0]:
            sys.exit("jcut_timeline predates frame-exact J-cut — re-render Phase 1")
        plan = [j["video_frames"] for j in jt]
        if plan != per:
            sys.exit(f"jcut_timeline {plan} != segment files {per} — re-render Phase 1")
    real = nb_frames(cut, count=True)
    if sum(per) != real:
        sys.exit(f"segments sum {sum(per)}f != cut.mp4 {real}f — do not ship this file")
    cum = [0]
    for n in per:
        cum.append(cum[-1] + n)
    data = {"segments": [{"start": round(cum[i] / fps, 4), "dur": round(per[i] / fps, 4)}
                         for i in range(len(per))]}
    return data, real


def jt_hash(edl: dict) -> str:
    blob = json.dumps(edl.get("jcut_timeline") or [[r["source"], r["start"], r["end"]] for r in edl["ranges"]],
                      sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(blob.encode()).hexdigest()


# --- main -----------------------------------------------------------------------
def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("edit", type=Path, help="edit dir (edl.json, cut.mp4, transcripts/, remotion/)")
    ap.add_argument("--old-edl", type=Path, required=True,
                    help="EDL copy from BEFORE the change, with its jcut_timeline")
    ap.add_argument("--apply", action="store_true", help="write the changes (default: dry run)")
    args = ap.parse_args()

    edit = args.edit.resolve()
    pub = edit / "remotion" / "public"
    cut = edit / "cut.mp4"
    for need in (edit / "edl.json", cut, pub / "edit-data.json", args.old_edl):
        if not need.exists():
            sys.exit(f"missing: {need}")

    old_edl = json.loads(args.old_edl.read_text())
    new_edl = json.loads((edit / "edl.json").read_text())
    ed = json.loads((pub / "edit-data.json").read_text())
    fps = float(ed.get("fps") or probe_fps(cut))

    h_old, h_new = jt_hash(old_edl), jt_hash(new_edl)
    ap_path = edit / "retime_bak" / "applied.json"
    applied = json.loads(ap_path.read_text()) if ap_path.exists() else []
    why = None
    if h_old == h_new:
        why = "o EDL antigo tem a mesma jcut_timeline do edl.json atual: nada mudou, não há o que realinhar."
    elif any(a["old"] == h_old and a["new"] == h_new for a in applied):
        why = "este par EDL antigo -> EDL atual já foi aplicado (retime_bak/applied.json)."
    elif any(a["new"] == h_new for a in applied):
        why = ("edit-data.json e transcrição já foram gerados contra a jcut_timeline atual "
               "(uma aplicação anterior terminou nela). Aplicar de novo deslocaria tudo em dobro.")
    if why:
        print(f"RECUSADO: {why}")
        sys.exit(2)

    segments, new_frames = build_segments(edit, new_edl, fps, cut)
    new_total = round(new_frames / fps, 4)
    old_total = float(old_edl.get("total_duration_s") or 0)
    if abs(float(ed.get("durationSec", old_total)) - old_total) > 0.05:
        print(f"WARNING: edit-data durationSec {ed.get('durationSec')} != old EDL total {old_total}: "
              "edit-data may not match the old cut; the map would be applied to the wrong timeline.")

    vmap = TMap(spans(old_edl, "video"), spans(new_edl, "video"), new_total)
    amap = TMap(spans(old_edl, "audio"), spans(new_edl, "audio"), new_total)

    print(f"cut: {old_total:.3f}s -> {new_total:.3f}s  ({new_total - old_total:+.3f}s, {new_frames}f @ {fps:g}fps)")
    print("time map (picture ownership):")
    print("\n".join(vmap.describe()))

    # edit-data
    w = Walker(vmap, fps)
    new_ed = w.walk(ed, "")
    new_ed["durationSec"] = new_total
    print(f"\nedit-data.json: {w.changed} time fields moved, durationSec {ed.get('durationSec')} -> {new_total}")
    for d in w.dropped:
        print(f"  DROPPED (collapsed < 2 frames): {d}")
    if w.in_gap:
        print(f"  {len(w.in_gap)} point event(s)/edge(s) sat in removed content -> moved to the collapse point: "
              + ", ".join(w.in_gap[:8]) + (" ..." if len(w.in_gap) > 8 else ""))
    if w.unknown:
        print("  UNKNOWN numeric keys (left untouched — check them by hand):")
        for k, ps in sorted(w.unknown.items()):
            print(f"    {k}: {len(ps)}x e.g. {ps[0]}")
    else:
        print("  no unknown numeric keys")

    # transcript
    tr_path = edit / "transcripts" / "cut.json"
    new_tr = None
    if tr_path.exists():
        tr = json.loads(tr_path.read_text())
        new_tr, dropped, shifted = retime_transcript(tr, amap)
        dw = [x for x in dropped if x.get("type") == "word"]
        print(f"\ntranscripts/cut.json: {shifted} elements shifted, {len(dw)} words dropped (removed content)"
              + (": " + " ".join(x["text"] for x in dw[:12]) if dw else ""))
    else:
        print("\ntranscripts/cut.json missing — captions NOT regenerated")

    # track.json
    tk_path = pub / "track.json"
    new_tk = None
    if tk_path.exists():
        tk = json.loads(tk_path.read_text())
        n = new_frames
        if tk.get("neutral"):
            pts = [tk["points"][0]] * n if tk.get("points") else []
        else:
            pts = []
            for k in range(n):
                t = vmap.invert(k / fps)
                idx = min(len(tk["points"]) - 1, max(0, round(t * fps))) if t is not None else (len(pts) and None)
                pts.append(tk["points"][idx] if idx is not None else pts[-1])
        new_tk = dict(tk, points=pts, count=n)
        print(f"track.json: {tk.get('count')} -> {n} points ({'neutral' if tk.get('neutral') else 'resampled'})")

    print(f"segments.json: {len(segments['segments'])} segments, asserted against jcut_timeline and cut.mp4 ({new_frames}f)")

    if not args.apply:
        print("\nDRY RUN — nothing written. Re-run with --apply.")
        return

    stamp = time.strftime("%Y%m%d-%H%M%S")
    bak = edit / "retime_bak" / stamp
    bak.mkdir(parents=True, exist_ok=True)

    def save(path: Path, data) -> None:
        if path.exists():
            shutil.copy2(path, bak / (path.stem + ".bak.json"))
        path.write_text(json.dumps(data, ensure_ascii=False, indent=1 if path.name != "captions.json" else 2),
                        encoding="utf-8")

    save(pub / "edit-data.json", new_ed)
    save(pub / "segments.json", segments)
    if new_tr is not None:
        save(tr_path, new_tr)
    if new_tk is not None:
        save(tk_path, new_tk)
    shutil.copy2(args.old_edl, bak / "old-edl.bak.json")
    if (pub / "cut.mp4").exists():
        shutil.copy2(pub / "cut.mp4", bak / "cut.bak.mp4")
    shutil.copy2(cut, pub / "cut.mp4")
    applied.append({"old": h_old, "new": h_new, "stamp": stamp})
    ap_path.write_text(json.dumps(applied, indent=1))
    if new_tr is not None:
        capf = pub / "captions.json"
        if capf.exists():
            shutil.copy2(capf, bak / "captions.bak.json")
        r = subprocess.run([sys.executable, str(HERE / "captions_for_remotion.py"),
                            "--transcript", str(tr_path), "-o", str(capf)], capture_output=True, text=True)
        print(r.stdout.strip() or r.stderr.strip())
    print(f"\nAPPLIED. backups: {bak}")


if __name__ == "__main__":
    main()
