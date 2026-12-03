# SHORT-FORM track (Reels / TikTok / Shorts) — Phase 2 reference

Read this file when the video is vertical short-form and the Phase-1 cut is
approved. Everything here rides on the **data-driven template** at
`assets/shortform/` — the code is immutable; a video is described by ONE JSON.

## The style (the proven default)

- **Frame rate:** render at **30fps when the source is 30fps or higher** (natural
  motion, matches Instagram/TikTok/Shorts capture); only slower sources use 24.
  `render.py` picks this automatically for `cut.mp4` — then set `edit-data.json`
  `fps` to the SAME value as `cut.mp4` (ffprobe it) so the Remotion render matches.
- **Base:** 1080×1920 (fps per the rule above), `<OffthreadVideo src=cut.mp4>` with the **dynamic
  camera**, whose three parts are separate picks on the Estilo tab: hard zoom per
  cut segment (`zoomCuts`, ~1.10–1.22, cycles), slow push-in (`zoomAuto`,
  +0.04/segment), clamped eye-tracking (`tracking`, target upper third, never
  reveals an edge). `zoomCuts` is what makes a talking head feel edited — if the
  user turns everything off, say what they lose and build it anyway.
- **Visual hook (first ~4s):** static copywriting headline, **always two lines**
  with the size fitted to them (see "Headline styles"). It is the video's
  cover: on screen from frame 0 and it names the video's subject. On by default, but the
  Estilo tab offers "Nenhum" — respect it and set `hook.enabled: false`.
