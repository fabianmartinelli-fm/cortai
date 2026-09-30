import React from 'react';
import {Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, FONT, Layer, alpha, areaOf, clamp, ease, headX, hullOf, isFree, placeFirst, pop, textW} from '../info/shared';
import type {Box} from '../info/shared';

// props {src: "assets/<file>" (under public/), kind?: "video"|"image" (from the extension),
//        startFrom?: s into the clip, playbackRate?, muted? (default true), title?, credit?,
//        at?, fit?: "cover"|"contain", aspect?: w/h (default 16:9)}
// A support clip or image as a framed panel BEHIND the speaker ("Mídia da edição",
// role "use"). Largest placement for its aspect whose core is clear of the silhouette:
// the rim may tuck behind a shoulder or the hair (the depth cue), the title chip and
// the credit only land where he never goes. Video runs on the item's clock from the
// moment the panel enters, muted by default (its own audio would fight the voice).
const VIDEO_RE = /\.(mp4|mov|m4v|webm|mkv)$/i;
const BEZEL = 10;
const R_OUT = 38;
const TS = 30; // title chip
const CS = 22; // credit

export const MediaPanel: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const s = hullOf(sp);
  const at = p.at !== undefined ? cueFrame(p.at) : 4;
  const src = String(p.src ?? '');
  const video = p.kind ? p.kind === 'video' : VIDEO_RE.test(src);
  const aspect = Number(p.aspect) > 0 ? Number(p.aspect) : 16 / 9;
  const title = p.title ? String(p.title) : '';
  const credit = p.credit ? String(p.credit) : '';

  const L = React.useMemo(() => {
    const A = areaOf(region);
    const maxW = Math.min(A.w, (A.h - 2 * BEZEL) * aspect + 2 * BEZEL);
    const vs: {w: number; h: number; inset: number}[] = [];
    for (let w = Math.floor(maxW); w >= 420; w -= 40) {
      const mh = (w - 2 * BEZEL) / aspect;
      // the middle must be clear; up to ~12% of the short side may run behind him
      vs.push({w, h: Math.round(mh + 2 * BEZEL), inset: -Math.round(Math.min(w, mh) * 0.12)});
    }
    if (!vs.length) vs.push({w: 420, h: Math.round((420 - 2 * BEZEL) / aspect + 2 * BEZEL), inset: 0});
    const texts = (b: {x: number; y: number; w: number; h: number}) => [
      ...(title ? [{x: b.x + BEZEL + 14, y: b.y + BEZEL + 14, w: textW(title, TS, 900) + 46, h: TS + 22}] : []),
      ...(credit ? [{x: b.x + BEZEL + 16, y: b.y + b.h - BEZEL - 16 - CS * 1.3, w: textW(credit, CS, 600) + 10, h: CS * 1.3}] : []),
    ];
    if (!s) {
      const v = vs[0];
      return {...v, box: {x: (region.w - v.w) / 2, y: A.y + (A.h - v.h) / 2, w: v.w, h: v.h}};
    }
    const cx = headX(s, region.w / 2);
    // Share of a box the silhouette covers (rows are horizontal bands of him).
    const cover = (b: Box) => {
      let a = 0;
      for (const r of s.rows) {
        const oy = Math.min(b.y + b.h, r.y1) - Math.max(b.y, r.y0);
        const ox = Math.min(b.x + b.w, r.x1) - Math.max(b.x, r.x0);
        if (oy > 0 && ox > 0) a += ox * oy;
      }
      return a / (b.w * b.h);
    };
    // Score = picture actually seen. He may cover up to a quarter of the panel, but
    // only its LOWER part (the panel sinks behind his head / a shoulder — the depth
    // cue); the top 55% stays clean so the clip never reads as cut in half.
    let best: {v: (typeof vs)[number]; box: Box} | null = null;
    let bs = -Infinity;
    for (const v of vs) {
      if (v.w * v.h <= bs) break; // nothing smaller can win
      for (let y = A.y; y + v.h <= A.y + A.h; y += 12)
        for (let x = A.x; x + v.w <= A.x + A.w; x += 12) {
          const b = {x, y, w: v.w, h: v.h};
          const c = cover(b);
          if (c > 0.25) continue;
          const seen = v.w * v.h * (1 - c) - 0.6 * v.w * (y - A.y) - 40 * Math.abs(x + v.w / 2 - cx);
          if (seen <= bs) continue;
          if (cover({x, y, w: v.w, h: v.h * 0.55}) > 0.03) continue;
          if (!texts(b).every((t) => isFree(s, t, 6))) continue;
          bs = seen;
          best = {v, box: b};
        }
    }
    if (best) return {...best.v, box: best.box};
    const R = placeFirst(s, A, vs, (b) => b.y - A.y, {pad: (v) => v.inset});
    return {...R.v, box: R.box};
  }, [s, region, aspect, title, credit]);

  const {box} = L;
  const k = pop(f, at, fps, {damping: 16, stiffness: 150, mass: 0.85});
  const settle = ease(f, at, at + 40); // the picture settles from a slight push-in
  const chip = ease(f, at + 8, at + 22);
  const cred = ease(f, at + 14, at + 28);
  const fit = p.fit === 'contain' ? 'contain' : 'cover';
  const mediaStyle: React.CSSProperties = {width: '100%', height: '100%', objectFit: fit, display: 'block', scale: String(1.08 - 0.08 * settle)};

  return (
    <Layer sp={sp}>
      <div
        style={{
          position: 'absolute',
          left: box.x,
          top: box.y,
          width: box.w,
          height: box.h,
          padding: BEZEL,
          boxSizing: 'border-box',
          borderRadius: R_OUT,
          background: `linear-gradient(160deg, rgba(255,255,255,0.10), rgba(255,255,255,0.02) 40%), ${C.glassDeep}`,
          border: '1.5px solid rgba(255,255,255,0.14)',
          boxShadow: '0 40px 90px rgba(4,5,8,0.55), 0 10px 26px rgba(4,5,8,0.4), inset 0 1px 0 rgba(255,255,255,0.12)',
          opacity: clamp(k * 1.6),
          scale: String(0.9 + 0.1 * k),
          translate: `0px ${(1 - k) * 60}px`,
        }}
      >
        <div style={{position: 'relative', width: '100%', height: '100%', borderRadius: R_OUT - BEZEL, overflow: 'hidden', background: '#07080b'}}>
          {src ? (
            video ? (
              <Sequence from={at} layout="none">
                <OffthreadVideo
                  src={staticFile(src)}
                  startFrom={Math.round(Number(p.startFrom ?? 0) * fps) || undefined}
                  playbackRate={Number(p.playbackRate) > 0 ? Number(p.playbackRate) : 1}
                  muted={p.muted !== false}
                  style={mediaStyle}
                />
              </Sequence>
            ) : (
              <Img src={staticFile(src)} style={mediaStyle} />
            )
          ) : null}
          {/* inner rim: a hairline of light so the picture reads as glass-set, not pasted */}
          <div style={{position: 'absolute', inset: 0, borderRadius: R_OUT - BEZEL, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.10)'}} />
          {credit ? (
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                height: CS * 4,
                background: 'linear-gradient(to top, rgba(0,0,0,0.72), rgba(0,0,0,0))',
                opacity: cred,
              }}
            />
          ) : null}
          {credit ? (
            <div
              style={{
                position: 'absolute',
                left: 16,
                bottom: 16,
                fontFamily: FONT,
                fontSize: CS,
                fontWeight: 600,
                lineHeight: 1.3,
                color: 'rgba(255,255,255,0.92)',
                letterSpacing: 0.2,
                textShadow: '0 1px 6px rgba(0,0,0,0.6)',
                whiteSpace: 'nowrap',
                opacity: cred,
                translate: `0px ${(1 - cred) * 8}px`,
              }}
            >
              {credit}
            </div>
          ) : null}
          {title ? (
            <div
              style={{
                position: 'absolute',
                left: 14,
                top: 14,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '11px 18px 11px 14px',
                borderRadius: 16,
                background: 'rgba(10,11,14,0.78)',
                border: `1.5px solid ${alpha(accent, 0.55)}`,
                fontFamily: FONT,
                fontSize: TS,
                fontWeight: 900,
                lineHeight: 1,
                color: '#fff',
                whiteSpace: 'nowrap',
                opacity: chip,
                translate: `${(1 - chip) * -16}px 0px`,
              }}
            >
              <div style={{width: 10, height: 10, borderRadius: 3, background: accent, rotate: '45deg'}} />
              {title}
            </div>
          ) : null}
        </div>
      </div>
    </Layer>
  );
};
