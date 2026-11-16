/**
 * Motion-loop core: time, easing, randomness, colour and the palette.
 *
 * The contract every loop in this folder keeps:
 *   draw(c, w, h, t, P) paints ONE frame on a 2D canvas, t in [0, LOOP) seconds.
 *   - pure of t: no Math.random, no Date, nothing carried between frames. The
 *     host renders sub-frames out of order for motion blur, and loop_check.py
 *     compares the last frame with the first.
 *   - every motion has a period that DIVIDES LOOP (1, 1.5, 2, 3, 4, 6, 12 s),
 *     so t = 12 is t = 0. Scrolls move whole repeats per period; streams move
 *     one row per period; rotations of an n-fold shape turn TAU/n per period.
 *   - a surge is a time WARP (tw = t + a·sin(TAU·t/6)), never a speed change.
 *   - inside a cycle, holds and windows (win) chain anticipation → action →
 *     overshoot → settle; where a cycle has a rest, put the loop point in it.
 *   - sizes in u = min(w, h)/100, counts from w and h, so a loop fills 9:16,
 *     16:9 and a small stage region alike.
 *   - colours only from the palette P (three tones from one brand colour).
 */

export const LOOP = 12;
export const TAU = Math.PI * 2;

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const fract = (x: number) => x - Math.floor(x);
export const mod = (a: number, n: number) => ((a % n) + n) % n;
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
// 0→1 position inside a cycle of `period` seconds; `off` in cycles
export const phase = (t: number, period: number, off = 0) => fract(t / period + off);
// 0 before a, 0→1 across [a, b], 1 after b (feed it to an ease)
export const win = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
export const smooth = (a: number, b: number, x: number) => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
// fixed pseudo-random 0…1 per element index; different salt per property
export const rand = (i: number, salt = 0) => fract(Math.sin(i * 127.1 + salt * 311.7 + 74.7) * 43758.5453);

export const ease = {
  outCubic: (k: number) => 1 - Math.pow(1 - k, 3),
  outQuart: (k: number) => 1 - Math.pow(1 - k, 4),
  outExpo: (k: number) => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k)),
  inOutSine: (k: number) => 0.5 - 0.5 * Math.cos(Math.PI * k),
  inOutCubic: (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  // exits only (a shape leaving), never an entrance
  inCubic: (k: number) => k * k * k,
  outBack: (k: number, s = 1.70158) => 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2),
  // damped overshoot, PINNED to exactly 1 at k = 1 (a loop must close)
  spring: (k: number, freq = 2.2, decay = 5) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.exp(-decay * k) * Math.cos(TAU * freq * k) * (1 - k)),
};

// a counter that steps once per period with an eased move in between:
// floor + ease(phase). Continuous at every step; LOOP/period steps per loop, so
// a quarter turn per step closes only when LOOP/period is a multiple of 4.
export const stepper = (t: number, period: number, off: number, e: (k: number) => number) =>
  Math.floor(t / period + off) + e(phase(t, period, off));

// after-shake that dies to exactly 0 by `end` seconds (jelly, wobble)
export const settle = (tau: number, freq: number, decay: number, end: number) =>
  tau <= 0 ? 0 : Math.exp(-tau / decay) * Math.sin(TAU * freq * tau) * (1 - smooth(end * 0.6, end, tau));

// smooth wander that repeats every `period` s: integer harmonics on a circle, ~[-1, 1]
export const loopNoise = (t: number, seed: number, period = LOOP) => {
  const a = TAU * (t / period);
  return (
    0.55 * Math.sin(a + rand(seed, 1) * TAU) +
    0.3 * Math.sin(2 * a + rand(seed, 2) * TAU) +
    0.15 * Math.sin(3 * a + rand(seed, 3) * TAU)
  );
};

// perspective: divide by depth ONCE
export const proj = (x: number, y: number, z: number, f: number, cx: number, cy: number): [number, number] => [cx + (f * x) / z, cy + (f * y) / z];

// ---------- colour ----------------------------------------------------------------
// Reads #rgb, #rrggbb(aa) and rgb()/rgba(): a hex-only parser turns an rgb()
// palette override silently black.
export function toRgb(c: string): [number, number, number] {
  const s = c.trim();
  if (s.startsWith('#')) {
    let h = s.slice(1);
    if (h.length === 3 || h.length === 4) h = h.slice(0, 3).split('').map((x) => x + x).join('');
    const n = parseInt(h.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = s.match(/[\d.]+/g);
  return m ? [+m[0], +m[1], +m[2]] : [0, 0, 0];
}
const hex2 = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
export const mix = (a: string, b: string, k: number) => {
  const A = toRgb(a);
  const B = toRgb(b);
  return `#${hex2(lerp(A[0], B[0], k))}${hex2(lerp(A[1], B[1], k))}${hex2(lerp(A[2], B[2], k))}`;
};
export const rgba = (c: string, a: number) => {
  const [r, g, b] = toRgb(c);
  return `rgba(${r},${g},${b},${clamp01(a).toFixed(3)})`;
};
const luma = (c: string) => {
  const [r, g, b] = toRgb(c);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};

// ---------- palette ---------------------------------------------------------------
// Three tones from one brand colour. When a loop loses contrast in one tone,
// change the tone; do not add a colour.
//   dark   near-black (a breath of the accent) · accent motif · paper second
//   accent the brand colour as the field · ink motif · paper second
//   light  warm paper · ink motif · accent second
export type Tone = 'dark' | 'accent' | 'light';
export type Palette = {tone: Tone; bg: string; fg: string; fg2: string; mid: string; accent: string; paper: string; ink: string};

const PAPER = '#f2eee7';
const INK = '#111215';

export function makePalette(accent: string, tone: Tone = 'dark', over: Partial<Omit<Palette, 'tone'>> = {}): Palette {
  const A = over.accent ?? accent;
  const paper = over.paper ?? PAPER;
  const ink = over.ink ?? INK;
  let p: Palette;
  if (tone === 'accent') {
    // ink on a light accent, paper on a dark one
    const motif = luma(A) > 0.45 ? ink : paper;
    p = {tone, bg: A, fg: motif, fg2: motif === ink ? paper : ink, mid: mix(A, motif, 0.2), accent: A, paper, ink};
  } else if (tone === 'light') {
    p = {tone, bg: paper, fg: ink, fg2: A, mid: mix(paper, ink, 0.11), accent: A, paper, ink};
  } else {
    const bg = mix('#0a0b0e', A, 0.05);
    p = {tone, bg, fg: A, fg2: paper, mid: mix(bg, paper, 0.13), accent: A, paper, ink};
  }
  return {...p, ...over, tone};
}

export type Draw = (c: CanvasRenderingContext2D, w: number, h: number, t: number, P: Palette) => void;

// ---------- small drawing helpers ---------------------------------------------------
export const dot = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  c.moveTo(x + r, y);
  c.arc(x, y, Math.max(0, r), 0, TAU);
};
export const poly = (c: CanvasRenderingContext2D, pts: [number, number][]) => {
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
};
// regular n-gon / star around (x, y), first vertex up
export const ngon = (x: number, y: number, r: number, n: number, rot = 0, inner = 1): [number, number][] => {
  const pts: [number, number][] = [];
  const m = inner === 1 ? n : n * 2;
  for (let i = 0; i < m; i++) {
    const a = rot - Math.PI / 2 + (i * TAU) / m;
    const rr = inner === 1 || i % 2 === 0 ? r : r * inner;
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  return pts;
};
export const rrect = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  const k = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
};
