# AUTO — one command, no gates (the default way to run an edit)

Read this when the user sends `/cortai` with footage and nothing that asks for
control ("edite esse vídeo", "faz o Reel", a bare path). The buyer of this skill
is not an editor. They do not want to approve a cut, pick a caption style on a
tab or read a scene plan; they want the finished video. So in this mode the
editor decides everything a human editor would decide and answers for it at the
end.

The gated flow in SKILL.md (cut approval, Estilo tab, scene-plan approval, hook
copy pick, preview panel) still exists and is what you run when the user asks
for control: "quero aprovar o corte", "abre o painel", "deixa eu escolher o
estilo", `/cortai manual`, or any edit of a video that was already delivered
(notes, re-cuts). Everything else is auto.

## What changes, and what does not

| Gated flow | Auto |
|---|---|
| Stop at `cut.mp4` and wait | Verify the cut numerically (`verify_cut.py`) and go on |
| `awaitingStyle` + Estilo tab | The director picks the style from the content (rules below) and records it in `state.json.style` |
| Scene plan shown for approval | Scene plan written to `project.md`, then built |
| 2–3 hook candidates in chat | Write three, keep the one that names the subject earliest, record the other two in `project.md` |
| Preview launched at the start | Not launched. `state.json` is still written, so `/cortai painel` opens it later with everything in place |

Nothing about production correctness changes. Every Hard Rule stands except the
wait in Rule 1 and Rule 8: the phases still run in order, the cut is still
verified before any graphic is placed, the grade is still detected, never
guessed. The stopwatch runs from the first tool call to the delivery and never
pauses, because nothing waits on the user.

**Still ask, once, and only when the material cannot decide:** no footage or an
unreadable file; audio that `voice_levels.py` shows as unusable; a colour
profile with `confidence: low`; two takes that say opposite things. Anything
that deletes or overwrites a delivered file still needs a yes.

## The run

Reading order: this file, then `shortform.md` (what the toolbox is), then
`director.md` (when and where to use it). Where they disagree with this file
about waiting for the user, this file wins; about craft, they win.

1. Inventory, transcription, colour, light, levels (Phase 1 steps 1–4).
   - "MEMÓRIA ESGOTADA" with `memory_pressure` reporting 30% or more free is a
     stale swap figure, not a real shortage: run `transcribe.py` again with
     `CORTAI_IGNORE_MEMORY=1`, with the 5-minute limit set on the tool call
     that runs it (macOS ships no `timeout` command). Under 30% free, stop and
     tell the user to close apps. The refusal exits with code 1: run
     `transcribe.py` without a pipe (`| tail` returns tail's code, 0, and a
     background run then reads as a success with no transcript).
   - **A name the transcript misspelt** ("Iá" for "IA", a brand, a person) is
     fixed by hand in `transcripts/cut.json` before `captions.json` is
     generated. The caption prints what the file says.
   - **Check the last word of every range against `speech_regions.py`.** The
     aligner can give a spoken digit or a short final word 40ms and place it
     early ("2." at 2.99–3.03 while the sound runs 3.12–3.65). No `/UNALIGNED`
     flag appears. A final word shorter than 80ms whose range has speech after
     it is that case: set its times from the speech region in
     `transcripts/cut.json` before generating `captions.json`.
   - **`voice_levels.py` flags that are only word tails.** A flag that sits on
     the last syllable of a phrase or inside a pause, while the phrases
     themselves measure at or above the median, is the natural fall of the
     voice, not a quiet take: set no `gain_db` for it. A flag that covers a
     whole phrase or range is the real case. `verify_cut.py` printing
     "balanced" for the ranges is the confirmation.
   - `"voice_master": true` in the EDL, always, in auto. The buyer expects a
     treated voice and is not there to ask for it.
   - **Eye contact, after the light and before the EDL.** On the file the EDL
     will cut (`stable/<name>.mp4` when `stabilize_light` applied, else the
     source), run `eye_contact.py <file> --edit-dir <edit>` with no flag. It
     needs the `eyes` extra; if `import mediapipe` fails, skip the step and
     say so in the delivery lines rather than installing mid-run. Apply only
     when the verdict is `drifting` (median slow offset ≥ 0.03 eye widths,
     ~5°) AND `usable` is at least 60%: a speaker who already talks to the
     lens, or a take where the face is mostly turned or lost, is left alone.
     Strength: 0.8 by default (a trace of the real offset stays, which reads as
     human); 0.6 when the debug sheet shows glasses, heavy motion blur or eyes
     under ~80 px wide; never above 0.9 — a fully centred gaze is the uncanny
     stare. When the footage or the transcript shows a moment the speaker
     clearly looks INTO the lens (an opening line before reading, a sign-off),
     pass it as `--lens-at <seconds>`: it replaces the anatomical guess of
     where "on the lens" is, the biggest single gain in accuracy. Then
     `--apply`. `APPLY VERDICT: PASS` ⇒ the EDL `sources` point at
     `stable/<name>.mp4`; `FAIL` (blink count or timing moved, flicker, frames
     changed, offset barely reduced) ⇒ keep the uncorrected file and report
     why. Look at `verify/eye_contact_sheet.jpg` once before using the file: a
     drop-shaped iris, a smeared lash line or a fixed stare is a FAIL whatever
     the numbers say. The "vertical part capped" line says how much of a
     downward (reading) gaze could not be moved because the lower lid already
     cuts the iris: state it in the delivery, do not promise eye contact the
     warp could not give.
   - **Noise, last of the source steps.** `denoise_audio.py <file the EDL will
     cut> --edit-dir <edit>`; on `light` or `strong`, `--apply` and cut
     `clean/<name>.mp4`. Report the measured reduction in the delivery lines,
     and any `clipping: definite` with its times: the editor cannot repair it
     or hear it.
