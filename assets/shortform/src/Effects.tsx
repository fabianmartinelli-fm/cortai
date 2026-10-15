/**
 * EFFECTS — whole-picture moves built on the person matte. DATA-DRIVEN.
 *
 * `effects[]` in edit-data.json, one entry per window, `type` picks the effect:
 *   frameBreak      the speaker framed in a photo/phone/card, then breaks out of it
 *   orbit           logos/words circling the head: behind it on the back arc,
 *                   in front on the front arc
 *   pullBackReveal  start tight, pull back: the cut lands in a phone, on a wall of
 *                   frames or under a big title
 *   vertigo         dolly zoom: the speaker holds, the room shrinks behind him
 * group 2 — AI/tech editorial:
 *   headlineWall    a tilted wall of press clippings behind him (or full screen,
 *                   then he cuts back in front); one headline lands in front
 *   uiWorld         he steps back into a dark product canvas; UI panels float
 *                   behind him (under the matte) and in front of him
 *   coverStory      a magazine cover: masthead behind the head, cover lines,
 *                   issue line, barcode, paper grain — the frame-0 cover
 * group 3 — style:
 *   glassType       one hero word in frosted glass: it refracts the live picture
 *                   behind it, specular edge + inner lips; behind the head or
 *                   over the hair
 *   doodleBoil      hand-drawn marks (circle, arrow, underline, star, bracket,
 *                   handwritten word) drawn on, then boiling on twos
 *   paperCut        collage: the speaker cut out with a white paper border on
 *                   kraft/colour paper, torn strips behind, stop-motion stickers
 *
 * (maskReveal, the transition, lives with the flashes in CustomGraphics.tsx.)
 * Every window is mounted at round(start*fps)+LAG (the picture's one-frame lag,
 * same as Stage), except a window at start 0, which starts ON frame 0. frameBreak, pullBackReveal and vertigo redraw the WHOLE
 * picture (opaque); orbit draws over the live cut. Either way stage items and
 * inserts must not overlap an effect window. Hook and captions stay on top.
 * No `effects` key = nothing here renders and the edit is byte-identical.
 *
 * Matte: `matte.src` (full-length, frame 0 = cut frame 0) unless the effect
 * names its own `matte` file (frame 0 = the effect's start, like behind[]).
 * pullBackReveal needs no matte.
 */
import React from 'react';
import {AbsoluteFill, Img, OffthreadVideo, Sequence, staticFile, interpolate, spring, Easing, useCurrentFrame, useVideoConfig, delayRender, continueRender} from 'remotion';
import {loadFont} from '@remotion/google-fonts/Poppins';
import {loadFont as loadPlayfair} from '@remotion/google-fonts/PlayfairDisplay';
import {loadFont as loadBaskerville} from '@remotion/google-fonts/LibreBaskerville';
import {loadFont as loadInter} from '@remotion/google-fonts/Inter';
import {loadFont as loadCaveat} from '@remotion/google-fonts/Caveat';
import {fitText, measureText} from '@remotion/layout-utils';
import {C, Icon, MONO, alpha} from './stage/info/shared';
import editData from '../public/edit-data.json';
import personData from '../public/person_box.json';
import {DynamicVideo, cameraAt, Sfx} from './Main';
import {PresetBackdrop, ACCENT} from './Stage';
import type {BackdropPreset} from './Stage';

const poppins = loadFont('normal', {weights: ['800', '900']});
const {fontFamily} = poppins;

const LAG = 1;
const clampOpt = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
// the curves of director.md §5.1: entries ease-out expo, on-screen moves in-out
const outExpo = Easing.bezier(0.16, 1, 0.3, 1);
const inOut = Easing.bezier(0.65, 0, 0.35, 1);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ---------- data ----------------------------------------------------------------
type FxSfx = {src: string; at: number; volume?: number};
export type FxBg = {kind: 'blur' | 'color' | 'image' | 'preset'; color?: string; src?: string; preset?: BackdropPreset};
type FxBase = {start: number; end: number; matte?: string; sfx?: FxSfx[]};
export type FrameBreakFx = FxBase & {
  type: 'frameBreak';
  frame?: 'photo' | 'phone' | 'card';
  breakAt?: number; // absolute seconds; default 35% into the window
  scale?: number; // picture size inside the frame (default 0.78)
  bg?: FxBg; // default blur
};
export type OrbitItem = {logo?: string; text?: string; at?: number};
export type OrbitFx = FxBase & {
  type: 'orbit';
  items: OrbitItem[]; // 2–6
  speed?: number; // revolutions per second (default 0.2)
  radius?: number; // × head width (default 0.85, capped to stay in frame)
  tilt?: number; // ry/rx of the ring (default 0.26)
  size?: number; // logo plate px at the front (default 150)
  makeRoom?: boolean; // open the camera to 1.0× (default true)
};
export type PullBackFx = FxBase & {
  type: 'pullBackReveal';
  to: 'phone' | 'wall' | 'title';
  title?: string; // 'title' (required) / 'phone' (optional, above the phone)
  tiles?: string[]; // 'wall': 8 images around the cut; default = other moments of the cut
  fromScale?: number; // the tight start, × the normal framing (default 1.12)
  pullFrames?: number; // default 24
  exit?: 'return' | 'cut'; // default 'return'
  bg?: FxBg;
};
export type VertigoFx = FxBase & {
  type: 'vertigo';
  amount?: number; // room scale vs the speaker: plate 0.7–0.92 (default 0.76), image/preset any (default 1.3)
  bg?: FxBg; // default = the original room ("plate")
  exit?: 'return' | 'cut';
};
// group 2 (AI/tech editorial)
export type Headline = {text: string; source: string; logo?: string; date?: string};
export type HeadlineWallFx = FxBase & {
  type: 'headlineWall';
  headlines: Headline[]; // 4–9; the wall cycles them, so 5+ reads best
  highlight?: number; // index of the punch headline (lands in front, accent marker)
  highlightAt?: number; // absolute seconds; default 40% into the window
  highlightY?: number; // centre of the highlight, 0–1 of height (default: the band above the head)
  mode?: 'behind' | 'full'; // default behind
  returnAt?: number; // full: absolute seconds the speaker cuts back in (default 55%)
  exit?: 'return' | 'cut';
  makeRoom?: boolean; // default true
};
export type UiPanel = {
  kind: 'chat' | 'prompt' | 'card' | 'code' | 'status';
  text?: string; // chat / prompt / status
  from?: 'user' | 'ai'; // chat (default user)
  title?: string; // card eyebrow · code filename · ai name
  lines?: string[]; // card checklist · code lines ("›"/"$" = command, "✓" = ok)
  placeholder?: string; // prompt
  side?: 'left' | 'right' | 'center';
  depth?: 'back' | 'front'; // default back (under the matte)
  y?: number; // panel centre, 0–1 of height
  at?: number; // absolute seconds
  until?: number; // absolute seconds it leaves (default: the window's exit)
};
export type UiWorldFx = FxBase & {
  type: 'uiWorld';
  panels: UiPanel[]; // 2–6
  bg?: FxBg; // default = the dark product canvas
  speakerScale?: number; // the speaker steps back into the world: 0.7–1 (default 0.84)
  exit?: 'return' | 'cut';
  makeRoom?: boolean; // default true
};
export type CoverStoryFx = FxBase & {
  type: 'coverStory';
  masthead: string; // ONE word, ≤ 8 letters, set behind the head
  lines?: string[]; // cover lines; [0] = the lead (big), ≤ 3
  kicker?: string; // issue line, left ("EDIÇÃO ESPECIAL")
  date?: string; // issue line, right ("OUT 2026 · Nº 07")
  barcode?: boolean | string; // true or 13 digits
  color?: string; // masthead colour (default accent)
  linesTop?: number; // px, top of the cover-line column (default: 70px under the masthead)
  linesWidth?: number; // px (default 370 — the strip left of the face)
  exit?: 'return' | 'cut';
  makeRoom?: boolean; // default true
};
// group 3 (style)
export type GlassTypeFx = FxBase & {
  type: 'glassType';
  text: string; // ONE word (two short ones at most), ≤ 12 letters
  depth?: 'behind' | 'front'; // default behind: the head overlaps the word's lower half
  y?: number; // centre of the letters, 0–1 of height (default: the band at the hairline, either depth)
  size?: number; // px cap (default 280; the word is fitted to the width under it)
  tint?: string; // glass colour (default neutral); the accent = coloured glass
  frost?: number; // blur of the refracted picture, px (default 14)
  backing?: 'soft' | 'none'; // a soft dark pool behind the word (default soft)
  exit?: 'return' | 'cut';
  makeRoom?: boolean; // default true
};
export type DoodleKind = 'circle' | 'arrow' | 'underline' | 'star' | 'bracket' | 'word';
export type DoodleAnchor = 'face' | 'aboveHead' | 'leftOfHead' | 'rightOfHead' | 'chin' | 'chest';
export type Doodle = {
  kind: DoodleKind;
  at?: number; // absolute seconds: the draw starts here (default: staggered from the start)
  until?: number; // absolute seconds it erases (default: the window's end)
  anchor?: DoodleAnchor; // where it sits, from person_box (default per kind)
  x?: number; // 0–1 of width, overrides the anchor
  y?: number; // 0–1 of height
  dx?: number; // px nudges after the anchor
  dy?: number;
  w?: number; // px: circle/star/underline width, arrow length, word height
  h?: number; // px: circle/bracket height
  rotate?: number; // deg
  dir?: number; // arrow: the direction it travels, deg (0 = pointing right; default toward the head)
  bend?: number; // arrow: curvature, −0.5…0.5 (default 0.22)
  side?: 'left' | 'right'; // bracket: which way it opens (default: toward the head)
  text?: string; // word: ≤ 14 chars
  color?: string;
};
export type DoodleBoilFx = FxBase & {
  type: 'doodleBoil';
  marks: Doodle[]; // 1–4
  color?: string; // default accent
  stroke?: number; // px (default 11)
  boil?: number; // frames per drawing (default 2 = "on twos"; 3 = slower boil)
};
export type PaperSticker = {
  text?: string; // ≤ 18 chars
  logo?: string; // a library file, shown untouched
  x?: number; // centre, 0–1 (default: alternating left/right in the top band)
  y?: number;
  at?: number;
  until?: number;
  rotate?: number; // deg (default ±3–5, alternating)
  paper?: string; // label colour (default white)
  ink?: string; // text colour (default near-black)
  size?: number; // font px (default 60)
  tape?: boolean; // a strip of masking tape on top (default: every other one)
};
export type PaperStrip = {y: number; h?: number; color?: string; angle?: number};
export type PaperCutFx = FxBase & {
  type: 'paperCut';
  paper?: 'kraft' | 'cream' | 'color'; // default kraft
  color?: string; // 'color' paper (default accent)
  strips?: PaperStrip[] | false; // torn bands behind him (default one accent band at the head)
  stickers?: PaperSticker[]; // 0–4, stop-motion in
  speakerScale?: number; // 0.7–1 (default 0.86)
  tilt?: number; // deg (default −1.2)
  border?: number; // the white paper margin round him, px (default 14)
  exit?: 'return' | 'cut';
  makeRoom?: boolean; // default true
};
export type Effect = FrameBreakFx | OrbitFx | PullBackFx | VertigoFx | HeadlineWallFx | UiWorldFx | CoverStoryFx | GlassTypeFx | DoodleBoilFx | PaperCutFx;

const ED = editData as unknown as {effects?: Effect[]; matte?: {src: string}};
export const EFFECTS: Effect[] = ED.effects ?? [];

// ---------- the speaker's head, from person_box.json -----------------------------
type PersonData = {rows: number; box: (number[] | null)[]; profile: (number[] | null)[][]};
const PD = personData as unknown as PersonData;
type Head = {cx: number; top: number; chin: number; w: number}; // canvas px

// Head = the top rows of the silhouette until the width jumps (the shoulders).
function headSrc(i0: number): {cx: number; top: number; chin: number; w: number} | null {
  if (!PD.box?.length) return null;
  const i = Math.max(0, Math.min(PD.box.length - 1, i0));
  const prof = PD.profile[i];
  const b = PD.box[i];
  if (!prof || !b) return null;
  const n = PD.rows || prof.length;
  const k0 = prof.findIndex((r) => !!r);
  if (k0 < 0) return null;
  let k1 = Math.min(n, k0 + Math.ceil(n * 0.3));
  for (let k = k0 + 3; k < Math.min(n, k0 + Math.ceil(n * 0.45)); k++) {
    const a = prof[k - 1];
    const c = prof[k];
    if (a && c && c[1] - c[0] > 1.25 * (a[1] - a[0])) {
      k1 = k;
      break;
    }
  }
  const rows = prof.slice(k0, k1).filter((r): r is number[] => !!r);
  if (!rows.length) return null;
  return {
    cx: rows.reduce((s, r) => s + (r[0] + r[1]) / 2, 0) / rows.length,
    top: b[1],
    chin: k1 / n,
    w: Math.max(...rows.map((r) => r[1] - r[0])),
  };
}

