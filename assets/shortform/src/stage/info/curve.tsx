import React from 'react';
import {interpolate, useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, FONT, Icon, Layer, alpha, areaOf, card, clamp, ease, grow, hullOf, isFree, place, pop, textW, wrap} from './shared';
import type {Box, Shape} from './shared';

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

const LABEL = (last: boolean) => ({size: last ? 38 : 32, padX: 22, padY: 9});

/**
 * Layout against the speaker (region px). The chart is a big panel BEHIND him: the
 * line runs behind his head; the title sits in the top band; the end point is
 * pushed to where the silhouette leaves the right edge free, so the line visibly
 * comes back out from behind him; point labels go to the nearest free spot, with a
 * leader line when that is away from the point.
 */
function layoutCurve(s: Shape | null, region: StageComponentProps['region'], p: Record<string, any>, raw: Pt[]) {
  const A = areaOf(region);
  const panel = {x: A.x - 8, y: A.y - 12, w: A.w + 16, h: 0};
  const trend = !!p.trend;
  const tx = panel.x + 34;
  const titleLines: string[] = p.title ? wrap(p.title, 44, 900, panel.w - 68 - (trend ? 96 : 0)) : [];
  const yLines: string[] = p.yLabel ? wrap(String(p.yLabel).toUpperCase(), 28, 600, panel.w - 68 - (trend && !p.title ? 96 : 0), 3) : [];
  const titleTop = panel.y + 28;
  const yTop = titleTop + titleLines.length * 50 + (titleLines.length ? 6 : 0);
  const headBottom = yTop + yLines.length * 36;
  const header: Box = {x: tx, y: titleTop, w: panel.w - 68, h: headBottom - titleTop};

  const px0 = panel.x + 62;
  const px1 = panel.x + panel.w - 62;
  const firstLabelH = LABEL(false).size * 1.2 + 2 * LABEL(false).padY;
  const py0 = headBottom + firstLabelH + 44;
  // lowest end point (within a pleasant height) that the silhouette leaves visible
  const bottomMax = Math.min(A.y + A.h - 110, py0 + 560);
  const yEnd = [...Array(40)].map((_, i) => bottomMax - i * 12).find((y) => y > py0 + 220 && isFree(s, {x: px1 - 22, y: y - 22, w: 44, h: 44}, 8));
  const py1 = yEnd ?? Math.min(bottomMax, py0 + 420);
  panel.h = py1 + (p.xLabel ? 110 : 80) - panel.y;

  const xmin = raw[0].x;
  const xmax = raw[raw.length - 1].x;
  const ymin = Math.min(...raw.map((q) => q.y));
  const ymax = Math.max(...raw.map((q) => q.y));
  const sx = (x: number) => px0 + ((x - xmin) / (xmax - xmin || 1)) * (px1 - px0);
  const sy = (y: number) => py1 - ((y - ymin) / (ymax - ymin || 1)) * (py1 - py0);
  const scr = raw.map((q) => ({x: sx(q.x), y: sy(q.y)}));

  // labels, in order; each avoids the header, the points and the labels before it
  const avoid: Box[] = [header, ...scr.map((q) => ({x: q.x - 20, y: q.y - 20, w: 40, h: 40}))];
  const labelled = raw.map((q, i) => ({q, i})).filter(({q}) => q.label);
  const lastI = labelled.length ? labelled[labelled.length - 1].i : -1;
  const labels = labelled.map(({q, i}) => {
    const st = LABEL(i === lastI);
    const w = textW(String(q.label), st.size, 900) + 2 * st.padX;
    const h = st.size * 1.2 + 2 * st.padY;
    const pt = scr[i];
    // preferred: above the point, opening towards the inside of the chart
    const ax = pt.x < (px0 + px1) / 2 ? pt.x - 18 : pt.x - w + 18;
    const ay = pt.y - h - 26;
    const box = place(s, A, w, h, (b) => Math.abs(b.x - ax) + 1.4 * Math.abs(b.y - ay), {pad: 10, avoid}) ?? {x: clamp(ax, A.x, A.x + A.w - w), y: ay, w, h};
    avoid.push(grow(box, 6));
    const far = box.y + box.h < pt.y - 60 || box.y > pt.y + 20 || box.x > pt.x + 20 || box.x + box.w < pt.x - 20;
    return {i, box, st, far, last: i === lastI};
  });
  const xl = p.xLabel ? place(s, A, textW(String(p.xLabel).toUpperCase(), 28, 600, 3) + 8, 36, (b) => Math.abs(b.x + b.w - px1) + 2 * Math.abs(b.y - py1 - 22), {pad: 8, avoid}) : null;
  return {panel, titleLines, yLines, titleTop, yTop, px0, px1, py0, py1, scr, labels, xl};
}

