/**
 * "numeral" — a big extruded number/word standing in the room BEHIND the speaker.
 *
 * props: {text: string, dimAt?: number, strikeAt?: number, replaceText?: string, replaceAt?: number,
 *         debug?: boolean}
 * dimAt/strikeAt/replaceAt = absolute seconds. dim → the glyph greys out; strike → an
 * accent bar is drawn through it; replace → the old glyph tips away and the new one
 * (accent-coloured) rises in.
 *
 * Behind-aware layout (depth "behind"): size, position and letter-spacing are SOLVED
 * against the speaker's whole-item silhouette so that
 *   · the head covers part of the LOWER half of at least one glyph (the depth cue),
 *   · the top of every glyph stays clear (a digit reads by its top),
 *   · punctuation ("." in "6.1") is never covered — a hidden dot turns 6.1 into 61,
 *   · the text is as big as those rules allow.
 * No silhouette → centred and fitted to the region. It rises from behind the head on entry.
 *
 * Extrusion is a stack of CSS 3D layers (three.js ships no font in this version).
 */
import React, {useEffect, useMemo, useState} from 'react';
import {interpolate, spring, useCurrentFrame, useDelayRender, useVideoConfig} from 'remotion';
import {measureText} from '@remotion/layout-utils';
import {loadFont} from '@remotion/google-fonts/Poppins';
import type {PersonShape, StageComponentProps} from '../../Stage';
import {FONT, HullDebug, Rect, Shell, clamp01, clampOpt, coverage, easeOut, layoutShape, mixHex} from './kit';

const fontLoad = loadFont('normal', {weights: ['600', '900'], subsets: ['latin']});

function useFontReady(): boolean {
  const {delayRender, continueRender} = useDelayRender();
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender('numeral: waiting for Poppins to measure'));
  useEffect(() => {
    let alive = true;
    fontLoad
      .waitUntilDone()
      .catch(() => undefined)
      .then(() => {
        if (alive) setReady(true);
        continueRender(handle);
      });
    return () => {
      alive = false;
    };
  }, [continueRender, handle]);
  return ready;
}

// Poppins metrics (em): with line-height 1 the baseline sits 0.85em below the line top
const BASE = 0.85;
const CAP = 0.7;
const PUNCT = /[.,:;·]/;
const SPACINGS = [-0.02, 0.08, 0.18]; // em — wider only when the head needs a gap

type Layout = {size: number; ls: number; left: number; top: number; width: number; boxes: Rect[]};

function measure(text: string, ls: number, size: number) {
  const adv = (t: string) => (t ? measureText({text: t, fontFamily: FONT, fontWeight: '900', fontSize: 100, validateFontIsLoaded: false}).width : 0);
  const chars = [...text];
  const pre = chars.map((_, i) => adv(chars.slice(0, i).join('')));
  const full = adv(text);
  const k = size / 100;
  return {
    width: full * k + chars.length * ls * size,
    glyphs: chars.map((c, i) => {
      const x0 = pre[i] * k + i * ls * size;
      const x1 = (i + 1 < chars.length ? pre[i + 1] : full) * k + i * ls * size;
      return {c, x0, x1};
    }),
  };
}

/** ink boxes of every glyph for a layout, relative to the region */
function inkBoxes(m: ReturnType<typeof measure>, left: number, baseline: number, size: number): {r: Rect; punct: boolean}[] {
  return m.glyphs
    .filter((g) => g.c.trim())
    .map((g) => {
      const punct = PUNCT.test(g.c);
      const mid = left + (g.x0 + g.x1) / 2;
      const w = punct ? size * 0.24 : Math.max(size * 0.2, g.x1 - g.x0 - size * 0.08);
      const h = punct ? size * 0.24 : size * CAP;
      return {r: {x: mid - w / 2, y: baseline - h, w, h}, punct};
    });
}

