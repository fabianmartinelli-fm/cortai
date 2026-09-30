/**
 * Shared kit for stage/info and stage/ui: fonts, palette, easing helpers, the
 * Layer (region box + exit) and a small stroke-icon set that draws on.
 * Everything runs on the item's LOCAL clock and is deterministic.
 */
import React from 'react';
import {Easing, interpolate, spring, useCurrentFrame} from 'remotion';
import {loadFont} from '@remotion/google-fonts/Poppins';
import {loadFont as loadMono} from '@remotion/google-fonts/JetBrainsMono';
import type {StageComponentProps} from '../../Stage';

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

/** Small caps eyebrow used above titles. */
export const Eyebrow: React.FC<{text: string; color: string; style?: React.CSSProperties}> = ({text, color, style}) => (
  <div style={{color, fontWeight: 900, fontSize: 26, letterSpacing: 5, textTransform: 'uppercase', ...style}}>{text}</div>
);
