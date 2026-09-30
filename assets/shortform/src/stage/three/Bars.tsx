/**
 * "bars" — 3D comparison pillars rising from BEHIND the speaker's shoulders.
 *
 * props: {groups: [{label, bars: [{name, value, display?, color?, highlight?, at}]}],
 *         unit?, max?, legend?: boolean = true, debug?}
 * `at` = absolute second the pillar starts rising. Each group is scaled by its own max
 * (or props.max): Preço 1 vs 5 → the 5 is five times taller.
 * Colour: bar.color wins; else highlight (or the first bar) = accent, the rest graphite.
 * `display: ""` hides the value label (show the comparison, not the number).
 *
 * Behind-aware layout (depth "behind"): with two groups, the first stands LEFT of the
 * body and the second RIGHT of it (one group → the side with more room). Pillars share
 * one base line hidden behind the shoulders, so they rise out from behind him; the inner
 * pillar of each group passes behind the head (depth cue) while the shortest pillar is put
 * outermost so its top — and its value — stay in free space. Names go in one legend plate
 * (the colours are the key), group headers sit at the top of their column, value labels
 * sit on the pillar tops and slide outward/up until clear of the silhouette.
 */
import React, {useEffect, useMemo} from 'react';
import {spring, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type {PersonShape, StageComponentProps} from '../../Stage';
import {
  HullDebug,
  Rect,
  Scene3D,
  Shell,
  TOKENS,
  coverage,
  fmtNum,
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
  toPx,
  useCamera,
} from './kit';

type BarIn = {name: string; value: number; display?: string; color?: string; highlight?: boolean; at?: number};
type GroupIn = {label?: string; bars: BarIn[]};

const FOV = 18;
const CAM_DIST = 40;
const ELEV = 7;
const GREY = '#8a919f';
const TOP_BAND = 250; // legend + headers + a value label live above this line

type Col = {gi: number; side: 'left' | 'right'; x0: number; x1: number};
type BarL = {key: string; gi: number; cx: number; pw: number; frac: number; color: string; hero: boolean; bar: BarIn; atF: number};

function solve(groups: GroupIn[], W: number, H: number, s: PersonShape | null, maxProp: number | undefined, accent: string, cueFrame: (at: number) => number) {
  const head = headOf(s, W, H);
  const room = sideRoom(s, head.top + 80, head.top + 560, W);
  const G = groups.length;
  const sides: ('left' | 'right')[] = G === 1 ? [room.left >= room.right ? 'left' : 'right'] : groups.map((_, gi) => (gi < Math.ceil(G / 2) ? 'left' : 'right'));
  const used = [...new Set(sides)].map((sd) => (s ? room[sd] : W * 0.3));
  const pw = Math.max(72, Math.min(170, Math.min(...used) * 0.75));
  const gap = pw * 0.2;
  const bars: BarL[] = [];
  const cols: Col[] = [];
  // groups sharing a side stack outward from the frame edge
  const edge = {left: 18, right: W - 18};
  groups.forEach((g, gi) => {
    const side = sides[gi];
    const gmax = maxProp ?? Math.max(1e-9, ...g.bars.map((b) => b.value));
    const anyHi = g.bars.some((b) => b.highlight);
    const items = g.bars.map((b, bi) => {
      const hero = !!b.color || (anyHi ? !!b.highlight : bi === 0);
      return {b, bi, hero, frac: Math.max(0.03, b.value / gmax)};
    });
    // shortest outermost: its top is low, where only the outer column is free
    const order = [...items].sort((a, b) => a.frac - b.frac || a.bi - b.bi);
    const n = order.length;
    const gw = n * pw + (n - 1) * gap;
    const x0 = side === 'left' ? edge.left : edge.right - gw;
    order.forEach((it, j) => {
      const cx = side === 'left' ? x0 + j * (pw + gap) + pw / 2 : x0 + gw - j * (pw + gap) - pw / 2;
      bars.push({
        key: `${gi}-${it.bi}`,
        gi,
        cx,
        pw,
        frac: it.frac,
        color: it.b.color ?? (it.hero ? accent : GREY),
        hero: it.hero,
        bar: it.b,
        atF: it.b.at == null ? 6 + it.bi * 8 : cueFrame(it.b.at),
      });
    });
    cols.push({gi, side, x0, x1: x0 + gw});
    if (side === 'left') edge.left += gw + pw;
    else edge.right -= gw + pw;
  });
  // one base line for all pillars (heights stay comparable), hidden behind the shoulders
  let base = H * 0.92;
  if (s) {
    const hs = cols.map((c) => hiddenFrom(s, c.x0, c.x1, head.top + 200));
    if (hs.every((v) => v != null)) base = Math.max(...(hs as number[])) + 40;
  }
  const topFull = Math.max(TOP_BAND, head.top - 20);
  return {bars, cols, base, topFull, head};
}

const Pillar: React.FC<{w: number; hh: number; x: number; y: number; color: string; hero: boolean}> = ({w, hh, x, y, color, hero}) => {
  const geo = useMemo(() => new RoundedBoxGeometry(w, hh, w, 5, Math.min(w * 0.08, hh / 2.2)), [w, hh]);
  useEffect(() => () => geo.dispose(), [geo]);
  const c = useMemo(() => new THREE.Color(color), [color]);
  return (
    <mesh geometry={geo} position={[x, y + hh / 2, 0]} visible={hh > 0.02}>
      <meshPhysicalMaterial
        color={color}
        metalness={hero ? 0.35 : 0.75}
        roughness={0.28}
        clearcoat={0.85}
        clearcoatRoughness={0.2}
        emissive={c}
        emissiveIntensity={hero ? 0.18 : 0.04}
        envMapIntensity={1.2}
      />
    </mesh>
  );
};

/** nudge a label rect outward, then up, until it is clear of the silhouette and inside the frame */
function clearLabel(s: PersonShape | null, r: Rect, side: 'left' | 'right', W: number): Rect {
  const fit = (q: Rect) => ({...q, x: Math.max(12, Math.min(W - 12 - q.w, q.x))});
  const pad = 8;
  const free = (q: Rect) => coverage(s, {x: q.x - pad, y: q.y - pad, w: q.w + pad * 2, h: q.h + pad * 2}) <= 0;
  for (let up = 0; up <= 400; up += 12) {
    for (let dx = 0; dx <= 240; dx += 12) {
      const q = fit({...r, x: r.x + (side === 'left' ? -dx : dx), y: r.y - up});
      if (free(q)) return q;
    }
  }
  return fit(r);
}

const Lights: React.FC = () => (
  <>
    <hemisphereLight args={['#dfe6f2', '#12141a', 0.55]} />
    <directionalLight position={[5, 11, 12]} intensity={2.4} />
    {/* cool rim from behind-left — separates the pillars from the room */}
    <directionalLight position={[-9, 6, -8]} intensity={3.2} color="#cfe0ff" />
    <directionalLight position={[9, 3, -6]} intensity={1.6} color="#ffe2cc" />
  </>
);

export const Bars: React.FC<StageComponentProps> = ({total, cueFrame, region, accent, props, person}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const groups: GroupIn[] = Array.isArray(props.groups) ? props.groups : [];
  const unit: string = props.unit ?? '';
  const {w: W, h: H} = region;
  const shape = layoutShape(person);
  const L = useMemo(
    () => solve(groups, W, H, shape, props.max, accent, cueFrame),
    [JSON.stringify(groups), W, H, props.max, accent, person?.hull], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const cam = useCamera(W, H, FOV);
  orbitCamera(cam, [0, 0, 0], CAM_DIST, 0, ELEV);
  const k = pxPerUnit(FOV, H, CAM_DIST);

  if (!L.bars.length) return <Shell region={region} total={total}>{null}</Shell>;

  const rise = (l: BarL) => spring({frame: f - l.atF, fps, config: {damping: 19, stiffness: 90, mass: 1}});
  const hFullW = (L.base - L.topFull) / k;
  // pillars run from below the frame; their VALUE is measured from the hidden base line
  const under = (H + 40 - L.base) / k;
  const pillars = L.bars.map((l) => {
    const z = pxToWorld(cam, l.cx, L.base, W, H, 0);
    const s = rise(l);
    // the whole pillar slides up out of the floor behind him (no stub before its cue)
    const hh = Math.max(0.001, (under + hFullW * l.frac) * s);
    const top = toPx(cam, [z[0], z[1] - under + hh, 0], W, H);
    return {l, b: [z[0], z[1] - under, 0] as const, s, hh, top};
  });

  const firstF = Math.min(...L.bars.map((l) => l.atF));
  const legend: {name: string; color: string}[] = [];
  L.bars
    .slice()
    .sort((a, b) => a.gi - b.gi || Number(b.hero) - Number(a.hero))
    .forEach((l) => {
      if (!legend.some((e) => e.name === l.bar.name)) legend.push({name: l.bar.name, color: l.color});
    });
  const legA = spring({frame: f - (firstF - 6), fps, config: {damping: 18, stiffness: 150}});

  return (
    <Shell region={region} total={total}>
      <Scene3D w={W} h={H} cam={cam} env={0.8} shadows={false}>
        <Lights />
        {pillars.map(({l, b, hh}) => (
          <Pillar key={l.key} w={l.pw / k} hh={hh} x={b[0]} y={b[1]} color={l.color} hero={l.hero} />
        ))}
      </Scene3D>

      {/* legend: the colours are the key, so names never need room next to thin pillars */}
      {props.legend !== false ? (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: 28,
            transform: `translate(-50%, ${(1 - Math.min(1, legA)) * -18}px)`,
            opacity: Math.min(1, legA * 1.4),
            ...plateStyle,
            padding: '8px 26px 10px',
            display: 'flex',
            gap: 28,
            whiteSpace: 'nowrap',
            color: TOKENS.text,
            fontWeight: 600,
            fontSize: 34,
            lineHeight: 1.15,
          }}
        >
          {legend.map((e) => (
            <div key={e.name} style={{display: 'flex', alignItems: 'center', gap: 12}}>
              <div style={{width: 22, height: 22, borderRadius: 6, background: e.color, boxShadow: `0 0 12px ${e.color}88`}} />
              {e.name}
            </div>
          ))}
        </div>
      ) : null}

      {/* group headers at the top of their column */}
      {L.cols.map((c) => {
        const g = groups[c.gi];
        if (!g.label) return null;
        const gf = Math.min(...L.bars.filter((l) => l.gi === c.gi).map((l) => l.atF)) - 6;
        const a = spring({frame: f - gf, fps, config: {damping: 18, stiffness: 150}});
        return (
          <div
            key={`g${c.gi}`}
            style={{
              position: 'absolute',
              top: 104,
              ...(c.side === 'left' ? {left: Math.max(12, c.x0 - 6)} : {right: Math.max(12, W - c.x1 - 6)}),
              opacity: Math.min(1, a * 1.4),
              transform: `translateY(${(1 - Math.min(1, a)) * -14}px)`,
              ...plateStyle,
              borderRadius: 14,
              padding: '4px 18px 6px',
              color: TOKENS.text,
              fontWeight: 600,
              fontSize: 34,
              lineHeight: 1.15,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              whiteSpace: 'nowrap',
              borderLeft: c.side === 'left' ? `5px solid ${accent}` : `2px solid ${TOKENS.border}`,
              borderRight: c.side === 'right' ? `5px solid ${accent}` : `2px solid ${TOKENS.border}`,
            }}
          >
            {g.label}
          </div>
        );
      })}

      {/* value labels on the pillar tops, nudged clear of the silhouette */}
      {pillars.map(({l, s, top}) => {
        const text = l.bar.display ?? `${fmtNum(l.bar.value)}${unit}`;
        if (!text || s < 0.02) return null;
        const ls = spring({frame: f - (l.atF + 5), fps, config: {damping: 15, stiffness: 170}});
        const fs = 46;
        const lw = Math.ceil(text.length * fs * 0.62 + 40);
        const lh = Math.ceil(fs * 1.15 + 14);
        const side = L.cols.find((c) => c.gi === l.gi)?.side ?? 'left';
        // placed against the FINAL top so the label does not hop while the pillar grows
        const finalTop = L.base - (L.base - L.topFull) * l.frac;
        const r = clearLabel(shape, {x: l.cx - lw / 2, y: finalTop - lh - 16, w: lw, h: lh}, side, W);
        const y = Math.min(r.y, top.y - lh - 16);
        return (
          <div
            key={`v${l.key}`}
            style={{
              position: 'absolute',
              left: r.x,
              top: y,
              width: lw,
              height: lh,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transform: `scale(${0.7 + 0.3 * Math.min(1, ls)})`,
              transformOrigin: '50% 100%',
              opacity: Math.min(1, ls * 1.5),
              ...plateStyle,
              ...(l.hero ? {background: l.color, border: `2px solid ${mixHex(l.color, '#ffffff', 0.35)}`} : {}),
              color: l.hero ? readableOn(l.color) : TOKENS.text,
              fontWeight: 900,
              fontSize: fs,
              lineHeight: 1,
              whiteSpace: 'nowrap',
            }}
          >
            {text}
          </div>
        );
      })}
      {props.debug ? <HullDebug s={shape} boxes={L.cols.map((c) => ({x: c.x0, y: L.topFull, w: c.x1 - c.x0, h: L.base - L.topFull}))} /> : null}
    </Shell>
  );
};