function solve(text: string, W: number, H: number, s: PersonShape | null): Layout {
  const m1 = measure(text, SPACINGS[0], 100);
  const sMax = Math.min((W * 0.94) / (m1.width / 100), (H * 0.75) / CAP);
  const mk = (size: number, ls: number, cx: number, baseline: number, m: ReturnType<typeof measure>): Layout => ({
    size,
    ls,
    left: cx - m.width / 2,
    top: baseline - BASE * size,
    width: m.width,
    boxes: inkBoxes(m, cx - m.width / 2, baseline, size).map((b) => b.r),
  });
  if (!s) return mk(sMax, SPACINGS[0], W / 2, H / 2 + (CAP / 2) * sMax, m1);

  // search big → small; the first size with a legal layout wins, ties broken by
  // tight spacing, centring and an overlap near 22% of the covered glyph
  for (let size = sMax; size >= 120; size *= 0.94) {
    let best: {cost: number; l: Layout} | null = null;
    SPACINGS.forEach((ls, li) => {
      const m = measure(text, ls, size);
      if (m.width > W - 24) return;
      for (let baseline = CAP * size + 44; baseline <= H - 16; baseline += 12) {
        for (let cx = m.width / 2 + 12; cx <= W - m.width / 2 - 12; cx += 12) {
          const ink = inkBoxes(m, cx - m.width / 2, baseline, size);
          let ok = true;
          let maxCov = 0;
          for (const {r, punct} of ink) {
            if (punct) {
              if (coverage(s, {x: r.x - 14, y: r.y - 14, w: r.w + 28, h: r.h + 28}) > 0.01) ok = false;
            } else {
              const c = coverage(s, r);
              const top = coverage(s, {x: r.x, y: r.y, w: r.w, h: r.h * 0.58});
              if (c > 0.38 || top > 0.03) ok = false;
              maxCov = Math.max(maxCov, c);
            }
            if (!ok) break;
          }
          if (!ok || maxCov < 0.1) continue;
          const cost = li * 1000 + Math.abs(cx - W / 2) * 0.5 + Math.abs(maxCov - 0.28) * 400;
          if (!best || cost < best.cost) best = {cost, l: mk(size, ls, cx, baseline, m)};
        }
      }
    });
    if (best) return (best as {l: Layout}).l;
  }
  // nothing overlaps legally: biggest text above the head, centred
  const top = Math.max(0, s.box.y);
  const size = Math.max(120, Math.min(sMax, (top - 24) / CAP));
  return mk(size, SPACINGS[0], W / 2, Math.max(CAP * size + 12, top - 8), measure(text, SPACINGS[0], size));
}

type Face = {top: string; mid: string; bot: string; side: string};

const CHROME: Face = {top: '#ffffff', mid: '#e3e6ec', bot: '#a7adba', side: '#3b414d'};
const accentFace = (accent: string): Face => ({
  top: mixHex(accent, '#ffffff', 0.55),
  mid: accent,
  bot: mixHex(accent, '#000000', 0.22),
  side: mixHex(accent, '#000000', 0.5),
});

const LAYERS = 26;

