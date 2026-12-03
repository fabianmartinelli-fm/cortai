# Short-form template (Reels / TikTok / Shorts) — DATA-DRIVEN

The proven Phase-2 Remotion composition for vertical short-form. **The code is
immutable** — everything per-video is data. Do NOT read or edit `src/Main.tsx`;
write `public/edit-data.json` instead. The only editable code file is
`src/CustomGraphics.tsx` (bespoke motion graphics, worked examples inside).

## Scaffold (one command)

```bash
cp -R <skill>/assets/shortform/. <edit>/remotion/ && cd <edit>/remotion && npm install
```

Then copy `cut.mp4` into `public/` and generate the data files below.

## Data pipeline (per video, all into `remotion/public/`)

1. `transcribe.py cut.mp4 --edit-dir <edit>` → `transcripts/cut.json`
   (times already on the output timeline — do NOT map the source EDL).
2. `captions_for_remotion.py --transcript transcripts/cut.json -o public/captions.json`
   - Stacked caption style only: also `caption_style.py --transcript
     transcripts/cut.json -o public/caption-cues.json` and set
     `captions.style:"stacked"`. Preview the two styles from
     `caption-styles/stacked.png`.
3. `face_track.py cut.mp4 -o public/track.json`
4. `public/segments.json` — cumulative cut boundaries, measured from the ENCODED
   segments' frame counts (`ffprobe -count_frames` over `clips_graded/seg_*.mp4`),
   never summed from the EDL's seconds. ffmpeg rounds each segment up to a whole
   frame, so EDL arithmetic drifts and the error accumulates across the video.
5. `pexels_search.py "<query>" --out-dir public/pexels …` for insert images.
6. **Write `public/edit-data.json`** — the whole edit in one file (schema below).

## edit-data.json schema (all times in seconds on the cut timeline)

```jsonc
{
  "width": 1080, "height": 1920, "fps": 30,  // MATCH cut.mp4 (ffprobe it): 30 for 30fps+ sources, else 24
  "durationSec": 87.5,              // EXACT cut.mp4 duration (ffprobe)
  "camera": {                        // hard zoom on cuts + push-in + eye track
    "enabled": true,
    "zooms": [1.14, 1.2, 1.12, 1.22, 1.16, 1.1, 1.18],  // per cut segment, cycles
    "pushIn": 0.04, "targetX": 0.5, "targetY": 0.4,
    // optional: "zoomCutsMode": "beats" + "beatCuts": [12.0, 21.07] — the zoom
    // steps only on those cuts (where the EDL beat changes) and holds in between
  },
  "cardTheme": "dark",               // "light" = every glassCard renders as glassLight
  "sfx": true,                       // false = no template SFX at all ("só voz")
  // optional fixed vignette — OMIT for no overlay (renders stay byte-identical). The
  // Phase-1 grade must NOT carry `vignette` when the edit zooms: zoomCuts/zoomAuto crop
  // it away and the look fades along the video. Bake once at the edit's size:
  //   uv run python helpers/make_vignette.py remotion/public/vignette.png --size 1080x1920
  // drawn above video/effects/inserts, below graphics, hook and captions.
  // "vignette": {"src": "vignette.png",          // default vignette.png (black + alpha)
  //              "hideDuring": ["uiWorld",       // effects[].type or stage[].component names,
  //                             {"start": 19.4, "end": 23.5}]},  // or explicit windows: 6f fade out/in
  "hook": {                          // static headline, first ~4s (always on)
    "enabled": true, "endSec": 4.0,
    "style": "card",                 // "card" (default) | "outline" | "realce" | "misto" | "caixa"
                                     // caixa: + "keywords": ["3 formas"] (set heavier)
    "lines": ["A IA MAIS", "PERIGOSA DO MUNDO", "ACABOU DE SER LIBERADA"],
    "logo": "brand/logo.webp",       // card only: public/ path or null
    "sign": "brand/warning.webp"     // card only: transparent symbol or null
    // "outline" style — white text + thick black stroke, no card, sentence-case,
    // sits lower (may overlap top of head). Write lines[] in sentence case, drop
    // logo/sign, and tune: "fontSizePx": 51, "strokePx": 7, "paddingTop": 330,
    // "lineHeight": 1.06
  },
  "captions": {                      // karaoke, ≤3 words, Poppins Black
    "enabled": true, "fontSize": 61, "maxWords": 3,
    "safeWidth": 720,                // clears the platform action rail — keep 720
    "paddingBottom": 420,
    // optional: ranges where the caption sits elsewhere (split screen parks it
    // on the seam). Resolved per FRAME, so a line crossing the boundary moves.
    "windows": [{"start": 11.64, "end": 14.73, "paddingBottom": 1074}],
    "style": "karaoke"               // "karaoke" (default) | "stacked" (see below) | "scatter"
                                     // | "gradiente" | "gradiente-contorno" | "simples" | "serifada" | "classica"
                                     // | "minimal" (hides itself under front stage items and the hook)
    // "gradiente*" (GradientCaptions.tsx, reads captions.json only): 2–3 line Poppins 900
    // block, one emphasis word white → "accent"; optional "gradientPosition": "top"|"bottom",
    // "gradientCase": "natural"|"upper", "gradientFontSize": 92, "gradientSafeWidth": 860,
    // and windows[].gradientY (0–1, block centre) to place a moment by hand
    // when "stacked": run caption_style.py → public/caption-cues.json, then the
    // stacked style renders (multi-font stack + pencil outline + click/scratch).
    // optional stacked overrides: "stackedOffsetY": 0.156, "fontScale": 0.8,
    // "sfx": {"enabled": true, "clickVolume": 0.45, "scratchVolume": 0.16}
  },
  "inserts": [                       // rounded-card images, upper zone
    {"src": "pexels/ai.jpg", "start": 1.95, "end": 3.35}
  ],
  "behind": [                        // behind-the-subject (person_matte.py first)
    {"kind": "image", "src": "ill/x.jpg", "matte": "fg_x.mov", "start": 4.15, "dur": 1.65},
    {"kind": "words", "matte": "fg_w.mov", "start": 19.55, "dur": 1.5,
     "words": [{"t": "MAS", "at": 19.55}, {"t": "POR", "at": 19.9}, {"t": "QUE", "at": 20.26}]}
  ],
  "splitInserts": [                  // STYLE "tela dividida" — see below
    {"src": "brand/logo.jpg", "start": 11.64, "end": 14.73, "fit": "cover", "bandH": 750}
  ],
  "soundtrack": {"enabled": false, "file": "trilha.mp3", "volume": 0.0445}
  // flip soundtrack.enabled to true once trilha.mp3 exists (preview renders)
}
```