2. EDL, render, `verify_cut.py`, then `audit_speech.py <edit>` (steps 6–7).
   A hidden-speech finding is a cut error: fix the EDL and re-render before
   Phase 2, inside the same 3-loop cap. Flags are fixed inside the 3-loop
   cap that step already has. **The last range of the video ends at its last
   word's end + 250 ms**, never the up-to-500 ms breath Hard Rule 5 allows at a
   beat change: there is no next beat, and `verify_cut.py` reads a trailing
   breath as dead air (a 0.42 s breath measured 0.59 s of `DEADAIR`).
3. Machine data for Phase 2: `cut.json`, `captions.json`, `segments.json`,
   matte and `person_box.json` only when something will sit behind the speaker.
   Word times for cues and window edges come from
   `helpers/word_times.py transcripts/cut.json` (one line per phrase, each
   word with its start; `--ends` adds each word's end, which a window edge or
   a range tail is placed on). The raw JSON stays unread (Hard Rule 13).
4. **Direct it** (next section): theme lines, beat map, scene plan → `project.md`.
5. Start the soundtrack in the background (`music_local.py`), build
   `edit-data.json`, render two or three stills to catch a broken build (a
   missing font, a wrong `fps`). Those stills are not a review round.
6. **Self-review rounds** (section below), then the full render and the mux.
7. `helpers/audio_audit.py final.mp4` (loudness, true peak, silent tail,
   dropouts; a FAIL is fixed in the mux, not reported and shipped) and
   `helpers/rhythm_check.py <edit> --video final.mp4` once more on the
   delivered file. Then, in this order: `timer.py stop` (the stopwatch
   measures up to a `final.mp4` ready to save), the Phase 3 caption
   (`post.json`), and `cost_report.py` last, so the caption's tokens are
   counted. `SKILL.md` gives the same order.
8. Deliver: the file, then at most eight lines — what the video is, the look
   that was chosen and why in one line each, what was measured, and what was
   **not** verified. The editor cannot hear: music taste and SFX level are
   always reported as measured, not listened to.

## Directing without a brief

The picks come from the footage and the transcript, in this order.

**Accent.** `uv run python helpers/palette.py cut.mp4`. A `share` of 0.08 or
more means the room has a colour of its own (an LED strip, a painted wall): use
that accent, so the graphics look lit by the same room. Below that, the
profile's brand colour (`~/.cortai/perfil.md`), and with no profile the
template default: leave `captions.accent` and `hook.accent` out and the
template paints `#ff5200`. Hex values in the examples of this file and of
`shortform.md` belong to the edits they were taken from. Never a second accent.

**Layouts by beat, not one style per video.** The reference look alternates
three states, and the alternation is the rhythm:

- **full** — the plain camera with its zoom cuts. The face is the message:
  hooks, turns, questions, the CTA, anything personal.
- **panel** — a graphic card on top, the speaker in a rounded card below. For a
  beat that explains: a flow, a list, an interface, a before/after.
