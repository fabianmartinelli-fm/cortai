#!/usr/bin/env python3
"""Check the rhythm of an edit against the direction rules, by numbers.

    uv run python helpers/rhythm_check.py <edit>            # reads remotion/public/*.json
    uv run python helpers/rhythm_check.py <edit> --video final.mp4   # + frozen picture
    uv run python helpers/rhythm_check.py --selftest

A "change" is anything the viewer sees happen besides the caption: a take cut
(with its zoom), a layout, split or stage window opening or closing, a chapter title or scene text, a step of
a graphic or of a world prop, the headline leaving, the follow button, a hit.
From those times it reports, each with a verdict (exit 1 when one FAILs):

  longest gap     no stretch over 6 s with nothing changing (over 4 s is a note)
  layout share    40-65% of the runtime inside a layout window (videos of 12 s+
                  with layouts; a faceless video has no layouts and is skipped)
  bare ending     the stretch after the last change is at most 4 s
  hits            at most 3 picked peaks
  frozen picture  with --video: no stretch of 0.6 s+ where the picture is still
                  (catches a dead graphic in a faceless video; a talking head
                  never freezes, so this passes trivially there)

It checks the plan, not the taste. A video can pass and still be dull.
"""
import argparse
import json
import pathlib
import re
import subprocess
import sys


def _ats(node, out):
    """Every numeric `at` inside props (rows, bubbles, branches...)."""
    if isinstance(node, dict):
        for k, v in node.items():
            if k == "at" and isinstance(v, (int, float)):
                out.append(float(v))
            else:
                _ats(v, out)
    elif isinstance(node, list):
        for v in node:
            _ats(v, out)


def changes(data, segments):
    t = [float(s["start"]) for s in segments]
    windows = (list(data.get("layouts") or []) + list((data.get("world") or {}).get("scenes") or [])
               + list(data.get("splitInserts") or []) + list(data.get("stage") or []))
    for w in windows:
        t += [float(w[k]) for k in ("start", "end") if isinstance(w.get(k), (int, float))]
        t += [float(v) for v in (w.get("cues") or {}).values() if isinstance(v, (int, float))]
        _ats(w.get("props"), t)
    t += [float(c["start"]) for c in (data.get("chapters") or []) + (data.get("sceneTexts") or [])
          if isinstance(c.get("start"), (int, float))]
    hook = data.get("hook") or {}
    if hook.get("enabled") and isinstance(hook.get("endSec"), (int, float)):
        t.append(float(hook["endSec"]))
    cta = data.get("followCta") or {}
    t += [float(cta[k]) for k in ("start", "at") if isinstance(cta.get(k), (int, float))]
    t += [float(h) for h in data.get("hits") or [] if isinstance(h, (int, float))]
    return sorted(set(round(x, 3) for x in t))


def report(data, segments, dur):
    t = [x for x in changes(data, segments) if 0 <= x < dur]
    edges = [0.0] + t + [dur]
    gaps = sorted(((b - a, a) for a, b in zip(edges, edges[1:])), reverse=True)
    longest, at = gaps[0]
    layouts = data.get("layouts") or []
    share = sum(float(w["end"]) - float(w["start"]) for w in layouts) / dur if dur else 0
    tail = dur - (t[-1] if t else 0.0)
    hits = len(data.get("hits") or [])
    rows = [("longest gap", f"{longest:.1f} s from {at:.1f} s" + (" (note: over 4 s)" if 4 < longest <= 6 else ""), longest <= 6.0)]
    if layouts and dur >= 12:
        rows.append(("layout share", f"{share * 100:.0f}% of {dur:.1f} s", 0.40 <= share <= 0.65))
    rows.append(("bare ending", f"{tail:.1f} s after the last change", tail <= 4.0))
    rows.append(("hits", f"{hits} picked", hits <= 3))
    return rows


def frozen(video):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(video), "-an", "-vf",
                        "scale=270:-2,freezedetect=n=-55dB:d=0.6", "-f", "null", "-"], capture_output=True, text=True)
    if r.returncode:   # a missing or unreadable file must not read as "nothing frozen"
        raise SystemExit("ffmpeg could not read the video: " + r.stderr.strip()[-200:])
    starts = re.findall(r"freeze_start: ([\d.]+)", r.stderr)
    durs = re.findall(r"freeze_duration: ([\d.]+)", r.stderr)
    spans = [f"{float(s):.1f} s for {float(d):.1f} s" for s, d in zip(starts, durs)]
    return ("frozen picture", ", ".join(spans) or "none", not spans)


def selftest():
    segs = [{"start": 0}, {"start": 3.5}, {"start": 9.0}, {"start": 15.0}]
    data = {"hook": {"enabled": True, "endSec": 3.2},
            "layouts": [{"start": 3.5, "end": 9.0, "cues": {"msg": 4.2}, "props": {"rows": [{"at": 6.1}, {"at": "x"}]}},
                        {"start": 15.0, "end": 19.0, "props": {"items": [{"at": 16.0}, {"at": 17.5}]}}],
            "chapters": [{"start": 9.0, "end": 12.0}, {"start": 12.0, "end": 15.0}], "hits": [6.1]}
    assert changes(data, segs) == [0.0, 3.2, 3.5, 4.2, 6.1, 9.0, 12.0, 15.0, 16.0, 17.5, 19.0]
    ok = report(data, segs, 21.0)
    assert all(r[2] for r in ok), ok                       # longest gap 3.0 s, share 45%, tail 2.0 s
    bad = report({"layouts": [{"start": 1.0, "end": 3.0}], "hits": [1, 2, 3, 4]}, [{"start": 0}], 20.0)
    assert [r[2] for r in bad] == [False, False, False, False], bad
    print("selftest ok")


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("edit", nargs="?", type=pathlib.Path)
    ap.add_argument("--video", type=pathlib.Path)
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args()
    if a.selftest:
        return selftest()
    if not a.edit:
        ap.error("the edit folder is required")
    pub = a.edit / "remotion" / "public"
    data = json.loads((pub / "edit-data.json").read_text())
    seg_file = pub / "segments.json"
    segments = json.loads(seg_file.read_text()).get("segments", []) if seg_file.exists() else []
    dur = float(data.get("durationSec") or 0)
    if dur <= 0:
        raise SystemExit("edit-data.json has no durationSec")
    rows = report(data, segments, dur)
    if a.video:
        rows.append(frozen(a.video))
    for name, value, ok in rows:
        print(f"{name:15s} {value:40s} {'ok' if ok else 'FAIL'}")
    sys.exit(0 if all(r[2] for r in rows) else 1)


if __name__ == "__main__":
    main()
