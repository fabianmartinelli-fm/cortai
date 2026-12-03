/**
 * POINTERS — annotations drawn ON the speaker's picture: arrow, circle,
 * underline, box, highlight, check, cross, tap, spotlight. Data, not JSX:
 * `pointers[]` in edit-data.json.
 *
 *   {type, start, end, x, y, w?, h?, angle?, label?, color?, sfx?}
 *
 * Coordinates are FRACTIONS (0–1) of the SOURCE frame (cut.mp4, 1080×1920),
 * the same space as track.json: x 0.5, y 0.4 is the point of the source picture
 * 540 px across and 768 px down, wherever the camera has moved it. w is a fraction
 * of the frame width, h of the frame height. Each frame the point goes through
 * cameraAt() (hard zoom on cuts, push-in, make-room, zoomThrough) — the same
 * transform as the base video — so a circle drawn round a hand stays on the
 * hand while the camera punches in. Main mounts this layer inside
 * <TransitionCamera>, so styled transitions move it with the picture too.
 * It does NOT follow the speaker into a layouts[] card (panel / pip): don't put
 * a pointer inside a layout window.
 *
 *   arrow      (x,y) = the TIP; angle = the way it points, degrees, 0 = right,
 *              90 = down (default 135: from upper right, pointing down-left);
 *              w = length (default 0.26). label sits at the tail.
 *   circle     hand-drawn ellipse round (x,y), w × h (default 0.32 × 0.13)
 *   underline  stroke under (x,y), w long (default 0.36)
 *   box        rounded rectangle round (x,y), w × h (default 0.4 × 0.12)
 *   highlight  marker swipe left → right behind (x,y), w × h (0.42 × 0.045);
 *              this layer is under the captions, so it can sit behind a word
 *   check      ✓ at (x,y), w = size (default 0.12)
 *   cross      ✗ at (x,y), w = size (default 0.12)
 *   tap        finger-tap: a dot that presses + two ripples at (x,y)
 *   spotlight  dims everything except an ellipse round (x,y), w × h (h
 *              defaults to the same pixel size as w: a circle)
 *
 * Motion: strokes draw on decelerating (12 frames, LAND), the arrow then points
 * once with a 5% nudge; marks land coming down to size (1.08 → 1). Exits
 * accelerate (LEAVE, last 7 frames): a stroke erases from where it began, the
 * spotlight opens out. One quiet sound per pointer on its landing (tick tier for
 * strokes, step tier for check / cross / tap); `sfx: "file.mp3"` overrides it,
 * `sfx: false` drops it, edit-data `sfx: false` silences all. Colour: `color`,
 * else captions.accent, else hook.accent, else #ff5200.
 */
import React from 'react';
import {AbsoluteFill, Sequence, interpolate, Easing, useCurrentFrame, useVideoConfig} from 'remotion';
import {loadFont} from '@remotion/google-fonts/Poppins';
import {Sfx, cameraAt} from './Main';
import {sfxVolume} from './CustomGraphics';
import editData from '../public/edit-data.json';

const {fontFamily} = loadFont('normal', {weights: ['600']});

type PointerType = 'arrow' | 'circle' | 'underline' | 'box' | 'highlight' | 'check' | 'cross' | 'tap' | 'spotlight';
export type Pointer = {
  type: PointerType; start: number; end: number; x: number; y: number;
  w?: number; h?: number; angle?: number; label?: string; color?: string; sfx?: string | false;
};

const ED = editData as unknown as {pointers?: Pointer[]; captions?: {accent?: string}; hook?: {accent?: string}};
export const POINTERS: Pointer[] = ED.pointers ?? [];
const ACCENT = ED.captions?.accent ?? ED.hook?.accent ?? '#ff5200';

const LAND = Easing.out(Easing.poly(3));
const LEAVE = Easing.in(Easing.poly(2.6));
const SNAP = Easing.bezier(0.16, 1, 0.3, 1);
const cl = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const ramp = (f: number, a: number, dur: number, easing = LAND) => interpolate(f, [a, a + dur], [0, 1], {...cl, easing});
const DRAW = 12;
const EXIT = 7;
const STROKE = 11;
const SHADOW = 'drop-shadow(0 3px 10px rgba(0,0,0,0.5))';

