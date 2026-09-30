/**
 * STAGE — the layered composition behind the captions. DATA-DRIVEN.
 *
 *   base video (cut.mp4, dynamic camera)
 *   └ scene background   `scenes[].bg`       replaces the room behind the person
 *     └ "behind" items   `stage[]` depth:"behind"   3D / infographics / UI
 *       └ person matte   `matte.src`          the person redrawn on top
 *         └ scene look   `scenes[].look`      documentary, cool… on the whole picture
 *           └ "front" items `stage[]` depth:"front"
 *
 * The person matte (person_matte.py over the WHOLE cut, frame 0 = cut frame 0)
 * is only mounted where something sits behind the person, so a plain stretch
 * of the video costs nothing extra.
 *
 * Items are components from three registries, picked by `kind` + `component`:
 *   "3d"   → src/stage/three   (React Three Fiber via @remotion/three)
 *   "info" → src/stage/info    (SVG/HTML infographics)
 *   "ui"   → src/stage/ui      (interface mockups: cards, comment, gauge…)
 * Every component gets the same props (StageComponentProps) and runs on its
 * item's LOCAL clock (frame 0 = item start). Anything tied to a spoken word
 * carries an absolute `at` (seconds on the cut timeline); `cueFrame(at)` turns
 * it into a local frame, VIDEO_LAG included.
 */
import React from 'react';
import {AbsoluteFill, Img, OffthreadVideo, Sequence, staticFile, interpolate, Easing, useCurrentFrame, useVideoConfig} from 'remotion';
import editData from '../public/edit-data.json';
import {DynamicVideo, cameraAt} from './Main';
import personData from '../public/person_box.json';
import {THREE_COMPONENTS} from './stage/three';
import {INFO_COMPONENTS} from './stage/info';
import {UI_COMPONENTS} from './stage/ui';

// OffthreadVideo draws the cut one composition frame late (see CustomGraphics
// VIDEO_LAG). Stage timings follow the picture, so they carry the same lag.
const LAG = 1;

export type Region = {x: number; y: number; w: number; h: number};

export type StageItem = {
  kind: '3d' | 'info' | 'ui';
  component: string;
  start: number;
  end: number;
  depth?: 'behind' | 'front';
  // box in the 1080×1920 frame the component draws into (default: upper band)
  region?: Region;
  props?: Record<string, unknown>;
};

// Where the speaker is RIGHT NOW, in the item's region coordinates (px): the
// silhouette's bounding box and its left/right edge on horizontal bands. From
// person_box.py over the matte, mapped through the live camera. null when there
// is no silhouette data. Lay out AROUND it: text never inside, objects may pass
// behind it (depth "behind").
export type PersonShape = {
  box: {x: number; y: number; w: number; h: number};
  rows: {y0: number; y1: number; x0: number; x1: number}[];
  // true when the rect (region px) overlaps the silhouette
  hits: (r: {x: number; y: number; w: number; h: number}) => boolean;
  // the silhouette UNIONED over the whole item (every frame it is on screen):
  // lay out against this, so the design does not jitter when the speaker moves
  hull?: PersonShape;
};

export type StageComponentProps = {
  // local clock
  total: number; // frames in this item
  fps: number;
  // absolute second → local frame (for cue words)
  cueFrame: (at: number) => number;
  region: Region;
  accent: string;
  props: Record<string, any>;
  person: PersonShape | null;
};

export type SceneLook = 'none' | 'documentary' | 'cool' | 'warm' | 'noir';
export type Scene = {
  start: number;
  end: number;
  // what replaces the room; omit to keep the original background
  // "preset" = a free procedural set drawn here (no image generation needed):
  //   studio · grid · gradient · space   (tinted by the accent)
  bg?: {kind: 'image' | 'video' | 'color' | 'preset'; src?: string; color?: string; preset?: BackdropPreset};
  // move the BACKGROUND only (the person stays put): scale/x/y at scene start → end.
  // x/y are px offsets; "rise" = y from 0 to a positive value (the world sinks).
  bgCamera?: {from?: {scale?: number; x?: number; y?: number}; to?: {scale?: number; x?: number; y?: number}};
  look?: SceneLook;
  transition?: 'cut' | 'fade' | 'wipe' | 'dissolve';
  transitionFrames?: number;
};

