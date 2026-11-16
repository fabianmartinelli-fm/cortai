# DIRECTOR — how to decide what goes on screen (Phase 2, short-form)

Read this after `shortform.md`, before writing a single `stage[]` item. `shortform.md`
says WHAT the toolbox is; this file says WHEN, WHERE, IN FRONT OR BEHIND, HOW BIG,
HOW IT MOVES and WHAT IT SOUNDS LIKE. Every rule is meant to be checked, not admired.

Why it exists (client feedback on a delivered edit): objects placed behind the
speaker were more than half hidden and unreadable; captions were one flat layer;
nothing felt designed for the topic. The client wants the editor to DECIDE per
moment — front, behind or nothing, and where — to make a few words big, high and
behind the head for emphasis, and to design scenes, transitions, lettering, light
and sound from the video's theme.

> Supersedes one line of `shortform.md` → "Depth": "Default is `behind`, for
> everything". Behind is still the preferred look for objects that live in the
> room, but only when the item passes the occlusion budget below. Depth is a
> per-item decision, measured, never a default.

The craft references are shorthand for patterns, not styles to copy:
retention pacing (MrBeast-era Shorts) · explanatory graphics tied to the sentence
(Johnny Harris, Ali Abdaal) · motivated transitions (Dan Mace) · kinetic emphasis
captions (Hormozi) · restraint in type and light (Apple keynote).

---

## 1. The director's pass — order of work

For a first direction, approve step 4 before building. An explicit revision request with concrete direction is already authorization: update the plan and execute. Steps 1–3 still apply.

1. **Read the cut transcript** (`takes_packed.md` or a plain-text dump of
   `transcripts/cut.json` via a helper — never Read the raw JSON, Hard Rule 13).
2. **State the video in 3–5 lines**, in chat:
   ```
   Tema: Dots, o agente do ChatGPT que executa tarefas sozinho
   Promessa: em 60s você sabe o que ele faz, quanto custa e se vale testar
   Público: usa ChatGPT, não é dev; não conhece "agente"
   Arco: surpresa (lançamento) → explicação (como funciona) → tensão (preço/risco) → alívio (como testar) → CTA
   Registro: tech launch, energia alta, confiante
   ```
   The knowledge level decides density: non-technical audience → one concept per
   visual, no jargon on screen that was not spoken.
3. **Beat map** — one line per beat (a beat = one idea, usually 3–8s):
   `#  t_in–t_out | spoken line (short) | viewer must understand | ONE visual idea`.
   If the "must understand" cell is empty or repeats the caption, the visual idea
   is `—` (talking head). Expect 30–50% of beats to be `—`.
4. **Scene plan table** (first direction: show and approve; authorized revision: document and proceed). A Phase-0
   `<edit>/roteiro.md` "Mapa de edição" is the first draft of this table —
   re-time it to the cut, keep its on-screen ideas where the beat survived:

   | # | t | fala | entende | recurso | depth · zona | legenda | som | entrada |
   |---|---|---|---|---|---|---|---|---|
   | 3 | 12.4–16.9 | "custa 20 dólares" | preço concreto | `info/counter` 0→20 | behind · lado esq. | hero "20 dólares" | ticks + impact | corte seco |
   | 4 | 16.9–19.0 | "mas tem um porém" | virada | — | — | normal | música cai 0.6s | flash beam |

5. **Build** `edit-data.json` (stage, scenes, captions.hero, light, transitions, SFX).
6. **Measure** — when behind-the-subject items require a matte, run `uv run python helpers/stage_occlusion.py <edit>` (section 2.5). Full-frame explanatory scenes and front-only graphics need text/safe-area checks, not a missing-matte test.
   Fix every `move`/`front` verdict before looking at a single still.
7. **Review stills** — ONE `contact_sheet.py` at each item's peak frame (the frame
   its key text/number is fully landed) + the cover frame 0. Judge them downscaled
   to phone width (section 11).
8. **Render** (`--gl=angle` if any `3d`), mux, loudnorm, checklist.

---

## 2. Depth & placement — the heart

### 2.1 Frame map (1080×1920, after camera)

| Zone | y range (px) | Owner |
|---|---|---|
| Platform top UI | 0–200 | nothing essential |
| Top band (above head) | 200 → head-top | hero words, 3D objects, titles |
| Side free zones | 330–970, x −40…380 and 700…1120 | 3D / cards beside the head |
| Face box | eyes-to-chin + 40px margin, full head width + 30px | **nobody, ever** (front or behind) |
| Chest band | chin → ~1350 | behind items only if nothing reads there; front items rarely |
| Caption band | ~1350–1540 (`paddingBottom` 420–430) | captions only |
| Platform bottom UI | 1540–1920, and right rail x > 900 below y ≈ 900 | nothing essential |

Text-bearing stage regions stay inside y ≤ 1150 (the template's default `info`/`ui`
region height) so they never meet the caption band.

### 2.2 FRONT, BEHIND or NOTHING — decision rules (apply in order)

1. **Nothing** when any is true:
   - the face IS the message (joke, confession, reaction, "olha pra mim" moment);
   - the visual would only repeat the caption word-for-word;
   - the beat has < 1.2s of speech for it (it cannot land and be read);
   - a heavy item ended < 1.5s ago (breathing room, section 9);
   - the hook headline owns the zone (first ~4s, `hook.endSec`).
2. **FRONT** (on the glass) when the thing is an interface or overlay the viewer
   would touch or read as UI: `pinnedComment`, `chatInput`, notification, cursor,
   `checklist` used as instructions, `badge` with a CTA, `phone` screen recordings.
   Also front when a behind candidate fails the budget twice (2.5).
3. **BEHIND** (in the room) when the thing is an object or a set piece: `3d/*`,
   `numeral`, `mediaPanel`, `sceneText`, `heroWord`, `curve`/`flow` as a "wall
   display" — AND it passes the occlusion budget. The overlap of hair/shoulders is
   the effect; the overlap of meaning is a bug.