- **Captions:** nine styles — three animated (**karaoke**, **stacked**, **scatter**),
  two block styles (**gradiente**, **gradiente-contorno**) and four static (**simples**, **serifada**, **classica**, **minimal**) — plus "Nenhum",
  which is `captions.enabled: false` and no caption generation at all. The user already
  picked one on the Estilo tab; see the "Caption style" section.
  Karaoke: one line ≤3 words, words rise from below, Poppins Black, lower third,
  `measureText` fit into **SAFE_WIDTH 720** (~180px each side — clears
  Instagram/TikTok's right action rail; verified on a real screenshot). Never
  rely on `nowrap` alone.
- **Inserts (upper zone):** rounded-card + shadow motif synced to spoken nouns,
  slow Ken-Burns. Pexels for concrete objects; **bespoke motion graphics** when
  a word names something animatable (timeline for "cortes", typewriter sheet
  for "roteiro" — worked examples in `src/CustomGraphics.tsx`).
- **Zones:** inserts/graphics upper third, captions lower third, face clear.
  Minimalist; accent `#33e0a3`.
- **Audio:** whoosh ~0.09 on card entrances, pop ~0.12 on shapes, music ~0.0445,
  and ALWAYS a final loudnorm pass (voice+music+SFX summed will clip). The
  shared sfx pack (`public/sfx/`) also ships `click1`/`click2` (element pops) and
  `tictac` (clocks/countdowns) — trigger any at a local frame by wrapping
  `<Sfx src="click2.mp3" volume={0.7}/>` in a `<Sequence from={frame} layout="none">`.

## Workflow

**Read `<edit>/preview_style.json` first — it IS the brief.** The user chose it on
the Estilo tab at the end of Fase 1; every key maps to something here:

| Pick | What it means |
|---|---|
| `edit: "limpa"` | **the default** — NO split inserts, full frame throughout. See the "Limpa" section |
| `edit: "split" \| "split2"` | the split-screen variant below — every image insert uses it |
| `headline: "outline" \| "card" \| "realce" \| "misto" \| "caixa"` | `hook.style` in edit-data.json (`caixa` + optional `hook.keywords`) |
| `headline: "none"` | **no headline at all** — `hook.enabled: false`. The template already gates on that flag, so nothing else changes |
| `captions: "karaoke" \| "stacked" \| "scatter" \| "gradiente" \| "gradiente-contorno" \| "simples" \| "serifada" \| "classica" \| "minimal"` | `captions.style` in edit-data.json (+ the director step for stacked) |
| `captions: "none"` | **no captions at all** — `captions.enabled: false`. Skip `captions_for_remotion.py` too; nothing reads the file |
| `accent` (hex) | `hook.accent` + `captions.accent`. Only `realce`/`misto`/`stacked`/`gradiente`/`gradiente-contorno` paint it; `accentUsed:false` means the picked styles have none |
| `elements.tracking` | `face_track.py` + `track.json`; OFF → skip it, fixed frame. The helper applies a dead zone (0.035 of the frame) and a slow follow (0.06/frame): the camera reacts to real drifts only — the raw path shook the first seconds of a delivered Reel (20 direction changes in 59 frames) |
| `elements.zoomAuto` | the slow push-in inside each segment (`+0.04/segment`) |
| `elements.zoomCuts` | the hard zoom change ON each cut (~1.10–1.22, cycles) |
| `zoomMode: "beats"` (only with zoomCuts) | the punch only where the script changes block: `camera.zoomCutsMode: "beats"` + `camera.beatCuts` (every cut where the EDL `beat` changes, `at` as segments.json states it — the same list `transitions[]` uses for `where: "beats"`). Default `"cuts"` = every cut |
| `cardTheme: "light"` | `"cardTheme": "light"` at the top of edit-data.json: every `glassCard` renders as the light iOS card, and new cards are `glassLight`. `"dark"` (default) = as before |
| `elements.titleCard` | ONE `titleCard` stage item at the video's promise — see "Preset: Vidro claro" |
| `elements.sfx` | ON (default) = the template's whoosh/pop/click as before. OFF = `"sfx": false` in edit-data.json, no SFX anywhere ("só voz"); the loudnorm pass still runs |
| `preset` | informative: the picks still equal that preset (`"vidro-claro"`). Build from the individual picks — they are the brief; the preset id only points you at its director rules |
| `elements.flashCut` | `transitions[]` in edit-data.json — see "Flash na transição" |
| `elements.musicAI` | the soundtrack ships INSIDE the Fase-2 `final.mp4` — see "Soundtrack is part of the Fase-2 delivery" below. Run `music_local.py --check` the moment the pick lands (start `--setup` in the background if needed); OFF → deliver with voice only |
| `note` | free text — read it, it overrides the defaults above |

An unchecked box is an explicit NO, not a silence. Copy the picks into
`state.json` as `style`, clear `awaitingStyle`, and retain `preview_style.json` as the original brief.

1. **Scaffold (one command, never read the TSX):**
   ```bash
   cp -R <skill>/assets/shortform/. <edit>/remotion/ && cd <edit>/remotion && npm install
   ```
2. **Generate machine data into `remotion/public/`:**
   - `cp cut.mp4 remotion/public/`
   - `transcribe.py cut.mp4 --edit-dir <edit>` → `transcripts/cut.json`
     (cut times are already on the output timeline — never map the source EDL)
   - `captions_for_remotion.py --transcript transcripts/cut.json -o public/captions.json`
   - **Caption style** — from the Estilo tab pick. `stacked` ALSO needs
     `caption_style.py --transcript transcripts/cut.json -o public/caption-cues.json`
     plus `captions.style:"stacked"` (see the "Caption style" section).
   - `face_track.py cut.mp4 -o public/track.json` — **only when
     `elements.tracking` is on.** Off, the frame stays put — but the file must
     still EXIST: the template imports it statically and the bundle fails to
     build without it ("track.json doesn't exist" out of webpack, not a runtime
     warning). Write a neutral one instead: every point pinned to the camera
     target, so the follow has nothing to correct.
     ```bash
     python - <<'EOF'
     import json, pathlib
     ed = json.loads(pathlib.Path('public/edit-data.json').read_text())
     n = round(ed['durationSec'] * ed['fps'])
     tx, ty = ed['camera']['targetX'], ed['camera']['targetY']
     pathlib.Path('public/track.json').write_text(json.dumps(
         {"fps": ed['fps'], "width": ed['width'], "height": ed['height'],
          "count": n, "points": [[tx, ty]] * n, "neutral": True}))
     EOF
     ```
   - `public/segments.json` — cumulative cut boundaries **measured from the
     encoded segments' frame counts, never summed from the EDL's seconds**.
     **Regenerate it after EVERY Phase-1 re-render.** A stale segments.json is
     invisible: the render succeeds, the overlays look plausible, and every cut
     is off by a frame or three. Measured on this project after a re-grade — the
     file still carried EDL-summed times and drifted +1 frame by the 3rd cut and
     +3 by the 20th, while `VIDEO_LAG` quietly absorbed the first frame of it and
     made the error look fixed. The mechanism: ffmpeg quantises each segment to
     whole frames, so EDL arithmetic drifts a fraction of a frame per cut and the
     error ACCUMULATES. Anything that must land on a cut then sits visibly early.
     ```bash
     python - <<'EOF'
     import subprocess, glob, json, pathlib, sys
     def frames(f, count=False):  # header nb_frames, or decode-and-count for cut.mp4
         k = "nb_read_frames" if count else "nb_frames"
         return int(subprocess.run(["ffprobe","-v","error","-select_streams","v:0",
             *(["-count_frames"] if count else []), "-show_entries",f"stream={k}",
             "-of","default=nw=1:nk=1",f], capture_output=True, text=True).stdout)
     edl = json.loads(pathlib.Path("edl.json").read_text())
     jt = edl.get("jcut_timeline")
     # THREE sources that must agree: the J-cut plan, the segment files on disk and
     # the decoded cut.mp4. Globbing alone is only as good as the directory — a
     # re-render with fewer ranges once left old segments behind and gave
     # segments.json 9.23s for a 7.57s video. `_v.mp4` only under a J-cut: the
     # video-only takes are what the picture is concatenated from.
     segs = sorted(glob.glob("clips_graded/seg_*_v.mp4" if jt else "clips_graded/seg_*.mp4"))
     if len(segs) != len(edl["ranges"]):
         sys.exit(f"{len(segs)} segments for {len(edl['ranges'])} ranges — clips_graded is dirty")
     per = [frames(f) for f in segs]
     if jt:
         if "video_frames" not in jt[0]:
             sys.exit("jcut_timeline predates frame-exact J-cut — re-render Phase 1")
         plan = [j["video_frames"] for j in jt]
         if plan != per:
             sys.exit(f"jcut_timeline {plan} != segment files {per} — re-render Phase 1")
     real = frames("cut.mp4", count=True)
     if sum(per) != real:
         sys.exit(f"segments sum {sum(per)}f != cut.mp4 {real}f — do not ship this file")
     fps, cum = 30, [0]  # fps: match cut.mp4
     for n in per:
         cum.append(cum[-1] + n)
     json.dump({"segments": [{"start": round(cum[i]/fps,4), "dur": round(per[i]/fps,4)}
                             for i in range(len(per))]},
               open("remotion/public/segments.json","w"), indent=2)
     EOF
     ```
     Under a J-cut the `start`s equal `jcut_timeline[i].video_start_frame / fps`.
     Before the frame-exact fix in `render.py` they did not: `-ss` + `-r 30`
     duplicated the first frame of some takes (149 frames for a planned 148), the
     `_v` files summed to 2110 while `jcut_timeline` said 2105, and the mux then
     cut the picture to 2102 — the old sum assertion caught it, correctly.
   - **VERIFY segments.json against the picture — do not trust it.** `scdet`
     scores every frame by how much it differs from the one before, so a hard
     cut is a spike. The spike frame in `cut.mp4` must equal
     `round(segments[i].start * fps)`:
     ```bash
     ffmpeg -v info -i cut.mp4 -vf "select='between(n,344,358)',setpts=N/30/TB,scdet=threshold=0" \
       -an -f null - 2>&1 | grep scd.score
     ```
     Some ffmpeg builds report the spike one frame late (113 for a cut at
     112, on all five cuts of one edit). A constant +1 on every cut is that,
     not a wrong `segments.json`; settle a doubt with a frame difference,
     which has no such lag:
     ```bash
     ffmpeg -v info -i cut.mp4 -vf "trim=start_frame=160:end_frame=172,setpts=PTS-STARTPTS,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG" \
       -an -f null - 2>&1 | grep YAVG
     ```
     The n-th value printed (counting from 1) is the difference between frames
     `start+n-1` and `start+n`; the cut is the frame `start+n` of the spike
     (measured: values near 1, one at 17.4 as the 5th line, cut at 165).
     In the RENDER the same cut must land on the frame `VIDEO_LAG` (src/lag.ts)
     says. It is 0 on Remotion 4.0.482 (measured 03/12/2026: render and cut.mp4
     change on the same frame, 8 of 8 cuts); it used to be 1 on older versions,
     and an un-remeasured 1 put every cut-bound overlay and the zoom step a frame
     late. After any Remotion upgrade run `helpers/video_lag_check.py remotion/`:
     it renders plain frames around three cuts and fails when src/lag.ts is wrong.
   - `pexels_search.py "<query>" --out-dir public/pexels --count 3 --orientation portrait`
3. **Write `public/edit-data.json`** — the whole edit in one file (schema in
   `assets/shortform/README.md`): durationSec (exact ffprobe of cut.mp4),
   camera zooms, hook lines/logo/sign, captions config, inserts[], behind[],
   soundtrack (leave `enabled:false`; the delivery mux adds the music).
4. **Verify with stills, batched:** `npx remotion still Reels --frame=<n> f.png`
   for the hook still (user approval), then ONE contact sheet for spot checks:
   `contact_sheet.py <render> --times t1 t2 t3 -o sheet.png` — one image, not N.
5. **Render:** `npx remotion render Reels out/render.mp4` (add `--gl=angle` when
   `stage[]` has a `3d` item, or the 3D canvas renders empty), then loudnorm →
   `edit/final.mp4` (see Soundtrack).

**Vignette is an overlay here, never part of the Phase-1 grade.** A `vignette`
baked into the graded `cut.mp4` is cropped away by zoomCuts/zoomAuto: it is right
on the first shot and fades as the zoom accumulates ("começa certo e vai perdendo").
When the look needs one, add `"vignette": {"hideDuring": ["uiWorld"]}` to
`edit-data.json` and bake the PNG at the edit's size with
`helpers/make_vignette.py remotion/public/vignette.png --size 1080x1920`. It sits
fixed above the video, below graphics/hook/captions, and fades out over windows
that bring their own canvas (`hideDuring`: `effects[].type` / `stage[].component`
names or `{start,end}`). Absent = nothing drawn.

Never edit `src/Main.tsx`. Bespoke graphics go in `src/CustomGraphics.tsx`
(the ONE editable file — read it only when the video needs a custom graphic).

## Headline styles — always two lines

Five looks via `hook.style`, picked by the user on the Estilo tab: **`outline`**
(default, white + thick black stroke), **`card`** (dark rounded card, UPPERCASE,
optional logo row), **`realce`** (each line on a solid accent marker block),
**`misto`** (line 1 light white, line 2 heavy accent), **`caixa`** (Instagram's
own text background: each line white Inter on a tight SQUARE black box, centred
at 65% height — chest, not the top — static from frame 0 and out on a hard cut,
no fade, no whoosh; words listed in `hook.keywords` go 800 against 600. Two
lines by default; the ONE exception to the two-line rule: when two lines would
fit below 80% of the cap, `caixa` breaks into three balanced lines, as the
reference does with a long sentence).

### The accent colour (`accent` in preview_style.json)

`realce`, `misto` and the `stacked`, `gradiente` and `gradiente-contorno`
captions are the only things that paint an accent; the default is `#ff5200`. The user picks it on the Estilo tab and it
arrives as a hex — set it on **`hook.accent`** and **`captions.accent`** in
edit-data.json so headline and caption stay the same colour. `preview_style.json`
also carries `accentUsed`: when it is `false`, the picked styles have no accent
for those built-in text styles only. It does not prohibit the selected accent on glass cards, charts, custom graphics, or an explicitly requested cinematic revision. Read `references/cinematic.md`; the latest user direction wins.

Hardcoding `#ff5200` anywhere in the template re-breaks this — the preview will
show the user's colour and the render will show orange, which is worse than not
offering the choice.

**Author `hook.text` as one plain sentence.** Whatever you write — `text`, or a
hand-broken `lines[]` — is joined and re-broken into exactly TWO lines balanced by
MEASURED width, then the size is fitted to the widest one. A third line shrinks
the type and costs the glance the headline exists to win.

- The break is measured, not counted: "É assim que vai" (4 words) and "ficar a sua
  headline" (3 words) are nearly the same width. Counting words breaks it wrong.
- **`fontSizePx` is a CEILING, not a fixed size.** As a hard override it defeats
  the whole feature: at a size the text cannot fit in, the line wraps and you are
  back to three lines. Measured, not guessed — the uppercase `card` style did
  exactly that at an inherited `fontSizePx: 66`.
- Per-style geometry (weights, cap, safeWidth, lineHeight, paddingTop) lives in
  `HL_STYLES` in `src/Main.tsx` **and is mirrored in the preview's `app.js`** so
  the Estilo tab shows the real break at the real size. Change one, change both.
- In a split layout, `paddingTop` still has to follow the seam — see the split
  section.

## Caption style — nine of them

(A tenth, `selecao`, is not on the Estilo tab yet: a quiet phrase pill with one
word in a serif italic inside a selection box, the auto mode's default. It reads
`captions.json` alone and takes `selectionY` plus `windows[].selectionY`; lines
group by width up to 5 words and `maxWords` does not apply. Schema and rules:
`references/auto.md`.)

Three are animated (karaoke, stacked, scatter), two are BLOCK styles
(`gradiente`, `gradiente-contorno` — see below) and four are STATIC
(`simples`, `serifada`, `classica`, `minimal`) — no animation at all, a cue just replaces
the previous one. All four static ones live in `SimpleCaptions.tsx`, read
`captions.json` alone, and share one rule that is the whole point:

**Lines group by MEASURED WIDTH, capped at `maxWords` — never by word count.**
"inteligência" and "de" cannot obey the same rule: the long word takes the line
alone and the short ones ride together. A fixed 3-words-per-line gets this
backwards on every long word.

- `simples` — Poppins 600 at 66, squeezed to 0.9 on BOTH axes, one line, ≤3 words.
  Poppins ships no condensed cut, so this is a distorted regular: it thins the
  stems in both directions. If it ever reads too light, raise the weight to 700
  rather than compressing further.
- `serifada` — Libre Baskerville 700 at 67, same rules, no distortion.
- `classica` — Inter 500 at 42, TWO lines, classic subtitle. The split is width
  balance PLUS a penalty for ending a line on a short function word ("o", "de"),
  which a pure balance does constantly and no real subtitle ever does.
- `minimal` ("Mínima") — Inter 600 at 52, white, soft shadow, no box, ONE line of
  ≤4 words, centred at ~72% height (over the chest). It **steps aside by itself**:
  hidden on every frame a FRONT stage item (`depth` front — the cards, the title
  card) or the hook is on screen. Derived from `stage[]` windows, never authored:
  move a card and the gap moves with it. Size measured off the reference
  ("A gente se acostumou" ≈ 560px wide), not the ~40px the eye guesses.
- **The horizontal squeeze changes the line grouping** (narrower glyphs → more
  words fit); the vertical one does not (grouping is measured on width). Worth
  knowing before "just squashing it a bit".
- All three sit at `bottom: 430`, the same band as the others. Lower than that
  and a 9:16 caption lands under the platform's own UI.

### gradiente / gradiente-contorno (`GradientCaptions.tsx`)

The client-reference Reel look: a centred BLOCK of 2–3 short lines in Poppins
900, leading 0.95, −0.02em, every word white except ONE emphasis word filled
with a vertical gradient **white (top) → `captions.accent` (bottom)** — the
accent picker recolours it, so never hardcode the lilac/orange. Reads
`captions.json` alone; no extra generation step. `gradiente-contorno` is the
same block plus a black outline (drawn on a copy UNDER the fill, so the gradient
keeps its full glyph; on the fill itself `-webkit-text-stroke` eats half of it).

- **The font + the effect are the style, not the case.** Case follows the
  transcript (`gradientCase: "natural"`, default); `"upper"` is the ALL-CAPS
  variant (`toLocaleUpperCase('pt-BR')` — É/Ç/Ã survive either way).
- **Depth, no box:** a blurred dark COPY of the text sits under it (blur ≈ 0.18 ×
  font size, rgba(0,0,0,.8), scale 1.02), so the darkness follows the letter
  shapes; plus a soft drop-shadow. Legible over a white shirt or a bright room.
- **Blocks:** ≤ 6 words, cut on sentence punctuation, on a comma once the phrase
  has 2+ words, or on a speech gap ≥ 400ms; a longer phrase splits EVENLY (8 →
  4+4), never leaving a block ending on a function word. 1 word → 1 line, 2–4 →
  2 lines, 5–6 → 3 lines unless only 2 avoid a dangling function word. Lines are
  balanced by MEASURED width and never END on o/a/de/que/e/um/uma/para/com…
  (penalty beats any width gain). The widest line is fitted to
  `gradientSafeWidth` (860) with `gradientFontSize` as the ceiling (92, floor 58).
- **Motion:** a block replaces the previous one with a 5-frame scale 0.96→1 +
  fade, then holds still (max 1.5s past its last word). Nothing per word.
  `heroHides()` applies like every renderer.
- **Emphasis (deterministic):** a number always wins, with a currency before and
  a unit after it ("5 vezes", "US$ 2", "2 dólares") — the last number if
  several; plus the longest NAME (capitalised mid-sentence or letters+digits,
  e.g. GPT-6.1) only when the block has a number. Otherwise the longest content
  word (≥ 4 letters, not in the pt-BR stop list; names count from 2), ties → the
  last one. A token holding two words ("em tudo.") scores by its longest
  content part. Exactly one emphasis per block otherwise.
- **Position**, decided once per block (a hard cut on a block boundary, never a
  jump mid-block), first match wins:
  1. `captions.windows[]` entry with **`gradientY`** (0–1 of height, block centre)
     whose `[start,end)` holds the block MIDPOINT — the director placing a moment
     by hand (mid-frame over a graphic, low on frame, wherever the shot asks);
  2. a split-screen window (`paddingBottom`) — the block sits on the seam;
  3. `gradientPosition: "bottom"` → the caption band (`bottom 430`) always;
  4. default `"top"`: block centre at 17% of height (never inside the top 120px
     platform zone) — UNLESS the top band is owned: hook headline still up
     (`hook.enabled && block start < hook.endSec`), or any `stage[]` item or
     `captions.hero[]` window overlaps the block → the caption band.
  Check the top stills against the shot: at 17% the block sits above the head on
  a normal framing, but a tight zoom puts the hair there — move that moment with
  a `gradientY` window rather than lowering the default.
- Tunables in `captions`: `accent`, `gradientPosition`, `gradientCase`,
  `gradientFontSize`, `gradientSafeWidth`, `windows[].gradientY`.

### karaoke (default), STACKED or SCATTER

Short-form ships two caption styles. **The user already picked one on the Estilo
tab**, where both previews run the real animation — do not ask again, just set
`captions.style` from `preview_style.json`. (`caption-styles/stacked.png` is
still there as a montage over real footage if a still is useful.)

- **`"karaoke"`** (default): one line ≤3 words, Poppins Black, lower third.
- **`"scatter"`** ("Disperso"): Lora serif, lowercase, off-white with a slight
  darkening toward the baseline, one word at a time in short ragged lines. Reads
  `captions.json` alone — no extra generation step. Ordinary words FADE only; one
  word per cue (the longest, ≥7 chars) resolves out of a heavy blur at 1.62× and
  dissolves back into blur on the way out. Tunables in `captions`:
  `scatterOffsetY` (block centre, default 0.72), `scatterFontSize` (58),
  `scatterSafeWidth` (820); `SPREAD` in the component caps how far a line wanders.
  Three things it took real footage to learn:
  - **Never `Math.random()`.** Remotion renders frames independently, so a true
    random re-rolls the layout every frame and the text shakes. Positions are
    hashed off the cue index.
  - **The middle of the frame is the FACE.** The reference look lives over B-roll;
    on a talking head the block belongs on the chest (`scatterOffsetY` 0.72).
    Raise it only when the shot behind is not a face.
  - **Motion on every word is motion on nothing.** Ordinary words used to drop in
    from above too, and at one word per ~200ms the screen read as frantic. The
    blur on the highlighted word only reads because everything else is still.
- **`"stacked"`**: words stacked tight, mixing per line — Poppins bold-italic
  (white→gray gradient) / Poppins regular (smaller) / Playfair serif bold-italic
  in ORANGE `#ff5200` / Poppins bold. Emphasis words appear solo; key ones get a
  hand-drawn green pencil ellipse. **Baked SFX** (no extra step, no Premiere): a
  **click** on every solo word, a **scratch** when a word is circled.

For stacked, the ONE extra data step is the director (reads the same cut
transcript as `captions_for_remotion.py`):
```bash
uv run python helpers/caption_style.py --transcript <edit>/transcripts/cut.json \
    -o remotion/public/caption-cues.json
```
Then set `captions.style:"stacked"` in edit-data.json (keep the other caption
fields — they stay valid). Defaults match the user-approved look: the stack sits
~15.6% of the height below center and SFX play from `public/sfx/caption-click.mp3`
+ `caption-scratch.mp3` (both already in the template). Optional overrides inside
`captions`: `stackedOffsetY` (0–1 of height), `fontScale`, and
`sfx:{enabled,clickVolume(0.45),scratchVolume(0.16)}`. The director groups words
into short cues, gives the orange serif accent to the content word (never a
connective), keeps 1-letter/short connectors from standing alone, and flags
solo/circled words. It is language-tuned for pt-BR (`--lang`); for other
languages it falls back to length heuristics.

A solo word also needs DURATION, not just weight — a word spoken in under
`MIN_SOLO_MS` (340ms) renders as a one-frame flash and reads as a glitch, so the
director folds it into a neighbouring stack instead. Fast connective speech hits
this often. After generating cues, sanity-check the plan (it prints a summary):
every non-`STACK_MIXED` cue should span ≥0.34s, and the word list across all
cues must match the transcript exactly, in order.

## Visual hook — static headline, first ~4s (always on)

**The headline is the video's COVER.** The feed and the profile grid show frame
0, so the headline is on screen, fully legible, from frame 0 — the template has
no entry animation for it (a legibility scrim behind it, when the edit adds
one in `CustomGraphics.tsx`, must also be on from frame 0).
Someone who never presses play must know what the video is about from that one
frame.

So the hook has two jobs, in this order:

1. **Name the subject.** The hottest, most concrete thing in the video — the
   launch, the product, the brand, the number — goes IN the headline, early,
   by name ("Dots: o agente do ChatGPT que trabalha sozinho"). A clever line that
   hides the subject fails as a cover. Measured on a real edit: "O ChatGPT agora
   trabalha sem você abrir o chat" was well written and still wrong, because the
   video was about the Dots launch and the cover never said "Dots".
2. **Then make it a scroll-stopper.** Write like a social-media/copywriting/
   virality specialist, not a summarizer. Levers: **curiosity gap · high
   stakes/bold claim · specificity/number · urgency · pattern interrupt**. Match
   the video's language; never clickbait it can't pay off.

Keep it short so the fit can run it big: raise `hook.maxFontPx` (a ceiling) when
the two lines leave most of the 900px safe width empty — a cover read at
thumbnail size needs the type large. Render `--frame=0` and judge it as a
thumbnail.

**Two locked styles via `hook.style`** (both user-approved, encoded in the
template):
- **`"card"`** (the template's value when `hook.style` is absent; the Estilo
  tab's own default is `outline`): Poppins Black white UPPERCASE on a dark-gray `#232326`
  rounded card, **every line the same font size (~54)** — never a big hero line +
  smaller kicker. Optional row above the card: real brand logo (rounded card,
  w300) + transparent symbol (drop-shadow, w128) — prefer real assets in
  `public/brand/` over drawn SVG; pick a symbol that frames the angle (danger,
  money, trophy…).
- **`"outline"`**: white text + thick black stroke (`WebkitTextStroke` +
  `paintOrder:'stroke fill'`), **no card**, **sentence-case** (write `lines[]`
  normally, not caps), sits lower (`paddingTop` ~330 — may overlap the top of the
  head, which is fine). The TikTok/MrBeast headline look. Tune `maxFontPx` (51;
  `fontSizePx` is the same ceiling under its old name and wins if both are set),
  `strokePx` (7), `paddingTop` (330), `lineHeight` (1.06). Drop logo/sign.

All styles are a static hold: on screen from frame 0 (it is the cover), fade
out at `endSec`, soft whoosh at the start.

Example (Claude Fable video): "A IA MAIS / PERIGOSA DO MUNDO / ACABOU DE SER
LIBERADA". Draft 2–3 copy candidates in chat (text — no renders), let the user
pick, then render ONE still for design approval before the full render.

**De-conflict:** the hook owns the upper zone for its window — push any insert
that wants the same zone to after `hook.endSec` (e.g. move a 2.5s cutaway to
~4.1s).

## Flash na transição (`elements.flashCut`)

A transition accent on a cut, with a dry click. When the box is ticked, the
user picks three things under it on the Estilo card (`preview_style.json` →
`flash`). **Build exactly those. Never fall back to a default look they did
not choose.**

| Pick | Values | In `edit-data.json` |
|---|---|---|
| **Tipo** `kind` | `white` Flash branco (dip to white) · `beam` Feixe de luz (diagonal beam + bloom) · `zoom` Zoom burst (radial streaks) · `glitch` (RGB slices) | `transitionStyle.kind` |
| **Força** `strength` | `sutil` 7f · `media` 10f · `forte` 14f (window, lead 2/3/4f, peak 0.6/0.85/1) | `transitionStyle.strength` |
| **Onde** `where` | `beats` every cut where the EDL `beat` changes · `layout` every split-insert entry · `all` every cut | which cuts go into `transitions[]` |

```json
"transitionStyle": {"kind": "white", "strength": "media"},
"transitions": [{"at": 7.0}, {"at": 17.9}, {"at": 36.9}]
```

`at` is the cut time **exactly as segments.json states it**. `VIDEO_LAG` (src/lag.ts,
0 on Remotion 4.0.482) lines it up with the frame the picture changes on, the same as the split windows.
Never index it off its own clock. `beats` is the default and usually right: a
flash marks a turn in the script (problem → solution → example → CTA), so
~5 on a 60s Reel. `all` on a 20+ cut video reads as a strobe; say so if they
pick it. Optional per entry: `kind` / `intensity` override, `sfx`, `volume`.

Why the picks exist: an edit once shipped with 6 beam flashes of 7 frames,
three of them at 0.7. They were on the video, and the user still asked why
there was no flash. The window and the peak are now tied to a strength the
user saw on screen.

- **The beam LEADS the cut by 2 frames.** Starting it on the cut frame reads as a
  flash after the fact — the eye sees the picture change, then the light. Leading
  it makes the light look like the cause.
- **Blur is what separates a beam from a wash.** At 26px it read as a general
  brightening; 16px reads as a beam. Raise opacity and lower blur together.
- **CHECK THE SFX FILE BEFORE TRUSTING IT.** The pack's `click2.mp3` peaks at
  −25 dB — it is inaudible under speech at any sane volume, and the mix looks
  fine while nothing is heard. `ffmpeg -i <sfx> -af volumedetect -f null -` is
  the check. `cut-click.mp3` (−2 dB, 57ms) is the one that reads.
- **And check WHERE the transient sits inside the file.** The source this click
  came from had 180ms of silence before the hit; delayed to the cut it would have
  landed 180ms late — after a 230ms effect had already finished. Trim the lead-in
  so the transient is at t=0, then delay by the cut time.
- **The delivered click is mixed by ffmpeg, not by Remotion.** The delivery
  re-mux discards Remotion's audio (it drifts), so add the SFX as another input
  with `adelay=<frame/fps*1000>`. The `<Sfx>` in the component only sounds in a
  plain `remotion render`.

### Mask reveal (`transitions[]` → `kind: "mask"`)

Not a flash: the entrance of a new scene background BEHIND the speaker, on a cut
(`director.md` §6, "Mask reveal"). It lives in the same `transitions[]` array,
but it ignores `transitionStyle` and the Estilo flash picks — the director
places it by hand, one at a time. It starts ON the cut (no lead: the new world
must not show before the picture changes) and it needs `matte.src` and
`person_box.json`.

```jsonc
"scenes": [{"start": 41.2667, "end": 45.5, "bg": {"kind": "preset", "preset": "studio"}, "transition": "cut"}],
"transitions": [{"at": 41.2667, "kind": "mask", "shape": "silhouette", "frames": 14}]
```

- `shape`: `silhouette` (default — his own outline from person_box, scaled up
  from the face until it swallows the frame: the new world comes out of him) ·
  `circle` (a disc from the face) · `diagonal` (a slanted edge sweeping
  left → right). An accent rim rides the leading edge and dies as it lands; it
  draws under the matte, never on the face.
- `frames` 10–16 (default 14), curve `cubic-bezier(0.45,0,0.3,1)`, the
  silhouette scale grows geometrically (even perceived speed) to the smallest
  size that covers the top corners — so on a close shot the visible wipe is
  ~8f and the rest is already open.
- The new background is `bg` (any `scenes[].bg`) or, by default, the `bg` of the
  `scenes[]` entry whose `start` equals `at`. **Give that scene
  `transition: "cut"`**: the reveal IS its entrance, and the scene holds the new
  world from the frame after. The reveal starts from the scene's `bgCamera.from`
  so the hand-over does not jump. Without a scene behind it, the room snaps back
  after the last frame — never ship that.
- `sfx` is opt-in here (no default click). The sound is a riser that ENDS on
  the cut, placed in `scenes`/`stage` sfx or the mux; the reveal itself is
  silent.
- Limitation: the scene's own matte composite (Stage) has no edge choke, so a
  bright room edge can show as a thin fringe on the hair over a dark scene. The
  reveal matches that on purpose (a choke only during the 14f would pop).

## Style: "Limpa" (`edit: "limpa"`) — no split inserts

The base shot stays full-frame rather than permanently split. Full-frame motion graphics, sourced screen captures and B-roll cutaways are allowed when the brief calls for them. **Leave `splitInserts` out of
`edit-data.json` entirely** (an empty array is fine; a populated one is not) and
skip the split director step. Everything else is unchanged — captions, hook,
zoom, tracking, soundtrack and behind-the-subject all still apply, and they are
where the edit gets its life when there is no art on screen.

Two consequences of the frame never being split, both easy to miss:

- **The hook keeps its full-frame padding.** `hook.paddingTop` is tuned per split
  layout (738 / ~920 for a seam that does not exist here). Under `limpa` the
  headline places against the frame, not a seam — start from the template default
  and render one still, rather than carrying a split value over.
- **`captions.windows` has nothing to dodge.** Those entries only exist to move
  the caption off a split seam. Leave the array empty; a stale window from a
  previous render shoves the caption up for no reason.

**This is the default** (`STYLE_CATALOG.edits[0]`), so it is also what a user who
never opens the Estilo tab gets. Split inserts are opted INTO, not out of. It is a
legitimate final look — a talking-head cut, images to be placed by hand later, or
simply no B-roll worth showing — not a placeholder.

## Style: "tela dividida" (split screen) — two variants

Both pin the FACE to a fixed region and give the rest of the frame to the image.
Data lives in `edit-data.json` `splitInserts[]` (`layout: "top" | "bottom"`); the
component is already in the template's `CustomGraphics.tsx`. Hard cut (no fade),
every window snapped to a take cut, consecutive images contiguous, and
`captions.windows` moves the caption to the seam while a window is up. The
`stacked` caption ignores `paddingBottom`. Give each window a
`stackedOffsetY` instead (≈ `-0.125` puts the stack on a 750px seam), or it
lands on the speaker's face. It is decided per cue midpoint, so a cue never
jumps mid-word. Full rules
in `assets/shortform/README.md`.

`splitInserts[].src` accepts images and `.mp4`/`.mov`/`.webm` video. Each video
starts at frame zero of its own window and loops when necessary. Never use the
window's absolute timeline frame as the insert's `startFrom`; that seeks beyond
short clips and freezes them. The re-framed `cut.mp4` is the opposite: it receives
the window start as its offset so its local clock stays aligned with the global
talking-head picture.

| | **Tela dividida** (`top`) | **Tela dividida 2** (`bottom`) |
|---|---|---|
| Art | top band (750) | bottom band (750) |
| Head | raised underneath, `zoom 1.25 / focusY 400` | held high above, `zoom 1.0 / focusY 225` |
| Caption | ON the seam (`paddingBottom` 1074) | just ABOVE the seam (`paddingBottom` 790) |
| Seam gradient | yes — the caption sits over the art | **no** — it only greys the top of the photo |

**`focusY` is a SOURCE y that lands at the top of the video window** — a point
`y_src` renders at `(y_src - focusY) * zoom`. **Measure before trusting the
numbers:** pull a frame out of `cut.mp4`, read the hair-top and chin y, and set
`focusY` so the head lands where the user asked. The defaults fit a head ~660px
tall starting at y 455.

The two are opposites in one specific way, and it is the whole trick: the source
has a lot of headroom above the head. `top` has to zoom in to throw that headroom
away; `bottom` **keeps** it, and that is what puts the face under the frame edge
instead of in the middle. Swapping the zoom/focus pair between them breaks both.

**The hook does not transfer for free.** `hook.paddingTop` is tuned to the seam of
whichever layout is up: 738 for `top` (text on the seam under the art), ~920 for
`bottom` (text in the gap between chin and seam). Left at the `top` value, the
headline lands across the speaker's mouth. Render one hook still after switching.

## Transition styles and pointers (`transitions[].style`, `pointers[]`)

Schema and examples: `assets/shortform/README.md`. Both are optional; an
edit-data without them renders pixel-identical to before.

**Transition styles.** `transitions[].style` (or `transitionStyle.style` for every
cut): `flash` (default, the old behaviour) · `glow` · `zoom` · `whip` (`dir`) ·
`glitch` · `blinds` · `iris` (`x`,`y`, default the tracked face) · `filmburn`. Each
one accelerates into the cut frame and decelerates out of it, 7–14 frames, with its
own sound timed so the measured peak lands on the cut (`"sfx": false` silences).
Craft rules:
- **Where the meaning changes, not on every cut.** One style per beat change
  (`where: "beats"` cuts), never on the jump cuts inside a take: those already
  carry `zoomCuts`. Two to five styled cuts in a 60–90 s Reel.
- **At most two styles per video**, one for the main beat changes and one for the
  turn. A different style on every cut is the transition-pack look.
- `whip` and `zoom` move the picture: never on a cut whose next shot opens with a
  title or a layout card arriving (two movements fighting). `iris` closes on the
  face: only on `full` shots. `glitch` only for a tech subject or an error beat.
- Same restriction as the flash: never inside `hook.endSec`, never under a moving
  graphic.

**Pointers.** `pointers: [{type, start, end, x, y, w?, h?, angle?, label?, color?, sfx?}]`,
coordinates as FRACTIONS of the source frame (same space as `track.json`), types
`arrow` (`x`,`y` = tip, `angle` = direction, `label` at the tail) · `circle` · `underline`
· `box` · `highlight` · `check` · `cross` · `tap` · `spotlight`. They follow the camera
(hard zooms, push-in, zoom/whip transitions) so they stay on the thing they mark;
they do NOT follow the speaker into a `layouts[]` card. Strokes draw on decelerating
in 12 frames and erase accelerating; one quiet sound per landing (tick tier for
strokes, step tier for check/cross/tap). Use them on a deictic cue ("olha isso",
"esse aqui", a gesture to something in frame: `watch_video.py --times` finds the
frame), on a real object or a word on screen. Never on the face, never more than
one at a time, never as decoration. Measure x/y on a still of the CUT at that time,
not on the source.

## Stage — cenário, 3D, infográficos e interface (the director's toolbox)

Everything below is DATA in `edit-data.json`, drawn by `src/Stage.tsx` and three
component registries (`src/stage/three`, `src/stage/info`, `src/stage/ui`). The
props schema of every component is in `assets/shortform/README.md` → "Stage".

**The rule: the video's subject decides, not the toolbox.** Before placing any
item, write a SCENE PLAN (beat → spoken line → resource → what is on screen) and
show it to the user as a table; build only after it is approved. Each row must
answer "what does the viewer understand faster because of this?". A resource
with no answer is decoration — leave the talking head alone for that beat.

When each resource earns its place:

| Resource | Use it when the line… | Example |
|---|---|---|
| `3d` | has a quantity, a comparison, a physical object or a system whose SHAPE matters | two prices side by side → `bars`; "milhão de tokens" → `coins`; "vários agentes" → `nodes` |
| `info` | explains a relation, a flow, a trend, a structure | "o preço está caindo" → `curve`; "cada tarefa pro modelo certo" → `flow`; a framework → `matrix` |
| `ui` | refers to an interface the viewer will touch | "está no comentário fixado" → `pinnedComment`; "cole no chat" → `chatInput` |
| scene `look` | the video changes register for a stretch | history → `documentary` |
| scene `bg` | the user ticked "Trocar cenário", or a beat moves to another "place" | tech topic → `preset: studio`; space topic → `preset: space` |
| `loop` | a quiet gap needs a cutaway, a hook needs a backdrop, or a beat wants a shape accent | see "Motion loops" below |

Never more than ONE stage item on screen at a time, plus the captions. Leave at
least one plain talking-head beat between two heavy items (breathing room is
what makes the next item land). Time every entry to the spoken word with `at`.

### Depth: behind or in front of the speaker

`depth: "behind"` puts the item between the background and the speaker — the
person is redrawn over it from `matte.src`. That is what makes a 3D object read
as being IN the room. It needs the full-length matte:

```bash
uv run python helpers/person_matte.py cut.mp4 -o remotion/public/fg_full.mov
```

(resnet50 by default: mobilenetv3 turned a furry mic windscreen into a hole and
leaked the rug.) Then measure the silhouette from it — every stage component
receives it as `person` (region px, live frame + `hull` unioned over the item)
and lays out AROUND the speaker:

```bash
uv run python helpers/person_box.py remotion/public/fg_full.mov -o remotion/public/person_box.json
``` ~realtime on Apple Silicon; ProRes 4444, large (~1.4 GB for
77s). Set `"matte": {"src": "fg_full.mov"}`. The matte is mounted only inside
windows where something is behind the person. **Regenerate it after every
Phase-1 re-render**, like segments.json.

**Placement on a close-up talking head** (measured on a real Reel — a 1.2×
close-up has almost no headroom, and cards behind the head lost their middle):

- `makeRoom` (default on) opens the camera to 1.0× while an item is up, easing
  over 8 frames. That is what frees the band above the head.
- **Depth is decided per item and MEASURED, never a default** — see
  `references/director.md` → "Depth & placement". Behind only when the
  silhouette covers ≤ ~20–25% of the item and none of its essential text on
  the worst frame (`helpers/stage_occlusion.py <edit>` measures it); otherwise
  move it, resize it, open the camera, split the window, bring it to the front
  — or drop it.
- **3D objects → `behind`**, in the top band or on the two SIDES of the head
  (`{x:-40,y:330,w:420,h:640}` and `{x:700,…}`): the hair and shoulders
  overlapping them is the depth effect. A comparison of two things splits into
  one item per side.
- Keep the face clear, always. Check one still per item with the real camera.

### Trocar cenário (optional, Estilo card → `elements.sceneSwap` + `sceneIdea`)

Only when the user ticks it. Then pick the set from the video's theme (or the
`sceneIdea` they typed):

1. **Free, procedural** (`bg.kind: "preset"`): `studio` (dark set, accent light
   strips, glossy grid floor), `grid` (void + perspective grid), `gradient`,
   `space`. Tinted by the accent. Use these first. Or a moving set:
   `bg.kind: "loop"` with any background loop id (see "Motion loops").
2. **Generated plate** (`bg.kind: "image"`, file in `public/`): when the theme
   needs a specific place. Use the image tool available in the session
   (Higgsfield MCP / nano-banana), feed a frame of `cut.mp4` so the perspective
   and light direction match, 1080×1920, nothing where the head is. It costs
   credits: say so, and log it in `costs_extra.json`.
3. `bgCamera` moves only the background (rise, push-in) — the speaker stays put.

A close-up framing shows little background: a swap reads best at the head and
shoulders; below that the body covers it. Check one still per scene.

### Scene looks

`scenes[].look`: `documentary` (b&w, contrast, grain, vignette), `noir`,
`cool`, `warm`. Applied to background + person together, eased in/out over 8
frames. Captions and stage items stay in colour.

### Verifying stage items

`StagePlayground` renders items alone over a frame of the speaker — use it
while building a component or tuning props:

```bash
npx remotion still StagePlayground out.png --frame=60 --gl=angle \
  --props='{"items":[{"kind":"3d","component":"bars","start":0,"end":6,"props":{…}}]}'
```

**Any render with a `3d` item needs `--gl=angle`** (stills and the final
render), or the canvas comes out empty.

### Motion loops (`src/loops`, kind `loop`)

76 seamless 12 s canvas loops, recoloured from the edit's accent (the same
`captions.accent ?? hook.accent` the stage reads). Each is a pure function of
time whose every motion divides 12 s, so a loop on screen longer than 12 s
repeats without a seam. Free: no generation, no credits.

