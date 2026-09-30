import React from 'react';
import {useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Eyebrow, Layer, alpha, areaOf, balance, card, clamp, clearY, ease, grow, hullOf, maxLineW, place, placeFirst, pop, textW, toneColor, wrap} from './shared';
import type {Box, Shape} from './shared';

type Lane = {label: string; target: string; targetSub?: string; at: number; tone?: 'accent' | 'neutral' | 'ok'};

// cubic from (x0,y0) to (x1,y1); both handles pushed down by D so the lane sags
// (behind the speaker's head when there is one) → polyline with arc lengths
function lanePoly(x0: number, y0: number, x1: number, y1: number, D: number) {
  const pts: {x: number; y: number}[] = [];
  const dx = x1 - x0;
  const c1 = {x: x0 + dx * 0.42, y: y0 + D};
  const c2 = {x: x1 - dx * 0.42, y: y1 + D};
  const N = 40;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const u = 1 - t;
    pts.push({
      x: u * u * u * x0 + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * x1,
      y: u * u * u * y0 + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * y1,
    });
  }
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

const T_SIZE = 32;
const TS_SIZE = 30;

/**
 * Source on the free left, targets stacked on the free right, lane labels in the
 * free space between them; lanes sag behind the speaker. Every text box is placed
 * clear of the hull; cards may be overlapped at their padding only.
 */