type StageData = {
  matte?: {src: string};
  scenes?: Scene[];
  stage?: StageItem[];
  captions?: {accent?: string};
  hook?: {accent?: string};
};
const SD = editData as unknown as StageData;
export const ACCENT: string = SD.captions?.accent ?? SD.hook?.accent ?? '#ff5200';

const DEFAULT_REGION: Region = {x: 60, y: 150, w: 960, h: 760};

const REGISTRY: Record<StageItem['kind'], Record<string, React.FC<StageComponentProps>>> = {
  '3d': THREE_COMPONENTS,
  info: INFO_COMPONENTS,
  ui: UI_COMPONENTS,
};

const clampOpt = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

// ---------- looks ----------------------------------------------------------------
// p = 0…1 strength, so the look eases in and out on ONE copy of the picture
// (a second copy would play the voice twice)
const LOOK_FILTER: Record<SceneLook, (p: number) => string> = {
  none: () => 'none',
  documentary: (p) => `grayscale(${p}) contrast(${1 + 0.18 * p}) brightness(${1 - 0.08 * p})`,
  noir: (p) => `grayscale(${p}) contrast(${1 + 0.45 * p}) brightness(${1 - 0.18 * p})`,
  cool: (p) => `saturate(${1 - 0.15 * p}) hue-rotate(${-10 * p}deg) brightness(${1 - 0.03 * p})`,
  warm: (p) => `saturate(${1 + 0.08 * p}) sepia(${0.18 * p}) brightness(${1 + 0.02 * p})`,
};

const Grain: React.FC<{opacity: number}> = ({opacity}) => {
  const f = useCurrentFrame();
  // seed changes every 2 frames: film grain, not a crawling pattern
  const seed = Math.floor(f / 2) % 97;
  return (
    <AbsoluteFill style={{opacity, mixBlendMode: 'overlay', pointerEvents: 'none'}}>
      <svg width="100%" height="100%">
        <filter id={`g${seed}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={seed} />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#g${seed})`} />
      </svg>
    </AbsoluteFill>
  );
};

const Vignette: React.FC<{strength: number}> = ({strength}) => (
  <AbsoluteFill
    style={{
      pointerEvents: 'none',
      background: `radial-gradient(ellipse at 50% 42%, rgba(0,0,0,0) 45%, rgba(0,0,0,${strength}) 100%)`,
    }}
  />
);

// ---------- procedural backdrops (free: no image generation) --------------------------
export type BackdropPreset = 'studio' | 'grid' | 'gradient' | 'space';

const hashN = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// perspective floor grid: lines converge on a vanishing point behind the head
const FloorGrid: React.FC<{horizon: number; color: string; opacity: number}> = ({horizon, color, opacity}) => {
  const {width, height} = useVideoConfig();
  const vx = width / 2;
  const lines: React.ReactNode[] = [];
  for (let i = -14; i <= 14; i++) {
    lines.push(<line key={`v${i}`} x1={vx + i * 18} y1={horizon} x2={vx + i * 190} y2={height} stroke={color} strokeWidth={1.4} />);
  }
  for (let k = 1; k <= 12; k++) {
    const t = Math.pow(k / 12, 2.2);
    const y = horizon + (height - horizon) * t;
    lines.push(<line key={`h${k}`} x1={0} y1={y} x2={width} y2={y} stroke={color} strokeWidth={1.2} />);
  }
  return (
    <svg width={width} height={height} style={{position: 'absolute', inset: 0, opacity}}>
      <defs>
        <linearGradient id="fadeFloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="1" />
          <stop offset="0.35" stopColor="#000" stopOpacity="0" />
        </linearGradient>
      </defs>
      {lines}
      <rect x={0} y={horizon} width={width} height={height - horizon} fill="url(#fadeFloor)" />
    </svg>
  );
};