### 2.3 Occlusion budgets (worst frame of the item's window, not the average)

| Item class | Max pixels under silhouette | Max essential text under silhouette |
|---|---|---|
| Card / panel / `info` / `ui` behind | ≤ 20% | 0% (tolerance ≤ 2%, anti-aliased edges) |
| `heroWord` behind the head | ≤ 15%, only the lower ≤ 25% of the cap height, never a whole letter | word must read at a glance |
| 3D hero object (`coins`, `model`, `nodes`) | ≤ 35–40% if its SHAPE still reads (pile, network, device) | 0% of its label/number/meter |
| `bars` | ≤ 25%; bar tops and values fully clear | 0% |
| `numeral` | ≤ 10% | 0% of any digit |
| FRONT items | n/a — but 0% overlap with the face box and mouth | — |

"Essential text" = every number, label, name, value, UI text the line refers to.
Decoration (grid, glow, floor reflection, card edges) may disappear behind him.

### 2.4 Where to put it — move the object before you flip the depth

Priority when an item fails: **move → resize → makeRoom → split → front → drop.**

- **Move** into the free zone the silhouette leaves: top band for wide things
  (titles, hero words, a curve), the side zone OPPOSITE the speaker's lean for
  tall things (bars, coins, a counter). Two things compared → one item per side,
  sequential, never both at once unless they are the SAME item (`bars` with two
  groups).
- **Resize**: shrink width before height; keep text ≥ the phone-size minimums
  (section 4.1). Shrinking below them means the item is the wrong idea for the beat.
- **`makeRoom`** (camera to 1.0× over 8f) only when the item is up ≥ 1.5s; merge
  two items < 2s apart into one makeRoom window — the camera must not pump.
  Start the item's entry when the makeRoom ease is ≥ 60% done (≈ frame 5 of 8).
- **Split** a long window into two placements when the speaker changes side
  mid-window (a lean > ~80px lateral). The components lay out around `person.hull`
  (the silhouette unioned over the window) — a swaying speaker inflates the hull
  and squeezes the layout; shorter windows = tighter hulls.
- **Front** as the fallback for a reading item that cannot find ≥ ~380×300px of
  clear room. Front items go to the top band or a side zone, never over the face
  box, never between chin and caption band if the caption is up.
- **Drop** it when none of the above works; a missing graphic costs less than an
  unreadable one.

**Scale — objects must breathe (client feedback: "ficaram apertados").** A
behind object is a set piece, not a sticker: give it the full free zone, and let
its non-essential parts run behind the speaker rather than shrinking it to fit
beside him. Minimums at 1080 wide: a 3D object ≥ 45% of the frame width or
height; a panel ≥ 60% of the width; key numbers ≥ 120px; one idea per panel
(split a dense panel into two sequential ones instead of packing it). If the
only way to pass the occlusion budget is to make it small, change the idea
(front, another zone, a hero word) — never ship a cramped object.

**Reading charts, screenshots and tables (numbers from an image).** A model
reads a chart far better with tools than by eye (Chartography benchmark: the
gain comes from cropping/zooming and measuring). So, before any number, label
or trend from a user asset reaches the screen: crop the region of interest at
full resolution (`ffmpeg -vf crop` / PIL), Read the crop, and read values
against the axis ticks — never estimate from a downscaled contact sheet. State
the values you read in the scene plan with the asset name; if a value cannot
be read with confidence, do not put it on screen (show the chart itself,
cropped, with credit). Never invent a number that is not in the source.

**Fase-2 media the user marked "usar" is a directive.** Each one gets a beat,
≥ 2.5s, big (a `mediaPanel` ≥ 70% of the width, cropped to its subject when
the clip is 16:9 with a small subject), with credit. Report any asset left out
and why; never drop one silently.

Always: never over the face or mouth · never in the caption band · **one heavy
element at a time** (heavy = any `3d`, `info`, `ui` panel, `mediaPanel`,
`heroWord`; captions and light effects are not heavy) · never under the right
action rail below y ≈ 900 for anything essential.

### 2.5 Using `stage_occlusion.py`

```bash
uv run python helpers/stage_occlusion.py <edit>
```
Renders each stage item alone, intersects it with the speaker's silhouette over
the item's window and prints per item: % of visible pixels covered, % of text
covered, and a verdict `ok` / `move` / `front`.

- `ok` → ship. Still check one peak-frame still for taste.
- `move` → apply 2.4 in order (move → resize → makeRoom → split), re-run. Change
  ONE thing per re-run so you know what fixed it.
- `front` → the item cannot live behind him in this framing. Flip `depth` only if
  it is a reading item; for a 3D object prefer a new region or a different idea.
- Two consecutive `move` verdicts on the same item after real changes → treat as
  `front` or drop.
- Re-run after ANY change to `matte`, camera zooms, `makeRoom` or item timing —
  the silhouette moved, the verdict is stale.

---

## 3. Captions as a layered system

### 3.1 Layer order (back → front)

`L0` background / scene · `L1` behind items + `heroWord` · `L2` speaker (matte) ·
`L3` front items · `L4` regular caption · `L5` hook headline (first ~4s).

### 3.2 Regular caption (default)

- Style = the Estilo pick (`captions.style`). Karaoke default: ≤ 3 words per
  screen, Poppins Black, `safeWidth` 720, `paddingBottom` 420–430.
- Reading speed: ≤ 3 words per screen for animated styles; ≤ ~17 characters/second
  for `classica` two-liners; no cue < 0.34s (MIN_SOLO_MS).
- Lines group by measured width, never by word count. Never end a line on a lone
  function word (`o`, `de`, `que`, `e`).
- The caption never moves for a stage item. If a front item needs the caption
  band, the item is in the wrong place.
