---
name: cortai
description: Cortaí, Editor de Vídeos com IA — FM Solutions' conversation-driven video editor (a fork of Edvid). Conversation-driven video editing for short-form vertical (Reels, TikTok, Shorts) and longform horizontal video. Use when asked to cut, grade, caption, add graphics, create a soundtrack, transcribe, or prepare video edits — and to START a video from a topic, before recording: `/cortai roteiro [tema]`, "cria um roteiro", "roteiro pra gravar", "tema pra gravar" run the optional Phase 0 (research a trending theme, write the Reel script, plain text for the phone teleprompter). Run Phase 1 (audio-led clean cut and grade), obtain approval, then build Phase 2 Remotion visuals and audio, and finish with the Phase 3 publication caption. `/cortai setup` creates the user's profile (`~/.cortai/perfil.md`); `/cortai demo` runs Phase 1 on a bundled sample clip.
---

# Cortaí — Editor de Vídeos com IA (`/cortai`)

> Editor de vídeo da **FM Solutions**, baseado no [Edvid](https://github.com/fillrochaa/edvid)
> (Creator Factory, licença MIT). O método, a estrutura e os helpers vêm do Edvid; as
> adaptações — Fase 3 (legenda da postagem), identidade visual FM no preview e ajustes do
> fluxo, trilha com IA local e gratuita (ACE-Step 1.5) no lugar do Treblo — são da
> FM Solutions. Instalador: `cortai_install.py`. As chaves `edvid.*` do navegador
> ficam como no original, para não perder preferências de quem já usava.

## First, on every `/cortai` (auto and gated) — update check

Before anything else, run `uv run python helpers/update_check.py` from the skill
directory. It costs one HTTP request a day and prints nothing when there is
nothing to do (no license file, checked in the last 24 h, already current,
offline) — then just carry on. It never blocks: it always exits 0.

- Output starts with `CORTAI_ATUALIZADO` → tell the user in one line what
  changed, then **re-read this SKILL.md before continuing**: the instructions on
  disk are now newer than the ones in your context, and acting on the old copy
  is how a fixed bug comes back.
- `CORTAI_NOVA_VERSAO`, `CORTAI_ATUALIZACAO_FALHOU` or `CORTAI_LICENCA_INATIVA`
  → mention it in one line and carry on with the edit.

Why here and not at install time: a buyer installs once and edits for months;
without this, every fix shipped after the purchase stays on the seller's site.

## Principle

1. **Two phases, one gate between them.** PHASE 1 is the clean cut + color grade; PHASE 2 is captions, graphics and images. (Hard Rule 1 enforces the gate.) Every edit then ENDS with PHASE 3: the publication caption (see below). An optional PHASE 0 writes the script before anything is recorded.
2. **LLM reasons from raw transcript + on-demand visuals.** The only derived artifact that earns its keep is the packed phrase-level transcript (`takes_packed.md`). Everything else you derive at decision time.
3. **Audio is primary, visuals follow.** Cut candidates come from speech boundaries and silence gaps.
4. **Ask → confirm → execute → iterate → persist.** Never touch the cut until the user confirms the strategy in plain English.
5. **Generalize.** Look at the material, ask the user, then edit — never assume what kind of video it is.
6. **Artistic freedom is the default.** Specific values here are worked examples, not mandates. Only the Hard Rules are mandatory.
7. **Spend tokens where taste lives.** Machine data is for programs, not for reading; verification is numeric before it is visual. Your attention is the scarce resource — put it on the edit, not on parsing JSON. (Hard Rules 12 and 13 say what this forbids.)

## Auto is the default — one command, no gates

`/cortai` + footage with no request for control ("edite esse vídeo") runs the
whole edit without stopping: cut, grade, direction, graphics, soundtrack,
caption. **Read `references/auto.md` first.** It replaces the three waits of the
gated flow (cut approval, the Estilo tab, the scene-plan approval) with numeric
verification and capped self-review rounds, and it says how the director picks
the look from the footage. The preview panel is not launched.

**Only an audio file, or "não quero aparecer"** → the faceless video: the same
auto run, with the narration turned into a source by `helpers/audio_to_video.py`
and the picture built as a 3D world of props (`world` in edit-data.json). The
section "Faceless" of `references/auto.md` is the brief.

The gated flow described in the rest of this file is what runs when the user
asks for control ("quero aprovar o corte", "abre o painel", `/cortai manual`) or
sends corrections to a delivered video. The Hard Rules apply to both; in auto,
Rules 1 and 8 keep their ORDER (cut verified before any graphic) and lose their
wait.

## Quality contract — cinematic revisions and selected colour

For an explicitly cinematic/motion-graphics brief, read `references/cinematic.md`
before authoring. A preset is a starting palette and interaction contract, not a
ceiling on direction. A clean edit may use full-frame explanatory cutaways.
Explicit chat corrections override a saved preset and stale `accentUsed:false`.
Preserve the original style file; record overrides in `state.json.style` and the
edit data. Do not silently discard a selected accent on light glass graphics.

An explicit request to redo the edit with concrete direction authorizes that
revision; write the revised scene plan and continue without another generic gate.
Check three things independently: editorial meaning, visual legibility/motion,
and encoded audio/video correctness. Passing numeric checks alone is not delivery.

## Hard Rules (production correctness — non-negotiable)

1. **The phase gate is real.** No Phase-2 work before the cut is approved.
2. **Per-segment extract → lossless `-c copy` concat**, never a single-pass filtergraph. (Under the default J-cut the picture and the sound of a take are extracted as separate ranges and the audio tracks are summed — that is the one sanctioned mix, and the video path is still per-segment + lossless concat.)
3. **30ms audio fades at every segment boundary** (encoded in render.py).
4. **Never cut inside a word** — snap to word boundaries from the transcript.
5. **Pad every cut edge.** Lead 30–100ms. **Trail ≥ 250ms after the last word ends** (see "A quiet tail is speech too"), up to ~500ms at a beat change where a breath reads as intention. Cut on silence whenever possible.
6. **Cache transcripts per source.** Never re-transcribe unless the source changed.
7. **Color grade per-segment during extraction**, never post-concat.
8. **Strategy confirmation before execution.**
9. **All session outputs in `<videos_dir>/edit/`** — never inside the skill repo.
10. **PHASE 2 is Remotion-only** — no ffmpeg/PIL burned text or overlays.
11. **PHASE 2 is data-driven.** Scaffold by copying the track template; describe the video in `public/edit-data.json`. **Never read or edit the template TSX** (`src/Main.tsx` etc.) — the only editable code file is `src/CustomGraphics.tsx`, only for bespoke graphics.
12. **Verify numerically first.** Run `verify_cut.py` on every rendered cut; open images only for flagged junctions. Batch any multi-frame look into one `contact_sheet.py` / `grade.py --candidates` montage.
13. **Never Read machine data into context**: `transcripts/*.json` (raw), `captions.json`, `track.json`, `segments.json`, matte/track binaries. Read `takes_packed.md` and helper stdout instead.

## Execution medium — ffmpeg pipeline (default) vs Adobe Premiere (MCP)

The default engine is the ffmpeg/Remotion pipeline below. **If the user asks for the
edit inside Adobe Premiere Pro via the `premiere-pro` MCP** ("edite a sequência no
Premiere", "corte via MCP"), the METHOD is unchanged — audio-primary, cut on
silence, phase gate, grade with taste — but the hands change: **read
`references/premiere-mcp.md`**. Transcription and `edl.json` are identical and
cached, so reuse an approved EDL and skip `cut.mp4`/preview.

## Directory layout

```
<videos_dir>/
├── <source files, untouched>
└── edit/
    ├── project.md               ← memory; appended every session
    ├── roteiro.md               ← PHASE 0 (optional): script written before recording
    ├── takes_packed.md          ← phrase-level transcripts, the primary reading view
    ├── edl.json                 ← cut decisions (Phase 1)
    ├── transcripts/<name>.json  ← cached word-level transcripts (WhisperX, local)
    ├── clips_graded/            ← per-segment extracts with grade + fades
    ├── cut.mp4                  ← PHASE 1 output: clean graded cut (approval artifact)
    ├── verify/                  ← montages / flagged-boundary views
    ├── captions.srt + chapters.txt   ← longform deliverables
    ├── final.mp4                ← delivered render (Phase 2, loudnorm'd, with soundtrack)
    ├── post.json                ← PHASE 3: publication caption per network (Postagem tab)
    └── remotion/                ← Remotion project (Phase 2)
        ├── public/              ← cut.mp4, edit-data.json (THE edit), captions.json,
        │                          track.json, segments.json, pexels/ web/ brand/, sfx/, trilha.mp3
        └── src/                 ← immutable template code + CustomGraphics.tsx
```

## Setup

First-time install lives in `install.md`. On cold start just verify:

- **Transcription needs NO API key.** WhisperX ships as a dependency: `uv sync` is the whole install. It transcribes with Whisper and then runs FORCED ALIGNMENT (wav2vec2) against the waveform, so word times are measured, not inferred — 93% of words land inside a real speech region and the end of speech is placed within 10ms (measured against `speech_regions.py`). Models download once on first run and cache. Speed is ~realtime and improves with length (loading the model is a fixed ~18s: a 16s clip took 23s, a 166s source took 109s).
- **"MEMÓRIA ESGOTADA" from `transcribe.py`** means macOS swap is nearly full: the model load would page at 2–6% CPU and look hung forever (it never errors). Have the user close heavy apps or restart the Mac; never just wait. A transcription sitting at low CPU for minutes is the same symptom — check `sysctl vm.swapusage` before blaming the model or the VAD.
- A `/UNALIGNED` suffix in `_transcription_backend` means no wav2vec2 model existed for the detected language, so the word times are the decoder's own — coarse, and not safe for Phase-2 karaoke captions. Say so if it happens.
- `ffmpeg` + `ffprobe` on PATH; Python deps (`uv sync`); Node 18+ for Phase 2. `yt-dlp` ships with the Python deps, so URL sources need no extra install.
- The `remotion-best-practices` skill for Phase-2 domain knowledge (install from https://github.com/remotion-dev/skills if missing).
- Phase 2 can use optional API keys (illustrative images, AI soundtrack). They are listed in the track reference, asked for lazily when the feature is first used, and never at install time. The AI soundtrack needs NO key: it runs locally and for free with ACE-Step 1.5 (`helpers/music_local.py`, MIT). When `musicAI` is ticked on the Estilo tab, start its one-time setup at the gate if needed, and ship the soundtrack inside the Fase-2 `final.mp4`. **Nothing in Phase 1 needs a key.**

Helpers live in `helpers/`, resolved relative to this SKILL.md (usually `~/.claude/skills/cortai/` or `~/.codex/skills/cortai/`, or a symlink/junction pointing there). Run them as `uv run python helpers/<name>.py` — a bare `python` misses the `.venv` that `uv sync` builds.

## Helpers

Phase 1:
- **`ingest_url.py <url> --dest <videos_dir> [--section 12:00-25:30] [--max-height 1080]`** — edit from a link: yt-dlp → MP4 (≤1080p) straight into the videos dir; from there it's a source like any other. `--section` downloads ONLY a time range of a longform source (keyframe-accurate) — the cheap way to clip minutes 12–25 of a 1h video. `--simulate` prints title/duration/resolution without downloading (confirm before big fetches; run those in the background).
- **`transcribe.py <video> --edit-dir <edit> [--language pt] [--model large-v3-turbo]`** — word-level, cached, local (WhisperX + forced alignment). No cap, no chunking. Pass `--language` when you know it — auto-detect costs a pass and can pick wrong on a short clip.
- **`transcribe_batch.py <videos_dir>`** — every source in a directory, one at a time (local inference already uses every core). Per-file cached, and a failure on one source doesn't lose the ones already done.
- **`pack_transcripts.py --edit-dir <dir>`** — transcripts → `takes_packed.md` (phrase-level, breaks on ≥0.5s silence). **The** reading view: 1/10 the tokens of raw JSON.
- **`word_times.py <transcript.json> [--from s --to s] [--ends]`** — word starts (and ends with `--ends`), one line per phrase. The way to read a cue or a window edge off a transcript without opening the raw JSON (Rule 13).
- **`rhythm_check.py <edit> [--video final.mp4]`** — the direction rules as numbers: longest stretch with nothing changing, share of the runtime in layout windows, bare ending, picked peaks, and with `--video` any frozen picture. Exit 1 on a FAIL.
- **`loop_check.py <loop.mp4> | --remotion <dir> --loop <id>`** — seam + single-frame-jump check for a motion loop (`src/loops`, catalog in the track reference → "Motion loops"); `--remotion` renders it with `LoopBench` first. Exit 1 on a FAIL.
- **`audio_audit.py <final.mp4>`** — loudness, true peak, silence at the head and tail, dropouts, each with a verdict; exit 1 on a FAIL. The editor's ears.
- **`audio_offset.py <file> <reference>`** — offset of one file's audio against another's at the head, middle and tail, with a CONSTANT / DRIFT verdict. Decides whether Remotion's own audio can be delivered.
- **`speech_regions.py <video>`** — acoustic speech intervals via silencedetect. The source of truth for cut EDGES (Whisper times drift/stretch). Answers *where* speech is — never *how loud* it is.
- **`voice_levels.py <video> [--edit-dir <dir>] [--edl edl.json] [--drop-db 5]`** — the source of truth for speech LEVEL. Flags every phrase, run and EDL range ≥5 dB under the speaker's own median and sizes a `gain_db`. It catches what nothing else does: a whispered aside where the transcript is perfect, `speech_regions` says "speech" and `verify_cut` finds no fault — and the viewer still cannot hear it. **Run it before writing the EDL.**
- **`video_lag_check.py <edit>/remotion [--cuts 3]`** — measures the frame on which Remotion's render actually changes picture on a cut (copy of the project, overlays and camera off) against `cut.mp4`, and fails when `src/lag.ts` (`VIDEO_LAG`) disagrees. Run it after every Remotion upgrade: an assumed lag of 1 that the engine no longer had put every cut-bound overlay and zoom step a frame late until 03/12/2026.
- **`measure_reference.py <video-or-url> --out <dir> [--transcribe] [--cut-ratio 5]`** — when the user says "faz igual a esse vídeo", measure the reference's EDITING LANGUAGE instead of guessing it: cuts and jump cuts per minute (one-frame difference spikes; 82% recall, 100% precision on a jump-cut Reel at the default ratio, a few false cuts on handheld raw takes; `--cut-ratio 3.5` trades precision for recall), median shot length, punch-in share (estimated), face presence/size, on-screen text share and bands, loudness, speech share, music bed (estimated), brightness/saturation/cast, words/min with `--transcribe`. Every value is labelled measured / estimated / unknown. Writes `reference.json`, `reference.md` (a PT-BR style guide with a "não copiar" section: content, text, brand, music are never copied) and a contact sheet. A link goes through `ingest_url.py`; Instagram often needs login, so ask for the file when the download fails. Use the guide to set pace (cut rate, zoomCuts), caption band and loudness; the scene plan still comes from THIS video's content.
- **`retime_edit.py <edit> --old-edl <edl before the change> [--apply]`** — carries Phase 2 along after ANY change to an approved cut (a range removed, a false start cut, a take swapped, a pause tightened). Builds an old→new time map from the two `jcut_timeline`s (picture map for edit-data times, audio map for transcript words), remaps every time field of `edit-data.json` (unknown numeric keys are reported, never guessed), shifts and drops transcript words, regenerates `segments.json` (asserted against the segment files and the decoded cut), `captions.json`, `track.json`, and copies the new `cut.mp4` into `remotion/public/`. Backups in `<edit>/retime_bak/<stamp>/`; it refuses to apply the same change twice. Without `--apply` it only prints the map and the plan. Word times can land up to ~2 frames off (render.py quantises audio offsets to frames); re-transcribe the new cut when karaoke-tight timing matters. Replaces shifting times by hand (01/12/2026: a 0.9 s cut at 24 s moved 70+ fields).
- **`tighten_cut.py <edit> [--max-pause 0.35] [--apply]`** — shortens pauses INSIDE takes of an already approved cut: splits the range in source time (trail ≥ 250 ms and lead 30 ms kept, never inside a word, J-cut junctions untouched), re-renders Phase 1, runs `verify_cut`, then `retime_edit` so captions and graphics follow. Dry run lists each pause (cut time, length, what would be removed, the residual pause heard after the J-cut). Pauses under ~0.45 s usually leave nothing to cut once the trail is kept; the first and last pause of the video are not touched.
- **`sync_sources.py <primary> <other> [...] --edit-dir <edit> [--max-lag 600]`** — syncs simultaneous recordings by their audio (two cameras, camera + lav, camera + phone recorder): 10 ms loudness envelopes for the coarse lag, GCC-PHAT at head/middle/tail for sample accuracy and clock drift. Writes `<edit>/synchronization.json`; exit 1 when a source cannot be trusted (low confidence). The EDL then takes picture and sound from different files — see `audio_source` under "EDL format". Method from editonny's sync_cameras.py (MIT), rewritten.
- **`icloud_guard.py <file|folder> [...] [--no-download]`** — finds macOS iCloud placeholders ("dataless": the file shows in Finder but its content is in the cloud) and asks macOS to download them, waiting up to 2 min. ffprobe/ffmpeg on a placeholder hang for minutes with no message, and a killed ffmpeg leaves "moov atom not found". `transcribe.py` already calls it per source; run it on the footage folder before the first ffprobe when the footage lives under Documents, Desktop or iCloud Drive.
- **`denoise_audio.py <source> --edit-dir <edit> [--apply] [--mode light|strong]`** — background noise and voice defects on the SOURCE, before the EDL. With no flag it only measures: speech level vs the noise in the source's own pauses (≥ 30 dB `clean`, 20–30 `light`, < 20 `strong`), clipping (runs stuck at the peak, with times to listen) and says echo is not measured. `--apply` runs highpass 80 Hz + afftdn with a noise profile sampled from those pauses (method from editonny, MIT), removes afftdn's delay by cross-correlation and writes `<edit>/clean/<name>.mp4` with the picture copied untouched; `APPLY VERDICT: PASS` needs the voice on the same sample (±8), the same frame count and a correlation > 0.4. Run it LAST among the source fixes (after `stabilize_light` and `eye_contact`), on the file the EDL will cut, and point the EDL `sources` at the clean file. Measured on pink noise at −48 dB under phone speech: noise −19 dB, voice level unchanged (−31.5 → −31.3 dB).
- **`audit_speech.py <edit> [--cut cut.mp4] [--no-isolate]`** — what is SAID in the rendered cut. `verify_cut` hears pauses and levels, not words: a false start the aligner glued onto a stretched word ("vez?" 1.2 s long, hiding "Copiar dando...") passed every check on a delivered Reel (01/12/2026). This finds speech the cut transcript does not explain (a region starting inside a stretched word, or speech no word covers), transcribes each such window ALONE, and reports words heard there that the transcript lacks; it also diffs the words the EDL meant to keep (source transcripts inside each range) against the cut transcript. Exit 1 on hidden speech or a missing/extra run of 2+ words; single-word spelling changes are notes. Writes `verify/audit_speech.json`.
- **`audio_to_video.py <audio> --dest <videos_dir>`** — a narration file becomes a source (black 1080×1920 picture under the voice), so a faceless edit runs through the same Phase 1.
- **`screen_record.py <url> -o <mp4|png> [--steps steps.json] [--size WxH] [--shot]`** — records a real page being used (pointer glides, clicks, typing, eased scroll, highlight boxes) for a layout panel. http(s) only, refuses password fields. Needs `uv sync --extra screen`. Rules in `references/auto.md` → "Screen recordings".
- **`palette.py <video> [--json]`** — the edit's accent from the footage: dominant saturated hue of the room, skin and greys excluded. `accent: null` when the room has no colour of its own. Used by the auto mode so the graphics share the light of the set.
- **`detect_color.py <video> [--json]`** — resolves NORMAL vs LOG from the file instead of asking — metadata first, image statistics when the metadata is silent (common: a transcode drops the tags). Returns profile, **confidence**, evidence and the `grade` to apply. Only `confidence: low` should send you back to the user; the identification detail is in `references/log-grade.md`.
- **`stabilize_light.py <source> --edit-dir <edit> [--apply] [--left x,y,w,h --right x,y,w,h]`** — kills phone auto-exposure / auto-white-balance hunting on the SOURCE, before the EDL. With no flag it only checks: it auto-picks static wall anchors, reports drift (Y/U/V std, max excursion) and a verdict `stable` / `drifting`, and draws the boxes in `verify/stabilize_anchors.jpg`; `--apply` writes `<edit>/stable/<name>.mp4` (x264 crf 12, bt709/tv, audio copied) and re-measures an untouched control patch before/after. Point the EDL `sources` at the stable file; `render.py` still grades per segment.
- **`eye_contact.py <source> --edit-dir <edit> [--apply] [--strength 0.8] [--lens-at t] [--start s --duration s]`** — pulls a teleprompter reader's gaze back toward the lens on the SOURCE, after `stabilize_light` and before the EDL (feed it the `stable/` file; the light-only version is kept as `stable/<name>.light.mp4`). With no flag it only measures: gaze offset from the lens (mean/p95, eye widths and degrees), slow drift, blinks, and a verdict `on-lens` / `drifting`, plus `verify/eye_contact_debug.jpg`. `--apply` corrects only the slow drift (micro-saccades stay), fading the correction out frame-exactly with each real blink, on look-aways and on lost/turned faces; writes `stable/<name>.mp4` (x264 crf 12, bt709/tv, audio copied, same frames/fps), then re-runs the landmarker on the output: offset before/after, blinks before/after with timing, eye-region jitter, and `verify/eye_contact_sheet.jpg`. `APPLY VERDICT: FAIL` ⇒ do not use the file. Needs `uv sync --extra eyes`. When to run it and how strength is picked: `references/auto.md` step 1.
- **`render.py <edl.json> -o cut.mp4 --no-subtitles [--voice-master] [--keep-resolution] [--jobs N] [--no-jcut] [--jcut-lead N] [--jcut-tail-trim N]`** — per-segment extract (grade + fades, **parallel**) → **J-cut overlap assembly (default)** or lossless concat → optional voice master → loudnorm. Writes `jcut_timeline` into the EDL: the real output positions, which is what everything downstream must index off. Short-form fps is automatic: **30fps for 30fps+ sources, else 24** (longform keeps source fps via `--keep-resolution`). Set `edit-data.json` `fps` to match the resulting `cut.mp4`.
- **`verify_cut.py <edl.json> <cut.mp4> [--min-silence 1.2]`** — numeric self-eval: duration, per-junction pop/clipped-word probes, dead air, black frames, clipping, **and range level balance** (each range's RMS vs the median range; `LOW-LEVEL` under −4 dB). ~350 tokens of text instead of N images. The range-balance line is the convergence test for a `gain_db` fix.
- **`grade.py <in> -o <out>`** — grade presets/raw filters. **`--candidates "a=<filter>;b=<preset>;original=" --frame <t> -o cmp.png`** renders N looks on the SAME frame into one labeled montage.
- **`timeline_view.py <video> <start> <end>`** — filmstrip+waveform PNG for ONE flagged spot, not a scan tool.
- **`contact_sheet.py <video> --times t1 t2 … -o sheet.png`** — N frames in one labeled grid; the way to eyeball several moments **you already know**.
- **`watch_video.py <video> [--mode scene|keyframe|uniform] [--times t1 t2 …] [--start/--end] [--max-frames 24]`** — "what is IN this footage?" when you *don't* know where to look: scene detection + perceptual dedup → labeled contact sheets in `edit/verify/watch_<stem>/`, one Read per sheet. For visual inventory of unknown material, and for surveying `cut.mp4` beyond verify_cut's numbers. `--times` pins transcript-cue frames: deictic moments from `takes_packed.md` ("olha isso", "como você pode ver") are LOW visual change and invisible to scene detection — pin them to decide B-roll/callout/zoom placement in Phase 2.

Phase 2 helpers (captions, face tracking, image search, music) are listed in
the track reference you load after the gate.

Every run:
- **`update_check.py [--check] [--force]`** — the once-a-day self-update described at the top of this file. Stdlib-only, so it works before the venv is known to be healthy. `--check` reports without installing; `CORTAI_NO_UPDATE=1` or an empty `~/.cortai/sem-atualizacao` makes that the default. Never auto-updates a git clone. `--self-test` checks its pure logic offline.

Interface:
- **`preview_server.py --root <edit> [--port 4820]`** — serves the standard preview interface (see the Preview interface section). App code lives at `assets/preview/` and is IMMUTABLE.

## Preview interface (standard — launch it at the start of every edit)

Every edit session gets the same interactive interface in the user's preview panel: a video-editor timeline (video track with filmstrip + audio track with waveform), a live playhead that scrubs the render in real time, per-take trim handles and take removal, and — from Phase 2 — caption and insert tracks. The layout follows the source aspect on its own: **vertical** sources put a tall player on the right with the transport + timeline on the left; **horizontal** sources keep the player stacked above the timeline. Dark glass, Edvid brand. **Never build a UI per session** — feed the standard interface with `state.json`. Editing `assets/preview/` is allowed only when the user asks for a UI change; it is shared, so the improvement lands for every project.

**Launch (do this when a session starts, even before the first render — the UI shows a waiting state):**
1. Write `<edit>/state.json`:
   ```json
   {"project": "Nome — C0000", "phase": 1, "video": "cut.mp4", "edl": "edl.json",
    "captions": "remotion/public/captions.json", "editData": "remotion/public/edit-data.json",
    "finalVideo": "final.mp4", "fps": 24, "message": "Fase 1 — cortando",
    "sourceDurations": {"C0000": 1038.5},
    "awaitingStyle": false,
    "style": {"edit": "split", "captions": "karaoke",
              "elements": {"tracking": false, "zoomAuto": true, "zoomCuts": true, "musicAI": false}}}
   ```
   (`captions`/`editData`/`finalVideo`/`post`/`roteiro` only when they exist; `post` → `post.json` unlocks the Postagem tab; `roteiro` → `roteiro.md` shows its "Texto para gravar" with a Copiar button while no cut exists; the Fase-2 tab plays `finalVideo` — the render WITH captions/inserts — while Fase 1 plays the clean cut; `sourceDurations` lets the UI clamp take extensions; `awaitingStyle`/`style` drive the Estilo tab below.)
2. Select the runtime adapter; never invoke another host's tools.

   - **Claude Code:** ensure `.claude/launch.json` has the config (adjust `--root` per session). The server takes the port by flag only, so pass the harness-assigned `$PORT` and set `autoPort`: `{"name": "edvid-preview", "runtimeExecutable": "sh", "runtimeArgs": ["-c", "exec python3 <skill>/helpers/preview_server.py --root '<edit>' --port \"$PORT\""], "autoPort": true, "port": 4820}`. Run `preview_start` with name `edvid-preview`, then arm `Monitor(command="python3 <skill>/helpers/watch_edits.py '<edit>'", description="escolhas e marcações salvas no preview", persistent=true)` **in the same turn**.
   - **Codex desktop / CLI:** start `uv run python helpers/preview_server.py --root '<edit>' --port 4820` as a background local process when the environment can keep it alive. Once it responds, use the `control-in-app-browser` skill to open `http://127.0.0.1:4820` in the in-app Browser automatically and leave that tab on the preview. Do not assume `preview_start`, `Monitor`, or `.claude/launch.json` exists. If the Browser capability or a persistent local process is unavailable, give the user the command and local URL instead. After showing the preview, tell the user to save and reply in this task. On every subsequent user message, before any other work, check for `preview_edits.json`, `preview_style.json` and `preview_post.json`; read, validate, apply, then remove `preview_edits.json` / `preview_post.json` (never `preview_style.json`).

   A preview save must always lead to an agent-visible action: Claude Code uses the persistent watcher; Codex uses the user's next task message as the notification boundary.

**Preview aberto e vazio para sempre = permissão, não render.** On macOS the
privacy layer guards `~/Documents`, `~/Desktop`, `~/Downloads` and iCloud Drive:
an app that was never granted Files-and-Folders access gets `PermissionError
[Errno 1] Operation not permitted` writing `state.json`, and the UI then waits
on a file that will never appear. `preview_server.py` refuses to start on an
unwritable root and prints the fix — read that output instead of re-rendering.
**If the user says the permissions are already enabled, the answer is to restart
the Mac**: the permission cache goes stale and shows the toggle on while still
denying. Confirmed in production; nothing in Settings fixed it.

**Keep state.json fresh** — bump `phase` and `message` at each milestone (cut rendered, cut approved, Phase 2 rendered…). The UI polls and hot-reloads by itself; waveform + filmstrip regenerate automatically when cut.mp4 changes.

The timeline shows one track per KIND: markers, captions, video, audio (the mix),
**A1 / A2** (the J-cut takes), **text** overlays (hook), **images** (inserts + any
data-driven CustomGraphics windows), soundtrack. Anything you leave in code instead
of data simply will not appear.

**A1 / A2** are the J-cut takes, folded inside the audio track behind a caret that
only appears when the EDL carries a `jcut_timeline`. The hatched orange head on a
block is the lead — how much voice arrives before that take's picture.

**What the user can do in the UI:** save the finished video with **Salvar vídeo**
(Fase 2 tab: the OS save dialog opens in the raw footage folder and the render
is copied there — `edit/` keeps its own copy), scrub, trim take edges, delete takes, drag
insert/hook chips — and **mark correction ranges**: park the needle, press `M`
(or the IN button), move to the end of the problem, press `M` again — the note box
opens centred over the timeline — then type what should change. Many ranges per pass. Zoom: the slider is anchored on the needle, trackpad pinch
on the pointer. Shortcuts live behind the **?** button at the bottom right.

**The edit stopwatch** (header) shows how long the SYSTEM takes, from
"Processar vídeos" to a `final.mp4` ready to save (`<edit>/timer.json`, helper
`helpers/timer.py <edit> start|pause|resume|stop`). The server starts it on
"Processar vídeos" and resumes it when the user saves a style pick or
adjustments. **You** drive the rest, because only you know when the work waits:
- `start` when the footage arrives in chat (chat-first entry — no button was
  pressed, so nothing else starts it).
- `pause` when you hand the cut over for approval (and at any question that
  blocks the work).
- `resume` when the user answers in chat (approval, a reply to your question).
- `stop` when the Fase-2 `final.mp4` (with soundtrack) is delivered.
- After a re-render asked for by adjustments, `stop` again when it is ready.
- Never leave it running while you wait on the user: the number is the
  product's speed claim.

**Footage vs. supporting material — two different places.**

- **Fase 1 → Mídia card = footage to CUT only.** The speaker's recordings, in
  story order (drag to reorder). Every video there is raw footage: transcribe
  it and fold it into the inventory/EDL. Nothing else lives there.
- **Fase 2 → "Mídia da edição" card = supporting material.** Extra images and
  videos — official site clips, B-roll, screenshots, other people's videos the
  user wants to reference. They live in the project folder's **`assets/`**
  (anything dropped there in Finder shows up too; legacy `<edit>/media/`
  images count as well). Each has a **role** and an optional note, kept in
  `<edit>/assets.json`. Its **Marcas** shelf is the global brand-logo library
  (`<skill>/library/logos/`) — logos are edit material, so they live only here:
  - **`use` — Usar no vídeo:** a DIRECTIVE, not an option. The user chose it;
    every `use` asset gets a place on its best beat (stage `mediaPanel`,
    `phone`, scene background, insert, split screen), big enough to be read,
    long enough to register (≥ 2.5s), with its credit. If no beat fits, say
    which asset stayed out and why — never drop one silently. It outranks any
    search for the same subject.
  - **`ref` — Só referência:** watch it for style, pacing, motion, graphic
    ideas. **Never** put it on screen.
  - The note is an instruction in the user's words ("usar quando eu falar de
    segurança") — follow it.

Every upload and role change is logged to `<edit>/preview_media.json` and
`watch_edits.py` announces it; delete the file once handled.

**At the start of Fase 2, before the scene plan**, run
`uv run python helpers/asset_inventory.py <edit> --sheets`: it lists every
asset with role/note/duration, writes `<edit>/assets_index.md`, makes a
contact sheet per video (read them — you cannot place a clip you have not
seen) and copies the `use` assets into `remotion/public/assets/`. Then name,
in the scene plan, which asset goes on which beat (and which `ref` inspired
what). **Credit** third-party material on screen (`credit: "Fonte: OpenAI"` on
`mediaPanel`); if an asset's origin is unclear, say so before using it — the
publisher answers for the rights, so flag, don't guess.

Logo rules (library first, never altered, archive official finds) are in the
track reference under "Brand logos". The library ships pre-seeded with ~46
tech/AI marks (OpenAI, Anthropic/Claude, Google/Gemini, Microsoft, Meta,
NVIDIA, Apple, AWS…). They are transparent PNGs from Wikimedia Commons, plus
the SVG when there is one. The list is `library/seed_brands.json`, and
`brand_library.py seed` (re)downloads it.

### The Estilo card (top of Fase 2)

The layout is CapCut-style on both phases. The top row holds the left card and
the player, and the timeline runs full width underneath. On **Fase 1** the left
card is **Mídia**. On **Fase 2** it is **Estilo**, the style picker. The word
"Estilo tab" below and in the track references means this card.

The cut is approved and nothing about the LOOK of Fase 2 is decided. **Do not ask
the style questions in chat.** The gate screen exists so the user SEES what each
style does, and a chat list of names asks them to choose blind. Set
`"awaitingStyle": true` in `state.json`. The UI unlocks Fase 2, lands on it with
the Estilo card open, and `watch_edits.py` notifies you when they save
`<edit>/preview_style.json`.

The catalog of options and what each pick means is in the track reference, which
you read next anyway — **`references/shortform.md`**. Presets ("Vidro claro") only
fill the individual picks — build from the picks, never from the preset name. Short-form only: the gate
has no longform vocabulary yet, so on a longform job skip `awaitingStyle` and ask
the layer questions in chat.

**When the user saves timeline edits**, the UI writes `<edit>/preview_edits.json`
(never touches edl.json) and `watch_edits.py` notifies you automatically. To apply:
- `notes[]` — free-text correction requests, each with `start`/`end` on the draft
  timeline plus `renderedStart`/`renderedEnd` on the current `cut.mp4`, and the
  `phase` tab the user was on. Use the RENDERED pair to find the moment in the
  existing render. These are instructions in the user's words — read them, then do
  the edit they describe (re-cut, re-grade, swap an insert, fix a caption…).
- `edl.changes` / `edl.removed` — validate each new edge against
  `speech_regions.py` (warn if an edge clips a word — the user's intent wins, but
  say so), update `edl.json`, re-render, `verify_cut.py`.
- `editData` — insert/hook/behind timings → edit-data.json → re-render Phase 2.
- **Manual tools** (transport bar: desfazer/refazer, dividir `S`, excluir,
  volume `V`, editar legenda `E`, zoom ±). They work on both phases. Undo/redo
  never reach you; only the saved result does.
  - `edl.ranges` is the **full ordered list** after the user's edits and is
    authoritative. A split shows up as two consecutive ranges (`split: true`),
    and usually one of them is later removed.
  - `edl.gains` is per-take volume: copy each `gain_db` into the matching range.
    Cap the boost around +12 dB (room tone), and say so if they asked for more.
  - `captions[]` holds text fixes on the rendered timeline (`start`/`end`,
    `from` → `to`). Fix the word(s) in `transcripts/cut.json`, regenerate
    `captions.json` (and `caption-cues.json` for stacked), and re-render
    **Phase 2 only**, because the picture did not change.
  - Any edl change on Fase 2 means re-render Phase 1 → `retime_edit.py <edit>
    --old-edl <copy of the EDL before the change> --apply` (segments.json,
    captions and every edit-data time follow) → Phase 2 → remix the soundtrack.
    Copy `edl.json` BEFORE editing it: retime needs the old jcut_timeline. Keep the approved grade and style.
  - The timeline divider (drag / double-click) is per-viewer UI state. Nothing
    is sent.

Then delete `preview_edits.json` and update `state.json`.

**When the user saves caption edits** in the Postagem tab, the UI writes
`<edit>/preview_post.json` — copy it into `post.json` as described in
`references/post-caption.md`, then delete it.

---

# Perfil do usuário — `/cortai setup`

Tudo o que é pessoal (voz, nicho, @, CTA, cores, logo) vem do perfil do comprador
em **`~/.cortai/perfil.md`**, nunca da skill. Pasta fora da skill: atualizar o
Cortaí não apaga o perfil. Formato, entrevista e regras de leitura estão em
**`references/perfil.md`** (leia quando for criar ou ler o perfil).

- **`/cortai setup`** (ou "configura meu perfil"): rode a entrevista curta de
  `references/perfil.md` — nicho, @ das redes, público, tom de voz com 2–3
  exemplos, CTA padrão, idioma, cores/fontes e caminho do logo — e grave
  `~/.cortai/perfil.md`. Perfil já existente: mostre e pergunte o que mudar.
- **Fases 0 e 3** leem o perfil no começo. **Perfil ausente:** ofereça o setup
  em uma linha e, se o usuário preferir seguir, use os padrões neutros
  (português do Brasil, nenhum @, nicho, hashtag de marca ou CTA inventado).
  Nunca pergunte o setup de novo na mesma sessão depois de uma recusa.
- **Fase 2** usa cores, fontes e logo do perfil como ponto de partida do
  diretor, sem sobrepor uma escolha feita na aba Estilo.

# `/cortai demo` — ver um resultado sem gravar nada

Para quem acabou de instalar. Roda a **Fase 1** num clipe de exemplo de ~20–30 s
que acompanha a skill: `assets/demo/demo.mp4` (relativo a este SKILL.md).

1. **Se `assets/demo/demo.mp4` não existir**, pare aqui e diga, em uma frase, que
   o clipe de exemplo não veio nesta instalação e que o jeito de testar é mandar
   `/cortai` com um vídeo seu de 30–60 s (fale uma frase, erre de propósito e
   repita). Não invente nem baixe outro vídeo, e não tente rodar a Fase 1 sem fonte.
2. Crie a pasta de trabalho `~/cortai-demo/` (nunca dentro da skill, Hard Rule 9)
   e **copie** o clipe para lá. Avise que os arquivos gerados ficam em
   `~/cortai-demo/edit/` e que dá para apagar a pasta depois.
3. Rode a Fase 1 exatamente como na entrada chat-first (preview, inventário,
   transcrição, cor, corte, `verify_cut.py`), com `ffprobe` e `detect_color.py`
   normais. Sem perguntas, formato `source`. Explique em uma frase que é uma
   tomada só, então o corte mostra a limpeza de silêncios e erros e o ajuste de
   cor, não a montagem de várias tomadas.
4. Pare no **`cut.mp4`** com o painel aberto. Diga o que o usuário está vendo
   (linha do tempo, forma de onda, tecla `M` para marcar correção) e a próxima
   etapa: aprovar o corte abre a Fase 2 (legendas, gráficos, trilha), que no
   primeiro uso baixa o que falta e demora mais. Não siga para a Fase 2 sem ele pedir.
5. Feche com os próximos passos: `/cortai setup` (perfil) e `/cortai` + os seus vídeos.

# PHASE 0 — Roteiro (optional, before recording)

When the user starts from a topic instead of footage (`/cortai roteiro [tema]`,
"cria um roteiro", "tema pra gravar"), **read `references/roteiro.md`**. It
researches a trending theme (3 options when none is given), writes the Reel
in the voice of the user's profile (`~/.cortai/perfil.md`, see "Perfil do usuário"), and saves
`<edit>/roteiro.md` in a new project: **Texto para gravar** (plain spoken text
for the phone teleprompter), Texto na tela, Mapa de edição and Legenda do post.
No teleprompter.html. The user records and sends the takes in chat (or imports
in the preview); Phase 1 starts from there.

# PHASE 1 — Clean cut + color grade

Goal: best take of every beat, cut on silence, graded image, clean `cut.mp4` for approval. No text, no graphics.

**Chat-first is the default entry.** `/cortai` + the footage in the same message
(file paths, a folder, dragged files, or a link) IS the go: launch the preview,
then run steps 1–8 straight through and stop only at the `cut.mp4` approval.
Do not wait for "Processar vídeos", do not ask the format, do not ask for a
strategy OK. Every video the user sent is a take; their order in the message is
the story order. Format: `source` (a vertical source stays 9:16) unless the user
named one. A folder means every video inside it, sorted by name. The preview's
Mídia card shows what was sent and stays for review — reorder, swap a take,
import one that was missing — whose save re-runs the cut. When the user starts
without footage, launch the preview and ask for the videos in one line.

0. **The brief from the preview.** Read `<edit>/project_setup.json` if it exists.
   `aspect` is the output format the user picked in the **Formato** card, and
   `order` is the order they dragged the raw videos into. The gallery order is
   the story order: assemble by beat, but follow it when two takes compete for
   the same slot and nothing else decides. **"Processar vídeos"** writes
   `preview_process.json` (format + ordered files + note), and `watch_edits.py`
   announces it. That button IS the go for Phase 1, so run steps 1–7 without
   re-asking what the user already set, then delete the file. An aspect other
   than `source` goes into the EDL as `"aspect"` (see below).
1. **Inventory.** URL source? `ingest_url.py` first (`--section` when only a range of a longform video matters). Footage under Documents/Desktop/iCloud Drive? `icloud_guard.py <folder>` before anything opens it. `ffprobe` every source. `transcribe_batch.py` (or `transcribe.py`) → `pack_transcripts.py` → read `takes_packed.md`. Note dimensions/orientation and whether it looks flat/LOG. Material you can't picture from the transcript → `watch_video.py` for a one-Read visual survey. **`<edit>/roteiro.md` exists (Phase 0)?** Its "Texto para gravar" is the intended script: map every take to its paragraphs and list paragraphs missing from all takes or recorded more than once — that list goes into the strategy (step 5).
2. **Pre-scan** `takes_packed.md` for verbal slips, mis-speaks, and dead-air-stretched words (Whisper stretches a word's end across silence — verify long "phrases" against `speech_regions.py`/waveform before trusting them). **Then run `voice_levels.py` on every source** — the transcript is level-blind, so an inaudible passage reads exactly like a normal one. Anything it flags is a decision to make BEFORE the EDL: boost it with `gain_db`, or cut the take entirely.
3. **Ask only what blocks the cut.** Default is no question: the takes, their order and the source aspect already answer length, format and story. Ask only when the material cannot decide (two takes say opposite things, the audio is unusable, a longform job has no target length). One question, then keep going.
4. **Detect the colour profile — do NOT ask.** Run `detect_color.py <source>`.
   The answer is in the file; asking put a measurable question on the user.
   - **`rec709` (normal)** → no grade. `"grade": ""`. A standard profile already
     carries its look; "improving" it loses the match with the user's other material.
   - **LOG / HLG / PQ** → apply the helper's `grade` field and say so in one line.
     Apple Log uses its approved preset; any other LOG gets an expansion **measured
     from that footage**, not a guessed vendor curve.
   - **`confidence: low`** → the ONLY case that still asks. It means the statistics
     are ambiguous — a bright, shadowless scene has the same lifted black floor as
     a LOG curve. Show what was measured, then ask.
   Still show the `--candidates` montage before committing a LOG grade: detection
   picks the curve, the user picks the look.
   **Phone / natural-light source? Check the light too** — `stabilize_light.py <source>
   --edit-dir <edit>` on every one. iPhone auto-exposure and auto-white-balance hunt
   during a take (IMG_9984: wall luma 114–135, U/V swinging every 2–3 s), so cuts
   juxtapose different exposure/WB and the look "starts wrong and corrects along the
   take"; v1–v3 of that reel tried static grades and all failed, v4 normalized the
   source and fixed it. `drifting` ⇒ `--apply` and point the EDL `sources` at
   `stable/<name>.mp4` BEFORE cutting, and say so in one line in chat. `stable` ⇒
   nothing to do.
   **Then the noise, on every source, as the last source step:** `denoise_audio.py
   <file the EDL will cut> --edit-dir <edit>`. `light`/`strong` ⇒ `--apply` and point
   the EDL `sources` at `clean/<name>.mp4`; `clean` ⇒ nothing. `clipping: definite`
   cannot be repaired here: say which times to listen to, and prefer another take
   of that line when one exists.
5. **State the cut strategy and keep going** (2–4 sentences in chat: shape, takes used, grade, length estimate — plus the `roteiro.md` gaps when there is one). It is a heads-up, not a gate: do not wait. The one gate is step 8.
6. **Execute.** Produce `edl.json` (schema below; editor sub-agent brief for multi-take). Set cut edges from `speech_regions.py`, not raw Whisper times. Render: `render.py edl.json -o cut.mp4 --no-subtitles` (+`--voice-master` if wanted; longform: `--keep-resolution`). **The J-cut runs by default** — see below; you do not ask for it and you do not configure it per project.
7. **Self-eval (numeric first).** `verify_cut.py edl.json cut.mp4` (longform: `--min-silence 1.2`), then `audit_speech.py <edit>` (what is said: hidden false starts, words lost or left over against the plan). Both clean → done. A hidden-speech finding is fixed in the EDL (end the range before it, or start the next one after it), never in the captions. Flags → `timeline_view` ONLY the flagged junctions, fix, re-render. Cap 3 loops, then surface remaining flags to the user.
8. **Show `cut.mp4` and wait for approval.** The phase gate.
9. **Open the Estilo tab** — `"awaitingStyle": true` in `state.json`, and let the
   user pick the editing style, the caption style and the edit elements in the UI
   (see "The Estilo tab"). Do NOT ask this in chat. Only then read the track
   reference: **`references/shortform.md`** or **`references/longform.md`**.

## J-cut — the default Phase-1 cleanup

Takes are OVERLAPPED, not butted. The outgoing take's audio runs to its natural
end; the incoming take's audio starts `lead` frames earlier **on its own track**
and the two are summed; the incoming PICTURE starts where the outgoing audio ends,
skipping `lead` frames of its own head. The voice arrives before the face.

Why it is the default: a straight concat leaves a beat of silence at every
junction — the outgoing take keeps its trailing pad and the incoming one starts
with its own. Measured on a real 3-take edit: **130ms and 140ms**. Small on paper,
a clear pause in the room. The J-cut removes it and the takes interlock.

Defaults, in `render.py`: **lead 5 frames**, **tail trim up to 2 frames**.
Override per project with `"jcut": {"lead_frames": N, "tail_trim_frames": N}`;
turn it off with `"jcut": false` or `--no-jcut` (single-range EDLs skip it anyway).

Three things that are not obvious:

- **Tighten with the TAIL, not the lead.** A bigger lead also pushes the picture
  deeper into the incoming take's speech, which reads as entering mid-word. The
  tail trim tightens the seam and leaves the picture entry alone. Measured: 5f
  lead alone gave 62/46ms of interlock; adding a 2f tail trim doubled it to
  129/112ms with the picture still entering 140ms into the speech.
- **The tail trim is measured, never blind.** `render.py` reads the silence
  actually present at the end of each range and trims at most that (keeping 10ms).
  A fixed 2 frames would eventually decapitate a word on a take that ends tight.
- **Sync is by construction:** `video_in = audio_in + lead` and
  `video_offset = audio_offset + lead`. Break that pairing and the take drifts.

`render.py` writes a `jcut_timeline` block into the EDL — the real output
positions. Everything downstream (preview timeline, `segments.json`, Phase-2
overlays) must index off THAT, not off the sum of the ranges: the J-cut output is
shorter than `Σ(end−start)`, so summing places every take after the first too late.
Each entry carries `video_start_frame` / `video_frames` (whole frames). Every `_v`
segment is extracted to exactly that count and `render.py` refuses to assemble if
a file disagrees, so the cuts in `cut.mp4` land on `video_start_frame` exactly.

## Color grade

Reason about the image, don't preset-blind. Mental model ASC CDL: per channel `out = (in*slope + offset)**power`, then saturation. Applied per-segment at extraction (Hard Rule 7).

- **Iterate on ONE frame via a candidates montage, and let the user choose:**
  `grade.py <src> --candidates "punch=eq=contrast=1.15:saturation=1.25;suave=…;original=" --frame <t> -o edit/verify/grades.png` — one image, all looks labeled, side by side. Only render the full cut once the grade is locked.
- **Build from spaceless filters** so the string survives the EDL: `eq=…`, `colorbalance=…`, `colorlevels=…`. No `curves` with spaces (breaks filtergraph parsing).
- **The grade always runs at 8-bit.** `render.py` prepends `format=yuv420p` to the
  grade segment of the vf chain, because ffmpeg's `colorlevels` is broken on 9–14
  bit RGB — on a 10-bit source it collapses the frame to a constant TV black
  (measured `YAVG=64/1023`, `YBITDEPTH=1` on an iPhone Apple Log ProRes) while
  behaving correctly at 8- and 16-bit. `curves`, `colorbalance`, `hue` and `eq` are
  bit-depth-safe. Keep that guard in front of any new grade caller.
- **Standard/Rec.709** → light corrective or none. A user `.cube` goes first as `lut3d=`.
- **Never put `vignette` in the Phase-1 grade of a shortform edit with zoom.** zoomCuts/zoomAuto crop the graded picture, so a baked vignette is cropped away as zoom accumulates and the look fades along the video. Use the Phase-2 overlay instead (`edit-data.json` `vignette`, PNG from `helpers/make_vignette.py`).

### LOG / HDR sources

`detect_color.py` resolves the profile and returns the `grade` to apply, so the
normal path needs nothing here. When it returns LOG/HLG/PQ, reports
`confidence: low`, or you are adding a vendor preset, **read
`references/log-grade.md`** — it carries the identification table (Apple Log has
no tag that names it), the Apple Log preset's two load-bearing details, and why
the grade must run at 8-bit.

Still show the candidates montage and get a pick — a preset is a starting point,
not permission to skip the approval.
- **Skin is the guardrail.** The moment skin goes orange/magenta/clipped, back off. Check a mid-shot face at each step.
- **Relative tweaks** ("+1 exposure", "mais saturação") → nudge that one term, re-montage the same frame, show again.
- **Rec.709 is the only color space allowed to leave Phase 1.** `render.py` handles
  this (tonemaps HDR, converts wide-gamut SDR, tags every output bt709/tv) — but
  VERIFY on the rendered cut: `ffprobe -v error -select_streams v:0
  -show_entries stream=color_space,color_primaries,color_range cut.mp4` must read
  bt709 / bt709 / tv. Anything else means a second interpretation is still alive
  downstream: Chrome (Remotion's decoder in Phase 2) re-reads those tags and
  silently re-grades the image — typically ~1.2 gamma darker with a hue shift — so
  the Phase-2 render stops matching the cut the user approved. Phone/mirrorless
  sources routinely write bt2020 primaries with `color_transfer=unknown`; that is
  wide-gamut SDR, **not** HDR, and an HDR-only check will miss it.

## Voice EQ + mastering (optional Phase-1 audio polish)

Opt-in: `render.py … --voice-master` or `"voice_master": true` in the EDL. Runs after compositing, before loudnorm. Chain (`VOICE_MASTER_CHAIN` in render.py): highpass 80 → mud cut −2.5dB@200 → compressor (3:1, −20dB, makeup 3) → presence +2.5dB@3.2k → air +3dB@9k shelf → deesser → limiter 0.95.

Tune per voice: brighter → raise treble/3.2k; warmer → back those off, lift ~200Hz; more "radio" → lower threshold / raise ratio; more natural → ratio 2, threshold −24dB. **Verify:** `ffmpeg -i cut.mp4 -af astats -vn -f null -` → Flat factor 0, peak < 0dB; loudnorm summary ≈ −14 LUFS / TP ≤ −1. Then let the user hear it.

## Cut craft

- Silences ≥ 400ms are the cleanest cuts; 150–400ms usable with a check; < 150ms unsafe.
- Preserve peaks (laughs, punchlines, emphasis) — extend past a punchline to include the reaction.
- Every cut must work on audio AND video.

**Fine-comb the silences — Whisper times are NOT cut edges:**
- Onsets drift early (bakes dead air at a segment head); ends stretch across silence (a 4s "phrase" may be 1s of talk); restarts get collapsed into one stretched word (the doubled take is invisible in text but audible).
- Fix: edges from `speech_regions.py` — start → region onset −30ms, end → see the quiet-tail rule below. Inside merged speech blocks, place the edge by eye on a fine `timeline_view`.
- **A quiet tail is speech too — the end edge is never the gate's offset.** People let the last word of a sentence fall ("de *você*", "do mesmo *jeito*"); its decay sits under `speech_regions.py`'s −33 dB gate, so the region ends while the word is still sounding. A cut there swallowed "você" on a delivered Reel. At every range END: take the LATER of the region offset and the transcript's last-word end, then add **250ms** of trail (up to ~500ms at a beat change; the owner asked for a breath, not a dry cut). Then confirm the tail actually decays: RMS in 100ms windows after the word must reach ≈ −45 dB inside the trail; if it doesn't, extend. `render.py`'s J-cut tail trim measures silence at −45 dB and never trims the last 150ms, so it cannot eat this trail. Don't go to 700ms by default: every extra breath re-opens the pause the J-cut exists to close, and `verify_cut.py` flags dead air at ≥ 0.5s.
- If the user flags a gap/clip after render, re-run `speech_regions.py` around that timestamp — don't nudge blindly.
- **A quiet onset is speech too.** `speech_regions.py` is a loudness gate: a word spoken under its threshold (a soft "um", "Copie" starting low — the same takes `voice_levels.py` flags) is reported as silence and the cut starts inside the word ("pie o prompt"). At every range START compare the region onset with the transcript's first word: if the word starts > 60ms earlier, use the transcript time −50ms. Shipped twice on one Reel before this rule.
- **A stretched word can hide a false start, and the stretch also mis-attributes every word around it.** When "de" spans 6.16→8.64, the words the source transcript places on either side may belong to *different takes* — the speaker trailed off, paused, and restarted the whole sentence. The text shows one clean sentence; the audio holds two attempts.
- **Never conclude a range is missing content from the SOURCE transcript's word times.** Extract the exact range and transcribe it in isolation — no surrounding context for the LM to complete from. A model reading the full file completes from context; the same model on a 3-second extract cannot. If the answer changes a deliverable (a caption rewrite, dropping a take), also check the range against `speech_regions.py` and the waveform — agreement between the isolated transcript and the acoustics is what makes it trustworthy.
- **Rotation:** phone clips are often stored landscape with a ±90° display-matrix; render.py handles it — don't force dimensions.

**Level the takes — presence is not audibility:**
- People drop their voice on asides, parentheticals and sentence tails ("além de, *claro*, …"). It sounds natural in the room and disappears on a phone speaker. The transcript is perfect, so nothing in the text pipeline flags it.
- Find it with `voice_levels.py --edl edl.json`: it reports each range's average AND the worst low run inside it, and suggests a `gain_db`. Size the gain off the **worst run**.
- Fix it per-range with `gain_db`, never with a global compressor.
- Confirm with `verify_cut.py`'s range-balance line. Target a ~2 dB spread between ranges — that is levelled. Driving it to 0 dB flattens the delivery and lifts room tone for nothing.
- Room tone is the real ceiling on a boost, not clipping. Before committing a large gain, compare the boosted take's internal pause against a pause elsewhere in the cut; if the boosted one is now the louder pause, back off.

## Editor sub-agent brief (multi-take selection)

```
You are editing a <type> video. Pick the best take of each beat and assemble
chronologically by beat, not clip order.
INPUTS: takes_packed.md; narrative context (2 sentences); speaker note;
expected structure (archetype or invent); verbal slips to avoid; target runtime;
intended script when roteiro.md exists ("Texto para gravar" — one paragraph =
one beat, in order; pick the best take per paragraph, set "beat" to it, and
report paragraphs no take covers or covered twice; ad-libs that improve on the
script are allowed, say so in "reason").
Archetypes: launch (HOOK→PROBLEM→SOLUTION→BENEFIT→EXAMPLE→CTA); tutorial
(INTRO→SETUP→STEPS→GOTCHAS→RECAP); interview (Q→A→FOLLOWUP…); essay
(COLD-OPEN→THESIS→POINTS→COUNTER→CONCLUSION→CTA); vlog; or invent.
RULES: edges on word boundaries; pad 30–200ms; prefer ≥400ms silences; keep
unavoidable slips only if no better take (note in "reason"); if over budget,
drop a beat or trim tails and report.
OUTPUT (JSON array, no prose):
[{"source":"C0103","start":2.42,"end":6.85,"beat":"HOOK","quote":"…","reason":"…"}]
```

For a single long source (longform), the main context can pick cuts directly from `takes_packed.md`; for sources > ~30 min, delegate to the sub-agent so the full transcript never enters the main context.

## EDL format (Phase 1)

```json
{
  "version": 1,
  "sources": {"C0103": "/abs/path/C0103.MP4"},
  "grade": "eq=contrast=1.06:saturation=1.05",
  "voice_master": true,
  "aspect": "9:16",
  "jcut": {"lead_frames": 5, "tail_trim_frames": 2},
  "ranges": [
    {"source": "C0103", "start": 2.42, "end": 6.85, "beat": "HOOK",
     "quote": "…", "reason": "…", "gain_db": 0, "crop_x": 0.46, "crop_y": 0.5,
     "chapter": "Only on longform section openers"}
  ],
  "total_duration_s": 87.4
}
```

`grade`: preset name, raw filter, or `"auto"` — normally whatever `detect_color.py`
returned. `chapter` fields feed `chapters.py` (longform).

`aspect`: optional output format, one of `"9:16"` (1080×1920), `"16:9"`
(1920×1080), `"4:5"` (1080×1350) or `"1:1"` (1080×1080). It comes from the
Formato card. `render.py` crops every take to it **from the source** (never
letterbox) and scales. Omit it to keep the footage's own orientation.
- **Place the crop per take with `crop_x` / `crop_y`** (0 = left/top, 0.5 =
  centre, 1 = right/bottom). Measure it on a frame of that take
  (`contact_sheet.py`, or `face_track.py` on the source), and keep the face in
  the upper third. A horizontal → 9:16 crop keeps only ~32% of the width, so a
  speaker who is off-centre is lost at 0.5.
- The player's view toggle (Original / 9:16 / 16:9) only shows a centre crop.
  The render uses your per-take values.
- Phase 2 must build at the same size: `edit-data.json` `width`/`height`. A
  16:9 edit uses the longform track.

`jcut`: optional. **Omit it and the J-cut runs with the defaults** (lead 5f, tail
trim up to 2f); `false` butt-joins instead. After a render, `render.py` adds a
`jcut_timeline` array — the real per-take video/audio offsets in the output. That
block, not `Σ(end−start)`, is the timeline Phase 2 and the preview must use.

`audio_source` (per range) + `sync` (top level): picture from `source`, sound from
another recording of the same moment — a second camera, a lav or a phone used as
recorder. Measure first with `sync_sources.py <primary> <others…> --edit-dir <edit>`
(names = the EDL `sources` keys); it writes `synchronization.json` (other_time =
offset_s + scale·primary_time; scale ≠ 1 only when the clocks drift more than a
frame). `render.py` reads `"sync"` (default `<edit>/synchronization.json`) and maps
each range's audio through it, composing through the primary when the picture
source is not the primary; `audio_offset_s` is a manual trim on top. Fades,
`gain_db`, voice master and the J-cut are unchanged. Measured: offsets within 0.1 ms,
0.1% drift recovered, the synced render within 0.01 ms of a native one. `verify_cut`
and the caption transcript still assume each range's own `source`: transcribe the
cut, not the sources, when ranges use `audio_source`.

`gain_db`: per-range level correction in dB, sized by `voice_levels.py`. Applied at
extraction, before the edge fades, with a limiter on any boost so a loud syllable
inside a quiet take cannot clip. This is the fix for an under-level take — not a
global compressor, which would pump the good takes to rescue the bad one.
Cap around +12 dB: past that the room tone rises with the voice and the take
starts sounding like a different microphone.

---

## Delegating work to subagents — runtime-aware models

Use the current host's available model names. Preserve the user's selected
frontier model for creative direction. Never request an unavailable model from
another harness or imply that a model name guarantees visual quality. Delegate
only when the user or active workflow authorizes it; otherwise do the work here.

# PHASE 2 — read the track reference (after the gate)

The cut is approved and the user picked the style in the UI (`preview_style.json`)
→ load **one** track file below (what the toolbox is), then **read
`references/director.md`** (the director's pass: theme, beat map, scene plan for
approval, depth/placement measured per item, hero words, lettering, motion,
transitions, sound, light, retention, pre-delivery checklist), and build exactly
what was picked.
If `<edit>/roteiro.md` exists, its "Mapa de edição" is the starting scene plan:
re-time it to the real cut, drop rows whose line was not kept, and still show it
for approval.

- **Vertical / Reels / TikTok / Shorts → read `references/shortform.md`.** Karaoke captions, static hook headline, dynamic camera, inserts, behind-the-subject, SFX, soundtrack.
- **Horizontal / YouTube / tutorial / vlog → read `references/longform.md`.** Retention cut is there too (read it BEFORE Phase 1 on longform jobs), B-roll, lower-thirds, chapter cards, callouts, .srt + chapters, soundtrack.

Both tracks: scaffold with one `cp -R` of the template, describe the video in `public/edit-data.json`, verify with montage stills, render, loudnorm, deliver `edit/final.mp4`. Load the `remotion-best-practices` skill when writing any Remotion code (CustomGraphics).

## Custo da edição (every edit, when final.mp4 is delivered)

After `timer.py <edit> stop` and the Phase-3 caption, as the edit's last step,
run `uv run python helpers/cost_report.py <edit>` (last, so the caption's
tokens are counted). It sums the real token usage of this edit's window from the Claude
Code transcripts (subagents included, deduped per API response, priced from
`helpers/pricing.json`) plus `<edit>/costs_extra.json` (paid image or video
generation, credits), and writes `<edit>/cost.json` — the preview header shows
it next to the stopwatch. Report the total in chat with the time, and append it
to `project.md`. Refresh `pricing.json` from the `claude-api` skill when a model
is reported as unpriced. Concurrent sessions in the same window are counted
too; `--session <id>` isolates one.

# PHASE 3 — Publication caption (always last, every edit)

Right after `final.mp4` is delivered, **read `references/post-caption.md`** and
write `<edit>/post.json`: caption per network (Instagram, TikTok, YouTube Shorts;
LinkedIn when the user posts there), YouTube title, hashtags, search keywords.
A Phase-0 `roteiro.md` carries a "Legenda do post" draft — refine it, don't
start over.
Set `"post": "post.json"` + `"phase": 4` in `state.json` — the **Postagem** tab
unlocks, where the user edits, toggles hashtags and copies. No gate before it;
it ships in the same turn as the final render. The user's profile
(`~/.cortai/perfil.md`: voice, CTA, @, base hashtags) overrides the defaults in
that reference; with no profile, write neutral copy (no handles, niche or CTA invented).

## Memory — `project.md`

Append one section per session at `<edit>/project.md`:

```markdown
## Session N — YYYY-MM-DD
**Phase reached:** …  **Strategy:** …
**Decisions:** takes, cuts, grade (LOG?), layer choices + why
**Outstanding:** deferred items
```

On startup, read it if it exists and summarize the last session in one sentence before asking whether to continue.

## Anti-patterns
- Every mistake under **Cut craft** — Whisper times as edges, cutting at a word's
  offset, judging level by the transcript, sizing `gain_db` off a range average,
  chasing the low-run numbers to zero, fixing one quiet take with a global
  compressor. They are stated there as procedure; this is the reminder that they
  are also the way Phase 1 goes wrong.
- Committing a grade without the one-frame candidates montage + user pick.
- Shipping a `cut.mp4` that is not tagged bt709/tv — Phase 2 will re-interpret it and the approved grade drifts.
- Butt-joining the takes. The J-cut is the default; `--no-jcut` is a deliberate exception, not a shortcut.
- Tightening a J-cut seam by raising the lead. That buys tightness by shoving the picture deeper into the incoming take's speech. Trim the outgoing TAIL instead.
- A fixed tail trim. It must be bounded by the silence actually measured at that range's end, or it eventually cuts a word off.
- `adelay` in milliseconds when placing overlapped audio, or `-shortest` on the mux. `adelay`'s integer-ms rounding leaves the mix a fraction short of the video and `-shortest` then amputates whole FRAMES of picture — and whether it bites depends on which way the numbers round, so it passes by luck until it doesn't. Delay in samples (`=NS`), and pin the length with `-t`.
- Re-transcribing cached sources; re-rendering Phase 1 when only Phase 2 changed.
- Launching the preview without arming `watch_edits.py` in the same turn. This
  is the one failure mode where the user reasonably believes they handed you a
  decision and you never got it — the toast says saved, the file is written, and
  no one is reading it.
- Applying `preview_edits.json` blindly — validate new edges against `speech_regions.py` first (flag clipped words to the user).
- Asking "NORMAL ou LOG?", or assuming the profile without running `detect_color.py`. It reads the answer off the file; ask only on `confidence: low`.
