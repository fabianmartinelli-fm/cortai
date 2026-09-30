/**
 * "numeral" — a big extruded number/word floating with depth.
 *
 * props: {text: string, dimAt?: number, strikeAt?: number, replaceText?: string, replaceAt?: number}
 * dimAt/strikeAt/replaceAt = absolute seconds. dim → the glyph greys out; strike → an
 * accent bar is drawn through it; replace → the old glyph tips away and the new one
 * (accent-coloured) rises in.
 *
 * Extrusion is a stack of CSS 3D layers (three.js ships no font in this version, and
 * SVG-path extrusion of a webfont would need glyph outlines we do not have offline).
 * Each layer is the same text pushed back in Z and darkened, with a text-stroke that
 * closes the gaps between layers, so it reads as solid metal at ±15° of tilt.
 */
import React, {useEffect, useMemo, useState} from 'react';
import {interpolate, spring, useCurrentFrame, useDelayRender, useVideoConfig} from 'remotion';
import {fitText} from '@remotion/layout-utils';
import {loadFont} from '@remotion/google-fonts/Poppins';
import type {StageComponentProps} from '../../Stage';
import {FONT, Shell, clamp01, clampOpt, easeOut, mixHex} from './kit';

const fontLoad = loadFont('normal', {weights: ['600', '900'], subsets: ['latin']});

function useFontFit() {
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
  return (text: string, maxW: number, maxH: number) => {
    const guess = Math.min(maxH, maxW / Math.max(1.6, text.length * 0.66));
    if (!ready) return guess;
    try {
      const {fontSize} = fitText({text, withinWidth: maxW, fontFamily: FONT, fontWeight: '900'});
      return Math.min(fontSize, maxH);
    } catch {
      return guess;
    }
  };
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
  size: number;
  face: Face;
  rx: number;
  ry: number;
  ty: number;
  scale: number;
  opacity: number;
  dim?: number;
  sweep: number; // 0..1 highlight travel, <0 or >1 = hidden
  children?: React.ReactNode; // extra 3D bits (strike bar)
}> = ({text, size, face: face0, rx, ry, ty, scale, opacity, dim = 0, sweep, children}) => {
  const STEP = Math.max(3, size * 0.0085);
  const depth = LAYERS * STEP;
  const face: Face = dim > 0 ? {top: mixHex(face0.top, '#4a4f5a', dim * 0.85), mid: mixHex(face0.mid, '#3c414b', dim * 0.85), bot: mixHex(face0.bot, '#2c3038', dim * 0.85), side: mixHex(face0.side, '#20232a', dim * 0.8)} : face0;
  const base: React.CSSProperties = {
    fontFamily: FONT,
    fontWeight: 900,
    fontSize: size,
    lineHeight: 1,
    whiteSpace: 'nowrap',
    letterSpacing: '-0.02em',
    WebkitTextStroke: `${Math.max(2, size * 0.008)}px currentColor`,
  };
  const sweepOn = sweep >= 0 && sweep <= 1;
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transformStyle: 'preserve-3d',
        opacity,
      }}
    >
      <div
        style={{
          position: 'relative',
          transformStyle: 'preserve-3d',
          transformOrigin: `50% 50% ${-depth / 2}px`,
          transform: `translateY(${ty}px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${scale})`,
        }}
      >
        {Array.from({length: LAYERS}, (_, i) => {
          const k = (i + 1) / LAYERS;
          return (
            <div
              key={i}
              style={{
                ...base,
                position: 'absolute',
                left: 0,
                top: 0,
                color: mixHex(face.side, '#050608', k * 0.85),
                transform: `translateZ(${-(i + 1) * STEP}px)`,
              }}
            >
              {text}
            </div>
          );
        })}
        {/* face: vertical metal gradient + soft bevel stroke */}
        <div
          style={{
            ...base,
            position: 'relative',
            color: face.mid,
            background: `linear-gradient(180deg, ${face.top} 0%, ${face.mid} 52%, ${face.bot} 100%)`,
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
    </div>
  );
};

