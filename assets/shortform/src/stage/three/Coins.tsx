/**
 * "coins" — tokens fall and stack (seeded jitter) while a big counter counts up.
 *
 * props: {count?: number = 12, counterFrom?: number = 0, counterTo: number, counterAt: number,
 *         counterLabel?: string, priceLabel?: string, priceAt?: number}
 * `counterAt`/`priceAt` = absolute seconds. Coins land across the count-up window
 * (starting a few frames before `counterAt`). Sensible up to ~28 coins.
 */
import React, {useMemo} from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import type {StageComponentProps} from '../../Stage';
import {
  Scene3D,
  Shell,
  TOKENS,
  clampOpt,
  easeOut,
  fitDistance,
  fmtInt,
  hash,
  mixHex,
  orbitCamera,
  plateStyle,
  readableOn,
  toPx,
  useCamera,
  useGlowTexture,
} from './kit';

const FOV = 28;
const R = 1.35;
const FALL = 13; // frames
const COUNT_FRAMES = 52;

/** beveled token: rim ridge, recessed face, raised centre disc */
function coinGeometry(T: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const h = T / 2;
  const b = T * 0.42; // edge radius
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
  // top: rim ridge → recessed face → centre disc
  const rim = R * 0.86;
  pts.push(new THREE.Vector2(rim + 0.02, h));
  pts.push(new THREE.Vector2(rim, h - T * 0.06));
  pts.push(new THREE.Vector2(rim - 0.03, h - T * 0.2));
  pts.push(new THREE.Vector2(R * 0.5, h - T * 0.2));
  pts.push(new THREE.Vector2(R * 0.46, h - T * 0.12));
  pts.push(new THREE.Vector2(R * 0.4, h - T * 0.1));
  pts.push(new THREE.Vector2(0.0, h - T * 0.1));
  return new THREE.LatheGeometry(pts, 72);
}

type CoinP = {y: number; op: number; rx: number; rz: number; ry: number; sc: number};

function coinState(i: number, f: number, dropF: number, T: number): CoinP {
  const yl = i * T * 0.94 + T / 2;
  const jx = (hash(i, 3) - 0.5) * 0.1;
  const jz = (hash(i, 4) - 0.5) * 0.1;
  void jx;
  void jz;
  const tf = f - dropF;
  const finalTiltX = (hash(i, 5) - 0.5) * 0.05;
  const finalTiltZ = (hash(i, 6) - 0.5) * 0.05;
  const finalRy = hash(i, 7) * Math.PI * 2;
  if (tf < 0) return {y: yl + 9, op: 0, rx: 0, rz: 0, ry: 0, sc: 0.6};
  const H = 6.2;
  if (tf <= FALL) {
    const u = tf / FALL;
    const fall = u * u; // gravity
    const spin = 1 - Math.pow(u, 0.55);
    const startTilt = (hash(i, 8) > 0.5 ? 1 : -1) * (0.7 + hash(i, 9) * 0.7);
    return {
      y: yl + H * (1 - fall),
      op: Math.min(1, tf / 4),
      rx: finalTiltX + startTilt * spin,
      rz: finalTiltZ + startTilt * 0.6 * spin,
      ry: finalRy + spin * 4.2,
      sc: 0.7 + 0.3 * Math.min(1, tf / 4),
    };
  }
  const b = tf - FALL;
  let y = yl;
  if (b < 9) {
    const u = b / 9;
    y += 0.3 * 4 * u * (1 - u);
  } else if (b < 15) {
    const u = (b - 9) / 6;
    y += 0.09 * 4 * u * (1 - u);
  }
  return {y, op: 1, rx: finalTiltX, rz: finalTiltZ, ry: finalRy, sc: 1};
}

const Coin: React.FC<{i: number; geo: THREE.BufferGeometry; T: number; dropF: number; accent: string; f: number}> = ({i, geo, T, dropF, accent, f}) => {
  const p = coinState(i, f, dropF, T);
  const color = useMemo(() => mixHex(accent, '#ffe7cf', 0.12 + hash(i, 2) * 0.22), [accent, i]);
  const jx = (hash(i, 3) - 0.5) * 0.14;
  const jz = (hash(i, 4) - 0.5) * 0.14;
  return (
    <mesh geometry={geo} position={[jx, p.y, jz]} rotation={[p.rx, p.ry, p.rz]} scale={p.sc} castShadow receiveShadow visible={p.op > 0.001}>
      <meshPhysicalMaterial color={color} metalness={1} roughness={0.22} clearcoat={0.6} clearcoatRoughness={0.15} envMapIntensity={1.9} transparent opacity={p.op} />
    </mesh>
  );
};

