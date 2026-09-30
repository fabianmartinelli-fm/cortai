import React from 'react';
import {interpolate, useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, FONT, Icon, Layer, SHADOW, alpha, clamp, ease, pop} from './shared';

type Pt = {x: number; y: number; label?: string; at?: number};

// monotone cubic (Fritsch–Carlson) through screen points → dense polyline, no overshoot
function sample(xs: number[], ys: number[], steps = 26): {x: number; y: number}[] {
  const n = xs.length;
  const d: number[] = [];
  const m: number[] = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  const out: {x: number; y: number}[] = [];
  for (let i = 0; i < n - 1; i++) {
    const h = xs[i + 1] - xs[i];
    for (let s = i === 0 ? 0 : 1; s <= steps; s++) {
      const t = s / steps;
      const h00 = 2 * t ** 3 - 3 * t ** 2 + 1;
      const h10 = t ** 3 - 2 * t ** 2 + t;
      const h01 = -2 * t ** 3 + 3 * t ** 2;
      const h11 = t ** 3 - t ** 2;
      out.push({x: xs[i] + t * h, y: h00 * ys[i] + h10 * h * m[i] + h01 * ys[i + 1] + h11 * h * m[i + 1]});
    }
  }
  return out;
}

export const Curve: React.FC<StageComponentProps> = (sp) => {
  const {props: p, region, accent, cueFrame, fps, total} = sp;
  const f = useCurrentFrame();
  const raw: Pt[] = [...(p.points ?? [])].sort((a, b) => a.x - b.x);
  if (raw.length < 2) return null;
  const W = region.w;
  const H = region.h;

  const title: string | undefined = p.title;
  const yLabel: string | undefined = p.yLabel;
  const xLabel: string | undefined = p.xLabel;
  const trend: 'down' | 'up' | undefined = p.trend;

  // plot rect (card-local px)
  const headH = (title ? 62 : 0) + (yLabel ? 36 : 0);
  const px0 = 70;
  const px1 = W - 70;
  const py0 = 34 + headH + (headH ? 96 : 84);
  const py1 = H - (xLabel ? 92 : 56);

  const xmin = raw[0].x;
  const xmax = raw[raw.length - 1].x;
  const ys0 = raw.map((q) => q.y);
  const ymin = Math.min(...ys0);
  const ymax = Math.max(...ys0);
  const sx = (x: number) => px0 + ((x - xmin) / (xmax - xmin || 1)) * (px1 - px0);
  const sy = (y: number) => py1 - ((y - ymin) / (ymax - ymin || 1)) * (py1 - py0);
  const scr = raw.map((q) => ({x: sx(q.x), y: sy(q.y)}));

  const poly = sample(
    scr.map((q) => q.x),
    scr.map((q) => q.y),
  );
  // arc length
  const cum: number[] = [0];
  for (let i = 1; i < poly.length; i++) cum[i] = cum[i - 1] + Math.hypot(poly[i].x - poly[i - 1].x, poly[i].y - poly[i - 1].y);
  const L = cum[cum.length - 1];
  const steps = (poly.length - 1) / (raw.length - 1);
  const frac = raw.map((_, i) => cum[Math.round(i * steps)] / L);

  // draw timeline: piecewise linear, interior points with an `at` pin the head to the spoken word
  const fs = p.drawStart !== undefined ? cueFrame(p.drawStart) : 10;
  let fe = p.drawEnd !== undefined ? cueFrame(p.drawEnd) : Math.max(fs + 30, total - 24);
  const kf: number[] = [fs];
  const kp: number[] = [0];
  raw.forEach((q, i) => {
    if (i === 0 || i === raw.length - 1 || q.at === undefined) return;
    const fr = Math.max(cueFrame(q.at), kf[kf.length - 1] + 1);
    kf.push(fr);
    kp.push(frac[i]);
  });
  fe = Math.max(fe, kf[kf.length - 1] + 1);
  kf.push(fe);
  kp.push(1);
  const head = interpolate(f, kf, kp, {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const frameAt = (fr: number) => interpolate(fr, kp, kf, {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

  // truncated polyline up to the head
  const headLen = head * L;
  const shown: {x: number; y: number}[] = [];
  let hx = poly[0].x;
  let hy = poly[0].y;
  for (let i = 0; i < poly.length; i++) {
    if (cum[i] <= headLen) shown.push(poly[i]);
    else {
      const t = (headLen - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
      hx = poly[i - 1].x + (poly[i].x - poly[i - 1].x) * t;
      hy = poly[i - 1].y + (poly[i].y - poly[i - 1].y) * t;
      shown.push({x: hx, y: hy});
      break;
    }
    hx = poly[i].x;
    hy = poly[i].y;
  }
  const line = shown.map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(' ');
  const area = `${line} L${hx.toFixed(1)} ${py1} L${poly[0].x.toFixed(1)} ${py1} Z`;

  const enter = pop(f, 0, fps, {damping: 18, stiffness: 150, mass: 0.8});
  const headOn = f >= fs && head < 0.999;
  const headFade = 1 - ease(f, fe, fe + 8);

  const labeled = raw.map((q, i) => ({q, i})).filter(({q}) => q.label);
  const lastLabeledI = labeled.length ? labeled[labeled.length - 1].i : -1;
  const down = trend === 'down' || (trend === undefined && raw[raw.length - 1].y < raw[0].y);

  return (
    <Layer sp={sp}>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: C.glass,
          border: `2px solid ${C.border}`,
          borderRadius: 34,
          boxShadow: SHADOW,
          opacity: clamp(enter * 1.5),
          scale: String(0.94 + 0.06 * enter),
          translate: `0px ${(1 - enter) * 34}px`,
        }}
      >
        {title ? (
          <div style={{position: 'absolute', left: 46, top: 36, right: 130, color: '#fff', fontWeight: 900, fontSize: 44, lineHeight: 1.1, opacity: ease(f, 4, 16)}}>{title}</div>
        ) : null}
        {yLabel ? (
          <div style={{position: 'absolute', left: 46, top: 36 + (title ? 62 : 0), color: C.muted, fontWeight: 600, fontSize: 26, letterSpacing: 3, textTransform: 'uppercase', opacity: ease(f, 8, 20)}}>{yLabel}</div>
        ) : null}
        {trend ? (
          <div
            style={{
              position: 'absolute',
              right: 40,
              top: 34,
              width: 76,
              height: 76,
              borderRadius: 99,
              background: alpha(accent, 0.16),
              border: `2px solid ${alpha(accent, 0.7)}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              scale: String(pop(f, 12, fps)),
            }}
          >
            <Icon name="send" size={40} color={accent} sw={2.6} style={{rotate: down ? '180deg' : '0deg'}} />
          </div>
        ) : null}

        <svg width={W} height={H} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
          <defs>
            <linearGradient id="curveFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accent} stopOpacity={0.34} />
              <stop offset="100%" stopColor={accent} stopOpacity={0} />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3].map((i) => {
            const y = py0 + ((py1 - py0) * i) / 3;
            return <line key={i} x1={px0} x2={px1} y1={y} y2={y} stroke="#fff" strokeOpacity={i === 3 ? 0.22 : 0.07} strokeWidth={2} strokeDasharray={i === 3 ? undefined : '3 12'} strokeLinecap="round" />;
          })}
          <path d={area} fill="url(#curveFill)" />
          <path d={line} fill="none" stroke={accent} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />
          {headOn ? (
            <>
              <circle cx={hx} cy={hy} r={26} fill={alpha(accent, 0.22)} opacity={headFade} />
              <circle cx={hx} cy={hy} r={11} fill="#fff" opacity={headFade} />
            </>
          ) : null}
          {labeled.map(({q, i}) => {
            const af = q.at !== undefined ? cueFrame(q.at) : Math.round(frameAt(frac[i]));
            const k = pop(f, af, fps, {damping: 12, stiffness: 220});
            const last = i === lastLabeledI;
            return (
              <g key={i} opacity={clamp(k * 2)}>
                <circle cx={scr[i].x} cy={scr[i].y} r={22 * k} fill={alpha(accent, 0.2)} />
                <circle cx={scr[i].x} cy={scr[i].y} r={11 * k} fill={last ? accent : '#fff'} stroke={C.ink} strokeWidth={4} />
              </g>
            );
          })}
        </svg>

        {labeled.map(({q, i}) => {
          const af = q.at !== undefined ? cueFrame(q.at) : Math.round(frameAt(frac[i]));
          const k = pop(f, af + 2, fps, {damping: 14, stiffness: 200});
          const last = i === lastLabeledI;
          const estW = String(q.label).length * 19 + 44;
          let left = down ? scr[i].x - 26 : scr[i].x - estW + 26;
          left = clamp(left, 14, W - estW - 14);
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left,
                top: scr[i].y - 86,
                padding: '8px 22px 9px',
                borderRadius: 18,
                whiteSpace: 'nowrap',
                fontWeight: 900,
                fontSize: last ? 40 : 32,
                lineHeight: 1.2,
                color: last ? C.ink : '#fff',
                background: last ? accent : C.glassDeep,
                border: `2px solid ${last ? accent : C.border}`,
                boxShadow: last ? `0 14px 34px ${alpha(accent, 0.4)}` : '0 12px 28px rgba(4,5,8,0.5)',
                opacity: clamp(k * 1.6),
                translate: `0px ${(1 - k) * 18}px`,
                scale: String(0.9 + 0.1 * k),
                transformOrigin: down ? '0% 100%' : '100% 100%',
              }}
            >
              {q.label}
            </div>
          );
        })}

        {xLabel ? (
          <div style={{position: 'absolute', left: px0, right: W - px1, top: py1 + 22, textAlign: 'right', color: C.muted, fontWeight: 600, fontSize: 26, letterSpacing: 3, textTransform: 'uppercase', opacity: ease(f, 10, 22), fontFamily: FONT}}>
            {xLabel}
          </div>
        ) : null}
      </div>
    </Layer>
  );
};