- `gradiente`/`gradiente-contorno` = BLOCK style: ≤ 6 words per screen in 2–3
  lines, one emphasis word (white → accent); the reading-speed rule still applies
  (a 6-word block on a 0.6s breath is too fast — accept a shorter block). It is
  the one style that moves on its own: top band by default, caption band while
  the hook/a stage item/a hero owns the top; place a moment by hand with
  `captions.windows[].gradientY` (see shortform.md).

### 3.3 When a word earns HERO treatment

Hero = the word shown big, high, behind the head (`heroWord` component, driven by
`captions.hero[]`). A word qualifies if it is one of:
- **the concept word** of the beat (the thing the beat is about: "Dots", "agente");
- **a number/price/quantity** ("20 dólares", "5 vezes", "1 milhão");
- **a proper name** being introduced (product, company, person);
- **one side of a contrast** ("grátis" vs "pago": hero the side that wins the beat).

Never: function words, verbs of saying ("falou", "disse"), filler ("tipo",
"então"), a word already on screen in a stage item at the same time, anything in
the hook window.

Frequency: **≤ 1 hero per 6–8s**, ≤ ~8 per 60s, never two within 3s, never on
the same beat as a heavy stage item (the hero IS the beat's heavy element).

### 3.4 Hero lettering rules

- **Font**: Poppins 800–900 (default), or Playfair Display 900 italic for
  editorial/lifestyle themes. Uppercase only for ≤ 2 short words; names keep their
  real casing ("iPhone", "ChatGPT", "DeepSeek").
- **Size**: fit to the free band above the head at the current camera: cap height
  ≈ 60–80% of the band height, width ≤ 960px. If the band is < 220px at the
  current zoom, hero only if a `makeRoom` item is already up or a zoom cut opens
  the frame; otherwise skip the hero (don't pump the camera for 1s of type).
- **Colour**: white or the Estilo `accent`; accent on at most ONE hero word per
  screen, never on a whole phrase. A soft dark falloff behind the letters (not a
  box) when the background is bright.
- **Timing**: in 2–3f before the word's onset (lands WITH the syllable), on screen
  ≥ spoken duration + 6–10 frames, typically 0.6–1.4s. Entry spring/ease-out,
  scale 0.92→1.0 + opacity over 6–8f; exit 4–6f opacity (+ optional 8px blur).
  No bounce, no per-letter cascade unless the word is ≤ 5 letters and the beat is
  playful.
- **Occlusion**: per 2.3 — the head may tuck into the bottom of the letters;
  that is the depth effect. Run `stage_occlusion.py` like any item.
- **Suppression**: while a hero is up, the regular caption omits that word
  (`captions.hero[]` does this). If what remains of the caption line is only
  function words, the whole caption line is suppressed for that window.

Indicative data (exact props: `assets/shortform/README.md` → Stage):
```jsonc
"captions": { …, "hero": [{"word": "Dots", "at": 12.42, "end": 13.30}] }
```
The on-screen text is the spoken word spelled correctly in pt-BR (accents!), or
the number formatted per 4.3 ("vinte dólares" spoken → `US$ 20` on screen).

---

## 4. Lettering & type

### 4.1 Hierarchy and phone-size minimums (px at 1080 wide)

| Role | Size | Weight |
|---|---|---|
| Hero word / key number | 120–260 | 800–900 |
| Item title | 56–72 | 700–800 |
| Label / value | ≥ 40 | 500–700 |
| Sub-label (non-essential) | ≥ 32 | 400–500 |
| Credit / source | 24–28 | 400, 60% opacity |

Anything essential below 40px is unreadable on a phone. Max 3 sizes per screen.
Numbers that count or compare use `font-variant-numeric: tabular-nums`.

### 4.2 Font pairing by theme (template fonts only)

Available: **Poppins, Inter, JetBrains Mono, Playfair Display, Lora, Libre
Baskerville**. Max 2 families per screen (+ JetBrains Mono only for literal
code/model IDs/prices per token). One exception: **Caveat 700**, only for the handwritten
word of a `doodleBoil` mark (it does not count toward the 2 families).

| Theme | Display | Text | Accent/special |
|---|---|---|---|
| AI / tech launch | Poppins 800–900 | Inter 500 | JetBrains Mono for model names as typed, `/comandos`, prompts |
| Pricing / finance | Poppins 800 (tabular) | Inter 500–600 | Mono for `$0.002/1k tokens` |
| Tutorial / how-to | Poppins 700 | Inter 500 | Mono for anything the viewer must type |
| Security / risk | Poppins 900 | Inter 500 | Mono for logs, URLs, "prompt injection" samples |
| Lifestyle / personal | Playfair Display 700 italic | Poppins 400–500 | Lora for quotes |
| Documentary / history | Libre Baskerville 700 | Inter 500 small, tracked +4% | dates in Inter tabular |

### 4.3 pt-BR formatting (on-screen text)

- Money: `R$ 1.299,90` · `US$ 20` · `R$ 2 mi` / `R$ 3 bi` in titles.
- Thousands dot, decimal comma: `1.000.000` · `1,5 milhão` · `0,5%`.
- Percent glued: `40%`. Multiplier: `5×` in graphics, `5 vezes` in hero words.
- Time/date: `14h30` · `30/09` · `2026`. Never US formats (`$1,299.90`, `09/30`).
- Brand/product names exactly as the brand writes them; never translate them.
- Proofread every on-screen string against the transcript before build — a typo
  in a 200px hero word is the whole video's credibility.

### 4.4 Accent discipline

One accent = the Estilo pick (`hook.accent`/`captions.accent`). Neutrals for
everything else (white, 60–70% white, near-black plates). Semantic tones
(`ok`/bad red in `gauge`, `flow`, `ruler`) only where the data IS good/bad —
never decorative. Accent covers ≤ ~10% of the frame's text at any moment.

### 4.5 Kinetic type — use and avoid

- Use: a number counting to its value; a word replacing another (`numeral` with
  `strikeAt`/`replaceText`); a list building step by step on the spoken beat.
- Avoid: per-letter animation on sentences, typewriter on anything > 6 words
  (except `chatInput` literally being typed), rotating/3D-flipping text, type
  moving while it must be read, two kinetic type things at once.

---

## 5. Motion language

### 5.1 Easing vocabulary

| Motion | Curve |
|---|---|
| Entry | spring (damping 14–20, mass 0.6–1.0) or ease-out expo `cubic-bezier(0.16,1,0.3,1)` |
| Exit | ease-in or linear opacity, 60–70% of the entry's duration |
| Move on screen (A→B) | ease-in-out `cubic-bezier(0.65,0,0.35,1)` |
| Counter / progress | ease-out (fast then settles on the value) |
| Camera push | linear or very gentle ease-in-out (template) |

**Never ease-in on an entry** (starts slow, arrives fast = the AI tell). Never
`linear` on a scale entry. Overshoot: ≤ 4% for text and UI, ≤ 8% for 3D objects,
0% for anything carrying a number while it is being read.

### 5.2 Durations at 30fps

| Element | Entry | Exit |
|---|---|---|
| Label, chip, pop, tick | 5–8f | 4–5f |
| Card, panel, UI mockup | 9–14f | 6–8f |
| Large / 3D object, full-width | 14–22f | 8–12f |
| Hero word | 6–8f | 4–6f |
| makeRoom / scene look | 8f (template) | 8f |

Stagger siblings 2–4f; total stagger ≤ 15f (a list longer than that reveals on
the spoken beats, not on a timer). Anticipation: motion starts 2–4f before the
word it illustrates; the SFX transient lands on the visual's first strong frame.

### 5.3 Exit rules

- Exit when the meaning is spent, not when the sentence ends; hold a number
  ≥ 0.8s after it lands.
- On a hard cut, an item may simply cut out with the picture — no exit animation.
- Never exit and enter in the same zone on the same frame (except a designed
  transition). Leave ≥ 3f between.

### 5.4 Camera with objects

- **One mover at a time**: camera move, object entry and hero word never start
  within the same ~10 frames. Order: makeRoom → object → (later) hero.
- Emphasis = hard punch-in on a cut (zoomCuts 1.10→1.22), not an animated zoom. With `zoomMode: "beats"` the punch lands only where the block changes (`camera.beatCuts`)
  mid-sentence.
- The push-in continues under behind items (it sells the depth); pause it only if
  the occlusion verdict depends on it.

---

## 6. Transitions

Hard cut is the default: **> 85% of cuts are plain cuts.** A transition must mark
a change the viewer should feel.

| Transition | Use when | Length | Sound |
|---|---|---|---|
| Hard cut | always, unless below applies | 0f | none |
| Flash / beam (`transitions[]`) | beat change: problem→solution→example→CTA | per Estilo strength (7/10/14f), beam leads 2f | `cut-click` |
| Zoom-through | entering a new scene/"place" or going "inside" a concept ("dentro do modelo") | 8–12f | swoosh + soft impact |
| Whip | list progression or time/place jump ("segundo…", "e em 2023…") | 6–8f with motion blur | swoosh (short) |
| Mask reveal (`transitions[]` `kind: "mask"`) | a new scene background appears behind the speaker: his silhouette grows out from the face (default), or a circle / diagonal wipe; pairs with a `scenes[]` entry starting on the same cut (`transition: "cut"`) | 10–16f (default 14), starts ON the cut, no lead | riser ending on the cut → the reveal itself silent |
| Match cut | a shape carries over (coin → dot on a curve, circle → UI button) | 0–4f | optional tick |
| Frame break (`effects[]` frameBreak) | a reveal of the screen/app being talked about, "saindo da tela" | 90–150f window, break ≥ 30f after the frame lands | swoosh on `breakAt` |
| Pull-back reveal (`effects[]` pullBackReveal) | "o quadro maior", where something lives, end-of-beat context | 90–130f | swoosh-soft on the pull |
| Vertigo (`effects[]` vertigo) | realization / shock ("e foi aí que eu percebi") | 50–90f | riser, or music drop |

Rules: only between sentences/beats, never inside a sentence · ≤ 1 non-hard
transition per ~8–10s, ~5 per 60s · never two in a row · none inside the hook
window · the transition's sound is its only SFX in that half-second.

### 6.1 Matte effects (`effects[]`, schema in `shortform.md` → "Efeitos com matte")

Four whole-picture moves. Each is a HEAVY element (section 9): it counts as the
pattern interrupt of its beat, takes the whole frame (no stage item, insert,
split or hero in its window; captions stay, kept out of the effect's text zone)
and wants ≥ 1.5–2s of plain talking head on both sides. **≤ 2 matte effects per
video, never two of the same type, never adjacent.**

| Effect | Use when | Spoken triggers (pt-BR) | Length | Sound | Framing / needs | Cap |
|---|---|---|---|---|---|---|
| `frameBreak` | the speaker "leaves" a screen, photo or app he is talking about; a reveal of himself | "saindo da tela", "fora do app", "na vida real", "isso aqui não é só um post", "deixa eu sair daqui" | 3–5s; `breakAt` on the stressed word, ≥ 1s after start (the frame must be read first) | swoosh-soft on `breakAt`, −18…−14 dB | medium/close shot with headroom (head top ≥ 140px below the frame top at the normal camera); matte + person_box over the window | ≤ 1 per video; never in the hook window unless it IS the hook |
| `orbit` | he names 2–6 tools/brands/concepts together | "ChatGPT, Claude e Gemini", "as três ferramentas", "Notion, Slack e Drive", "todas essas IAs" | from the first name −3f to ≥ 1.2s after the last; 3–6s | one `pop` per item (−20 dB) on its `at`, or none; never a pop per revolution | any shot (makeRoom opens to 1.0×); matte; each item's `at` = its spoken name; items = library logos (`brand_library.py find`), else short words ≤ 10 chars | ≤ 1 per video; top band free (no hero, no top caption) |
| `pullBackReveal` | context after a detail: where it lives, the bigger picture, the end of a beat | "o quadro maior", "é aqui que isso mora", "no seu celular", "de milhares de vídeos", "olha o todo" | 3–4.5s; pull starts on the trigger word | swoosh-soft (−18 dB) at the start; impact only if a title lands on a number | any shot; no matte; `to: title` needs a ≤ 4-word title; `phone` when the line is about an app/phone; `wall` for scale ("milhares", "todo dia") | ≤ 1 per video; may close a beat before the CTA, never the CTA itself |
| `vertigo` | realization, shock, the turn of the story | "e foi aí que eu percebi", "foi quando caiu a ficha", "eu congelei", "aí tudo mudou" | 1.8–3s; starts ON the stressed syllable (the punch is the first frame) | riser ending on the line's last word, or 0.4–1s music drop (section 7.2 "silence") | medium/close shot with visible room depth (a blank wall shows nothing moving); matte | ≤ 1 per video; never in the hook window |

Motion is built in (do not re-time it in data): entries expo-out / spring, moves
in-out, exits in-out 10–12f or a hard cut with the picture. The effect's window
should end on a cut or a sentence end; `exit: "cut"` (pullBackReveal, vertigo)
only when `end` equals a `segments.json` cut. Review: stills at entry, peak and
exit + the window as mp4 — check the matte edge on hair, no canvas edge, title
and logos readable at 360px wide.

**Editorial group (AI/tech content): `headlineWall` · `uiWorld` · `coverStory`.**
Same HEAVY-element rules as the four above (whole frame, no stage item, insert,
split or hero in the window, ≥ 1.5–2s of plain talking head around it). They
count toward the same budget: **≤ 2 matte effects per video in total**, never
two of the same type, never adjacent. Captions: the `gradiente` caption drops
to the bottom band by itself in these windows. Keep `captions.windows` free
of a `gradientY` there, and keep every essential string out of y ≈ 1280–1520.

| Effect | Use when | Spoken triggers (pt-BR) | Length | Sound | Framing / needs | Cap |
|---|---|---|---|---|---|---|
| `headlineWall` | he cites news, a launch, a wave of coverage, "everyone is talking about it" | "todo mundo tá falando de…", "saiu em todo lugar", "essa semana lançaram…", "as manchetes", "a notícia é que…" | 4–6s; `highlightAt` on the word that names the punch headline, ≥ 0.8s after start (the wall must read as a wall first) | swoosh-soft at start (−18 dB) + one impact on `highlightAt` (−14…−12 dB); no per-card sound | close/medium shot. `behind` keeps him talking (default). `full` when the line is ABOUT the coverage and his face adds nothing for 1.5–2s, then `returnAt` on his next stressed word. Headlines are REAL (outlet + date from the user's links or the transcript), ≥ 5, ≤ 9 words each, pt-BR as published | ≤ 1 per video; never in the hook window |
| `uiWorld` | he explains how a tool/agent works inside, a flow, "what happens when you ask" | "por dentro do app", "quando você pede…", "o agente faz o seguinte", "olha o que acontece", "ela lê o manual e…" | 4–7s; each panel `at` on the word it shows (the prompt on the question, the answer on its verdict). The world needs ≥ 0.5s before the first panel | whoosh at start (−20 dB), one click on a prompt's send (optional); never a sound per streamed word | any shot (he steps back to `speakerScale` 0.84). ≤ 3 back panels (top band, decorative or secondary text) + ONE front slot in the band above the head (resting on the hair, never the chin or the caption band) handed over with `until` (prompt → answer); the back panels recede while it is up, so give them ≥ 1s alone first. Panel copy ≤ 9 words (it is set at 40–44px); code lines ≤ 24 chars | ≤ 1 per video |
| `coverStory` | the cover: frame 0 of a Reel whose hook is a statement/thesis, or a "capa" beat that frames the whole topic ("o assunto do ano") | hook lines; "a pergunta é…", "a matéria de capa", "o tema que ninguém explica" | at start 0: 2.5–4s, ending on the hook's last word (it replaces the hook: `hook.enabled: false`, hook copy → lead line). Mid-video: 2–3s | none at frame 0 (the first sound is his voice); mid-video a cut-click or soft impact on the masthead | headroom ≥ 120px above the head at 1.0× (the masthead needs the band; makeRoom gives it). Masthead = ONE word ≤ 8 letters that names the topic (not the brand, not a verb). Lead line ≤ 6 words. ≤ 3 lines in total | **≤ 1 per video** |

Interaction notes: a `coverStory` at 0 replaces the hook card. The two never
share a frame, because the masthead and the hook headline fight for the same
band. `headlineWall` in `behind` mode and `uiWorld` replace the ROOM, so check
the matte edge on hair against the new background (the choke handles normal
hair; frizz or motion blur may still show a thin fringe). For fast hand motion
crossing a front panel, the panel wins: that is intended. Review: stills at
entry, the highlight/answer landing and exit, plus the window as mp4, read at
360px wide.

**Style group: `glassType` · `doodleBoil` · `paperCut`** (schema in
`shortform.md` → "Grupo 3 — estilo"). They change how a beat LOOKS. Budget:
`paperCut` is a HEAVY matte effect (whole frame, same rules and same
**≤ 2 matte effects per video** budget as above). `glassType` is a hero word
(section 3.3), not a matte effect: it replaces the beat's hero, counts as a
pattern interrupt and as the beat's one kinetic-type moment, and does NOT count
toward the matte budget even in `behind`. `doodleBoil` is a light accent: it
counts as an item (pattern interrupt), never toward the matte budget, and may
sit on a plain talking-head stretch with nothing else in the frame.

| Effect | Use when | Spoken triggers (pt-BR) | Length | Sound | Framing / needs | Cap |
|---|---|---|---|---|---|---|
| `glassType` | ONE key concept word is the beat — the word the viewer must leave with ("contexto", "agentes", "manual", "regras") and it is abstract (a picture would be a stretch) | the word itself, stressed: "o segredo é **contexto**", "isso aqui são **agentes**", "o nome disso é…", "a palavra é…" | 1.5–2.5s; `start` 2–3f before the stressed syllable (the de-fog lands on it); end ≥ 4f before the next caption block that would go to the top | swoosh-soft (−20 dB) at start, or none; never an impact (glass is quiet) | ≥ 110px of room above the head at 1.0× (makeRoom gives it); matte for `behind`. Bright wall → keep `backing: "soft"`; dark room → `none`. On a close shot both depths sit in the hairline band — never ask it to sit on the face or in y 1280–1520 | ≤ 2 per video, never two within 15s, never the same word twice; never with a `captions.hero` in the same beat |
| `doodleBoil` | a playful aside, pointing at himself or at a thing ("esse cara aqui"), a teaser circled, a self-ironic beat, a list he counts on his fingers | "olha isso", "esse aqui", "repara", "(risos)", "fala sério", "spoiler", "o segredo", "eu, no caso" | each mark 0.8–2s; draw starts on the word it annotates; a window holds ≤ 4 marks, ≤ 2 on screen at once | one `caption-scratch` (−20…−18 dB) per window or per mark draw — never per boil | any shot; person_box. Marks go round the head, not over eyes/mouth; the word ≤ 14 chars; colour = accent (or white on a warm room) | ≤ 3 windows per video as an accent; never in the hook window over the headline; never on a serious/emotional line |
| `paperCut` | a lighter, playful beat or a LIST (2–4 items that land one per spoken beat), a "receita" / "kit" / "o que você precisa" moment | "são três coisas", "primeiro… segundo…", "o kit é", "você só precisa de", "anota aí", "o combo" | 3–6s; first sticker ≥ 0.6s after start (the cut-out must read first), each sticker on its item's word | `ui-pop` per sticker (−18…−16 dB); a paper-rustle / swoosh-soft at start optional; never a click per step | any shot (makeRoom + step back); full matte + person_box; sticker copy ≤ 18 chars, the strip colour = accent | ≤ 1 per video as an accent (unless it is the whole-video look, below); never in the hook window; not on a serious/CTA line |

Interaction notes: all three push the `gradiente` caption to the bottom band
in their windows; keep `captions.windows` free of a `gradientY` there. A
`glassType` IS the beat's hero: drop the `captions.hero` entry it replaces. A
`doodleBoil` circle round the face and a front stage item never share a frame.
`paperCut` takes the whole frame like the other matte effects (no stage item,
insert or split inside it). Stepped timing in `doodleBoil` (on twos) and
`paperCut` (12fps) is the style: never ask for a smoother version, and never
mix a smooth-motion item into the same window.

**Accent or whole-video look.**
- `glassType` — an **accent**. A glass word every beat stops reading as glass and
  starts reading as a font; two per video, max.
- `doodleBoil` — works both ways. As an accent: ≤ 3 windows. As a **whole-video
  look** ("Rabisco"/sketchbook): marks on most beats, but ≤ 1 window per ~8s and
  ≤ 2 marks on screen; pair with `limpa`, captions `simples` or `minimal`
  (a hand-drawn caption fights the marks), headline `outline` or `card`,
  flashCut OFF (the boil is the energy), sfx on with one scratch per window.
- `paperCut` — an accent by default; as a **whole-video look** ("Recorte") the
  collage carries the video: one `paperCut` window per beat (it then ignores the
  per-video cap but still never two windows back to back without ≥ 1.5s of the
  plain room between them, and never in the hook window — the hook stays the
  real room), the same `paper` and strip colour across the video, stickers for
  every list. Pair with `limpa`, headline `card` or `caixa`, captions `simples`
  or `stacked`, `zoomCuts` off inside the windows (the step back is the move),
  flashCut OFF, sfx on.
- Mapping to the Estilo presets: a whole-video look would be a new entry in the
  Presets row (like "Vidro claro") that only FILLS the existing picks listed
  above and points to these rules (`preset: "rabisco"` / `preset: "recorte"`);
  the effects themselves are director placements in `effects[]`, not Estilo
  picks. Until such presets exist in `STYLE_CATALOG` (app.js), offer the look in
  chat after the Estilo save and apply it only on a yes.

Review: stills at the draw / landing / exit of each mark or sticker, the
glass word at its landing frame and full-res crop (it must read as glass —
the room bending inside the letters — not as beige plastic), plus the window
as mp4 at 360px wide.

### 6.2 Motion loops (`src/loops`, catalogue in `shortform.md` → "Motion loops")

A loop is motion with no information. It earns its place only when it carries
the REGISTER of a beat the picture cannot: a quiet gap that would otherwise sit
on a dead talking head, a hook that needs energy behind the words, one word that
deserves a physical beat. Never as wallpaper for a stretch where he is saying
something that needs his face.

- **Where.** Behind the speaker (`scenes[].bg` loop, L0) · behind the hook (L5's
  backdrop, first ~4 s) · a full-frame cutaway in a quiet gap (front, L3, ≤ 2 s,
  on a pause or a list beat, never mid-sentence of a key line) · a shape accent
  (front, small region, ≤ 1.5 s, timed so its pop/burst lands on the word).
- **How many.** At most ONE loop on screen at a time, and it counts as the
  stage item of that moment (the one-item rule above holds). ≤ 3 loop windows
  per 60 s; never two cutaways in a row; the same id at most twice per video.
  One family per video for backgrounds (a video with a `gridTunnel` hook does
  its cutaway in depth or minimal, not in confetti).
- **Under text.** Captions and the hook stay legible on the busiest frame:
  `dim` 0.25–0.4 behind captions or a headline, or a `minimal` loop. Dense
  families (lines `moire`, dots, shapes `kaleidoscope`/`truchetFlow`) never sit
  under the caption band without a dim. A shape accent never overlaps the
  caption band or the face box (same 0 % rule as any front item).
- **Behind the speaker.** A scene-bg loop mounts the person matte for its whole
  window, so it spends the same matte windows as any behind item: keep it on
  a beat (a section, ≤ 6 s), not the whole video, and check the hair edge.
  A loop behind him does NOT count toward the ≤ 2 matte-effects budget
  (`effects[]`), but it may not overlap a matte effect's window.
- **Motion taste.** Loops already keep the rules of §5 (no ease-in on an
  entrance, overshoot then settle, holds). Do not speed one past `speed: 1.5`
  (strobing); for a fast loop on a cutaway use `blur: 4–8`.
- **Colour.** The accent only, in one tone. Change the tone for contrast
  (`dark` on a bright room, `light` for a clean editorial video, `accent` for a
  single punch frame); never feed it a second brand colour.

Review: a still at the entry, mid and exit of each window at 360 px wide, and
`loop_check.py` for any loop whose code was changed.

---

## 7. Sound design

### 7.1 Event → sound map

| Event | Sound | Peak (dBFS, pre-loudnorm) |
|---|---|---|
| Card/panel entry | `whoosh` / swoosh variant | −20…−16 |
| Label/chip appears | `pop` / `click1` | −20…−16 |
| UI interaction (send, tap, pin) | `click` / `caption-click` | −18 |
| Counter running | `tick` / `tictac`, one per visible step, max ~8/s | −26…−22 |
| Build-up into a reveal | riser, 0.8–1.5s, ends ON the reveal frame | −24 rising to −14 |
| Key number / hero landing | impact | −12…−10 |
| Beat transition | `cut-click` (flash) / swoosh (whip, zoom) | −14…−10 |

Reference: voice peaks sit around −6…−3 dBFS before loudnorm. Every SFX peak stays
≥ 4 dB under the voice peak within ±150ms of a spoken word.

### 7.2 Rules

- **Never cover a word.** Transients go in word gaps ≥ 80ms or on the onset of a
  stressed syllable if ≤ 60ms long. Tails (whoosh, riser) run ≥ 10 dB under voice
  while he speaks.
- **Check every file first**: `ffmpeg -i <sfx> -af volumedetect -f null -`
  (`click2` peaks at −25 dB — inaudible) and trim the lead-in so the transient is
  at t=0.
- **Soundtrack** at `0.0445` (−15 dB ref), fade in 0.4s / out 1.5s. **Ducking**:
  under each impact/riser landing, dip the music a further −4…−6 dB starting ~50ms
  before the hit, release over 250–400ms (automatic when the SFX pack marks hits).
- **Silence is a tool**: drop the music out for 0.4–1.0s right before the key
  reveal or the "mas…" turn, then land the impact on the reveal. At most twice
  per video.
- **Density**: ≤ 1 designed SFX per ~1.5s on average; one sound per event; no
  sound on hard cuts or split-screen switches.
- **Delivery**: the default mux drops Remotion's audio — every SFX must be an
  ffmpeg input with `adelay=<frame/fps*1000>` unless Remotion's audio is kept
  after a measured constant offset (`shortform.md` → Soundtrack). Final:
  loudnorm I=−14 LUFS, TP −2 dB (the AAC encode overshoots), `max_volume ≤ −1 dB`.

---

## 8. Light & colour

- **The Phase-1 grade is approved and locked.** Phase 2 never re-grades the
  speaker globally.
- **Rim light from the object**: when a behind item appears, an accent-tinted
  rim on the silhouette edge facing the item (stage `light`), opacity 0.25–0.45,
  ramped with the item's entry (6–10f), off with its exit. Colour = the item's
  dominant colour or the accent. Edge only — never on the front of the face.
- **Light sweep**: one diagonal pass across a reveal (number, logo card, hero
  3D) at its landing frame, 12–18f. Max one per reveal, ≤ 4 per video; never on
  body text.
- **Scene looks** (`scenes[].look`, eased 8f, switch on a cut):

  | Look | Fits |
  |---|---|
  | `documentary` | history, "lá em 2017", archive, origin story |
  | `cool` | tech, data, security, night, "por dentro do sistema" |
  | `warm` | personal story, lifestyle, success, gratitude |
  | `noir` | risk, threat, "o lado sombrio", confession |

  ≤ 2 look changes per video; a look lasts ≥ 3s; the CTA returns to the base grade.
- **Skin guardrail**: under `cool`/`warm`, sample the face in a still — hue shift
  ≤ ~8° vs the Phase-1 frame and saturation ≥ 70% of it. Skin going grey/green or
  orange = reduce the look. (`documentary`/`noir` are intentionally desaturated —
  exempt.)

---

## 9. Retention architecture

- **Cover (frame 0)**: the hook headline names the subject; the frame must sell
  the video to someone who never presses play (`shortform.md` → Visual hook).
- **First 3s**: the spoken promise + the cover; first visual change (punch-in or
  first item) by the time the hook fades (~4s).
- **Pattern interrupts every 3–5s**, never > 6s without one, never two majors
  < 1.5s apart. Counts: zoom-cut punch, stage item entry, hero word, scene/look
  change, transition, B-roll. Does NOT count: caption changes, the slow push-in.
- **Open loops**: when the script teases ("o terceiro é o que ninguém fala"),
  show the slot (a `checklist` with the last step locked/blurred, a `counter`
  hidden value) and pay it off visually on the spoken payoff.
- **Payoff timing**: a mini-payoff within the first 10s; the biggest visual (hero
  3D, key number) at ~60–75% of the runtime.
- **Breathing room**: ≥ 1.5–2s of plain talking head between two heavy items;
  emotional or personal lines stay clean.
- **CTA** (last 3–5s): one front UI element (`pinnedComment`, `chatInput`,
  `badge`), no new concept, captions continue, music may swell +2 dB then fade.
  If the last line can connect to the first, keep the final frame compatible with
  frame 0 (loop).

---

## 10. Theme playbooks

| Theme | Components | Depth | Captions / hero | Sound | Look/transition |
|---|---|---|---|---|---|
| AI / tech launch | `badge` (brand logo, library), `orbit` (effects[]) when 2+ tools are named together, `nodes` for agents, `glassCard` for features, `model` if a device | 3D behind side; badge front on name | hero the product name once + 1 key capability | whoosh, impact on name reveal, riser into demo | `cool` only for "how it works"; zoom-through into the demo |
| Pricing / cost comparison | `bars` (2 groups, one per side), `counter`, `coins`, `numeral` strike→replace | behind side zones, values fully clear | hero the price or the multiplier ("5×") | ticks on counter, impact on final value, music drop before it | hard cuts; one flash at the verdict |
| Tutorial / how-to | `checklist`, `chatInput`, `phone`, `callouts` | FRONT (it's UI) in top band | hero only the tool/command name | UI clicks, typing ticks (quiet) | whip between steps, else hard cuts |
| Security / risk | `gauge` (low = bad), `flow` (attack path), `matrix` do/don't, `numeral` | gauge/flow behind; warnings front if UI | hero the risk word ("vazamento") or the number | low impact, riser, silence before the risk | `noir` for the threat stretch, back to base for the fix |
| Business automation | `flow` (source → lanes), `counter` (hours saved), `checklist` | flow behind top band; counter behind side | hero the result ("10 horas") | pops per lane, ticks, impact on result | mask reveal into a `studio` scene if swap picked |
| Prompts / CTA | `chatInput` typing the prompt, `pinnedComment` | FRONT | no hero during typing; hero the keyword to comment | typing ticks, send click | none; clean end frame |

Mono (JetBrains) for any prompt text shown; prompt ≤ ~12 words on screen,
the full prompt goes in the pinned comment.

---

## 11. Anti-patterns (and why)

- **Object half-hidden behind the head** → the client's #1 complaint; the viewer
  sees effort and no information. Run the budget; move before flipping depth.
- **"Behind" as a blanket default** → depth must be earned per item.
- **Item over the face or mouth** (front or behind) → lip-reading and trust drop;
  the face is the retention engine of a talking head.
- **Two heavy elements at once** (3D + hero + UI) → the eye picks none.
- **Graphic that repeats the caption** → costs attention, adds nothing.
- **Hero word on every sentence** → emphasis on everything is emphasis on nothing.
- **Ease-in entries, uniform fade-up on every item, `transition: all .3s ease`**
  → the AI-template signature.
- **Transitions on every cut / inside sentences** → strobe; the cut loses meaning.
- **SFX on every event, SFX over a word, music not ducked under hits** → mush.
- **Recoloured or redrawn logos** → a registered mark shown wrong (`shortform.md`).
- **Re-grading the speaker in Phase 2** → undoes the approved grade.
- **Accent painted everywhere** → the accent stops pointing at anything.
- **US number formats, missing accents, wrong brand casing** → credibility loss
  at 200px.
- **makeRoom pumping** (camera in/out every 2s) → seasick framing; merge windows.
- **Stale occlusion verdicts** after moving cuts/zooms/matte → shipping a hidden
  label that "passed".

---

## 12. Pre-delivery checklist

Run in order; every line is a yes/no.

1. `stage_occlusion.py` re-run on the final data: every item `ok`; any accepted
   exception is named with its % in chat.
2. Contact sheet at every item's peak frame, viewed at 360px wide: every number
   and label readable; nothing essential hidden; face box clear in every still.
3. One heavy element per moment; ≥ 1.5s talking head between heavy items.
4. Hero words: ≤ 1 per 6–8s, correct pt-BR spelling, duplicate suppressed in the
   caption, on screen ≥ spoken duration + 6f.
5. Captions: in the band, ≤ 3 words (animated), no cue < 0.34s, no line ending
   on a lone function word.
6. Sync: items and heroes land within ±2f of their words; flash/transition times
   equal `segments.json` cut times (VIDEO_LAG verified on one cut).
7. Transitions: only on beat changes; none inside a sentence; count ≤ ~5 per 60s.
8. Audio: no SFX over a word; SFX files checked with volumedetect; music at
   0.0445 with ducking; loudnorm −14 LUFS, `max_volume ≤ −1 dB`; A/V offset
   constant (15s windows).
9. Light/colour: delivery tags bt709/tv; looks ≤ 2, skin within guardrail; grade
   unchanged outside look windows.
10. Cover: frame 0 names the subject and reads as a thumbnail.
11. Credits: third-party images/video/music/models credited on screen or in the
    Phase-3 caption; logos from the brand library or official source.
12. Nothing in the platform UI zones (top 200px, bottom 380px, right rail).

---

## The 10 rules that matter most

1. Depth is decided per item and measured — never a default.
2. Behind only if ≤ 20–25% of the item and 0% of its essential text sit under the silhouette (worst frame).
3. Fix order: move → resize → makeRoom → split → front → drop.
4. The face box is untouchable, front or behind.
5. One heavy element at a time, with talking-head breathing room between.
6. Hero word ≤ 1 per 6–8s, only concept/number/name/contrast, duplicate suppressed.
7. No graphic whose "viewer understands faster" cell is empty.
8. Hard cut by default; transitions only on beat changes.
9. Never ease-in on an entry; one mover at a time.
10. No sound over a word; duck music under hits; silence before the payoff.


## Cinematic brief override

Read `cinematic.md` for cinematic direction, full-frame explanations, beat-map
audio, contrast and mobile-size review. The classic card rhythm is not a general
quality ceiling. Meaningful visual changes, factual sourcing and motion playback
are separate delivery criteria.