- **pip** — the graphic takes the height, the speaker is a small card. For a
  beat where the thing shown matters more than him: a screen, a document, a
  long list.

Rules: a layout window starts and ends on a take cut (`segments.json` times,
exactly); never two windows of the same layout back to back unless the graphic
is one continuous idea; the hook window and the CTA are `full`; between 40%
and 65% of the runtime sits in a layout window. Fewer and the video is a
talking head with decorations; more and the speaker disappears. A video of
any length may end inside a layout window when its last sentence is not the
CTA; the graphic then holds its final state to the last frame.

**Which layout for which source.** `pip` gives the graphic a card 910px tall
(1170 without a title). Only a source that fills that height belongs there: a
screen recording, an image, or `graphic:nodes`, which spreads to the corners
and grows. Every other library graphic is a 420px block and sits lost in a
`pip` card: put it in a `panel`.

**The CTA is one sentence, and it is never bare.** The CTA is only the sentence
that asks for the action; an explanation that comes before or after it (what
happens once you click) is a beat like any other and gets its layout. It carries no chapter title. What it shows:

- he asks to follow → `followCta` (a follow button tapped on the word);
- he asks for a comment with a keyword → a `panel` with `graphic:comment`, the
  one exception to "the CTA is `full`";
- anything else ("entra no link", "me chama") → `full`, and it may run 4
  seconds at most with only the caption and the zoom. Longer than that, the
  cut is too loose: trim it in the EDL or move the start of the CTA later.
- **no CTA sentence in the narration** → no `followCta` and no `comment`;
  nothing on screen asks for an action he did not ask for. The last beat is
  edited like any other (a chapter title, `strike` when it names what you no
  longer need) and the "bare ending" check still applies. The call to action
  then lives only in the Phase-3 caption.

**One take, or a short video.** The rules above assume several takes. They
were written before a 7-second single take was run through them and left it
with nothing on screen but the caption, so:

- **No take cut where a window should start?** Use a sentence boundary: the
  onset of the sentence's first word minus 2 frames, as `frame / fps`. The
  layout change is itself the cut; over continuous speech it reads as an edit,
  which is what a single take lacks.
- **Under 12 seconds:** `hook.endSec` is the end of the first sentence and never
  more than 2.5s; one layout window is enough and it may run to the end; the
  40–65% rule does not apply. **Under 5 seconds:** `full` only, no chapter
  title, and the edit is the cover, the caption and the zoom cut.
- **`hook.endSec` always ends at least 0.6s before the video does.** At the
  very end the headline's fade-out is the last thing on screen.

**A chapter title on every beat after the hook.** Eyebrow (2–4 words, where we
are in the argument) plus a title of 1–3 words that names the beat's point, one
word in the accent (a one-word title takes `strike` or no accent). The title is the beat in the viewer's own words, never the
caption repeated: the caption says what he says, the title says what it means.
`strike: true` on the thing the video says you no longer need. Titles change on
cuts. None inside `hook.endSec`.

**The rest of the Estilo picks**, which nobody is there to make: headline
`misto` when there is an accent to paint with (`palette.py` found one, or the
profile has a brand colour), `outline` otherwise; `zoomCuts` on (every cut),
`zoomAuto` on, `tracking` off; `flashCut` off (chapter titles already mark the
beats, and both together read as a strobe); `sfx` on; `musicAI` on, with
`music_local.py --check` run at the start so a missing engine is known before
the render, not after. Record them in `state.json.style` as the gated flow does, with
`"edit": "layouts"` and `"captions": "selecao"` when those are the picks. The
Estilo tab does not list either yet and shows no selection for them; that is
expected, not an error to fix.

**The profile's Extras.** When `~/.cortai/perfil.md` points to another skill
for voice (a content or brand skill), read it for tone, vocabulary and what
never to say, and apply that to the headline, the titles and the Phase-3
caption. Its approval steps and questions do not run in auto, and nothing it
mentions (a handle, a link, an offer) goes on screen unless the narration
says it.

**Captions.** `selecao` for an explanatory or business register (the default in
auto: it is quiet, and the selection box does the emphasis). `stacked` for high
energy and short punchy takes. `karaoke` when the speech is fast and dense and
phrases would not hold. One style per video.

