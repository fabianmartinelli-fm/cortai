/**
 * "nodes" — agents/systems as glowing nodes orbiting a centre (the speaker's
 * head when the item is depth:"behind"). The count multiplies geometrically
 * between growStart and growEnd; new nodes bud off an existing one.
 *
 * props: {from: number = 1, to: number = 12, growStart: number, growEnd: number, label?: string,
 *         meter?: {label: string, fromValue: number, toValue: number, at: number, endAt: number,
 *                  prefix?: string, suffix?: string, decimals?: number}}
 * growStart/growEnd/meter.at/meter.endAt are absolute seconds.
 */
import React, {useEffect, useMemo} from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {LineSegments2} from 'three/examples/jsm/lines/LineSegments2.js';
import {LineSegmentsGeometry} from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import {LineMaterial} from 'three/examples/jsm/lines/LineMaterial.js';
import type {StageComponentProps} from '../../Stage';
import {
  Scene3D,
  Shell,
  TOKENS,
  V3,
  clamp01,
  clampOpt,
  easeInOutSin,
  easeOut,
  fitDistance,
  fmtNum,
  hash,
  mixHex,
  orbitCamera,
  plateStyle,
  useCamera,
  useGlowTexture,
} from './kit';

const FOV = 30;
const MAX_NODES = 40;

// orbit rings: radius, tilt X / Z (deg), spin direction
const RINGS = [
  {r: 2.5, tx: 64, tz: 8, dir: 1},
  {r: 3.3, tx: -50, tz: -22, dir: -1},
  {r: 3.9, tx: 70, tz: 30, dir: 1},
  {r: 2.9, tx: 22, tz: 42, dir: -1},
];
const GOLDEN = 2.399963;

function ringPos(k: number, f: number): THREE.Vector3 {
  const ring = RINGS[k % RINGS.length];
  const phase = k * GOLDEN + hash(k, 1) * 0.6;
  const w = ring.dir * (0.024 / Math.sqrt(ring.r / 2.5));
  const th = phase + w * f;
  const v = new THREE.Vector3(ring.r * Math.cos(th), 0, ring.r * Math.sin(th));
  v.applyEuler(new THREE.Euler((ring.tx * Math.PI) / 180, 0, (ring.tz * Math.PI) / 180));
  return v;
}

type NodeS = {k: number; spawn: number; pos: THREE.Vector3; born: number; alive: boolean};

function useNodes(from: number, to: number, gs: number, ge: number, f: number): NodeS[] {
  const spawns = useMemo(() => {
    const a: number[] = [];
    for (let k = 0; k < to; k++) {
      if (k < from) a.push(4 + k * 3);
      else if (to <= from) a.push(gs);
      else {
        const p = Math.log((k + 1) / Math.max(1, from)) / Math.log(to / Math.max(1, from));
        a.push(gs + clamp01(p) * (ge - gs));
      }
    }
    return a;
  }, [from, to, gs, ge]);
  const out: NodeS[] = [];
  for (let k = 0; k < to; k++) {
    const own = ringPos(k, f);
    const born = f - spawns[k];
    let pos = own;
    if (k >= from && born < 12 && k > 0) {
      const parent = Math.floor(hash(k, 11) * k);
      const pp = ringPos(parent, f);
      const u = easeOut(clamp01(born / 12));
      pos = pp.clone().lerp(own, u);
    }
    out.push({k, spawn: spawns[k], pos, born, alive: born >= 0});
  }
  return out;
}