// mean head over [from, from+total) in canvas px, through the live camera
function headOver(from: number, total: number, W: number, H: number, fps: number): Head {
  let n = 0;
  const acc = {cx: 0, top: 0, chin: 0, w: 0};
  for (let f = 0; f < total; f += 3) {
    const g = from + f;
    const h = headSrc(g - LAG);
    if (!h) continue;
    const {S, tx, ty} = cameraAt(g, W, H, fps);
    acc.cx += tx + h.cx * W * S;
    acc.top += ty + h.top * H * S;
    acc.chin += ty + h.chin * H * S;
    acc.w += h.w * W * S;
    n++;
  }
  if (!n) return {cx: W / 2, top: H * 0.17, chin: H * 0.47, w: W * 0.42};
  return {cx: acc.cx / n, top: acc.top / n, chin: acc.chin / n, w: acc.w / n};
}

// ---------- shared layers ---------------------------------------------------------
// The camera picture (cut + base camera) scaled by k about (px,py). Muted: the
// base cut under the window already plays the voice.
const Picture: React.FC<{from: number; k: number; px: number; py: number; src?: string; startFrom?: number; transparent?: boolean; style?: React.CSSProperties}> = ({
  from, k, px, py, src = 'cut.mp4', startFrom, transparent, style,
}) => (
  <AbsoluteFill style={style}>
    <AbsoluteFill style={{transformOrigin: '0 0', transform: `translate(${(px * (1 - k)).toFixed(2)}px, ${(py * (1 - k)).toFixed(2)}px) scale(${k.toFixed(5)})`}}>
      <DynamicVideo src={src} frameOffset={from} startFrom={startFrom ?? from} transparent={transparent} muted />
    </AbsoluteFill>
  </AbsoluteFill>
);

const matteOf = (e: Effect, from: number) =>
  e.matte ? {src: e.matte, startFrom: 0} : ED.matte ? {src: ED.matte.src, startFrom: from} : null;

