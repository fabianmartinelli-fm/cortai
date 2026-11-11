"""Music ducking for the delivery mix: an ffmpeg filter that dips the soundtrack
around every "hit" so the impact / riser landing / hero word reads.

    python3 helpers/duck_mix.py <edit> [--db 4] [--hold 0.5] [--pre 0.1]
                                       [--attack 0.08] [--release 0.4]
                                       [--all-stage] [--json]
    python3 helpers/duck_mix.py --selftest

Hits (seconds on the cut timeline, from remotion/public/edit-data.json):
  * hits[] — a top-level list of seconds: the one to three moments the director
    picked as the peaks of the video (auto mode writes this). `followCta.at` counts too.
  * stage[] items tagged with a riser or impact — `sfx` (string/list/dict) mentioning
    "riser"/"impact", or an `impact`/`riser` key. The hit is `impactAt` / `hitAt` if
    present, else the item's `start` (a riser lands on the reveal = start). --all-stage
    treats every stage item's `start` as a hit.
  * captions.hero[] — `start` (or `at`) of each hero word.
  * transitions[] — `at`.

Envelope per hit (in dB, the deepest of overlapping hits wins): ramps DOWN to -db over
`attack` seconds ending `pre` seconds before the hit, holds -db for `hold` seconds
(pre before the hit + hold-pre after it), then ramps back over `release` seconds.
Defaults: -4 dB, 0.5 s hold, 80 ms attack, 400 ms release, arriving 100 ms before the hit.

Output (stdout): one ffmpeg filter chain, ready to drop after the trilha's volume:

    asetnsamples=n=256:p=0,volume='pow(10,-4*max(...)/20)':eval=frame

`asetnsamples` shrinks the frames from ~1152 to 256 samples so the per-frame gain steps
every 5 ms instead of 24 ms (an 80 ms attack would otherwise be three audible steps).
No hits -> `anull`, so the recipe stays valid.

Plug-in (references/shortform.md, "Remotion audio + soundtrack" / re-mux recipe):

    DUCK=$(python3 ~/.claude/skills/cortai/helpers/duck_mix.py ..)   # from the edit folder
    ...  [2:a]volume=0.0445,${DUCK},afade=t=in:st=0:d=0.4,afade=t=out:st=$FADE:d=1.5[m];  ...

Put it AFTER `volume=0.0445` (the depth is relative) and BEFORE the fades; the trilha starts
at t=0 like the picture, so no time offset is needed. The mp3's own start delay is handled
by ffmpeg (timestamps start at 0).
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path


def _tagged(item: dict) -> bool:
    if item.get("impact") or item.get("riser"):
        return True
    s = json.dumps(item.get("sfx", "")).lower()
    return "riser" in s or "impact" in s


def hits_from(data: dict, all_stage: bool = False) -> list[float]:
    h: list[float] = [float(t) for t in data.get("hits") or [] if isinstance(t, (int, float))]
    t = (data.get("followCta") or {}).get("at")
    if isinstance(t, (int, float)):
        h.append(float(t))
    for it in data.get("stage") or []:
        if all_stage or _tagged(it):
            t = it.get("impactAt", it.get("hitAt", it.get("start")))
            if isinstance(t, (int, float)):
                h.append(float(t))
    for w in (data.get("captions") or {}).get("hero") or []:
        t = w.get("start", w.get("at"))
        if isinstance(t, (int, float)):
            h.append(float(t))
    for tr in data.get("transitions") or []:
        t = tr.get("at")
        if isinstance(t, (int, float)):
            h.append(float(t))
    out: list[float] = []
    for t in sorted(h):
        if not out or t - out[-1] > 0.05:   # merge near-duplicates (riser + word on the same beat)
            out.append(round(t, 3))
    return out


def duck_filter(hits: list[float], db: float = 4.0, hold: float = 0.5, pre: float = 0.1,
                attack: float = 0.08, release: float = 0.4) -> str:
    if not hits:
        return "anull"
    terms = []
    for h in hits:
        a0 = h - pre - attack          # attack starts
        r1 = h - pre + hold + release  # release ends
        # env 0..1: rises over `attack` from a0, falls over `release` into r1, 1 in between
        terms.append(f"clip(min((t-{a0:.3f})/{attack},({r1:.3f}-t)/{release}),0,1)")
    env = terms[0]
    for t in terms[1:]:
        env = f"max({env},{t})"
    return f"asetnsamples=n=256:p=0,volume='pow(10,-{db:g}*{env}/20)':eval=frame"


def _selftest() -> None:
    import numpy as np
    hits, sr = [2.0, 6.0], 48000
    filt = duck_filter(hits)
    assert duck_filter([]) == "anull"
    assert hits_from({"stage": [{"start": 1, "sfx": "riser"}, {"start": 2}], "captions": {"hero": [{"start": 1.02}, {"start": 5}]},
                      "transitions": [{"at": 8}]}) == [1.0, 5.0, 8.0]
    assert hits_from({"hits": [3.5, "x"], "followCta": {"at": 9}}) == [3.5, 9.0]
    r = subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", f"sine=f=440:sample_rate={sr}:duration=10", "-af", filt,
                        "-f", "f32le", "-ac", "1", "-"], capture_output=True)
    assert r.returncode == 0, r.stderr.decode()[-400:]
    x = np.frombuffer(r.stdout, np.float32)
    rms = lambda a, b: float(np.sqrt(np.mean(x[int(a * sr):int(b * sr)] ** 2)))
    base = rms(0.2, 1.0)
    assert 0.085 < base < 0.092, base                    # untouched sine: 0.125 / sqrt2
    deep = 20 * np.log10(rms(2.0, 2.3) / base)            # inside the hold (1.9 .. 2.4)
    assert -4.15 < deep < -3.85, deep
    ramp = 20 * np.log10(rms(1.85, 1.87) / base)          # inside the attack ramp (1.82 .. 1.90), ~half way
    assert -3.5 < ramp < -0.3, ramp
    rel = 20 * np.log10(rms(2.6, 2.62) / base)            # inside the 400 ms release (2.4 .. 2.8), ~half way
    assert -3.0 < rel < -1.0, rel
    after = 20 * np.log10(rms(3.2, 4.0) / base)
    assert abs(after) < 0.05, after
    assert abs(20 * np.log10(rms(5.0, 5.5) / base)) < 0.05                  # gap between hits untouched
    assert 20 * np.log10(rms(6.0, 6.3) / base) < -3.85                      # 2nd hit ducks too
    print(f"selftest ok: base {base:.3f}, hold {deep:.2f} dB, attack {ramp:.2f} dB, release {rel:.2f} dB")
    print(filt)


def main() -> None:
    ap = argparse.ArgumentParser(description="ffmpeg ducking filter for the soundtrack")
    ap.add_argument("edit", type=Path, nargs="?")
    ap.add_argument("--db", type=float, default=4.0)
    ap.add_argument("--hold", type=float, default=0.5)
    ap.add_argument("--pre", type=float, default=0.1)
    ap.add_argument("--attack", type=float, default=0.08)
    ap.add_argument("--release", type=float, default=0.4)
    ap.add_argument("--all-stage", action="store_true", help="every stage item start counts as a hit")
    ap.add_argument("--json", action="store_true", help="print {hits, filter} instead of the bare filter")
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args()
    if a.selftest:
        _selftest()
        return
    if not a.edit:
        ap.error("edit folder required")
    data = json.loads((a.edit / "remotion" / "public" / "edit-data.json").read_text())
    hits = hits_from(data, a.all_stage)
    f = duck_filter(hits, a.db, a.hold, a.pre, a.attack, a.release)
    if a.json:
        print(json.dumps({"hits": hits, "filter": f}, ensure_ascii=False))
    else:
        if not hits:
            print("no hits found (tag stage items with sfx riser/impact, or use --all-stage)", file=sys.stderr)
        print(f)


if __name__ == "__main__":
    main()
