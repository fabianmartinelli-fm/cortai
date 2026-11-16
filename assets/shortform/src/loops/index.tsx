/**
 * MOTION LOOPS — seamless 12 s canvas loops, data-driven.
 *
 *   backgrounds  (40)  full bleed: depth · lines · dots · shapes · minimal
 *   shapes       (36)  one subject on a transparent canvas: morph · bounce ·
 *                      burst · rhythm · draw
 *
 * Entry points (edit-data.json only):
 *   scenes[].bg   {kind: "loop", loop: "<id>", …LoopSpec}   behind the speaker
 *   hook.loop     {loop: "<id>", …LoopSpec, region?}        behind the hook text
 *   stage[]       {kind: "loop", component: "<id>", region, props: LoopSpec}
 *                 full-frame front item = a cutaway in a quiet gap;
 *                 a small region = a shape accent on a beat
 *
 * Time: t = (local frame / fps) · speed + offset, wrapped to 12 s, so a loop
 * longer than 12 s on screen repeats without a seam. `blur` > 1 renders that
 * many sub-frames over a 180° shutter and averages them (motion blur; cost
 * grows linearly). One canvas per mounted loop, drawn in a layout effect.
 */
import React, {useLayoutEffect, useRef} from 'react';
import {AbsoluteFill, interpolate, Easing, useCurrentFrame, useVideoConfig} from 'remotion';
import editData from '../../public/edit-data.json';
import type {StageComponentProps} from '../Stage';
import {LOOP, makePalette, mod, Palette, Tone, Draw} from './core';
import {BACKGROUNDS} from './backgrounds';
import {SHAPES} from './shapes';

export type LoopSpec = {
  loop: string;
  tone?: Tone; // dark (default) · accent · light
  palette?: Partial<Omit<Palette, 'tone'>>; // explicit colours over the tone
  speed?: number; // 1 = native; 0.5 keeps the seam (period becomes 24 s)
  offset?: number; // seconds into the loop at the item's first frame
  blur?: number; // motion-blur sub-frames (1 = off; 4–8 for fast loops)
  opacity?: number;
  dim?: number; // 0…1 veil of the tone's bg over the loop (text on top)
  backdrop?: boolean; // shape loops: paint the tone's bg instead of transparent
};

type Entry = {family: string; kind: 'bg' | 'shape'; draw: Draw};
export const LOOPS: Record<string, Entry> = {
  ...Object.fromEntries(Object.entries(BACKGROUNDS).map(([k, v]) => [k, {...v, kind: 'bg' as const}])),
  ...Object.fromEntries(Object.entries(SHAPES).map(([k, v]) => [k, {...v, kind: 'shape' as const}])),
};

const ED = editData as unknown as {captions?: {accent?: string}; hook?: {accent?: string}};
// same accent the stage reads (Stage.ACCENT); kept local to avoid an import cycle
export const LOOP_ACCENT: string = ED.captions?.accent ?? ED.hook?.accent ?? '#ff5200';

const SHUTTER = 0.5; // 180°

export const LoopCanvas: React.FC<{spec: LoopSpec; width: number; height: number; accent?: string; style?: React.CSSProperties}> = ({spec, width, height, accent = LOOP_ACCENT, style}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const ref = useRef<HTMLCanvasElement>(null);
  const off = useRef<HTMLCanvasElement | null>(null);
  const L = LOOPS[spec.loop];
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  useLayoutEffect(() => {
    const cv = ref.current;
    const c = cv?.getContext('2d');
    if (!c || !L) return;
    const P = makePalette(accent, spec.tone ?? 'dark', spec.palette);
    const speed = spec.speed ?? 1;
    const t0 = (f / fps) * speed + (spec.offset ?? 0);
    const fill = L.kind === 'bg' || spec.backdrop;
    const paint = (x: CanvasRenderingContext2D, t: number) => {
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalAlpha = 1;
      x.clearRect(0, 0, w, h);
      if (fill) {
        x.fillStyle = P.bg;
        x.fillRect(0, 0, w, h);
      }
      x.save();
      L.draw(x, w, h, mod(t, LOOP), P);
      x.restore();
    };
    const n = Math.max(1, Math.round(spec.blur ?? 1));
    if (n === 1) {
      paint(c, t0);
    } else {
      // running average: sub-frame k composited at 1/(k+1) is the exact mean
      // (premultiplied colour and alpha both blend linearly, so it holds on
      // transparent shape loops too)
      if (!off.current) off.current = document.createElement('canvas');
      const o = off.current;
      o.width = w;
      o.height = h;
      const oc = o.getContext('2d')!;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, w, h);
      for (let k = 0; k < n; k++) {
        paint(oc, t0 + (((k + 0.5) / n - 0.5) * SHUTTER * speed) / fps);
        c.globalAlpha = 1 / (k + 1);
        c.drawImage(o, 0, 0);
      }
      c.globalAlpha = 1;
    }
    if (spec.dim) {
      c.fillStyle = P.bg;
      c.globalAlpha = Math.max(0, Math.min(1, spec.dim));
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    }
  }, [f, fps, w, h, accent, L, spec]);
  if (!L) return null;
  return <canvas ref={ref} width={w} height={h} style={{width: w, height: h, opacity: spec.opacity ?? 1, ...style}} />;
};

