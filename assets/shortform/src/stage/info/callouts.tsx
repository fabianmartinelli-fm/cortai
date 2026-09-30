import React from 'react';
import {useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Layer, alpha, areaOf, clamp, ease, grow, hullOf, isFree, place, pop, textW} from './shared';
import type {Box} from './shared';

type Item = {text: string; sub?: string; x: number; y: number; side: 'left' | 'right'; at: number};

// Leader-line labels: dot on the target, angled leader, plate at the side.
// Behind the speaker: the target dot may sit on him (it is hidden only if he is in
// front of it), but a plate never does — when the asked side is taken by his
// silhouette it flips to the other side, else moves to the nearest free spot and
// the leader follows it.
export const Callouts: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const s = hullOf(sp);
  const items: Item[] = p.items ?? [];
  const W = region.w;
  const H = region.h;

  const plates = React.useMemo(() => {
    const A = areaOf(region);
    const taken: Box[] = [];
    return items.map((it) => {
      const w = Math.max(textW(it.text, 36, 900), it.sub ? textW(it.sub, 30, 600) : 0) + 56;
      const h = 73 + (it.sub ? 40 : 0);
      const at = (side: 'left' | 'right') => {
        const sx = side === 'left' ? -1 : 1;
        const ex = it.x + sx * 120;
        return {x: sx === 1 ? ex : ex - w, y: it.y - 40 - h / 2, w, h};
      };
      const other = it.side === 'left' ? 'right' : 'left';
      let box = [at(it.side), at(other)].find((b) => b.x >= A.x && b.x + b.w <= A.x + A.w && isFree(s, b, 10, taken));
      if (!box) {
        const want = at(it.side);
        box = place(s, A, w, h, (b) => Math.hypot(b.x + b.w / 2 - (want.x + w / 2), b.y + b.h / 2 - (want.y + h / 2)), {pad: 10, avoid: taken}) ?? want;
      }
      taken.push(grow(box, 12));
      const right = box.x + box.w / 2 >= it.x;
      // leader: dot → elbow → plate edge
      const end = {x: right ? box.x : box.x + box.w, y: box.y + box.h / 2};
      const bend = {x: end.x + (right ? -Math.min(60, Math.abs(end.x - it.x) / 2) : Math.min(60, Math.abs(end.x - it.x) / 2)), y: end.y};
      return {box, end, bend, right};
    });
  }, [s, region, items]);

  return (
    <Layer sp={sp}>
      <svg width={W} height={H} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
        {items.map((it, i) => {
          const a = cueFrame(it.at);
          const {end, bend} = plates[i];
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
        const {box, right} = plates[i];
        const k = pop(f, a + 8, fps, {damping: 15, stiffness: 190});
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: box.x,
              top: box.y,
              width: box.w,
              height: box.h,
              boxSizing: 'border-box',
              padding: '12px 26px 13px',
              borderRadius: 20,
              background: C.glass,
              border: `2px solid ${alpha(accent, 0.7)}`,
              boxShadow: '0 18px 44px rgba(4,5,8,0.55), 0 4px 10px rgba(4,5,8,0.3)',
              opacity: clamp(k * 1.6),
              translate: `${(right ? 1 : -1) * (1 - k) * 34}px 0px`,
              whiteSpace: 'nowrap',
            }}
          >
            <div style={{color: '#fff', fontWeight: 900, fontSize: 36, lineHeight: '44px'}}>{it.text}</div>
            {it.sub ? <div style={{color: C.muted, fontWeight: 600, fontSize: 30, marginTop: 4, lineHeight: '36px'}}>{it.sub}</div> : null}
          </div>
        );
      })}
    </Layer>
  );
};
