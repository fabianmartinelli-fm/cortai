import React from 'react';
import {useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Eyebrow, Layer, alpha, card, clamp, ease, pop, toneColor} from './shared';

type Lane = {label: string; target: string; targetSub?: string; at: number; tone?: 'accent' | 'neutral' | 'ok'};

// cubic bezier + straight tail → polyline with arc lengths
function lanePoly(x0: number, y0: number, x1: number, y1: number, x2: number) {
  const pts: {x: number; y: number}[] = [];
  const dx = x1 - x0;
  const N = 28;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const u = 1 - t;
    const c1x = x0 + dx * 0.55;
    const c2x = x1 - dx * 0.55;
    pts.push({
      x: u * u * u * x0 + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * x1,
      y: u * u * u * y0 + 3 * u * u * t * y0 + 3 * u * t * t * y1 + t * t * t * y1,
    });
  }
  pts.push({x: x2, y: y1});
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return {pts, cum, len: cum[cum.length - 1]};
}
const at = (poly: ReturnType<typeof lanePoly>, k: number) => {
  const d = clamp(k) * poly.len;
  for (let i = 1; i < poly.pts.length; i++) {
    if (poly.cum[i] >= d) {
      const t = (d - poly.cum[i - 1]) / (poly.cum[i] - poly.cum[i - 1] || 1);
      return {x: poly.pts[i - 1].x + (poly.pts[i].x - poly.pts[i - 1].x) * t, y: poly.pts[i - 1].y + (poly.pts[i].y - poly.pts[i - 1].y) * t};
    }
  }
  return poly.pts[poly.pts.length - 1];
};

