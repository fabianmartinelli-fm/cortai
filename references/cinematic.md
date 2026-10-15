# Cinematic explanatory editing — Cortaí

Use for an explicit cinematic / motion graphics request or the
`vidro-claro-cinematico` preset. Source: Fabian's editorial feedback, 2026-10-11.

## Brief and authorization

Latest chat direction overrides saved settings, including accentUsed. Keep the
original preview_style.json; record requested overrides and their source. A
specific revision request authorizes rebuilding; do not ask for the same approval.
Preserve prior final and edit configuration under edit/versions/ before replacing.

## Direction, not decoration

Write a scene map: time, spoken idea, viewer takeaway, composition, source,
entrance, internal animation, reading hold, exit and sound. For an explanatory
tech reel, target 45–75% meaningful visual support, adapting to the actual speech.
Flag unmotivated static stretches longer than 6–8 seconds. Use at least four
appropriate visual forms: host, full-screen diagram, real screen capture,
comparison, large type or a demonstration. A card title alone is not a new form.

Show causality: a context meter fills; a file exceeds its read limit; duplicate
rules diverge; scoped rules route to the affected folder; before/after bars share
a scale. Do not replace meaning with random particles or stock AI imagery.
Keep the host for trust, transitions and personal testimony. Preserve the voice
and its natural cadence; do not speed it up merely to reach a duration target.

## Type, colour and glass

Use the selected accent everywhere it carries meaning, as ONE palette variable.
At 1080×1920 start captions at 68–80 px, major headings at 90–120 px and hero
numbers at 140–200 px. Shorten text before shrinking. These are starting values,
not permission to overflow. Render at 360 px phone width and check every label.
For Instagram Reels at 1080×1920 keep captions and critical headlines away from
UI: start headings around y=290; captions stay within x=90–880 and y=290–1230.
These limits apply to captions/headlines, NOT the whole animated canvas. Never
shrink an entire explanatory scene to fit above a lower caption. Keep graphics
large across the frame; compose or move the caption to another safe band, such
as below the heading and above the main illustration. Review actual text clashes.
Backgrounds, screenshots, diagrams and secondary scene material may extend below
the caption and into the lower canvas, as explicitly requested by Fabian.
Use motivated lateral/bottom-up scene moves; keep text readable during the hold.
The bottom 35% reference comes from Meta’s Reels ads guide; organic UI varies.
Never apply blurred text-shadow/filter to captions or inherit it on active words.
Source: https://d3m889aznlr23d.cloudfront.net/img/events/458925814/assets/e042d2be.reels_ads_guide1.pdf
Check the source wardrobe and wall: black-on-black cover panels fail contrast.
A light or accent headline above the face may be better than a chest label.

Glass needs layered transparency, edge highlights, shadow and something behind
it. Never sacrifice contrast for blur. Alternating dark and light explanatory
scenes is allowed. Keep texture quiet; no essential tiny copy or crowded interface.
Real screenshots establish provenance; reproduce the important command in large
editable type instead of expecting viewers to read a whole desktop screenshot.

## Motion and audio

Each scene has entrance (8–18 frames), a semantic transformation, a reading hold
and a motivated exit. Use easing and occasional perspective/parallax; every
movement must help attention. Render motion samples, not just stills.
Map actual music waveform beats/onsets. Record nominal tempo versus measured
phase. Snap nearby graphics entrances to a beat only when it preserves speech
meaning. Cue SFX on the exact visual onset; do not scatter generic whooshes.
Use an audio arc with restrained percussion, lifts at payoffs and dips for voice.
Voice stays intelligible. Measure the encoded output for true peak and loudness.
Never assume a universal one-frame video lag: measure each renderer/source pair.

Remotion is the compositor. CustomGraphics.tsx is the extension point; store
windows and content in edit-data.json so the timeline can display them. Blender
is optional for an object or camera move that materially improves the explanation;
render an asset and composite in Remotion. It is not a quality badge.

## Accuracy

Inspect the public source when a repository/product is named. Capture the real
page; do not fabricate terminal output or pretend an illustrative diagram is a
live run. If sources and speech conflict, ask about the specific claim while
continuing independent design. Do not overwrite the speaker's number silently.
Keep literal CLI commands: `/harness-audit diagnose` is not the caption
“diagnóstico”; `/context` is not “barra context”. Scan commands, filenames and
proper names before rendering. Update canonical caption data and preview together.

## Delivery gates

- Meaning: each graphic explains the adjacent line; figures traced to their source.
- Variety: composition coverage measured; static stretches reviewed deliberately.
- Type: cover and all scene peaks reviewed at phone width; no overlap or clipping.
- Motion: review moving samples at entrance, peak and exit, including mid-video.
- Sound: music and SFX events share the scene cue map; voice remains clear.
- Encoding: final duration, colours, picture/voice sync, true peak and black frames.
- Interaction: original choices retained, explicit overrides visible, final preview
  and posting copy refer to the new version. Preserve previous render for comparison.

Record what was actually checked. Numeric correctness cannot certify taste,
retention, or a guarantee that viewers watch to the end.

Metadata preflight: `python helpers/cinematic_audit.py <edit>/remotion/public/edit-data.json --out <edit>/cinematic-audit.json`. Review warnings with an editorial reason. This helper never substitutes for watching the result.