**Density.** Measured on the three reference Reels: something on screen changes
every 2–4 seconds (a layout, a title, a step inside a graphic). Never more than
6 seconds with nothing changing but the caption. A graphic that only appears
does half the job; each one has 2–4 steps that land on spoken words (`cues`).

**A beat no graphic fits** ("entra no link e clica no botão" with no URL said,
so `screen_record.py` has nothing to open): in order, keep the neighbouring
graphic on screen if the beat continues its idea and give it one more step;
else write a component to the contract at the end of the library section;
else leave the beat `full`. Never a graphic that shows something he did not say.

**Never invented:** a number the speaker did not say, a brand's logo redrawn, a
headline from the press, a testimonial. Interface mockups use a fictional
company name or none.

## Data — `edit-data.json`

```jsonc
"hook": {"enabled": true, "style": "outline", "endSec": 3.4,   // or "misto" + "accent"
  "text": "A IA que atende o WhatsApp da minha empresa",
  "maxFontPx": 78, "paddingTop": 250},     // outline only, see below
"followCta": {"start": 21.0, "end": 26.5, "at": 23.4},   // at = the word "segue"
"hits": [15.8],                           // the 1-3 peaks of the video, see Sound
"captions": {"enabled": true, "style": "selecao", "accent": "#a437fa",
  "selectionY": 0.72,                       // pill centre; 0.19 on a faceless video
  "windows": [{"start": 3.2333, "end": 9.6667, "selectionY": 0.4375}]},  // one per layout window
"layouts": [
  {"layout": "panel", "src": "graphic:chat", "start": 3.2333, "end": 9.6667,
   "cues": {"msg": 4.04, "audio": 5.68, "ask": 8.44},
   "props": {"message": "Preciso de um orçamento", "reply": "Qual é o prazo?"}},
  {"layout": "pip", "src": "graphic:nodes", "start": 29.9, "end": 36.1667,
   "props": {"hub": "Sofia", "branches": [{"label": "Responde na hora", "at": 30.64},
                                          {"label": "Entende o pedido", "at": 33.12}]}},
  {"layout": "panel", "src": "assets/tela.mp4", "start": 40.0, "end": 45.8, "fit": "contain"}
],
"chapters": [
  {"start": 3.2333, "end": 9.6667, "eyebrow": "O vai e vem", "title": "Pedido incompleto", "accent": "incompleto"},
  {"start": 12.3, "end": 14.9, "eyebrow": "Sem", "title": "Cronograma", "strike": true}
]
```

- `hook`: the headline styles and their keys are in `shortform.md` → "Visual
  hook". One thing differs in auto: `outline` defaults to a 51px ceiling at
  `paddingTop` 330, sized for a headline over a busy frame, and reads small as
  a cover. Set `maxFontPx` 78 and `paddingTop` 250, then judge frame 0 at
  thumbnail size. `fontSizePx` is the old name of `maxFontPx`; both are a
  ceiling for the fit, and `fontSizePx` wins when both are present.
- `followCta`: `start`/`end` of the CTA sentence, `at` the word that asks.
- `layouts[].src`: `graphic:<name>` (library below), or an image / video under
  `public/` (`fit` cover|contain). `zoom` and `focusY` place the speaker in his
  card: `focusY` is the SOURCE y that lands at the card's top. The default is
  300, which fits a head starting near y 340. To measure: one
  `contact_sheet.py cut.mp4 --times <middle of the window>`, read the y of the
  hair top (sheet pixels × 1920 / tile height) and subtract 40. Being 30px off
  either way is fine; the card has that much margin.
- Caption position per layout: `panel` → `selectionY` 0.4375 (the gap between
  the cards; `stackedOffsetY` −0.062 for stacked), `pip` → 0.63.
- A window with an overlapping chapter starts its graphic card at y 330, without
  one at y 70. Graphics are authored for a 1080×420 block and centred in the card;
  `nodes` in a `pip` grows to a 650px block.
- `splitInserts` (the older tela dividida) still works and takes the same
  `graphic:` sources, `cues` and `props`. Do not mix it with `layouts` in one video.

**Graphic library** (`CustomGraphics.tsx` → `BandGraphic`). Every step is timed
by `cues` (seconds on the cut timeline; the component lands it 2 frames early).
A cue at or before the window's start is clamped to the window's third frame,
so a word spoken just before the cut still gets its step as the graphic
opens: give it the word's real time and let the clamp place it.