## Keys documented elsewhere

The block above is the classic schema. The keys added with the auto mode are
specified in `references/auto.md`, with worked examples: `layouts[]` (speaker in
a card with a graphic panel: `panel` / `pip`), `chapters[]` (eyebrow + title per
beat), `captions.style: "selecao"` with `selectionY`, the `graphic:<name>`
library with `cues` and `props` (also valid as a `splitInserts[].src`), and
`world` (the faceless video). The template above ships `fps: 24` and
`durationSec: 30`: set both from `cut.mp4` before the first still.

## Cut transition styles (`transitions[].style`)

`style` on an entry, or on `transitionStyle` for every cut. Absent or `"flash"`
= the classic flash driven by `kind` (beam/white/zoom/glitch) — old edit-data
render the same frames. `kind: "mask"` is untouched.

```jsonc
"transitionStyle": {"strength": "media", "style": "glow"},   // window 7/10/14f by strength
"transitions": [
  {"at": 8.0, "style": "zoom"},                   // push-in through the face, incoming lands 1.08 → 1
  {"at": 19.1667, "style": "whip", "dir": "left"},// left|right|up|down: slide + directional motion blur
  {"at": 20.6333, "style": "glitch"},             // 4 frames (c-2…c+1): RGB split + torn slices
  {"at": 39.0667, "style": "blinds"},             // 8 bars close on c, keep travelling down to open
  {"at": 44.0333, "style": "iris", "x": 0.5, "y": 0.4}, // circle closes on the face (x/y optional, source fractions)
  {"at": 72.7667, "style": "filmburn"},           // warm light leak across the cut
  {"at": 75.1667}                                 // the classic flash
]
```

`at` exactly as segments.json states it; every style peaks on
`round(at·fps) + VIDEO_LAG` (accelerating in, decelerating out). zoom / whip /
glitch / glow / filmburn act on the picture: Main wraps the picture layers
(Stage → CustomGraphics, not the hook or captions) in `<TransitionCamera>`, a
pass-through when no such style is used. Sound: whoosh peaking on the cut (hit
tier) for zoom/whip/glow/iris/filmburn, the flash's `cut-click` for glitch/blinds;
`sfx` / `volume` per entry override, `"sfx": false` silences.

