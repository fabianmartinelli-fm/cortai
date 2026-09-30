/**
 * "coins" — a tower of glossy tokens rising BEHIND the speaker's shoulder while a big
 * counter counts up; the price arrives as an accent pill inside the counter plate.
 *
 * props: {count?: number = 12, counterFrom?: number = 0, counterTo: number, counterAt: number,
 *         counterLabel?: string, priceLabel?: string, priceAt?: number, side?: "left"|"right", debug?}
 * `counterAt`/`priceAt` = absolute seconds. Tokens start dropping at the item start and the
 * last one lands as the counter finishes. Sensible up to ~28 tokens.
 *
 * Behind-aware layout (depth "behind"): the tower stands on the side of the speaker with
 * more free room, its base hidden behind the shoulder and ~30% of its width passing behind
 * the head — the depth cue. The counter plate sits in the free band above the head, on the
 * other side, sized to that band. No silhouette → tower left, plate top-right.
 */
import React, {useMemo} from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import type {StageComponentProps} from '../../Stage';
import {
  HullDebug,
  Scene3D,
  Shell,
  TOKENS,
  clamp01,
  clampOpt,
  easeOut,
  fmtInt,
  hash,
  headOf,
  hiddenFrom,
  layoutShape,
  mixHex,
  orbitCamera,
  plateStyle,
  pxPerUnit,
  pxToWorld,
  readableOn,
  sideRoom,
  useCamera,
  useGlowTexture,
} from './kit';

const FOV = 20;
const CAM_DIST = 30;
const ELEV = 14;
const FALL = 13; // frames
const COUNT_FRAMES = 52;

/** beveled token: rim ridge, recessed face, raised centre disc */
function coinGeometry(R: number, T: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const h = T / 2;
  const b = Math.min(T * 0.42, R * 0.1); // edge radius
  pts.push(new THREE.Vector2(0.0, -h));
  pts.push(new THREE.Vector2(R - b, -h));
  for (let i = 1; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    pts.push(new THREE.Vector2(R - b + Math.sin(a) * b, -h + b - Math.cos(a) * b));
  }
  for (let i = 1; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    pts.push(new THREE.Vector2(R - b + Math.cos(a) * b, h - b + Math.sin(a) * b));
  }
  const rim = R * 0.86;
  const d = Math.min(T * 0.2, R * 0.05);
  pts.push(new THREE.Vector2(rim + R * 0.015, h));
  pts.push(new THREE.Vector2(rim, h - d * 0.3));
  pts.push(new THREE.Vector2(rim - R * 0.02, h - d));
  pts.push(new THREE.Vector2(R * 0.5, h - d));
  pts.push(new THREE.Vector2(R * 0.46, h - d * 0.6));
  pts.push(new THREE.Vector2(R * 0.4, h - d * 0.5));
  pts.push(new THREE.Vector2(0.0, h - d * 0.5));
  return new THREE.LatheGeometry(pts, 72);
}

type CoinP = {y: number; op: number; rx: number; rz: number; ry: number};

function coinState(i: number, f: number, dropF: number, T: number, dropH: number): CoinP {
  const yl = i * T * 0.96 + T / 2;
  const tf = f - dropF;
  const finalTiltX = (hash(i, 5) - 0.5) * 0.04;
  const finalTiltZ = (hash(i, 6) - 0.5) * 0.04;
  const finalRy = hash(i, 7) * Math.PI * 2;
  if (tf < 0) return {y: yl + dropH, op: 0, rx: 0, rz: 0, ry: 0};
  if (tf <= FALL) {
    const u = tf / FALL;
    const spin = 1 - Math.pow(u, 0.55);
    const startTilt = (hash(i, 8) > 0.5 ? 1 : -1) * (0.6 + hash(i, 9) * 0.6);
    return {
      y: yl + dropH * (1 - u * u), // gravity
      op: Math.min(1, tf / 3),
      rx: finalTiltX + startTilt * spin,
      rz: finalTiltZ + startTilt * 0.6 * spin,
      ry: finalRy + spin * 4.2,
    };
  }
  const b = tf - FALL;
  let y = yl;
  if (b < 8) {
    const u = b / 8;
    y += T * 1.1 * 4 * u * (1 - u);
  } else if (b < 13) {
    const u = (b - 8) / 5;
    y += T * 0.3 * 4 * u * (1 - u);
  }
  return {y, op: 1, rx: finalTiltX, rz: finalTiltZ, ry: finalRy};
}

