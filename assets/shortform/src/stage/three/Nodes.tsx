/**
 * "nodes" — agents/systems as glowing nodes orbiting the speaker's HEAD. The count
 * multiplies geometrically between growStart and growEnd; new nodes bud off an existing one.
 *
 * props: {from: number = 1, to: number = 12, growStart: number, growEnd: number, label?: string,
 *         meter?: {label: string, fromValue: number, toValue: number, at: number, endAt: number,
 *                  prefix?: string, suffix?: string, decimals?: number}, debug?}
 * growStart/growEnd/meter.at/meter.endAt are absolute seconds.
 *
 * Behind-aware layout (depth "behind"): the orbit system is centred on the head (from the
 * whole-item silhouette) and sized so the rings clear it on both sides — nodes sweep round
 * the head, vanish behind it (the matte covers them) and come out the other side; an accent
 * halo glows behind the head. Count and meter plates take the free top corners.
 *
 * The meter steps WITH the node count: both come from the same spawn frames, so the plate
 * never reads "11 agentes" while the meter already says "12×" (same window → same frame).
 */
import React, {useEffect, useMemo} from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {LineSegments2} from 'three/examples/jsm/lines/LineSegments2.js';
import {LineSegmentsGeometry} from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import {LineMaterial} from 'three/examples/jsm/lines/LineMaterial.js';
import type {StageComponentProps} from '../../Stage';
import {
  HullDebug,
  Scene3D,
  Shell,
  TOKENS,
  clamp01,
  clampOpt,
  easeInOutSin,
  easeOut,
  fmtNum,
  hash,
  headOf,
  layoutShape,
  mixHex,
  orbitCamera,
  placeClear,
  plateStyle,
  pxPerUnit,
  pxToWorld,
  useCamera,
  useGlowTexture,
} from './kit';

const FOV = 24;
const CAM_DIST = 30;
const MAX_NODES = 40;

// orbit rings (radius relative to the outermost = 1): tilt X / Z (deg), spin direction.
// Mostly flat ellipses round the head (they pass behind it) + one steep ring over the top.
const RINGS = [
  {r: 0.8, tx: 74, tz: 10, dir: 1},
  {r: 0.92, tx: -66, tz: -18, dir: -1},
  {r: 1.0, tx: 78, tz: 24, dir: 1},
  {r: 0.86, tx: 24, tz: 36, dir: -1},
];
const GOLDEN = 2.399963;

function ringPos(k: number, f: number, R: number): THREE.Vector3 {
  const ring = RINGS[k % RINGS.length];
  const phase = k * GOLDEN + hash(k, 1) * 0.6;
  const w = ring.dir * (0.026 / Math.sqrt(ring.r));
  const th = phase + w * f;
  const v = new THREE.Vector3(R * ring.r * Math.cos(th), 0, R * ring.r * Math.sin(th));
  v.applyEuler(new THREE.Euler((ring.tx * Math.PI) / 180, 0, (ring.tz * Math.PI) / 180));
  return v;
}

/** frame each node appears: k < from right away, the rest on a geometric curve over [a, b] */
function spawnFrames(from: number, to: number, a: number, b: number): number[] {
  return Array.from({length: to}, (_, k) => {
    if (k < from) return k * 3;
    if (to <= from) return a;
    const p = Math.log((k + 1) / from) / Math.log(to / from);
    return Math.round(a + clamp01(p) * (b - a));
  });
}

type NodeS = {k: number; spawn: number; pos: THREE.Vector3; born: number; alive: boolean};

function nodesAt(spawns: number[], from: number, f: number, R: number): NodeS[] {
  return spawns.map((sp, k) => {
    const own = ringPos(k, f, R);
    const born = f - sp;
    let pos = own;
    if (k >= from && born < 12 && k > 0) {
      const parent = Math.floor(hash(k, 11) * k);
      pos = ringPos(parent, f, R).lerp(own, easeOut(clamp01(born / 12)));
    }
    return {k, spawn: sp, pos, born, alive: born >= 0};
  });
}