const FxBackground: React.FC<{bg?: FxBg; from: number}> = ({bg, from}) => {
  const b = bg ?? {kind: 'blur'};
  if (b.kind === 'color') return <AbsoluteFill style={{background: b.color ?? '#0b0d12'}} />;
  if (b.kind === 'image') return <Img src={staticFile(b.src!)} style={{position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover'}} />;
  if (b.kind === 'preset') return <PresetBackdrop preset={b.preset ?? 'studio'} />;
  // the room itself, out of focus and pulled down: always available, always matches
  return (
    <AbsoluteFill style={{background: '#0b0c10'}}>
      <Picture from={from} k={1.18} px={540} py={760} style={{filter: 'blur(38px) brightness(0.42) saturate(0.85)'}} />
    </AbsoluteFill>
  );
};

type Rect = {x: number; y: number; w: number; h: number};
const insetOf = (r: Rect, W: number, H: number, radius = 0) =>
  `inset(${r.y.toFixed(1)}px ${(W - r.x - r.w).toFixed(1)}px ${(H - r.y - r.h).toFixed(1)}px ${r.x.toFixed(1)}px${radius ? ` round ${radius.toFixed(1)}px` : ''})`;

// photo = white print border · phone = black bezel + island · card = glass edge
const FRAME_STYLE = {
  photo: {border: 16, radius: 6, color: '#f4f1ea', shadow: '0 30px 80px rgba(0,0,0,0.55)'},
  phone: {border: 20, radius: 64, color: '#0d0d0f', shadow: '0 30px 90px rgba(0,0,0,0.6)'},
  card: {border: 3, radius: 38, color: 'rgba(255,255,255,0.32)', shadow: '0 30px 80px rgba(0,0,0,0.5)'},
} as const;

const FrameShell: React.FC<{r: Rect; kind: keyof typeof FRAME_STYLE; opacity: number}> = ({r, kind, opacity}) => {
  const s = FRAME_STYLE[kind];
  return (
    <div
      style={{
        position: 'absolute', left: r.x - s.border, top: r.y - s.border, width: r.w + 2 * s.border, height: r.h + 2 * s.border,
        borderRadius: s.radius + s.border, background: s.color, boxShadow: s.shadow, opacity,
      }}
    />
  );
};

const Island: React.FC<{r: Rect; opacity: number}> = ({r, opacity}) => (
  <div style={{position: 'absolute', left: r.x + r.w / 2 - 88, top: r.y + 22, width: 176, height: 50, borderRadius: 25, background: '#000', opacity}} />
);

// ---------- 1. frameBreak ---------------------------------------------------------
const FrameBreak: React.FC<{e: FrameBreakFx; from: number; total: number}> = ({e, from, total}) => {
  const f = useCurrentFrame();
  const {width: W, height: H, fps} = useVideoConfig();
  const head = React.useMemo(() => headOver(from, total, W, H, fps), [from, total, W, H, fps]);
  const kind = e.frame ?? 'photo';
  const st = FRAME_STYLE[kind];
  const s = e.scale ?? 0.78;
  const px = W / 2;
  const py = (head.top + head.chin) / 2; // shrink about the face: it barely moves
  const enter = interpolate(f, [0, 14], [0, 1], {...clampOpt, easing: outExpo});
  const exit = interpolate(f, [total - 12, total], [0, 1], {...clampOpt, easing: inOut});
  const shrink = enter * (1 - exit);
  const k = 1 + (s - 1) * shrink;
  const breakF = e.breakAt !== undefined ? Math.round((e.breakAt - e.start) * fps) : Math.round(total * 0.35);
  const bp = spring({frame: f - breakF, fps, config: {damping: 20, mass: 0.8}}) * (1 - exit);
  // the frame before the break = exactly the picture; after = tighter, its top
  // edge below the brow, sides in, so head and shoulders stand outside it
  const P: Rect = {x: px * (1 - k), y: py * (1 - k), w: W * k, h: H * k};
  const headTop = py + (head.top - py) * k;
  const headH = (head.chin - head.top) * k;
  const R1: Rect = (() => {
    // sides in a touch (the shoulders graze the edge), top under the brow
    const x = P.x + P.w * 0.045;
    const y = Math.max(P.y, headTop + headH * 0.42);
    return {x, y, w: P.w * 0.91, h: P.y + P.h * 0.97 - y};
  })();
  const R: Rect = {x: lerp(P.x, R1.x, bp), y: lerp(P.y, R1.y, bp), w: lerp(P.w, R1.w, bp), h: lerp(P.h, R1.h, bp)};
  // he steps toward the lens as the frame lets go
  const kz = k * (1 + 0.06 * bp);
  const radius = st.radius * shrink;
  const m = matteOf(e, from);
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <FxBackground bg={e.bg} from={from} />
      <FrameShell r={R} kind={kind} opacity={shrink} />
      <Picture from={from} k={kz} px={px} py={py} style={{clipPath: insetOf(R, W, H, radius)}} />
      {kind === 'phone' ? <Island r={R} opacity={shrink} /> : null}
      {m ? (
        <Picture
          from={from} k={kz} px={px} py={py} src={m.src} startFrom={m.startFrom} transparent
          // everything above the frame's bottom edge: head + shoulders spill out
          style={{clipPath: `inset(0px 0px ${(H - R.y - R.h).toFixed(1)}px 0px)`, filter: bp > 0.01 ? `drop-shadow(0 ${(14 * bp).toFixed(1)}px ${(22 * bp).toFixed(1)}px rgba(0,0,0,${(0.35 * bp).toFixed(2)}))` : undefined}}
        />
      ) : null}
    </AbsoluteFill>
  );
};

// ---------- 2. orbit --------------------------------------------------------------
const OrbitChip: React.FC<{it: OrbitItem; size: number}> = ({it, size}) =>
  it.logo ? (
    // a logo sits untouched on a neutral plate (shortform.md → Brand logos)
    <div style={{width: size, height: size, borderRadius: size * 0.26, background: '#fff', boxShadow: '0 14px 34px rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
      <Img src={staticFile(it.logo)} style={{width: size * 0.66, height: size * 0.66, objectFit: 'contain'}} />
    </div>
  ) : (
    <div style={{fontFamily, fontWeight: 800, fontSize: size * 0.36, color: '#fff', whiteSpace: 'nowrap', padding: `${size * 0.12}px ${size * 0.26}px`, borderRadius: 999, background: 'rgba(16,17,22,0.86)', border: '1.5px solid rgba(255,255,255,0.16)', boxShadow: '0 14px 34px rgba(0,0,0,0.35)', letterSpacing: -0.5}}>
      {it.text}
    </div>
  );

const Orbit: React.FC<{e: OrbitFx; from: number; total: number}> = ({e, from, total}) => {
  const f = useCurrentFrame();
  const {width: W, height: H, fps} = useVideoConfig();
  const head = React.useMemo(() => headOver(from, total, W, H, fps), [from, total, W, H, fps]);
  const items = e.items.slice(0, 6);
  const n = items.length;
  // ring high on the head: the front arc crosses the hairline/forehead, never
  // the eyes or mouth; rx is kept inside the frame so no item leaves the canvas
  const size = e.size ?? 150;
  const cx = head.cx;
  const cy = head.top + (head.chin - head.top) * 0.12;
  const rx = Math.min(Math.max(280, head.w * (e.radius ?? 0.85)), Math.min(cx, W - cx) - size * 0.6);
  const ry = rx * (e.tilt ?? 0.26);
  const placed = items.map((it, i) => {
    const atF = it.at !== undefined ? Math.round((it.at - e.start) * fps) : i * 6;
    const inP = spring({frame: f - atF, fps, config: {damping: 16, mass: 0.7}});
    const outP = interpolate(f, [total - 10 + (n - 1 - i) * -2, total - (n - 1 - i) * 2], [0, 1], {...clampOpt, easing: Easing.in(Easing.cubic)});
    // each item is born on a SIDE of the head (right, left, right…) on its own
    // word, so the name is seen as it is said, then rides the ring round
    const th = (i % 2 ? Math.PI : 0) + (2 * Math.PI * (e.speed ?? 0.2) * (f - atF)) / fps;
    const r = lerp(0.55, 1, inP) * (1 + 0.25 * outP);
    const x = cx + rx * r * Math.cos(th);
    const y = cy + ry * r * Math.sin(th);
    const d = (Math.sin(th) + 1) / 2; // 0 back … 1 front
    const op = clamp01(inP * 1.6) * (1 - outP);
    return {it, x, y, d, op, sc: (0.62 + 0.38 * d) * lerp(0.9, 1, inP), front: Math.sin(th) > 0, i};
  });
  const draw = (front: boolean) =>
    placed
      .filter((p) => p.front === front && p.op > 0.001)
      .sort((a, b) => a.d - b.d)
      .map((p) => (
        <div
          key={p.i}
          style={{
            position: 'absolute', left: p.x, top: p.y, transform: `translate(-50%, -50%) scale(${p.sc.toFixed(4)})`, opacity: p.op,
            filter: `blur(${((1 - p.d) * 3.5).toFixed(2)}px) brightness(${(0.72 + 0.28 * p.d).toFixed(3)})`,
          }}
        >
          <OrbitChip it={p.it} size={size} />
        </div>
      ));
  const m = matteOf(e, from);
  return (
    <AbsoluteFill>
      {draw(false)}
      {m ? <DynamicVideo src={m.src} frameOffset={from} startFrom={m.startFrom} transparent muted /> : null}
      {draw(true)}
    </AbsoluteFill>
  );
};
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

// ---------- 3. pullBackReveal -----------------------------------------------------
const WALL = {cols: 3, rows: 3, k: 0.31, gap: 24};

const PullBack: React.FC<{e: PullBackFx; from: number; total: number}> = ({e, from, total}) => {
  const f = useCurrentFrame();
  const {width: W, height: H, fps} = useVideoConfig();
  const pullF = e.pullFrames ?? 24;
  const pull = interpolate(f, [0, pullF], [0, 1], {...clampOpt, easing: outExpo});
  const back = e.exit === 'cut' ? 0 : interpolate(f, [total - 12, total], [0, 1], {...clampOpt, easing: inOut});
  const p = pull * (1 - back);
  // target rect of the picture
  const T: Rect =
    e.to === 'wall'
      ? {x: (W - W * WALL.k) / 2, y: (H - H * WALL.k) / 2, w: W * WALL.k, h: H * WALL.k}
      : e.to === 'phone'
        ? {x: (W - W * 0.6) / 2, y: 430, w: W * 0.6, h: H * 0.6}
        : {x: (W - W * 0.56) / 2, y: 720, w: W * 0.56, h: H * 0.56};
  // tight start: a punch-in on the window's first frame, then the pull back
  const k0 = e.fromScale ?? 1.12;
  const kStart = lerp(k0, 1, back); // the return lands on the plain framing
  const k = lerp(kStart, T.w / W, p);
  // picture rect: full canvas (scaled about its centre) → T
  const R: Rect = {x: lerp((W - W * kStart) / 2, T.x, p), y: lerp((H - H * kStart) / 2, T.y, p), w: W * k, h: H * k};
  // the wall keeps drifting toward the viewer after it lands (alive, not frozen)
  const drift = e.to === 'wall' ? interpolate(f, [pullF, total], [1, 1.04], clampOpt) : 1;
  const radius = (e.to === 'phone' ? 46 : e.to === 'wall' ? 14 : 30) * p;
  const titleIn = interpolate(f, [pullF - 8, pullF + 6], [0, 1], {...clampOpt, easing: outExpo}) * (1 - back);
  const tiles = e.to === 'wall' ? Array.from({length: WALL.cols * WALL.rows}, (_, i) => i).filter((i) => i !== 4) : [];
  const tileRect = (i: number): Rect => {
    const c = (i % WALL.cols) - 1;
    const r = Math.floor(i / WALL.cols) - 1;
    return {x: T.x + c * (T.w + WALL.gap), y: T.y + r * (T.h + WALL.gap), w: T.w, h: T.h};
  };
  const dur = (editData as {durationSec: number}).durationSec;
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#07080b'}}>
      <AbsoluteFill style={{transform: `scale(${drift})`, transformOrigin: '50% 50%'}}>
        {e.to === 'wall' ? (
          <AbsoluteFill style={{background: '#07080b'}} />
        ) : (
          <AbsoluteFill style={{opacity: p}}>
            <FxBackground bg={e.bg} from={from} />
          </AbsoluteFill>
        )}
        {tiles.map((i, j) => {
          const r = tileRect(i);
          // tiles fade up as the camera clears them
          const op = interpolate(p, [0.35, 1], [0, 1], clampOpt);
          const src = e.tiles?.[j];
          return (
            <div key={i} style={{position: 'absolute', left: r.x, top: r.y, width: r.w, height: r.h, borderRadius: radius, overflow: 'hidden', opacity: op, filter: 'brightness(0.55) saturate(0.6)'}}>
              {src ? (
                <Img src={staticFile(src)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
              ) : (
                <OffthreadVideo src={staticFile('cut.mp4')} muted startFrom={Math.round(((0.08 + 0.11 * j) * dur) % dur * fps)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
              )}
            </div>
          );
        })}
        {e.to !== 'wall' ? <FrameShell r={R} kind={e.to === 'phone' ? 'phone' : 'card'} opacity={p} /> : null}
        {e.to === 'wall' ? (
          <div style={{position: 'absolute', left: R.x - 5, top: R.y - 5, width: R.w + 10, height: R.h + 10, borderRadius: radius + 5, border: `4px solid ${ACCENT}`, opacity: interpolate(p, [0.6, 1], [0, 1], clampOpt), boxShadow: `0 0 50px ${ACCENT}66`}} />
        ) : null}
        <AbsoluteFill style={{clipPath: insetOf(R, W, H, radius), boxShadow: '0 30px 80px rgba(0,0,0,0.5)'}}>
          <AbsoluteFill style={{transformOrigin: '0 0', transform: `translate(${R.x.toFixed(2)}px, ${R.y.toFixed(2)}px) scale(${k.toFixed(5)})`}}>
            <DynamicVideo frameOffset={from} startFrom={from} muted />
          </AbsoluteFill>
        </AbsoluteFill>
        {e.to === 'phone' ? <Island r={R} opacity={p} /> : null}
      </AbsoluteFill>
      {e.title && e.to !== 'wall' ? (
        <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center', paddingTop: e.to === 'phone' ? 210 : 300}}>
          <div
            style={{
              fontFamily, fontWeight: 900, color: '#fff', textAlign: 'center', letterSpacing: -2, lineHeight: 0.98,
              fontSize: e.to === 'phone' ? 78 : 112, maxWidth: 920, padding: '0 40px',
              opacity: titleIn, translate: `0px ${((1 - titleIn) * 28).toFixed(1)}px`, textShadow: '0 8px 30px rgba(0,0,0,0.5)',
            }}
          >
            {e.title}
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

// ---------- 4. vertigo ------------------------------------------------------------
// Plate (default, no `bg`): the window opens with a punch-in on the whole shot to
// Z = 1/amount, then only the ROOM eases back to 1× while the speaker (matte)
// holds at Z. The room's own copy of the speaker is always smaller than the
// matte, so it never peeks out, and no scale ever drops below 1× — no edge, no
// filler. With a clean `bg` (image/preset/color) the room scales 1 → amount
// either way and the speaker stays at the normal framing.
const Vertigo: React.FC<{e: VertigoFx; from: number; total: number}> = ({e, from, total}) => {
  const f = useCurrentFrame();
  const {width: W, height: H, fps} = useVideoConfig();
  const head = React.useMemo(() => headOver(from, total, W, H, fps), [from, total, W, H, fps]);
  const plate = !e.bg;
  const amount = plate ? clamp(e.amount ?? 0.76, 0.7, 0.92) : e.amount ?? 1.3;
  const exitF = e.exit === 'cut' ? 0 : 10;
  const move = interpolate(f, [0, total - exitF], [0, 1], {...clampOpt, easing: inOut});
  const back = exitF ? interpolate(f, [total - exitF, total], [0, 1], {...clampOpt, easing: inOut}) : 0;
  const p = move * (1 - back);
  const Z = plate ? 1 / amount : 1;
  const kFg = lerp(Z, 1, back);
  const kBg = plate ? lerp(Z, 1, move) : lerp(1, amount, p);
  const px = head.cx;
  const py = (head.top + head.chin) / 2;
  const m = matteOf(e, from);
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
      {plate ? (
        <Picture from={from} k={kBg} px={px} py={py} style={{filter: `saturate(${(1 - 0.3 * p).toFixed(3)}) brightness(${(1 - 0.12 * p).toFixed(3)})`}} />
      ) : (
        <AbsoluteFill style={{transformOrigin: `${px}px ${py}px`, transform: `scale(${kBg.toFixed(5)})`}}>
          <FxBackground bg={e.bg} from={from} />
        </AbsoluteFill>
      )}
      {/* the room closes in: a vignette that tightens with the move */}
      <AbsoluteFill style={{background: `radial-gradient(ellipse at ${px.toFixed(0)}px ${py.toFixed(0)}px, transparent 35%, rgba(0,0,0,${(0.5 * p).toFixed(3)}) 100%)`}} />
      {m ? <Picture from={from} k={kFg} px={px} py={py} src={m.src} startFrom={m.startFrom} transparent /> : null}
    </AbsoluteFill>
  );
};
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// =================================================================================
// GROUP 2 — AI / tech editorial: headlineWall · uiWorld · coverStory
// =================================================================================
const playfair = loadPlayfair('normal', {weights: ['700', '900']});
const SERIF = playfair.fontFamily;
const {fontFamily: NEWS} = loadBaskerville('normal', {weights: ['400', '700']});
const {fontFamily: SANS} = loadInter('normal', {weights: ['500', '600', '700']});

// The matte edge carries a few px of the original room; over a NEW background
// (wall, world) that reads as a light halo on the hair. Choke the soft alpha
// edge (a < ~0.35 drops out, the rest is pushed solid) before compositing.
const Choke: React.FC<{id: string}> = ({id}) => (
  <svg width={0} height={0} style={{position: 'absolute'}}>
    <filter id={id} colorInterpolationFilters="sRGB">
      <feComponentTransfer>
        <feFuncA type="linear" slope={1.9} intercept={-0.62} />
      </feComponentTransfer>
    </filter>
  </svg>
);

// static paper grain (a print has a fixed texture; animated grain = film)
const Grain: React.FC<{id: string; opacity?: number}> = ({id, opacity = 0.09}) => (
  <svg width="100%" height="100%" style={{position: 'absolute', inset: 0, opacity, mixBlendMode: 'overlay', pointerEvents: 'none'}}>
    <filter id={id}>
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={7} stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>
    <rect width="100%" height="100%" filter={`url(#${id})`} />
  </svg>
);

// window-relative frame of an absolute `at` (seconds); default when missing
const atFrame = (at: number | undefined, e: FxBase, fps: number, dflt: number) =>
  at !== undefined ? Math.round((at - e.start) * fps) : dflt;

// ---------- 5. headlineWall ------------------------------------------------------
// A wall of press clippings in three columns, tilted, larger than the canvas (no
// edge ever shows), each column drifting at its own speed. `behind`: the wall
// replaces the room and the speaker (matte) stays in front. `full`: the wall
// takes the whole frame, then the speaker cuts back in front of it at returnAt.
// The highlight clipping lands IN FRONT on highlightAt with an accent marker
// sweep; the rest of the wall dims and softens.
const WALL_COL = 400;
const WALL_GAP = 26;
const WALL_TILT = -5;

const Clipping: React.FC<{h: Headline; dark?: boolean; size?: number; marker?: number; width: number}> = ({h, dark, size = 40, marker = 0, width}) => {
  const ink = dark ? '#f4f1ea' : '#121317';
  const s = size / 40;
  return (
    <div
      style={{
        width, boxSizing: 'border-box', padding: `${28 * s}px ${30 * s}px ${32 * s}px`, borderRadius: 6 * s,
        background: dark ? '#15161a' : '#f4f1ea', color: ink,
        boxShadow: dark ? '0 1px 0 rgba(255,255,255,0.06) inset, 0 24px 50px rgba(0,0,0,0.45)' : '0 1px 0 rgba(255,255,255,0.7) inset, 0 24px 50px rgba(0,0,0,0.42), 0 3px 8px rgba(0,0,0,0.25)',
      }}
    >
      <div style={{display: 'flex', alignItems: 'center', gap: 12 * s, marginBottom: 16 * s}}>
        {h.logo ? <Img src={staticFile(h.logo)} style={{height: 34 * s, width: 34 * s, objectFit: 'contain'}} /> : null}
        <div style={{fontFamily: SANS, fontWeight: 700, fontSize: 24 * s, letterSpacing: '0.12em', textTransform: 'uppercase', opacity: 0.85, flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>
          {h.source}
        </div>
        {h.date ? <div style={{fontFamily: MONO, fontSize: 22 * s, opacity: 0.55}}>{h.date}</div> : null}
      </div>
      <div style={{height: 2 * s, background: ink, opacity: 0.85, marginBottom: 18 * s}} />
      <div style={{fontFamily: NEWS, fontWeight: 700, fontSize: size, lineHeight: 1.14, letterSpacing: -0.3 * s}}>
        <span
          style={{
            // a highlighter stroke sweeping under the words, left → right
            backgroundImage: `linear-gradient(${alpha(ACCENT, 0.55)}, ${alpha(ACCENT, 0.55)})`, backgroundRepeat: 'no-repeat',
            backgroundPosition: '0 88%', backgroundSize: `${(marker * 100).toFixed(1)}% 0.42em`,
            boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone',
          }}
        >
          {h.text}
        </span>
      </div>
    </div>
  );
};

const HeadlineWall: React.FC<{e: HeadlineWallFx; from: number; total: number}> = ({e, from, total}) => {
  const f = useCurrentFrame();
  const {width: W, height: H, fps} = useVideoConfig();
  const list = e.headlines.slice(0, 9);
  const hi = e.highlight !== undefined && list[e.highlight] ? e.highlight : -1;
  const rest = list.filter((_, i) => i !== hi);
  const pool = rest.length ? rest : list;
  const full = e.mode === 'full';
  const hiF = atFrame(e.highlightAt, e, fps, Math.round(total * 0.4));
  const retF = full ? atFrame(e.returnAt, e, fps, Math.round(total * 0.55)) : 0;
  const exitF = e.exit === 'cut' ? 0 : 12;
  // full = a hard cut to the wall (a fade through a half-built wall reads as a
  // dip to black); behind = the wall fades up behind him
  const wallIn = full ? 1 : interpolate(f, [0, 10], [0, 1], {...clampOpt, easing: outExpo});
  const wallOut = exitF ? interpolate(f, [total - 10, total], [0, 1], {...clampOpt, easing: inOut}) : 0;
  const hp = hi >= 0 ? spring({frame: f - hiF, fps, config: {damping: 18, mass: 0.8}}) : 0;
  const hiOut = exitF ? interpolate(f, [total - exitF, total - 4], [0, 1], {...clampOpt, easing: Easing.in(Easing.cubic)}) : 0;
  const marker = interpolate(f, [hiF + 8, hiF + 22], [0, 1], {...clampOpt, easing: outExpo});
  const back = f >= retF; // the speaker is in front (always, in behind mode)
  const dim = Math.max(hp * 0.5, back ? 0.18 : 0);
  // camera: a slow push on the whole wall
  const push = interpolate(f, [0, total], [1.0, 1.06], clampOpt);
  const t = f / fps;
  const cols = [0, 1, 2].map((c) => {
    const n = 7;
    const items = Array.from({length: n}, (_, r) => ({h: pool[(r * 3 + c * 2) % pool.length], dark: (r + c) % 3 === 1, r}));
    // parallax: each column at its own speed, the middle one against the others
    const y = (c === 1 ? -260 : -120 + c * 40) + (c === 1 ? 1 : -1) * (14 + c * 5) * t;
    return {c, items, y};
  });
  const wallW = 3 * WALL_COL + 2 * WALL_GAP;
  const m = matteOf(e, from);
  // the highlight: big, in front, centred; in full mode it rides lower once the
  // speaker is back so it clears his face
  const hiW = Math.min(880, W - 120);
  const head = React.useMemo(() => headOver(from, total, W, H, fps), [from, total, W, H, fps]);
  // default home of the highlight: the band above the head, its bottom edge
  // grazing the hair (the bottom band belongs to the captions). Height estimated
  // from the text length (60px Baskerville ≈ 0.5em per char).
  const hiH = 130 + Math.ceil((hi >= 0 ? list[hi].text.length : 0) / ((hiW - 72) / 30)) * 68;
  const topY = clamp(head.top + 40 - hiH / 2, 110 + hiH / 2, H * 0.5);
  const home = e.highlightY !== undefined ? H * e.highlightY : topY;
  // full: centred while the wall is alone, then it moves home as he cuts back in
  const rp = full ? interpolate(f, [retF, retF + 12], [0, 1], {...clampOpt, easing: inOut}) : 1;
  const hiY = lerp(H * 0.47, home, rp);
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <Choke id="fx-wall-choke" />
      <AbsoluteFill style={{opacity: wallIn * (1 - wallOut), background: '#0b0c0f'}}>
        <AbsoluteFill style={{transform: `scale(${push.toFixed(4)})`, filter: dim > 0.01 ? `brightness(${(1 - dim * 0.75).toFixed(3)}) blur(${(dim * 4).toFixed(2)}px)` : undefined}}>
          <div style={{position: 'absolute', left: (W - wallW) / 2, top: -260, width: wallW, height: H + 520, display: 'flex', gap: WALL_GAP, transform: `rotate(${WALL_TILT}deg)`, transformOrigin: '50% 50%'}}>
            {cols.map(({c, items, y}) => (
              <div key={c} style={{width: WALL_COL, display: 'flex', flexDirection: 'column', gap: WALL_GAP, transform: `translateY(${y.toFixed(2)}px)`}}>
                {items.map(({h, dark, r}) => {
                  // cascade: row by row, columns 2f apart, the whole wall in ≤ 15f
                  const d = Math.min(14, r * 2 + c * 2);
                  const k = interpolate(f, [d, d + 14], [0, 1], {...clampOpt, easing: outExpo});
                  return (
                    <div key={r} style={{opacity: full ? 0.35 + 0.65 * k : k, transform: `translateY(${((1 - k) * 90).toFixed(1)}px) scale(${(0.96 + 0.04 * k).toFixed(4)})`}}>
                      <Clipping h={h} dark={dark} width={WALL_COL} />
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </AbsoluteFill>
        {/* depth behind the speaker: the wall falls off toward the edges */}
        <AbsoluteFill style={{background: 'radial-gradient(ellipse 75% 60% at 50% 45%, rgba(0,0,0,0) 40%, rgba(0,0,0,0.55) 100%)'}} />
      </AbsoluteFill>
      {m && back ? (
        <Picture from={from} k={1} px={0} py={0} src={m.src} startFrom={m.startFrom} transparent style={{filter: 'url(#fx-wall-choke)'}} />
      ) : null}
      {hi >= 0 && hp > 0.001 ? (
        <div
          style={{
            position: 'absolute', left: (W - hiW) / 2, top: hiY, width: hiW,
            opacity: clamp01(hp * 1.8) * (1 - hiOut),
            transform: `translateY(-50%) translateY(${((1 - hp) * 140 + hiOut * 40).toFixed(1)}px) rotate(${lerp(-6, -1.5, hp).toFixed(3)}deg) scale(${lerp(0.9, 1, hp).toFixed(4)})`,
          }}
        >
          <Clipping h={list[hi]} size={60} marker={marker} width={hiW} />
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

// ---------- 6. uiWorld -------------------------------------------------------------
// The room gives way to a dark product canvas; UI panels float at two depths:
// `back` under the matte (they pass behind the speaker), `front` over him. A slow
// camera drift moves the layers at different rates (parallax), each panel bobs
// on its own phase. Panels enter on their `at` and play their own micro-motion:
// the prompt types, the code runs line by line, the AI answer streams in.
// phone sizes (director.md 4.1): essential copy ≥ 40px, sub-labels ≥ 32, credits 28
const PANEL_W = {chat: 820, prompt: 860, card: 620, code: 720, status: 0} as const;
const UI = {bg: 'rgba(20,22,27,0.94)', line: 'rgba(255,255,255,0.09)', text: '#f2f3f5', sub: '#9aa0ab'};

const Bezel: React.FC<{children: React.ReactNode; r?: number; style?: React.CSSProperties}> = ({children, r = 30, style}) => (
  // outer hairline tray + inner core (concentric radii), soft layered shadow
  <div style={{padding: 6, borderRadius: r + 6, background: 'rgba(255,255,255,0.045)', border: `1px solid ${UI.line}`, boxShadow: '0 40px 80px rgba(3,4,7,0.55), 0 10px 24px rgba(3,4,7,0.35)', ...style}}>
    <div style={{borderRadius: r, background: UI.bg, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.07)', overflow: 'hidden'}}>{children}</div>
  </div>
);

const Caret: React.FC<{f: number; on?: boolean}> = ({f, on}) => (
  <span style={{display: 'inline-block', width: 4, height: '1em', background: ACCENT, verticalAlign: '-0.14em', marginLeft: 3, opacity: on || Math.floor(f / 8) % 2 === 0 ? 1 : 0}} />
);

const PanelBody: React.FC<{p: UiPanel; f: number}> = ({p, f}) => {
  // f = frames since the panel's entry
  const text = p.text ?? '';
  if (p.kind === 'prompt') {
    const t0 = 10;
    const n = Math.max(0, Math.min(text.length, Math.floor((f - t0) * 1.4)));
    const done = n >= text.length;
    const send = spring({frame: f - (t0 + Math.ceil(text.length / 1.4) + 6), fps: 30, config: {damping: 12, mass: 0.6}});
    return (
      <Bezel r={44}>
        <div style={{display: 'flex', alignItems: 'center', gap: 20, padding: '20px 20px 20px 34px'}}>
          <div style={{flex: 1, fontFamily: MONO, fontSize: 40, lineHeight: 1.3, color: n ? UI.text : UI.sub}}>
            {n ? text.slice(0, n) : p.placeholder ?? 'Pergunte qualquer coisa'}
            <Caret f={f} on={!done} />
          </div>
          <div style={{flexShrink: 0, width: 76, height: 76, borderRadius: 99, background: done ? ACCENT : 'rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `scale(${(1 + 0.12 * send * (1 - send)).toFixed(4)})`}}>
            <Icon name="arrow" size={38} color={done ? '#fff' : UI.sub} sw={2.6} style={{transform: 'rotate(-90deg)'}} />
          </div>
        </div>
      </Bezel>
    );
  }
  if (p.kind === 'code') {
    const lines = p.lines ?? (text ? [text] : []);
    return (
      <Bezel r={22}>
        <div style={{display: 'flex', alignItems: 'center', gap: 10, padding: '16px 22px', borderBottom: `1px solid ${UI.line}`}}>
          {['#ff5f57', '#febc2e', '#28c840'].map((c) => <div key={c} style={{width: 14, height: 14, borderRadius: 99, background: c, opacity: 0.85}} />)}
          <div style={{marginLeft: 12, fontFamily: MONO, fontSize: 28, color: UI.sub}}>{p.title ?? 'terminal'}</div>
        </div>
        <div style={{padding: '18px 28px 22px', fontFamily: MONO, fontSize: 40, lineHeight: 1.42, color: UI.text}}>
          {lines.map((l, i) => {
            const a = 8 + i * 9;
            const n = Math.max(0, Math.min(l.length, Math.floor((f - a) * 2.2)));
            if (f < a) return <div key={i} style={{opacity: 0}}>{l || ' '}</div>;
            const ok = l.startsWith('✓');
            return (
              <div key={i} style={{whiteSpace: 'pre', color: ok ? C.ok : l.startsWith('›') || l.startsWith('$') ? UI.text : UI.sub}}>
                {l.startsWith('›') || l.startsWith('$') ? <span style={{color: ACCENT}}>{l[0]}</span> : null}
                {(l.startsWith('›') || l.startsWith('$') ? l.slice(1, n) : l.slice(0, n)) || ' '}
              </div>
            );
          })}
        </div>
      </Bezel>
    );
  }
  if (p.kind === 'card') {
    const lines = p.lines ?? [];
    return (
      <Bezel r={30}>
        <div style={{padding: '28px 34px 30px'}}>
          {p.title ? <div style={{fontFamily: SANS, fontWeight: 700, fontSize: 32, letterSpacing: '0.1em', textTransform: 'uppercase', color: UI.sub, marginBottom: 18}}>{p.title}</div> : null}
          {lines.map((l, i) => {
            const k = interpolate(f, [8 + i * 4, 16 + i * 4], [0, 1], {...clampOpt, easing: outExpo});
            return (
              <div key={i} style={{display: 'flex', alignItems: 'center', gap: 18, marginTop: i ? 16 : 0, opacity: k, transform: `translateX(${((1 - k) * 18).toFixed(1)}px)`}}>
                <div style={{flexShrink: 0, width: 46, height: 46, borderRadius: 99, background: alpha(ACCENT, 0.16), display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
                  <Icon name="check" size={28} color={ACCENT} sw={3} p={k} />
                </div>
                <div style={{fontFamily: SANS, fontWeight: 600, fontSize: 42, lineHeight: 1.18, color: UI.text}}>{l}</div>
              </div>
            );
          })}
        </div>
      </Bezel>
    );
  }
  if (p.kind === 'status') {
    return (
      <div style={{display: 'inline-flex', alignItems: 'center', gap: 14, padding: '16px 28px 16px 22px', borderRadius: 99, background: UI.bg, border: `1px solid ${UI.line}`, boxShadow: '0 24px 50px rgba(3,4,7,0.5)', fontFamily: SANS, fontWeight: 600, fontSize: 40, color: UI.text, whiteSpace: 'nowrap'}}>
        <div style={{width: 16, height: 16, borderRadius: 99, background: C.ok, boxShadow: `0 0 0 ${(6 + 4 * Math.sin(f / 6)).toFixed(1)}px ${alpha(C.ok, 0.18)}`}} />
        {text}
      </div>
    );
  }
  // chat — user = right-hand pill; ai = answer with avatar, streamed by word
  const ai = p.from === 'ai';
  if (!ai) {
    return (
      <div style={{display: 'flex', justifyContent: 'flex-end'}}>
        <div style={{maxWidth: '100%', background: '#2b2f38', borderRadius: '36px 36px 10px 36px', padding: '24px 34px 26px', fontFamily: SANS, fontWeight: 500, fontSize: 44, lineHeight: 1.26, color: '#fff', boxShadow: '0 30px 60px rgba(3,4,7,0.5)', border: `1px solid ${UI.line}`}}>
          {text}
        </div>
      </div>
    );
  }
  const words = text.split(' ');
  const typing = f < 14;
  const shown = typing ? 0 : Math.min(words.length, Math.floor((f - 14) / 2) + 1);
  return (
    <Bezel r={30}>
      <div style={{padding: '20px 30px 24px'}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 14, marginBottom: 10}}>
          <div style={{width: 44, height: 44, borderRadius: 13, background: `linear-gradient(135deg, ${ACCENT}, ${alpha(ACCENT, 0.55)})`}} />
          <div style={{fontFamily: SANS, fontWeight: 600, fontSize: 32, color: UI.sub}}>{p.title ?? 'Assistente'}</div>
        </div>
        {typing ? (
          <div style={{display: 'flex', gap: 12, height: 56, alignItems: 'center'}}>
            {[0, 1, 2].map((i) => <div key={i} style={{width: 14, height: 14, borderRadius: 99, background: UI.sub, opacity: 0.35 + 0.65 * Math.max(0, Math.sin((f - i * 3) / 3))}} />)}
          </div>
        ) : (
          <div style={{fontFamily: SANS, fontWeight: 500, fontSize: 44, lineHeight: 1.26, color: UI.text}}>
            {words.map((w, i) => <span key={i} style={{opacity: i < shown ? 1 : 0}}>{w + ' '}</span>)}
          </div>
        )}
      </div>
    </Bezel>
  );
};

const WorldBg: React.FC<{drift: number}> = ({drift}) => (
  <AbsoluteFill style={{background: '#08090c'}}>
    {/* two soft light pools (accent warm, cool counter-light) + a dot grid */}
    <AbsoluteFill style={{transform: `translateX(${(drift * 0.3).toFixed(2)}px)`, background: `radial-gradient(60% 38% at 18% 22%, ${alpha(ACCENT, 0.22)}, transparent 70%), radial-gradient(55% 40% at 88% 70%, rgba(90,130,255,0.16), transparent 70%)`}} />
    <AbsoluteFill
      style={{
        transform: `translateX(${(drift * 0.5).toFixed(2)}px)`, opacity: 0.5,
        backgroundImage: 'radial-gradient(rgba(255,255,255,0.16) 1.4px, transparent 1.6px)', backgroundSize: '44px 44px',
        maskImage: 'radial-gradient(ellipse 80% 70% at 50% 45%, #000 30%, transparent 100%)', WebkitMaskImage: 'radial-gradient(ellipse 80% 70% at 50% 45%, #000 30%, transparent 100%)',
      }}
    />
  </AbsoluteFill>
);

const sideFeather = (W: number, k: number) => {
  const x0 = (W / 2) * (1 - k);
  const fe = 40 + 900 * (1 - k); // wider feather the more he steps back
  return `linear-gradient(90deg, transparent ${x0.toFixed(1)}px, #000 ${(x0 + fe).toFixed(1)}px, #000 ${(W - x0 - fe).toFixed(1)}px, transparent ${(W - x0).toFixed(1)}px)`;
};

const UiWorld: React.FC<{e: UiWorldFx; from: number; total: number}> = ({e, from, total}) => {
  const f = useCurrentFrame();
  const {width: W, height: H, fps} = useVideoConfig();
  const panels = e.panels.slice(0, 6);
  const exitF = e.exit === 'cut' ? 0 : 12;
  // order matters: the world comes up over the unscaled room first (6f), THEN he
  // steps back (12f); on the way out he steps forward first, then the world goes.
  // Scaling while the room still shows would ghost or show the plate's edge.
  const inW = interpolate(f, [0, 6], [0, 1], {...clampOpt, easing: outExpo});
  const outW = exitF ? interpolate(f, [total - 7, total], [0, 1], {...clampOpt, easing: inOut}) : 0;
  const sIn = interpolate(f, [4, 16], [0, 1], {...clampOpt, easing: outExpo});
  const sOut = exitF ? interpolate(f, [total - 17, total - 6], [0, 1], {...clampOpt, easing: inOut}) : 0;
  // camera drift: one slow in-out pan across the window
  const drift = lerp(-1, 1, interpolate(f, [0, total], [0, 1], {...clampOpt, easing: inOut})) * 18;
  const m = matteOf(e, from);
  // he steps back into the world: the speaker (and, under the fading world, his
  // plate) scale about the bottom centre, so the body stays on the bottom edge
  const w01 = inW * (1 - outW);
  const skT = clamp(e.speakerScale ?? 0.84, 0.7, 1);
  const sk = lerp(1, skT, sIn * (1 - sOut));
  // where his head ends up after the step back: the front slot sits on it
  const head = React.useMemo(() => headOver(from, total, W, H, fps), [from, total, W, H, fps]);
  const headTop = H - (H - head.top) * skT;
  let nb = 0;
  let nf = 0;
  const placed = panels.map((p, i) => {
    const front = p.depth === 'front';
    const j = front ? nf++ : nb++;
    const side = p.side ?? (front ? 'center' : j % 2 ? 'right' : 'left');
    const w = PANEL_W[p.kind] || undefined;
    // defaults: back panels stack down the band above the head; front panels
    // share ONE slot in that same band, its BOTTOM edge resting on the hair
    // (never the face, never the caption band at y ≈ 1280–1520). The back
    // panels recede while a front one is up (below). `until` hands the slot over.
    const bottomAnchored = front && p.y === undefined;
    const y = bottomAnchored ? headTop + 26 : H * (p.y ?? (front ? 0.2 : 0.105 + 0.135 * j));
    const a = atFrame(p.at, e, fps, 6 + i * 4);
    const k = spring({frame: f - a, fps, config: {damping: 17, mass: 0.8}});
    const u = p.until !== undefined ? atFrame(p.until, e, fps, total) : total;
    const endF = Math.min(total - 8, u);
    const out = exitF || u < total ? interpolate(f, [endF - 8 + (front ? 0 : 2), endF], [0, 1], {...clampOpt, easing: Easing.in(Easing.cubic)}) : 0;
    const dir = side === 'right' ? 1 : side === 'left' ? -1 : 0;
    const par = front ? -1.4 : 0.6; // front layer moves against the camera, back with it
    const bob = Math.sin((f / fps) * 1.3 + i * 1.7) * (front ? 7 : 5);
    const x = side === 'left' ? (front ? 44 : 36) : side === 'right' ? W - (w ?? 0) - (front ? 44 : 36) : (W - (w ?? 0)) / 2;
    return {p, i, front, side, w, x, y, a, k, out, dir, par, bob, bottomAnchored};
  });
  // focus pull: while a front panel is up the back layer sinks (dims, softens,
  // steps back) so the one thing to read is the front one
  const fv = Math.max(0, ...placed.filter((q) => q.front && f >= q.a - 1).map((q) => clamp01(q.k * 1.6) * (1 - q.out)));
  const draw = (front: boolean) =>
    placed
      .filter((q) => q.front === front && f >= q.a - 1 && q.out < 1)
      .map((q) => (
        <div
          key={q.i}
          style={{
            position: 'absolute', top: q.y, width: q.w, ...(q.w ? {left: q.x} : q.side === 'right' ? {right: 44} : q.side === 'left' ? {left: 44} : {left: '50%'}),
            opacity: clamp01(q.k * 1.6) * (1 - q.out),
            transform: `translateX(${(q.side === 'center' && !q.w ? '-50%' : '0px')}) translate(${(drift * q.par + q.dir * (1 - q.k) * 60 + q.dir * q.out * 40).toFixed(1)}px, calc(${q.bottomAnchored ? '-100%' : '-50%'} + ${((1 - q.k) * 50 + q.bob).toFixed(1)}px)) scale(${(lerp(0.94, 1, q.k) * (q.front ? 1 : 0.94)).toFixed(4)})`,
            filter: q.front ? undefined : 'brightness(0.86)',
          }}
        >
          <PanelBody p={q.p} f={f - q.a} />
        </div>
      ));
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <Choke id="fx-ui-choke" />
      <AbsoluteFill style={{opacity: w01}}>
        {e.bg ? <FxBackground bg={e.bg} from={from} /> : <WorldBg drift={drift} />}
        <AbsoluteFill style={fv > 0.001 ? {transform: `scale(${(1 - 0.05 * fv).toFixed(4)})`, transformOrigin: '50% 18%', filter: `blur(${(5 * fv).toFixed(2)}px) brightness(${(1 - 0.5 * fv).toFixed(3)})`} : undefined}>
          {draw(false)}
        </AbsoluteFill>
      </AbsoluteFill>
      {m ? (
        <Picture
          from={from} k={sk} px={W / 2} py={H} src={m.src} startFrom={m.startFrom} transparent
          // scaled down, the shoulders end where the source frame ended: feather
          // those two straight edges into the dark world (a key-lit figure, no seam)
          style={{filter: w01 > 0.02 ? 'url(#fx-ui-choke)' : undefined, ...(sk < 0.9999 ? {maskImage: sideFeather(W, sk), WebkitMaskImage: sideFeather(W, sk)} : {})}}
        />
      ) : null}
      <AbsoluteFill style={{opacity: 1 - outW}}>{draw(true)}</AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- 7. coverStory ----------------------------------------------------------
// A magazine cover over the live speaker: a masthead word sized to the full
// width, set BEHIND the head (matte) so the head overlaps its lower half; issue
// line above it; cover lines in the lower-left, above the caption band; an
// optional barcode; static paper grain over everything. At frame 0 (start 0)
// the masthead and the lead line are already up: the first frame is the cover.
const Barcode: React.FC<{code: string}> = ({code}) => {
  const digits = code.replace(/\D/g, '').padEnd(13, '7').slice(0, 13);
  const bars = digits.split('').flatMap((d, i) => [1 + (+d % 3), 1 + ((+d + i) % 2), 1 + ((+d * 7 + i) % 4), 1]);
  let x = 0;
  return (
    <div style={{background: '#fff', padding: '10px 12px 6px', borderRadius: 3, boxShadow: '0 10px 24px rgba(0,0,0,0.35)'}}>
      <svg width={150} height={70} viewBox={`0 0 ${bars.reduce((a, b) => a + b, 0)} 70`} preserveAspectRatio="none" style={{display: 'block'}}>
        {bars.map((b, i) => {
          const r = i % 2 === 0 ? <rect key={i} x={x} y={0} width={b} height={70} fill="#111" /> : null;
          x += b;
          return r;
        })}
      </svg>
      <div style={{fontFamily: MONO, fontSize: 18, color: '#111', textAlign: 'center', letterSpacing: 2, marginTop: 2}}>{digits}</div>
    </div>
  );
};

const CoverStory: React.FC<{e: CoverStoryFx; from: number; total: number}> = ({e, from, total}) => {
  const f = useCurrentFrame();
  const {width: W, height: H, fps} = useVideoConfig();
  const head = React.useMemo(() => headOver(from, Math.min(total, 45), W, H, fps), [from, total, W, H, fps]);
  // the masthead is measured once the serif is in: fit it to the full width
  const [size, setSize] = React.useState<number | null>(null);
  const word = e.masthead.toUpperCase();
  React.useEffect(() => {
    const h = delayRender('coverStory masthead');
    playfair.waitUntilDone().then(() => {
      const {fontSize} = fitText({text: word, withinWidth: W - 2 * 60, fontFamily: SERIF, fontWeight: '900', letterSpacing: '-0.02em'});
      setSize(Math.min(fontSize, 420));
      continueRender(h);
    });
  }, [word, W]);
  const instant = e.start <= 0.05;
  const exitF = e.exit === 'cut' ? 0 : 10;
  const out = exitF ? interpolate(f, [total - exitF, total], [0, 1], {...clampOpt, easing: inOut}) : 0;
  const enter = (d: number, dur = 12) => interpolate(f, [d, d + dur], [0, 1], {...clampOpt, easing: outExpo});
  const mk = instant ? 1 : enter(0, 16);
  const settle = interpolate(f, [0, 30], [1.03, 1], {...clampOpt, easing: outExpo});
  const S = size ?? 300;
  // cap height of Playfair ≈ 0.71em; the head top crosses the letters ~60% of
  // the way down, so the word stays readable and the head still overlaps it
  const baseY = Math.max(130 + S * 0.71, head.top + S * 0.71 * 0.4);
  const capTop = baseY - S * 0.71;
  const lines = e.lines ?? [];
  const m = matteOf(e, from);
  const accent = e.color ?? ACCENT;
  const row = instant ? 1 : enter(4, 10);
  return (
    <AbsoluteFill>
      {/* top scrim so the issue line and the masthead hold on a bright wall */}
      <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.12) 22%, rgba(0,0,0,0) 34%)', opacity: 1 - out}} />
      {size !== null ? (
        <div
          style={{
            position: 'absolute', left: 0, width: W, top: capTop - S * 0.24, textAlign: 'center', fontFamily: SERIF, fontWeight: 900, fontSize: S, lineHeight: 1,
            letterSpacing: '-0.02em', color: accent, opacity: mk * (1 - out),
            transform: `translateY(${(-out * 50).toFixed(1)}px) scale(${settle.toFixed(4)})`, transformOrigin: '50% 100%',
          }}
        >
          {word}
        </div>
      ) : null}
      {m ? <DynamicVideo src={m.src} frameOffset={from} startFrom={m.startFrom} transparent muted /> : null}
      {/* issue line above the masthead */}
      <div style={{position: 'absolute', left: 48, right: 48, top: Math.max(64, capTop - S * 0.24 - 4), display: 'flex', justifyContent: 'space-between', fontFamily: SANS, fontWeight: 700, fontSize: 26, letterSpacing: '0.16em', textTransform: 'uppercase', color: '#fff', opacity: row * (1 - out), transform: `translateY(${((1 - row) * -12).toFixed(1)}px)`, textShadow: '0 2px 12px rgba(0,0,0,0.35)'}}>
        <span>{e.kicker ?? ''}</span>
        <span>{e.date ?? ''}</span>
      </div>
      {/* cover lines: a column on the left, over the shoulder, between the
          masthead and the caption band (captions keep the bottom band) */}
      <AbsoluteFill style={{background: 'linear-gradient(90deg, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.18) 30%, rgba(0,0,0,0) 45%)', opacity: 1 - out}} />
      <div style={{position: 'absolute', left: 48, top: e.linesTop ?? baseY + 70, width: e.linesWidth ?? 370, display: 'flex', flexDirection: 'column', gap: 22}}>
        {lines.map((l, i) => {
          const k = i === 0 && instant ? 1 : enter((instant ? 6 : 8) + i * 4);
          const lo = interpolate(f, [total - exitF - 2 + i * 2, total - 2], [0, 1], {...clampOpt, easing: Easing.in(Easing.cubic)});
          return (
            <div key={i} style={{opacity: k * (exitF ? 1 - lo : 1), transform: `translateY(${((1 - k) * 26 + lo * 20).toFixed(1)}px)`}}>
              {i > 0 ? <div style={{width: 64, height: 4, background: accent, marginBottom: 14}} /> : null}
              <div
                style={{
                  fontFamily: i === 0 ? fontFamily : SANS, fontWeight: i === 0 ? 900 : 600, fontSize: i === 0 ? 56 : 40, lineHeight: i === 0 ? 1.0 : 1.18,
                  letterSpacing: i === 0 ? -1.5 : -0.2, color: '#fff', textShadow: '0 4px 24px rgba(0,0,0,0.45)',
                }}
              >
                {l}
              </div>
            </div>
          );
        })}
      </div>
      {e.barcode ? (
        <div style={{position: 'absolute', right: 48, top: 1080 - 120, opacity: enter(instant ? 10 : 14) * (1 - out)}}>
          <Barcode code={typeof e.barcode === 'string' ? e.barcode : '7891234567895'} />
        </div>
      ) : null}
      <AbsoluteFill style={{opacity: 1 - out}}>
        <Grain id="fx-cover-grain" opacity={0.1} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// =================================================================================
// GROUP 3 — style: glassType · doodleBoil · paperCut
// =================================================================================
const {fontFamily: HAND, waitUntilDone: handReady} = loadCaveat('normal', {weights: ['700']});

// deterministic 0…1 noise (a frame renders alone: never Math.random)
const hash = (a: number, b: number, c = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
type Pt = [number, number];
// Catmull-Rom through the points (a pen line), or straight segments (a corner)
const pathOf = (pts: Pt[], sharp = false) => {
  const n = (v: number) => v.toFixed(1);
  if (sharp) return 'M' + pts.map((p) => `${n(p[0])} ${n(p[1])}`).join(' L');
  let d = `M${n(pts[0][0])} ${n(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    d += ` C${n(p1[0] + (p2[0] - p0[0]) / 6)} ${n(p1[1] + (p2[1] - p0[1]) / 6)}, ${n(p2[0] - (p3[0] - p1[0]) / 6)} ${n(p2[1] - (p3[1] - p1[1]) / 6)}, ${n(p2[0])} ${n(p2[1])}`;
  }
  return d;
};
const range = (n: number) => Array.from({length: n}, (_, i) => i);

// ---------- 8. glassType -----------------------------------------------------------
// One word cast in frosted glass. Inside the letters: the live picture, magnified
// 1.16× about the word and blurred (refraction + frost), lifted a touch. On top:
// a vertical frost tint, a specular bevel (feSpecularLighting on the blurred
// letter alpha, light from the top left), an inner shadow along the lower edges,
// a hairline gradient edge, and ONE light sweep as it lands. Under it: a soft
// shadow and (default) a soft dark pool so it holds on a bright wall.
// behind = the head overlaps the lower half of the word (matte on top).
const GlassType: React.FC<{e: GlassTypeFx; from: number; total: number}> = ({e, from, total}) => {
  const f = useCurrentFrame();
  const {width: W, height: H, fps} = useVideoConfig();
  const head = React.useMemo(() => headOver(from, Math.min(total, 60), W, H, fps), [from, total, W, H, fps]);
  const [fit, setFit] = React.useState<{S: number; tw: number} | null>(null);
  const text = e.text;
  const cap = e.size ?? 280;
  React.useEffect(() => {
    const h = delayRender('glassType fit');
    poppins.waitUntilDone().then(() => {
      const ls = '-0.03em';
      const {fontSize} = fitText({text, withinWidth: W - 2 * 70, fontFamily, fontWeight: '900', letterSpacing: ls});
      const S = Math.min(fontSize, cap);
      const {width: tw} = measureText({text, fontFamily, fontSize: S, fontWeight: '900', letterSpacing: ls});
      setFit({S, tw});
      continueRender(h);
    });
  }, [text, W, cap]);
  if (!fit) return null;
  const {S, tw} = fit;
  const id = `gt${from}`;
  const front = e.depth === 'front';
  // letters' visual centre ≈ baseline − 0.36em (Poppins x-height/cap mix)
  // behind: the head top crosses the lower half of the letters. front: the same
  // band, the glass over the hair (it refracts it) — never the face, and never the
  // caption band (a chest position only by `y`, and only on a wide shot: the
  // descenders reach 0.58em under the centre, keep that above y ≈ 1200)
  const cyDefault = Math.max(150 + 0.36 * S, head.top + (front ? 0.02 : 0.08) * S);
  const cy = e.y !== undefined ? H * e.y : cyDefault;
  const base = cy + 0.36 * S;
  const instant = e.start <= 0.05;
  const exitF = e.exit === 'cut' ? 0 : 8;
  const inP = instant ? 1 : interpolate(f, [0, 14], [0, 1], {...clampOpt, easing: outExpo});
  const outP = exitF ? interpolate(f, [total - exitF, total], [0, 1], {...clampOpt, easing: Easing.in(Easing.cubic)}) : 0;
  const frost = (e.frost ?? 6) + (1 - inP) * 26; // it de-fogs as it lands
  const sweep = interpolate(f, [5, 27], [0, 1], {...clampOpt, easing: inOut});
  const sx = lerp(W / 2 - tw / 2 - 360, W / 2 + tw / 2 + 120, sweep);
  const tint = e.tint ?? '#ffffff';
  const m = !front ? matteOf(e, from) : null;
  const txt = (props: React.SVGProps<SVGTextElement>) => (
    <text x={W / 2} y={base} textAnchor="middle" fontFamily={fontFamily} fontWeight={900} fontSize={S} letterSpacing="-0.03em" {...props}>
      {text}
    </text>
  );
  const group: React.CSSProperties = {
    opacity: clamp01(inP * 1.4) * (1 - outP),
    transform: `translateY(${((1 - inP) * 22 - outP * 14).toFixed(1)}px) scale(${lerp(1.035, 1, inP).toFixed(4)})`,
    transformOrigin: `${W / 2}px ${cy}px`,
  };
  return (
    <AbsoluteFill>
      <svg width={W} height={H} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
        <defs>
          <clipPath id={`${id}-clip`}>{txt({})}</clipPath>
          <linearGradient id={`${id}-frost`} x1="0" y1={cy - 0.5 * S} x2="0" y2={cy + 0.5 * S} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor={tint} stopOpacity={0.2} />
            <stop offset="0.6" stopColor={tint} stopOpacity={0.04} />
            <stop offset="1" stopColor={tint} stopOpacity={0.12} />
          </linearGradient>
          <linearGradient id={`${id}-edge`} x1={W / 2 - tw / 2} y1={cy - S / 2} x2={W / 2 + tw / 2} y2={cy + S / 2} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#fff" stopOpacity={0.95} />
            <stop offset="0.45" stopColor="#fff" stopOpacity={0.28} />
            <stop offset="1" stopColor="#fff" stopOpacity={0.7} />
          </linearGradient>
          {/* a fixed window reflection: one soft diagonal band across the whole word */}
          <linearGradient id={`${id}-reflect`} x1={W / 2 - tw / 2} y1={cy - S * 0.6} x2={W / 2 + tw / 2} y2={cy + S * 0.6} gradientUnits="userSpaceOnUse">
            <stop offset="0.18" stopColor="#fff" stopOpacity={0} />
            <stop offset="0.3" stopColor="#fff" stopOpacity={0.22} />
            <stop offset="0.36" stopColor="#fff" stopOpacity={0.06} />
            <stop offset="0.42" stopColor="#fff" stopOpacity={0.16} />
            <stop offset="0.55" stopColor="#fff" stopOpacity={0} />
          </linearGradient>
          <linearGradient id={`${id}-sweep`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity={0} />
            <stop offset="0.5" stopColor="#fff" stopOpacity={0.6} />
            <stop offset="1" stopColor="#fff" stopOpacity={0} />
          </linearGradient>
          {/* the glass edge: thin specular glints on the rim (narrow bump), a dark
              inner lip along the lower edges, a bright one along the upper edges */}
          <filter id={`${id}-bevel`} x="-5%" y="-20%" width="110%" height="140%" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceAlpha" stdDeviation={S * 0.011} result="b" />
            <feSpecularLighting in="b" surfaceScale={3} specularConstant={1.2} specularExponent={42} lightingColor="#ffffff" result="sp">
              <feDistantLight azimuth={225} elevation={38} />
            </feSpecularLighting>
            <feComposite in="sp" in2="SourceAlpha" operator="in" result="spec" />
            <feOffset in="SourceAlpha" dx={0} dy={-S * 0.022} result="up" />
            <feGaussianBlur in="up" stdDeviation={S * 0.01} result="upb" />
            <feComposite in="SourceAlpha" in2="upb" operator="out" result="lipLo" />
            <feFlood floodColor="#000" floodOpacity={0.36} />
            <feComposite in2="lipLo" operator="in" result="inner" />
            <feOffset in="SourceAlpha" dx={0} dy={S * 0.018} result="dn" />
            <feGaussianBlur in="dn" stdDeviation={S * 0.008} result="dnb" />
            <feComposite in="SourceAlpha" in2="dnb" operator="out" result="lipHi" />
            <feFlood floodColor="#fff" floodOpacity={0.6} />
            <feComposite in2="lipHi" operator="in" result="hi" />
            <feMerge>
              <feMergeNode in="inner" />
              <feMergeNode in="hi" />
              <feMergeNode in="spec" />
            </feMerge>
          </filter>
          <filter id={`${id}-shadow`} x="-10%" y="-30%" width="120%" height="160%">
            <feGaussianBlur stdDeviation={S * 0.06} />
          </filter>
        </defs>
      </svg>
      <AbsoluteFill style={group}>
        {e.backing !== 'none' ? (
          <div style={{position: 'absolute', left: W / 2 - tw * 0.75, top: cy - S * 0.95, width: tw * 1.5, height: S * 1.9, background: 'radial-gradient(closest-side, rgba(0,0,0,0.42), rgba(0,0,0,0.18) 55%, rgba(0,0,0,0) 100%)'}} />
        ) : null}
        <svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
          {txt({fill: '#000', opacity: 0.24, filter: `url(#${id}-shadow)`, transform: `translate(0 ${(S * 0.07).toFixed(1)})`})}
        </svg>
        {/* the refraction: the picture behind, magnified and frosted, inside the letters */}
        <AbsoluteFill style={{clipPath: `url(#${id}-clip)`}}>
          {/* magnified about a point under the word: the letters show what is just
              below them (the hair, the shoulder line), bent up — what shows inside is
              NOT what sits beside it, and that mismatch is what reads as a lens */}
          <Picture from={from} k={1.35} px={W / 2} py={cy + 0.7 * S} style={{filter: `blur(${frost.toFixed(1)}px) brightness(0.9) saturate(1.35) contrast(1.12)`}} />
        </AbsoluteFill>
        <svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
          {txt({fill: `url(#${id}-frost)`})}
          {txt({fill: `url(#${id}-reflect)`})}
          {txt({fill: '#fff', filter: `url(#${id}-bevel)`})}
          {txt({fill: 'none', stroke: 'rgba(0,0,0,0.2)', strokeWidth: Math.max(2.5, S * 0.012)})}
          {txt({fill: 'none', stroke: `url(#${id}-edge)`, strokeWidth: Math.max(2, S * 0.008)})}
          {sweep > 0 && sweep < 1 ? (
            <g clipPath={`url(#${id}-clip)`}>
              <rect x={sx} y={cy - S} width={260} height={S * 2} fill={`url(#${id}-sweep)`} transform={`skewX(-18)`} style={{transformOrigin: `${sx}px ${cy}px`}} />
            </g>
          ) : null}
        </svg>
      </AbsoluteFill>
      {m ? (
        <>
          <Choke id={`${id}-choke`} />
          <DynamicVideo src={m.src} frameOffset={from} startFrom={m.startFrom} transparent muted />
        </>
      ) : null}
    </AbsoluteFill>
  );
};

// ---------- 9. doodleBoil ----------------------------------------------------------
// Hand-drawn marks on the glass. Each one draws on (a pen stroke, stepped on the
// boil clock), then BOILS: every `boil` frames the line is re-drawn from a cycle
// of 3 drawings (points jittered, ink edge re-roughened) — the classic 2D line
// jitter, deterministic per frame. It erases by retracting from its start.
// Positions come from the head (person_box, averaged over the mark's life).
const DOODLE_DRAW: Record<DoodleKind, number> = {circle: 12, arrow: 11, underline: 8, star: 13, bracket: 10, word: 14};
type Stroke = {pts: Pt[]; sharp?: boolean; t0: number; t1: number};

function doodleStrokes(d: Doodle, w: number, h: number): Stroke[] {
  if (d.kind === 'circle') {
    // a loop that starts top-left, overshoots its start and spirals out a touch
    const pts = range(19).map((i): Pt => {
      const t = i / 18;
      const th = -2.35 + 2 * Math.PI * 1.1 * t;
      const r = 1 + 0.045 * Math.sin(3 * th + 0.7) + 0.08 * t;
      return [(Math.cos(th) * w * r) / 2, (Math.sin(th) * h * r) / 2];
    });
    return [{pts, t0: 0, t1: 1}];
  }
  if (d.kind === 'underline') {
    const pts = range(9).map((i): Pt => {
      const t = i / 8;
      return [-w / 2 + w * t, -w * 0.03 * Math.sin(Math.PI * t) + w * 0.015 * t];
    });
    pts.push([w / 2 + w * 0.04, -w * 0.045]); // the flick off the end
    return [{pts, t0: 0, t1: 1}];
  }
  if (d.kind === 'star') {
    const R = w / 2;
    const pts = range(12).map((i): Pt => {
      const a = -Math.PI / 2 + (i * Math.PI) / 5 + (i >= 10 ? 0.12 : 0);
      const r = (i % 2 ? 0.45 : 1) * R * (1 + 0.06 * (hash(i, 3) - 0.5));
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    return [{pts, sharp: true, t0: 0, t1: 1}];
  }
  if (d.kind === 'bracket') {
    const s = d.side === 'left' ? -1 : 1; // right = "}", opens toward the subject on its left
    const D = Math.max(26, 0.12 * h);
    const pts: Pt[] = (
      [
        [-0.5 * D, -h / 2], [0.12 * D, -h / 2 + 0.45 * D], [0.15 * D, -0.95 * D], [0.95 * D, 0],
        [0.15 * D, 0.95 * D], [0.12 * D, h / 2 - 0.45 * D], [-0.5 * D, h / 2],
      ] as Pt[]
    ).map(([x, y]): Pt => [s * x, y]);
    return [{pts, t0: 0, t1: 1}];
  }
  // arrow: tip at the origin, travelling along +x, curved shaft + two-stroke head
  const len = w;
  const b = d.bend ?? 0.22;
  const c: Pt = [-len / 2, -b * len];
  const shaft = range(6).map((i): Pt => {
    const t = i / 5;
    const u = 1 - t;
    return [u * u * -len + 2 * u * t * c[0], 2 * u * t * c[1]];
  });
  const hl = Math.max(46, 0.24 * len);
  const wing = (s: number): Pt[] => {
    const a = Math.atan2(-c[1], -c[0]) + Math.PI + s * 0.5; // back along the end tangent, ±29°
    return [[0, 0], [Math.cos(a) * hl, Math.sin(a) * hl]];
  };
  return [
    {pts: shaft, t0: 0, t1: 0.7},
    {pts: wing(1), sharp: true, t0: 0.7, t1: 0.85},
    {pts: wing(-1), sharp: true, t0: 0.85, t1: 1},
  ];
}

const DoodleBoil: React.FC<{e: DoodleBoilFx; from: number; total: number}> = ({e, from, total}) => {
  const f = useCurrentFrame();
  const {width: W, height: H, fps} = useVideoConfig();
  const [ready, setReady] = React.useState(!e.marks.some((d) => d.kind === 'word'));
  React.useEffect(() => {
    if (ready) return;
    const h = delayRender('doodle hand font');
    handReady().then(() => {
      setReady(true);
      continueRender(h);
    });
  }, [ready]);
  const boil = Math.max(1, Math.round(e.boil ?? 2));
  const fs = Math.floor(f / boil) * boil; // the stepped clock: drawing and boil land on twos
  const idx = Math.floor(f / boil) % 3; // 3-drawing boil cycle
  const sw = e.stroke ?? 11;
  const id = `db${from}`;
  const marks = React.useMemo(
    () =>
      e.marks.slice(0, 4).map((d, i) => {
        const a = atFrame(d.at, e, fps, 4 + i * 8);
        const u = d.until !== undefined ? atFrame(d.until, e, fps, total) : total;
        const hd = headOver(from + a, Math.max(3, u - a), W, H, fps);
        const mid = (hd.top + hd.chin) / 2;
        const anchor: DoodleAnchor = d.anchor ?? ({circle: 'face', arrow: 'rightOfHead', underline: 'chin', star: 'aboveHead', bracket: 'rightOfHead', word: 'aboveHead'} as const)[d.kind];
        const A: Record<DoodleAnchor, Pt> = {
          face: [hd.cx, mid],
          aboveHead: [hd.cx, hd.top - 80],
          leftOfHead: [hd.cx - hd.w * 0.56, mid - (hd.chin - hd.top) * 0.12],
          rightOfHead: [hd.cx + hd.w * 0.56, mid - (hd.chin - hd.top) * 0.12],
          chin: [hd.cx, hd.chin + 46],
          chest: [hd.cx, hd.chin + 210],
        };
        let [x, y] = A[anchor];
        if (d.x !== undefined) x = W * d.x;
        if (d.y !== undefined) y = H * d.y;
        // a lone star sits off the shoulder of the head, not dead centre on top
        if (d.kind === 'star' && d.x === undefined && d.anchor === undefined) x += hd.w * 0.55;
        x = clamp(x + (d.dx ?? 0), 70, W - 70);
        y = clamp(y + (d.dy ?? 0), 200, H - 140); // 200: clear of the platform's top UI
        let w = d.w ?? {circle: hd.w * 1.3, arrow: 260, underline: 380, star: 140, word: 128, bracket: 0}[d.kind];
        const h = d.h ?? (hd.chin - hd.top) * (d.kind === 'circle' ? 1.22 : 1.05);
        // the arrow's tail must stay on the canvas: from a side, it comes in
        // diagonally from above, steeper until it fits; then shorter (≥ 150px),
        // then the tip slides in
        const room = (v: number, u: number, lo: number, hi: number) => (u > 0.01 ? (v - lo) / u : u < -0.01 ? (hi - v) / -u : Infinity);
        const fitOf = (deg: number) => Math.min(room(x, Math.cos((deg * Math.PI) / 180), 60, W - 60), room(y, Math.sin((deg * Math.PI) / 180), 190, H - 140));
        const tries = anchor === 'leftOfHead' ? [25, 50, 75] : anchor === 'rightOfHead' ? [155, 130, 105] : anchor === 'aboveHead' ? [90] : anchor === 'face' ? [155, 130] : [-90];
        const dir = d.dir ?? (tries.find((t) => fitOf(t) >= w) ?? tries.reduce((a, t) => (fitOf(t) > fitOf(a) ? t : a)));
        if (d.kind === 'arrow') {
          const ux = Math.cos((dir * Math.PI) / 180);
          const uy = Math.sin((dir * Math.PI) / 180);
          const fit = fitOf(dir);
          if (fit < w) {
            const L = Math.max(150, fit);
            x = clamp(x - ux * (w > L && fit < L ? L - fit : 0), 70, W - 70);
            y = clamp(y - uy * (w > L && fit < L ? L - fit : 0), 200, H - 140);
            w = L;
          }
        }
        const rot = (d.kind === 'arrow' ? dir : 0) + (d.rotate ?? (d.kind === 'circle' ? -5 : d.kind === 'word' ? -4 : 0));
        const side = d.side ?? (anchor === 'leftOfHead' ? 'left' : 'right');
        return {d: {...d, side}, i, a, u, x, y, w, h, rot, color: d.color ?? e.color ?? ACCENT};
      }),
    [e, from, total, W, H, fps],
  );
  if (!ready) return null;
  const jit = (p: Pt, k: number, j: number, amp: number): Pt => [
    p[0] + (hash(idx + 1, k, j) - 0.5) * 2 * amp + (hash(91, k, j) - 0.5) * 3,
    p[1] + (hash(idx + 1, k, j + 50) - 0.5) * 2 * amp + (hash(91, k, j + 50) - 0.5) * 3,
  ];
  const live = marks
    .map((q) => ({
      ...q,
      draw: interpolate(fs, [q.a, q.a + DOODLE_DRAW[q.d.kind]], [0, 1], {...clampOpt, easing: Easing.bezier(0.25, 0.6, 0.3, 1)}),
      er: interpolate(fs, [q.u - 6, q.u], [0, 1], clampOpt),
    }))
    .filter((q) => q.draw > 0 && q.er < 1);
  if (!live.length) return null;
  return (
    <AbsoluteFill style={{filter: 'drop-shadow(0 2px 0 rgba(0,0,0,0.16)) drop-shadow(0 5px 12px rgba(0,0,0,0.32))'}}>
      <svg width={W} height={H} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
        <defs>
          {/* the marker's edge: low-frequency wobble re-rolled with the boil */}
          <filter id={`${id}-ink`} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves={2} seed={idx + 3} result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale={4} xChannelSelector="R" yChannelSelector="G" />
          </filter>
          {live.map((q) => (
            <clipPath key={q.i} id={`${id}-w${q.i}`} clipPathUnits="objectBoundingBox">
              <rect x={q.er - 0.02} y={-0.3} width={Math.max(0, q.draw * 1.06 - q.er)} height={1.6} />
            </clipPath>
          ))}
        </defs>
        <g filter={`url(#${id}-ink)`}>
          {live.map((q) => {
            const T = `translate(${q.x.toFixed(1)} ${q.y.toFixed(1)}) rotate(${q.rot.toFixed(2)})`;
            if (q.d.kind === 'word') {
              const wob = (hash(idx + 1, q.i, 7) - 0.5) * 1.6;
              return (
                <g key={q.i} transform={`${T} rotate(${wob.toFixed(2)})`}>
                  <text x={0} y={q.w * 0.32} textAnchor="middle" fontFamily={HAND} fontWeight={700} fontSize={q.w} fill={q.color} clipPath={`url(#${id}-w${q.i})`}>
                    {q.d.text ?? ''}
                  </text>
                </g>
              );
            }
            return (
              <g key={q.i} transform={T}>
                {doodleStrokes(q.d, q.w, q.h).map((s, j) => {
                  const sp = clamp01((q.draw - s.t0) / (s.t1 - s.t0));
                  if (sp <= 0) return null;
                  const pts = s.pts.map((p, k) => jit(p, k, q.i * 10 + j, sw * 0.22));
                  return (
                    <path
                      key={j} d={pathOf(pts, s.sharp)} fill="none" stroke={q.color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round"
                      pathLength={1} strokeDasharray="1 2" strokeDashoffset={(1 - sp - q.er).toFixed(4)}
                    />
                  );
                })}
              </g>
            );
          })}
        </g>
      </svg>
    </AbsoluteFill>
  );
};

// ---------- 10. paperCut -----------------------------------------------------------
// Collage / cut-out. The room gives way to paper (kraft, cream or a colour) with a
// fixed fibre texture; a torn band of coloured paper runs behind his head; he is
// the cut-out — a white paper margin round the matte (dilated alpha, roughened
// like a scissor cut), a warm drop shadow, a slight tilt. Stickers (word labels,
// logos) land on the beats in STOP-MOTION: everything here moves on a 12fps
// clock (springs sampled on the step), and every step nudges each piece a hair,
// the hand-animated jitter. The voice and the face stay at 30fps.
const PAPER_TONE = {kraft: '#c39a6b', cream: '#eee6d5'};
const PAPER_WHITE = '#fbf8f1';

const PaperGround: React.FC<{tone: string; id: string}> = ({tone, id}) => (
  <AbsoluteFill style={{background: tone}}>
    <svg width="100%" height="100%" style={{position: 'absolute', inset: 0}}>
      <filter id={`${id}-mottle`}>
        <feTurbulence type="fractalNoise" baseFrequency="0.006" numOctaves={3} seed={11} />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <filter id={`${id}-fibre`}>
        <feTurbulence type="fractalNoise" baseFrequency="0.01 0.3" numOctaves={2} seed={4} />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <filter id={`${id}-grain`}>
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={8} stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter={`url(#${id}-mottle)`} style={{mixBlendMode: 'multiply', opacity: 0.3}} />
      <rect width="100%" height="100%" filter={`url(#${id}-fibre)`} style={{mixBlendMode: 'multiply', opacity: 0.16}} />
      <rect width="100%" height="100%" filter={`url(#${id}-grain)`} style={{mixBlendMode: 'overlay', opacity: 0.35}} />
    </svg>
    {/* a window light from the top, the table's edges falling off */}
    <AbsoluteFill style={{background: 'radial-gradient(ellipse 90% 60% at 45% 18%, rgba(255,248,235,0.22), rgba(255,248,235,0) 60%), radial-gradient(ellipse 120% 90% at 50% 45%, rgba(0,0,0,0) 55%, rgba(50,30,10,0.32) 100%)'}} />
  </AbsoluteFill>
);

// a torn edge: a random walk with the odd bite, deterministic per seed
const torn = (x0: number, x1: number, y: number, amp: number, seed: number): Pt[] => {
  const n = Math.ceil((x1 - x0) / 14);
  return range(n + 1).map((i): Pt => {
    const bite = hash(seed, i, 9) > 0.92 ? (hash(seed, i, 3) - 0.3) * amp * 2.2 : 0;
    return [x0 + ((x1 - x0) * i) / n, y + (hash(seed, i) - 0.5) * amp + Math.sin(i * 0.37 + seed) * amp * 0.6 + bite];
  });
};

const TornStrip: React.FC<{s: PaperStrip; W: number; H: number; i: number; shift: number}> = ({s, W, H, i, shift}) => {
  const yc = H * s.y;
  const h = H * (s.h ?? 0.17);
  const top = torn(-160, W + 160, yc - h / 2, 14, 17 + i * 7);
  const bot = torn(-160, W + 160, yc + h / 2, 14, 29 + i * 7).reverse();
  // the white core of the paper shows along a tear: same outline, a few px out
  const core = [...top.map(([x, y]): Pt => [x, y - 5 - 4 * hash(i, x)]), ...bot.map(([x, y]): Pt => [x, y + 5 + 4 * hash(i + 3, x)])];
  return (
    <svg width={W} height={H} style={{position: 'absolute', inset: 0, overflow: 'visible', filter: 'drop-shadow(0 6px 8px rgba(45,28,10,0.32))', transform: `translateX(${shift.toFixed(1)}px)`}}>
      <g transform={`rotate(${s.angle ?? -4} ${W / 2} ${yc})`}>
        <path d={pathOf(core, true) + 'Z'} fill={PAPER_WHITE} />
        <path d={pathOf([...top, ...bot], true) + 'Z'} fill={s.color ?? ACCENT} />
      </g>
    </svg>
  );
};

const Sticker: React.FC<{st: PaperSticker; tape: boolean; seed: number}> = ({st, tape, seed}) => {
  const j = (k: number) => (3 + 6 * hash(seed, k)).toFixed(1); // scissor-cut corners, never square
  const clip = `polygon(${j(1)}px ${j(2)}px, calc(100% - ${j(3)}px) 0px, 100% calc(100% - ${j(4)}px), 0px 100%)`;
  return (
    <div style={{position: 'relative'}}>
      <div
        style={{
          clipPath: clip, background: st.paper ?? PAPER_WHITE, color: st.ink ?? '#17140f', padding: st.logo ? '22px 28px' : '16px 30px 20px',
          fontFamily, fontWeight: 900, fontSize: st.size ?? 60, lineHeight: 1, letterSpacing: '-0.02em', whiteSpace: 'nowrap',
        }}
      >
        {st.logo ? <Img src={staticFile(st.logo)} style={{height: 110, width: 'auto', display: 'block'}} /> : st.text}
      </div>
      {tape ? (
        <div
          style={{
            position: 'absolute', left: '50%', top: -20, width: 128, height: 40, marginLeft: -64, transform: `rotate(${(hash(seed, 9) - 0.5) * 16}deg)`,
            background: 'rgba(238,226,196,0.78)', boxShadow: '0 1px 2px rgba(0,0,0,0.12)',
            clipPath: 'polygon(0 8%, 6% 0, 12% 10%, 18% 0, 82% 0, 88% 9%, 94% 0, 100% 10%, 100% 92%, 94% 100%, 88% 90%, 82% 100%, 18% 100%, 12% 91%, 6% 100%, 0 90%)',
          }}
        />
      ) : null}
    </div>
  );
};

const PaperCut: React.FC<{e: PaperCutFx; from: number; total: number}> = ({e, from, total}) => {
  const f = useCurrentFrame();
  const {width: W, height: H, fps} = useVideoConfig();
  const head = React.useMemo(() => headOver(from, total, W, H, fps), [from, total, W, H, fps]);
  const step = Math.floor((f * 12) / fps); // the 12fps clock
  const fq = Math.round((step * fps) / 12);
  const id = `pc${from}`;
  const skT = clamp(e.speakerScale ?? 0.86, 0.7, 1);
  const back = e.exit === 'cut' ? 0 : interpolate(fq, [total - 10, total - 3], [0, 1], {...clampOpt, easing: inOut});
  const k = spring({frame: fq, fps, config: {damping: 15, mass: 0.7}}) * (1 - back);
  const sk = lerp(1, skT, k);
  const tilt = (e.tilt ?? -1.2) * k + (hash(step, 1) - 0.5) * 0.35 * k;
  const nudge = (hash(step, 2) - 0.5) * 2 * k;
  const tone = e.paper === 'color' ? e.color ?? ACCENT : PAPER_TONE[e.paper ?? 'kraft'];
  const mid = H - (H - (head.top + head.chin) / 2) * skT;
  const headTop = H - (H - head.top) * skT;
  const strips: PaperStrip[] = e.strips === false ? [] : e.strips ?? [{y: (mid - 30) / H, h: 0.17, angle: -4, color: e.paper === 'color' ? PAPER_WHITE : ACCENT}];
  const stripIn = spring({frame: fq - 2, fps, config: {damping: 18, mass: 0.6}});
  const border = e.border ?? 14;
  const m = matteOf(e, from);
  const stickers = (e.stickers ?? []).slice(0, 4);
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <PaperGround tone={tone} id={id} />
      {strips.map((s, i) => (
        <TornStrip key={i} s={s} W={W} H={H} i={i} shift={(1 - stripIn) * (i % 2 ? 1 : -1) * (W + 300) + (hash(step, 20 + i) - 0.5) * 3} />
      ))}
      {/* one tooth over the paper AND the strips (a flat strip reads as a vector) */}
      <Grain id={`${id}-tooth`} opacity={0.22} />
      <svg width={0} height={0} style={{position: 'absolute'}}>
        <filter id={`${id}-cut`} x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
          {/* choke the matte's soft edge (the room's halo), then the paper margin */}
          <feComponentTransfer in="SourceGraphic" result="fig">
            <feFuncA type="linear" slope={1.9} intercept={-0.62} />
          </feComponentTransfer>
          <feMorphology in="fig" operator="dilate" radius={border} result="fat" />
          <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves={2} seed={(step % 3) + 1} result="n" />
          <feDisplacementMap in="fat" in2="n" scale={7} xChannelSelector="R" yChannelSelector="G" result="cutEdge" />
          <feFlood floodColor={PAPER_WHITE} />
          <feComposite in2="cutEdge" operator="in" result="paper" />
          <feGaussianBlur in="cutEdge" stdDeviation={9} />
          <feOffset dx={0} dy={12} result="sb" />
          <feFlood floodColor="rgb(45,28,10)" floodOpacity={0.4} />
          <feComposite in2="sb" operator="in" result="shadow" />
          <feMerge>
            <feMergeNode in="shadow" />
            <feMergeNode in="paper" />
            <feMergeNode in="fig" />
          </feMerge>
        </filter>
      </svg>
      {m ? (
        <AbsoluteFill style={{transform: `translateX(${nudge.toFixed(2)}px) rotate(${tilt.toFixed(3)}deg)`, transformOrigin: '50% 100%'}}>
          <Picture from={from} k={sk} px={W / 2} py={H} src={m.src} startFrom={m.startFrom} transparent style={{filter: `url(#${id}-cut)`}} />
        </AbsoluteFill>
      ) : null}
      {stickers.map((st, i) => {
        const a = atFrame(st.at, e, fps, 8 + i * 9);
        const u = st.until !== undefined ? atFrame(st.until, e, fps, total) : e.exit === 'cut' ? total : total - 10;
        if (fq < a || fq >= u) return null;
        const kq = spring({frame: fq - a, fps, config: {damping: 13, mass: 0.6}});
        const lift = fq >= u - 3 ? 1 : 0; // the step before it leaves: picked up
        const sign = i % 2 ? 1 : -1;
        const rot0 = st.rotate ?? [-4, 3.5, -2.5, 5][i];
        const rot = rot0 + (1 - kq) * 14 * sign + (hash(step, 40 + i) - 0.5) * 0.9;
        const sc = lerp(1.22, 1, kq) + lift * 0.06;
        const x = st.x !== undefined ? W * st.x : W * (i % 2 ? 0.66 : 0.34);
        const y = st.y !== undefined ? H * st.y : Math.min(200 + i * 128, headTop + 40 + (i - 2) * 128);
        const sh = lerp(26, 7, kq) + lift * 14;
        return (
          <div
            key={i}
            style={{
              position: 'absolute', left: x, top: y,
              transform: `translate(-50%, -50%) translate(${((hash(step, 60 + i) - 0.5) * 3).toFixed(1)}px, ${((hash(step, 70 + i) - 0.5) * 3).toFixed(1)}px) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(4)})`,
              filter: `drop-shadow(0 ${(sh * 0.35).toFixed(1)}px 0 rgba(45,28,10,0.14)) drop-shadow(0 ${sh.toFixed(1)}px ${(sh * 0.9).toFixed(1)}px rgba(45,28,10,0.3))`,
            }}
          >
            <Sticker st={st} tape={st.tape ?? i % 2 === 0} seed={i + 1} />
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

// ---------- mount -----------------------------------------------------------------
const BODY = {
  frameBreak: FrameBreak, orbit: Orbit, pullBackReveal: PullBack, vertigo: Vertigo, headlineWall: HeadlineWall, uiWorld: UiWorld, coverStory: CoverStory,
  glassType: GlassType, doodleBoil: DoodleBoil, paperCut: PaperCut,
} as const;

export const Effects: React.FC = () => {
  const {fps} = useVideoConfig();
  if (!EFFECTS.length) return null;
  return (
    <>
      {EFFECTS.map((e, i) => {
        const C = BODY[e.type] as React.FC<{e: Effect; from: number; total: number}> | undefined;
        if (!C) return null;
        // a window at 0 starts ON frame 0 (a cover must be the first frame)
        const at0 = e.start <= 0.05;
        const from = at0 ? 0 : Math.round(e.start * fps) + LAG;
        const total = Math.max(1, Math.round((e.end - e.start) * fps) + (at0 ? LAG : 0));
        return (
          <React.Fragment key={i}>
            <Sequence from={from} durationInFrames={total} layout="none">
              <C e={e} from={from} total={total} />
            </Sequence>
            {(e.sfx ?? []).map((x, j) => (
              <Sequence key={j} from={Math.max(0, Math.round(x.at * fps) + LAG)} durationInFrames={Math.round(3 * fps)} layout="none">
                <Sfx src={x.src} volume={x.volume ?? 0.3} />
              </Sequence>
            ))}
          </React.Fragment>
        );
      })}
    </>
  );
};
