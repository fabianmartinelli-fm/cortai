import React from 'react';
import {useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Eyebrow, Icon, Layer, alpha, areaOf, balance, card, clamp, ease, headX, hullOf, maxLineW, placeFirst, pop, textW, tuck, wrap} from '../info/shared';

// props {title?, steps:[{text, sub?, at}]}
// Behind the speaker: the list takes the largest free zone that clears his
// silhouette. When the whole list cannot fit it shows a window of rows that scrolls
// as steps are checked; when not even that fits (the band above a close-up head) it
// becomes a horizontal stepper: a track of dots plus the current step's text.
const D = 64;
const PX = 44;
const GAP = 22;

type Row = {text: string[]; sub: string[]};
type V = {mode: 'list' | 'stepper'; w: number; h: number; TS: number; rows: Row[]; rowH: number; shown: number; titleLines: string[]; head: number};

export const Checklist: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const s = hullOf(sp);
  const steps: {text: string; sub?: string; at: number}[] = p.steps ?? [];
  const cues = steps.map((st) => cueFrame(st.at));
  const k = pop(f, 0, fps, {damping: 16, stiffness: 150, mass: 0.85});
  const last = cues.reduce((acc, c, i) => (f >= c ? i : acc), -1);

  const L = React.useMemo(() => {
    const A = areaOf(region);
    const n = steps.length;
    const titleFor = (w: number) => (p.title ? balance(String(p.title).toUpperCase(), 26, 900, w - 2 * PX, 5) : []);
    const headOf = (t: string[]) => t.length * 36 + (t.length ? 14 : 0);
    const list: V[] = [900, 760, 640, 540, 440].flatMap((w) =>
      [38, 32].flatMap((TS) => {
        const iw = w - 2 * PX - D - 28;
        const rows = steps.map((st) => ({text: wrap(st.text, TS, 900, iw), sub: st.sub ? wrap(st.sub, 30, 600, iw) : []}));
        const rowH = Math.max(...rows.map((r) => Math.max(D, r.text.length * TS * 1.15 + r.sub.length * 36 + (r.sub.length ? 6 : 0)) + 32));
        const titleLines = titleFor(w);
        if (maxLineW(titleLines, 26, 900, 5) > w - 2 * PX) return [];
        const head = headOf(titleLines);
        return [...Array(n).keys()].map((q) => ({mode: 'list' as const, w, TS, rows, rowH, shown: n - q, titleLines, head, h: 38 + head + (n - q) * rowH + 20}));
      }),
    );
    // stepper: dots track + the widest step text (one line each), title above
    const stepper: V[] = [38, 32].map((TS) => {
      const rows = steps.map((st) => ({text: [st.text], sub: st.sub ? [st.sub] : []}));
      const tw = Math.max(...steps.map((st) => Math.max(textW(st.text, TS, 900), st.sub ? textW(st.sub, 30, 600) : 0)));
      const track = n * D + (n - 1) * GAP;
      const w = Math.max(2 * PX + track + 32 + tw, p.title ? textW(String(p.title).toUpperCase(), 26, 900, 5) + 2 * PX : 0);
      const titleLines = titleFor(w);
      const head = headOf(titleLines);
      const body = Math.max(D, TS * 1.15 + (steps.some((st) => st.sub) ? 40 : 0));
      return {mode: 'stepper' as const, w, TS, rows, rowH: body, shown: n, titleLines, head, h: 34 + head + body + 30};
    });
    const vs = [...list.filter((v) => v.shown === n), ...list.filter((v) => v.shown < n && v.shown > 1).sort((a, b) => b.shown - a.shown), ...stepper, ...list.filter((v) => v.shown === 1)];
    if (!s) return {...vs[0], box: {x: (region.w - vs[0].w) / 2, y: (region.h - vs[0].h) / 2, w: vs[0].w, h: vs[0].h}};
    const cx = headX(s, region.w / 2);
    const R = placeFirst(s, A, vs, (b) => 0.4 * Math.abs(b.x + b.w / 2 - cx) + (b.y - A.y), {pad: -24});
    return {...R.v, box: tuck(s, R.box)};
  }, [s, region, steps, p.title]);

  const {box, mode, TS, rows, rowH, shown, titleLines, head} = L;
  const listTop = (mode === 'stepper' ? 34 : 38) + head;

  const dot = (i: number) => {
    const a = cues[i];
    const lit = f >= a;
    const kk = pop(f, a, fps, {damping: 11, stiffness: 230, mass: 0.6});
    const flash = lit ? 1 - ease(f, a, a + 22) : 0;
    return (
      <div
        style={{
          position: 'relative',
          flexShrink: 0,
          width: D,
          height: D,
          borderRadius: 99,
          boxSizing: 'border-box',
          background: lit ? accent : C.glassDeep,
          border: `3px solid ${lit ? accent : '#3a3f49'}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          scale: String(lit ? 0.85 + 0.15 * kk : 1),
          boxShadow: lit ? `0 0 ${34 * flash}px ${alpha(accent, 0.6)}` : undefined,
        }}
      >
        {lit ? <Icon name="check" size={36} color={C.ink} sw={3.2} p={ease(f, a + 2, a + 14)} /> : <div style={{color: C.muted, fontWeight: 900, fontSize: 30}}>{i + 1}</div>}
      </div>
    );
  };
  const stepText = (i: number) => (
    <>
      <div style={{color: f >= cues[i] ? '#fff' : C.sub, fontWeight: 900, fontSize: TS, lineHeight: 1.15}}>
        {rows[i].text.map((t, j) => (
          <div key={j}>{t}</div>
        ))}
      </div>
      {rows[i].sub.map((t, j) => (
        <div key={j} style={{color: C.muted, fontWeight: 600, fontSize: 30, marginTop: j ? 0 : 6, lineHeight: '36px'}}>
          {t}
        </div>
      ))}
    </>
  );

  let body: React.ReactNode;
  if (mode === 'stepper') {
    const track = steps.length * D + (steps.length - 1) * GAP;
    body = (
      <div style={{position: 'absolute', left: PX, right: PX, top: listTop, height: rowH, display: 'flex', gap: 32, alignItems: 'flex-start'}}>
        <div style={{position: 'relative', width: track, height: D, flexShrink: 0, display: 'flex', gap: GAP}}>
          {steps.slice(1).map((_, i) => {
            const conn = ease(f, cues[i + 1] - 8, cues[i + 1] + 4);
            const x = i * (D + GAP) + D;
            return (
              <React.Fragment key={i}>
                <div style={{position: 'absolute', left: x - 2, width: GAP + 4, top: D / 2 - 2, height: 4, background: 'rgba(255,255,255,0.14)'}} />
                <div style={{position: 'absolute', left: x - 2, width: GAP + 4, top: D / 2 - 2, height: 4, background: accent, transformOrigin: '0% 50%', scale: `${conn} 1`}} />
              </React.Fragment>
            );
          })}
          {steps.map((_, i) => (
            <React.Fragment key={i}>{dot(i)}</React.Fragment>
          ))}
        </div>
        {/* the current step's text replaces the previous one */}
        <div style={{position: 'relative', flex: 1, height: rowH}}>
          {steps.map((_, i) => {
            const next = i + 1 < steps.length ? ease(f, cues[i + 1], cues[i + 1] + 8) : 0;
            const inK = i === 0 && last < 0 ? 1 : pop(f, cues[i], fps, {damping: 16, stiffness: 200});
            const o = i <= Math.max(0, last) ? clamp(inK * 1.6) * (1 - next) : 0;
            return (
              <div key={i} style={{position: 'absolute', left: 0, top: 0, opacity: o, translate: `0px ${(1 - inK) * 20 - next * 16}px`}}>
                {stepText(i)}
              </div>
            );
          })}
        </div>
      </div>
    );
  } else {
    // window: scrolls one row per step checked beyond it
    const scroll = cues.reduce((acc, c, i) => acc + (i >= shown ? pop(f, c - 4, fps, {damping: 20, stiffness: 160}) : 0), 0);
    body = (
      <div style={{position: 'absolute', left: 0, right: 0, top: listTop, height: shown * rowH, overflow: 'hidden'}}>
        {steps.map((_, i) => {
          const a = cues[i];
          const flash = f >= a ? 1 - ease(f, a, a + 22) : 0;
          const conn = i < steps.length - 1 ? ease(f, cues[i + 1] - 8, cues[i + 1] + 4) : 0;
          return (
            <div key={i} style={{position: 'absolute', left: PX - 18, right: PX - 18, top: (i - scroll) * rowH, height: rowH, display: 'flex', gap: 28, alignItems: 'flex-start', padding: '16px 18px', boxSizing: 'border-box', borderRadius: 24, background: alpha(accent, 0.14 * flash + (i === last ? 0.06 : 0))}}>
              {i < steps.length - 1 ? (
                <>
                  <div style={{position: 'absolute', left: 18 + D / 2 - 2, top: 16 + D, bottom: -16, width: 4, borderRadius: 2, background: 'rgba(255,255,255,0.12)'}} />
                  <div style={{position: 'absolute', left: 18 + D / 2 - 2, top: 16 + D, bottom: -16, width: 4, borderRadius: 2, background: accent, transformOrigin: '50% 0%', scale: `1 ${conn}`}} />
                </>
              ) : null}
              {dot(i)}
              <div style={{paddingTop: 4, opacity: f >= a ? 1 : 0.55}}>{stepText(i)}</div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <Layer sp={sp}>
      <div style={{position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, ...card({borderRadius: 38}), opacity: clamp(k * 1.5), scale: String(0.94 + 0.06 * k), translate: `0px ${(1 - k) * 40}px`, overflow: 'hidden', whiteSpace: 'nowrap'}}>
        {titleLines.map((t, i) => (
          <Eyebrow key={i} text={t} color={accent} style={{position: 'absolute', left: PX, top: (mode === 'stepper' ? 34 : 38) + i * 36, opacity: ease(f, 2, 14), lineHeight: '36px'}} />
        ))}
        {body}
      </div>
    </Layer>
  );
};
