/**
 * Shared bits of the 3D kit: tokens, exit fade, canvas shell, deterministic
 * camera + projection (so HTML labels track 3D points), procedural environment.
 *
 * Everything animates from useCurrentFrame(): the camera is mutated in the
 * render body of the component that owns it (never in useFrame), so a still at
 * frame N is exactly what the video shows at frame N.
 */
import React, {useMemo} from 'react';
import {Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {loadFont} from '@remotion/google-fonts/Poppins';
import type {PersonShape, Region} from '../../Stage';

export const FONT = loadFont('normal', {weights: ['600', '900'], subsets: ['latin']}).fontFamily;

export const TOKENS = {
  glass: '#15171c',
  border: '#2a2e36',
  muted: '#8a8f9b',
  ok: '#3ddc97',
  text: '#f4f2ee',
  ink: '#0b0d12',
};

export const clampOpt = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
export const easeOut = Easing.out(Easing.cubic);
export const easeOutExpo = Easing.out(Easing.exp);
export const easeInOutSin = Easing.inOut(Easing.sin);

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** deterministic 0..1 from an index (no Math.random) */
export function hash(i: number, salt = 0): number {
  const s = Math.sin(i * 127.1 + salt * 311.7 + 19.19) * 43758.5453123;
  return s - Math.floor(s);
}

/** pt-BR grouping without depending on ICU: 1000000 → "1.000.000" */
export function fmtInt(n: number): string {
  const s = Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return n < 0 ? `-${s}` : s;
}
export function fmtNum(n: number, decimals = 0): string {
  if (decimals <= 0) return fmtInt(n);
  const fixed = Math.abs(n).toFixed(decimals);
  const [i, d] = fixed.split('.');
  return `${n < 0 ? '-' : ''}${fmtInt(Number(i))},${d}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
  return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
}
/** dark ink or off-white, whichever reads better on `hex` */
export function readableOn(hex: string): string {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.3 ? TOKENS.ink : '#ffffff';
}
export function mixHex(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const m = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return `#${m.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** fade/scale down over the last `len` frames of the item */
export function useExit(total: number, len = 8) {
  const f = useCurrentFrame();
  const p = interpolate(f, [total - len, total], [1, 0], {...clampOpt, easing: easeOut});
  return {opacity: p, scale: 0.94 + 0.06 * p};
}

/** absolute-positioned box at `region`, carrying the exit fade */
export const Shell: React.FC<{region: Region; total: number; children: React.ReactNode; origin?: string}> = ({region, total, children, origin = '50% 55%'}) => {
  const {opacity, scale} = useExit(total);
  return (
    <div
      style={{
        position: 'absolute',
        left: region.x,
        top: region.y,
        width: region.w,
        height: region.h,
        opacity,
        transform: `scale(${scale})`,
        transformOrigin: origin,
        fontFamily: FONT,
        pointerEvents: 'none',
      }}
    >
      {children}
    </div>
  );
};

// ---------- camera + projection ----------------------------------------------------
export type V3 = [number, number, number];

export function useCamera(w: number, h: number, fov: number): THREE.PerspectiveCamera {
  return useMemo(() => new THREE.PerspectiveCamera(fov, w / h, 0.1, 200), [w, h, fov]);
}

/** place the camera on a yaw/elevation orbit around `target` at `dist` */
export function orbitCamera(cam: THREE.PerspectiveCamera, target: V3, dist: number, yawDeg: number, elevDeg: number) {
  const y = (yawDeg * Math.PI) / 180;
  const e = (elevDeg * Math.PI) / 180;
  cam.position.set(target[0] + dist * Math.sin(y) * Math.cos(e), target[1] + dist * Math.sin(e), target[2] + dist * Math.cos(y) * Math.cos(e));
  cam.lookAt(target[0], target[1], target[2]);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
}

const _v = new THREE.Vector3();
/** world point → px inside the canvas (same numbers the renderer uses) */
export function toPx(cam: THREE.PerspectiveCamera, p: V3, w: number, h: number): {x: number; y: number} {
  _v.set(p[0], p[1], p[2]).project(cam);
  return {x: (_v.x * 0.5 + 0.5) * w, y: (-_v.y * 0.5 + 0.5) * h};
}

/** distance at which `worldWidth` units fill the canvas width */
export function fitDistance(fov: number, aspect: number, worldWidth: number): number {
  return worldWidth / (2 * Math.tan((fov * Math.PI) / 360) * aspect);
}

// ---------- canvas ---------------------------------------------------------------------
const Env: React.FC<{intensity: number}> = ({intensity}) => {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const tex = useMemo(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const t = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    return t;
  }, [gl]);
  scene.environmentIntensity = intensity;
  return <primitive object={tex} attach="environment" />;
};

export const Scene3D: React.FC<{
  w: number;
  h: number;
  cam: THREE.PerspectiveCamera;
  env?: number;
  shadows?: boolean;
  children: React.ReactNode;
}> = ({w, h, cam, env = 0.7, shadows = true, children}) => (
  <ThreeCanvas
    width={w}
    height={h}
    camera={cam}
    dpr={1}
    shadows={shadows ? 'soft' : false}
    gl={{alpha: true, antialias: true, preserveDrawingBuffer: true}}
    onCreated={({gl}) => {
      gl.toneMapping = THREE.NeutralToneMapping;
      gl.toneMappingExposure = 1.0;
      gl.setClearColor(0x000000, 0);
    }}
    // soft floor: whatever runs off the region bottom fades instead of ending on a hard edge
    style={{position: 'absolute', left: 0, top: 0, WebkitMaskImage: 'linear-gradient(180deg, #000 calc(100% - 140px), transparent)', maskImage: 'linear-gradient(180deg, #000 calc(100% - 140px), transparent)'}}
  >
    <Env intensity={env} />
    {children}
  </ThreeCanvas>
);

/** dark-glass plate used behind every label so it reads over a talking head */
export const plateStyle: React.CSSProperties = {
  background: 'rgba(21,23,28,0.9)',
  border: `2px solid ${TOKENS.border}`,
  borderRadius: 20,
  boxShadow: '0 14px 34px -10px rgba(0,0,0,0.75), 0 2px 6px rgba(0,0,0,0.5)',
};

/** spring 0→1 starting at frame `at` (slight overshoot, never eases in) */
export function useSpringAt(at: number, cfg?: {damping?: number; stiffness?: number; mass?: number}) {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  return spring({frame: f - at, fps, config: {damping: 20, stiffness: 130, mass: 0.9, ...cfg}});
}

// ---------- behind-the-speaker layout ---------------------------------------------------
// Items with depth "behind" are drawn UNDER the person matte: whatever overlaps the
// silhouette is hidden by the speaker. Objects may (should) pass behind him — that
// overlap is the depth effect — but text never sits inside the silhouette. All of
// this works in region px against the WHOLE-ITEM hull, so nothing jitters.
export type Rect = {x: number; y: number; w: number; h: number};

/** the shape to lay out against: the silhouette unioned over the item (null = no matte) */
export const layoutShape = (p: PersonShape | null): PersonShape | null => p?.hull ?? p ?? null;

/** 0..1 share of `r` covered by the silhouette */
export function coverage(s: PersonShape | null, r: Rect): number {
  if (!s || r.w <= 0 || r.h <= 0) return 0;
  let a = 0;
  for (const q of s.rows) {
    const h = Math.min(r.y + r.h, q.y1) - Math.max(r.y, q.y0);
    const w = Math.min(r.x + r.w, q.x1) - Math.max(r.x, q.x0);
    if (h > 0 && w > 0) a += h * w;
  }
  return Math.min(1, a / (r.w * r.h));
}

/** free width left / right of the silhouette over the band y0..y1 */
export function sideRoom(s: PersonShape | null, y0: number, y1: number, W: number): {left: number; right: number} {
  let l = W;
  let r = 0;
  for (const q of s?.rows ?? []) {
    if (q.y1 > y0 && q.y0 < y1) {
      l = Math.min(l, q.x0);
      r = Math.max(r, q.x1);
    }
  }
  if (l > r) return {left: W * 0.3, right: W * 0.3};
  return {left: Math.max(0, l), right: Math.max(0, W - r)};
}

/** first y (below `from`) where the silhouette covers the whole span x0..x1 — the shoulder line */
export function hiddenFrom(s: PersonShape | null, x0: number, x1: number, from: number): number | null {
  for (const q of [...(s?.rows ?? [])].sort((a, b) => a.y0 - b.y0)) {
    if (q.y0 >= from && q.x0 <= x0 && q.x1 >= x1) return q.y0;
  }
  return null;
}

/** head: top, centre and half-width (from the top ~480px of the silhouette) */
export function headOf(s: PersonShape | null, W: number, H: number): {top: number; cx: number; cy: number; halfW: number} {
  if (!s || !s.rows.length) return {top: H * 0.3, cx: W / 2, cy: H * 0.45, halfW: W * 0.2};
  const top = s.box.y;
  const rows = s.rows.filter((q) => q.y0 >= top && q.y0 < top + 480 && q.x1 - q.x0 > 60);
  if (!rows.length) return {top, cx: s.box.x + s.box.w / 2, cy: top + 300, halfW: s.box.w / 2};
  const x0 = Math.min(...rows.map((q) => q.x0));
  const x1 = Math.max(...rows.map((q) => q.x1));
  return {top, cx: (x0 + x1) / 2, cy: top + 300, halfW: (x1 - x0) / 2}; // cy ≈ eye line
}

/** first rect that is inside W×H and clear of the silhouette; else the least covered */
export function placeClear(s: PersonShape | null, cands: Rect[], W: number, H: number, pad = 10): Rect {
  let best = cands[0];
  let bestC = Infinity;
  for (const r of cands) {
    const out = r.x < 0 || r.y < 0 || r.x + r.w > W || r.y + r.h > H ? 1 : 0;
    const c = coverage(s, {x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2}) + out;
    if (c <= 0) return r;
    if (c < bestC) {
      bestC = c;
      best = r;
    }
  }
  return best;
}

/** canvas px → world point on the plane z = `z` (inverse of toPx) */
export function pxToWorld(cam: THREE.PerspectiveCamera, px: number, py: number, w: number, h: number, z = 0): V3 {
  const d = new THREE.Vector3((px / w) * 2 - 1, -(py / h) * 2 + 1, 0.5).unproject(cam).sub(cam.position).normalize();
  const t = (z - cam.position.z) / d.z;
  return [cam.position.x + d.x * t, cam.position.y + d.y * t, z];
}

/** px per world unit at distance `dist` from a camera of vertical fov `fov` in a canvas `h` tall */
export const pxPerUnit = (fov: number, h: number, dist: number) => h / (2 * Math.tan((fov * Math.PI) / 360) * dist);

/** `props.debug: true` → the hull rows the layout was solved against */
export const HullDebug: React.FC<{s: PersonShape | null; boxes?: Rect[]}> = ({s, boxes = []}) => (
  <>
    {(s?.rows ?? []).map((q, i) => (
      <div key={i} style={{position: 'absolute', left: q.x0, top: q.y0, width: q.x1 - q.x0, height: q.y1 - q.y0, background: 'rgba(0,255,120,0.18)', outline: '1px solid rgba(0,255,120,0.5)'}} />
    ))}
    {boxes.map((b, i) => (
      <div key={`b${i}`} style={{position: 'absolute', left: b.x, top: b.y, width: b.w, height: b.h, outline: '3px solid #ff00aa'}} />
    ))}
  </>
);

/** soft radial light-pool texture (additive glow sprites / floor bleed) */
export function useGlowTexture(): THREE.CanvasTexture {
  return useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    grd.addColorStop(0.6, 'rgba(255,255,255,0.14)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
}
