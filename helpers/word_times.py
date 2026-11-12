#!/usr/bin/env python3
"""Word times of a transcript, compact, for placing cues and window edges.

Hard Rule 13 keeps the raw transcript JSON out of context; `takes_packed.md` is
phrase-level. This prints the middle ground: one line per phrase, each word as
`start word`, so a cue ("the frame he says 'orçamento'") can be read off.

    uv run python helpers/word_times.py <edit>/transcripts/cut.json
    uv run python helpers/word_times.py <edit>/transcripts/cut.json --from 6.5 --to 13
    uv run python helpers/word_times.py <edit>/transcripts/cut.json --ends   # start-end word

`--ends` prints each word as `start-end word`: the end is what a window edge or
a range tail is placed on (a trail starts at the last word's END, Hard Rule 5).

Times are seconds on that file's own timeline (cut.json → the cut timeline,
which is what `cues`, `layouts` and `chapters` use).
"""
import argparse
import json
import pathlib


def lines(words, gap=0.45, ends=False):
    out, cur, last_end = [], [], None
    for w in words:
        start, end = float(w["start"]), float(w.get("end") or w["start"])
        if cur and (last_end is not None and start - last_end > gap or cur[-1].rstrip().endswith((".", "!", "?", "…"))):
            out.append("  ".join(cur))
            cur = []
        stamp = f"{start:.2f}-{end:.2f}" if ends else f"{start:.2f}"
        cur.append(f"{stamp} {w.get('text', w.get('word', '')).strip()}")
        last_end = end
    if cur:
        out.append("  ".join(cur) + f"  (ends {last_end:.2f})")
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("transcript", type=pathlib.Path)
    ap.add_argument("--from", dest="t0", type=float, default=0.0)
    ap.add_argument("--to", dest="t1", type=float, default=1e9)
    ap.add_argument("--ends", action="store_true", help="print start-end per word")
    a = ap.parse_args()
    words = [w for w in json.loads(a.transcript.read_text()).get("words", [])
             if w.get("type", "word") == "word" and w.get("start") is not None
             and a.t0 <= float(w["start"]) < a.t1]
    if not words:
        raise SystemExit("no words in that range")
    print("\n".join(lines(words, ends=a.ends)))


if __name__ == "__main__":
    main()
