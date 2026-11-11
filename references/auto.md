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

1. Inventory, transcription, colour, light, levels (Phase 1 steps 1–4).
2. EDL, render, `verify_cut.py` (steps 6–7). Flags are fixed inside the 3-loop
   cap that step already has.
3. Machine data for Phase 2: `cut.json`, `captions.json`, `segments.json`,
   matte and `person_box.json` only when something will sit behind the speaker.
4. **Direct it** (next section): theme lines, beat map, scene plan → `project.md`.
5. Start the soundtrack in the background (`music_local.py`), build
   `edit-data.json`, render stills.
6. **Self-review rounds** (section below), then the full render and the mux.
7. Phase 3 caption (`post.json`), `timer.py stop`, `cost_report.py`.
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
template default. Never a second accent.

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
is one continuous idea; the first 3 seconds and the CTA are `full`; between 40%
and 65% of the runtime sits in a layout window. Fewer and the video is a
talking head with decorations; more and the speaker disappears.

**A chapter title on every beat after the hook.** Eyebrow (2–4 words, where we
are in the argument) plus a title of 2–3 words that names the beat's point, one
word in the accent. The title is the beat in the viewer's own words, never the
caption repeated: the caption says what he says, the title says what it means.
`strike: true` on the thing the video says you no longer need. Titles change on
cuts. None inside `hook.endSec`.

**Captions.** `selecao` for an explanatory or business register (the default in
auto: it is quiet, and the selection box does the emphasis). `stacked` for high
energy and short punchy takes. `karaoke` when the speech is fast and dense and
phrases would not hold. One style per video.

**Density.** Measured on the three reference Reels: something on screen changes
every 2–4 seconds (a layout, a title, a step inside a graphic). Never more than
6 seconds with nothing changing but the caption. A graphic that only appears
does half the job; each one has 2–4 steps that land on spoken words (`cues`).

**Never invented:** a number the speaker did not say, a brand's logo redrawn, a
headline from the press, a testimonial. Interface mockups use a fictional
company name or none.

## Data — `edit-data.json`

```jsonc
"captions": {"enabled": true, "style": "selecao", "accent": "#a437fa",
  "selectionY": 0.72,                       // pill centre; 0.19 on a faceless video
  "windows": [{"start": 3.2333, "end": 9.6667, "selectionY": 0.4375}]},  // one per layout window
"layouts": [
  {"layout": "panel", "src": "graphic:chat", "start": 3.2333, "end": 9.6667,
   "cues": {"msg": 4.04, "audio": 5.68, "ask": 8.44},
   "props": {"message": "Preciso de um orçamento", "reply": "Qual é o prazo?"}},
  {"layout": "pip", "src": "graphic:checklist", "start": 29.9, "end": 36.1667,
   "props": {"items": [{"text": "Testar com alguns pedidos", "at": 30.64},
                       {"text": "Ficou mais rápido?", "at": 33.12}]}},
  {"layout": "panel", "src": "assets/tela.mp4", "start": 40.0, "end": 45.8, "fit": "contain"}
],
"chapters": [
  {"start": 3.2333, "end": 9.6667, "eyebrow": "O vai e vem", "title": "Pedido incompleto", "accent": "incompleto"},
  {"start": 12.3, "end": 14.9, "eyebrow": "Sem", "title": "Cronograma", "strike": true}
]
```

- `layouts[].src`: `graphic:<name>` (library below), or an image / video under
  `public/` (`fit` cover|contain). `zoom` and `focusY` place the speaker in his
  card: `focusY` is the SOURCE y that lands at the card's top. Measure it on a
  frame of `cut.mp4` (hair top minus ~40px), the default fits a head starting
  near y 340.
- Caption position per layout: `panel` → `selectionY` 0.4375 (the gap between
  the cards; `stackedOffsetY` −0.062 for stacked), `pip` → 0.63.
- A window with an overlapping chapter starts its graphic card at y 330, without
  one at y 70. Graphics are authored for a 1080×420 block and centred in the card.
- `splitInserts` (the older tela dividida) still works and takes the same
  `graphic:` sources, `cues` and `props`. Do not mix it with `layouts` in one video.

**Graphic library** (`CustomGraphics.tsx` → `BandGraphic`). Every step is timed
by `cues` (seconds on the cut timeline; the component lands it 2 frames early).

| `graphic:` | Shows | `cues` | `props` |
|---|---|---|---|
| `chat` | a text bubble, an audio bubble, a reply typed then sent | `msg`, `audio`, `ask` | `message`, `reply` |
| `assemble` | two inputs merge into a card of rows; the last row is flagged; the title swaps | `junta`, `falta`, `rascunho` | `inputs[2]`, `title`, `titleAfter`, `rows[3]`, `missing` |
| `approve` | a draft with three value rows ticked, a button pressed, then sent | `valores`, `aprova`, `cliente` | `title`, `currency`, `button[3]` |
| `checklist` | up to three rows ticked on their words | — | `items[{text, at}]` |
| `grid` | nine tiles; the centre lights first, the others follow | `pequeno`, `ajuda` | `label` |
| `compare` | two columns; on the cue the left dims and the right lights and ticks | `right` | `left{label, items[3]}`, `right{label, items[3]}` |
| `nodes` | a hub and up to four branches, each line drawn then its card | — | `hub`, `branches[{label, at}]` |
| `counter` | one spoken number counting to its value, sized to fit | `count` | `to`, `prefix`, `suffix`, `label`, `eyebrow` |
| `wall` | a tilted wall of tiles drifting past, with a counter pill | `count` | `images[]` (optional), `label`, `count{to, prefix, suffix}` |
| `comment` | the CTA acted out: keyword typed in a comment box, sent, the DM arrives | `type`, `send`, `dm` | `keyword`, `placeholder`, `dm` |

Picking one: a contrast the speaker draws ("antes… agora…") → `compare`; a
tool that does several things → `nodes`; a number he says → `counter` (only a
number that is in the narration, formatted pt-BR by the component); volume or
repetition ("toda semana", "dezenas de pedidos") → `wall`; "comenta X que eu te
mando" → `comment`, in the CTA and nowhere else.

**Sound.** Each graphic and each `world` prop plays one quiet sound per step, on
the frame the step lands (pop for a bubble or card, tick for a row or a count,
a soft swoosh for a page or a column change, an impact when a counter lands).
They are part of the component, not authored per video, and `"sfx": false`
silences all of them. Chapter titles are silent: they change on cuts, and a cut
that also carries a flash already has its click. Because these sounds live in
Remotion's audio, deliver with Remotion's track when its offset against
`cut.mp4` measures constant (shortform.md → "Keeping Remotion's audio").

A beat that none of these fits gets a new component in `CustomGraphics.tsx`,
written to the same contract: `{f, at, p}`, content inside x 60–1020 and
y 190–610, texts from `p` with defaults, steps on `at(cue)`, entries expo-out,
text at 40px or more. Then add its row here.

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
- **A round:** one contact sheet with the peak frame of every layout window,
  every chapter title and frame 0, read at 360px wide (`contact_sheet.py`).
  Check, in this order: nothing over the eyes or mouth; every string readable
  and spelled right; captions clear of cards and titles; the cover names the
  subject; no two neighbouring windows that look the same; steps landed (the
  graphic at its last cue shows its final state). List the findings, fix them
  in `edit-data.json` or the component, re-render only the stills that changed.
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