const Coin: React.FC<{i: number; geo: THREE.BufferGeometry; T: number; dropF: number; dropH: number; accent: string; f: number}> = ({i, geo, T, dropF, dropH, accent, f}) => {
  const p = coinState(i, f, dropF, T, dropH);
  const color = useMemo(() => mixHex(accent, '#ffe7cf', 0.1 + hash(i, 2) * 0.22), [accent, i]);
  const jx = (hash(i, 3) - 0.5) * T * 0.35;
  const jz = (hash(i, 4) - 0.5) * T * 0.35;
  return (
    <mesh geometry={geo} position={[jx, p.y, jz]} rotation={[p.rx, p.ry, p.rz]} visible={p.op > 0.001}>
      <meshPhysicalMaterial color={color} metalness={1} roughness={0.2} clearcoat={0.7} clearcoatRoughness={0.12} envMapIntensity={2} transparent={p.op < 1} opacity={p.op} />
    </mesh>
  );
};

export const Coins: React.FC<StageComponentProps> = ({total, cueFrame, region, accent, props, person}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const count = Math.max(1, Math.min(40, Math.round(props.count ?? 12)));
  const from: number = props.counterFrom ?? 0;
  const to: number = props.counterTo ?? 0;
  const cA = props.counterAt == null ? 12 : cueFrame(props.counterAt);
  const pA = props.priceAt == null ? null : cueFrame(props.priceAt);
  const {w: W, h: H} = region;
  const label: string = props.counterLabel ?? '';
  const price: string | undefined = props.priceLabel;

  const cam = useCamera(W, H, FOV);
  orbitCamera(cam, [0, 0, 0], CAM_DIST, 0, ELEV);
  const k = pxPerUnit(FOV, H, CAM_DIST);

  // ---- layout, solved once against the whole-item silhouette
  const shape = layoutShape(person);
  const L = useMemo(() => {
    const head = headOf(shape, W, H);
    const room = sideRoom(shape, head.top + 80, head.top + 560, W);
    const side: 'left' | 'right' = props.side ?? (shape ? (room.left >= room.right ? 'left' : 'right') : 'left');
    const rw = shape ? room[side] : W * 0.28;
    const D = Math.max(240, Math.min(400, rw * 1.45));
    // ~30% of the tower passes behind the head/shoulder
    const off = Math.max(D / 2 + 14, rw + D * 0.4 - D / 2);
    const cx = side === 'left' ? off : W - off;
    const hid = hiddenFrom(shape, cx - D * 0.4, cx + D * 0.4, head.top + 200);
    const base = hid == null ? H * 0.9 : Math.min(H + D * 0.1, hid + D * 0.28);
    const stackPx = Math.max(D * 0.6, base - (head.top + 70));
    const Tpx = Math.max(D * 0.09, Math.min(D * 0.2, stackPx / (count * 0.96)));
    const topPx = base - count * Tpx * 0.96;
    // counter plate: the free band above the head, on the far side of the tower
    const bandH = Math.max(200, Math.min(330, head.top - 36));
    const towerEdge = side === 'left' ? cx + D / 2 : W - (cx - D / 2);
    return {side, D, cx, base, Tpx, topPx, bandH, towerEdge, head};
  }, [W, H, count, props.side, person?.hull]); // eslint-disable-line react-hooks/exhaustive-deps

  const R = L.D / 2 / k;
  const T = L.Tpx / k;
  const geo = useMemo(() => coinGeometry(R, T), [R, T]);
  const glow = useGlowTexture();
  const basePt = pxToWorld(cam, L.cx, L.base, W, H, 0);
  const dropH = pxToWorld(cam, L.cx, -L.D * 0.6, W, H, 0)[1] - basePt[1];

  // tokens: first ones fall straight away, the last lands as the counter completes
  const s0 = 3;
  const sEnd = Math.max(s0 + count * 2, cA + COUNT_FRAMES - FALL);
  const dropAt = (i: number) => s0 + (sEnd - s0) * Math.pow(count > 1 ? i / (count - 1) : 0, 0.85);
  const landed = Array.from({length: count}, (_, i) => f >= dropAt(i) + FALL).filter(Boolean).length;

  const prog = interpolate(f, [cA, cA + COUNT_FRAMES], [0, 1], {...clampOpt, easing: easeOut});
  const value = from + (to - from) * prog;
  const appear = spring({frame: f - (cA - 8), fps, config: {damping: 18, stiffness: 150}});
  const pulse = pA == null ? 0 : spring({frame: f - pA, fps, config: {damping: 13, stiffness: 170, mass: 0.8}});
  const doneKick = spring({frame: f - (cA + COUNT_FRAMES), fps, config: {damping: 10, stiffness: 220, mass: 0.6}});

  // plate type scale from the band it has to fit
  const labelH = label ? 44 : 0;
  const pillH = price ? 70 : 0;
  const maxNum = Math.floor((W - L.towerEdge - 24 - 24 - 72) / (fmtInt(to).length * 0.6));
  const N = Math.max(72, Math.min(128, maxNum, Math.floor((L.bandH - labelH - pillH - 34) / 1.08)));
  const innerW = Math.max(N * fmtInt(to).length * 0.6, 300);
  const pillFont = price ? Math.max(34, Math.min(50, Math.floor((innerW - 40) / (price.length * 0.58)))) : 0;
  const pillIn = clamp01(pulse);

  return (
    <Shell region={region} total={total}>
      <Scene3D w={W} h={H} cam={cam} env={0.9} shadows={false}>
        <hemisphereLight args={['#e9eef8', '#0e1014', 0.5]} />
        <directionalLight position={[L.side === 'left' ? 6 : -6, 10, 12]} intensity={2.6} />
        <directionalLight position={[L.side === 'left' ? -8 : 8, 5, -8]} intensity={3.4} color="#dbe6ff" />
        <directionalLight position={[0, -4, 6]} intensity={0.8} color="#ffd9bd" />
        {/* accent bloom behind the tower: separates metal from the room */}
        <sprite position={[basePt[0], basePt[1] + ((L.base - L.topPx) / k) * 0.55, -3]} scale={[(L.D * 2.4) / k, ((L.base - L.topPx) * 1.5 + L.D) / k, 1]}>
          <spriteMaterial map={glow} color={accent} transparent opacity={0.22 * clamp01(landed / 3) + 0.2 * pulse * (1 - clamp01((f - (pA ?? 0) - 20) / 20))} blending={THREE.AdditiveBlending} depthWrite={false} />
        </sprite>
        <group position={basePt} rotation={[0, f * 0.004 + 0.4, 0]}>
          {Array.from({length: count}, (_, i) => (
            <Coin key={i} i={i} geo={geo} T={T} f={f} accent={accent} dropF={dropAt(i)} dropH={dropH} />
          ))}
        </group>
      </Scene3D>

      {/* counter plate — free band above the head, far side of the tower */}
      <div
        style={{
          position: 'absolute',
          top: 24,
          ...(L.side === 'left' ? {right: 24} : {left: 24}),
          opacity: Math.min(1, appear * 1.3),
          transform: `translateY(${(1 - Math.min(1, appear)) * -24}px) scale(${1 + 0.03 * doneKick})`,
          transformOrigin: L.side === 'left' ? '100% 0%' : '0% 0%',
          ...plateStyle,
          borderRadius: 30,
          padding: '4px 36px 18px',
          color: TOKENS.text,
          textAlign: L.side === 'left' ? 'right' : 'left',
        }}
      >
        <div style={{fontWeight: 900, fontSize: N, lineHeight: 1.08, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', minWidth: innerW}}>{fmtInt(value)}</div>
        {label ? <div style={{fontWeight: 600, fontSize: 40, lineHeight: 1.15, color: '#d5d9e2', whiteSpace: 'nowrap'}}>{label}</div> : null}
        <div style={{height: 7, borderRadius: 4, background: TOKENS.border, overflow: 'hidden', marginTop: 12 * (1 - pillIn), opacity: 1 - pillIn, maxHeight: 7 * (1 - pillIn)}}>
          <div style={{height: '100%', width: `${prog * 100}%`, background: accent, borderRadius: 4}} />
        </div>
        {price && pA != null && f >= pA ? (
          <div style={{height: pillH * pillIn, overflow: 'visible', display: 'flex', alignItems: 'flex-end', justifyContent: L.side === 'left' ? 'flex-end' : 'flex-start'}}>
            <div
              style={{
                transform: `scale(${0.6 + 0.4 * pulse})`,
                transformOrigin: L.side === 'left' ? '100% 100%' : '0% 100%',
                opacity: Math.min(1, pulse * 2),
                background: accent,
                color: readableOn(accent),
                border: `2px solid ${mixHex(accent, '#ffffff', 0.4)}`,
                borderRadius: 999,
                padding: '2px 30px 6px',
                fontWeight: 900,
                fontSize: pillFont,
                lineHeight: 1.15,
                whiteSpace: 'nowrap',
                boxShadow: `0 10px 30px -8px ${accent}99`,
              }}
            >
              {price}
            </div>
          </div>
        ) : null}
      </div>
      {props.debug ? <HullDebug s={shape} boxes={[{x: L.cx - L.D / 2, y: L.topPx, w: L.D, h: L.base - L.topPx}]} /> : null}
    </Shell>
  );
};