## Pointers (`pointers[]`, `src/Pointers.tsx`)

Annotations ON the picture. `x, y` (and `w` of the width, `h` of the height)
are **fractions 0–1 of the source frame** (`cut.mp4`, same space as
`track.json`). They go through `cameraAt()` every frame, so they follow the
hard zooms, push-in and make-room, and they sit inside `<TransitionCamera>`.
They do not follow the speaker into a `layouts[]` card: keep them out of layout
windows.

```jsonc
"pointers": [
  {"type": "arrow", "start": 1.0, "end": 3.4, "x": 0.765, "y": 0.47, "angle": 150, "label": "o fone"}, // x,y = tip; angle = where it points (0 right, 90 down); w = length (0.26)
  {"type": "circle",    "start": 3.6,  "end": 6.4,  "x": 0.515, "y": 0.43, "w": 0.52, "h": 0.3},
  {"type": "underline", "start": 9.2,  "end": 11.4, "x": 0.515, "y": 0.585, "w": 0.26},
  {"type": "box",       "start": 40.0, "end": 42.4, "x": 0.515, "y": 0.405, "w": 0.5, "h": 0.07},
  {"type": "highlight", "start": 42.6, "end": 43.9, "x": 0.5, "y": 0.66, "w": 0.5, "h": 0.04}, // marker swipe, under the captions
  {"type": "check",     "start": 45.0, "end": 46.6, "x": 0.8, "y": 0.3, "label": "certo"},
  {"type": "cross",     "start": 71.0, "end": 72.6, "x": 0.2, "y": 0.3},
  {"type": "tap",       "start": 73.2, "end": 74.8, "x": 0.72, "y": 0.62},
  {"type": "spotlight", "start": 76.0, "end": 79.2, "x": 0.515, "y": 0.43, "w": 0.55}         // h optional (default: circle)
]
```

Strokes draw on in 12 frames (decelerating), the arrow nudges 5% once, marks
land 1.08 → 1; the last 7 frames exit accelerating (strokes erase, spotlight
opens out). `color` → `captions.accent` → `hook.accent` → `#ff5200`. One quiet
sound on landing (tick tier for strokes, step for check/cross/tap); `sfx:
"file.mp3"` or `sfx: false` per pointer.

## The style (locked defaults encoded in src/)

- **1080×1920**, **30fps when the source is 30fps+** (else 24) — `fps` in
  edit-data.json must equal cut.mp4's fps; base `<OffthreadVideo src=cut.mp4>` with the dynamic
  camera (hard zoom per segment + slow push-in + clamped eye-tracking).
- **Captions**: two styles via `captions.style`. **karaoke** (default) — one
  line ≤3 words, words rise in, Poppins Black, lower third, `measureText` fit
  into `safeWidth` 720 (action-rail safe). **stacked** — multi-font vertical
  stack (Poppins bold-italic gradient / regular / Playfair serif orange #ff5200 /
  bold), solo emphasis words, green pencil ellipse, and baked click/scratch SFX;
  driven by `caption-cues.json` (from `caption_style.py`). Reference:
  `caption-styles/stacked.png`.
- **Hook**: two styles via `hook.style`. **card** (default) — uniform-size
  headline on a dark-gray rounded card, UPPERCASE, optional logo+symbol row.
  **outline** — white text + thick black stroke, no card, sentence-case, sits
  lower (may overlap the top of the head); tune `fontSizePx`/`strokePx`/
  `paddingTop`/`lineHeight`. Copy written like a virality specialist; approve a
  still first.
- **Inserts**: rounded card + shadow, upper zone, slow Ken-Burns, whoosh on entry.
- **Behind-the-subject**: elements top-anchored; matte gets the same camera via
  `frameOffset`; ProRes 4444 + `<OffthreadVideo transparent>`.
- **Audio**: whoosh ~0.09 / pop ~0.12 / music ~0.0445 (−15 dB from the former
  0.25 reference), and ALWAYS a final loudnorm
  pass on the render (voice+music+SFX clip otherwise).

## Render

`npx remotion render Reels out/render.mp4`, loudnorm → `edit/final.mp4`.
`remotion.config.ts` renders PNG frames in the bt709 colour space; Remotion's
default (JPEG + BT.601 full range, tagged bt470bg) shifts colour once the mux
stamps bt709 on it — see the delivery mux in `references/shortform.md`.
Verify stills at cut boundaries (no black edges) before the full render.
`generate_sfx.py` regenerates the sfx pack if ever needed.