| `graphic:` | Shows | `cues` | `props` |
|---|---|---|---|
| `chat` | a text bubble, an audio bubble, a reply typed then sent | `msg`, `audio`, `ask` | `message`, `reply` |
| `assemble` | two inputs merge into a card of rows; the last row is flagged; the title swaps | `junta`, `falta`, `rascunho` | `inputs[2]`, `title`, `titleAfter`, `rows[3]`, `missing` |
| `approve` | a draft with three value rows ticked, a button pressed, then sent | `valores`, `aprova`, `cliente` | `title`, `currency`, `button[3]` |
| `checklist` | up to three rows ticked on their words; `mark: "x"` crosses and strikes them instead | — | `items[{text, at}]`, `mark` |
| `grid` | nine tiles; the centre lights first, the others follow | `pequeno`, `ajuda` | `label` |
| `compare` | two columns; on the cue the left dims and the right lights and ticks | `right` | `left{label, items[3]}`, `right{label, items[3]}` |
| `nodes` | a hub and two to four branches, each line drawn then its card; in a `pip` an odd last branch sits centred | — | `hub`, `branches[{label, at}]` |
| `counter` | one spoken number counting to its value, sized to fit | `count` | `to`, `prefix`, `suffix`, `label`, `eyebrow` |
| `wall` | a tilted wall of tiles drifting past, with a counter pill | `count` | `images[]` (optional), `label`, `count{to, prefix, suffix}` |
| `comment` | the CTA acted out: keyword typed in a comment box, sent, the DM arrives | `type`, `send`, `dm` | `keyword`, `placeholder`, `dm` |
| `inbox` | up to three chats waiting, an unread badge each; a tag lands on every row, then turns into the accent | `sem`, `comprar` | `rows[{text, at}]`, `tag`, `tagAfter` |

Picking one: a contrast the speaker draws ("antes… agora…") → `compare`; a
tool that does several things → `nodes`; what something is not, or who it is
not for ("não é curso, não é pra quem…") → `checklist` with `mark: "x"`; a number he says → `counter` (only a
number that is in the narration, formatted pt-BR by the component); volume or
repetition ("toda semana", "dezenas de pedidos") → `wall`; "comenta X que eu te
mando" → `comment`, in the CTA and nowhere else; messages left unanswered,
leads waiting, "ninguém respondeu" → `inbox` (row text ≤ 18 characters, or it
is cut with an ellipsis at 960px).

**A component written for one edit** (the "else write a component" step above)
stays in that edit's `CustomGraphics.tsx`. Note it in `project.md` under
"Library candidate" with its `cues` and `props`, so it can be promoted to the
template; the next edit does not have it otherwise.

**Sound has a shape, not a level.** A sound on every step at one volume and a
music bed that never moves is the audio version of a slide. Three decisions,
made per video:

- **Pick the peaks.** One to three moments that matter (the number landing,
  the turn of the argument, the CTA word). Write their times in `hits`. The
  mux dips the music around each one, so the ear is told where the peak is:
  `DUCK=$(uv run python helpers/duck_mix.py <edit> --db 8)` and the recipes in
  `shortform.md` take `${DUCK}`. More than three and none of them is a peak.
  Two names, two things: `hits` (plural, a data key) are these picked peaks
  where the music dips; `hit` (singular) is the loudest of the three step-sound
  tiers below. A `hit`-tier sound does not make its moment a peak, and a peak
  needs no `hit`-tier sound.
- **Step sounds are tiered against the voice**, not set by hand: `tick` (a row,
  a count) 21 dB under the voice's peak, `step` (a bubble, a card) 18 dB,
  `hit` (a counter landing, the comment sent, the follow button) 13 dB. The
  components pick the tier; a new component passes `level`, never a volume.
- **The music sits on the frame grid.** Ask `music_local.py` for a tempo whose
  beat is a whole number of frames: at 30 fps, 90 bpm (20 frames), 100 (18) or
  120 (15); at 24 fps, 90 (16) or 120 (12). Calm or explanatory → 90 or 100;
  energetic → 120. A tempo off the grid drifts against every cut.