const Glyph: React.FC<{
  text: string;
  l: Layout;
  face: Face;
  rx: number;
  ry: number;
  ty: number;
  scale: number;
  opacity: number;
  dim?: number;
  sweep: number; // 0..1 highlight travel, <0 or >1 = hidden
  children?: React.ReactNode; // extra 3D bits (strike bar)
}> = ({text, l, face: face0, rx, ry, ty, scale, opacity, dim = 0, sweep, children}) => {
  const size = l.size;
  const STEP = Math.max(3, size * 0.0085);
  const depth = LAYERS * STEP;
  const face: Face = dim > 0 ? {top: mixHex(face0.top, '#4a4f5a', dim * 0.85), mid: mixHex(face0.mid, '#3c414b', dim * 0.85), bot: mixHex(face0.bot, '#2c3038', dim * 0.85), side: mixHex(face0.side, '#20232a', dim * 0.8)} : face0;
  const base: React.CSSProperties = {
    fontFamily: FONT,
    fontWeight: 900,
    fontSize: size,
    lineHeight: 1,
    whiteSpace: 'nowrap',
    letterSpacing: `${l.ls}em`,
    WebkitTextStroke: `${Math.max(2, size * 0.008)}px currentColor`,
  };
  // project-local: off. In `remotion render` (not `still`) the sweep's background-clip:text
  // on these 3D layers repaints as a full rectangle (a bright slab crossing the glyph).
  const sweepOn = false && sweep >= 0 && sweep <= 1;
  return (
    <div
      style={{
        position: 'absolute',
        left: l.left,
        top: l.top,
        width: l.width,
        height: size,
        transformStyle: 'preserve-3d',
        // pivot on the baseline: it rises from behind the head, not from its own centre
        transformOrigin: `50% ${BASE * 100}% ${-depth / 2}px`,
        transform: `translateY(${ty}px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${scale})`,
        opacity,
      }}
    >
      {Array.from({length: LAYERS}, (_, i) => {
        const k = (i + 1) / LAYERS;
        return (
          <div key={i} style={{...base, position: 'absolute', left: 0, top: 0, color: mixHex(face.side, '#050608', k * 0.85), transform: `translateZ(${-(i + 1) * STEP}px)`}}>
            {text}
          </div>
        );
      })}
      {/* face: vertical metal gradient + soft bevel stroke */}
      <div
        style={{
          ...base,
          position: 'absolute',
          left: 0,
          top: 0,
          color: face.mid,
          background: `linear-gradient(180deg, ${face.top} 12%, ${face.mid} 52%, ${face.bot} 88%)`,
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          WebkitTextStroke: `${Math.max(1.5, size * 0.004)}px ${mixHex(face.top, face.mid, 0.35)}`,
          transform: 'translateZ(0)',
        }}
      >
        {text}
      </div>
      {sweepOn ? (
        <div
          style={{
            ...base,
            position: 'absolute',
            left: 0,
            top: 0,
            color: 'transparent',
            WebkitTextStroke: '0',
            background: `linear-gradient(105deg, rgba(255,255,255,0) ${sweep * 140 - 40}%, rgba(255,255,255,0.9) ${sweep * 140 - 22}%, rgba(255,255,255,0) ${sweep * 140 - 4}%)`,
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            transform: 'translateZ(1px)',
          }}
        >
          {text}
        </div>
      ) : null}
      {children}
    </div>
  );
};

/** accent bar with its own little extrusion, drawn left → right through the cap middle */
const StrikeBar: React.FC<{size: number; p: number; accent: string; step: number}> = ({size, p, accent, step}) => {
  const bh = Math.max(12, size * 0.06);
  const y = (BASE - CAP / 2) * size;
  return (
    <div style={{position: 'absolute', left: '-3%', right: '-3%', top: y - bh / 2, height: bh, transformStyle: 'preserve-3d', transform: 'rotateZ(-4deg)'}}>
      {Array.from({length: 8}, (_, i) => (
        <div key={i} style={{position: 'absolute', inset: 0, width: `${p * 100}%`, borderRadius: bh / 2, background: mixHex(accent, '#000000', 0.35 + i * 0.08), transform: `translateZ(${step * 2 - i * 2}px)`}} />
      ))}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          width: `${p * 100}%`,
          borderRadius: bh / 2,
          background: `linear-gradient(180deg, ${mixHex(accent, '#ffffff', 0.4)}, ${accent})`,
          boxShadow: `0 0 26px ${accent}88`,
          transform: `translateZ(${step * 2 + 4}px)`,
        }}
      />
    </div>
  );
};