**Backgrounds** (full bleed; behind the speaker, behind the hook, or a cutaway):

| Family | Use it for | ids |
|---|---|---|
| depth | speed, entering a world, "o futuro", tech | `perspectiveFloor` `gridTunnel` `waveRidges` `dotTunnel` `infiniteZoom` `warpStars` `isometricCubes` `gyroRings` |
| lines | flow, data, signal, calm texture | `speedLines` `sineStack` `lineBurst` `flowLines` `stripeTwist` `moire` `scanBars` `contours` |
| dots | print/halftone, growth, scanning, code | `halftoneWave` `halftoneBloom` `dotRipple` `phyllotaxis` `polkaDrift` `dotSweep` `pixelRain` `orbitDots` |
| shapes | playful, design, "ideias", celebration | `bauhausGrid` `truchetFlow` `circlePop` `floatingShapes` `kaleidoscope` `shapeTunnel` `confettiFall` `pinwheels` |
| minimal | under text: a headline, a number, a quote | `breathingCircle` `splitPanels` `arcRotation` `slidingStripes` `nestedSquares` `softOrbs` `singleWave` `quarterTurns` |

**Shape animations** (one subject on a transparent canvas; an accent on a beat):

| Family | Use it for | ids |
|---|---|---|
| morph | change, transformation, "antes → depois" | `circleToSquare` `shapeCycle` `blobMorph` `splitMerge` `paperFold` `starMorph` `cornerTwist` `flipTiles` |
| bounce | a light, physical beat; "pronto", "simples" | `bounceDrop` `squashStretch` `elasticPop` `newtonsCradle` `jellyWobble` `spinSnap` `slideThrough` `heartbeat` |
| burst | a reveal, a win, an impact word | `confettiBurst` `shapeExplosion` `firework` `bubblePop` `shockwave` `radialFan` `particleOrbit` `spiralOut` |
| rhythm | a sequence, steps, waiting, music | `dominoFall` `waveDots` `gridCascade` `equalizer` `shapeParade` `stackUp` `stairHop` `loaderDots` |
| draw | a path, a process, "infinito" | `squiggleDraw` `spirograph` `pathFollow` `infinityDraw` |