/** accent bar with its own little extrusion, drawn left → right */
const StrikeBar: React.FC<{size: number; p: number; accent: string; step: number}> = ({size, p, accent, step}) => {
  const bh = Math.max(12, size * 0.06);
  return (
    <div style={{position: 'absolute', left: '-3%', right: '-3%', top: '50%', height: bh, marginTop: -bh / 2, transformStyle: 'preserve-3d', transform: 'rotateZ(-4deg)'}}>
      {Array.from({length: 8}, (_, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            inset: 0,
            width: `${p * 100}%`,
            borderRadius: bh / 2,
            background: mixHex(accent, '#000000', 0.35 + i * 0.08),
            transform: `translateZ(${step * 2 - i * 2}px)`,
          }}
        />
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

export const Numeral: React.FC<StageComponentProps> = ({total, cueFrame, region, accent, props}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const fit = useFontFit();
  const text: string = String(props.text ?? '');
  const repl: string | undefined = props.replaceText;
  const dimF = props.dimAt == null ? null : cueFrame(props.dimAt);
  const strikeF = props.strikeAt == null ? null : cueFrame(props.strikeAt);
  const replF = props.replaceAt == null ? null : cueFrame(props.replaceAt);

  const maxW = region.w * 0.9;
  const maxH = region.h * 0.8;
  const size1 = useMemo(() => fit(text, maxW, maxH), [fit, text, maxW, maxH]);
  const size2 = useMemo(() => (repl ? fit(repl, maxW, maxH) : 0), [fit, repl, maxW, maxH]);

  const bob = Math.sin((f / fps) * 1.6);
  const sway = Math.sin((f / fps) * 1.1 + 0.6);

  // --- glyph 1
  const enter = spring({frame: f, fps, config: {damping: 15, stiffness: 120, mass: 0.9}});
  const dim = dimF == null ? 0 : interpolate(f, [dimF, dimF + 10], [0, 1], {...clampOpt, easing: easeOut});
  const strike = strikeF == null ? 0 : interpolate(f, [strikeF, strikeF + 9], [0, 1], {...clampOpt, easing: easeOut});
  const out1 = replF == null ? 0 : interpolate(f, [replF, replF + 11], [0, 1], {...clampOpt, easing: easeOut});
  const show1 = replF == null || f < replF + 12;

  // --- glyph 2 (replacement)
  const in2 = replF == null ? 0 : spring({frame: f - (replF + 3), fps, config: {damping: 13, stiffness: 130, mass: 0.85}});

  const sweep1 = interpolate(f, [8, 38], [-0.2, 1.2], {...clampOpt});
  const sweep2 = replF == null ? -1 : interpolate(f, [replF + 10, replF + 40], [-0.2, 1.2], {...clampOpt});

  const glowP = replF != null && f >= replF ? in2 : enter;
  const glowColor = replF != null && f >= replF ? accent : '#cfd4de';

  return (
    <Shell region={region} total={total}>
      <div style={{position: 'absolute', inset: 0, filter: 'drop-shadow(0 26px 34px rgba(0,0,0,0.6))'}}>
        {/* backlight */}
        <div
          style={{
            position: 'absolute',
            left: '8%',
            right: '8%',
            top: '12%',
            bottom: '12%',
            borderRadius: '50%',
            background: `radial-gradient(closest-side, ${glowColor}30, ${glowColor}00)`,
            opacity: clamp01(glowP) * (0.55 + 0.25 * bob),
          }}
        />
        <div style={{position: 'absolute', inset: 0, perspective: 1500, perspectiveOrigin: '50% 45%'}}>
          {show1 && size1 > 0 ? (
            <Glyph
              text={text}
              size={size1}
              face={CHROME}
              rx={interpolate(enter, [0, 1], [58, 14]) + out1 * -70 + bob * 1.6}
              ry={sway * 18}
              ty={interpolate(enter, [0, 1], [110, 0]) + bob * 7 - out1 * 130}
              scale={interpolate(enter, [0, 1], [0.7, 1]) * (1 - 0.04 * dim) * (1 - 0.12 * out1)}
              opacity={Math.min(1, enter * 2.2) * (1 - out1)}
              dim={dim}
              sweep={sweep1}
            >
              {strike > 0.001 ? <StrikeBar size={size1} p={strike} accent={accent} step={Math.max(3, size1 * 0.0085)} /> : null}
            </Glyph>
          ) : null}
          {repl && replF != null && f >= replF && size2 > 0 ? (
            <Glyph
              text={repl}
              size={size2}
              face={accentFace(accent)}
              rx={interpolate(in2, [0, 1], [-62, 14]) + bob * 1.6}
              ry={sway * 18}
              ty={interpolate(in2, [0, 1], [150, 0]) + bob * 7}
              scale={interpolate(in2, [0, 1], [0.72, 1])}
              opacity={Math.min(1, in2 * 2.5)}
              sweep={sweep2}
            />
          ) : null}
        </div>
      </div>
    </Shell>
  );
};
