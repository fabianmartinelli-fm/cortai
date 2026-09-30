import React from 'react';
import {Easing, interpolate, useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, FONT, Icon, Layer, alpha, areaOf, card, clamp, ease, headX, hullOf, placeFirst, pop, textW, tuck, wrap} from './shared';

const fmt = (v: number, decimals: number, format?: string) =>
  format === 'pt-BR' || format === undefined ? v.toLocaleString('pt-BR', {minimumFractionDigits: decimals, maximumFractionDigits: decimals}) : v.toFixed(decimals);

// props {from, to, at, endAt, prefix?, suffix?, label, decimals?, format?, delta?, deltaTone?, deltaDir?}
// Behind the speaker: the biggest number that fits a free zone — stacked (number over
// label) when there is height, else a row (number beside label) in the band above his head.
export const Counter: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const s = hullOf(sp);
  const from: number = p.from ?? 0;
  const to: number = p.to ?? 0;
  const a = p.at !== undefined ? cueFrame(p.at) : 6;
  const b = p.endAt !== undefined ? cueFrame(p.endAt) : a + 36;
  const decimals: number = p.decimals ?? 0;

  const L = React.useMemo(() => {
    const A = areaOf(region);
    const widest = [from, to].map((x) => fmt(x, decimals, p.format)).sort((x, y) => y.length - x.length)[0];
    const numW = (N: number) => textW(widest, N, 900, (-8 * N) / 210) + (p.prefix ? textW(p.prefix, N * 0.36, 900) + 12 : 0) + (p.suffix ? textW(p.suffix, N * 0.4, 900) + 12 : 0);
    const labelW = textW(String(p.label ?? ''), 36, 600) + (p.delta ? 22 + textW(p.delta, 32, 900) + 70 : 0);
    const vs = [
      ...[210, 170, 140].map((N) => ({mode: 'stack' as const, N, w: Math.max(numW(N), labelW) + 112, h: 38 + N + 34 + 26 + 44 + 40})),
      ...[150, 120, 96].map((N) => {
        const metaH = wrap(String(p.label ?? ''), 36, 600, 420).length * 43 + (p.delta ? 14 + 56 : 0);
        return {mode: 'row' as const, N, w: numW(N) + 36 + Math.min(labelW, 420) + 96, h: Math.max(N + 26, metaH + N * 0.12) + 56};
      }),
    ].filter((v) => v.w <= A.w);
    const first = vs[0] ?? {mode: 'stack' as const, N: 140, w: A.w, h: 300};
    if (!s) return {...first, box: {x: (region.w - first.w) / 2, y: (region.h - first.h) / 2, w: first.w, h: first.h}};
    const cx = headX(s, region.w / 2);
    const R = placeFirst(s, A, vs.length ? vs : [first], (q) => 0.4 * Math.abs(q.x + q.w / 2 - cx) + (q.y - A.y), {pad: -26});
    return {...R.v, box: tuck(s, R.box)};
  }, [s, region, from, to, decimals, p.format, p.prefix, p.suffix, p.label, p.delta]);

  const t = interpolate(f, [a, Math.max(b, a + 1)], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const v = from + (to - from) * t;
  const enter = pop(f, Math.max(0, a - 8), fps, {damping: 16, stiffness: 160});
  const done = f >= b;
  const land = pop(f, b, fps, {damping: 9, stiffness: 240, mass: 0.6});
  const flash = done ? 1 - ease(f, b, b + 18) : 0;
  const dk = pop(f, b + 6, fps);
  const deltaTone = p.deltaTone === 'ok' ? C.ok : accent;
  const {box, mode, N} = L;
  const row = mode === 'row';

  const number = (
    <div style={{display: 'flex', alignItems: 'baseline', justifyContent: row ? 'flex-start' : 'center', gap: 12, fontFamily: FONT, lineHeight: 1, whiteSpace: 'nowrap'}}>
      {p.prefix ? <span style={{fontWeight: 900, fontSize: N * 0.36, color: accent, letterSpacing: -1}}>{p.prefix}</span> : null}
      <span style={{fontWeight: 900, fontSize: N, color: '#fff', letterSpacing: (-8 * N) / 210, fontVariantNumeric: 'tabular-nums', scale: String(done ? 0.96 + 0.04 * land : 1), display: 'inline-block'}}>{fmt(v, decimals, p.format)}</span>
      {p.suffix ? <span style={{fontWeight: 900, fontSize: N * 0.4, color: accent, letterSpacing: -1}}>{p.suffix}</span> : null}
    </div>
  );
  const bar = (
    <div style={{height: 8, borderRadius: 4, background: 'rgba(255,255,255,0.08)', marginTop: row ? 18 : 26, width: '100%', overflow: 'hidden'}}>
      <div style={{height: '100%', width: `${t * 100}%`, background: accent, borderRadius: 4}} />
    </div>
  );
  const meta = (
    <div style={{display: 'flex', flexDirection: row ? 'column' : 'row', alignItems: row ? 'flex-start' : 'center', justifyContent: 'center', gap: row ? 14 : 22, marginTop: row ? 0 : 26, flexWrap: 'wrap'}}>
      <div style={{color: C.sub, fontWeight: 600, fontSize: 36, lineHeight: 1.2, opacity: ease(f, a, a + 12), maxWidth: row ? 420 : undefined}}>{p.label}</div>
      {p.delta ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            background: alpha(deltaTone, 0.18),
            border: `2px solid ${alpha(deltaTone, 0.7)}`,
            color: deltaTone,
            borderRadius: 99,
            padding: '8px 22px 8px 16px',
            fontWeight: 900,
            fontSize: 32,
            whiteSpace: 'nowrap',
            opacity: clamp(dk * 1.6),
            scale: String(0.8 + 0.2 * dk),
          }}
        >
          <Icon name="send" size={30} color={deltaTone} sw={2.8} style={{rotate: (p.deltaDir ?? 'down') === 'down' ? '180deg' : '0deg'}} />
          {p.delta}
        </div>
      ) : null}
    </div>
  );

  return (
    <Layer sp={sp}>
      <div
        style={{
          position: 'absolute',
          left: box.x,
          top: box.y,
          width: box.w,
          height: box.h,
          ...card({borderRadius: 40, border: `2px solid ${alpha(accent, 0.25 + 0.5 * flash)}`, boxShadow: `0 34px 80px rgba(4,5,8,0.55), 0 0 ${60 * flash}px ${alpha(accent, 0.35 * flash)}, inset 0 1px 0 rgba(255,255,255,0.06)`}),
          padding: row ? '28px 48px 28px 48px' : '38px 56px 40px',
          textAlign: row ? 'left' : 'center',
          display: row ? 'flex' : 'block',
          alignItems: 'flex-start',
          gap: 36,
          opacity: clamp(enter * 1.5),
          scale: String(0.9 + 0.1 * enter),
          translate: `0px ${(1 - enter) * 40}px`,
        }}
      >
        {row ? (
          <>
            <div>
              {number}
              {bar}
            </div>
            <div style={{paddingTop: N * 0.12}}>{meta}</div>
          </>
        ) : (
          <>
            {number}
            {bar}
            {meta}
          </>
        )}
      </div>
    </Layer>
  );
};