export const Coins: React.FC<StageComponentProps> = ({total, cueFrame, region, accent, props}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const count = Math.max(1, Math.min(40, Math.round(props.count ?? 12)));
  const T = Math.min(0.27, 3.6 / count);
  const from: number = props.counterFrom ?? 0;
  const to: number = props.counterTo ?? 0;
  const cA = props.counterAt == null ? 6 : cueFrame(props.counterAt);
  const pA = props.priceAt == null ? null : cueFrame(props.priceAt);
  const {w, h} = region;

  const geo = useMemo(() => coinGeometry(T), [T]);
  const glow = useGlowTexture();
  const cam = useCamera(w, h, FOV);

  const stackH = count * T * 0.94;
  const dist = fitDistance(FOV, w / h, 8.6);
  const SX = -2.3; // stack sits left, price pill right
  orbitCamera(cam, [0, stackH / 2 + 1.35, 0], dist, 0, 17);
  const stackMid = toPx(cam, [SX, stackH / 2, 0], w, h);
  const stackRight = toPx(cam, [SX + R * 1.1, stackH / 2, 0], w, h).x;

  const start = Math.max(3, cA - 8);
  const end = cA + COUNT_FRAMES;
  const span = Math.max(count * 2.2, end - start - FALL - 6);

  const prog = interpolate(f, [cA, cA + COUNT_FRAMES], [0, 1], {...clampOpt, easing: easeOut});
  const value = from + (to - from) * prog;
  const appear = spring({frame: f - (cA - 8), fps, config: {damping: 18, stiffness: 150}});
  const pulse = pA == null ? 0 : spring({frame: f - pA, fps, config: {damping: 11, stiffness: 190, mass: 0.8}});
  const doneKick = spring({frame: f - (cA + COUNT_FRAMES), fps, config: {damping: 10, stiffness: 220, mass: 0.6}});

  const label: string = props.counterLabel ?? '';
  const price: string | undefined = props.priceLabel;
  const gl0 = mixHex(accent, '#ffffff', 0.0);

  return (
    <Shell region={region} total={total}>
      <Scene3D w={w} h={h} cam={cam} env={0.85}>
        <hemisphereLight args={['#e9eef8', '#0e1014', 0.5]} />
        <directionalLight
          position={[4, 10, 7]}
          intensity={2.8}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-5}
          shadow-camera-right={5}
          shadow-camera-top={8}
          shadow-camera-bottom={-3}
          shadow-camera-near={1}
          shadow-camera-far={30}
          shadow-bias={-0.0005}
        />
        <directionalLight position={[-6, 4, -6]} intensity={3.0} color="#dbe6ff" />
        <directionalLight position={[6, 2, -4]} intensity={1.6} color="#ffd9bd" />
        <group position={[SX, 0, 0]} rotation={[0, f * 0.006 + 0.4, 0]}>
          {Array.from({length: count}, (_, i) => (
            <Coin key={i} i={i} geo={geo} T={T} f={f} accent={accent} dropF={start + (i / count) * span} />
          ))}
        </group>
        {/* light pool on the floor */}
        <mesh position={[SX, -0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={0.55 + 0.45 * Math.min(1, appear)}>
          <planeGeometry args={[4.2, 4.2]} />
          <meshBasicMaterial map={glow} color={gl0} transparent opacity={0.28 + 0.22 * pulse} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      </Scene3D>

      {/* counter plate: number, label, progress */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          textAlign: 'center',
          opacity: Math.min(1, appear * 1.3),
          transform: `translateY(${(1 - Math.min(1, appear)) * 24}px) scale(${1 + 0.035 * doneKick})`,
          transformOrigin: '50% 30%',
        }}
      >
        <div
          style={{
            display: 'inline-block',
            ...plateStyle,
            borderRadius: 32,
            padding: '2px 42px 16px',
            color: TOKENS.text,
            minWidth: 640,
          }}
        >
          <div style={{fontWeight: 900, fontSize: 140, lineHeight: 1.12, fontVariantNumeric: 'tabular-nums'}}>{fmtInt(value)}</div>
          {label ? <div style={{fontWeight: 600, fontSize: 44, lineHeight: 1.1, marginTop: -6, color: '#d5d9e2'}}>{label}</div> : null}
          <div style={{height: 7, borderRadius: 4, background: TOKENS.border, overflow: 'hidden', marginTop: 14}}>
            <div style={{height: '100%', width: `${prog * 100}%`, background: accent, borderRadius: 4}} />
          </div>
        </div>
      </div>

      {price && pA != null && pulse > 0.001 ? (
        <div
          style={{
            position: 'absolute',
            left: (stackRight + w - 16) / 2,
            top: stackMid.y,
            transform: `translate(-50%, -50%) scale(${0.55 + 0.45 * pulse})`,
            opacity: Math.min(1, pulse * 2),
            background: accent,
            color: readableOn(accent),
            border: `3px solid ${mixHex(accent, '#ffffff', 0.4)}`,
            borderRadius: 999,
            padding: '4px 40px 8px',
            fontWeight: 900,
            fontSize: Math.min(84, Math.floor((w - stackRight - 100) / (Math.max(3, price.length) * 0.66))),
            lineHeight: 1.1,
            whiteSpace: 'nowrap',
            boxShadow: '0 16px 40px -10px rgba(0,0,0,0.75)',
          }}
        >
          {price}
        </div>
      ) : null}
    </Shell>
  );
};