Each graphic and each `world` prop plays one quiet sound per step, on
the frame the step lands (pop for a bubble or card, tick for a row or a count,
a soft swoosh for a page or a column change, an impact when a counter lands).
They are part of the component, not authored per video, and `"sfx": false`
silences all of them. Chapter titles are silent: they change on cuts, and a cut
that also carries a flash already has its click. Because these sounds live in
Remotion's audio, deliver with Remotion's track when its offset against
`cut.mp4` measures constant: `helpers/audio_offset.py out/render.mp4
../cut.mp4` prints the offset at the head, middle and tail and the verdict
(shortform.md → "Keeping Remotion's audio"). That constant (+42.6 ms measured)
is Remotion's audio arriving late against its own picture: trim it off the head
(`atrim=start=$OFF`, the recipe there) and re-check the delivered file reads ≈0 ms
against `cut.mp4`. Shipped untrimmed, the voice trails the lips by 1.3 frames. A
video with no graphic, no `world` and no stacked caption has nothing of its own
in that track: use the default mux (voice from `cut.mp4`).

**Two traps in the scaffold.** The template's `public/edit-data.json` ships with
`fps: 24` and `durationSec: 30`; neither errors when left as is. Set both from
`ffprobe` of `cut.mp4` before the first still. And the colour check that
compares YAVG of `cut.mp4` and `final.mp4` only holds on a frame with the
camera at 1.0× and nothing drawn; with `zoomCuts` on there is no such frame, so
verify the tags and say the picture comparison was not possible.

A beat that none of these fits gets a new component in `CustomGraphics.tsx`,
written to the same contract: `{f, at, p}`, content inside x 60–1020 and
y 190–610, texts from `p` with defaults, steps on `at(cue)`, text at 40px or
more, and the motion grammar below. Then add its row here.

**Motion grammar** (the helpers at the top of the graphics section of
`CustomGraphics.tsx`). The numbers come from frame-by-frame measurement of
professional motion design, and a component that ignores them is what reads as
machine-made:

- **A landing decelerates.** `ent(f, at)` is the entry: 12 frames, most of the
  travel in the first quarter. The one hero of a graphic (a hub, a title, a
  number) takes `SNAP`: nearly there in 4 frames, then a long tail. Fades run
  about 6 frames and never carry an entry alone.
- **Nothing grows from zero.** An element arrives by coming DOWN to size
  (scale 1.06–1.1 → 1) or by moving in from 20–50px away, with opacity as a
  helper. `0.9 → 1` with a fade is the default to avoid.
- **A leaving accelerates** (`LEAVE`): slow start, peak speed on the last
  frame, so the cut takes it. Exits move; they do not fade. Most graphics need
  no exit, because the window ends on a hard cut.
- **Siblings arrive 2–3 frames apart, unevenly** (`stag(i)`: 0, 3, 5, 8, 10),
  each move longer than the gap. A fixed 4- or 5-frame delay reads as a list
  loading.
- **Almost nothing bounces.** A pulse on a tick is 4–7%, one thing per beat. At
  most one visible spring in a whole video.
- **No dead frame.** A held graphic creeps (`creep(f)`: 3% over about 5
  seconds; the wrapper applies it to every library graphic). A component that
  holds for more than a second between two cues keeps one thing alive of its
  own: a caret, a light, a slow drift.

## Screen recordings — the real page, used like a person would

When the speaker names a site, an app or a tool the viewer can open, the panel
should show that thing, moving, not a drawing of it. `helpers/screen_record.py`
drives a headless browser through a few steps and writes the clip:

```bash
uv run python helpers/screen_record.py https://exemplo.com.br \
  -o <edit>/remotion/public/assets/tela.mp4 --steps <edit>/telas/exemplo.json \
  --size 1008x910 --accent "#ff5200"
```

```json
[{"do": "wait", "ms": 500},
 {"do": "highlight", "at": "h1", "ms": 1000},
 {"do": "type", "at": "#q", "text": "armário de cozinha", "delay": 60},
 {"do": "click", "at": "text=Enviar", "ms": 700},
 {"do": "scroll", "by": 620, "ms": 900},
 {"do": "move", "to": "#plano-pro"}]
```

Then it is a layout source like any other:
`{"layout": "pip", "src": "assets/tela.mp4", "start": 29.9, "end": 36.1667}`.

- **Size the recording to the card it will fill**, so nothing is cropped or
  scaled up: `pip` 1008×910 with a chapter title over it, 1008×1170 without;
  `panel` 1008×490 with a title, 1008×750 without. Media is anchored to the top
  of the card.
