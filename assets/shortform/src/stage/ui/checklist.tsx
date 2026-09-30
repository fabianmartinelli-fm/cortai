import React from 'react';
import {useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Eyebrow, Icon, Layer, alpha, card, clamp, ease, pop} from '../info/shared';

// props {title?, steps:[{text, sub?, at}]}
export const Checklist: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const steps: {text: string; sub?: string; at: number}[] = p.steps ?? [];
  const cues = steps.map((s) => cueFrame(s.at));
  const k = pop(f, 0, fps, {damping: 16, stiffness: 150, mass: 0.85});
  const last = cues.reduce((acc, c, i) => (f >= c ? i : acc), -1);
  const D = 64;

  return (
    <Layer sp={sp} center>
      <div style={{...card({borderRadius: 38}), width: Math.min(region.w, 900), padding: '38px 44px 36px', opacity: clamp(k * 1.5), scale: String(0.94 + 0.06 * k), translate: `0px ${(1 - k) * 40}px`}}>
        {p.title ? <Eyebrow text={p.title} color={accent} style={{marginBottom: 14, opacity: ease(f, 2, 14)}} /> : null}
        {steps.map((s, i) => {
          const a = cues[i];
          const lit = f >= a;
          const kk = pop(f, a, fps, {damping: 11, stiffness: 230, mass: 0.6});
          const flash = lit ? 1 - ease(f, a, a + 22) : 0;
          const current = i === last;
          const conn = i < steps.length - 1 ? ease(f, cues[i + 1] - 8, cues[i + 1] + 4) : 0;
          return (
            <div key={i} style={{position: 'relative', display: 'flex', gap: 28, alignItems: 'flex-start', padding: '16px 18px', margin: '0 -18px', borderRadius: 24, background: alpha(accent, 0.14 * flash + (current ? 0.06 : 0))}}>
              {i < steps.length - 1 ? (
                <>
                  <div style={{position: 'absolute', left: 18 + D / 2 - 2, top: 16 + D, bottom: -16, width: 4, borderRadius: 2, background: 'rgba(255,255,255,0.12)'}} />
                  <div style={{position: 'absolute', left: 18 + D / 2 - 2, top: 16 + D, bottom: -16, width: 4, borderRadius: 2, background: accent, transformOrigin: '50% 0%', scale: `1 ${conn}`}} />
                </>
              ) : null}
              <div
                style={{
                  position: 'relative',
                  flexShrink: 0,
                  width: D,
                  height: D,
                  borderRadius: 99,
                  boxSizing: 'border-box',
                  background: lit ? accent : C.glassDeep,
                  border: `3px solid ${lit ? accent : '#3a3f49'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  scale: String(lit ? 0.85 + 0.15 * kk : 1),
                  boxShadow: lit ? `0 0 ${34 * flash}px ${alpha(accent, 0.6)}` : undefined,
                }}
              >
                {lit ? <Icon name="check" size={36} color={C.ink} sw={3.2} p={ease(f, a + 2, a + 14)} /> : <div style={{color: C.muted, fontWeight: 900, fontSize: 30}}>{i + 1}</div>}
              </div>
              <div style={{paddingTop: 4, opacity: lit ? 1 : 0.5}}>
                <div style={{color: lit ? '#fff' : C.sub, fontWeight: lit ? 900 : 600, fontSize: 38, lineHeight: 1.15}}>{s.text}</div>
                {s.sub ? <div style={{color: C.muted, fontWeight: 600, fontSize: 27, marginTop: 6, lineHeight: 1.2}}>{s.sub}</div> : null}
              </div>
            </div>
          );
        })}
      </div>
    </Layer>
  );
};
