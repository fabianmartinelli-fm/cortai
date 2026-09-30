import React from 'react';
import {useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Eyebrow, Layer, areaOf, card, clamp, ease, headX, hullOf, placeFirst, pop, textW, tuck} from '../info/shared';

const AMBER = '#f4b942';
const CX = 340;
const CY = 330;
const R = 270;
const SW = 46;
const VB_H = CY + 60;

// props {label, states:[{value:0..1, text, at}], at}
// Arc runs accent (0, left) → amber → ok (1, right): put the "bad" state at a low value.
// Behind the speaker: stacked card (dial over the reading) when a free zone is tall
// enough, else a row (dial beside the reading) that fits the band above his head.
export const Gauge: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const s = hullOf(sp);
  const at = p.at !== undefined ? cueFrame(p.at) : 4;
  const states: {value: number; text: string; at: number}[] = [...(p.states ?? [])].sort((a, b) => a.at - b.at);
  const cues = states.map((st) => cueFrame(st.at));
  const k = pop(f, at, fps, {damping: 16, stiffness: 150, mass: 0.85});

  const L = React.useMemo(() => {
    const A = areaOf(region);
    const label = String(p.label ?? '').toUpperCase();
    const stateW = (size: number) => Math.max(0, ...states.map((st) => textW(st.text, size, 900)));
    const stack = [760, 620, 500].map((w) => {
      const dial = w - 60;
      return {mode: 'stack' as const, w, dial, size: 68, h: 36 + 46 + dial * (VB_H / (2 * CX)) + 96 + 40};
    });
    const row = [340, 280, 220].flatMap((dial) =>
      [60, 48].map((size) => {
        const tw = Math.max(stateW(size), textW(label, 26, 900, 5));
        const dh = dial * (VB_H / (2 * CX));
        return {mode: 'row' as const, w: 34 + dial + 30 + tw + 40, dial, size, h: Math.max(dh, 46 + size * 1.25) + 64};
      }),
    );
    const vs = [...stack, ...row].filter((v) => v.w <= A.w);
    if (!s) return {...stack[0], box: {x: (region.w - stack[0].w) / 2, y: (region.h - stack[0].h) / 2, w: stack[0].w, h: stack[0].h}};
    const cx = headX(s, region.w / 2);
    const P = placeFirst(s, A, vs, (b) => 0.4 * Math.abs(b.x + b.w / 2 - cx) + (b.y - A.y), {pad: -24});
    return {...P.v, box: tuck(s, P.box)};
  }, [s, region, p.label, states]);

  // needle: spring from the previous target to the latest state's value
  const idx = cues.reduce((acc, c, i) => (f >= c ? i : acc), -1);
  const prevV = idx <= 0 ? 0.5 : states[idx - 1].value;
  const curV = idx < 0 ? 0.5 : states[idx].value;
  const sk = idx < 0 ? 0 : pop(f, cues[idx], fps, {damping: 9, stiffness: 70, mass: 0.9});
  const v = prevV + (curV - prevV) * sk;
  const rot = -90 + 180 * clamp(v, -0.04, 1.04);
  const segColor = v < 0.335 ? accent : v < 0.665 ? AMBER : C.ok;
  const cur = idx >= 0 ? states[idx] : undefined;
  const prev = idx > 0 ? states[idx - 1] : undefined;
  const sw = cur ? pop(f, cues[idx], fps, {damping: 14, stiffness: 200}) : 0;
  const swap = cur ? ease(f, cues[idx], cues[idx] + 6) : 0;

  const pt = (val: number, r: number) => {
    const a = Math.PI * (1 - val);
    return {x: CX + r * Math.cos(a), y: CY - r * Math.sin(a)};
  };
  const arc = (a: number, b: number) => {
    const p0 = pt(a, R);
    const p1 = pt(b, R);
    return `M${p0.x.toFixed(1)} ${p0.y.toFixed(1)} A${R} ${R} 0 0 1 ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  };
  const segs = [
    {a: 0, b: 0.325, c: accent},
    {a: 0.345, b: 0.655, c: AMBER},
    {a: 0.675, b: 1, c: C.ok},
  ];
  const {box, mode, dial, size} = L;
  const stackMode = mode === 'stack';

  const dialSvg = (
    <svg viewBox={`0 0 ${CX * 2} ${VB_H}`} width={dial} style={{display: 'block', overflow: 'visible'}}>
      <path d={arc(0, 1)} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={SW + 8} strokeLinecap="round" />
      {segs.map((sg, i) => {
        const d = ease(f, at + 4 + i * 6, at + 26 + i * 6);
        const active = v >= sg.a - 0.02 && v <= sg.b + 0.02;
        return <path key={i} d={arc(sg.a, sg.b)} fill="none" stroke={sg.c} strokeWidth={SW} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - d} opacity={(d > 0 ? 1 : 0) * (active ? 1 : 0.38)} />;
      })}
      {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
        const a = pt(t, R - SW / 2 - 18);
        const b = pt(t, R - SW / 2 - 34);
        return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fff" strokeOpacity={0.3} strokeWidth={4} strokeLinecap="round" />;
      })}
      <g transform={`rotate(${rot} ${CX} ${CY})`}>
        <path d={`M${CX - 13} ${CY} L${CX} ${CY - (R - 26)} L${CX + 13} ${CY} Z`} fill="#fff" stroke={C.ink} strokeWidth={4} strokeLinejoin="round" />
      </g>
      <circle cx={CX} cy={CY} r={30} fill={C.ink} stroke="#fff" strokeWidth={6} />
      <circle cx={CX} cy={CY} r={10} fill={segColor} />
    </svg>
  );
  const lh = Math.round(size * 1.35);
  const reading = (
    <div style={{position: 'relative', height: lh, marginTop: stackMode ? 4 : 10, whiteSpace: 'nowrap'}}>
      {prev ? <div style={{position: 'absolute', inset: 0, color: '#fff', fontWeight: 900, fontSize: size, lineHeight: `${lh}px`, opacity: 1 - swap, translate: `0px ${-swap * 20}px`}}>{prev.text}</div> : null}
      {cur ? <div style={{position: 'absolute', inset: 0, color: segColor, fontWeight: 900, fontSize: size, lineHeight: `${lh}px`, opacity: clamp(swap * 1.5), translate: `0px ${(1 - sw) * 26}px`}}>{cur.text}</div> : null}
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
          ...card({borderRadius: 38}),
          padding: stackMode ? '36px 30px 40px' : '32px 40px 32px 34px',
          opacity: clamp(k * 1.5),
          scale: String(0.92 + 0.08 * k),
          translate: `0px ${(1 - k) * 44}px`,
          textAlign: stackMode ? 'center' : 'left',
          display: stackMode ? 'block' : 'flex',
          // top-aligned: a card tucked behind the hair grows downwards only
          alignItems: 'flex-start',
          gap: 30,
        }}
      >
        {stackMode ? (
          <>
            <Eyebrow text={p.label ?? ''} color={C.muted} style={{opacity: ease(f, at + 2, at + 14), lineHeight: '36px'}} />
            <div style={{marginTop: 10, display: 'flex', justifyContent: 'center'}}>{dialSvg}</div>
            {reading}
          </>
        ) : (
          <>
            {dialSvg}
            <div>
              <Eyebrow text={p.label ?? ''} color={C.muted} style={{opacity: ease(f, at + 2, at + 14), lineHeight: '36px', whiteSpace: 'nowrap'}} />
              {reading}
            </div>
          </>
        )}
      </div>
    </Layer>
  );
};
