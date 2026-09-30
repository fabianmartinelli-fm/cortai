import React from 'react';
import {useCurrentFrame} from 'remotion';
import {loadFont as loadPlayfair} from '@remotion/google-fonts/PlayfairDisplay';
import type {StageComponentProps} from '../../Stage';
import {FONT, areaOf, clamp, clearY, ease, headX, hullOf, lin, pop, textW} from '../info/shared';

const SERIF = loadPlayfair('italic', {weights: ['900']}).fontFamily;

// props {text, style?: "impact" | "serif" | "outline", accent?: boolean, tilt?: boolean}
// A caption word shown BIG, high, BEHIND the head (fed by captions.hero; the Stage
// mounts it as a behind item so the person is redrawn over it). Sized to the
// largest lettering that fits the free band above the head: at most UNDER of each
// glyph's height runs down behind the hair, never lower.
type HeroStyle = 'impact' | 'serif' | 'outline';
const UNDER = 0.25;
const TOP_PAD = 14;
const MAX_SIZE = 560;

// em metrics of the visible glyph body: cap height, and x-height for a word with
// no ascender / capital / accent (its visible top is the x-height)
const FACE: Record<'sans' | 'serif', {cap: number; xh: number; wk: number}> = {
  sans: {cap: 0.7, xh: 0.55, wk: 1}, // Poppins
  serif: {cap: 0.71, xh: 0.52, wk: 0.9}, // Playfair Display (narrower than Poppins)
};

export const HeroWord: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, fps, region, total} = sp;
  const f = useCurrentFrame();
  const s = hullOf(sp);
  const style: HeroStyle = p.style === 'serif' || p.style === 'outline' ? p.style : 'impact';
  const serif = style === 'serif';
  const text: string = serif ? String(p.text ?? '') : String(p.text ?? '').toUpperCase();
  const M = FACE[serif ? 'serif' : 'sans'];
  const low = /^[acegmnopqrsuvwxyz\s.,;:!?'’-]+$/.test(text);
  const gk = low ? M.xh : M.cap;

  const L = React.useMemo(() => {
    const A = areaOf(region, 20);
    const cx = headX(s, region.w / 2);
    // silhouette rows are coarse bands (~60 px): clearY is the TOP of the band the
    // hair first touches, so the hair itself sits on average half a band lower
    const half = s && s.rows.length ? (s.rows[0].y1 - s.rows[0].y0) / 2 : 0;
    let out = null as null | {size: number; ls: number; x: number; w: number; g: number; base: number};
    for (let size = MAX_SIZE; size >= 80; size -= 8) {
      const ls = serif ? -0.01 * size : -0.045 * size;
      const w = textW(text, size, 900, ls) * M.wk;
      if (w > A.w) continue;
      const x = clamp(cx - w / 2, A.x, A.x + A.w - w);
      const g = gk * size;
      const top = clearY(s, x, x + w);
      // glyph bottom sits UNDER·g below the head top: the hair covers only that strip
      const base = Number.isFinite(top) ? top + half + UNDER * g : A.y + TOP_PAD + g;
      out = {size, ls, x, w, g, base};
      if (base - g >= A.y + TOP_PAD) break;
    }
    return out ?? {size: 80, ls: -3, x: A.x, w: A.w, g: gk * 80, base: A.y + TOP_PAD + gk * 80};
  }, [s, text, region, serif, gk, M.wk]);

  const {size, ls, x, w, g, base} = L;
  const cx = x + w / 2;

  // entry: spring scale up out of a blur, rising from behind the head; hold with
  // a slow push; fast exit (6 frames) up and out
  const k = pop(f, 0, fps, {damping: 12, stiffness: 150, mass: 0.8});
  const e = lin(f, total - 6, total);
  const scale = (0.62 + 0.38 * k) * (1 + 0.03 * (f / Math.max(1, total))) * (1 + 0.1 * e);
  const blur = 16 * (1 - ease(f, 0, 8)) + 10 * e;
  const opacity = clamp(f / 4) * (1 - e);
  const rise = (1 - k) * 70 - 24 * e;
  const tilt = p.tilt === false ? 0 : 6 + 18 * (1 - k);

  const fill = style === 'outline' ? 'none' : p.accent ? accent : serif ? '#ffffff' : 'url(#heroInk)';
  const stroke = style === 'outline' ? (p.accent ? accent : '#ffffff') : undefined;

  return (
    <div style={{position: 'absolute', left: region.x, top: region.y, width: region.w, height: region.h, pointerEvents: 'none'}}>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity,
          transformOrigin: `${cx}px ${base}px`,
          transform: `perspective(1600px) translateY(${rise}px) rotateX(${tilt}deg) scale(${scale})`,
          filter: `${blur > 0.3 ? `blur(${blur.toFixed(2)}px) ` : ''}drop-shadow(0 22px 40px rgba(0,0,0,0.42))`,
        }}
      >
        <svg width={region.w} height={region.h} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
          <defs>
            <linearGradient id="heroInk" gradientUnits="userSpaceOnUse" x1="0" y1={base - g} x2="0" y2={base}>
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="0.5" stopColor="#ffffff" />
              <stop offset="1" stopColor="#cdcdcd" />
            </linearGradient>
          </defs>
          <text
            x={cx}
            y={base}
            textAnchor="middle"
            fontFamily={serif ? SERIF : FONT}
            fontWeight={900}
            fontStyle={serif ? 'italic' : 'normal'}
            fontSize={size}
            letterSpacing={ls}
            fill={fill}
            stroke={stroke}
            strokeWidth={stroke ? Math.max(4, size * 0.032) : undefined}
            strokeLinejoin="round"
          >
            {text}
          </text>
        </svg>
      </div>
    </div>
  );
};