Hand-drawn circle / arrow / underline marks are `doodleBoil` (`effects[]`), and a
check mark is the checklist graphics: they are not duplicated here.

`LoopSpec` (every entry point takes it): `tone` `dark` (default: near-black,
accent motif) · `accent` (accent field, ink motif) · `light` (paper, ink motif,
accent second); `palette` {bg, fg, fg2, mid…} to override colours; `speed` (1;
0.5 still loops, at 24 s); `offset` (s); `blur` (motion-blur sub-frames, 1 =
off, 4–8 for fast loops, render cost × n); `opacity`; `dim` (0–1 veil of the
tone's bg, for text on top); `backdrop` (shape loops: paint the tone's bg).
When a loop loses contrast in one tone, change the tone, never add a colour.

```jsonc
// 1. behind the speaker (needs the matte, like any scene bg)
"scenes": [{"start": 7.3, "end": 12.4, "bg": {"kind": "loop", "loop": "gridTunnel", "dim": 0.15}}]
// 2. behind the hook headline, from frame 0 (dim 0.3 by default). Full frame = a
//    title card that hides him; for the loop BEHIND him during the hook, use a scene bg 0 → endSec
"hook": {"enabled": true, "text": "…", "endSec": 4, "loop": {"loop": "halftoneWave", "tone": "dark"}}
// 3. cutaway in a quiet gap (front, full frame) + 4. a shape accent on a beat
"stage": [
  {"kind": "loop", "component": "warpStars", "start": 24.5, "end": 26.2, "depth": "front",
   "region": {"x": 0, "y": 0, "w": 1080, "h": 1920}, "props": {"dim": 0.25, "blur": 4}},
  {"kind": "loop", "component": "confettiBurst", "start": 40.3, "end": 42.0, "depth": "front",
   "region": {"x": 640, "y": 180, "w": 380, "h": 380}}
]
```

A stage loop enters with a 10-frame expo-out (scale 0.82 → 1 for shapes, fade
for full frame) and leaves with an 8-frame fade. Its clock starts at the item's
first frame, so a burst or a pop lands on the item's `start`: set `start` on the
word, or use `offset` to pick the phase. Direction rules (when, how many, matte
budget): `director.md` → 6.2.

Check a loop alone and its seam:

```bash
npx remotion still src/index.ts LoopBench sheet.png --frame=130 --props='{"family":"depth","cols":2}'
uv run python helpers/loop_check.py --remotion remotion --loop gridTunnel   # renders, then seam + jumps
```

## Behind-the-subject (element between person and background)

Puts an image or giant word(s) BEHIND the person. Great on medium/wide shots;
on tight close-ups anchor elements to the TOP (template already does). Needs
the matting extra: `uv sync --extra matting` (torch).

```bash
uv run python helpers/person_matte.py cut.mp4 -o remotion/public/fg_<name>.mov --start <s> --duration <d>
```