## Style: "TELA DIVIDIDA" (split screen)

Image or video on top, talking head re-drawn underneath. Set `splitInserts[]` in
edit-data.json; `CustomGraphics.tsx` maps over it (never hardcode the windows —
the preview timeline only shows what is in the data).

Rules that make it read as a style and not an accident:
- **The seam sits at the subject's hairline.** `bandH` is the band height in px
  (750 on a 1080×1920 frame for a medium close-up). Check a still: the top of the
  head should just touch the seam, with no dead gap and no crop.
- **Hard cut, never a fade.** A dissolve shows the full-frame take ghosting
  through the band for a beat and reads as a glitch.
- **Every window starts and ends ON a take cut**, from a `segments.json` built
  out of real frame counts (see above). With EDL-derived seconds the split flips a
  few frames BEFORE the picture cuts — small, but it reads as a mistake. Express
  the times as `frame / fps` so `Math.round(sec * fps)` lands on that exact frame.
- **No SFX on the transition.** A whoosh implies motion; this is a hard cut.
- **Video inserts use a LOCAL clock.** Mount the window in a `<Sequence from={a}>`
  and let the insert's `<Video loop>` start at local frame zero. Never pass
  the absolute composition frame as the insert's `startFrom`: on short media it
  seeks past the end and freezes on the final frame. Video inserts loop when the
  window is longer than the source.
- **The talking head keeps the GLOBAL clock.** Inside that local sequence, give
  `cut.mp4` `trimBefore={a}`. Local frame `f-a` plus the offset `a` resolves back
  to global frame `f`, so the split does not replay the beginning or trail the
  base picture by a frame.
- **`VIDEO_LAG` (src/lag.ts) = 0** on Remotion 4.0.482: the rendered picture changes
  on the same frame as cut.mp4 (measured 03/12/2026 on 8 cuts with overlays and
  camera off). Older versions drew the cut one frame late, hence the old value 1.
  Every cut-bound timing (overlays, transitions, the hard zoom step, caption
  windows, stage) reads this one constant. Re-measure after a Remotion upgrade:
  `helpers/video_lag_check.py <edit>/remotion` fails when lag.ts is wrong.
- **Compare window bounds in FRAMES, not seconds.** Window values are rounded in
  the JSON; an epsilon comparison on seconds lands a frame off (this is what made
  the caption move one frame after the layout).
- **Consecutive images share one window run** — leave no gap between them, or the
  split blinks off for a frame or two between pictures.
- **Captions ride the seam** while the split is up: add matching `captions.windows`
  with `paddingBottom = height - bandH - ~96`, and they drop back on their own.
- The head is re-framed by `VID_ZOOM`/`VID_FOCUS_Y` inside `HookSplitInner`;
  without it the source's headroom leaves a dead gap under the band.

## Stage — cenas, 3D, infográficos e interface (`src/Stage.tsx`)

Optional keys. Leave them out and the video renders exactly as before. When to
use each resource is in `references/shortform.md` → "Stage". Any render with a
`3d` item needs `--gl=angle`.

```json
"matte":  {"src": "fg_full.mov"},
"scenes": [{"start": 5, "end": 9, "bg": {"kind": "preset", "preset": "studio"},
            "bgCamera": {"from": {"scale": 1.0}, "to": {"scale": 1.08, "y": 40}},
            "look": "documentary", "transition": "dissolve", "transitionFrames": 12}],
"stage":  [{"kind": "3d", "component": "bars", "start": 18.66, "end": 25.9,
            "depth": "behind", "region": {"x": -40, "y": 330, "w": 420, "h": 640},
            "makeRoom": true, "props": {…},
            "enter": "whip", "light": {"rim": 0.25, "side": "left"},
            "lightSweep": {"at": 18.7}}],
"captions": {…, "hero": [{"text": "5×", "start": 24.45, "end": 25.9,
                          "style": "impact", "accent": true}]},
"sceneTexts": [{"text": "O Astra custa 5 vezes mais", "start": 23.94, "end": 27.3,
                "accent": "5 vezes mais", "top": 250}],
"hookScrim": {"end": 4.0, "opacity": 0.6}
```

- **`matte`**: full-length person matte (`person_matte.py cut.mp4 -o
  remotion/public/fg_full.mov`, frame 0 = cut frame 0). Mounted only where
  something sits behind the person. Regenerate after every Phase-1 re-render.