- **Write the steps from the sentence.** One clip per beat, 4–8 seconds, and the
  step the sentence is about (the click, the field, the price) lands in the
  middle third. Open with a `highlight` on what the viewer should look at.
  `--shot` writes one PNG after the steps when a still is enough.
- **Read the clip before placing it**: one `contact_sheet.py` of 6–8 frames. A
  cookie banner, a login wall or a layout that broke at this width shows up
  there, not in the render. Dismiss a cookie banner with a `click` on its
  decline button and record again.
- **Boundaries.** Public pages and the user's own app (localhost included). The
  helper refuses anything that is not http(s) and refuses to type into a
  password field; do not work around either. No logging in on the user's
  behalf, no form that sends real data to a third party, no checkout. If the
  thing worth showing is behind a login, ask the user for a recording and treat
  it as a `use` asset.
- **Credit and truth.** The page is shown as it is: never edit its DOM to change
  a price, a number or a name. Third-party pages get a `chapters[].eyebrow` or
  the Phase-3 caption naming the site.
- Needs the `screen` extra once: `uv sync --extra screen` (plus the extras
  already in use) and `uv run playwright install chromium`. Without it, say so
  in the delivery and use a graphic for that beat.

## Self-review rounds — capped

The approval gates are replaced by the editor looking at its own work. That is
a convergence loop, so it has a ceiling agreed in advance and it stops there.

- **Ceiling:** `rodadas` in `<videos_dir>/.claude/loop/config.json`
  (`{"cortai": {"rodadas": 2}}`); **2** when the file does not say. `0` means
  build once and report the findings without fixing.
- **Numbers before eyes.** Each round opens with
  `helpers/rhythm_check.py <edit>`: the longest stretch with nothing changing
  (over 6 s fails), the share of the runtime in layout windows, how long the
  ending runs bare, how many peaks were picked. A FAIL there is a finding of
  the round, fixed in `edit-data.json` like any other. It reads the plan, so
  it runs before anything is rendered.
- **A round:** one contact sheet with the peak frame of every layout window,
  every chapter title and frame 0, read at 360px wide. `contact_sheet.py` reads
  a video, not PNG stills, so render a small preview once per round and sheet
  that: `npx remotion render Reels out/preview.mp4 --scale=0.34 --crf=30`, then
  `contact_sheet.py out/preview.mp4 --tile-width 360 --times …`. The tile width
  is the test: 360px is the size a phone shows a Reel in the feed, so text
  that does not read in the tile does not read there. Without the flag the
  sheet picks its own tile size, and a legibility verdict depends on it. It is a few times faster than
  the full render and shows motion bugs a still cannot.
  **Describe every frame of the sheet in one sentence before judging any of
  them** (what is on screen, what the eye goes to first, whether it would pass
  as a slide). Written down, in `project.md`. A frame described is a frame
  looked at; a sheet glanced at is how a broken frame gets called fine.
  Then check, in this order: nothing over the eyes or mouth; every string readable
  and spelled right; captions clear of cards and titles; the cover names the
  subject; no two neighbouring windows that look the same; steps landed (the
  graphic at its last cue shows its final state). List the findings, fix them
  in `edit-data.json` or the component.
- **The next round looks only at what changed:** `npx remotion still Reels
  out/rN_<frame>.jpg --frame=<n> --scale=0.4` for each fixed frame, read
  together. A new preview is needed only when the fix changed motion or
  timing (a cue, a window edge), not a size or a string.
- **Report what was checked, never that it is good.** The delivery quotes the
  numbers from `rhythm_check.py` and `audio_audit.py` and lists what stayed
  open. "Ficou ótimo" is not a finding.
- **Stop** when a round finds nothing, or at the ceiling. At the ceiling, ship
  the best version and list what is still open in the delivery message. Never
  run an extra round "to be safe", and never ask for one mid-run.
- The full render happens once, after the last round. A flaw found only in the
  full render counts as a round too.

## Limits to state, not to hide

- Photoreal images (a place, a product, a person) do not come out of code. With
  no image model configured, the video uses graphics and the user's own assets,
  and the delivery says so.
- The editor measures audio and cannot listen to it.

## Faceless — the user sends only a narration

The input is an audio file (`.mp3`, `.m4a`, `.wav`) and no footage, or the user
says they do not want to appear. The video is then a small 3D world that tells
the narration with objects (`src/World.tsx`).

