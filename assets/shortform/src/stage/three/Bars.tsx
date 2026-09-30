/**
 * "bars" — 3D comparison pillars on glass platforms, one platform per group.
 *
 * props: {title?, unit?, max?, groups: [{label, bars: [{name, value, display?, color?, highlight?, at}]}]}
 * `at` = absolute second the pillar starts rising. Each group is scaled by its
 * own max (or props.max) so "Desempenho" and "Preço" can share a stage.
 * Highlight: bar.color wins; else bar.highlight; else the first bar of a group.
 */
import React, {useEffect, useMemo} from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type {StageComponentProps} from '../../Stage';
import {
  Scene3D,
  Shell,
  TOKENS,
  V3,
  clampOpt,
  easeInOutSin,
  easeOut,
  fitDistance,
  fmtNum,
  mixHex,
  orbitCamera,
  plateStyle,
  readableOn,
  toPx,
  useCamera,
  useGlowTexture,
} from './kit';

type BarIn = {name: string; value: number; display?: string; color?: string; highlight?: boolean; at?: number};
type GroupIn = {label?: string; bars: BarIn[]};

type BarL = {
  key: string;
  gi: number;
  x: number;
  w: number;
  hFull: number;
  color: string;
  hero: boolean;
  bar: BarIn;
  atF: number;
};

const FOV = 28;
// world width per group: one group in a narrow side region must fill it, not
// sit tiny in the middle of a two-group-wide world
const GROUP_W = 7.2;
const H_MAX = 5.4;
const PLAT_T = 0.3;
const TARGET: V3 = [0, 2.35, 0];

function useLayout(groups: GroupIn[], maxProp: number | undefined, accent: string, cueFrame: (at: number) => number) {
  return useMemo(() => {
    const G = Math.max(1, groups.length);
    const worldW = GROUP_W * G;
    const slot = worldW / G;
    const platW = slot - 0.5;
    const out: BarL[] = [];
    const plat: {x: number; w: number; d: number}[] = [];
    groups.forEach((g, gi) => {
      const cx = (gi - (G - 1) / 2) * slot;
      const n = Math.max(1, g.bars.length);
      const spacing = platW / n;
      const w = Math.min(2.3, spacing * 0.62);
      plat.push({x: cx, w: platW, d: w + 1.5});
      const gmax = maxProp ?? Math.max(1e-9, ...g.bars.map((b) => b.value));
      const anyHi = g.bars.some((b) => b.highlight);
      g.bars.forEach((b, bi) => {
        const hero = !!b.color || (anyHi ? !!b.highlight : bi === 0);
        out.push({
          key: `${gi}-${bi}`,
          gi,
          x: cx + (bi - (n - 1) / 2) * spacing,
          w,
          hFull: Math.max(0.12, (b.value / gmax) * H_MAX),
          color: b.color ?? (hero ? accent : '#8a919f'),
          hero,
          bar: b,
          atF: b.at == null ? 6 + bi * 8 : cueFrame(b.at),
        });
      });
    });
    return {out, plat, G, slot, worldW};
  }, [groups, maxProp, accent, cueFrame]);
}

const Pillar: React.FC<{l: BarL; hh: number}> = ({l, hh}) => {
  const geo = useMemo(() => new RoundedBoxGeometry(l.w, hh, l.w, 5, Math.min(0.16, l.w * 0.09)), [l.w, hh]);
  useEffect(() => () => geo.dispose(), [geo]);
  const c = new THREE.Color(l.color);
  return (
    <mesh geometry={geo} position={[l.x, hh / 2, 0]} castShadow receiveShadow visible={hh > 0.02}>
      <meshPhysicalMaterial
        color={l.color}
        metalness={l.hero ? 0.4 : 0.8}
        roughness={l.hero ? 0.3 : 0.3}
        clearcoat={0.8}
        clearcoatRoughness={0.25}
        emissive={c}
        emissiveIntensity={l.hero ? 0.16 : 0.03}
        envMapIntensity={1.15}
      />
    </mesh>
  );
};

