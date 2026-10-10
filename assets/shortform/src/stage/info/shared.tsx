/**
 * Shared kit for stage/info and stage/ui: fonts, palette, easing helpers, the
 * Layer (region box + exit) and a small stroke-icon set that draws on.
 * Everything runs on the item's LOCAL clock and is deterministic.
 */
import React from 'react';
import {Easing, interpolate, spring, useCurrentFrame} from 'remotion';
import {loadFont} from '@remotion/google-fonts/Poppins';
import {loadFont as loadMono} from '@remotion/google-fonts/JetBrainsMono';
import type {StageComponentProps, Region} from '../../Stage';

export const FONT = loadFont('normal', {weights: ['400', '600', '900']}).fontFamily;
export const MONO = loadMono('normal', {weights: ['400', '700']}).fontFamily;

export const C = {
  glass: 'rgba(21,23,28,0.92)',
  glassDeep: 'rgba(12,13,16,0.95)',
  border: '#2a2e36',
  text: '#ffffff',
  sub: '#b3b7c0',
  muted: '#8a8f9b',
  ok: '#3ddc97',
  ink: '#0c0d10',
  rail: '#5a606c',
};

// layered, tinted shadow (not the generic 0 4px 6px)
export const SHADOW = '0 30px 70px rgba(4,5,8,0.5), 0 6px 18px rgba(4,5,8,0.35), inset 0 1px 0 rgba(255,255,255,0.05)';

export const card = (extra?: React.CSSProperties): React.CSSProperties => ({
  background: C.glass,
  border: `2px solid ${C.border}`,
  borderRadius: 30,
  boxShadow: SHADOW,
  boxSizing: 'border-box',
  ...extra,
});

export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const OPT = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

// ease-out cubic 0→1 between frames a and b
export const ease = (f: number, a: number, b: number) => interpolate(f, [a, Math.max(b, a + 1)], [0, 1], {...OPT, easing: Easing.out(Easing.cubic)});
export const lin = (f: number, a: number, b: number) => interpolate(f, [a, Math.max(b, a + 1)], [0, 1], OPT);

// spring entry keyed on a local frame (0 before `at`)
export const pop = (f: number, at: number, fps: number, cfg?: {damping?: number; stiffness?: number; mass?: number}) =>
  spring({frame: f - at, fps, config: {damping: 15, stiffness: 170, mass: 0.7, ...cfg}});

// color with alpha, works for any css color
export const alpha = (color: string, a: number) => `color-mix(in srgb, ${color} ${Math.round(a * 100)}%, transparent)`;

export const toneColor = (tone: string | undefined, accent: string, fallback = C.muted) =>
  tone === 'accent' ? accent : tone === 'ok' ? C.ok : tone === 'neutral' ? fallback : fallback;

