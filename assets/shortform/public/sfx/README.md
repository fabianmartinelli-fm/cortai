# SFX pack

Play any file from a Remotion `<Sequence from={frame} layout="none"><Audio src={staticFile('sfx/<name>.mp3')} volume={v}/></Sequence>`
(or the `<Sfx>` helper in Main.tsx / CustomGraphics.tsx). `volume` is Remotion's 0–1 gain on
the file, applied BEFORE the final `loudnorm`. Resulting peak = file peak + 20·log10(volume):
volume 0.1 = −20 dB, 0.2 = −14 dB, 0.3 = −10.5 dB, 0.5 = −6 dB.

Levels below are the "under a voice" suggestions and follow `references/director.md` §7.1
(whoosh/pop −20…−16 dBFS, tick −26…−22, riser −24→−14, impact −12…−10, beat transition
−14…−10). The voice peaks around −6…−3 dBFS, so an SFX within ±150 ms of a word stays at least
4 dB under it — when in doubt go lower.

**Transient** = where the sound is loud, in ms after the file starts (onset = first sample
above 10% of the peak, peak = loudest sample). Trigger the file so that the transient, not
the file start, lands on the frame you want: `from = eventFrame − round(transientMs × 0.03)`.
Files with a lead-in (marked ⚠) waste that time — subtract it or trim them.

## New (v2) — synthesised with ffmpeg, 48 kHz mono, peak −3 dBFS, no clicks at either end

Regenerate with `python3 generate_sfx_ffmpeg.py public/sfx` (one directory up from here).

| File | Len | Peak / mean (dBFS) | Transient | Volume under voice | Use |
|---|---|---|---|---|---|
| `riser.mp3` | 1.20 s | −2.9 / −13.9 | **ENDS at its peak** (last ~30 ms; onset 10% at 434 ms). Trigger it 1.2 s BEFORE the reveal: `from = revealFrame − 36` | 0.25 (ends at −15) | Build-up into a reveal, key number, mask reveal. Rises t^2.5 — mostly under the voice until the last 400 ms. |
| `impact.mp3` | 0.60 s | −3.2 / −14.7 | t = 0 (onset 0.2 ms, peak 7 ms) | 0.30 (−13.5) | Hero word / key number landing, end of a riser, zoom-through. Sub 130→40 Hz + 2nd harmonic for phones. |
| `tick.mp3` | 20 ms | −3.1 / −16.4 | t = 0 (peak at 0.1 ms) | 0.08 (−25) | Counter steps, one per visible step, max ~8/s. Dry, no tail. |
| `swoosh-fast.mp3` | 0.32 s | −3.0 / −21.4 | t = 0 (onset 1 ms, peak 6 ms), decays 0.3 s | 0.22 (−16) | Whip transition, fast card slide, chip flying in. Bright, spectrum falls as it dies. |
| `swoosh-soft.mp3` | 0.55 s | −3.0 / −19.5 | t ≈ 0 (onset 2 ms, peak 21 ms), decays 0.5 s | 0.14 (−20) | Card/panel entry, ken-burns insert, soft scene change. Warm, low-passed at 3.5 kHz. |
| `ui-pop.mp3` | 0.11 s | −3.0 / −14.8 | t = 0 (onset 0.2 ms, peak 2 ms) | 0.14–0.2 (−20…−17) | Label/chip appears, toggle, tap. Softer and higher than `pop.mp3` (900→420 Hz). |

## Old — as shipped (levels measured with `volumedetect`)

| File | Len | Peak / mean (dBFS) | Transient | Volume under voice | Use |
|---|---|---|---|---|---|
| `whoosh.mp3` | 0.45 s | −2.3 / −16.4 | swells: onset 50 ms, peak 215 ms ⚠ | 0.09–0.15 (code default 0.09–0.1) | Card/insert entry (Main, CustomGraphics). Hump-shaped — anchor the PEAK (`from = frame − 6`) to the arrival. |
| `pop.mp3` | 0.14 s | −4.1 / −18.1 | t = 0 (peak 1 ms) | 0.12 | Shapes / elements popping in (CustomGraphics). |
| `click.mp3` | 30 ms | −4.9 / −20.8 | t = 0 | 0.15 (−21) | UI tap/send. First sample is already hot (0.27) — start it on a word gap. |
| `click1.mp3` | 0.29 s | −11.3 / −38.1 | ⚠ onset 91 ms, peak 99 ms | 0.45 (−18) | Element pop. Trigger `from = frame − 3`. |
| `click2.mp3` | 0.37 s | **−25.0** / −44.3 | ⚠ onset 76 ms, peak 148 ms | do not use | Inaudible under speech at any sane volume (see shortform.md). Use `ui-pop` / `click1`. |
| `cut-click.mp3` | 57 ms | −2.0 / −24.7 | onset 4.5 ms, peak 7 ms | 0.30 (−12.5); CustomGraphics default is 0.9 = −3 dBFS, hot | Flash/beam beat transition. |
| `caption-click.mp3` | 0.41 s | −0.8 / −28.9 | ⚠ onset 173 ms, peak 181 ms | 0.45 (StackedCaptions default `clickVolume`) | Baked per-word click in `stacked` captions; StackedCaptions already compensates the lead-in. |
| `caption-scratch.mp3` | 0.96 s | −0.5 / −20.1 | ⚠ onset 249 ms, peak 639 ms | 0.16 (`scratchVolume`) | Pencil scratch on the circled emphasis word. |
| `tictac.mp3` | 3.34 s | −13.7 / −40.5 | ⚠ first tick at 182 ms; loudest at 1.79 s | 0.30 (−24) | Clock/countdown bed. For counters prefer `tick.mp3`. |

## Checks before trusting a file

`ffmpeg -i <sfx> -af volumedetect -f null -` (peak/mean) and look at where the transient sits.
The pack has been bitten twice: a −25 dB file that mixed "fine" while nothing was heard, and a
click with 180 ms of silence before the hit that landed after the effect ended.
