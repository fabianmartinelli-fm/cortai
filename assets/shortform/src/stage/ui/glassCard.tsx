import React from 'react';
import {useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Eyebrow, Icon, Layer, alpha, areaOf, card, clamp, ease, headX, hullOf, placeFirst, pop, tuck, wrap} from '../info/shared';
import {GlassLight} from './glassLight';
import editData from '../../../public/edit-data.json';

// light theme: `props.theme: "light"` on one card, or `cardTheme: "light"` at the
// top of edit-data.json for every card of the edit (the Estilo "Cards" pick)
const THEME: string = (editData as {cardTheme?: string}).cardTheme ?? 'dark';

// props {title, eyebrow?, icon?, lines:[{text, at}], at}
// Behind the speaker: the card takes the free zone (top band or a free side) at the
// largest size whose text clears his silhouette; a card above the head tucks behind the hair.
const PX = 44;
const PT = 38;

export const GlassCard: React.FC<StageComponentProps> = (sp) =>
  (sp.props.theme ?? THEME) === 'light' ? <GlassLight {...sp} /> : <GlassDark {...sp} />;

const GlassDark: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const s = hullOf(sp);
  const at = p.at !== undefined ? cueFrame(p.at) : 4;
  const lines: {text: string; at?: number}[] = p.lines ?? [];
  const k = pop(f, at, fps, {damping: 15, stiffness: 160, mass: 0.8});

  const L = React.useMemo(() => {
    const A = areaOf(region);
    const stacked = [900, 780, 660, 560, 460, 380].flatMap((w) =>
      [1, 0.86].map((sc) => {
        const TS = Math.round(52 * sc);
        const LS = Math.max(30, Math.round(36 * sc));
        const iw = w - 2 * PX;
        const title = wrap(String(p.title ?? ''), TS, 900, iw - (p.icon ? 108 : 0));
        const body = lines.map((l) => wrap(l.text, LS, 600, iw - 38));
        const h = PT + (p.eyebrow ? 46 : 0) + title.length * TS * 1.08 + (body.length ? 37 : 0) + body.reduce((a, b) => a + b.length * LS * 1.25 + 20, 0) + 40;
        return {wide: 0, w, h, TS, LS, title, body};
      }),
    );
    // wide & short, for the band above the head: title on the left, lines on the right
    const wide = lines.length
      ? [0.42, 0.5].flatMap((split) =>
          [1, 0.86].map((sc) => {
            const w = A.w;
            const TS = Math.round(52 * sc);
            const LS = Math.max(30, Math.round(36 * sc));
            const left = (w - 2 * PX - 36) * split;
            const title = wrap(String(p.title ?? ''), TS, 900, left);
            const body = lines.map((l) => wrap(l.text, LS, 600, w - 2 * PX - 36 - left - 38));
            const lh = (p.eyebrow ? 46 : 0) + title.length * TS * 1.08;
            const rh = body.reduce((a, b) => a + b.length * LS * 1.25 + 14, -14);
            return {wide: left, w, h: PT + Math.max(lh, rh) + 34, TS, LS, title, body};
          }),
        )
      : [];
    const vs = [...stacked, ...wide].sort((a, b) => (a.wide ? 1 : 0) - (b.wide ? 1 : 0));
    if (!s) return {...vs[0], box: {x: (region.w - vs[0].w) / 2, y: (region.h - vs[0].h) / 2, w: vs[0].w, h: vs[0].h}};
    const cx = headX(s, region.w / 2);
    const R = placeFirst(s, A, vs, (b) => 0.4 * Math.abs(b.x + b.w / 2 - cx) + (b.y - A.y), {pad: -26});
    return {...R.v, box: tuck(s, R.box)};
  }, [s, region, p.title, p.icon, p.eyebrow, lines]);

  const {box, TS, LS, title, body, wide} = L;
  const bullets = (gap0: number) =>
    lines.map((l, i) => {
      const la = l.at !== undefined ? cueFrame(l.at) : at + 20 + i * 12;
      const lk = ease(f, la, la + 12);
      return (
        <div key={i} style={{display: 'flex', gap: 22, alignItems: 'flex-start', marginTop: i ? (wide ? 14 : 20) : gap0 + (wide ? 6 : 0), opacity: lk, translate: `${(1 - lk) * 28}px 0px`}}>
          <div style={{width: 16, height: 16, borderRadius: 5, background: accent, marginTop: LS * 0.45, flexShrink: 0, rotate: '45deg', scale: String(pop(f, la, fps, {damping: 10, stiffness: 240}))}} />
          <div style={{color: '#e6e8ec', fontWeight: 600, fontSize: LS, lineHeight: 1.25}}>
            {body[i].map((t, j) => (
              <div key={j}>{t}</div>
            ))}
          </div>
        </div>
      );
    });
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
          padding: `${PT}px ${PX}px 40px`,
          opacity: clamp(k * 1.5),
          scale: String(0.92 + 0.08 * k),
          translate: `0px ${(1 - k) * 44}px`,
          overflow: 'hidden',
          whiteSpace: 'nowrap',
        }}
      >
        <div style={{position: 'absolute', left: 0, top: 0, bottom: 0, width: 8, background: accent, scale: `1 ${ease(f, at + 4, at + 22)}`, transformOrigin: '50% 0%'}} />
        <div style={{display: 'flex', alignItems: 'flex-start', gap: wide ? 0 : 24}}>
          <div style={wide ? {width: wide, flexShrink: 0} : {flex: 1}}>
            {p.eyebrow ? <Eyebrow text={p.eyebrow} color={accent} style={{opacity: ease(f, at + 4, at + 16), marginBottom: 10, lineHeight: '36px'}} /> : null}
            <div style={{color: '#fff', fontWeight: 900, fontSize: TS, lineHeight: 1.08, opacity: ease(f, at + 2, at + 14), translate: `0px ${(1 - ease(f, at + 2, at + 14)) * 14}px`}}>
              {title.map((t, i) => (
                <div key={i}>{t}</div>
              ))}
            </div>
          </div>
          {p.icon && !wide ? (
            <div style={{width: 84, height: 84, borderRadius: 26, background: alpha(accent, 0.16), border: `2px solid ${alpha(accent, 0.6)}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0}}>
              <Icon name={p.icon} size={46} color={accent} sw={2.3} p={ease(f, at + 6, at + 24)} />
            </div>
          ) : null}
          {wide ? <div style={{width: 3, alignSelf: 'stretch', background: C.border, margin: '4px 16px 0 17px', borderRadius: 2}} /> : null}
          {wide ? <div>{bullets(-6)}</div> : null}
        </div>
        {!wide && lines.length ? <div style={{height: 3, background: C.border, margin: '26px 0 8px', borderRadius: 2}} /> : null}
        {!wide ? bullets(20) : null}
      </div>
    </Layer>
  );
};