// ---------- stage item: stage[] {kind: "loop", component: "<id>", region, props} -------
// Enters with an expo-out scale/fade (shapes) or a fade (full-frame), leaves
// with an 8-frame fade; never an ease-in on the way in.
const IN = 10;
const OUT = 8;
const outExpo = Easing.bezier(0.16, 1, 0.3, 1);
const clampOpt = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

const makeItem = (id: string): React.FC<StageComponentProps> => {
  const Item: React.FC<StageComponentProps> = ({total, region, accent, props}) => {
    const f = useCurrentFrame();
    const shape = LOOPS[id].kind === 'shape';
    const pin = interpolate(f, [0, IN], [0, 1], {...clampOpt, easing: outExpo});
    const pout = interpolate(f, [total - OUT, total], [1, 0], {...clampOpt, easing: Easing.out(Easing.cubic)});
    const spec: LoopSpec = {...(props as Omit<LoopSpec, 'loop'>), loop: id};
    return (
      <div
        style={{
          position: 'absolute',
          left: region.x,
          top: region.y,
          width: region.w,
          height: region.h,
          opacity: Math.min(pin, pout),
          transform: shape ? `scale(${0.82 + 0.18 * pin})` : undefined,
        }}
      >
        <LoopCanvas spec={spec} width={region.w} height={region.h} accent={props.accent ?? accent} />
      </div>
    );
  };
  return Item;
};
export const LOOP_COMPONENTS: Record<string, React.FC<StageComponentProps>> = Object.fromEntries(Object.keys(LOOPS).map((id) => [id, makeItem(id)]));

// ---------- hook backdrop: hook.loop -------------------------------------------------------
// Full frame (or `region`) under the hook text; on from frame 0 (the cover),
// fades with the hook. Default dim 0.3 so the headline keeps its contrast.
export const HookLoop: React.FC<{spec: LoopSpec & {region?: {x: number; y: number; w: number; h: number}}; totalFrames: number}> = ({spec, totalFrames}) => {
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const r = spec.region ?? {x: 0, y: 0, w: width, h: height};
  const op = interpolate(f, [totalFrames - 9, totalFrames], [1, 0], clampOpt);
  return (
    <AbsoluteFill style={{opacity: op}}>
      <div style={{position: 'absolute', left: r.x, top: r.y, width: r.w, height: r.h}}>
        <LoopCanvas spec={{dim: 0.3, ...spec}} width={r.w} height={r.h} />
      </div>
    </AbsoluteFill>
  );
};

// ---------- bench composition: renders loops alone (contact sheets, loop_check.py) ------
//   npx remotion still LoopBench out.png --frame=90 --props='{"ids":["gridTunnel",…],"cols":2}'
//   npx remotion render LoopBench loop.mp4 --props='{"ids":["gridTunnel"]}'
// One id = full frame (shape loops on their tone's bg). Several = a labelled grid.
export type LoopBenchProps = {ids?: string[]; family?: string; tone?: Tone; cols?: number; blur?: number; accent?: string};
export const LoopBench: React.FC<LoopBenchProps> = ({ids, family, tone = 'dark', cols = 2, blur, accent}) => {
  const {width, height} = useVideoConfig();
  const list = ids?.length ? ids : Object.keys(LOOPS).filter((k) => !family || LOOPS[k].family === family);
  if (list.length === 1) {
    return (
      <AbsoluteFill>
        <LoopCanvas spec={{loop: list[0], tone, blur, backdrop: true}} width={width} height={height} accent={accent} />
      </AbsoluteFill>
    );
  }
  const rows = Math.ceil(list.length / cols);
  const cw = width / cols;
  const ch = height / rows;
  return (
    <AbsoluteFill style={{background: '#000'}}>
      {list.map((id, i) => (
        <div key={id} style={{position: 'absolute', left: (i % cols) * cw, top: Math.floor(i / cols) * ch, width: cw - 4, height: ch - 4, overflow: 'hidden'}}>
          <LoopCanvas spec={{loop: id, tone, blur, backdrop: true}} width={cw - 4} height={ch - 4} accent={accent} />
          <div style={{position: 'absolute', left: 10, bottom: 8, font: '600 22px ui-monospace, Menlo, monospace', color: '#fff', background: 'rgba(0,0,0,0.55)', padding: '2px 8px', borderRadius: 4}}>
            {id}
          </div>
        </div>
      ))}
    </AbsoluteFill>
  );
};