const Platform: React.FC<{x: number; w: number; d: number; delay: number}> = ({x, w, d, delay}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const s = spring({frame: f - delay, fps, config: {damping: 22, stiffness: 120}});
  const geo = useMemo(() => new RoundedBoxGeometry(w, PLAT_T, d, 5, 0.12), [w, d]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} position={[x, -PLAT_T / 2 - (1 - s) * 0.8, 0]} scale={[s, 1, s]} receiveShadow castShadow>
      <meshPhysicalMaterial color="#12151b" metalness={0.2} roughness={0.55} clearcoat={0.15} clearcoatRoughness={0.5} envMapIntensity={0.12} />
    </mesh>
  );
};

const Pool: React.FC<{l: BarL; s: number}> = ({l, s}) => {
  const map = useGlowTexture();
  return (
    <mesh position={[l.x, 0.012, 0.15]} rotation={[-Math.PI / 2, 0, 0]} scale={[s, s, 1]}>
      <planeGeometry args={[l.w * 2.5, l.w * 2.5]} />
      <meshBasicMaterial map={map} color={l.color} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  );
};

const Lights: React.FC = () => (
  <>
    <hemisphereLight args={['#dfe6f2', '#12141a', 0.55]} />
    <directionalLight
      position={[5, 11, 8]}
      intensity={2.6}
      castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-camera-left={-11}
      shadow-camera-right={11}
      shadow-camera-top={9}
      shadow-camera-bottom={-4}
      shadow-camera-near={1}
      shadow-camera-far={40}
      shadow-bias={-0.0004}
      shadow-radius={5}
    />
    {/* cool rim from behind-left — separates the pillars from the video */}
    <directionalLight position={[-7, 5, -7]} intensity={3.2} color="#cfe0ff" />
    <directionalLight position={[8, 3, -5]} intensity={1.4} color="#ffe2cc" />
  </>
);

const ValueLabel: React.FC<{l: BarL; px: {x: number; y: number}; f: number; hRise: number; unit: string}> = ({l, px, f, hRise, unit}) => {
  const {fps} = useVideoConfig();
  const s = spring({frame: f - (l.atF + 4), fps, config: {damping: 16, stiffness: 170}});
  const text = l.bar.display ?? `${fmtNum(l.bar.value)}${unit}`;
  const bg = l.hero ? l.color : undefined;
  const fg = l.hero ? readableOn(l.color) : TOKENS.text;
  if (s <= 0.001 || hRise < 0.02) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: px.x,
        top: px.y,
        transform: `translate(-50%, calc(-100% - 14px)) scale(${0.7 + 0.3 * s})`,
        transformOrigin: '50% 100%',
        opacity: Math.min(1, s * 1.4),
        ...plateStyle,
        ...(bg ? {background: bg, border: `2px solid ${mixHex(l.color, '#ffffff', 0.35)}`} : {}),
        color: fg,
        padding: '6px 22px 8px',
        fontWeight: 900,
        fontSize: 48,
        lineHeight: 1.1,
        whiteSpace: 'nowrap',
      }}
    >
      {text}
    </div>
  );
};

const NameLabel: React.FC<{l: BarL; px: {x: number; y: number}; f: number; maxW: number}> = ({l, px, f, maxW}) => {
  const {fps} = useVideoConfig();
  const s = spring({frame: f - l.atF, fps, config: {damping: 22, stiffness: 140}});
  if (s <= 0.001) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: px.x,
        top: px.y,
        width: maxW,
        transform: `translate(-50%, ${(1 - s) * 14 + 12}px)`,
        opacity: Math.min(1, s * 1.5),
        textAlign: 'center',
        color: l.hero ? TOKENS.text : '#c4c9d4',
        fontWeight: 600,
        fontSize: 36,
        lineHeight: 1.12,
        textShadow: '0 2px 10px rgba(0,0,0,0.9), 0 0 3px rgba(0,0,0,0.9)',
      }}
    >
      {l.bar.name}
    </div>
  );
};