const Node: React.FC<{n: NodeS; accent: string; camDist: number; camPos: THREE.Vector3; glow: THREE.Texture}> = ({n, accent, camDist, camPos, glow}) => {
  const {fps} = useVideoConfig();
  const s = spring({frame: n.born, fps, config: {damping: 11, stiffness: 190, mass: 0.7}});
  const r = 0.25 + hash(n.k, 21) * 0.1;
  const depth = interpolate(n.pos.distanceTo(camPos), [camDist - 5, camDist + 5], [1.15, 0.5], clampOpt);
  const fresh = clamp01(1 - n.born / 26);
  const coreCol = new THREE.Color(mixHex(accent, '#ffffff', 0.5 + 0.3 * fresh)).multiplyScalar(Math.min(1, depth));
  const flash = clamp01(1 - n.born / 14);
  const hasRing = hash(n.k, 22) > 0.55;
  if (!n.alive) return null;
  return (
    <group position={n.pos} scale={s}>
      <mesh>
        <sphereGeometry args={[r, 24, 24]} />
        <meshStandardMaterial color={coreCol} emissive={coreCol} emissiveIntensity={0.55 * Math.min(1, depth) + 0.5 * fresh} roughness={0.28} metalness={0.15} envMapIntensity={1.4} />
      </mesh>
      <sprite scale={[r * 8.5, r * 8.5, 1]}>
        <spriteMaterial map={glow} color={accent} transparent opacity={0.55 * depth + 0.3 * fresh} blending={THREE.AdditiveBlending} depthWrite={false} />
      </sprite>
      {flash > 0 ? (
        <sprite scale={[r * (6 + (1 - flash) * 22), r * (6 + (1 - flash) * 22), 1]}>
          <spriteMaterial map={glow} color="#ffffff" transparent opacity={0.5 * flash * flash} blending={THREE.AdditiveBlending} depthWrite={false} />
        </sprite>
      ) : null}
      {hasRing ? (
        <mesh rotation={[1.1 + hash(n.k, 23), hash(n.k, 24) * 2, 0]}>
          <torusGeometry args={[r * 2.1, 0.013, 8, 48]} />
          <meshBasicMaterial color={accent} transparent opacity={0.65 * depth} toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  );
};

const Links: React.FC<{nodes: NodeS[]; from: number; accent: string; w: number; h: number; f: number}> = ({nodes, accent, w, h, f}) => {
  const mat = useMemo(() => {
    const m = new LineMaterial({linewidth: 2.4, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending});
    return m;
  }, []);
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
    const c = 0.42 * fade * clamp01(1.25 - a.pos.distanceTo(b.pos) / 8);
    col.push(base.r * c, base.g * c, base.b * c, base.r * c, base.g * c, base.b * c);
  };
  for (const n of nodes) {
    if (n.k === 0 || !n.alive) continue;
    // same-ring chord when there is one, else the budding parent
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

const Ring: React.FC<{i: number; born: number; accent: string}> = ({i, born, accent}) => {
  const ring = RINGS[i];
  const a = clamp01(born / 14);
  return (
    <mesh rotation={[(ring.tx * Math.PI) / 180, 0, (ring.tz * Math.PI) / 180]} scale={easeOut(a)} visible={a > 0}>
      <torusGeometry args={[ring.r, 0.011, 6, 160]} />
      <meshBasicMaterial color={mixHex(accent, '#9aa0ad', 0.5)} transparent opacity={0.22 * a} toneMapped={false} depthWrite={false} />
    </mesh>
  );
};

export const Nodes: React.FC<StageComponentProps> = ({total, cueFrame, region, accent, props}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const from = Math.max(1, Math.min(MAX_NODES, Math.round(props.from ?? 1)));
  const to = Math.max(from, Math.min(MAX_NODES, Math.round(props.to ?? 12)));
  const gs = props.growStart == null ? 10 : cueFrame(props.growStart);
  const ge = props.growEnd == null ? gs + 60 : Math.max(gs + 1, cueFrame(props.growEnd));
  const {w, h} = region;

  const cam = useCamera(w, h, FOV);
  const dist = fitDistance(FOV, w / h, 11.6);
  const yaw = interpolate(f, [0, total], [-9, 9], {...clampOpt, easing: easeInOutSin});
  orbitCamera(cam, [0, 0, 0] as V3, dist, yaw, 12);
  const glow = useGlowTexture();

  const nodes = useNodes(from, to, gs, ge, f);
  const count = nodes.filter((n) => n.alive).length;
  const ringBorn = RINGS.map((_, i) => {
    const first = nodes.find((n) => n.k % RINGS.length === i);
    return first ? f - first.spawn : -1;
  });

  const label: string | undefined = props.label;
  const cA = spring({frame: f - 2, fps, config: {damping: 18, stiffness: 150}});
  const kick = spring({frame: f - (nodes.filter((n) => n.alive).slice(-1)[0]?.spawn ?? 0), fps, config: {damping: 9, stiffness: 240, mass: 0.6}});

  // meter
  const m = props.meter as
    | {label?: string; fromValue: number; toValue: number; at?: number; endAt?: number; prefix?: string; suffix?: string; decimals?: number}
    | undefined;
  let meterEl: React.ReactNode = null;
  if (m) {
    const mA = m.at == null ? gs : cueFrame(m.at);
    const mE = m.endAt == null ? ge : Math.max(mA + 1, cueFrame(m.endAt));
    // same geometric curve as the node count, over the meter's own window
    const t = clamp01((f - mA) / (mE - mA));
    const p = to > from ? (from * Math.pow(to / from, t) - from) / (to - from) : t;
    const v = m.fromValue + (m.toValue - m.fromValue) * p;
    const dec = m.decimals ?? (Number.isInteger(m.fromValue) && Number.isInteger(m.toValue) ? 0 : 2);
    const lo = Math.min(m.fromValue, m.toValue);
    const hi = Math.max(m.fromValue, m.toValue);
    const fill = hi === lo ? p : (v - lo) / (hi - lo);
    const barColor = mixHex(TOKENS.ok, accent, clamp01((fill - 0.15) / 0.6));
    const a = spring({frame: f - 6, fps, config: {damping: 18, stiffness: 140}});
    meterEl = (
      <div
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          width: 372,
          ...plateStyle,
          padding: '10px 26px 18px',
          opacity: Math.min(1, a * 1.3),
          transform: `translateY(${(1 - Math.min(1, a)) * -20}px)`,
          color: TOKENS.text,
        }}
      >
        <div style={{fontWeight: 600, fontSize: 36, lineHeight: 1.15, color: TOKENS.muted, textTransform: 'uppercase', letterSpacing: '0.06em'}}>{m.label ?? ''}</div>
        <div style={{fontWeight: 900, fontSize: 70, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap'}}>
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
      <Scene3D w={w} h={h} cam={cam} shadows={false} env={0.8}>
        <hemisphereLight args={['#dfe6f2', '#12141a', 0.6]} />
        <directionalLight position={[-4, 6, 8]} intensity={2.2} />
        <directionalLight position={[5, -2, -6]} intensity={1.6} color="#ffd9bd" />
        {/* aura behind the head */}
        <sprite scale={[6.4 + count * 0.08, 6.4 + count * 0.08, 1]}>
          <spriteMaterial map={glow} color={accent} transparent opacity={0.16 + 0.1 * (count / to)} blending={THREE.AdditiveBlending} depthWrite={false} />
        </sprite>
        {RINGS.map((_, i) => (
          <Ring key={i} i={i} born={ringBorn[i]} accent={accent} />
        ))}
        <Links nodes={nodes} from={from} accent={accent} w={w} h={h} f={f} />
        {nodes.map((n) => (
          <Node key={n.k} n={n} accent={accent} camDist={dist} camPos={cam.position} glow={glow} />
        ))}
      </Scene3D>

      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          ...plateStyle,
          padding: '6px 28px 12px',
          minWidth: 230,
          opacity: Math.min(1, cA * 1.3),
          transform: `translateY(${(1 - Math.min(1, cA)) * -20}px)`,
          color: TOKENS.text,
        }}
      >
        <div style={{fontWeight: 900, fontSize: 112, lineHeight: 1.04, transform: `scale(${1 + 0.12 * (1 - kick)})`, transformOrigin: '0% 60%', fontVariantNumeric: 'tabular-nums'}}>
          {count}
        </div>
        {label ? <div style={{fontWeight: 600, fontSize: 38, lineHeight: 1.1, color: '#d5d9e2'}}>{label}</div> : null}
      </div>
      {meterEl}
    </Shell>
  );
};