const PresetBackdrop: React.FC<{preset: BackdropPreset}> = ({preset}) => {
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const A = ACCENT;
  if (preset === 'gradient') {
    return <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 30%, ${A}33 0%, #101218 45%, #07080b 100%)`}} />;
  }
  if (preset === 'space') {
    const stars = Array.from({length: 180}, (_, i) => {
      const tw = 0.55 + 0.45 * Math.sin(f / 9 + i);
      return <circle key={i} cx={hashN(i) * width} cy={hashN(i + 500) * height} r={0.6 + hashN(i + 900) * 1.8} fill="#fff" opacity={(0.25 + hashN(i + 77) * 0.6) * tw} />;
    });
    return (
      <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 110%, #1d3a6b 0%, #0a1224 40%, #04060c 100%)'}}>
        <svg width={width} height={height}>{stars}</svg>
      </AbsoluteFill>
    );
  }
  if (preset === 'grid') {
    return (
      <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 38%, #1a1d26 0%, #0b0d12 60%, #050608 100%)'}}>
        <FloorGrid horizon={height * 0.56} color={`${A}`} opacity={0.35} />
        <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 58%, ${A}40 0%, transparent 35%)`}} />
      </AbsoluteFill>
    );
  }
  // studio: back wall with vertical light strips, soft top lights, glossy grid floor
  const strips = [0.14, 0.3, 0.7, 0.86];
  return (
    <AbsoluteFill style={{background: 'linear-gradient(180deg, #121419 0%, #0d0f14 55%, #08090c 100%)'}}>
      {strips.map((x, i) => {
        const flick = 0.85 + 0.15 * Math.sin(f / 23 + i * 1.7);
        return (
          <div
            key={i}
            style={{
              position: 'absolute', left: x * width - 5, top: height * 0.12, width: 10, height: height * 0.42, borderRadius: 6,
              background: `linear-gradient(180deg, ${A}, ${A}aa)`, opacity: 0.9 * flick,
              boxShadow: `0 0 40px ${A}, 0 0 120px ${A}88`,
            }}
          />
        );
      })}
      {[0.25, 0.5, 0.75].map((x, i) => (
        <div key={`l${i}`} style={{position: 'absolute', left: x * width - 220, top: -140, width: 440, height: 440, borderRadius: 999, background: 'radial-gradient(circle, rgba(255,255,255,0.10), transparent 70%)'}} />
      ))}
      <div style={{position: 'absolute', left: 0, right: 0, top: height * 0.56, height: 3, background: `linear-gradient(90deg, transparent, ${A}cc, transparent)`, boxShadow: `0 0 30px ${A}`}} />
      <FloorGrid horizon={height * 0.56} color="#8a8f9b" opacity={0.18} />
    </AbsoluteFill>
  );
};

// ---------- scene background --------------------------------------------------------
const SceneBg: React.FC<{scene: Scene; total: number}> = ({scene, total}) => {
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const tf = scene.transitionFrames ?? 10;
  const t = scene.transition ?? 'fade';
  const inP = t === 'cut' ? 1 : interpolate(f, [0, tf], [0, 1], {...clampOpt, easing: Easing.out(Easing.cubic)});
  const outP = t === 'cut' ? 1 : interpolate(f, [total - tf, total], [1, 0], clampOpt);
  const p = Math.min(inP, outP);
  const k = interpolate(f, [0, total], [0, 1], {...clampOpt, easing: Easing.inOut(Easing.sin)});
  const a = scene.bgCamera?.from ?? {};
  const b = scene.bgCamera?.to ?? a;
  const s = (a.scale ?? 1) + ((b.scale ?? a.scale ?? 1) - (a.scale ?? 1)) * k;
  const x = (a.x ?? 0) + ((b.x ?? a.x ?? 0) - (a.x ?? 0)) * k;
  const y = (a.y ?? 0) + ((b.y ?? a.y ?? 0) - (a.y ?? 0)) * k;
  const bg = scene.bg!;
  const media: React.CSSProperties = {width, height, objectFit: 'cover'};
  const body =
    bg.kind === 'preset' ? (
      <PresetBackdrop preset={bg.preset ?? 'studio'} />
    ) : bg.kind === 'color' ? (
      <AbsoluteFill style={{background: bg.color ?? '#0b0d12'}} />
    ) : bg.kind === 'video' ? (
      <OffthreadVideo src={staticFile(bg.src!)} muted style={media} />
    ) : (
      <Img src={staticFile(bg.src!)} style={media} />
    );
  // transitions reveal the new world over the room
  const mask =
    t === 'wipe'
      ? {clipPath: `inset(0 ${(1 - p) * 100}% 0 0)`}
      : t === 'dissolve'
        ? {
            WebkitMaskImage: `radial-gradient(circle at 50% 40%, #000 ${p * 140 - 20}%, transparent ${p * 140}%)`,
            maskImage: `radial-gradient(circle at 50% 40%, #000 ${p * 140 - 20}%, transparent ${p * 140}%)`,
          }
        : {opacity: p};
  return (
    <AbsoluteFill style={{...mask, overflow: 'hidden'}}>
      <AbsoluteFill style={{transform: `translate(${x}px, ${y}px) scale(${s})`, transformOrigin: '50% 50%'}}>{body}</AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- speaker silhouette ----------------------------------------------------------
type PersonData = {rows: number; box: (number[] | null)[]; profile: (number[] | null)[][]};
const PD = personData as unknown as PersonData;

export function personAt(globalFrame: number, region: Region, width: number, height: number, fps: number): PersonShape | null {
  // the matte frame drawn at this composition frame (same -1 lag as the picture)
  return personFromMatte(globalFrame - LAG, region, width, height, cameraAt(globalFrame, width, height, fps));
}

// silhouette of matte frame i drawn with camera {S,tx,ty} (identity = raw cut.mp4)
export function personFromMatte(i0: number, region: Region, width: number, height: number, cam = {S: 1, tx: 0, ty: 0}): PersonShape | null {
  if (!PD.box || !PD.box.length) return null;
  const i = Math.max(0, Math.min(PD.box.length - 1, i0));
  const b = PD.box[i];
  if (!b) return null;
  const {S, tx, ty} = cam;
  const X = (nx: number) => tx + nx * width * S - region.x;
  const Y = (ny: number) => ty + ny * height * S - region.y;
  const n = PD.rows || PD.profile[i].length;
  const rows = PD.profile[i]
    .map((r, k) => (r ? {y0: Y(k / n), y1: Y((k + 1) / n), x0: X(r[0]), x1: X(r[1])} : null))
    .filter((r): r is {y0: number; y1: number; x0: number; x1: number} => !!r);
  const box = {x: X(b[0]), y: Y(b[1]), w: X(b[2]) - X(b[0]), h: Y(b[3]) - Y(b[1])};
  const hits = (q: {x: number; y: number; w: number; h: number}) =>
    rows.some((r) => q.y < r.y1 && q.y + q.h > r.y0 && q.x < r.x1 && q.x + q.w > r.x0);
  return {box, rows, hits};
}

function makeShape(rows: {y0: number; y1: number; x0: number; x1: number}[]): PersonShape | null {
  if (!rows.length) return null;
  const x = Math.min(...rows.map((r) => r.x0));
  const y = Math.min(...rows.map((r) => r.y0));
  const box = {x, y, w: Math.max(...rows.map((r) => r.x1)) - x, h: Math.max(...rows.map((r) => r.y1)) - y};
  const hits = (q: {x: number; y: number; w: number; h: number}) =>
    rows.some((r) => q.y < r.y1 && q.y + q.h > r.y0 && q.x < r.x1 && q.x + q.w > r.x0);
  return {box, rows, hits};
}

// The speaker's silhouette over an item's frames (sampled every 3rd frame),
// per band: the 15th-percentile left edge and 85th-percentile right edge. A
// plain union let a few frames of swaying claim the whole top of the frame on
// long items (the free band shrank to header-only chips); the percentile keeps
// the layout where the speaker actually is, and the rare extreme frame puts
// hair briefly over a panel's edge, which reads as depth.
const pct = (xs: number[], q: number) => {
  const a = [...xs].sort((m, n) => m - n);
  return a[Math.min(a.length - 1, Math.max(0, Math.round(q * (a.length - 1))))];
};
export function personHull(from: number, total: number, region: Region, width: number, height: number, fps: number): PersonShape | null {
  const acc = new Map<number, {y0: number; y1: number; x0: number[]; x1: number[]}>();
  let n = 0;
  for (let f = 0; f < total; f += 3) {
    const p = personAt(from + f, region, width, height, fps);
    if (!p) continue;
    n++;
    for (const r of p.rows) {
      const key = Math.round(r.y0);
      const a = acc.get(key);
      if (a) {
        a.x0.push(r.x0);
        a.x1.push(r.x1);
      } else acc.set(key, {y0: r.y0, y1: r.y1, x0: [r.x0], x1: [r.x1]});
    }
  }
  // a band the speaker occupies in fewer than 20% of the frames is not "his"
  const rows = [...acc.values()]
    .filter((a) => a.x0.length >= Math.max(1, n * 0.2))
    .map((a) => ({y0: a.y0, y1: a.y1, x0: pct(a.x0, 0.15), x1: pct(a.x1, 0.85)}))
    .sort((a, b) => a.y0 - b.y0);
  return makeShape(rows);
}

// ---------- stage items ---------------------------------------------------------------
const ItemHost: React.FC<{item: StageItem; total: number; from: number}> = ({item, total, from}) => {
  const {fps, width, height} = useVideoConfig();
  const f = useCurrentFrame();
  const C = REGISTRY[item.kind]?.[item.component];
  if (!C) return null;
  const region = item.region ?? DEFAULT_REGION;
  const cueFrame = (at: number) => Math.round((at - item.start) * fps);
  const hull = React.useMemo(() => personHull(from, total, region, width, height, fps), [from, total, region, width, height, fps]);
  const now = personAt(f + from, region, width, height, fps);
  const person = now ? {...now, hull: hull ?? undefined} : null;
  return <C total={total} fps={fps} cueFrame={cueFrame} region={region} accent={ACCENT} props={item.props ?? {}} person={person} />;
};

const Items: React.FC<{depth: 'behind' | 'front'}> = ({depth}) => {
  const {fps} = useVideoConfig();
  return (
    <>
      {(SD.stage ?? [])
        .filter((it) => (it.depth ?? 'front') === depth)
        .map((it, i) => {
          const from = Math.round(it.start * fps) + LAG;
          const total = Math.max(1, Math.round((it.end - it.start) * fps));
          return (
            <Sequence key={`${depth}${i}`} from={from} durationInFrames={total} layout="none">
              <ItemHost item={it} total={total} from={from} />
            </Sequence>
          );
        })}
    </>
  );
};

// windows (frames) where the person must be redrawn over something
function matteWindows(fps: number): [number, number][] {
  const w: [number, number][] = [];
  for (const s of SD.scenes ?? []) if (s.bg) w.push([Math.round(s.start * fps) + LAG, Math.round(s.end * fps) + LAG]);
  for (const it of SD.stage ?? []) if ((it.depth ?? 'front') === 'behind') w.push([Math.round(it.start * fps) + LAG, Math.round(it.end * fps) + LAG]);
  w.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [a, b] of w) {
    const last = merged[merged.length - 1];
    if (last && a <= last[1] + 2) last[1] = Math.max(last[1], b);
    else merged.push([a, b]);
  }
  return merged;
}

const LookLayer: React.FC<{children: React.ReactNode}> = ({children}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const scene = (SD.scenes ?? []).find((s) => s.look && s.look !== 'none' && f >= Math.round(s.start * fps) + LAG && f < Math.round(s.end * fps) + LAG);
  if (!scene) return <AbsoluteFill>{children}</AbsoluteFill>;
  const from = Math.round(scene.start * fps) + LAG;
  const to = Math.round(scene.end * fps) + LAG;
  const p = Math.min(interpolate(f, [from, from + 8], [0, 1], clampOpt), interpolate(f, [to - 8, to], [1, 0], clampOpt));
  const look = scene.look!;
  const grainy = look === 'documentary' || look === 'noir';
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{filter: LOOK_FILTER[look](p)}}>{children}</AbsoluteFill>
      {grainy ? <Grain opacity={0.22 * p} /> : null}
      {grainy ? <Vignette strength={0.55 * p} /> : null}
    </AbsoluteFill>
  );
};

export const Stage: React.FC = () => {
  const {fps} = useVideoConfig();
  const windows = SD.matte ? matteWindows(fps) : [];
  const picture = (
    <>
      <DynamicVideo />
      {(SD.scenes ?? [])
        .filter((s) => s.bg)
        .map((s, i) => {
          const from = Math.round(s.start * fps) + LAG;
          const total = Math.max(1, Math.round((s.end - s.start) * fps));
          return (
            <Sequence key={`sc${i}`} from={from} durationInFrames={total} layout="none">
              <SceneBg scene={s} total={total} />
            </Sequence>
          );
        })}
      <Items depth="behind" />
      {windows.map(([a, b], i) => (
        <Sequence key={`m${i}`} from={a} durationInFrames={b - a} layout="none">
          <DynamicVideo src={SD.matte!.src} frameOffset={a} startFrom={a} transparent />
        </Sequence>
      ))}
    </>
  );
  return (
    <>
      <LookLayer>{picture}</LookLayer>
      <Items depth="front" />
    </>
  );
};
