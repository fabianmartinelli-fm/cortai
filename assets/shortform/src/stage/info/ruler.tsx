import React from 'react';
import {Easing, interpolate, useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, MONO, Layer, SHADOW, alpha, clamp, ease, pop, toneColor} from './shared';

type Band = {from: number; to: number; label: string; sub?: string; at: number; tone?: 'accent' | 'ok' | 'neutral'};

// Vertical scale (altitude-like): ticks, labelled bands that rise from their base, optional travelling marker.
// props {min, max, unit, ticks, bands, marker?:{from,to,at,endAt}, decimals?}
export const Ruler: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const min: number = p.min ?? 0;
  const max: number = p.max ?? 1;
  const ticks: number[] = p.ticks ?? [];
  const bands: Band[] = p.bands ?? [];
  const unit: string = p.unit ?? '';
  const decimals: number = p.decimals ?? 0;
  const W = region.w;
  const H = region.h;

  const padT = 88;
  const padB = 40;
  const axisX = 236;
  const y = (v: number) => H - padB - ((v - min) / (max - min || 1)) * (H - padT - padB);
  const enter = pop(f, 0, fps, {damping: 18, stiffness: 150, mass: 0.8});
  const nf = (v: number) => v.toLocaleString('pt-BR', {minimumFractionDigits: decimals, maximumFractionDigits: decimals});

  const m = p.marker as {from: number; to: number; at: number; endAt: number} | undefined;
  let mv = 0;
  let mk = 0;
  if (m) {
    const a = cueFrame(m.at);
    const b = cueFrame(m.endAt);
    const t = interpolate(f, [a, Math.max(b, a + 1)], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});
    mv = m.from + (m.to - m.from) * t;
    mk = pop(f, Math.max(0, a - 6), fps);
  }
  const latest = bands.reduce((acc, b, i) => (f >= cueFrame(b.at) ? i : acc), -1);

  return (
    <Layer sp={sp}>
      <div style={{position: 'absolute', inset: 0, background: C.glass, border: `2px solid ${C.border}`, borderRadius: 34, boxShadow: SHADOW, opacity: clamp(enter * 1.5), scale: String(0.94 + 0.06 * enter), translate: `0px ${(1 - enter) * 34}px`}}>
        <div style={{position: 'absolute', left: 40, top: 30, color: C.muted, fontWeight: 900, fontSize: 26, letterSpacing: 5, textTransform: 'uppercase', opacity: ease(f, 6, 18)}}>{unit}</div>

        <svg width={W} height={H} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
          <line x1={axisX} x2={axisX} y1={y(max)} y2={y(min)} stroke="#fff" strokeOpacity={0.35} strokeWidth={3} strokeLinecap="round" strokeDasharray={1} pathLength={1} strokeDashoffset={1 - ease(f, 4, 26)} />
          {ticks.map((t, i) => {
            const k = ease(f, 8 + i * 3, 20 + i * 3);
            return (
              <g key={i} opacity={k}>
                <line x1={axisX - 16} x2={axisX} y1={y(t)} y2={y(t)} stroke="#fff" strokeOpacity={0.5} strokeWidth={3} strokeLinecap="round" />
                <text x={axisX - 28} y={y(t) + 9} textAnchor="end" fill={C.muted} fontFamily={MONO} fontSize={26} fontWeight={400}>
                  {nf(t)}
                </text>
              </g>
            );
          })}
        </svg>

        {bands.map((b, i) => {
          const a = cueFrame(b.at);
          const col = toneColor(b.tone ?? 'accent', accent, '#d6d8de');
          const grow = ease(f, a, a + 16);
          const k = pop(f, a + 4, fps, {damping: 15, stiffness: 190});
          const isNow = i === latest;
          const top = y(b.to);
          const bot = y(b.from);
          const mid = (top + bot) / 2;
          return (
            <React.Fragment key={i}>
              <div
                style={{
                  position: 'absolute',
                  left: axisX + 12,
                  top,
                  width: 30,
                  height: bot - top,
                  borderRadius: 12,
                  background: col,
                  opacity: isNow ? 1 : 0.5,
                  transformOrigin: '50% 100%',
                  scale: `1 ${grow}`,
                  boxShadow: isNow ? `0 0 34px ${alpha(col, 0.5)}` : undefined,
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  left: axisX + 66,
                  top: mid,
                  right: 34,
                  transform: 'translateY(-50%)',
                  padding: '10px 24px 12px',
                  borderRadius: 20,
                  background: C.glassDeep,
                  border: `2px solid ${isNow ? alpha(col, 0.8) : C.border}`,
                  boxShadow: '0 14px 34px rgba(4,5,8,0.5)',
                  opacity: clamp(k * 1.6),
                  translate: `${(1 - k) * -30}px 0px`,
                }}
              >
                <div style={{color: '#fff', fontWeight: 900, fontSize: 36, lineHeight: 1.1}}>{b.label}</div>
                {b.sub ? <div style={{color: C.muted, fontWeight: 600, fontSize: 26, marginTop: 4, lineHeight: 1.15}}>{b.sub}</div> : null}
              </div>
            </React.Fragment>
          );
        })}

        {m ? (
          <div
            style={{
              position: 'absolute',
              left: 20,
              top: y(mv),
              width: axisX - 4,
              transform: 'translateY(-50%)',
              opacity: clamp(mk * 1.6),
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <div style={{background: accent, color: C.ink, fontFamily: MONO, fontWeight: 700, fontSize: 30, borderRadius: 16, padding: '8px 16px', whiteSpace: 'nowrap', boxShadow: `0 12px 30px ${alpha(accent, 0.45)}`}}>
              {nf(mv)} {unit}
            </div>
            <div style={{width: 0, height: 0, borderTop: '14px solid transparent', borderBottom: '14px solid transparent', borderLeft: `20px solid ${accent}`}} />
          </div>
        ) : null}
      </div>
    </Layer>
  );
};