export const Flow: React.FC<StageComponentProps> = (sp) => {
  const {props: p, region, accent, cueFrame, fps} = sp;
  const f = useCurrentFrame();
  const lanes: Lane[] = p.lanes ?? [];
  const src = p.source ?? {label: ''};
  const N = lanes.length;
  if (!N) return null;
  const W = region.w;
  const H = region.h;

  const titleH = p.title ? 92 : 0;
  const rowH = Math.min(270, (H - titleH) / N);
  const top0 = titleH + (H - titleH - rowH * N) / 2;
  const sy = top0 + (rowH * N) / 2;
  const srcW = 210;
  const srcH = 176;
  const tgtW = 310;
  const tgtH = Math.min(176, rowH - 36);
  const lx = srcW + 170;
  const tx = W - tgtW;

  const cues = lanes.map((l) => cueFrame(l.at));
  const activeIdx = cues.reduce((acc, c, i) => (f >= c ? i : acc), -1);
  const srcAt = Math.max(0, cues[0] - 20);
  const srcK = pop(f, srcAt, fps);

  return (
    <Layer sp={sp}>
      {p.title ? (
        <div style={{position: 'absolute', left: 0, top: 0, ...card({borderRadius: 22, padding: '14px 26px'}), opacity: ease(f, 0, 12), translate: `0px ${(1 - ease(f, 0, 12)) * -14}px`}}>
          <Eyebrow text={p.title} color={accent} style={{fontSize: 30, letterSpacing: 4}} />
        </div>
      ) : null}

      <svg width={W} height={H} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
        {lanes.map((l, i) => {
          const yi = top0 + rowH * (i + 0.5);
          const poly = lanePoly(srcW, sy, lx, yi, tx - 6);
          const d = poly.pts.map((q, j) => `${j ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(' ');
          const draw = ease(f, cues[i], cues[i] + 16);
          const col = toneColor(l.tone ?? 'accent', accent);
          const on = i === activeIdx ? ease(f, cues[i], cues[i] + 8) : i === activeIdx - 1 ? 1 - ease(f, cues[i + 1], cues[i + 1] + 8) : 0;
          const headP = (f - cues[i]) / 16;
          const pk = ((f - cues[i] - 16) % 44) / 44; // packet loop while active
          const pkPos = at(poly, pk < 0 ? 0 : pk);
          const headPos = at(poly, draw);
          return (
            <g key={i}>
              <path d={d} fill="none" stroke="rgba(6,7,10,0.55)" strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} opacity={draw > 0 ? 1 : 0} />
              <path d={d} fill="none" stroke={C.rail} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} opacity={draw > 0 ? 1 : 0} />
              <path d={d} fill="none" stroke={col} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} opacity={draw > 0 ? on : 0} />
              {headP >= 0 && headP < 1.05 ? <circle cx={headPos.x} cy={headPos.y} r={12} fill="#fff" opacity={1 - ease(f, cues[i] + 14, cues[i] + 20)} /> : null}
              {on > 0.05 && f > cues[i] + 16 ? <circle cx={pkPos.x} cy={pkPos.y} r={9} fill="#fff" opacity={on * (1 - Math.abs(pk - 0.5) * 0.5)} /> : null}
              {draw > 0.98 ? (
                <path d={`M${tx - 26} ${yi - 15} L${tx - 4} ${yi} L${tx - 26} ${yi + 15} Z`} fill={on > 0.5 ? col : C.rail} stroke="rgba(6,7,10,0.55)" strokeWidth={3} strokeLinejoin="round" />
              ) : null}
            </g>
          );
        })}
      </svg>

      {/* source node */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: sy - srcH / 2,
          width: srcW,
          height: srcH,
          ...card({borderRadius: 30, border: `2px solid ${alpha(accent, 0.55)}`}),
          padding: '0 26px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          opacity: clamp(srcK * 1.6),
          scale: String(0.86 + 0.14 * srcK),
          translate: `${(1 - srcK) * -30}px 0px`,
        }}
      >
        <div style={{color: '#fff', fontWeight: 900, fontSize: 40, lineHeight: 1.05}}>{src.label}</div>
        {src.sub ? <div style={{color: C.muted, fontWeight: 600, fontSize: 24, marginTop: 8, lineHeight: 1.2}}>{src.sub}</div> : null}
        <div style={{position: 'absolute', right: -12, top: srcH / 2 - 12, width: 24, height: 24, borderRadius: 99, background: accent, border: `4px solid ${C.ink}`}} />
      </div>

      {lanes.map((l, i) => {
        const yi = top0 + rowH * (i + 0.5);
        const col = toneColor(l.tone ?? 'accent', accent);
        const active = i === activeIdx;
        const tk = pop(f, cues[i] + 10, fps);
        const lk = pop(f, cues[i] + 4, fps, {damping: 18, stiffness: 190});
        const hi = active ? ease(f, cues[i] + 6, cues[i] + 16) : 0;
        const above = yi <= sy + 1;
        const labelLeft = lx - 20;
        const labelW = tx - 22 - labelLeft;
        return (
          <React.Fragment key={i}>
            <div
              style={{
                position: 'absolute',
                left: labelLeft,
                width: labelW,
                ...(above ? {bottom: H - (yi - 20)} : {top: yi + 20}),
                boxSizing: 'border-box',
                padding: '10px 18px 11px',
                borderRadius: 18,
                background: C.glassDeep,
                border: `2px solid ${active ? alpha(col, 0.7) : C.border}`,
                color: active ? '#fff' : C.sub,
                fontWeight: 600,
                fontSize: 30,
                lineHeight: 1.18,
                opacity: clamp(lk * 1.6),
                translate: `0px ${(1 - lk) * (above ? 14 : -14)}px`,
                boxShadow: '0 12px 28px rgba(4,5,8,0.45)',
              }}
            >
              {l.label}
            </div>
            <div
              style={{
                position: 'absolute',
                left: tx,
                top: yi - tgtH / 2,
                width: tgtW,
                height: tgtH,
                ...card({borderRadius: 28, border: `2px solid ${active ? alpha(col, 0.85) : C.border}`, boxShadow: active ? `0 30px 70px rgba(4,5,8,0.5), 0 0 0 6px ${alpha(col, 0.16)}` : undefined}),
                padding: '0 26px 0 34px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                opacity: clamp(tk * 1.6),
                scale: String(0.88 + 0.12 * tk),
                translate: `${(1 - tk) * 40}px 0px`,
                overflow: 'hidden',
              }}
            >
              <div style={{position: 'absolute', left: 0, top: 22, bottom: 22, width: 7, borderRadius: 4, background: col, opacity: 0.35 + 0.65 * hi}} />
              <div style={{color: '#fff', fontWeight: 900, fontSize: 36, lineHeight: 1.08}}>{l.target}</div>
              {l.targetSub ? <div style={{color: active ? C.sub : C.muted, fontWeight: 600, fontSize: 26, marginTop: 8, lineHeight: 1.2}}>{l.targetSub}</div> : null}
            </div>
          </React.Fragment>
        );
      })}
    </Layer>
  );
};