- **`scenes[]`**: `bg.kind` = `preset` (`studio` · `grid` · `gradient` ·
  `space`, free, tinted by the accent) · `image` · `video` · `color`.
  `bgCamera` moves only the background. `look` = `documentary` · `noir` ·
  `cool` · `warm` (applied to background + person, eased 8 frames).
  `transition` = `cut` · `fade` · `wipe` · `dissolve`.
- **`stage[]`**: `kind` `3d` | `info` | `ui`, `component` from the registry
  below. Times are seconds on the cut timeline; every `at` inside `props` is
  absolute too. `depth` `behind` (the speaker is redrawn over it — needs
  `matte`) or `front` (default). `region` is the px box it draws into (default
  `{x:60,y:150,w:960,h:760}`). `makeRoom` (default true) opens the camera to
  1.0× while the item is up, so a close-up has headroom for it.
- **Placement:** every component is silhouette-aware — it receives `person`
  (the speaker in region px, from `person_box.json`) and lays out around it.
  Default: `depth: "behind"`, region `{x:0,y:0,w:1080,h:1200}` for `3d`,
  `{x:0,y:0,w:1080,h:1150}` for `info`/`ui` (text stays above the caption band).
  Add `debug: true` to a 3D item's props to draw the layout boxes.
- **`stage[].enter`**: `pop` (default: only the component's own entry) ·
  `zoomThrough` (flies in from the lens with speed blur, the picture pushes
  5%) · `whip` (fast slide from the right, horizontal blur) · `maskReveal`
  (soft iris from the region's upper quarter). A wrapper over the component's
  own entry: pair it with an item that shows something at its first frames
  (a panel); on an item whose content enters later, the transition is invisible.
- **`stage[].light`** `{rim?: true | 0…1, color?, side?: "left"|"right"|"top"}`:
  accent rim on the speaker's edge facing the item (screened, opacity ≤ 0.35).
  Default `rim` 0.22 for `behind` 3D items, off otherwise; `rim: false` turns it
  off. Direction = region centre → person box (full-width regions light from
  above); `side` overrides. Costs a second matte decode during the item only.
- **`stage[].lightSweep`** `{at}`: one soft diagonal light band across the frame
  (additive, 14 frames), for reveals.
- **`captions.hero[]`** `{text, start, end, style?: "impact"|"serif"|"outline",
  accent?: bool, makeRoom?}`: the word BIG, high, BEHIND the head (ui
  `heroWord`, sized to the band above the head; the hair covers at most the
  bottom 25% of the glyphs). Impact/outline = Poppins 900 uppercase, serif =
  Playfair italic. The caption drops any cue that is >50% inside the window
  and shares a word with `text` (accents/punctuation ignored: "5×" matches
  "5"). Opens the camera like a stage item. Keep the window clear of stage
  items in the upper band — they share it.
- **`sceneTexts[]`** (legacy, drawn in front): prefer the `sceneText` ui
  component in `stage[]`, which sits behind the speaker.
- **`hookScrim`**: darkening behind the headline, on from frame 0 (the cover).

- **`stage[].sfx`**: `[{src, at, volume?, lead?}]` — designed sounds for the item, `at` absolute (a `riser` starts 1.2s before `at` and lands on it). Mixed by Remotion, so the delivery keeps Remotion's audio. Tag `impactAt` on the item so `helpers/duck_mix.py` dips the soundtrack there.

### Components

`3d` (React Three Fiber, `src/stage/three`):

| component | props |
|---|---|
| `bars` | `{title?, unit?, max?, groups:[{label?, bars:[{name, value, display?, color?, highlight?, at?}]}]}` — each group scaled by its own max; one group fills a narrow side region |
| `coins` | `{count?(12), counterFrom?(0), counterTo, counterAt, counterLabel?, priceLabel?, priceAt?}` |
| `nodes` | `{from?(1), to?(12), growStart?, growEnd?, label?, meter?:{label?, fromValue, toValue, at?, endAt?, prefix?, suffix?, decimals?}}` |
| `numeral` | `{text, dimAt?, strikeAt?, replaceText?, replaceAt?}` — CSS 3D extrusion |
| `model` | `{src?("models/x.glb"), rotateDeg?(60), scale?(1), enterAt?}` — falls back to a procedural shape |

`info` (SVG/HTML, `src/stage/info`):

| component | props |
|---|---|
| `curve` | `{title?, points:[{x,y,label?,at?}], yLabel?, xLabel?, trend?, drawStart, drawEnd}` |
| `flow` | `{title?, source:{label,sub?}, lanes:[{label, target, targetSub?, at, tone?:'accent'\|'neutral'\|'ok'}]}` |
| `counter` | `{from, to, at, endAt, prefix?, suffix?, label, decimals?, delta?, deltaTone?, deltaDir?}` |
| `matrix` | `{title?, columns:[{header, icon?, tone?, at, items:[{text, at?}]}]}` |
| `callouts` | `{items:[{text, sub?, x, y, side:'left'\|'right', at}]}` (x,y inside the region) |
| `ruler` | `{min, max, unit, ticks, bands:[{from,to,label,sub?,at,tone?}], marker?:{from,to,at,endAt}, decimals?}` |

`ui` (interface mockups, `src/stage/ui`):

| component | props |
|---|---|
| `pinnedComment` | `{username, avatarSrc?, initials?, text, at, typeSpeed?, pinnedLabel?, truncate?, likes?, meta?}` |
| `glassCard` | `{title, eyebrow?, icon?, lines:[{text, at}], at, theme?: 'dark'\|'light'}` — `light` (or top-level `cardTheme: "light"`) renders `glassLight` |
| `glassLight` | `{title, eyebrow?, sub?, at?, y?(0.74), width?(896), number?, icon? (public/ image or stroke icon name), wave?: true\|{at?, until?}, chips?:[{text, at?, icon?, activeAt?}], arrows?, activeAt?, lines?:[{text, at}], input?:{text, at?, typeSpeed?, placeholder?, mic?}, ring?:{at, color?('#34C759')}, link?:{text, at?}, accent?('#007AFF')}` — light iOS frosted card, FRONT, chest band; blur-in 9f, fade-out 6f; `makeRoom` defaults false |
| `titleCard` | `{text ("\n" breaks), sub?, at?, words?:[{t, at}], y?(0.40)}` — full-screen white dip, word-by-word blur reveal, 0.5s crossfade out; FRONT, once per video; `makeRoom` defaults false |
| `gauge` | `{label, states:[{value 0…1, text, at}], at}` — low value = bad state |
| `checklist` | `{title?, steps:[{text, sub?, at}]}` |
| `chatInput` | `{placeholder?, text, at, sendAt?, typeSpeed?}` |
| `phone` | `{src, at, tilt?, startFrom?}` (image or video in public/) |
| `mediaPanel` | `{src, at?, startFrom?, muted?(true), title?, credit?, fit?, aspect?, crop?:{x,y,w,h} (0–1 rect of the source that fills the picture), srcAspect?(16/9), fill?, push?(0.05), anchorY?, bg?, scrimTop?}` — "Mídia da edição" clip/image. Default: framed panel behind the speaker, largest clear placement. `fill: true` = full-bleed B-roll cutaway (depth `front`, region = frame, `makeRoom: false`, hard exit): `crop` the subject to 9:16; `fit: "contain"` + `anchorY` + `bg` (the clip's own backdrop colour) when the subject is wider than 9:16; bottom scrim keeps captions readable; title/credit chips sit at y 236 |
| `badge` | `{text, logoSrc?, at, icon?}` — logo on a light plate, never recoloured |
| `sceneText` | `{text, accent?, at?}` — the user's on-screen line as a card rising from behind the head |
| `heroWord` | `{text, style?: 'impact'\|'serif'\|'outline', accent?: bool, tilt?: bool}` — mounted by `captions.hero`, rarely by hand |

**`kind: "loop"`** (`src/loops`): `component` is a loop id, `props` a
`LoopSpec` (`tone`, `palette`, `speed`, `offset`, `blur`, `opacity`, `dim`,
`backdrop`). The same spec drives `scenes[].bg` (`{"kind": "loop", "loop": id, …}`)
and `hook.loop` (`{"loop": id, …, "region"?}`). Catalogue and examples:
`references/shortform.md` → "Motion loops". The `LoopBench` composition renders
loops alone (`--props='{"family":"depth"}'` or `'{"ids":["gridTunnel"]}'`); a new
loop = one pure `draw(c, w, h, t, P)` in `backgrounds.ts` or `shapes.ts` + one
registry line, then `helpers/loop_check.py`.

Build or tune a component in isolation with the `StagePlayground`
composition (`--props='{"items":[…]}'`, see `src/stage/Playground.tsx`).
A new component = one file in its kit folder + one line in that kit's
`index.tsx`, and a row in this table.
