import React from 'react';
import {useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Eyebrow, Layer, alpha, card, clamp, ease, pop} from '../info/shared';

const AMBER = '#f4b942';

// props {label, states:[{value:0..1, text, at}], at}
// Arc runs accent (0, left) → amber → ok (1, right): put the "bad" state at a low value.
export const Gauge: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const at = p.at !== undefined ? cueFrame(p.at) : 4;
  const states: {value: number; text: string; at: number}[] = [...(p.states ?? [])].sort((a, b) => a.at - b.at);
  const cues = states.map((s) => cueFrame(s.at));
  const k = pop(f, at, fps, {damping: 16, stiffness: 150, mass: 0.85});

  // needle: spring from the previous target to the latest state's value
  const idx = cues.reduce((acc, c, i) => (f >= c ? i : acc), -1);
  const prevV = idx <= 0 ? 0.5 : states[idx - 1].value;
  const curV = idx < 0 ? 0.5 : states[idx].value;
  const s = idx < 0 ? 0 : pop(f, cues[idx], fps, {damping: 9, stiffness: 70, mass: 0.9});
  const v = prevV + (curV - prevV) * s;
  const rot = -90 + 180 * clamp(v, -0.04, 1.04);

  const CX = 340;
  const CY = 330;
  const R = 270;
  const SW = 46;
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
  const segColor = v < 0.335 ? accent : v < 0.665 ? AMBER : C.ok;
  const cur = idx >= 0 ? states[idx] : undefined;
  const prev = idx > 0 ? states[idx - 1] : undefined;
  const sw = cur ? pop(f, cues[idx], fps, {damping: 14, stiffness: 200}) : 0;
  const swap = cur ? ease(f, cues[idx], cues[idx] + 6) : 0;

  return (
    <Layer sp={sp} center>
      <div style={{...card({borderRadius: 38}), width: Math.min(region.w, 760), padding: '36px 30px 40px', opacity: clamp(k * 1.5), scale: String(0.92 + 0.08 * k), translate: `0px ${(1 - k) * 44}px`, textAlign: 'center'}}>
        <Eyebrow text={p.label ?? ''} color={C.muted} style={{opacity: ease(f, at + 2, at + 14)}} />
        <svg viewBox={`0 0 ${CX * 2} ${CY + 60}`} width="100%" style={{display: 'block', overflow: 'visible', marginTop: 10}}>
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
        <div style={{position: 'relative', height: 92, marginTop: 4}}>
          {prev ? (
            <div style={{position: 'absolute', inset: 0, color: '#fff', fontWeight: 900, fontSize: 68, lineHeight: '92px', opacity: 1 - swap, translate: `0px ${-swap * 20}px`}}>{prev.text}</div>
          ) : null}
          {cur ? (
            <div style={{position: 'absolute', inset: 0, color: segColor, fontWeight: 900, fontSize: 68, lineHeight: '92px', opacity: clamp(swap * 1.5), translate: `0px ${(1 - sw) * 26}px`}}>{cur.text}</div>
          ) : null}
        </div>
      </div>
    </Layer>
  );
};