/** Absolute box at the region, with the exit (last 8 frames) applied. */
export const Layer: React.FC<{sp: StageComponentProps; children: React.ReactNode; center?: boolean; style?: React.CSSProperties}> = ({sp, children, center, style}) => {
  const f = useCurrentFrame();
  const {x, y, w, h} = sp.region;
  const o = interpolate(f, [sp.total - 8, sp.total], [1, 0], {...OPT, easing: Easing.in(Easing.cubic)});
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: w,
        height: h,
        opacity: o,
        translate: `0px ${(1 - o) * 16}px`,
        fontFamily: FONT,
        display: center ? 'flex' : undefined,
        alignItems: center ? 'center' : undefined,
        justifyContent: center ? 'center' : undefined,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

// ---------- icons (24×24 stroke, draw-on via pathLength) -----------------------------
const ICONS: Record<string, string[]> = {
  bolt: ['M13 2.5 L4.5 13.5 H11 L10 21.5 L19.5 9.5 H13 Z'],
  brain: [
    'M12 18 V5',
    'M15 13 a4.17 4.17 0 0 1 -3 -4 a4.17 4.17 0 0 1 -3 4',
    'M17.598 6.5 A3 3 0 1 0 12 5 a3 3 0 1 0 -5.598 1.5',
    'M17.997 5.125 a4 4 0 0 1 2.526 5.77',
    'M18 18 a4 4 0 0 0 2 -7.464',
    'M19.967 17.483 A4 4 0 1 1 12 18 a4 4 0 1 1 -7.967 -.517',
    'M6 18 a4 4 0 0 1 -2 -7.464',
    'M6.003 5.125 a4 4 0 0 0 -2.526 5.77',
  ],
  shield: ['M12 3 L19 6 V11.5 C19 16 16 19.5 12 21 C8 19.5 5 16 5 11.5 V6 Z', 'M8.8 12 L11 14.2 L15.4 9.6'],
  check: ['M5 12.5 L10 17.5 L19 7'],
  user: ['M12 12.2 a4 4 0 1 0 0 -8 a4 4 0 1 0 0 8 Z', 'M4.5 21 C4.5 16.8 8 14.6 12 14.6 C16 14.6 19.5 16.8 19.5 21'],
  heart: ['M12 20 C5 15.2 3 11.6 3 8.6 A4.6 4.6 0 0 1 12 7 A4.6 4.6 0 0 1 21 8.6 C21 11.6 19 15.2 12 20 Z'],
  pin: ['M9 3.5 H15 L14.2 9.5 L17.5 13 H6.5 L9.8 9.5 Z', 'M12 13 V20.5'],
  link: ['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'],
  send: ['M12 19 V5', 'M5.5 11.5 L12 5 L18.5 11.5'],
  plus: ['M12 5 V19', 'M5 12 H19'],
  chat: ['M5 5 H19 a2 2 0 0 1 2 2 V15 a2 2 0 0 1 -2 2 H11 L6 21 V17 H5 a2 2 0 0 1 -2 -2 V7 a2 2 0 0 1 2 -2 Z'],
  cross: ['M6 6 L18 18', 'M18 6 L6 18'],
  arrow: ['M4 12 H19', 'M13 6 L19 12 L13 18'],
  mic: ['M12 3 a3 3 0 0 1 3 3 V12 a3 3 0 0 1 -6 0 V6 a3 3 0 0 1 3 -3 Z', 'M5.5 11 a6.5 6.5 0 0 0 13 0', 'M12 17.5 V21'],
  bookmark: ['M6.5 3.5 H17.5 V20.5 L12 16.5 L6.5 20.5 Z'],
};
export type IconName = keyof typeof ICONS | string;

export const Icon: React.FC<{name: IconName; size?: number; color?: string; sw?: number; p?: number; fill?: string; style?: React.CSSProperties}> = ({
  name,
  size = 40,
  color = '#fff',
  sw = 2.2,
  p = 1,
  fill,
  style,
}) => {
  const paths = ICONS[name] ?? ICONS.check;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{display: 'block', overflow: 'visible', ...style}}>
      {paths.map((d, i) => (
        <path
          key={i}
          d={d}
          fill={fill ?? 'none'}
          fillOpacity={fill ? clamp(p * 1.4 - 0.3) : undefined}
          stroke={color}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - clamp(p)}
          opacity={p > 0.001 ? 1 : 0}
        />
      ))}
    </svg>
  );
};

// ---------- behind-the-speaker layout ------------------------------------------------
// Components sit BEHIND the speaker (depth "behind"): panels may run behind his head,
// but TEXT is placed only where the silhouette never goes. Layout is computed against
// the hull (silhouette unioned over the whole item) so nothing jitters; with no
// silhouette (person null) the same code lays out in an empty region.
export type Box = {x: number; y: number; w: number; h: number};
export type Shape = NonNullable<StageComponentProps['person']>;

export const hullOf = (sp: StageComponentProps): Shape | null => (sp.person ? sp.person.hull ?? sp.person : null);

// frame px: text stays under the platform's top UI and above the caption band
export const SAFE_TOP = 64;
export const CAPTION_TOP = 1130;
export const areaOf = (r: Region, side = 24): Box => {
  const y = Math.max(0, SAFE_TOP - r.y);
  return {x: side, y, w: r.w - 2 * side, h: Math.max(0, Math.min(r.h, CAPTION_TOP - r.y) - y)};
};

export const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
export const grow = (b: Box, d: number): Box => ({x: b.x - d, y: b.y - d, w: b.w + 2 * d, h: b.h + 2 * d});

/** Box clear of the silhouette (grown by pad; a negative pad tests an inset, e.g. the text inside a card). */
export const isFree = (s: Shape | null, b: Box, pad = 12, avoid: Box[] = []) =>
  !(s && s.hits(grow(b, pad))) && !avoid.some((a) => overlaps(a, b));

/** First y where the silhouette touches the column [x0, x1]; Infinity if it never does. */
export const clearY = (s: Shape | null, x0: number, x1: number) =>
  s ? s.rows.reduce((m, r) => (r.x1 > x0 && r.x0 < x1 ? Math.min(m, r.y0) : m), Infinity) : Infinity;

/** Horizontal centre of the head (top 150 px of the silhouette). */
export const headX = (s: Shape | null, fallback: number) => {
  if (!s || !s.rows.length) return fallback;
  const top = s.rows.filter((r) => r.y0 < s.box.y + 150);
  return top.reduce((a, r) => a + (r.x0 + r.x1) / 2, 0) / top.length;
};

/**
 * Grid search for a w×h box inside `area` that is clear of the silhouette and of
 * `avoid`, minimising `cost`. Deterministic. null when nothing fits.
 */