**Run.** `uv run python helpers/audio_to_video.py <audio> --dest <videos_dir>`
writes a black 1080×1920 video under the voice. From there it is a source like
any other: Phase 1 cuts the pauses and slips (EDL, J-cut, `voice_levels`,
`voice_master`, `verify_cut`). Skip what only a picture needs: `detect_color`,
`stabilize_light`, the matte, `person_box`, face tracking. In `edit-data.json`:
`camera.enabled: false`, `hook.enabled: false` (scene 1 is the cover), no
`layouts`, no `splitInserts`, captions `selecao` at `selectionY` 0.165.

```jsonc
"world": {"theme": "wood", "note": "Ilustração", "scenes": [
  {"start": 0, "end": 3.2333, "prop": "sheet",
   "props": {"title": "Orçamento", "sub": "montado do zero, toda vez",
             "rows": [{"label": "Item", "at": 0.45}, {"label": "Prazo", "at": 1.87}]}},
  {"start": 3.2333, "end": 9.6667, "prop": "phone",
   "props": {"name": "Cliente", "bubbles": [{"text": "Preciso de um orçamento", "at": 4.04},
             {"audio": true, "at": 5.68}, {"text": "Qual é o prazo?", "side": "right", "at": 8.44}]}},
  {"start": 9.6667, "end": 12.3, "prop": "calendar",
   "props": {"month": "novembro", "pages": [{"dow": "SEG", "day": 9}, {"dow": "TER", "day": 10, "at": 10.3}]}}
]}
```

| `prop` | It is | `props` (every `at` = seconds on the cut, or a key of `cues`) |
|---|---|---|
| `phone` | a phone standing on the table | `screen: "chat"` → `name`, `bubbles[{text \| audio, side, at}]` · `screen: "lock"` → `date`, `time`, `timeAfter` + cue `tick` |
| `calendar` | a flip calendar on a wooden base | `month`, `pages[{dow, day, at}]` (each page after the first flips in on its `at`) |
| `monitor` | a screen with a list of steps and a progress bar | `title`, `status`, `steps[{text, sub, at}]` |
| `sheet` | a paper document | `title`, `sub`, `rows[{label, value, at}]`, `total{label, value, at}` |
| `easel` | a framed picture on legs | `src` (image under `public/`) or `text`, `tag` + cue `tag`, `chips[{label, src, at}]` to swap the picture |
| `card` | a dark statement card | `eyebrow`, `text`, `accent` |

**Directing it.**

- **One world for the whole video.** `theme`: `wood` (warm workshop: trades,
  food, craft, home), `tech` (dark desk, cool light: software, AI, finance),
  `clean` (light desk: health, education, services). The theme comes from the
  subject of the narration, and it never changes mid-video; that sameness is
  what makes it read as a place and not a slideshow.
- **One prop per beat, and the prop's STATE tells the beat.** Time passing is a
  calendar flipping, not the word "depois". A process is steps ticking. A
  message is a bubble arriving. If a beat is only a claim, it is a `card`; keep
  cards under a third of the scenes or the video becomes slides.
- **Scenes cut on the take cuts** (`segments.json`), 2.5–7 seconds each. Never
  the same prop twice in a row. The same prop may come back later with its
  state advanced (the sheet as "Orçamento" at the start and "Rascunho" at the
  end): that return is the payoff.
- **Scene 1 is the cover**: its prop must name the subject on frame 0 (a `sheet`
  title, a `card`, a `phone` lock screen with the hour of the story).
- **Camera** drifts by itself (a slow push and a few degrees of turn, opposite
  directions on neighbouring scenes: set `camera.from/to` `ry` to alternate the
  sign). Leave it alone unless a scene needs to hold still for reading.
- **Text on props:** at most 4 rows or 3 bubbles per prop, each line 24
  characters or fewer. The prop is read at phone size while someone is talking.
- **`note`** is the small disclaimer under the scene. "Ilustração" whenever the
  props show a made-up case; "Valores ilustrativos" when a prop shows a price
  the narration gives as an example. Company and person names on props are
  fictional unless the narration names a real one.
- **Pictures on the `easel`** come from the user's `assets/` or from an image
  model when one is configured. With neither, use `text`, and say in the
  delivery that the video has no photographs.

The self-review round reads the same contact sheet: one frame per scene at its
last cue. Check that the prop is fully inside the frame after the camera push,
that it does not touch the caption pill, and that its last state is the one
the narration ends the beat on.
