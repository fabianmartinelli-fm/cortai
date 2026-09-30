import React from 'react';
import {useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Eyebrow, Icon, Layer, alpha, areaOf, balance, card, clamp, clearY, ease, grow, headX, hullOf, maxLineW, pop, textW, toneColor, wrap} from './shared';
import type {Box, Shape} from './shared';

type Col = {header: string; icon?: string; tone?: 'neutral' | 'accent' | 'ok'; at: number; items?: {text: string; at?: number}[]};
type Item = {x: number; y: number; lines: string[]};
type Var = {mode: 'open' | 'closed'; w: number; h: number; head: string[]; items: Item[]};
type Slot = Box & {v: Var};
type Title = Box & {lines: string[]};
type Phase = {T: Title | null; cards: Slot[]};

const P = 18;
const ICON = 50;
const IG = 14;
const HS = 30;
const HLH = 35;
const IS = 30;
const ILH = 40;
const CHK = 28;
const GAP = 14;

// every way a column can be drawn: open (header + items flowing in rows) from wide
// to narrow, then closed (header only)
function variants(c: Col, maxW: number): Var[] {
  const out: Var[] = [];
  const widths = [maxW, 820, 700, 600, 520, 460, 400, 350, 300, 260].filter((w) => w <= maxW);
  const headFor = (w: number) => balance(c.header, HS, 900, w - 2 * P - ICON - IG);
  for (const mode of ['open', 'closed'] as const)
    for (const w of widths) {
      const head = headFor(w);
      if (maxLineW(head, HS, 900) > w - 2 * P - ICON - IG) continue;
      const headH = Math.max(ICON, head.length * HLH);
      const IW = w - 2 * P;
      const items: Item[] = [];
      let x = 0;
      let y = 0;
      let rowH = 0;
      let used = 0;
      for (const it of mode === 'open' ? c.items ?? [] : []) {
        const lines = wrap(it.text, IS, 600, IW - CHK - 10);
        const iw = CHK + 10 + maxLineW(lines, IS, 600);
        if (x > 0 && x + iw > IW) {
          x = 0;
          y += rowH + 6;
          rowH = 0;
        }
        items.push({x, y, lines});
        used = Math.max(used, x + iw);
        x += iw + 30;
        rowH = Math.max(rowH, lines.length * ILH);
      }
      const tight = Math.ceil(Math.max(used, ICON + IG + maxLineW(head, HS, 900)) + 2 * P);
      const itemsH = items.length ? 12 + y + rowH : 0;
      if (!out.some((o) => o.mode === mode && o.w === tight)) out.push({mode, w: tight, h: P + headH + itemsH + P, head, items});
    }
  return out;
}

// cards in reading order packed into rows from the top of the free area; null when
// a card's text would touch the silhouette (its padding may tuck behind him)
function rows(s: Shape | null, A: Box, sizes: {w: number; h: number}[], align: 'center' | 'left' | 'right', cx: number): Box[] | null {
  const lines: {w: number; h: number; i: number}[][] = [[]];
  let lw = 0;
  sizes.forEach((z, i) => {
    if (lines[lines.length - 1].length && lw + GAP + z.w > A.w) {
      lines.push([]);
      lw = 0;
    }
    lines[lines.length - 1].push({...z, i});
    lw += (lines[lines.length - 1].length > 1 ? GAP : 0) + z.w;
  });
  const out: Box[] = [];
  let y = A.y;
  for (const ln of lines) {
    const rw = ln.reduce((a, z) => a + z.w, 0) + GAP * (ln.length - 1);
    let x = align === 'left' ? A.x : align === 'right' ? A.x + A.w - rw : clamp(cx - rw / 2, A.x, A.x + A.w - rw);
    for (const z of ln) {
      const b = {x, y, w: z.w, h: z.h};
      if (y + z.h > A.y + A.h || (s && s.hits(grow(b, -P + 6)))) return null;
      out[z.i] = b;
      x += z.w + GAP;
    }
    y += Math.max(...ln.map((z) => z.h)) + GAP;
  }
  return out;
}