export function place(s: Shape | null, area: Box, w: number, h: number, cost: (b: Box) => number, opt: {pad?: number; avoid?: Box[]; step?: number} = {}): Box | null {
  const {pad = 12, avoid = [], step = 8} = opt;
  const axis = (a0: number, len: number, size: number) => {
    const out: number[] = [];
    for (let v = a0; v + size <= a0 + len; v += step) out.push(v);
    if (len >= size) out.push(a0 + len - size);
    return out;
  };
  const xs = axis(area.x, area.w, w);
  const ys = axis(area.y, area.h, h);
  let best: Box | null = null;
  let bc = Infinity;
  for (const y of ys)
    for (const x of xs) {
      const b = {x, y, w, h};
      const c = cost(b);
      if (c >= bc || !isFree(s, b, pad, avoid)) continue;
      bc = c;
      best = b;
    }
  return best;
}

/** A card sitting just above the head runs its bottom down behind the hair (the depth cue). */
export const tuck = (s: Shape | null, b: Box, depth = 100): Box => {
  const cy = clearY(s, b.x + 30, b.x + b.w - 30);
  return Number.isFinite(cy) && cy - (b.y + b.h) < 70 && cy > b.y + b.h - 40 ? {...b, h: Math.max(b.h, cy + depth - b.y)} : b;
};

/** First variant (ordered by preference) that fits; else the last one forced at its cheapest spot. */
export function placeFirst<V extends {w: number; h: number}>(
  s: Shape | null,
  area: Box,
  variants: V[],
  cost: (b: Box, v: V) => number,
  opt: {pad?: number | ((v: V) => number); avoid?: Box[]; step?: number} = {},
): {v: V; box: Box; forced: boolean} {
  for (const v of variants) {
    const pad = typeof opt.pad === 'function' ? opt.pad(v) : opt.pad;
    const box = place(s, area, v.w, v.h, (b) => cost(b, v), {...opt, pad});
    if (box) return {v, box, forced: false};
  }
  const v = variants[variants.length - 1];
  const box = place(null, area, v.w, v.h, (b) => cost(b, v), {step: opt.step}) ?? {x: area.x, y: area.y, w: v.w, h: v.h};
  return {v, box, forced: true};
}

// ---------- text metrics (Poppins, no DOM: deterministic and safe before fonts load) ----
const em = (ch: string) => {
  if (ch === ' ') return 0.27;
  if ('iljI|!.,:;\'’·'.includes(ch)) return 0.28;
  if ('frtJ()[]'.includes(ch)) return 0.39;
  if ('mw'.includes(ch)) return 0.87;
  if ('MW'.includes(ch)) return 0.96;
  if ('—…'.includes(ch)) return 0.9;
  if (/[0-9$+%]/.test(ch)) return 0.62;
  if (/[A-Z]/.test(ch)) return 0.7;
  return 0.58;
};
/** Rendered width in px (4% safety). weight 400 / 600 / 900; ls = letter-spacing px. */
export const textW = (t: string, size: number, weight = 600, ls = 0) => {
  let u = 0;
  for (const ch of t.normalize('NFD').replace(/[̀-ͯ]/g, '')) u += em(ch);
  const k = weight >= 800 ? 1.1 : weight >= 600 ? 1.02 : 1;
  return (u * size * k + ls * t.length) * 1.04;
};
/** Greedy word wrap to maxW. */
export const wrap = (t: string, size: number, weight: number, maxW: number, ls = 0): string[] => {
  const lines: string[] = [];
  let cur = '';
  for (const w of t.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && textW(next, size, weight, ls) > maxW) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
};
/** One line if it fits maxW, else the two-line break with the shorter long line (a break after punctuation wins ties). */
export const balance = (t: string, size: number, weight: number, maxW: number, ls = 0): string[] => {
  if (textW(t, size, weight, ls) <= maxW) return [t];
  const w = t.split(/\s+/).filter(Boolean);
  let best = [t];
  let bc = Infinity;
  for (let i = 1; i < w.length; i++) {
    const a = w.slice(0, i).join(' ');
    const b = w.slice(i).join(' ');
    const c = Math.max(textW(a, size, weight, ls), textW(b, size, weight, ls)) - (/[,;:—–]$/.test(a) ? size * 2 : 0);
    if (c < bc) {
      bc = c;
      best = [a, b];
    }
  }
  return best;
};
export const maxLineW =(lines: string[], size: number, weight: number, ls = 0) => Math.max(0, ...lines.map((l) => textW(l, size, weight, ls)));

/** Small caps eyebrow used above titles. */
export const Eyebrow: React.FC<{text: string; color: string; style?: React.CSSProperties}> = ({text, color, style}) => (
  <div style={{color, fontWeight: 900, fontSize: 26, letterSpacing: 5, textTransform: 'uppercase', ...style}}>{text}</div>
);
