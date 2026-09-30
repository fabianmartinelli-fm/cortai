import React from 'react';
import {Img, staticFile, useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Icon, Layer, alpha, clamp, ease, pop} from '../info/shared';

// props {text, logoSrc?, at, icon?}   logo sits on a light plate, never recolored
export const Badge: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps} = sp;
  const f = useCurrentFrame();
  const at = p.at !== undefined ? cueFrame(p.at) : 4;
  const lk = pop(f, at, fps, {damping: 14, stiffness: 190, mass: 0.7});
  const bk = pop(f, at + (p.logoSrc ? 8 : 0), fps, {damping: 12, stiffness: 200, mass: 0.7});
  const sheen = ease(f, at + 10, at + 34);

  return (
    <Layer sp={sp} center>
      <div style={{display: 'flex', alignItems: 'center', gap: 22}}>
        {p.logoSrc ? (
          <div style={{background: '#f4f4f6', borderRadius: 26, padding: '14px 18px', display: 'flex', opacity: clamp(lk * 1.6), scale: String(0.8 + 0.2 * lk), boxShadow: '0 20px 44px rgba(4,5,8,0.5), 0 4px 10px rgba(4,5,8,0.3)'}}>
            <Img src={staticFile(p.logoSrc)} style={{height: 68, width: 'auto', display: 'block'}} />
          </div>
        ) : null}
        <div
          style={{
            position: 'relative',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            background: accent,
            color: C.ink,
            borderRadius: 999,
            padding: '20px 40px 20px 28px',
            fontWeight: 900,
            fontSize: 44,
            letterSpacing: 1,
            whiteSpace: 'nowrap',
            opacity: clamp(bk * 1.6),
            scale: String(0.6 + 0.4 * bk),
            boxShadow: `0 22px 50px ${alpha(accent, 0.4)}, 0 4px 10px rgba(4,5,8,0.3)`,
          }}
        >
          <Icon name={p.icon ?? 'link'} size={46} color={C.ink} sw={2.6} p={ease(f, at + 4, at + 20)} />
          <span>{p.text}</span>
          <div style={{position: 'absolute', top: 0, bottom: 0, width: 90, left: `${-20 + sheen * 130}%`, background: 'linear-gradient(100deg, rgba(255,255,255,0), rgba(255,255,255,0.35), rgba(255,255,255,0))', opacity: 1 - sheen * 0.3, transform: 'skewX(-18deg)'}} />
        </div>
      </div>
    </Layer>
  );
};