const popcount = (m: number) => m.toString(2).replace(/0/g, '').length;

/**
 * One layout per build phase (phase k = the first k columns on screen): title and
 * columns in reading order, packed in rows in the free space above/around the
 * speaker. The newest column is always open (header + items); older ones stay open
 * while they fit and close to header-only when the room runs out.
 */
function layoutMatrix(s: Shape | null, region: StageComponentProps['region'], title: string, cols: Col[]) {
  const A = areaOf(region);
  const cx = headX(s, region.w / 2);
  const tv = title ? [[title], balance(title, 28, 900, textW(title, 28, 900, 4) / 1.7, 4)].map((lines) => ({lines, w: maxLineW(lines, 28, 900, 4) + 48, h: lines.length * 34 + 24})) : [null];
  const vs = cols.map((c) => variants(c, A.w));
  const open = (i: number) => vs[i].filter((v) => v.mode === 'open');
  const closed = (i: number) => vs[i].filter((v) => v.mode === 'closed');
  // title form per phase: keep the previous phase's form when the newest column still
  // shows its items with it (no re-wrap mid-build), else the first form that does
  let prevT = 0;
  const phases = cols.map((_, k) => {
    for (const ti of [prevT, ...tv.keys()]) {
      const ph = phaseFor(k + 1, tv[ti]);
      if (ph.ok) {
        prevT = ti;
        return ph;
      }
    }
    return phaseFor(k + 1, tv[prevT]);
  });
  function phaseFor(k: number, t: (typeof tv)[number]): Phase & {ok: boolean} {
    // newest form × which older columns stay open (most first) × closed-header form × row alignment
    const mixes = [...Array(1 << (k - 1)).keys()].sort((a, b) => popcount(b) - popcount(a) || b - a);
    for (const nv of [...open(k - 1), ...closed(k - 1)])
      for (const mix of mixes)
        for (const pick of [0, -1])
          for (const align of ['center', 'left', 'right'] as const) {
            const cv = [...[...Array(k - 1).keys()].map((i) => (mix & (1 << i) ? open(i)[0] : closed(i)[pick < 0 ? closed(i).length - 1 : 0])), nv];
            const got = rows(s, A, t ? [t, ...cv] : cv, align, cx);
            if (!got) continue;
            const off = t ? 1 : 0;
            // ok = the newest column can show its items
            return {T: t ? {...got[0], lines: t.lines} : null, cards: cv.map((v, i) => ({...got[i + off], v})), ok: nv.mode === 'open'};
          }
    // nothing fits: stack everything closed from the top (text may overlap him)
    let y = A.y;
    const T = t ? {x: A.x, y, w: t.w, h: t.h, lines: t.lines} : null;
    if (t) y += t.h + GAP;
    const cards = [...Array(k).keys()].map((i) => {
      const v = vs[i][vs[i].length - 1];
      const c = {x: A.x, y, w: v.w, h: v.h, v};
      y += v.h + GAP;
      return c;
    });
    return {T, cards, ok: false};
  }
  // the board behind everything, running down behind his head
  const bottom = Math.max(...phases.flatMap((ph) => ph.cards.map((c) => c.y + c.h)));
  const top = clearY(s, cx - 60, cx + 60);
  const board: Box = {x: A.x - 8, y: A.y - 12, w: A.w + 16, h: Math.min(A.y + A.h, Math.max(bottom + 24, Number.isFinite(top) ? top + 120 : 0)) - (A.y - 12)};
  return {phases, board};
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const Matrix: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const s = hullOf(sp);
  const cols: Col[] = p.columns ?? [];
  const title = p.title ? String(p.title).toUpperCase() : '';
  const LY = React.useMemo(() => (cols.length ? layoutMatrix(s, region, title, cols) : null), [s, region, title, cols]);
  if (!LY) return null;
  const {phases, board} = LY;
  const cues = cols.map((c) => cueFrame(c.at));
  const move = (k: number) => pop(f, cues[k], fps, {damping: 18, stiffness: 150, mass: 0.9});
  // spring between phase layouts: each new column makes the others move over
  function morph<X extends Box>(get: (k: number) => X | null, from: number): X | null {
    let r = get(from);
    for (let k = from + 1; k < cols.length && r; k++) {
      const t = move(k);
      if (t <= 0) break;
      const nx = get(k)!;
      r = {...(t > 0.5 ? nx : r), x: lerp(r.x, nx.x, t), y: lerp(r.y, nx.y, t), w: lerp(r.w, nx.w, t), h: lerp(r.h, nx.h, t)};
    }
    return r;
  }
  const T = morph((k) => phases[k].T, 0);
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

      {cols.map((c, i) => {
        const at = cues[i];
        if (f < at - 1) return null;
        const r = morph((k) => phases[k].cards[i], i)!;
        // items fade out when a later phase closes this column to make room
        const closeK = phases.findIndex((ph, k) => k > i && ph.cards[i].v.mode === 'closed');
        const open = closeK < 0 ? 1 : 1 - clamp(move(closeK) * 2.5);
        const v = r.v.mode === 'open' ? r.v : phases[i].cards[i].v;
        const head = r.v.head;
        const col = toneColor(c.tone ?? 'neutral', accent, '#d6d8de');
        const focus = c.tone === 'accent';
        const k = pop(f, at, fps, {damping: 14, stiffness: 160});
        const ic = ease(f, at + 4, at + 20);
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: r.x,
              top: r.y,
              width: r.w,
              height: r.h,
              ...card({
                borderRadius: 26,
                border: `2px solid ${focus ? alpha(accent, 0.8) : c.tone === 'ok' ? alpha(C.ok, 0.55) : C.border}`,
                boxShadow: focus ? `0 34px 80px rgba(4,5,8,0.55), 0 0 0 6px ${alpha(accent, 0.15)}` : undefined,
              }),
              opacity: clamp(k * 1.6),
              scale: String(0.9 + 0.1 * k),
              translate: `0px ${(1 - k) * 40}px`,
              overflow: 'hidden',
            }}
          >
            <div style={{position: 'absolute', left: P, top: P, width: ICON, height: ICON, borderRadius: c.tone === 'ok' ? 99 : 15, background: focus ? accent : alpha(col, 0.16), border: focus ? 'none' : `2px solid ${alpha(col, 0.6)}`, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
              <Icon name={c.icon ?? 'check'} size={30} color={focus ? C.ink : col} sw={2.4} p={ic} />
            </div>
            <div style={{position: 'absolute', left: P + ICON + IG, top: P + (Math.max(ICON, head.length * HLH) - head.length * HLH) / 2, whiteSpace: 'nowrap', color: '#fff', fontWeight: 900, fontSize: HS, lineHeight: `${HLH}px`}}>
              {head.map((h, j) => (
                <div key={j}>{h}</div>
              ))}
            </div>
            {v.items.map((it, j) => {
              const src = c.items![j];
              const ia = src.at !== undefined ? cueFrame(src.at) : at + 16 + j * 10;
              const ik = ease(f, ia, ia + 12) * open;
              const top = P + Math.max(ICON, v.head.length * HLH) + 12 + it.y;
              return (
                <div key={j} style={{position: 'absolute', left: P + it.x, top, display: 'flex', gap: 10, alignItems: 'flex-start', opacity: ik, translate: `0px ${(1 - ik) * 12}px`, whiteSpace: 'nowrap'}}>
                  <div style={{flexShrink: 0, marginTop: 6}}>
                    <Icon name="check" size={CHK} color={col} sw={3.2} p={ease(f, ia + 3, ia + 15)} />
                  </div>
                  <div style={{color: '#e6e8ec', fontWeight: 600, fontSize: IS, lineHeight: `${ILH}px`}}>
                    {it.lines.map((l, q) => (
                      <div key={q}>{l}</div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </Layer>
  );
};