// a stroke visible from s0 to s1 along a path drawn with pathLength=1
const dash = (s0: number, s1: number) => ({
  pathLength: 1,
  strokeDasharray: `${Math.max(0, s1 - s0).toFixed(4)} 3`,
  strokeDashoffset: (-s0).toFixed(4),
});

// hand-drawn ellipse: starts at ~11 o'clock, runs a little past full turn,
// radius wobbles a few percent, tilted 4° — a marker loop, not a geometry tool
function loopPath(cx: number, cy: number, rx: number, ry: number): string {
  const pts: string[] = [];
  const n = 56;
  const a0 = (-112 * Math.PI) / 180;
  const span = (382 * Math.PI) / 180;
  const tilt = (-4 * Math.PI) / 180;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = a0 + span * t;
    const wob = 1 + 0.035 * Math.sin(3 * a + 0.8) + 0.06 * t * t; // the overshoot drifts out
    const x = Math.cos(a) * rx * wob;
    const y = Math.sin(a) * ry * wob;
    pts.push(`${(cx + x * Math.cos(tilt) - y * Math.sin(tilt)).toFixed(1)} ${(cy + x * Math.sin(tilt) + y * Math.cos(tilt)).toFixed(1)}`);
  }
  return `M ${pts.join(' L ')}`;
}

const Label: React.FC<{text: string; x: number; y: number; p: number; out: number; W: number}> = ({text, x, y, p, out, W}) => {
  // keep the whole pill inside x 60…W-60 (width estimated from the text: Poppins 600 at 42px ≈ 24px a glyph)
  const hw = (text.length * 24 + 44) / 2;
  const cx = Math.max(60 + hw, Math.min(W - 60 - hw, x));
  return (
    <div
      style={{
        position: 'absolute',
        left: cx,
        top: y,
        transform: `translate(-50%, -50%) translateY(${((1 - p) * 26 + out * 30).toFixed(1)}px)`,
        opacity: Math.min(1, p * 2) * (1 - out),
        fontFamily,
        fontWeight: 600,
        fontSize: 42,
        color: '#fff',
        background: '#16181e',
        padding: '10px 22px',
        borderRadius: 14,
        whiteSpace: 'nowrap',
        maxWidth: W - 120,
        boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
      }}
    >
      {text}
    </div>
  );
};

