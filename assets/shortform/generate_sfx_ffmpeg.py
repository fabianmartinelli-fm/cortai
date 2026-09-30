"""SFX pack v2 — synthesised with ffmpeg only (no downloads, no API, no numpy).

    python3 generate_sfx_ffmpeg.py [outdir]      # default: public/sfx

Writes riser / impact / tick / swoosh-soft / swoosh-fast / ui-pop as 48 kHz mono
MP3, each peak-normalised to -3 dBFS (measured on the ENCODED file and corrected
once, since MP3 encoding moves the peak by a few tenths of a dB). Envelopes are
computed per sample inside `aevalsrc` (the `volume` filter's per-frame expression
steps every 21 ms and zippers on noise). Every sound starts on a zero crossing or
a <=8 ms fade-in and ends on a fade-out, so nothing clicks at the seams.
Transient at t=0 for all of them EXCEPT `riser`, which ENDS at its peak.
The older files (whoosh, pop, click*, caption-*, cut-click, tictac) come from
generate_sfx.py / were added by hand and are left alone.
"""
from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

SR = 48000
TARGET = -3.0
N = "(random(0)*2-1)"  # white noise sample


def ff(*args: str) -> str:
    r = subprocess.run(["ffmpeg", "-hide_banner", "-y", *args], capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr[-800:])
    return r.stderr


def src(expr: str, d: float) -> list[str]:
    return ["-f", "lavfi", "-i", f"aevalsrc='{expr}':s={SR}:d={d}"]


def peak_db(path: Path) -> float:
    return float(re.search(r"max_volume: (-?[\d.]+) dB", ff("-i", str(path), "-af", "volumedetect", "-f", "null", "-")).group(1))


def build(name: str, out: Path, inputs: list[str], graph: str, d: float, tail: float = 0.012) -> None:
    """graph: filter_complex ending in [m]; then fade-out + peak normalisation."""
    wav = out / f"{name}.wav"
    fade = f"afade=t=out:st={d - tail:.4f}:d={tail}"
    ff(*inputs, "-filter_complex", f"{graph};[m]{fade}[o]", "-map", "[o]", "-ar", str(SR), "-ac", "1", str(wav))
    gain = TARGET - peak_db(wav)
    mp3 = out / f"{name}.mp3"
    for _ in range(2):  # encode, measure, correct once
        ff("-i", str(wav), "-af", f"volume={gain:.3f}dB", "-ar", str(SR), "-ac", "1", "-c:a", "libmp3lame", "-b:a", "192k", str(mp3))
        err = TARGET - peak_db(mp3)
        if abs(err) < 0.25:
            break
        gain += err
    wav.unlink()


def main() -> None:
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent / "public" / "sfx"
    out.mkdir(parents=True, exist_ok=True)

    # RISER 1.2 s — tone chirp 180 -> 2400 Hz + noise brightening; both swell with t^2.5
    # and stop AT THE PEAK (8 ms tail only). Trigger it 1.2 s before the reveal frame.
    T = 1.2
    k = (2400 - 180) / (2 * T)
    build("riser", out,
          src(f"sin(2*PI*(180*t+{k}*t*t))*pow(t/{T},2.5)", T) + src(f"{N}*pow(t/{T},2.5)", T),
          "[1:a]highpass=f=1200,lowpass=f=9000[n];[0:a][n]amix=inputs=2:weights=1 0.55:normalize=0[m]", T, tail=0.008)

    # IMPACT 0.6 s — sub boom (pitch 130 -> 40 Hz, exp decay) + 2nd harmonic so phone speakers still hear it + 25 ms noise transient
    T = 0.6
    build("impact", out,
          src(f"(sin(2*PI*(40*t+90*0.05*(1-exp(-t/0.05))))+0.4*sin(4*PI*(40*t+90*0.05*(1-exp(-t/0.05)))))*exp(-t*6.5)*min(1,t/0.002)", T)
          + src(f"{N}*exp(-t*110)*min(1,t/0.0005)", T),
          "[1:a]lowpass=f=5000[n];[0:a][n]amix=inputs=2:weights=1 0.45:normalize=0,lowpass=f=7000[m]", T, tail=0.05)

    # TICK 20 ms — dry: 2.2 kHz ping + 1 ms noise burst
    T = 0.02
    build("tick", out,
          src("sin(2*PI*2200*t)*exp(-t*260)", T) + src(f"{N}*exp(-t*1400)", T),
          "[1:a]highpass=f=2500[n];[0:a][n]amix=inputs=2:weights=1 0.5:normalize=0[m]", T, tail=0.004)

    # SWOOSH-FAST 0.32 s — bright, 6 ms attack; three noise bands decaying at different
    # rates so the spectrum falls as it fades (high dies first = the whip goes away)
    T = 0.32
    build("swoosh-fast", out,
          src(f"{N}*exp(-t*16)*min(1,t/0.006)", T) + src(f"{N}*exp(-t*9)*min(1,t/0.006)", T) + src(f"{N}*exp(-t*6)*min(1,t/0.006)", T),
          "[0:a]highpass=f=3200[h];[1:a]bandpass=f=1400:w=1400:t=h[m1];[2:a]lowpass=f=600[l];[h][m1][l]amix=inputs=3:weights=0.8 1 0.9:normalize=0[m]", T, tail=0.03)

    # SWOOSH-SOFT 0.55 s — warm, 12 ms attack, slower decay, low-passed
    T = 0.55
    build("swoosh-soft", out,
          src(f"{N}*exp(-t*7)*min(1,t/0.012)", T) + src(f"{N}*exp(-t*4.5)*min(1,t/0.012)", T),
          "[0:a]bandpass=f=1800:w=1600:t=h[a];[1:a]lowpass=f=700[b];[a][b]amix=inputs=2:weights=0.7 1:normalize=0,lowpass=f=3500[m]", T, tail=0.06)

    # UI-POP 0.11 s — soft blip, pitch 900 -> 420 Hz, tiny click at t=0
    T = 0.11
    build("ui-pop", out,
          src("sin(2*PI*(420*t+480*0.03*(1-exp(-t/0.03))))*exp(-t*38)*min(1,t/0.0015)", T) + src(f"{N}*exp(-t*600)*0.25", T),
          "[1:a]lowpass=f=3000[n];[0:a][n]amix=inputs=2:weights=1 0.5:normalize=0,lowpass=f=4500[m]", T, tail=0.02)

    for f in ["riser", "impact", "tick", "swoosh-fast", "swoosh-soft", "ui-pop"]:
        print(f"{f}.mp3  peak {peak_db(out / (f + '.mp3')):.1f} dB")


if __name__ == "__main__":
    main()
