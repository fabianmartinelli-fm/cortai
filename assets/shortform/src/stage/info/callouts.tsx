import React from 'react';
import {useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Layer, alpha, clamp, ease, pop} from './shared';

type Item = {text: string; sub?: string; x: number; y: number; side: 'left' | 'right'; at: number};

// Leader-line labels: dot on the target, angled leader, plate at the side.
export const Callouts: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const items: Item[] = p.items ?? [];
  const W = region.w;
  const H = region.h;

  return (
    <Layer sp={sp}>
      <svg width={W} height={H} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
        {items.map((it, i) => {
          const a = cueFrame(it.at);
          const s = it.side === 'left' ? -1 : 1;
          const bend = {x: it.x + s * 46, y: it.y - 40};
          const end = {x: it.x + s * 120, y: it.y - 40};
          const draw = ease(f, a + 4, a + 18);
          const d = `M${it.x} ${it.y} L${bend.x} ${bend.y} L${end.x} ${end.y}`;
          const k = pop(f, a, fps, {damping: 11, stiffness: 240});
          const ring = ease(f, a, a + 22);
          return (
            <g key={i}>
              <circle cx={it.x} cy={it.y} r={16 + 30 * ring} fill="none" stroke={accent} strokeWidth={4} opacity={(1 - ring) * 0.9} />
              <path d={d} fill="none" stroke="rgba(6,7,10,0.6)" strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} opacity={draw > 0 ? 1 : 0} />
              <path d={d} fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} opacity={draw > 0 ? 1 : 0} />
              <circle cx={it.x} cy={it.y} r={17 * k} fill={accent} stroke="#fff" strokeWidth={5} />
            </g>
          );
        })}
      </svg>
      {items.map((it, i) => {
        const a = cueFrame(it.at);
        const s = it.side === 'left' ? -1 : 1;
        const k = pop(f, a + 8, fps, {damping: 15, stiffness: 190});
        const endX = it.x + s * 120;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              top: it.y - 40,
              ...(s === 1 ? {left: endX} : {right: W - endX}),
              transform: 'translateY(-50%)',
              padding: '12px 26px 13px',
              borderRadius: 20,
              background: C.glass,
              border: `2px solid ${alpha(accent, 0.7)}`,
              boxShadow: '0 18px 44px rgba(4,5,8,0.55), 0 4px 10px rgba(4,5,8,0.3)',
              opacity: clamp(k * 1.6),
              translate: `${s * (1 - k) * 34}px 0px`,
              width: 'max-content',
              maxWidth: s === 1 ? W - endX : endX,
            }}
          >
            <div style={{color: '#fff', fontWeight: 900, fontSize: 36, lineHeight: 1.1}}>{it.text}</div>
            {it.sub ? <div style={{color: C.muted, fontWeight: 600, fontSize: 26, marginTop: 4, lineHeight: 1.15}}>{it.sub}</div> : null}
          </div>
        );
      })}
    </Layer>
  );
};