function layoutFlow(s: Shape | null, region: StageComponentProps['region'], p: Record<string, any>, lanes: Lane[], titleFirst: boolean) {
  const A = areaOf(region);
  const avoid: Box[] = [];

  // title chip, top-left: one line, else two
  const title = p.title ? String(p.title).toUpperCase() : '';
  const placeTitle = (): (Box & {lines: string[]}) | null => {
    if (!title) return null;
    const tvs = [[title], balance(title, 28, 900, textW(title, 28, 900, 4) / 1.7, 4)].map((lines) => ({lines, w: maxLineW(lines, 28, 900, 4) + 48, h: lines.length * 34 + 24}));
    const R = placeFirst(s, A, tvs, (b) => 3 * (b.y - A.y) + (b.x - A.x), {pad: 6, avoid});
    avoid.push(grow(R.box, 12));
    return {...R.box, lines: R.v.lines};
  };

  // targets stacked top-right
  const placeTargets = (): Box[] => {
    const tv = lanes.map((l) => {
      const w = Math.min(A.w * 0.5, Math.max(textW(l.target, T_SIZE, 900), l.targetSub ? textW(l.targetSub, TS_SIZE, 600) : 0) + 34 + 24);
      return {w, h: 18 + T_SIZE * 1.15 + (l.targetSub ? 4 + TS_SIZE * 1.2 : 0) + 18};
    });
    const gap = 12;
    const bw = Math.max(...tv.map((v) => v.w));
    const bh = tv.reduce((a, v) => a + v.h, 0) + gap * (lanes.length - 1);
    const right = (b: Box) => A.x + A.w - (b.x + b.w);
    const blk = place(s, A, bw, bh, (b) => 1.5 * right(b) + (b.y - A.y), {pad: -10, avoid});
    const out: Box[] = [];
    if (blk) {
      let y = blk.y;
      tv.forEach((v) => {
        out.push({x: blk.x + blk.w - v.w, y, w: v.w, h: v.h});
        y += v.h + gap;
      });
    } else {
      tv.forEach((v) => {
        const R = placeFirst(s, A, [v], (q) => 1.5 * right(q) + (q.y - A.y), {pad: -10, avoid: [...avoid, ...out.map((t) => grow(t, gap))]});
        out.push(R.box);
      });
    }
    avoid.push(...out.map((t) => grow(t, 14)));
    return out;
  };

  // the title reads first when there is room; in a tight band the targets claim theirs first
  let T: (Box & {lines: string[]}) | null = null;
  let targets: Box[] = [];
  if (titleFirst) {
    T = placeTitle();
    targets = placeTargets();
  } else {
    targets = placeTargets();
    T = placeTitle();
  }
  const tcy = (Math.min(...targets.map((t) => t.y)) + Math.max(...targets.map((t) => t.y + t.h))) / 2;

  // source: try the sub on one line, then wrapped narrower
  const src = p.source ?? {label: ''};
  const sub = src.sub ? String(src.sub) : '';
  const lw = textW(String(src.label), 40, 900);
  const sv = [9999, 240, 180].map((mw) => {
    const lines = sub ? wrap(sub, 30, 600, Math.max(mw, lw)) : [];
    return {lines, w: Math.max(lw, maxLineW(lines, 30, 600)) + 52, h: 24 + 46 + (lines.length ? 6 + lines.length * 36 : 0) + 24};
  });
  const S = placeFirst(s, A, sv, (b) => 1.2 * (b.x - A.x) + 0.6 * Math.abs(b.y + b.h / 2 - tcy), {pad: -10, avoid});
  avoid.push(grow(S.box, 14));

  // lanes: sag so the middle runs ~100px under the head top (behind his head)
  const x0 = S.box.x + S.box.w;
  const y0 = S.box.y + S.box.h / 2;
  const polys = targets.map((t, i) => {
    const y1 = t.y + t.h / 2;
    const mx = (x0 + t.x) / 2;
    const top = clearY(s, mx - 60, mx + 60);
    const dip = Number.isFinite(top) ? clamp(top + 150 - (y0 + y1) / 2, 0, 340) + i * 34 : 0;
    return lanePoly(x0, y0, t.x - 4, y1, dip / 0.75);
  });

  // 4. lane labels near the middle of their lane, in whatever space is left.
  // If they cannot all fit, they share ONE slot: each shows while its lane is active.
  const variants = (txt: string) =>
    [
      {size: 30, lines: [txt]},
      {size: 28, lines: [txt]},
      {size: 30, lines: wrap(txt, 30, 600, textW(txt, 30, 600) / 1.8)},
    ].map((v) => ({...v, w: maxLineW(v.lines, v.size, 600) + 36 + 22, h: v.lines.length * v.size * 1.2 + 22}));
  const midX = (x0 + Math.min(...targets.map((t) => t.x))) / 2;
  const ay = Math.min(y0, tcy);
  const near = (b: Box, mx: number, my: number) => Math.abs(b.x + b.w / 2 - mx) + 1.2 * Math.abs(b.y + b.h / 2 - my);
  const own: Box[] = [];
  let labels = lanes.map((l, i) => {
    const mid = at(polys[i], 0.5);
    const L = placeFirst(s, A, variants(String(l.label)), (b) => near(b, mid.x, Math.min(y0, targets[i].y + targets[i].h / 2)), {pad: 6, avoid: [...avoid, ...own]});
    own.push(grow(L.box, 10));
    return {...L.v, box: L.box, forced: L.forced};
  });
  const shared = labels.some((l) => l.forced);
  if (shared) {
    // one slot sized for the widest option each label accepts at the smallest footprint
    const per = lanes.map((l) => variants(String(l.label)));
    const pick = (k: number) => per.map((vs) => vs[k]);
    let slot: Box | null = null;
    let chosen = pick(2);
    for (const k of [0, 1, 2]) {
      const vs = pick(k);
      const w = Math.max(...vs.map((v) => v.w));
      const h = Math.max(...vs.map((v) => v.h));
      slot = place(s, A, w, h, (b) => near(b, midX, ay), {pad: 6, avoid});
      if (slot) {
        chosen = vs;
        break;
      }
    }
    // no free slot at all: at least stay off the other boxes
    const w = Math.max(...chosen.map((v) => v.w));
    const h = Math.max(...chosen.map((v) => v.h));
    const box = slot ?? place(null, A, w, h, (b) => near(b, midX, ay), {avoid}) ?? {x: midX - w / 2, y: ay, w, h};
    labels = chosen.map((v) => ({...v, box: {...box, w: v.w, x: box.x + (box.w - v.w) / 2}, forced: !slot}));
  }

  const bottom = Math.max(...polys.flatMap((q) => q.pts.map((pt) => pt.y)), ...avoid.map((b) => b.y + b.h), ...labels.map((l) => l.box.y + l.box.h));
  const board: Box = {x: A.x - 8, y: A.y - 12, w: A.w + 16, h: Math.min(A.y + A.h, bottom + 40) - (A.y - 12)};
  return {T, targets, S: {...S.v, box: S.box}, polys, labels, shared, board};
}

