import React from 'react';
import {Img, staticFile, useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Icon, Layer, alpha, areaOf, clamp, ease, headX, hullOf, placeFirst, pop, textW} from '../info/shared';

// props {text, logoSrc?, at, icon?}   logo sits on a light plate, never recolored
// Behind the speaker: the pill goes to the free spot nearest the top-centre, at the
// largest size that clears his silhouette.
export const Badge: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const s = hullOf(sp);
  const at = p.at !== undefined ? cueFrame(p.at) : 4;
  const lk = pop(f, at, fps, {damping: 14, stiffness: 190, mass: 0.7});
  const bk = pop(f, at + (p.logoSrc ? 8 : 0), fps, {damping: 12, stiffness: 200, mass: 0.7});
  const sheen = ease(f, at + 10, at + 34);

  const L = React.useMemo(() => {
    const A = areaOf(region);
    const vs = [44, 38, 32].map((size) => {
      const logo = p.logoSrc ? size * 2.2 + 22 : 0;
      return {size, w: logo + 28 + size + 16 + textW(String(p.text ?? ''), size, 900, 1) + 40, h: Math.max(size * 1.2 + 40, logo ? size * 2.2 : 0)};
    });
    if (!s) return {...vs[0], box: {x: (region.w - vs[0].w) / 2, y: (region.h - vs[0].h) / 2, w: vs[0].w, h: vs[0].h}};
    const cx = headX(s, region.w / 2);
    const R = placeFirst(s, A, vs, (b) => 0.5 * Math.abs(b.x + b.w / 2 - cx) + (b.y - A.y), {pad: 4});
    return {...R.v, box: R.box};
  }, [s, region, p.text, p.logoSrc]);
  const {box, size} = L;

  return (
    <Layer sp={sp}>
      <div style={{position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, display: 'flex', alignItems: 'center', gap: 22}}>
        {p.logoSrc ? (
          <div style={{background: '#f4f4f6', borderRadius: 26, padding: '14px 18px', display: 'flex', opacity: clamp(lk * 1.6), scale: String(0.8 + 0.2 * lk), boxShadow: '0 20px 44px rgba(4,5,8,0.5), 0 4px 10px rgba(4,5,8,0.3)'}}>
            <Img src={staticFile(p.logoSrc)} style={{height: size * 1.55, width: 'auto', display: 'block'}} />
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
            fontSize: size,
            lineHeight: 1.2,
            letterSpacing: 1,
            whiteSpace: 'nowrap',
            opacity: clamp(bk * 1.6),
            scale: String(0.6 + 0.4 * bk),
            boxShadow: `0 22px 50px ${alpha(accent, 0.4)}, 0 4px 10px rgba(4,5,8,0.3)`,
          }}
        >
          <Icon name={p.icon ?? 'link'} size={size + 2} color={C.ink} sw={2.6} p={ease(f, at + 4, at + 20)} />
          <span>{p.text}</span>
          <div style={{position: 'absolute', top: 0, bottom: 0, width: 90, left: `${-20 + sheen * 130}%`, background: 'linear-gradient(100deg, rgba(255,255,255,0), rgba(255,255,255,0.35), rgba(255,255,255,0))', opacity: 1 - sheen * 0.3, transform: 'skewX(-18deg)'}} />
        </div>
      </div>
    </Layer>
  );
};
