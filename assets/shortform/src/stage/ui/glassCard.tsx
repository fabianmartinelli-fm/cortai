import React from 'react';
import {useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Eyebrow, Icon, Layer, alpha, card, clamp, ease, pop} from '../info/shared';

// props {title, eyebrow?, icon?, lines:[{text, at}], at}
export const GlassCard: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const at = p.at !== undefined ? cueFrame(p.at) : 4;
  const lines: {text: string; at?: number}[] = p.lines ?? [];
  const k = pop(f, at, fps, {damping: 15, stiffness: 160, mass: 0.8});

  return (
    <Layer sp={sp} center>
      <div
        style={{
          ...card({borderRadius: 38}),
          width: Math.min(region.w, 900),
          padding: '38px 44px 40px',
          position: 'relative',
          opacity: clamp(k * 1.5),
          scale: String(0.92 + 0.08 * k),
          translate: `0px ${(1 - k) * 44}px`,
          overflow: 'hidden',
        }}
      >
        <div style={{position: 'absolute', left: 0, top: 0, bottom: 0, width: 8, background: accent, scale: `1 ${ease(f, at + 4, at + 22)}`, transformOrigin: '50% 0%'}} />
        <div style={{display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 24}}>
          <div style={{flex: 1}}>
            {p.eyebrow ? <Eyebrow text={p.eyebrow} color={accent} style={{opacity: ease(f, at + 4, at + 16), marginBottom: 10}} /> : null}
            <div style={{color: '#fff', fontWeight: 900, fontSize: 52, lineHeight: 1.08, opacity: ease(f, at + 2, at + 14), translate: `0px ${(1 - ease(f, at + 2, at + 14)) * 14}px`}}>{p.title}</div>
          </div>
          {p.icon ? (
            <div style={{width: 84, height: 84, borderRadius: 26, background: alpha(accent, 0.16), border: `2px solid ${alpha(accent, 0.6)}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0}}>
              <Icon name={p.icon} size={46} color={accent} sw={2.3} p={ease(f, at + 6, at + 24)} />
            </div>
          ) : null}
        </div>
        {lines.length ? <div style={{height: 3, background: C.border, margin: '26px 0 8px', borderRadius: 2}} /> : null}
        {lines.map((l, i) => {
          const la = l.at !== undefined ? cueFrame(l.at) : at + 20 + i * 12;
          const lk = ease(f, la, la + 12);
          return (
            <div key={i} style={{display: 'flex', gap: 22, alignItems: 'flex-start', marginTop: 20, opacity: lk, translate: `${(1 - lk) * 28}px 0px`}}>
              <div style={{width: 16, height: 16, borderRadius: 5, background: accent, marginTop: 16, flexShrink: 0, rotate: '45deg', scale: String(pop(f, la, fps, {damping: 10, stiffness: 240}))}} />
              <div style={{color: '#e6e8ec', fontWeight: 600, fontSize: 36, lineHeight: 1.25}}>{l.text}</div>
            </div>
          );
        })}
      </div>
    </Layer>
  );
};