export const Flow: React.FC<StageComponentProps> = (sp) => {
  const {props: p, region, accent, cueFrame, fps} = sp;
  const f = useCurrentFrame();
  const s = hullOf(sp);
  const lanes: Lane[] = p.lanes ?? [];
  const LY = React.useMemo(() => {
    if (!lanes.length) return null;
    // with the speaker in frame the band is tight: targets claim their corner before the title
    return layoutFlow(s, region, p, lanes, !s);
  }, [s, region, p, lanes]);
  if (!LY) return null;
  const {T, targets, S, polys, labels, shared, board} = LY;
  const src = p.source ?? {label: ''};

  const cues = lanes.map((l) => cueFrame(l.at));
  const activeIdx = cues.reduce((acc, c, i) => (f >= c ? i : acc), -1);
  const srcK = pop(f, Math.max(0, cues[0] - 20), fps);
  const bk = pop(f, 0, fps, {damping: 18, stiffness: 140, mass: 0.9});

  return (
    <Layer sp={sp}>
      <div style={{position: 'absolute', left: board.x, top: board.y, width: board.w, height: board.h, ...card({borderRadius: 36, background: 'rgba(14,15,19,0.78)'}), opacity: clamp(bk * 1.5), translate: `0px ${(1 - bk) * 40}px`}} />
      {T ? (
        <div style={{position: 'absolute', left: T.x, top: T.y, width: T.w, height: T.h, ...card({borderRadius: 20, padding: '12px 24px'}), whiteSpace: 'nowrap', opacity: ease(f, 2, 14), translate: `0px ${(1 - ease(f, 2, 14)) * -14}px`}}>
          {T.lines.map((t, i) => (
            <Eyebrow key={i} text={t} color={accent} style={{fontSize: 28, letterSpacing: 4, lineHeight: '34px'}} />
          ))}
        </div>
      ) : null}

      <svg width={region.w} height={region.h} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
        {lanes.map((l, i) => {
          const poly = polys[i];
          const d = poly.pts.map((q, j) => `${j ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(' ');
          const draw = ease(f, cues[i], cues[i] + 22);
          const col = toneColor(l.tone ?? 'accent', accent);
          const on = i === activeIdx ? ease(f, cues[i], cues[i] + 8) : i < activeIdx ? 1 - 0.6 * ease(f, cues[activeIdx], cues[activeIdx] + 10) : 0;
          const headP = (f - cues[i]) / 22;
          const pk = ((f - cues[i] - 22) % 50) / 50; // packet loop while active
          const pkPos = at(poly, pk < 0 ? 0 : pk);
          const headPos = at(poly, draw);
          const end = poly.pts[poly.pts.length - 1];
          const dash = {pathLength: 1, strokeDasharray: 1, strokeDashoffset: 1 - draw, opacity: draw > 0 ? 1 : 0};
          return (
            <g key={i}>
              <path d={d} fill="none" stroke="rgba(6,7,10,0.6)" strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" {...dash} />
              <path d={d} fill="none" stroke={C.rail} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" {...dash} />
              <path d={d} fill="none" stroke={col} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" {...dash} opacity={draw > 0 ? on : 0} />
              {headP >= 0 && headP < 1.05 ? <circle cx={headPos.x} cy={headPos.y} r={13} fill="#fff" opacity={1 - ease(f, cues[i] + 20, cues[i] + 26)} /> : null}
              {i === activeIdx && f > cues[i] + 22 ? <circle cx={pkPos.x} cy={pkPos.y} r={10} fill="#fff" opacity={on * (1 - Math.abs(pk - 0.5) * 0.6)} /> : null}
              {draw > 0.98 ? (
                <path d={`M${end.x - 24} ${end.y - 15} L${end.x} ${end.y} L${end.x - 24} ${end.y + 15} Z`} fill={on > 0.5 ? col : C.rail} stroke="rgba(6,7,10,0.6)" strokeWidth={3} strokeLinejoin="round" />
              ) : null}
            </g>
          );
        })}
      </svg>

      {/* source */}
      <div
        style={{
          position: 'absolute',
          left: S.box.x,
          top: S.box.y,
          width: S.box.w,
          height: S.box.h,
          ...card({borderRadius: 28, border: `2px solid ${alpha(accent, 0.55)}`}),
          padding: '24px 26px',
          opacity: clamp(srcK * 1.6),
          scale: String(0.86 + 0.14 * srcK),
          translate: `${(1 - srcK) * -30}px 0px`,
        }}
      >
        <div style={{color: '#fff', fontWeight: 900, fontSize: 40, lineHeight: '46px', whiteSpace: 'nowrap'}}>{src.label}</div>
        {S.lines.map((t, i) => (
          <div key={i} style={{color: C.sub, fontWeight: 600, fontSize: 30, lineHeight: '36px', marginTop: i ? 0 : 6, whiteSpace: 'nowrap'}}>
            {t}
          </div>
        ))}
        <div style={{position: 'absolute', right: -13, top: S.box.h / 2 - 13, width: 26, height: 26, borderRadius: 99, background: accent, border: `4px solid ${C.ink}`, boxSizing: 'border-box'}} />
      </div>

      {lanes.map((l, i) => {
        const col = toneColor(l.tone ?? 'accent', accent);
        const active = i === activeIdx;
        const tk = pop(f, cues[i] + 14, fps);
        // shared slot: a label leaves when the next lane takes over
        const leave = shared && i < lanes.length - 1 ? ease(f, cues[i + 1], cues[i + 1] + 8) : 0;
        const lk = pop(f, cues[i] + 6, fps, {damping: 18, stiffness: 190}) * (1 - leave);
        const hi = active ? ease(f, cues[i] + 10, cues[i] + 20) : 0;
        const t = targets[i];
        const lb = labels[i];
        return (
          <React.Fragment key={i}>
            <div
              style={{
                position: 'absolute',
                left: lb.box.x,
                top: lb.box.y,
                width: lb.box.w,
                height: lb.box.h,
                boxSizing: 'border-box',
                padding: '11px 18px 11px 40px',
                borderRadius: 18,
                background: C.glassDeep,
                border: `2px solid ${active ? alpha(col, 0.75) : C.border}`,
                color: active ? '#fff' : C.sub,
                fontWeight: 600,
                fontSize: lb.size,
                lineHeight: `${lb.size * 1.2}px`,
                whiteSpace: 'nowrap',
                opacity: clamp(lk * 1.6),
                translate: `0px ${(1 - lk) * 14}px`,
                boxShadow: '0 12px 28px rgba(4,5,8,0.45)',
              }}
            >
              <div style={{position: 'absolute', left: 16, top: lb.box.h / 2 - 7, width: 14, height: 14, borderRadius: 99, background: col, opacity: 0.45 + 0.55 * (active ? 1 : 0)}} />
              {lb.lines.map((x, j) => (
                <div key={j}>{x}</div>
              ))}
            </div>
            <div
              style={{
                position: 'absolute',
                left: t.x,
                top: t.y,
                width: t.w,
                height: t.h,
                ...card({borderRadius: 26, border: `2px solid ${active ? alpha(col, 0.85) : C.border}`, boxShadow: active ? `0 30px 70px rgba(4,5,8,0.5), 0 0 0 6px ${alpha(col, 0.16)}` : undefined}),
                padding: '18px 24px 18px 34px',
                opacity: clamp(tk * 1.6),
                scale: String(0.88 + 0.12 * tk),
                translate: `${(1 - tk) * 40}px 0px`,
                overflow: 'hidden',
                whiteSpace: 'nowrap',
              }}
            >
              <div style={{position: 'absolute', left: 0, top: 18, bottom: 18, width: 7, borderRadius: 4, background: col, opacity: 0.35 + 0.65 * hi}} />
              <div style={{color: '#fff', fontWeight: 900, fontSize: T_SIZE, lineHeight: `${T_SIZE * 1.15}px`}}>{l.target}</div>
              {l.targetSub ? <div style={{color: active ? C.sub : C.muted, fontWeight: 600, fontSize: TS_SIZE, lineHeight: `${TS_SIZE * 1.2}px`, marginTop: 4}}>{l.targetSub}</div> : null}
            </div>
          </React.Fragment>
        );
      })}
    </Layer>
  );
};