const PointerMark: React.FC<{pt: Pointer}> = ({pt}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const a = Math.round(pt.start * fps);
  const b = Math.round(pt.end * fps);
  if (frame < a || frame >= b) return null;
  const f = frame;
  const {S, tx, ty} = cameraAt(f, W, H, fps);
  const X = tx + pt.x * W * S;
  const Y = ty + pt.y * H * S;
  const col = pt.color ?? ACCENT;
  const out = ramp(f, b - EXIT, EXIT, LEAVE); // 0 → 1 over the exit
  const draw = ramp(f, a, DRAW);
  const svg = (children: React.ReactNode, extra?: React.CSSProperties) => (
    <svg width={W} height={H} style={{position: 'absolute', inset: 0, overflow: 'visible', filter: SHADOW, ...extra}}>
      {children}
    </svg>
  );
  const stroke = {fill: 'none', stroke: col, strokeWidth: STROKE, strokeLinecap: 'round', strokeLinejoin: 'round'} as const;

  if (pt.type === 'arrow') {
    const L = (pt.w ?? 0.26) * W * S;
    const th = ((pt.angle ?? 135) * Math.PI) / 180;
    const ux = Math.cos(th);
    const uy = Math.sin(th);
    // one nudge toward the target once it has landed (5% of the length)
    const nudge = Math.sin(Math.PI * ramp(f, a + DRAW + 1, 9, Easing.inOut(Easing.sin))) * 0.05 * L;
    const tipX = X + ux * nudge;
    const tipY = Y + uy * nudge;
    const tailX = tipX - ux * L;
    const tailY = tipY - uy * L;
    // a slight bow, like a stroke made by hand
    const mx = (tipX + tailX) / 2 - uy * L * 0.12;
    const my = (tipY + tailY) / 2 + ux * L * 0.12;
    const hl = Math.max(34, Math.min(62, L * 0.22));
    const head = (s: number) => {
      const t2 = th + Math.PI + s * 0.5;
      return `M ${(tipX + Math.cos(t2) * hl).toFixed(1)} ${(tipY + Math.sin(t2) * hl).toFixed(1)} L ${tipX.toFixed(1)} ${tipY.toFixed(1)}`;
    };
    const shaft = ramp(f, a, DRAW - 2);
    const headP = ramp(f, a + DRAW - 5, 6);
    return (
      <>
        {svg(
          <>
            <path d={`M ${tailX.toFixed(1)} ${tailY.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)}`} {...stroke} {...dash(out, shaft)} />
            <path d={head(1)} {...stroke} {...dash(0, headP * (1 - out))} />
            <path d={head(-1)} {...stroke} {...dash(0, headP * (1 - out))} />
          </>,
        )}
        {pt.label ? <Label text={pt.label} x={tailX - ux * 46} y={tailY - uy * 46} p={ramp(f, a + 2, DRAW)} out={out} W={W} /> : null}
      </>
    );
  }

  if (pt.type === 'spotlight') {
    const rx = ((pt.w ?? 0.36) * W * S) / 2;
    const ry = pt.h !== undefined ? (pt.h * H * S) / 2 : rx;
    // the hole comes DOWN to size; on the way out it opens past the frame
    const k = interpolate(ramp(f, a, DRAW), [0, 1], [1.3, 1]) * (1 + 1.6 * out);
    const dim = 0.64 * ramp(f, a, 8) * (1 - out);
    return (
      <AbsoluteFill
        style={{
          background: `radial-gradient(${(rx * k).toFixed(1)}px ${(ry * k).toFixed(1)}px at ${X.toFixed(1)}px ${Y.toFixed(1)}px, rgba(0,0,0,0) 0%, rgba(0,0,0,0) 82%, rgba(4,4,6,1) 100%)`,
          opacity: dim,
        }}
      />
    );
  }

  if (pt.type === 'tap') {
    // press (down to 0.9 by frame 4), release to 1; two ripples leave the dot
    const sc = f < a + 4 ? interpolate(f, [a, a + 4], [1.12, 0.9], {...cl, easing: SNAP}) : interpolate(f, [a + 4, a + 11], [0.9, 1], {...cl, easing: LAND});
    const ring = (d: number) => {
      const p = ramp(f, a + 4 + d, 18);
      return p > 0 && p < 1 ? (
        <circle cx={X} cy={Y} r={30 + 120 * p} fill="none" stroke={col} strokeWidth={7 * (1 - p) + 2} opacity={(1 - p) ** 0.6} />
      ) : null;
    };
    return svg(
      <>
        {ring(0)}
        {ring(6)}
        <circle
          cx={X}
          cy={Y}
          r={30 * sc * (1 - 0.6 * out)}
          fill={col}
          fillOpacity={0.92}
          stroke="#fff"
          strokeWidth={5}
          opacity={ramp(f, a, 3) * (1 - out)}
        />
      </>,
    );
  }

  if (pt.type === 'highlight') {
    const w = (pt.w ?? 0.42) * W * S;
    const h = (pt.h ?? 0.045) * H * S;
    const p = ramp(f, a, 9);
    const left = X - w / 2 + w * out; // keeps going right on the way out
    const right = X - w / 2 + w * p;
    return (
      <div
        style={{
          position: 'absolute',
          left,
          top: Y - h / 2,
          width: Math.max(0, right - left),
          height: h,
          background: col,
          opacity: 0.55,
          borderRadius: h * 0.18,
          transform: 'rotate(-1.2deg) skewX(-8deg)',
        }}
      />
    );
  }

  // the remaining types are strokes that draw on and erase from where they began
  let shapes: React.ReactNode = null;
  let top = Y;
  let land = 1; // marks come down to size
  if (pt.type === 'circle') {
    const rx = ((pt.w ?? 0.32) * W * S) / 2;
    const ry = ((pt.h ?? 0.13) * H * S) / 2;
    shapes = <path d={loopPath(X, Y, rx, ry)} {...stroke} {...dash(out, draw)} />;
    top = Y - ry;
  } else if (pt.type === 'underline') {
    const w = (pt.w ?? 0.36) * W * S;
    shapes = (
      <path
        d={`M ${(X - w / 2).toFixed(1)} ${(Y + 4).toFixed(1)} Q ${X.toFixed(1)} ${(Y + 14).toFixed(1)} ${(X + w / 2).toFixed(1)} ${(Y - 6).toFixed(1)}`}
        {...stroke}
        {...dash(out, ramp(f, a, 9))}
      />
    );
    top = Y - 40;
  } else if (pt.type === 'box') {
    const w = (pt.w ?? 0.4) * W * S;
    const h = (pt.h ?? 0.12) * H * S;
    const r = Math.min(26, h / 3);
    const l = X - w / 2;
    const t = Y - h / 2;
    shapes = (
      <path
        d={`M ${l + r} ${t} H ${l + w - r} Q ${l + w} ${t} ${l + w} ${t + r} V ${t + h - r} Q ${l + w} ${t + h} ${l + w - r} ${t + h} H ${l + r} Q ${l} ${t + h} ${l} ${t + h - r} V ${t + r} Q ${l} ${t} ${l + r} ${t}`}
        {...stroke}
        {...dash(out, draw)}
      />
    );
    top = t;
  } else if (pt.type === 'check' || pt.type === 'cross') {
    const s = (pt.w ?? 0.12) * W * S;
    land = interpolate(ramp(f, a, 10, SNAP), [0, 1], [1.08, 1]);
    const sw = STROKE + 4;
    shapes =
      pt.type === 'check' ? (
        <path
          d={`M ${X - 0.36 * s} ${Y + 0.02 * s} L ${X - 0.1 * s} ${Y + 0.28 * s} L ${X + 0.4 * s} ${Y - 0.3 * s}`}
          {...stroke}
          strokeWidth={sw}
          {...dash(out, ramp(f, a, 9))}
        />
      ) : (
        <>
          <path d={`M ${X - 0.32 * s} ${Y - 0.32 * s} L ${X + 0.32 * s} ${Y + 0.32 * s}`} {...stroke} strokeWidth={sw} {...dash(out, ramp(f, a, 6))} />
          <path d={`M ${X + 0.32 * s} ${Y - 0.32 * s} L ${X - 0.32 * s} ${Y + 0.32 * s}`} {...stroke} strokeWidth={sw} {...dash(out, ramp(f, a + 4, 6))} />
        </>
      );
    top = Y - s / 2;
  }
  return (
    <>
      {svg(shapes, {transform: `scale(${land.toFixed(4)})`, transformOrigin: `${X}px ${Y}px`})}
      {pt.label ? <Label text={pt.label} x={X} y={top - 56} p={ramp(f, a + 3, DRAW)} out={out} W={W} /> : null}
    </>
  );
};

// frame the mark visibly lands on (where its sound sits)
const landFrame = (pt: Pointer, a: number) =>
  pt.type === 'arrow' ? a + DRAW - 1 : pt.type === 'tap' ? a + 4 : pt.type === 'spotlight' ? a : pt.type === 'cross' ? a + 9 : a + 8;

export const Pointers: React.FC = () => {
  const {fps} = useVideoConfig();
  if (!POINTERS.length) return null;
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      {POINTERS.map((pt, i) => {
        const src = pt.sfx === false ? null : pt.sfx ?? (['check', 'cross', 'tap'].includes(pt.type) ? 'pop.mp3' : pt.type === 'spotlight' ? 'swoosh-soft.mp3' : 'tick.mp3');
        const tier = ['check', 'cross', 'tap'].includes(pt.type) ? 'step' : 'tick';
        return (
          <React.Fragment key={i}>
            <PointerMark pt={pt} />
            {src ? (
              <Sequence from={landFrame(pt, Math.round(pt.start * fps))} durationInFrames={Math.round(fps * 0.6)} layout="none">
                <Sfx src={src} volume={sfxVolume(src, tier)} />
              </Sequence>
            ) : null}
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};