export const Numeral: React.FC<StageComponentProps> = ({total, cueFrame, region, accent, props, person}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const ready = useFontReady();
  const text: string = String(props.text ?? '');
  const repl: string | undefined = props.replaceText;
  const dimF = props.dimAt == null ? null : cueFrame(props.dimAt);
  const strikeF = props.strikeAt == null ? null : cueFrame(props.strikeAt);
  const replF = props.replaceAt == null ? null : cueFrame(props.replaceAt);

  const shape = layoutShape(person);
  // solved once per item (the hull is stable); re-solved when the font lands
  const l1 = useMemo(() => (ready && text ? solve(text, region.w, region.h, shape) : null), [ready, text, region.w, region.h, person?.hull]); // eslint-disable-line react-hooks/exhaustive-deps
  const l2 = useMemo(() => (ready && repl ? solve(repl, region.w, region.h, shape) : null), [ready, repl, region.w, region.h, person?.hull]); // eslint-disable-line react-hooks/exhaustive-deps

  const bob = Math.sin((f / fps) * 1.6);
  const sway = Math.sin((f / fps) * 1.1 + 0.6);

  // --- glyph 1: rises from behind the head (starts lower = more hidden)
  const enter = spring({frame: f, fps, config: {damping: 16, stiffness: 110, mass: 0.9}});
  const dim = dimF == null ? 0 : interpolate(f, [dimF, dimF + 10], [0, 1], {...clampOpt, easing: easeOut});
  const strike = strikeF == null ? 0 : interpolate(f, [strikeF, strikeF + 9], [0, 1], {...clampOpt, easing: easeOut});
  const out1 = replF == null ? 0 : interpolate(f, [replF, replF + 11], [0, 1], {...clampOpt, easing: easeOut});
  const show1 = replF == null || f < replF + 12;

  // --- glyph 2 (replacement)
  const in2 = replF == null ? 0 : spring({frame: f - (replF + 3), fps, config: {damping: 13, stiffness: 130, mass: 0.85}});

  const sweep1 = interpolate(f, [10, 40], [-0.2, 1.2], clampOpt);
  const sweep2 = replF == null ? -1 : interpolate(f, [replF + 10, replF + 40], [-0.2, 1.2], clampOpt);

  const glowP = replF != null && f >= replF ? in2 : enter;
  const glowColor = replF != null && f >= replF ? accent : '#cfd4de';
  const gl = l2 && replF != null && f >= replF ? l2 : l1;

  return (
    <Shell region={region} total={total}>
      <div style={{position: 'absolute', inset: 0, filter: 'drop-shadow(0 26px 34px rgba(0,0,0,0.55))'}}>
        {gl ? (
          <div
            style={{
              position: 'absolute',
              left: gl.left - gl.size * 0.2,
              top: gl.top - gl.size * 0.1,
              width: gl.width + gl.size * 0.4,
              height: gl.size * 1.2,
              borderRadius: '50%',
              background: `radial-gradient(closest-side, ${glowColor}38, ${glowColor}00)`,
              opacity: clamp01(glowP) * (0.55 + 0.25 * bob),
            }}
          />
        ) : null}
        {gl ? (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              perspective: 1600,
              perspectiveOrigin: `${gl.left + gl.width / 2}px ${gl.top + gl.size * 0.5}px`,
            }}
          >
            {show1 && l1 ? (
              <Glyph
                text={text}
                l={l1}
                face={CHROME}
                rx={interpolate(enter, [0, 1], [46, 9]) + out1 * -70 + bob * 1.4}
                ry={sway * 8}
                ty={interpolate(enter, [0, 1], [l1.size * 0.55, 0]) + bob * 5 - out1 * 130}
                scale={interpolate(enter, [0, 1], [0.86, 1]) * (1 - 0.04 * dim) * (1 - 0.12 * out1)}
                opacity={Math.min(1, enter * 2.2) * (1 - out1)}
                dim={dim}
                sweep={sweep1}
              >
                {strike > 0.001 ? <StrikeBar size={l1.size} p={strike} accent={accent} step={Math.max(3, l1.size * 0.0085)} /> : null}
              </Glyph>
            ) : null}
            {repl && l2 && replF != null && f >= replF ? (
              <Glyph
                text={repl}
                l={l2}
                face={accentFace(accent)}
                rx={interpolate(in2, [0, 1], [-50, 9]) + bob * 1.4}
                ry={sway * 8}
                ty={interpolate(in2, [0, 1], [l2.size * 0.55, 0]) + bob * 5}
                scale={interpolate(in2, [0, 1], [0.8, 1])}
                opacity={Math.min(1, in2 * 2.5)}
                sweep={sweep2}
              />
            ) : null}
          </div>
        ) : null}
      </div>
      {props.debug ? <HullDebug s={shape} boxes={gl?.boxes} /> : null}
    </Shell>
  );
};