export const Bars: React.FC<StageComponentProps> = ({total, cueFrame, region, accent, props}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const groups: GroupIn[] = Array.isArray(props.groups) ? props.groups : [];
  const unit: string = props.unit ?? '';
  const {out, plat, slot, worldW} = useLayout(groups, props.max, accent, cueFrame);
  const {w, h} = region;
  const cam = useCamera(w, h, FOV);

  const yaw = interpolate(f, [0, total], [-6, 6], {...clampOpt, easing: easeInOutSin});
  const aspect = w / h;
  // fit the width AND the tallest pillar (a tall narrow region is height-bound)
  const distH = (H_MAX + 2.2) / 2 / Math.tan((FOV * Math.PI) / 360);
  const dist = Math.max(fitDistance(FOV, aspect, worldW + 1.2), distH);
  orbitCamera(cam, TARGET, dist, yaw, 13);

  if (!out.length) return <Shell region={region} total={total}>{null}</Shell>;

  const title: string | undefined = props.title;
  const slotPx = (slot / (worldW + 1.2)) * w;

  return (
    <Shell region={region} total={total}>
      <Scene3D w={w} h={h} cam={cam}>
        <Lights />
        {plat.map((p, i) => (
          <Platform key={`p${i}`} x={p.x} w={p.w} d={p.d} delay={i * 4} />
        ))}
        {out.filter((l) => l.hero).map((l) => (
          <Pool key={`pool${l.key}`} l={l} s={Math.min(1, spring({frame: f - l.atF, fps, config: {damping: 30, stiffness: 80}}))} />
        ))}
        {out.map((l) => {
          const s = spring({frame: f - l.atF, fps, config: {damping: 19, stiffness: 95, mass: 1}});
          return <Pillar key={l.key} l={l} hh={Math.max(0.001, Math.round(l.hFull * s * 1000) / 1000)} />;
        })}
      </Scene3D>

      {title ? (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: 0,
            transform: `translate(-50%, ${interpolate(f, [0, 12], [-14, 0], {...clampOpt, easing: easeOut})}px)`,
            opacity: interpolate(f, [0, 10], [0, 1], clampOpt),
            ...plateStyle,
            padding: '8px 30px 10px',
            color: TOKENS.text,
            fontWeight: 900,
            fontSize: 44,
            whiteSpace: 'nowrap',
          }}
        >
          {title}
        </div>
      ) : null}

      {/* group headers — under the name labels */}
      {groups.map((g, gi) => {
        if (!g.label) return null;
        const cx = plat[gi].x;
        const px = toPx(cam, [cx, 0, 0], w, h);
        const hy = toPx(cam, [cx, -PLAT_T, plat[gi].d / 2], w, h).y + 12 + 36 * 1.12 * 2 + 14;
        const a = interpolate(f, [gi * 4, gi * 4 + 12], [0, 1], {...clampOpt, easing: easeOut});
        return (
          <div
            key={`g${gi}`}
            style={{
              position: 'absolute',
              left: px.x,
              top: hy,
              transform: `translate(-50%, ${(1 - a) * 10}px)`,
              opacity: a,
              color: TOKENS.muted,
              fontWeight: 600,
              fontSize: 36,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              textShadow: '0 2px 10px rgba(0,0,0,0.95), 0 0 3px rgba(0,0,0,0.95)',
              whiteSpace: 'nowrap',
            }}
          >
            <div style={{height: 4, width: 44, background: accent, borderRadius: 2, margin: '0 auto 8px'}} />
            {g.label}
          </div>
        );
      })}

      {out.map((l) => {
        const s = spring({frame: f - l.atF, fps, config: {damping: 19, stiffness: 95, mass: 1}});
        const hh = l.hFull * s;
        const top = toPx(cam, [l.x, hh, 0], w, h);
        const front = toPx(cam, [l.x, -PLAT_T, plat[l.gi].d / 2], w, h);
        return (
          <React.Fragment key={`l${l.key}`}>
            <ValueLabel l={l} px={top} f={f} hRise={s} unit={unit} />
            <NameLabel l={l} px={front} f={f} maxW={Math.max(150, (slotPx * 0.9) / Math.max(1, groups[l.gi].bars.length))} />
          </React.Fragment>
        );
      })}
    </Shell>
  );
};
