import React from 'react';
import {Easing, interpolate, useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, FONT, Icon, Layer, alpha, card, clamp, ease, pop} from './shared';

const fmt = (v: number, decimals: number, format?: string) =>
  format === 'pt-BR' || format === undefined ? v.toLocaleString('pt-BR', {minimumFractionDigits: decimals, maximumFractionDigits: decimals}) : v.toFixed(decimals);

// props {from, to, at, endAt, prefix?, suffix?, label, decimals?, format?, delta?, deltaTone?}
export const Counter: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps} = sp;
  const f = useCurrentFrame();
  const from: number = p.from ?? 0;
  const to: number = p.to ?? 0;
  const a = p.at !== undefined ? cueFrame(p.at) : 6;
  const b = p.endAt !== undefined ? cueFrame(p.endAt) : a + 36;
  const decimals: number = p.decimals ?? 0;

  const t = interpolate(f, [a, Math.max(b, a + 1)], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const v = from + (to - from) * t;
  const enter = pop(f, Math.max(0, a - 8), fps, {damping: 16, stiffness: 160});
  const done = f >= b;
  const land = pop(f, b, fps, {damping: 9, stiffness: 240, mass: 0.6});
  const flash = done ? 1 - ease(f, b, b + 18) : 0;
  const dk = pop(f, b + 6, fps);
  const deltaTone = p.deltaTone === 'ok' ? C.ok : accent;

  return (
    <Layer sp={sp} center>
      <div
        style={{
          ...card({borderRadius: 40, border: `2px solid ${alpha(accent, 0.25 + 0.5 * flash)}`, boxShadow: `0 34px 80px rgba(4,5,8,0.55), 0 0 ${60 * flash}px ${alpha(accent, 0.35 * flash)}, inset 0 1px 0 rgba(255,255,255,0.06)`}),
          padding: '38px 56px 40px',
          textAlign: 'center',
          opacity: clamp(enter * 1.5),
          scale: String(0.9 + 0.1 * enter),
          translate: `0px ${(1 - enter) * 40}px`,
          maxWidth: '100%',
        }}
      >
        <div style={{display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 12, fontFamily: FONT, lineHeight: 1}}>
          {p.prefix ? <span style={{fontWeight: 900, fontSize: 76, color: accent, letterSpacing: -1}}>{p.prefix}</span> : null}
          <span style={{fontWeight: 900, fontSize: 210, color: '#fff', letterSpacing: -8, fontVariantNumeric: 'tabular-nums', scale: String(done ? 0.96 + 0.04 * land : 1), display: 'inline-block'}}>{fmt(v, decimals, p.format)}</span>
          {p.suffix ? <span style={{fontWeight: 900, fontSize: 84, color: accent, letterSpacing: -1}}>{p.suffix}</span> : null}
        </div>
        <div style={{height: 8, borderRadius: 4, background: 'rgba(255,255,255,0.08)', margin: '26px auto 0', width: '100%', overflow: 'hidden'}}>
          <div style={{height: '100%', width: `${t * 100}%`, background: accent, borderRadius: 4}} />
        </div>
        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 22, marginTop: 26, flexWrap: 'wrap'}}>
          <div style={{color: C.sub, fontWeight: 600, fontSize: 36, lineHeight: 1.2, opacity: ease(f, a, a + 12)}}>{p.label}</div>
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
                opacity: clamp(dk * 1.6),
                scale: String(0.8 + 0.2 * dk),
              }}
            >
              <Icon name="send" size={30} color={deltaTone} sw={2.8} style={{rotate: (p.deltaDir ?? 'down') === 'down' ? '180deg' : '0deg'}} />
              {p.delta}
            </div>
          ) : null}
        </div>
      </div>
    </Layer>
  );
};