const Node: React.FC<{n: NodeS; accent: string; R: number; glow: THREE.Texture}> = ({n, accent, R, glow}) => {
  const {fps} = useVideoConfig();
  const s = spring({frame: n.born, fps, config: {damping: 11, stiffness: 190, mass: 0.7}});
  const r = R * (0.075 + hash(n.k, 21) * 0.03);
  // far side of the orbit (behind the head plane) is dimmer and smaller
  const depth = interpolate(n.pos.z, [-R, R], [0.55, 1.15], clampOpt);
  const fresh = clamp01(1 - n.born / 26);
  const coreCol = new THREE.Color(mixHex(accent, '#ffffff', 0.22 + 0.45 * fresh)).multiplyScalar(Math.min(1, depth));
  const flash = clamp01(1 - n.born / 14);
  const hasRing = hash(n.k, 22) > 0.55;
  if (!n.alive) return null;
  return (
    <group position={n.pos} scale={s}>
      <mesh>
        <sphereGeometry args={[r, 28, 28]} />
        <meshStandardMaterial color={coreCol} emissive={coreCol} emissiveIntensity={0.6 * Math.min(1, depth) + 0.5 * fresh} roughness={0.25} metalness={0.2} envMapIntensity={1.4} />
      </mesh>
      <sprite scale={[r * 8, r * 8, 1]}>
        <spriteMaterial map={glow} color={accent} transparent opacity={0.6 * depth + 0.3 * fresh} blending={THREE.AdditiveBlending} depthWrite={false} />
      </sprite>
      {flash > 0 ? (
        <sprite scale={[r * (6 + (1 - flash) * 22), r * (6 + (1 - flash) * 22), 1]}>
          <spriteMaterial map={glow} color="#ffffff" transparent opacity={0.55 * flash * flash} blending={THREE.AdditiveBlending} depthWrite={false} />
        </sprite>
      ) : null}
      {hasRing ? (
        <mesh rotation={[1.1 + hash(n.k, 23), hash(n.k, 24) * 2, 0]}>
          <torusGeometry args={[r * 2.1, r * 0.05, 8, 48]} />
          <meshBasicMaterial color={accent} transparent opacity={0.7 * depth} toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  );
};

const Links: React.FC<{nodes: NodeS[]; accent: string; w: number; h: number; f: number; R: number}> = ({nodes, accent, w, h, f, R}) => {
  const mat = useMemo(() => new LineMaterial({linewidth: 2.6, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}), []);
  mat.resolution.set(w, h);
  const line = useMemo(() => new LineSegments2(new LineSegmentsGeometry(), mat), [mat]);
  useEffect(
    () => () => {
      line.geometry.dispose();
      mat.dispose();
    },
    [line, mat],
  );
  const pos: number[] = [];
  const col: number[] = [];
  const base = new THREE.Color(mixHex(accent, '#ffffff', 0.25));
  const push = (a: NodeS, b: NodeS, fade: number) => {
    if (fade <= 0.001) return;
    pos.push(a.pos.x, a.pos.y, a.pos.z, b.pos.x, b.pos.y, b.pos.z);
    const c = 0.5 * fade * clamp01(1.3 - a.pos.distanceTo(b.pos) / (R * 1.8));
    col.push(base.r * c, base.g * c, base.b * c, base.r * c, base.g * c, base.b * c);
  };
  for (const n of nodes) {
    if (n.k === 0 || !n.alive) continue;
    const pA = n.k >= RINGS.length ? n.k - RINGS.length : Math.floor(hash(n.k, 11) * n.k);
    push(n, nodes[pA], clamp01((f - n.spawn) / 10));
    if (n.k >= 2 && hash(n.k, 13) > 0.45) push(n, nodes[n.k - 1], clamp01((f - n.spawn - 4) / 10));
  }
  line.geometry.dispose();
  const g = new LineSegmentsGeometry();
  if (pos.length) {
    g.setPositions(pos);
    g.setColors(col);
  }
  line.geometry = g;
  line.visible = pos.length > 0;
  line.frustumCulled = false;
  return <primitive object={line} />;
};

const Ring: React.FC<{i: number; born: number; accent: string; R: number}> = ({i, born, accent, R}) => {
  const ring = RINGS[i];
  const a = clamp01(born / 14);
  return (
    <mesh rotation={[(ring.tx * Math.PI) / 180, 0, (ring.tz * Math.PI) / 180]} scale={easeOut(a)} visible={a > 0}>
      <torusGeometry args={[R * ring.r, R * 0.005, 6, 200]} />
      <meshBasicMaterial color={mixHex(accent, '#c9ced8', 0.45)} transparent opacity={0.5 * a} toneMapped={false} depthWrite={false} />
    </mesh>
  );
};

export const Nodes: React.FC<StageComponentProps> = ({total, cueFrame, region, accent, props, person}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const from = Math.max(1, Math.min(MAX_NODES, Math.round(props.from ?? 1)));
  const to = Math.max(from, Math.min(MAX_NODES, Math.round(props.to ?? 12)));
  const gs = props.growStart == null ? 10 : cueFrame(props.growStart);
  const ge = props.growEnd == null ? gs + 60 : Math.max(gs + 1, cueFrame(props.growEnd));
  const {w: W, h: H} = region;

  const cam = useCamera(W, H, FOV);
  orbitCamera(cam, [0, 0, 0], CAM_DIST, 0, 0);
  const k = pxPerUnit(FOV, H, CAM_DIST);
  const glow = useGlowTexture();

  // ---- layout against the whole-item silhouette
  const shape = layoutShape(person);
  const head = useMemo(() => headOf(shape, W, H), [W, H, person?.hull]); // eslint-disable-line react-hooks/exhaustive-deps
  // outer ring clears the head sideways, but stays inside the frame
  const Rpx = Math.max(220, Math.min(head.halfW * 1.3, Math.min(head.cx, W - head.cx) - 40));
  const R = Rpx / k;
  const centre = pxToWorld(cam, head.cx, head.cy, W, H, 0);
  // slow wobble of the whole system: the rings read as 3D, not as flat ellipses
  const yaw = interpolate(f, [0, total], [-0.35, 0.35], {...clampOpt, easing: easeInOutSin});
  const tilt = 0.12 * Math.sin((f / fps) * 0.9);

  const spawns = useMemo(() => spawnFrames(from, to, gs, ge), [from, to, gs, ge]);
  const nodes = nodesAt(spawns, from, f, R);
  const count = Math.max(from, nodes.filter((n) => n.alive).length);
  const ringBorn = RINGS.map((_, i) => {
    const first = nodes.find((n) => n.k % RINGS.length === i);
    return first ? f - first.spawn : -1;
  });

  const label: string | undefined = props.label;
  const cA = spring({frame: f - 2, fps, config: {damping: 18, stiffness: 150}});
  const lastSpawn = Math.max(...spawns.filter((s) => s <= f), 0);
  const kick = spring({frame: f - lastSpawn, fps, config: {damping: 9, stiffness: 240, mass: 0.6}});

  // ---- plates: free top corners (slid down/in only if the silhouette reaches them)
  const plateW = 372;
  const plateH = 200;
  const corner = (side: 'left' | 'right') =>
    placeClear(
      shape,
      Array.from({length: 12}, (_, i) => ({x: side === 'left' ? 24 : W - 24 - plateW, y: 24 + i * 20, w: plateW, h: plateH})),
      W,
      H,
    );
  const leftBox = useMemo(() => corner('left'), [W, H, person?.hull]); // eslint-disable-line react-hooks/exhaustive-deps
  const rightBox = useMemo(() => corner('right'), [W, H, person?.hull]); // eslint-disable-line react-hooks/exhaustive-deps

  // meter — steps with the node count (same spawn curve over the meter's own window)
  const m = props.meter as
    | {label?: string; fromValue: number; toValue: number; at?: number; endAt?: number; prefix?: string; suffix?: string; decimals?: number}
    | undefined;
  const mA = m?.at == null ? gs : cueFrame(m.at);
  const mE = m?.endAt == null ? ge : Math.max(mA + 1, cueFrame(m.endAt));
  const mSpawns = useMemo(() => spawnFrames(from, to, mA, mE), [from, to, mA, mE]);
  let meterEl: React.ReactNode = null;
  if (m) {
    const mCount = Math.max(from, mSpawns.filter((s) => f >= s).length);
    const p = to > from ? (mCount - from) / (to - from) : clamp01((f - mA) / (mE - mA));
    const v = m.fromValue + (m.toValue - m.fromValue) * p;
    const dec = m.decimals ?? (Number.isInteger(m.fromValue) && Number.isInteger(m.toValue) ? 0 : 2);
    // the bar glides into each step AFTER the number changed; the number never tweens
    const sLast = Math.max(0, ...mSpawns.filter((s) => s <= f));
    const prevCount = Math.max(from, mSpawns.filter((s) => s <= sLast - 1).length);
    const pPrev = to > from ? (prevCount - from) / (to - from) : p;
    const fill = pPrev + (p - pPrev) * easeOut(clamp01((f - sLast) / 6));
    const barColor = mixHex(TOKENS.ok, accent, clamp01((fill - 0.15) / 0.6));
    const a = spring({frame: f - 6, fps, config: {damping: 18, stiffness: 140}});
    meterEl = (
      <div
        style={{
          position: 'absolute',
          left: rightBox.x,
          top: rightBox.y,
          width: plateW,
          boxSizing: 'border-box',
          ...plateStyle,
          padding: '10px 26px 18px',
          opacity: Math.min(1, a * 1.3),
          transform: `translateY(${(1 - Math.min(1, a)) * -20}px)`,
          color: TOKENS.text,
          textAlign: 'right',
        }}
      >
        <div style={{fontWeight: 600, fontSize: 34, lineHeight: 1.15, color: TOKENS.muted, textTransform: 'uppercase', letterSpacing: '0.06em'}}>{m.label ?? ''}</div>
        <div style={{fontWeight: 900, fontSize: 84, lineHeight: 1.08, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', transform: `scale(${1 + 0.1 * (1 - kick) * (p > 0 ? 1 : 0)})`, transformOrigin: '100% 60%'}}>
          {m.prefix ?? ''}
          {fmtNum(v, dec)}
          {m.suffix ?? ''}
        </div>
        <div style={{height: 14, borderRadius: 7, background: TOKENS.border, overflow: 'hidden', marginTop: 8}}>
          <div style={{height: '100%', width: `${clamp01(fill) * 100}%`, background: barColor, borderRadius: 7}} />
        </div>
      </div>
    );
  }

  return (
    <Shell region={region} total={total}>
      <Scene3D w={W} h={H} cam={cam} shadows={false} env={0.8}>
        <hemisphereLight args={['#dfe6f2', '#12141a', 0.6]} />
        <directionalLight position={[-4, 6, 8]} intensity={2.2} />
        <directionalLight position={[5, -2, -6]} intensity={1.6} color="#ffd9bd" />
        <group position={centre}>
          {/* halo behind the head */}
          <sprite position={[0, 0, -R * 0.4]} scale={[R * (2.6 + (count / to) * 0.6), R * (2.6 + (count / to) * 0.6), 1]}>
            <spriteMaterial map={glow} color={accent} transparent opacity={(0.32 + 0.2 * (count / to)) * clamp01(f / 10)} blending={THREE.AdditiveBlending} depthWrite={false} />
          </sprite>
          <group rotation={[tilt, yaw, 0]}>
            {RINGS.map((_, i) => (
              <Ring key={i} i={i} born={ringBorn[i]} accent={accent} R={R} />
            ))}
            <Links nodes={nodes} accent={accent} w={W} h={H} f={f} R={R} />
            {nodes.map((n) => (
              <Node key={n.k} n={n} accent={accent} R={R} glow={glow} />
            ))}
          </group>
        </group>
      </Scene3D>

      <div
        style={{
          position: 'absolute',
          left: leftBox.x,
          top: leftBox.y,
          ...plateStyle,
          padding: '4px 28px 14px',
          minWidth: 230,
          opacity: Math.min(1, cA * 1.3),
          transform: `translateY(${(1 - Math.min(1, cA)) * -20}px)`,
          color: TOKENS.text,
        }}
      >
        <div style={{fontWeight: 900, fontSize: 112, lineHeight: 1.04, transform: `scale(${1 + 0.12 * (1 - kick)})`, transformOrigin: '0% 60%', fontVariantNumeric: 'tabular-nums'}}>{count}</div>
        {label ? <div style={{fontWeight: 600, fontSize: 38, lineHeight: 1.1, color: '#d5d9e2'}}>{label}</div> : null}
      </div>
      {meterEl}
      {props.debug ? <HullDebug s={shape} boxes={[leftBox, rightBox, {x: head.cx - Rpx, y: head.cy - Rpx, w: Rpx * 2, h: Rpx * 2}]} /> : null}
    </Shell>
  );
};