export const Curve: React.FC<StageComponentProps> = (sp) => {
  const {props: p, region, accent, cueFrame, fps, total} = sp;
  const f = useCurrentFrame();
  const s = hullOf(sp);
  const raw: Pt[] = React.useMemo(() => [...(p.points ?? [])].sort((a, b) => a.x - b.x), [p.points]);
  const LY = React.useMemo(() => (raw.length < 2 ? null : layoutCurve(s, region, p, raw)), [s, region, p, raw]);
  if (!LY) return null;
  const {panel, titleLines, yLines, titleTop, yTop, px0, px1, py0, py1, scr, labels, xl} = LY;
  const trend: 'down' | 'up' | undefined = p.trend;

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
  const down = trend === 'down' || (trend === undefined && raw[raw.length - 1].y < raw[0].y);
  const cueOf = (i: number) => (raw[i].at !== undefined ? cueFrame(raw[i].at!) : Math.round(frameAt(frac[i])));
  const W = region.w;
  const H = region.h;

  return (
    <Layer sp={sp}>
      <div style={{position: 'absolute', inset: 0, opacity: clamp(enter * 1.5), scale: String(0.95 + 0.05 * enter), translate: `0px ${(1 - enter) * 40}px`, transformOrigin: '50% 0%'}}>
        {/* the board behind the speaker: his head and shoulders cover its middle */}
        <div style={{position: 'absolute', left: panel.x, top: panel.y, width: panel.w, height: panel.h, ...card({borderRadius: 36})}} />
        {titleLines.map((t, i) => (
          <div key={`t${i}`} style={{position: 'absolute', left: panel.x + 34, top: titleTop + i * 50, whiteSpace: 'nowrap', color: '#fff', fontWeight: 900, fontSize: 44, lineHeight: '50px', opacity: ease(f, 4 + i * 3, 16 + i * 3)}}>
            {t}
          </div>
        ))}
        {yLines.map((t, i) => (
          <div key={`y${i}`} style={{position: 'absolute', left: panel.x + 34, top: yTop + i * 36, whiteSpace: 'nowrap', color: C.sub, fontWeight: 600, fontSize: 28, lineHeight: '36px', letterSpacing: 3, opacity: ease(f, 8 + i * 3, 20 + i * 3)}}>
            {t}
          </div>
        ))}
        {trend ? (
          <div
            style={{
              position: 'absolute',
              left: panel.x + panel.w - 34 - 76,
              top: titleTop - 4,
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
          {labels.map(({i, box, far, last}) => {
            const af = cueOf(i);
            const k = pop(f, af, fps, {damping: 12, stiffness: 220});
            const pt = scr[i];
            // leader from the point to the nearest edge of a label that had to move away
            const lx = clamp(pt.x, box.x + 24, box.x + box.w - 24);
            const ly = pt.y > box.y + box.h ? box.y + box.h : box.y;
            const d = ease(f, af, af + 14);
            return (
              <g key={i} opacity={clamp(k * 2)}>
                {far ? (
                  <path d={`M${pt.x} ${pt.y} L${lx} ${ly}`} stroke={last ? accent : '#fff'} strokeOpacity={0.85} strokeWidth={4} strokeDasharray="2 10" strokeLinecap="round" opacity={d} />
                ) : null}
                <circle cx={pt.x} cy={pt.y} r={24 * k} fill={alpha(accent, 0.22)} />
                <circle cx={pt.x} cy={pt.y} r={12 * k} fill={last ? accent : '#fff'} stroke={C.ink} strokeWidth={4} />
              </g>
            );
          })}
        </svg>

        {labels.map(({i, box, st, last}) => {
          const k = pop(f, cueOf(i) + 2, fps, {damping: 14, stiffness: 200});
          const pt = scr[i];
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
                padding: `${st.padY}px ${st.padX}px`,
                borderRadius: 18,
                whiteSpace: 'nowrap',
                fontWeight: 900,
                fontSize: st.size,
                lineHeight: 1.2,
                color: last ? C.ink : '#fff',
                background: last ? accent : C.glassDeep,
                border: `2px solid ${last ? accent : C.border}`,
                boxShadow: last ? `0 14px 34px ${alpha(accent, 0.4)}` : '0 12px 28px rgba(4,5,8,0.5)',
                opacity: clamp(k * 1.6),
                translate: `0px ${(1 - k) * 18}px`,
                scale: String(0.9 + 0.1 * k),
                transformOrigin: `${clamp((pt.x - box.x) / box.w) * 100}% ${pt.y > box.y ? 100 : 0}%`,
              }}
            >
              {raw[i].label}
            </div>
          );
        })}

        {xl ? (
          <div style={{position: 'absolute', left: xl.x, top: xl.y, whiteSpace: 'nowrap', color: C.sub, fontWeight: 600, fontSize: 28, lineHeight: '36px', letterSpacing: 3, textTransform: 'uppercase', opacity: ease(f, 10, 22), fontFamily: FONT}}>
            {p.xLabel}
          </div>
        ) : null}
      </div>
    </Layer>
  );
};