Then describe each window in `edit-data.json` `behind[]` (kind image/words,
matte file, start, dur, words with per-word `at` times). Gotchas the template
already encodes — do not re-learn them:
- ProRes 4444 `.mov` (libvpx silently drops alpha on some builds)
- source RGB composited with alpha, not RVM's `fgr` (halo otherwise)
- `<OffthreadVideo transparent>` or the matte renders opaque
- matte gets the same camera via `frameOffset` or the person drifts

Matte ONLY the windows you need — each file's frame 0 = its window start.

## Efeitos com matte (`effects[]` — frameBreak · orbit · pullBackReveal · vertigo · headlineWall · uiWorld · coverStory · glassType · doodleBoil · paperCut)

Four whole-picture moves (plus the three editorial ones of group 2 and the three style ones of group 3, below) in `src/Effects.tsx`, mounted after `behind[]` and
under inserts / CustomGraphics / hook / captions. One entry per window in
`edit-data.json` → `effects[]`, `type` picks the effect. No `effects` key = the
render is byte-identical to before. WHEN to use each (spoken triggers, length,
caps) is in `director.md` → "6.1 Matte effects"; this is the schema.

Common fields: `start`/`end` (seconds on the cut, like stage items — the window
is mounted at `round(start*fps)+1`, the picture's one-frame lag), optional
`sfx: [{src, at, volume?}]` (same as `stage[].sfx`; `at` absolute seconds, file in
`public/sfx/`), optional `matte` (a per-window file whose frame 0 = `start`, as
in `behind[]`; default = `matte.src`, the full-length matte). Optional `bg`
(frameBreak/pullBackReveal/vertigo): `{kind:"blur"}` (default for the framed
effects: the room itself, blurred and pulled down) · `{kind:"color", color}` ·
`{kind:"image", src}` · `{kind:"preset", preset:"studio"|"grid"|"gradient"|"space"}`.

**Matte cost.** frameBreak, orbit and vertigo redraw the speaker from the matte:
`person_matte.py` must cover the window (the full-length `fg_full.mov` does) and
`person_box.json` must exist — the head (centre, top, chin, width) is measured
from it, averaged over the window. pullBackReveal needs no matte. An effect
window redraws the picture, so no `stage[]` item, `behind[]`, insert or split
may overlap it; the hook and captions still draw on top (move a top caption out
of the way with `captions.windows[].gradientY`).

```jsonc
"effects": [
  // the speaker in a photo/phone/card; at breakAt the frame tightens under his
  // brow and he steps 6% toward the lens: head and shoulders stand outside it
  {"type": "frameBreak", "start": 19.4, "end": 23.6, "frame": "photo", "breakAt": 20.8,
   "scale": 0.78, "bg": {"kind": "blur"},
   "sfx": [{"src": "swoosh-soft.mp3", "at": 20.8, "volume": 0.2}]},

  // 2–6 logos/words on a ring at the hairline: behind the head on the back arc,
  // in front on the front arc, scale/blur/brightness by depth. Each item is
  // born on a side of the head on its own word (`at`), right/left alternating.
  // makeRoom (default true) opens the camera to 1.0× for the window.
  {"type": "orbit", "start": 4.9, "end": 8.6, "speed": 0.2, "size": 150,
   "items": [{"logo": "brand/chatgpt.png", "at": 5.1},
             {"logo": "brand/claude-simbolo.png", "at": 5.5},
             {"text": "Gemini", "at": 5.9}]},

  // punch to fromScale on the first frame, then pull back (24f, expo out) so
  // the cut lands in a phone / on a 3×3 wall / under a big title; exit "return"
  // eases back to the plain framing in the last 12f, "cut" leaves it to the cut
  {"type": "pullBackReveal", "start": 61.1, "end": 64.9, "to": "phone",
   "title": "Tudo começa no manual", "fromScale": 1.12, "pullFrames": 24, "exit": "return"},
  {"type": "pullBackReveal", "start": 61.1, "end": 64.9, "to": "wall",
   "tiles": ["broll/a.jpg", "broll/b.jpg"]},   // 8 tiles; missing ones = other moments of the cut
  {"type": "pullBackReveal", "start": 19.4, "end": 23.6, "to": "title", "title": "O quadro maior"},

  // dolly zoom: punch the whole shot to 1/amount, then only the ROOM eases
  // back to 1× while the speaker (matte) holds — he stays, the world shrinks
  {"type": "vertigo", "start": 42.7, "end": 45.4, "amount": 0.76, "exit": "return",
   "sfx": [{"src": "riser.mp3", "at": 42.7, "volume": 0.15}]}
]
```

Field notes:
- **frameBreak** `frame`: `photo` (white print border) · `phone` (black bezel +
  island — the head breaks over the island) · `card` (glass edge). `breakAt`
  default = 35% into the window; entry 14f expo-out (the picture shrinks into the
  frame about the face), break = spring (damping 20), exit 12f in-out back to
  full frame. Below the frame's bottom edge the body is cut at that edge.
- **orbit** `radius` × head width (default 0.85, capped so no item leaves the
  frame), `tilt` = ry/rx (default 0.26), `speed` rev/s (default 0.2 ≈ one turn
  per 5s). Logos sit untouched on a white plate (Brand logos rule below); `text`
  items are dark pills. The front arc crosses the hairline/forehead, never the
  eyes or mouth. Exit: last ~10f, items drift out and fade (staggered 2f).
- **pullBackReveal** `to: "title"` needs `title`; `phone` takes an optional
  `title` above the phone. Wall tiles are dimmed so the live centre tile (accent
  outline) reads first.
- **vertigo** limitation: the original room still contains the speaker, so with
  the default plate the room may only SHRINK relative to him (`amount` clamped to
  0.70–0.92) — implemented as a punch-in on the first frame (like a zoom cut)
  followed by the room easing back, so nothing below 1× is ever drawn (no edge,
  no ghost). A clean `bg` (image/preset/color) scales 1 → `amount` either way
  (default 1.3) with the speaker at the normal framing. The matte edge carries a
  few px of the original room, invisible on the plate (same room), possibly a
  faint fringe on a contrasting `bg` — check one still.

Verify like stage items: stills across the window (entry, peak, exit) and a
short mp4 of the window (`npx remotion render Reels out.mp4 --frames=a-b`).

### Grupo 2 — editorial de IA/tech (`headlineWall` · `uiWorld` · `coverStory`)

Three more `type`s in the same `effects[]` array, same common fields (`start`,
`end`, `sfx`, `matte`) and same mount. They need the full-length matte and
`person_box.json` like frameBreak. Shared behaviour:

- **makeRoom.** All three open the camera to 1.0× for the window (`makeRoom`,
  default true, eased 8f like `orbit`). The room round the head is what they
  are built on.
- **Captions leave the top band.** The `gradiente` caption treats these windows
  like the hook: its blocks go to the bottom band (`GradientCaptions` →
  `TOP_TAKEN`). The other styles already sit at the bottom. Each effect keeps
  its essential text OUT of that band (≈ y 1280–1520 on a 1080×1920 canvas).
- **Matte choke.** Where the speaker is composited over a NEW background (the
  wall, the product canvas), the matte's soft edge carries a few px of the
  original room, which reads as a light halo on the hair. An SVG
  `feComponentTransfer` filter chokes the alpha (a < ~0.35 drops out). The
  cover sits over the real room, so it does not need the choke.
- **Fonts** come from the template set only (`director.md` 4.2): Libre
  Baskerville for headlines (press), Playfair Display 900 for the masthead,
  Inter for labels and body, JetBrains Mono for prompts, code and dates,
  Poppins for the cover lead.

```jsonc
"effects": [
  // a wall of press clippings: 3 tilted columns, larger than the canvas,
  // drifting at different speeds. The cards cascade in (row by row, ≤ 15f).
  // On highlightAt the punch headline lands IN FRONT with an accent marker
  // sweep and the wall dims. Default home of that card = the band ABOVE the
  // head (bottom edge grazing the hair), clear of the caption band.
  {"type": "headlineWall", "start": 19.4, "end": 24.9, "mode": "behind",
   "highlight": 0, "highlightAt": 20.3,
   "headlines": [
     {"text": "Empresas adotam IA sem nenhuma regra de uso", "source": "Radar Negócios", "date": "12/09"},
     {"text": "Novo modelo promete agentes que trabalham sozinhos", "source": "Pulso Tech", "date": "03/10"},
     {"text": "Funcionários colam dados sigilosos no chat", "source": "Diário Digital", "date": "28/09"},
     {"text": "Ferramentas de IA dobram em um ano nas PMEs", "source": "Mercado Hoje", "date": "15/08"},
     {"text": "Sem padrão, cada equipe usa a IA de um jeito", "source": "Gestão & Co", "date": "21/09"}],
   "sfx": [{"src": "swoosh-soft.mp3", "at": 19.4, "volume": 0.15},
           {"src": "impact.mp3", "at": 20.3, "volume": 0.12}]},
  // "full": hard cut to the wall alone (highlight centred), then at returnAt the
  // speaker cuts back in front of it and the highlight eases to its home
  {"type": "headlineWall", "start": 19.4, "end": 24.9, "mode": "full", "returnAt": 22.3,
   "highlight": 0, "highlightAt": 20.3, "headlines": [ /* … */ ]},

  // the speaker steps back (speakerScale, about the bottom centre) into a dark
  // product canvas; panels float at two depths with parallax and a slow
  // camera drift. back = under the matte, front = over him. Each panel plays
  // its own micro-motion: prompt types, code runs line by line, the AI answer
  // streams by word after a typing indicator.
  {"type": "uiWorld", "start": 40.0, "end": 45.45, "speakerScale": 0.84,
   "panels": [
     {"kind": "code", "title": "manual-ia.md", "depth": "back", "side": "left", "at": 40.1,
      "lines": ["› carregar manual", "✓ 12 regras ativas", "✓ aprovação humana"]},
     {"kind": "card", "title": "Manual de operação", "depth": "back", "side": "right", "at": 40.6,
      "lines": ["Só dados aprovados", "Recomendar, não decidir"]},
     {"kind": "prompt", "text": "Posso enviar o contrato do cliente?", "depth": "front",
      "side": "center", "at": 41.2, "until": 42.8},
     {"kind": "chat", "from": "ai", "text": "Não. Dado confidencial precisa de aprovação humana.",
      "depth": "front", "side": "center", "at": 42.9}],
   "sfx": [{"src": "whoosh.mp3", "at": 40.0, "volume": 0.12}]},

  // a magazine cover over the live speaker. Masthead = one word fitted to the
  // width, BEHIND the head (the head top crosses the letters ~60% down). At
  // start 0 the window starts ON frame 0 and the masthead, issue line and lead
  // line are already up: the first frame is the cover.
  {"type": "coverStory", "start": 0, "end": 3.6, "masthead": "Manual",
   "kicker": "Edição especial", "date": "Out 2026 · Nº 07",
   "lines": ["ChatGPT sem padrão não é operação", "O manual que a sua IA precisa ter",
             "Grátis: o prompt que monta o seu"],
   "barcode": true}
]
```

Field notes:
- **headlineWall** `headlines` 4–9 (`text`, `source`, optional `logo` = a
  library file shown untouched at 34px beside the outlet, optional `date`).
  The wall cycles them across 3×7 slots, so 5+ reads as "everyone is talking"
  without the repeats showing. Every third card is the dark variant. `mode`:
  `behind` (default: the wall fades up behind him in 10f) · `full` (hard cut
  to the wall; `returnAt` default 55%). `highlight` = index; `highlightAt`
  default 40%; `highlightY` (0–1) overrides the above-the-head home. Wall
  drift: columns at 14/19/24 px/s, the middle one against the others, + a
  1.0→1.06 push. Exit: last 10–12f, the highlight drops out and the wall fades
  back to the room (`exit: "cut"` = it ends with the window).
  **Real headlines only, with the real outlet and date.** A clipping that
  looks like press but was invented is a fabricated quote. If the video cites
  news, the director takes the actual headlines (the transcript's or the
  user's links). The fictional outlets above are schema examples.
- **uiWorld** `panels` 2–6. `kind`: `chat` (`from: "user"` = right-hand pill,
  `"ai"` = answer card with avatar and `title`, default "Assistente") ·
  `prompt` (types at 1.4 chars/f, the send button fills with the accent when
  done; `placeholder`) · `card` (`title` eyebrow + `lines` checklist, ticks on
  4f stagger) · `code` (`title` = filename, `lines` typed at 2.2 chars/f, 9f
  apart; a line starting with `›`/`$` is a command (accent glyph), `✓` = ok
  green) · `status` (a live pill). `depth` `back` (default) | `front`; `side`
  `left`/`right`/`center` (default: back alternating, front centred); `y` 0–1
  centre; `at`; `until` hands a slot over (the front layer has ONE default
  slot, see Layout below, so a prompt gives way to its answer). Default back slots
  stack from y 0.105 in steps of 0.135: the band above the head after the step
  back.
  **Layout (readability pass).** Panel copy is set at phone sizes
  (`director.md` 4.1): code lines and prompts JetBrains Mono 40px, card lines
  Inter 600 42px, chat/answer Inter 500 44px, status 40px, eyebrows/names 32px,
  filenames 28px; widths chat 820 · prompt 860 · code 720 · card 620. The ONE
  front slot sits in the band ABOVE the head, centred, its bottom edge resting
  on the hair (head top after the step back, measured from person_box) — never
  over the chin, never in the caption band (y ≈ 1280–1520). While a front panel
  is up, the back layer recedes (scale 0.95, blur 5px, brightness 0.5): the one
  thing to read is the front one, so give the back panels ≥ 1s on their own
  before the prompt lands. An explicit front `y` still wins; keep it out of the
  face and the caption band. `speakerScale` 0.7–1 (default 0.84): scaled down, the source frame's
  side edges cross the shoulders. They are feathered into the dark canvas
  with a mask, which reads as a key-lit figure. Order of motion: the world
  comes up over the unscaled room (6f) THEN he steps back (12f, expo-out). On
  exit he steps forward first, then the world fades (7f). Scaling while the
  room still shows would ghost. `bg` replaces the default canvas with any
  `FxBg`.
- **coverStory** `masthead` ONE word ≤ 8 letters (fitted with `fitText` once
  Playfair has loaded; max 420px). `color` default = accent. `lines` ≤ 3:
  `[0]` = lead (Poppins 900, 56px), the rest Inter 600 40px, with accent
  rules. They form a column on the left (`linesTop` default = 70px under the
  masthead, `linesWidth` default 370 = the strip left of the face), between
  the masthead and the caption band. `kicker` / `date` = the issue line above
  the masthead (Inter 700 26px, tracked). `barcode` true or 13 digits (right,
  decorative). Static paper grain (SVG turbulence, overlay 10%) + soft
  top/left scrims. Not at start 0: masthead scales 1.03→1 and lines stagger
  in (12f expo-out, 4f apart). Exit 10f in-out. When the cover IS the hook,
  set `hook.enabled: false` (the cover replaces the hook card; the hook copy
  becomes the lead line).

Verified on the 01-10-2026 project (close shot, beige room): `cortai-effects/grupo2/`
(uiWorld re-verified after the readability pass: `cortai-effects/grupo3/uiWorld-readable.mp4`).

### Grupo 3 — estilo (`glassType` · `doodleBoil` · `paperCut`)

Three STYLE effects in the same `effects[]` array, same common fields
(`start`, `end`, `sfx`, `matte`) and mount. They change how a beat LOOKS, not
what it shows. `director.md` §6.1 says which one is an accent and which one can
carry a whole video.

- **Captions leave the top band** in all three windows (`GradientCaptions` →
  `TOP_TAKEN`), like group 2: the glass word, the stickers and the doodles
  round the head own it. An explicit `captions.windows[].gradientY` still wins,
  so keep those windows free of one.
- **makeRoom** (camera to 1.0×, 8f): `glassType` and `paperCut` (default true).
  `doodleBoil` keeps the camera: marks are drawn where the head IS.
- **Matte:** `glassType` behind and `paperCut` need the full-length matte +
  `person_box.json`. `doodleBoil` needs only person_box (anchors). A glassType
  in front needs no matte.
- **Hand-drawn font:** the doodle word uses Caveat 700 (`@remotion/google-fonts/
  Caveat`) — the one font outside the template set, and only for that.

```jsonc
"effects": [
  // ONE word in frosted glass. Inside the letters: the live picture magnified
  // 1.35× about a point under the word (the hair and shelf bend into the
  // glass), blurred 6px; frost tint, a window reflection band, specular glints
  // on the rim, dark lower / bright upper inner lips, a hairline edge and ONE
  // light sweep as it lands. Fitted to the width (≤ 280px), Poppins 900.
  {"type": "glassType", "start": 22.95, "end": 24.8, "text": "manual",
   "depth": "behind", "backing": "soft",
   "sfx": [{"src": "swoosh-soft.mp3", "at": 22.95, "volume": 0.14}]},

  // hand-drawn marks, drawn on then boiling on twos (a 3-drawing cycle)
  {"type": "doodleBoil", "start": 19.4, "end": 24.8,
   "marks": [
     {"kind": "circle", "at": 19.55, "until": 21.3},          // round the face
     {"kind": "arrow", "at": 21.4, "until": 22.8},            // at the head, from the side
     {"kind": "word", "text": "o segredo", "at": 22.9},       // above the head
     {"kind": "star", "at": 23.4}],
   "sfx": [{"src": "caption-scratch.mp3", "at": 19.55, "volume": 0.12}]},

  // collage: kraft paper, a torn accent band behind the head, the speaker cut
  // out with a white paper margin; stickers land in stop-motion on their words
  {"type": "paperCut", "start": 61.1, "end": 67.0, "paper": "kraft",
   "stickers": [{"text": "Usar IA", "at": 62.2},
                {"text": "Mais resultado", "at": 63.7},
                {"text": "Com controle", "at": 65.8}],
   "sfx": [{"src": "ui-pop.mp3", "at": 62.2, "volume": 0.16},
           {"src": "ui-pop.mp3", "at": 63.7, "volume": 0.16},
           {"src": "ui-pop.mp3", "at": 65.8, "volume": 0.16}]}
]
```

Field notes:
- **glassType** `text` ONE word (two short ones at most), ≤ 12 letters, spelled
  as spoken. `depth`: `behind` (default — the hairline crosses the lower half of
  the letters, the matte on top, choked) · `front` (the same band, the glass
  OVER the hair: it refracts it; no matte needed). Both defaults live in the
  band at the hairline: on a close shot there is no chest band clear of the
  face and the captions. `y` (0–1, the letters' centre) overrides it; for a
  chest position the descenders reach 0.58em below the centre — keep them above
  y ≈ 1200. `size` cap (default 280). `tint` colours the frost (default
  neutral; the accent for coloured glass). `frost` blur px (default 6 — sharper
  = more literal refraction, softer = more frosted). `backing: "soft"` (default)
  = a soft dark pool under the word so it holds on a bright wall; `none` on a
  dark room. Entry 14f expo-out: it de-fogs (blur +26 → frost), rises 22px,
  1.035 → 1; the sweep runs f 5–27 in-out. Exit 8f, ease-in, rising 14px. At
  start 0 it is already up (frame 0 = cover).
- **doodleBoil** `marks` 1–4, drawn in array order on top of everything but
  hook and captions. `kind`: `circle` (an overshooting loop round the face) ·
  `arrow` (curved shaft + two-stroke head; `x/y`/anchor = the TIP, `dir` = the
  direction it travels, `bend`) · `underline` (with an end flick) · `star` ·
  `bracket` (a `}` opening toward the head; `side`) · `word` (Caveat 700,
  `w` = font px, default 128). `anchor` (from person_box, averaged over the
  mark's life): `face` · `aboveHead` · `leftOfHead` · `rightOfHead` · `chin` ·
  `chest`; defaults per kind (circle → face, arrow/bracket → rightOfHead,
  underline → chin, star/word → aboveHead, a lone star shifted off the side of
  the head). `x`/`y` (0–1) override, `dx`/`dy` nudge, `w`/`h`/`rotate`.
  An arrow's tail is kept on the canvas: from a side it comes in diagonally from
  above, steeper until it fits, then shorter (≥ 150px), then the tip slides in.
  Positions are clamped to x 70…1010, y ≥ 200 (the platform's top UI).
  Timing: the draw runs on the boil clock (default `boil: 2` = on twos;
  circle 12f, arrow 11f, underline 8f, star 13f, bracket 10f, word 14f,
  `bezier(0.25,0.6,0.3,1)`), the boil re-draws every `boil` frames from a cycle
  of 3 drawings (points jittered ±0.22×stroke, ink edge re-roughened by an SVG
  displacement re-seeded per drawing). Erase: 6f, the line retracts from its
  start (the word wipes off left → right). `color` per mark or per effect
  (default accent), `stroke` (default 11px). Stepped timing is intentional:
  never smooth it.
- **paperCut** `paper`: `kraft` (default) · `cream` · `color` (+ `color`,
  default accent). Fixed fibre/mottle/grain texture and a top light. `strips`:
  torn bands BEHIND him (`y` centre 0–1, `h` default 0.17, `angle` default −4,
  `color`; default one accent band at head height, a white one on colour paper;
  `false` = none) — torn edges with the white paper core showing, a warm drop
  shadow, a paper tooth over them. The speaker: matte → choke → dilated by
  `border` px (default 14) in paper white, roughened like a scissor cut,
  12px warm shadow; scaled to `speakerScale` (default 0.86, about the bottom
  centre) and tilted `tilt` (default −1.2°). Scaled down, the source frame's
  side edges cross the shoulders: there the white margin runs straight, like a
  cut photo — intended. `stickers` 0–4: `text` (≤ 18 chars, Poppins 900 60px)
  or `logo` (library file, 110px, untouched), white scissor-cut labels with
  masking tape on every other one (`tape`), default positions zig-zag down the
  band above the head (`x`/`y` override), rotation ±2.5–5°.
  **Stop-motion:** everything in the window moves on a 12fps clock — springs
  sampled on the step (speaker in over ~4 steps, the strip slides in, each
  sticker drops from 1.22× and +14° to its place), and every step nudges each
  piece a hair (± 0.45° / ± 1.5px, the speaker ± 0.18° / ± 1px). The voice and
  the face play at 30fps. A sticker is picked up (1.06×, bigger shadow) one
  step before it leaves. Exit `return` (default): stickers leave 10f before the
  end, the speaker steps back to full frame over the last 10f, then the room
  cuts back; `cut` leaves it to the cut.

Verified on the 01-10-2026 project (close shot, beige room):
`cortai-effects/grupo3/` (one mp4 per effect, contact sheets in `stills/`, the
edit-data of each test in `edit-data/`). Default-off checked: with no
`effects` / no `kind: "mask"` the frames are byte-identical to HEAD.

## Illustrative images

Pexels for generic concepts (key: `PEXELS_API_KEY`). For brands/people/specific
things, **Wikimedia Commons first** (`wikimedia_images.py` — no key, clean
licensing, prints license+author), then `google_images.py` (needs
`GOOGLE_API_KEY`+`GOOGLE_CSE_ID`, mind rights — pass `--rights cc`, flag
licensing to the user for logos/celebrities). Keep photographer credits.

**The user's own material comes first.** Assets from the Fase-2 **"Mídia da
edição"** card (`<project>/assets/`, role `use`) are the user saying "use this
here": prefer them over any search for the same subject. Show a video asset
with the stage `mediaPanel` component (behind the speaker, muted, with
`credit`), or as a scene background / split-screen insert. Role `ref` assets
are never placed — they inform the look. See SKILL.md → "Footage vs.
supporting material".

### Brand logos: library first, never altered

A logo is a registered mark. On screen it appears **exactly as the brand
publishes it**. You may scale it (keeping the aspect ratio), set it on a plain
neutral plate or card when contrast demands, and animate its position,
opacity or scale. You may never recolor, redraw, trace, re-typeset, crop it
into another shape, stretch it, add effects inside it or "clean it up". A
recreated logo is always wrong, even when it looks close.

For every brand the video names (hook card logo, split-screen art, inserts):

1. **Local library:** `uv run python helpers/brand_library.py find "<brand>"`.
   Exit 0 prints the file path. Copy that file into `remotion/public/brand/` and
   use it untouched. It is a normalized exact match on name, slug or alias,
   deliberately not fuzzy: the wrong company's mark is worse than a search.
   Try the spelling the transcript used and the official name.
2. **This edit's media** (`<edit>/media/`), if the user dropped the logo there.
3. **Not found?** Keep doing what the skill always did: find the **official**
   logo. Use the brand's press or media kit first, then Wikimedia Commons (the
   SVG, `wikimedia_images.py`), and only then other sources, with the license
   flagged to the user. Prefer SVG or a transparent PNG. Then **archive it** so
   the next edit skips the search:
   `brand_library.py add <file> --name "<Brand>" --aliases "<variants>" --source <url> --license "<terms>"`.
   Archive only a logo you are confident is official. A guess stays out of the
   library.

**Mascots and symbols** (`kind: "mascote"`, e.g. the Claude spark, the
DeepSeek whale, Tux, the Android robot): `brand_library.py find "<brand>"
--kind mascote`. They obey the same rule: shown as published, never redrawn,
recolored or "animated into a character". They suit playful beats (a mascot
popping in when the brand is named, a symbol as the anchor of a split-screen
card); the wordmark suits a serious claim. Pick by the tone of the sentence.

The library lives in `<skill>/library/logos/`. It belongs to the user: git
ignores it and the installer preserves it across updates. The **Marcas** shelf
in the preview shows it on a light checker, so the mark is seen as stored.

## Soundtrack (part of the Fase-2 delivery)

The soundtrack is generated **locally and for free** with **ACE-Step 1.5**
(<https://github.com/ace-step/ACE-Step-1.5>). It is MIT-licensed, code and
weights, so the output can be used commercially. It needs no account, no key
and no credits, and runs on Apple Silicon (MLX), NVIDIA, AMD and Intel.
`helpers/music_local.py` drives it. The engine lives outside the skill in its
own uv environment (`$CORTAI_MUSIC_DIR`, default `~/.cache/cortai/ACE-Step-1.5`),
because its torch pin differs from WhisperX's.

### Soundtrack is part of the Fase-2 delivery (when `musicAI` is picked)

It is not a later phase the user has to ask for again. Picked on the Estilo tab
means it is IN the `final.mp4` you deliver at the end of Fase 2. This rule
exists because an edit once shipped silent: the music provider was only checked
after the render, and it failed.

1. **At the gate, in the same reply that acknowledges the picks:** run
   `uv run python helpers/music_local.py --check`. `watch_edits.py` already
   says whether the engine is installed. If it is not, start
   `music_local.py --setup` **in the background now**. The first time it clones
   the engine and downloads ~10 GB of models, and it runs while Fase 2 is being
   built. Tell the user in one line that the first use downloads the model.
2. **Write the vibe from the cut transcript, then generate the track IN PARALLEL
   with the Remotion render** (background). Use `--duration` = the edit's length
   + ~2s, and fix a `--seed` so a take the user liked can be reproduced.
3. **Mix it in the delivery mux** (recipes below): the voice source is
   `cut.mp4` or Remotion's own audio (see "Keeping Remotion's audio"), with
   `trilha.mp3` at `volume=0.0445`, a 0.4s fade-in and a 1.5s fade-out. Then
   loudnorm. The music never needs a Remotion re-render; `soundtrack.enabled`
   only matters for plain `remotion render` previews.
4. **Generation failed?** (no disk space, no network on the first download, an
   old Intel Mac without a usable GPU.) Deliver `final_sem_trilha.mp4`, say
   what failed in one line, and offer a local mp3. Never name a silent file
   `final.mp4` when `musicAI` was picked. Once the track exists, only the mux
   runs again, which takes seconds.

Without `musicAI`, ask: **AI-generated** (local, free) or **local file** (copy to
`public/trilha.mp3`). A local mp3 from the user goes through the same mux.

**Writing the vibe: derive it from the video's context, and ask for MUSIC, not
a texture.** Read the cut transcript: what are the topic, the energy and the
emotional arc? Then describe a real **composed instrumental piece**: name a
**genre + key instruments + tempo + mood**. Match the content: a hype tech/AI
reel wants modern electronic with a clear synth melody, a calm tutorial wants
warm lo-fi keys, a luxury or story piece wants cinematic strings. **Avoid
texture words** ("bed", bare "beat", "sound design", "drones", "risers"), which
pull the model toward ambience. `music_local.py` already frames the vibe as an
instrumental with melody and rhythm that sits under a voice (`--raw` skips the
framing), but the vibe you pass still has to read as music.
```bash
uv run python helpers/music_local.py "modern electronic, catchy synth melody, warm analog bass, crisp light drums, bright and motivational" \
  -o remotion/public/trilha.mp3 --duration 72 --bpm 110 --seed 42
```
For a plain `remotion render` preview, flip `soundtrack.enabled: true` in edit-data.json. **Volume:** start at
`0.0445`. This is the approved reference level: **−15 dB** from the former
`0.25` default (`0.25 × 10^(−15/20) ≈ 0.0445`). Confirm by listening, not just
by the meter, and only deviate when the source voice or composition clearly
demands it. The delivery mixes it in ffmpeg. Finish with the mandatory loudnorm:

**Take the PICTURE from Remotion and the AUDIO from `cut.mp4`.** Remotion's own
audio track drifts against the source — measured on a 95s edit: the voice is
+90ms late by 8s and +660ms by 78s, i.e. it slides progressively out of lip sync,
unnoticeable at the start and obvious by the end. Its audio track also comes out
~0.7s longer than its video. So never re-encode Remotion's audio; re-mux the
approved master instead and mix the soundtrack here:

**Remotion's picture is BT.601 full-range and mis-tagged — never `-c:v copy` it, and
fix it at the SOURCE of the render too.** With Remotion's default JPEG frames and
default colour space the output is `yuvj420p`, `color_range=pc`,
`color_primaries=bt470bg` (PAL!), i.e. **BT.601 matrix, full range**. Copying the
stream ships all of that, and the obvious mux repair is worse than it looks:
`scale=in_range=full:out_range=limited` fixes only the RANGE, then bt709 tags are
stamped on data that is still BT.601 — measured on a real delivery: V +0.3,
saturation +0.2, the picture warmer and brighter than the cut the user approved —
the error lives in the matrix, which a range conversion cannot touch.
The template's `remotion.config.ts` therefore renders `Config.setVideoImageFormat('png')`
+ `Config.setColorSpace('bt709')`; an edit created from an older template must add
those two lines before rendering. With them the frames are already BT.709, so the
mux needs no range or matrix conversion at all — only the tags, and `setparams` is
what makes them stick: the bare `-color_primaries` / `-color_trc` output flags
silently leave both `unknown` here. `lutyuv=y=val+1` compensates the ~1.3 Y that the
Chrome-render → x264 round trip measurably loses (without it the final sits ~1 Y
under `cut.mp4` on a no-overlay frame).

```bash
VD=$(ffprobe -v error -select_streams v:0 -show_entries stream=duration -of default=nw=1:nk=1 out/render.mp4)
FADE=$(python3 -c "print(f'{$VD-1.5:.3f}')")
ffmpeg -y -i out/render.mp4 -i ../cut.mp4 -i public/trilha.mp3 \
  -filter_complex "[0:v]lutyuv=y=val+1,format=yuv420p,\
setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv[vid];\
                   [1:a]anull[v];\
                   [2:a]volume=0.0445,${DUCK},afade=t=in:st=0:d=0.4,afade=t=out:st=$FADE:d=1.5[m];\
                   [v][m]amix=inputs=2:duration=first:normalize=0[mix];\
                   [mix]loudnorm=I=-14:TP=-2:LRA=11[out]" \
  -map "[vid]" -map "[out]" -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -c:a aac -b:a 192k -ar 48000 -t "$VD" -movflags +faststart ../final.mp4
```

**Verify the delivery carries the same tags as the cut** — `bt709 / bt709 / bt709 /
tv`, exactly what left Phase 1:
```bash
ffprobe -v error -select_streams v:0 \
  -show_entries stream=color_space,color_primaries,color_transfer,color_range \
  -of default=nw=1 ../final.mp4
```

**And verify the PICTURE, not just the tags** — tags can read perfectly on BT.601
data. On a frame with no overlay (before the hook ends / a graphic arrives; the
head of the video is usually clean), the final must match the approved cut within
~1 Y and ~0.3 chroma:
```bash
T=2.0   # a no-overlay moment
for f in ../cut.mp4 ../final.mp4; do
  ffmpeg -v error -ss $T -i "$f" -frames:v 1 -vf "signalstats,metadata=print:file=-" -f null - \
    | grep -E "lavfi.signalstats.(YAVG|UAVG|VAVG)" | head -3
done
```
Compare YAVG / UAVG / VAVG of the two: a gap above ~1 on Y or ~0.3 on U/V means a
second colour interpretation is still alive (old `remotion.config.ts`, a range-only
`scale`, a `-c:v copy`). Fix the cause, do not nudge the numbers.

**Keeping Remotion's audio is sometimes the right call — measure, don't assume.**
The re-mux above exists because Remotion's audio drifts, and on a 95s edit it does
(+660ms by 78s). But the `stacked` caption bakes a click on nearly every word plus
the flash clicks, and the re-mux throws all of that away — reconstructing ~20 SFX
by hand from the cue file is guesswork. Correlate first with `helpers/audio_offset.py out/render.mp4 ../cut.mp4` (15s
windows at the head, middle and tail, a bounded lag search, and a verdict): if the offset is CONSTANT across start/middle/end there is
no drift, and Remotion's own audio keeps the SFX with the sync intact. Measured: +42.6ms at the head, middle and tail of a 90s edit, and +42.7ms on a
7.6s one. That constant is Remotion's audio arriving LATE against its own picture
(the picture itself has no lag, see VIDEO_LAG), so Remotion's audio is kept only
after trimming that offset off its head (`atrim=start=$OFF`, recipe below): shipped
untrimmed it puts the voice 1.3 frames behind the lips. Say which path you used and why.

No delay on `cut.mp4`'s audio: the render's picture sits on cut.mp4's own
timeline (VIDEO_LAG 0), so the voice goes in as it is. The old `adelay=33` assumed a
one-frame picture lag that Remotion 4.0.482 no longer has; it put the voice a frame
late. `-t "$VD"` keeps the audio from outliving the video. **Verify** with
`helpers/audio_offset.py ../final.mp4 ../cut.mp4`: the offset must read ≈0 ms
(±5) at head, middle and tail. Use 15s windows: short windows lock onto the wrong syllable and report
a drift that is not there. Drop this re-mux ONLY if Phase 2 baked SFX into the
audio (stacked captions' click/scratch), and then verify sync by hand.

**Remotion audio + soundtrack** (stacked captions / flash SFX kept, offset measured
constant). Apply the same range fix on the picture as above; the trilha rides under
Remotion's mix, with Remotion's own audio lead trimmed (measured, never assumed):

```bash
OFF=$(uv run --directory <skill> python helpers/audio_offset.py out/render.mp4 ../cut.mp4 | awk '/^middle/{printf "%.4f", $2/1000}')
VD=$(ffprobe -v error -select_streams v:0 -show_entries stream=duration -of default=nw=1:nk=1 out/render.mp4)
FADE=$(python3 -c "print(f'{$VD-1.5:.3f}')")
ffmpeg -y -i out/render.mp4 -i public/trilha.mp3 \
  -filter_complex "[0:v]lutyuv=y=val+1,format=yuv420p,\
setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv[vid];\
                   [0:a]atrim=start=${OFF},asetpts=PTS-STARTPTS,apad[ra];\
                   [1:a]volume=0.0445,${DUCK},afade=t=in:st=0:d=0.4,afade=t=out:st=$FADE:d=1.5[m];\
                   [ra][m]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-2:LRA=11[out]" \
  -map "[vid]" -map "[out]" -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -c:a aac -b:a 192k -ar 48000 -t "$VD" -movflags +faststart ../final.mp4
```

The picture chain is the same as in the main recipe, `lutyuv=y=val+1` included:
the render's pixels are already BT.709 (its tags may still read `unknown`, and
`setparams` is what writes them), and the +1 is for the luma the
Chrome → x264 round trip loses, which the tags do not undo.

If the last spoken word runs past the picture (J-cut tail), crossfade the tail of
`cut.mp4`'s audio (delayed by the measured offset) onto Remotion's audio before the
amix, and hold the last frame with `tpad=stop_mode=clone`. Otherwise the final
syllable gets cut.

If the video has no soundtrack, the same shape without input 2:

```bash
ffmpeg -y -i out/render.mp4 -i ../cut.mp4 -filter_complex "[1:a]loudnorm=I=-14:TP=-2:LRA=11[out]" \
  -map 0:v -map "[out]" -c:v copy -c:a aac -b:a 192k -ar 48000 -t "$VD" -movflags +faststart ../final.mp4
```

`${DUCK}` in both recipes is the music dip around the picked peaks:
`DUCK=$(uv run python <skill>/helpers/duck_mix.py <edit> --db 8)` before the
ffmpeg call. It reads `hits`, `followCta.at`, hero words and tagged stage items
from `edit-data.json`, and prints `anull` when there are none, so the recipe
runs either way. Never leave `${DUCK}` unset: an empty filter breaks the graph.

Verify with `helpers/audio_audit.py ../final.mp4` (loudness, true peak, silent
tail, dropouts) and `max_volume ≤ -1 dB` (`-af volumedetect`). Copy to `edit/final.mp4`.
`TP=-2` in the recipes is what makes that check pass: the AAC encode that
follows `loudnorm` overshoots the limiter by up to ~0.6 dB, and `TP=-1` was
measured landing at -0.8 and -0.9 dB on two edits.

---

## The Estilo tab (between Fase 1 and Fase 2)

The cut is approved and nothing about the LOOK of Fase 2 is decided yet. **Do not
ask the style questions in chat** — set `"awaitingStyle": true` in `state.json`
and the UI opens its own tab, sitting between FASE 1 and FASE 2:

- **Tipo de edição** — `limpa` ("Limpa": no split inserts, full frame throughout —
  **the default**, and the right pick for a talking-head cut or when the user will
  place images by hand later), `split` ("Tela dividida"), `split2` ("Tela
  dividida 2").
- **Cor de destaque** — `accent`, a hex. Sits BEFORE the text styles, because it
  is what they paint with. One spectral swatch (the OS picker) plus a hex field,
  synced both ways — no preset row. Only `realce`/`misto` headlines and the
  `stacked` caption paint an accent, so the save also carries **`accentUsed`**;
  when it is `false` the picked styles have none and the colour is not an
  instruction to invent a place for one.
- **Presets** — one-click buttons under the title ("Vidro claro"). A preset only
  FILLS the individual picks below (and stays lit while they still match); every
  pick remains editable and mixable with anything else. The save carries
  `preset` only as a pointer to that preset's director rules.
- **Cards de interface** (under the accent) — `cardTheme`: `dark` (default) or
  `light` (the iOS frosted card, `glassLight`).
- **Estilo de headline** — `outline`, `card`, `realce`, `misto`, `caixa`. Always two
  lines (only `caixa` goes to three, and only for a long sentence), size fitted to
  the text (see the track reference).
- **Estilo de legenda** — three animated (`karaoke`, `stacked`/"Empilhado",
  `scatter`/"Disperso"), two block styles (`gradiente`/"Gradiente",
  `gradiente-contorno`/"Gradiente com contorno" — both paint the accent, both
  cards sit on a pale "room" so the outline and depth read) and three static
  (`simples`, `serifada`, `classica`, `minimal`/"Mínima").
- **Elementos da edição** — checkboxes: `tracking` (movimento de tracking),
  `zoomAuto` (automação de zoom in), `zoomCuts` (zoom in/out nos cortes — with a
  sub-pick `zoomMode`: "Em todo corte" / "Só na troca de bloco"), `titleCard`
  (title card, tela branca), `flashCut` (flash na transição), `musicAI` (trilha
  sonora com IA), `sfx` (efeitos sonoros — on by default), `sceneSwap`, plus a
  free-text observation field.

Saving writes `<edit>/preview_style.json` (its OWN file — a style pick and a
timeline correction are different screens at different moments, and one shared
file would clobber the other) and `watch_edits.py` notifies you with the picks,
**what was left out**, and the observation. Then: build Fase 2 from exactly those
choices, **copy them into `state.json` as `style`**, clear `awaitingStyle`, and
delete `preview_style.json`.

Writing `style` back is not bookkeeping — it is what keeps the tab open. The tab
is enabled while `awaitingStyle` OR `style` is set, so the user can return, change
a caption style or tick one more element, and save again. That save arrives with
`"rerender": true` and the watcher says **REFAÇA a Fase 2** — re-render with the
new choices, don't treat it as a first pick.

**The catalog lives in `STYLE_CATALOG` (app.js), not in a session.** A new editing
or caption style is one entry there plus its implementation in the track
reference; adding it in chat only, for one project, makes it invisible to every
other project. What is in it today is the **short-form** vocabulary (tela
dividida, karaokê/empilhado) — on a longform job the gate has nothing to offer
yet, so skip `awaitingStyle` and ask the layer questions in chat until longform
entries exist here.

---

## Preset: Vidro claro clássico (`preset: "vidro-claro"`)

The separate `vidro-claro-cinematico` preset uses `references/cinematic.md`.
Do not apply the classic voice-only/card-only rules to that preset or an explicit
cinematic revision. User changes to music/SFX/colour override classic defaults.

The "voz + cards leves" reference look:
a single-camera talking head where ALL the rhythm comes from light interface
cards. The preset's picks: `limpa` · headline `caixa` · captions `minimal` ·
`cardTheme: "light"` · `zoomCuts` with `zoomMode: "beats"` · `titleCard` on ·
tracking / zoomAuto / flashCut / musicAI / sfx OFF. Each of those exists on its
own; mixed with other picks, apply only the rules of the pieces that were picked.

```json
"cardTheme": "light", "sfx": false,
"camera": {"enabled": true, "zooms": [1.0, 1.22], "pushIn": 0, "targetX": 0.5, "targetY": 0.4,
           "zoomCutsMode": "beats", "beatCuts": [12.0, 21.07, 38.4]},
"hook": {"enabled": true, "endSec": 3.9, "style": "caixa",
         "text": "Pare de digitar no ChatGPT: essas 3 formas são mais fáceis", "keywords": ["3 formas"]},
"captions": {…, "style": "minimal"},
"stage": [
  {"kind": "ui", "component": "titleCard", "start": 9.0, "end": 11.8,
   "props": {"text": "3 formas\nde usar\na voz", "sub": "Comece hoje.",
             "words": [{"t": "3", "at": 9.05}, {"t": "formas", "at": 9.12}]}},
  {"kind": "ui", "component": "glassLight", "start": 21.07, "end": 24.5,
   "props": {"number": "01", "eyebrow": "Forma 1 de 3", "title": "Fale, em vez de digitar",
             "sub": "Sua voz vira texto."}},
  {"kind": "ui", "component": "glassLight", "start": 31.2, "end": 35.0,
   "props": {"title": "Da fala ao texto", "icon": "brand/wispr.png", "wave": true,
             "link": {"text": "wisprflow.ai", "at": 31.6}}}
]
```

Director rules (the edit is the cards — get these right and the rest follows):

- **One card per IDEA, not per noun.** A card lands when a new idea starts and
  stays while it is being explained (2–6s). ~One every 5–8s; long stretches of
  plain talking head between them are part of the look.
- **Cards carry structure.** The eyebrow says where we are in the script —
  "FORMA 1 DE 3", "NO SEU DIA A DIA", "ANTES DE NEGOCIAR" — and the item that
  opens each numbered part gets the big `number` ("01"). Title = the idea in ≤5
  words; `sub` = one short grey line.
- **Slots follow the speech, on their own `at`:** `wave` when she talks about the
  voice; `chips` for a list said aloud (`arrows` + `activeAt` for a sequence that
  ends on the one that matters); `lines` for a role-played prompt, one line per
  question as it is SPOKEN; `input` to show a prompt being typed; `ring` on the
  word "aqui" pointing at an icon; `link` on "o link está aqui". App icons come
  from the brand library and are never recoloured.
- **Swap = out, 3–6 frame gap, in.** End card A, start card B 3–6 frames later
  (the 6-frame fade-out + gap reads as a breath). Never cross-dissolve two cards.
- **Captions hide under cards** — automatic with `minimal`; with any other
  caption style the director must keep them apart by hand.
- **ONE title card at most**, at the promise ("3 formas de usar a voz"): 2.5–3s
  item, `words[].at` on the spoken words so the reveal follows her. Not at a
  transition, not twice.
- **Punch-in only where the block changes** (`beatCuts` = the cuts where the EDL
  `beat` changes; alternate `zooms` open/close: `[1.0, 1.22]`). No push-in, no
  tracking, no flash.
- **Palette is light + the selected accent**: white glass, dark type, restrained
  grey secondary text. Pass `preview_style.accent` into cards and custom graphics.
  Do not hardcode iOS blue when the user chose another colour.
- **Audio = voice only**: no music, `sfx: false`. Loudnorm still runs.
- Light cards are FRONT items in the chest band (`glassLight` centres at 74%
  height, 896px wide, `y` / `width` override). They never open the camera
  (`makeRoom` defaults to false for `glassLight` and `titleCard`), so the
  punch-in holds under them.

---

## Anti-patterns (Fase 2)

These moved out of SKILL.md: they only bite after the phase gate, and the
skill prompt is resent every turn.

- Treating a preset as a mode (forking the template, or ignoring a pick the user
  changed after clicking it). `preview_style.json` picks are the brief; `preset`
  is only a pointer to that preset's rules.
- Asking the style questions in chat, or starting Phase 2 before the pick lands.
  The gate screen exists so the user SEES what each style does — a chat list of
  names asks them to choose blind. Set `awaitingStyle` and wait for
  `preview_style.json`.
- Treating an unchecked element as "não pediu". It is an explicit NO: the user
  looked at "Movimento de tracking" and left it off. `watch_edits.py` prints the
  `fora:` line for exactly this reason.
- Hardcoding `#ff5200` (or any accent) in the template. The Estilo tab lets the
  user pick it, so a literal makes the preview show their colour and the render
  show orange — worse than not offering the choice. Feed `accent` into
  `hook.accent` + `captions.accent`.
- Changing a caption's look in the template without changing its preview in
  `app.js` (`buildKaraokeDemo` / `buildStackedDemo`). The gate's previews render
  the real faces, sizes and motion, scaled from 1080-wide — that is the whole
  reason the user can choose by looking. A preview that lies about the style is
  worse than no preview.
- Hardcoding a bespoke graphic's timings inside `CustomGraphics.tsx`. Put the
  windows in an `edit-data.json` array (a key the template ignores, e.g.
  `splitInserts`) and map over it — otherwise the graphic is invisible to the
  preview timeline and the user cannot see or retime it.
- Re-rendering Phase 1 without regenerating `segments.json`. Every Phase-2
  overlay that must land on a cut is indexed off that file; stale, it is off by
  frames and nothing errors. Worse, a `VIDEO_LAG`-style constant can absorb the
  first frame of the drift and make a broken file look correct at the one
  boundary you happen to check.
- Delivering Phase 2 with Remotion's own audio track — it drifts progressively against the source (+0.66s by 78s on a 95s edit). Re-mux `cut.mp4`'s audio and mix the soundtrack in ffmpeg (recipe in the track reference).
- Judging A/V sync with short correlation windows — speech is quasi-periodic and a 2–3s window happily locks onto the wrong syllable, inventing a drift. Use 15s+ windows, and remember a PARTIAL render cannot show drift that accumulates over the full timeline.
- Indexing Phase 2 off `Σ(end−start)` when a `jcut_timeline` exists — the J-cut output is shorter, so everything after the first take lands late.

---

## Helpers de Fase 2

- **`loop_check.py`** (motion-loop seam + single-frame-jump check; `--remotion <dir> --loop <id>` renders it first; exit 1 on FAIL) · **`make_vignette.py`** (fixed vignette overlay PNG at the edit's size) · **`captions_for_remotion.py`** (karaoke JSON) · **`face_track.py`** (eye-track JSON) · **`person_matte.py`** (RVM alpha matte; `uv sync --extra matting`) · **`pexels_search.py`** · **`wikimedia_images.py`** (no key, brands/people first choice) · **`google_images.py`** (fallback, mind rights) · **`captions_srt.py`** (longform .srt) · **`chapters.py`** (YouTube chapters) · **`music_local.py`** (free local AI soundtrack with ACE-Step 1.5: `--check`, `--setup`, or `"<vibe>" -o trilha.mp3 --duration N`. Pass a MUSICAL vibe (genre + instruments + tempo + mood); it is auto-framed as an instrumental under a voice).

---

## Chaves opcionais (nunca pedidas na instalação)

Nada aqui é necessário para instalar, para a Fase 1 ou para a trilha. A trilha
com IA é local e gratuita (ACE-Step 1.5), sem conta. Peça UMA chave só no
momento em que o recurso for de fato usado, explique para quê e escreva em
`.env` na raiz da skill, nunca em `<videos_dir>`. Se o usuário não quiser, siga
pelo caminho sem chave e diga o que muda.

| Chave | Recurso | Sem ela |
|---|---|---|
| `PEXELS_API_KEY` | imagens/vídeos ilustrativos | Wikimedia Commons cobre a maioria |
| `GOOGLE_API_KEY` + `GOOGLE_CSE_ID` | marcas, pessoas e logos específicos | Wikimedia é o fallback |

Ao receber uma chave: grave no `.env`, confirme em uma linha e **nunca repita
a chave de volta** na conversa nem em saída de ferramenta.

A instalação não menciona nenhuma delas de propósito: a skill não precisa de
chave para funcionar, e listar chaves no primeiro contato faz parecer que precisa.


## Cinematic direction

`preset: "vidro-claro-cinematico"` or a cinematic revision request → read
`references/cinematic.md`. Keep the data-driven Remotion composition and use
CustomGraphics for bespoke explanations. Never reinterpret this as the same
talking-head edit with more decorative cards.
