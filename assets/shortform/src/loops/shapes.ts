/**
 * Shape loops: one subject (or a small group) at ~30–45 % of the box, on a
 * TRANSPARENT canvas, so an edit can drop it on the picture as an accent.
 * Five families (morph, bounce, burst, rhythm, draw). Same contract as core.ts.
 *
 * Animation rules kept here: anticipation before every big move, overshoot
 * after it (outBack / pinned spring), squash and stretch that keeps the volume
 * (sx ≈ 1/sy^0.75), constant speed only for streams, a short hold so the pose
 * reads, and the loop point inside a hold or with the subject off-canvas.
 *
 * Draw/underline/circle/arrow marks and the check mark are NOT here: they
 * already exist (effects[].doodleBoil kinds circle/arrow/underline, the
 * checklist / aprovacao graphics).
 */
import {Draw, Palette, TAU, LOOP, phase, fract, rand, win, smooth, ease, stepper, settle, loopNoise, mix, rgba, dot, poly, ngon, rrect, clamp01, lerp, mod} from './core';

const box = (w: number, h: number) => {
  const m = Math.min(w, h);
  // S ≈ the subject's half-extent: ~40 % of the box across, room to key or overlay
  return {u: m / 100, S: m * 0.21, cx: w / 2, cy: h / 2};
};
// a fast-attack, slow-release bump over k in [0, 1], 0 at both ends
const bump = (k: number) => (k <= 0 || k >= 1 ? 0 : Math.sin(Math.PI * Math.pow(k, 0.55)));
const shadow = (P: Palette) => (P.tone === 'dark' ? rgba(P.fg2, 0.16) : rgba(P.ink, 0.22));

// point on a closed outline at u in [0, 1): circle or regular n-gon, first vertex up
const outline = (n: number, u: number, r: number): [number, number] => {
  if (n === 0) {
    const a = -Math.PI / 2 + u * TAU;
    return [Math.cos(a) * r, Math.sin(a) * r];
  }
  const e = Math.floor(u * n);
  const k = u * n - e;
  const a0 = -Math.PI / 2 + (e * TAU) / n;
  const a1 = a0 + TAU / n;
  return [lerp(Math.cos(a0), Math.cos(a1), k) * r, lerp(Math.sin(a0), Math.sin(a1), k) * r];
};

// stroke the part [a, b] (fractions, b may pass 1) of a closed parametric curve
const strokeSpan = (c: CanvasRenderingContext2D, f: (u: number) => [number, number], a: number, b: number, steps = 240) => {
  if (b - a <= 0.0005) return;
  c.beginPath();
  const n = Math.max(2, Math.ceil((b - a) * steps));
  for (let i = 0; i <= n; i++) {
    const [x, y] = f(fract(a + ((b - a) * i) / n));
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.stroke();
};

// ================================ MORPH ================================

const circleToSquare: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const p = phase(t, 3);
  const go = ease.outBack(win(p, 0.1, 0.38), 1.3);
  const back = ease.outBack(win(p, 0.6, 0.88), 1.3);
  const m = clamp01(go - back);
  const squash = 1 - 0.07 * (Math.sin(Math.PI * win(p, 0.1, 0.3)) + Math.sin(Math.PI * win(p, 0.6, 0.8)));
  c.save();
  c.translate(cx, cy);
  c.rotate((Math.PI / 2) * (go + back));
  c.scale(1 / squash, squash);
  c.fillStyle = mix(P.fg, P.fg2, 0.12 * m);
  c.beginPath();
  rrect(c, -S, -S, 2 * S, 2 * S, lerp(S, S * 0.14, m));
  c.fill();
  c.restore();
};

// circle → triangle → square → hexagon, 1.5 s each, a quarter turn per morph
const shapeCycle: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const kinds = [0, 3, 4, 6];
  const seg = Math.floor(t / 1.5);
  const k = ease.outBack(win(phase(t, 1.5), 0.35, 0.8), 1.2);
  const A = kinds[mod(seg, 4)];
  const B = kinds[mod(seg + 1, 4)];
  const rot = (Math.PI / 2) * (seg + k);
  c.save();
  c.translate(cx, cy);
  c.rotate(rot);
  c.fillStyle = P.fg;
  c.beginPath();
  for (let i = 0; i <= 180; i++) {
    const uu = i / 180;
    const [ax, ay] = outline(A, uu, S * (A === 0 ? 1 : 1.12));
    const [bx, by] = outline(B, uu, S * (B === 0 ? 1 : 1.12));
    const x = lerp(ax, bx, k);
    const y = lerp(ay, by, k);
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
  c.fill();
  c.restore();
};

// organic outline from integer harmonics with looping amplitudes; a thin echo
const blobMorph: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  const draw = (scale: number, seed: number) => {
    c.beginPath();
    for (let i = 0; i <= 200; i++) {
      const th = (i / 200) * TAU;
      let r = 1;
      for (let n = 2; n <= 4; n++) {
        const a = 0.075 * (0.6 + 0.4 * Math.sin((TAU * t) / 6 + n + seed));
        r += a * Math.cos(n * th + (TAU * t * (n % 2 ? 1 : -1)) / LOOP * n + seed * n);
      }
      const x = cx + Math.cos(th) * r * S * scale;
      const y = cy + Math.sin(th) * r * S * scale;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
  };
  draw(1.16, 2.3);
  c.strokeStyle = rgba(P.fg2, 0.7);
  c.lineWidth = 0.6 * u;
  c.stroke();
  draw(1, 0);
  c.fillStyle = P.fg;
  c.fill();
};

const splitMerge: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const p = phase(t, 3);
  const open = ease.outBack(win(p, 0.12, 0.38), 1.6) - ease.inOutCubic(win(p, 0.66, 0.86));
  const dx = S * 0.42 * open;
  const rot = (Math.PI / 2) * ease.inOutCubic(win(p, 0.36, 0.62));
  c.save();
  c.translate(cx, cy);
  c.rotate(rot);
  const core = ease.spring(win(p, 0.2, 0.5), 2, 5) * (1 - ease.inCubic(win(p, 0.6, 0.72)));
  if (core > 0.001) {
    c.fillStyle = P.fg2;
    c.beginPath();
    dot(c, 0, 0, S * 0.22 * core);
    c.fill();
  }
  c.fillStyle = P.fg;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.arc(s * dx, 0, S, s < 0 ? Math.PI / 2 : -Math.PI / 2, s < 0 ? Math.PI * 1.5 : Math.PI / 2);
    c.closePath();
    c.fill();
  }
  c.restore();
};

// a square folding down, then sideways; the flap shows its back in fg2
const paperFold: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const p = phase(t, 4);
  const v = ease.inOutCubic(win(p, 0.05, 0.25)) - ease.inOutCubic(win(p, 0.3, 0.46));
  const hz = ease.inOutCubic(win(p, 0.55, 0.75)) - ease.inOutCubic(win(p, 0.8, 0.96));
  const flap = (axis: 'v' | 'h', k: number) => {
    const cs = Math.cos(Math.PI * k);
    const wide = 1 + 0.05 * Math.sin(Math.PI * k);
    const col = cs >= 0 ? mix(P.fg, P.ink, 0.25 * (1 - cs)) : mix(P.fg2, P.ink, 0.2 * (1 + cs));
    c.fillStyle = col;
    c.beginPath();
    if (axis === 'v') poly(c, [[cx - S, cy], [cx + S, cy], [cx + S * wide, cy - S * cs], [cx - S * wide, cy - S * cs]]);
    else poly(c, [[cx, cy - S], [cx, cy + S], [cx + S * cs, cy + S * wide], [cx + S * cs, cy - S * wide]]);
    c.fill();
  };
  c.fillStyle = P.fg;
  c.beginPath();
  if (hz > 0) c.rect(cx - S, cy - S, S, 2 * S);
  else c.rect(cx - S, cy, 2 * S, S);
  c.fill();
  if (hz > 0) flap('h', hz);
  else flap('v', v);
};

const starMorph: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const p = phase(t, 3);
  const k = ease.outBack(win(p, 0.15, 0.45), 1.6) - ease.outBack(win(p, 0.6, 0.9), 1.6);
  const inner = lerp(0.42, 0.81, k);
  const rot = ((TAU / 5) * (ease.inOutCubic(win(p, 0.12, 0.5)) + ease.inOutCubic(win(p, 0.58, 0.95)))) / 2;
  c.fillStyle = P.fg;
  c.beginPath();
  poly(c, ngon(cx, cy, S * (1.12 - 0.08 * k), 5, rot, inner));
  c.fill();
};

const cornerTwist: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const q = stepper(t, 3, 0, (k) => ease.outBack(win(k, 0.1, 0.5), 1.5));
  const mid = Math.sin(Math.PI * clamp01(q - Math.floor(q)));
  c.save();
  c.translate(cx, cy);
  c.rotate((q * Math.PI) / 2);
  c.fillStyle = P.fg;
  c.beginPath();
  rrect(c, -S * 0.9, -S * 0.9, S * 1.8, S * 1.8, S * (0.12 + 0.5 * mid));
  c.fill();
  c.rotate(-q * Math.PI);
  c.fillStyle = P.fg2;
  c.beginPath();
  rrect(c, -S * 0.36, -S * 0.36, S * 0.72, S * 0.72, S * (0.05 + 0.3 * (1 - mid)));
  c.fill();
  c.restore();
};

const flipTiles: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const cs = (S * 2.2) / 3;
  const p = phase(t, 4);
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 3; i++) {
      const d = i + j;
      const a = TAU * ease.inOutCubic(win(p, 0.05 + d * 0.07, 0.4 + d * 0.07));
      const sx = Math.cos(a);
      c.fillStyle = sx >= 0 ? P.fg : P.fg2;
      c.save();
      c.translate(cx + (i - 1) * cs, cy + (j - 1) * cs);
      c.scale(Math.abs(sx) < 0.02 ? 0.02 : Math.abs(sx), 1);
      c.beginPath();
      rrect(c, -cs * 0.43, -cs * 0.43, cs * 0.86, cs * 0.86, cs * 0.14);
      c.fill();
      c.restore();
    }
};

// ================================ BOUNCE ================================

const bounceDrop: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const r = S * 0.32;
  const gy = cy + S * 0.9;
  const H = S * 1.9;
  const p = phase(t, 3);
  const hops: [number, number, number][] = [[0.18, 0.5, 1], [0.54, 0.7, 0.3], [0.73, 0.82, 0.09]];
  let y = 0;
  let vy = 0;
  for (const [a, b, s] of hops)
    if (p >= a && p < b) {
      const k = (p - a) / (b - a);
      y = H * s * 4 * k * (1 - k);
      vy = s * (1 - 2 * k);
    }
  const pre = Math.sin(Math.PI * win(p, 0.08, 0.2));
  const land = Math.sin(Math.PI * win(p, 0.5, 0.56)) + 0.4 * Math.sin(Math.PI * win(p, 0.7, 0.74));
  // stretch eases in with the height: no one-frame jump at take-off
  let sy = 1 - 0.22 * pre - 0.28 * land + 0.22 * Math.abs(vy) * clamp01(y / r);
  sy = Math.max(0.55, sy);
  const sx = 1 / Math.pow(sy, 0.75);
  const lift = clamp01(y / H);
  c.fillStyle = shadow(P);
  c.beginPath();
  c.ellipse(cx, gy, r * (1.3 - 0.6 * lift) * sx, r * 0.18 * (1 - 0.5 * lift), 0, 0, TAU);
  c.fill();
  c.fillStyle = P.fg;
  c.beginPath();
  c.ellipse(cx, gy - y - r * sy, r * sx, r * sy, 0, 0, TAU);
  c.fill();
};

const squashStretch: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const p = phase(t, 1.5);
  const s = S * 0.55;
  const gy = cy + S * 0.85;
  const k = win(p, 0.2, 0.72);
  const air = p >= 0.2 && p < 0.72;
  const y = air ? S * 1.4 * 4 * k * (1 - k) : 0;
  const v = air ? 1 - 2 * k : 0;
  const crouch = Math.sin(Math.PI * win(p, 0.02, 0.22));
  const land = Math.sin(Math.PI * win(p, 0.72, 0.9));
  const sy = Math.max(0.6, 1 - 0.3 * crouch - 0.32 * land + 0.3 * Math.abs(v) * clamp01(y / (s * 0.5)));
  const sx = 1 / Math.pow(sy, 0.75);
  const rot = (Math.PI / 2) * ease.inOutCubic(win(p, 0.25, 0.68));
  c.fillStyle = shadow(P);
  c.beginPath();
  c.ellipse(cx, gy, s * 0.9 * sx * (1 - 0.4 * clamp01(y / S)), s * 0.12, 0, 0, TAU);
  c.fill();
  c.save();
  c.translate(cx, gy - y);
  c.scale(sx, sy);
  c.translate(0, -s / 2);
  c.rotate(rot);
  c.fillStyle = P.fg;
  c.beginPath();
  rrect(c, -s / 2, -s / 2, s, s, s * 0.18);
  c.fill();
  c.restore();
};

const elasticPop: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  const p = phase(t, 3);
  const inK = win(p, 0.05, 0.42);
  const out = win(p, 0.76, 0.9);
  const sc = ease.spring(inK, 2.4, 4.2) * (1 + 0.08 * Math.sin(Math.PI * win(out, 0, 0.35))) * (1 - ease.inCubic(win(out, 0.3, 1)));
  const ring = win(p, 0.06, 0.32);
  if (ring > 0 && ring < 1) {
    c.strokeStyle = rgba(P.fg2, 1 - ring);
    c.lineWidth = 1.4 * u * (1 - ring);
    c.beginPath();
    c.arc(cx, cy, S * (0.6 + 0.9 * ease.outCubic(ring)), 0, TAU);
    c.stroke();
  }
  if (sc <= 0.001) return;
  c.fillStyle = P.fg;
  c.beginPath();
  dot(c, cx, cy, S * 0.8 * sc);
  c.fill();
  c.fillStyle = P.fg2;
  c.beginPath();
  dot(c, cx, cy, S * 0.22 * ease.spring(win(p, 0.14, 0.5), 2, 4) * (1 - ease.inCubic(win(out, 0, 0.7))));
  c.fill();
};

const newtonsCradle: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  const r = S * 0.17;
  const L = S * 1.35;
  const top = cy - S * 0.85;
  const s = Math.sin(TAU * phase(t, 1.5));
  const A = 0.6;
  const shape = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.85);
  c.strokeStyle = P.fg2;
  c.lineWidth = 0.9 * u;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(cx - 6 * r, top);
  c.lineTo(cx + 6 * r, top);
  c.stroke();
  for (let i = 0; i < 5; i++) {
    const px = cx + (i - 2) * 2 * r;
    const th = i === 0 ? A * shape(Math.min(0, s)) : i === 4 ? A * shape(Math.max(0, s)) : 0;
    const bx = px + Math.sin(th) * L;
    const by = top + Math.cos(th) * L;
    c.strokeStyle = rgba(P.fg2, 0.8);
    c.lineWidth = 0.35 * u;
    c.beginPath();
    c.moveTo(px, top);
    c.lineTo(bx, by);
    c.stroke();
    c.fillStyle = P.fg;
    c.beginPath();
    dot(c, bx, by, r * 0.97);
    c.fill();
  }
};

const jellyWobble: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const p = phase(t, 3);
  const tau = (p - 0.12) * 3;
  const press = Math.sin(Math.PI * win(p, 0.04, 0.12));
  const wob = settle(tau, 2.6, 0.32, 1.7);
  const shear = settle(tau - 0.05, 2.1, 0.4, 1.8);
  const sy = 1 - 0.22 * press - 0.2 * wob;
  const sx = 1 / Math.pow(sy, 0.75);
  const gy = cy + S * 0.8;
  const W = S * 0.95 * sx;
  const Hh = S * 1.5 * sy;
  const k = S * 0.5 * shear;
  c.fillStyle = shadow(P);
  c.beginPath();
  c.ellipse(cx, gy, W * 1.1, S * 0.1, 0, 0, TAU);
  c.fill();
  c.fillStyle = P.fg;
  c.beginPath();
  c.moveTo(cx - W, gy);
  c.bezierCurveTo(cx - W, gy - Hh * 0.6, cx - W * 0.9 + k, gy - Hh, cx + k, gy - Hh);
  c.bezierCurveTo(cx + W * 0.9 + k, gy - Hh, cx + W, gy - Hh * 0.6, cx + W, gy);
  c.closePath();
  c.fill();
  c.fillStyle = rgba(P.paper, 0.35);
  c.beginPath();
  c.ellipse(cx - W * 0.42 + k * 0.6, gy - Hh * 0.72, W * 0.14, Hh * 0.08, -0.5, 0, TAU);
  c.fill();
};

// wind back, snap half a turn with overshoot, hold (2-fold subject)
const spinSnap: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const q = stepper(t, 2, 0, (k) => -0.09 * Math.sin(Math.PI * win(k, 0.18, 0.36)) + ease.outBack(win(k, 0.34, 0.62), 2.2));
  c.save();
  c.translate(cx, cy);
  c.rotate(q * Math.PI);
  c.fillStyle = P.fg;
  c.beginPath();
  rrect(c, -S * 1.15, -S * 0.42, S * 2.3, S * 0.84, S * 0.42);
  c.fill();
  c.fillStyle = P.fg2;
  c.beginPath();
  dot(c, -S * 0.7, 0, S * 0.16);
  dot(c, S * 0.7, 0, S * 0.16);
  c.fill();
  c.restore();
};

// in from the left, settle with a squash, out to the right; off-canvas at the loop
const slideThrough: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  const p = phase(t, 2);
  const r = S * 0.55;
  const xin = ease.outBack(win(p, 0.05, 0.38), 1.1);
  const pull = 0.06 * Math.sin(Math.PI * win(p, 0.56, 0.66));
  const xout = ease.inCubic(win(p, 0.64, 0.9));
  const x = lerp(-r * 2.2, cx, xin) - pull * S + xout * (w / 2 + r * 2.2);
  const vel = (p > 0.05 && p < 0.38 ? Math.abs(Math.cos((Math.PI / 2) * clamp01(xin))) : 0) + (p < 0.9 ? xout : 0);
  const sx = 1 + 0.35 * vel;
  const sy = 1 / Math.pow(sx, 0.75);
  c.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const a = vel * (0.6 - k * 0.15);
    if (a <= 0.02) continue;
    c.strokeStyle = rgba(P.fg2, a);
    c.lineWidth = 0.8 * u;
    c.beginPath();
    c.moveTo(x - r * sx - (1.2 + k * 0.4) * r * vel * 1.4, cy + (k - 1) * r * 0.5);
    c.lineTo(x - r * sx - 0.25 * r, cy + (k - 1) * r * 0.5);
    c.stroke();
  }
  c.fillStyle = P.fg;
  c.beginPath();
  c.ellipse(x, cy, r * sx, r * sy, 0, 0, TAU);
  c.fill();
};

const heartbeat: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  const p = phase(t, 1);
  const s = 1 + 0.16 * bump(win(p, 0.04, 0.3)) + 0.09 * bump(win(p, 0.3, 0.55));
  for (const [a, b] of [[0.04, 0.5], [0.3, 0.75]] as [number, number][]) {
    const k = win(p, a, b);
    if (k <= 0 || k >= 1) continue;
    c.strokeStyle = rgba(P.fg, 0.5 * (1 - k));
    c.lineWidth = 0.8 * u;
    c.beginPath();
    c.arc(cx, cy, S * (0.9 + 0.8 * ease.outCubic(k)), 0, TAU);
    c.stroke();
  }
  c.save();
  c.translate(cx, cy + S * 0.08);
  c.scale((s * S) / 17, (s * S) / 17);
  c.fillStyle = P.fg;
  c.beginPath();
  for (let i = 0; i <= 120; i++) {
    const a = (i / 120) * TAU;
    const x = 16 * Math.pow(Math.sin(a), 3);
    const y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
  c.fill();
  c.restore();
};

// ================================ BURST ================================

const confettiBurst: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  const p = phase(t, 3);
  const pre = Math.sin(Math.PI * win(p, 0, 0.09));
  if (pre > 0) {
    c.fillStyle = P.fg;
    c.beginPath();
    dot(c, cx, cy, S * 0.12 * pre);
    c.fill();
  }
  const k = win(p, 0.06, 0.86);
  if (k <= 0 || k >= 1) return;
  const al = 1 - smooth(0.55, 1, k);
  for (let i = 0; i < 44; i++) {
    const a = rand(i, 1) * TAU;
    const v = S * (1 + 1.6 * rand(i, 2));
    const d = v * ease.outExpo(k);
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d + S * 0.9 * k * k;
    c.save();
    c.translate(x, y);
    c.rotate(rand(i, 3) * TAU + k * TAU * (1 + rand(i, 4) * 2));
    c.scale(1, Math.cos(k * TAU * (2 + Math.floor(rand(i, 5) * 3))));
    c.fillStyle = rgba([P.fg, P.fg2, P.fg][i % 3], al);
    c.beginPath();
    if (i % 4 === 0) dot(c, 0, 0, 1.1 * u);
    else c.rect(-1.7 * u, -0.8 * u, 3.4 * u, 1.6 * u);
    c.fill();
    c.restore();
  }
};

// a square of 32 triangles flies apart, drifts, and reassembles
const shapeExplosion: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const p = phase(t, 3);
  const k = ease.outExpo(win(p, 0.15, 0.42)) - ease.inOutCubic(win(p, 0.58, 0.86));
  const g = (S * 1.7) / 4;
  let id = 0;
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++)
      for (const tri of [0, 1]) {
        const x0 = cx - S * 0.85 + i * g;
        const y0 = cy - S * 0.85 + j * g;
        const pts: [number, number][] = tri ? [[x0, y0], [x0 + g, y0], [x0, y0 + g]] : [[x0 + g, y0], [x0 + g, y0 + g], [x0, y0 + g]];
        const mx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3;
        const my = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
        const dx = (mx - cx) * (1.1 + rand(id, 1)) + (rand(id, 2) - 0.5) * S * 0.6;
        const dy = (my - cy) * (1.1 + rand(id, 3)) + (rand(id, 4) - 0.5) * S * 0.6;
        const drift = Math.sin((TAU * t) / 3 + id) * 0.04 * S * k;
        const rot = (rand(id, 5) - 0.5) * 3 * k;
        c.save();
        c.translate(mx + dx * k, my + dy * k + drift);
        c.rotate(rot);
        c.fillStyle = (i + j) % 3 === 0 && tri ? P.fg2 : P.fg;
        c.beginPath();
        poly(c, pts.map(([x, y]) => [x - mx, y - my] as [number, number]));
        c.fill();
        c.restore();
        id++;
      }
};

const firework: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  const p = phase(t, 3);
  const by = cy - S * 0.15;
  const rise = win(p, 0, 0.3);
  c.lineCap = 'round';
  if (p < 0.3) {
    const y = lerp(h + 2 * u, by, ease.outCubic(rise));
    const tl = lerp(h + 2 * u, by, ease.outCubic(Math.max(0, rise - 0.12)));
    c.strokeStyle = P.fg2;
    c.lineWidth = 0.9 * u;
    c.beginPath();
    c.moveTo(cx, tl);
    c.lineTo(cx, y);
    c.stroke();
  }
  const k = win(p, 0.3, 0.92);
  if (k <= 0 || k >= 1) return;
  const al = 1 - smooth(0.4, 1, k);
  for (const [n, R, col, off] of [[26, S * 1.25, P.fg, 0], [14, S * 0.65, P.fg2, 0.5]] as [number, number, string, number][]) {
    for (let i = 0; i < n; i++) {
      const a = ((i + off) * TAU) / n;
      const d = R * ease.outExpo(k);
      const d2 = R * ease.outExpo(Math.max(0, k - 0.16));
      const sag = S * 0.35 * k * k;
      c.strokeStyle = rgba(col, al);
      c.lineWidth = 0.8 * u * (1 - 0.6 * k);
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * d2, by + Math.sin(a) * d2 + sag * 0.8);
      c.lineTo(cx + Math.cos(a) * d, by + Math.sin(a) * d + sag);
      c.stroke();
    }
  }
};

const bubblePop: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  c.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const p = phase(t, 3, i / 5);
    const r = S * (0.14 + 0.1 * rand(i, 1));
    const x = cx + (rand(i, 2) - 0.5) * S * 1.6 + S * 0.08 * Math.sin(TAU * p * 2 + i);
    const k = win(p, 0, 0.78);
    const y = lerp(cy + S * 1.1, cy - S * 0.75, ease.inOutSine(k));
    if (p < 0.78) {
      const sc = ease.outBack(win(p, 0, 0.12), 1.8);
      c.strokeStyle = P.fg;
      c.lineWidth = 0.8 * u;
      c.beginPath();
      c.arc(x, y, r * sc, 0, TAU);
      c.stroke();
      c.strokeStyle = P.fg2;
      c.beginPath();
      c.arc(x, y, r * sc * 0.65, -2.4, -1.6);
      c.stroke();
    } else {
      const q = win(p, 0.78, 0.95);
      if (q >= 1) continue;
      c.strokeStyle = rgba(P.fg, 1 - q);
      c.lineWidth = 0.8 * u;
      c.beginPath();
      for (let j = 0; j < 7; j++) {
        const a = (j * TAU) / 7 + i;
        const r0 = r * (1 + 0.6 * ease.outCubic(q));
        const r1 = r0 + r * 0.45 * (1 - q);
        c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
        c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
      }
      c.stroke();
    }
  }
};

const shockwave: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  const p = phase(t, 2);
  const core = S * 0.28 * (1 + 0.3 * bump(win(p, 0, 0.25)) - 0.08 * Math.sin(Math.PI * win(p, 0.8, 1)));
  for (let k = 0; k < 3; k++) {
    const q = win(p, 0.02 + k * 0.08, 0.7 + k * 0.08);
    if (q <= 0 || q >= 1) continue;
    c.strokeStyle = rgba(k === 1 ? P.fg2 : P.fg, 1 - q);
    c.lineWidth = (2.4 - k * 0.6) * u * (1 - q);
    c.beginPath();
    c.arc(cx, cy, core + S * 1.6 * ease.outCubic(q), 0, TAU);
    c.stroke();
  }
  c.fillStyle = P.fg;
  c.beginPath();
  dot(c, cx, cy, core);
  c.fill();
};

const radialFan: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const p = phase(t, 3);
  const N = 8;
  const open = ease.outBack(win(p, 0.08, 0.4), 1.4) - ease.inOutCubic(win(p, 0.6, 0.86));
  const base = TAU * ease.inOutCubic(p) - Math.PI / 2;
  const wa = TAU / N;
  for (let i = 0; i < N; i++) {
    const a = base + i * wa * open;
    c.fillStyle = i % 2 ? P.fg2 : P.fg;
    c.beginPath();
    c.moveTo(cx, cy);
    c.arc(cx, cy, S * 1.05, a - wa / 2, a + wa / 2);
    c.closePath();
    c.fill();
  }
};

const particleOrbit: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  const parts: {x: number; y: number; z: number; col: string}[] = [];
  for (let o = 0; o < 3; o++) {
    const tilt = (o * Math.PI) / 3;
    c.save();
    c.translate(cx, cy);
    c.rotate(tilt);
    c.strokeStyle = rgba(P.fg2, 0.3);
    c.lineWidth = 0.4 * u;
    c.beginPath();
    c.ellipse(0, 0, S * 1.15, S * 0.38, 0, 0, TAU);
    c.stroke();
    c.restore();
    for (let j = 0; j < 2; j++) {
      const a = (TAU * (o % 2 ? 4 : -4) * t) / LOOP + j * Math.PI + o;
      const ex = Math.cos(a) * S * 1.15;
      const ey = Math.sin(a) * S * 0.38;
      parts.push({x: cx + ex * Math.cos(tilt) - ey * Math.sin(tilt), y: cy + ex * Math.sin(tilt) + ey * Math.cos(tilt), z: Math.sin(a), col: j ? P.fg2 : P.fg});
    }
  }
  const draw = (q: (typeof parts)[number]) => {
    c.fillStyle = q.col;
    c.beginPath();
    dot(c, q.x, q.y, S * 0.09 * (1 + 0.35 * q.z));
    c.fill();
  };
  parts.filter((q) => q.z < 0).forEach(draw);
  c.fillStyle = P.fg;
  c.beginPath();
  dot(c, cx, cy, S * 0.3);
  c.fill();
  parts.filter((q) => q.z >= 0).forEach(draw);
};

const spiralOut: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  const p = phase(t, 3);
  const N = 30;
  for (const arm of [0, 1]) {
    c.fillStyle = arm ? P.fg2 : P.fg;
    for (let i = 0; i < N; i++) {
      const s = fract(p + i / N);
      const r = s * S * 1.3;
      const a = s * TAU * 1.1 + arm * Math.PI + (TAU * t) / LOOP;
      c.globalAlpha = Math.sin(Math.PI * s);
      c.beginPath();
      dot(c, cx + Math.cos(a) * r, cy + Math.sin(a) * r, u * (0.5 + 2.6 * s));
      c.fill();
    }
  }
  c.globalAlpha = 1;
};

// ================================ RHYTHM ================================

// a row falls in a wave (gravity: accelerating), rises back in reverse with overshoot
const dominoFall: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  const n = 7;
  const Dh = S * 0.9;
  const Dw = S * 0.13;
  const gap = S * 0.36;
  const gy = cy + Dh * 0.5;
  const x0 = cx - ((n - 1) * gap) / 2;
  const p = phase(t, 4);
  const rest = Math.asin(Math.min(1, (gap - Dw) / Dh));
  c.strokeStyle = rgba(P.fg2, 0.6);
  c.lineWidth = 0.5 * u;
  c.beginPath();
  c.moveTo(x0 - gap, gy);
  c.lineTo(x0 + n * gap, gy);
  c.stroke();
  for (let i = 0; i < n; i++) {
    const max = i === n - 1 ? Math.PI / 2 : rest;
    const fall = ease.inCubic(win(p, 0.06 + i * 0.045, 0.06 + i * 0.045 + 0.08));
    const up = ease.outBack(win(p, 0.58 + (n - 1 - i) * 0.035, 0.7 + (n - 1 - i) * 0.035), 1.6);
    const a = max * clamp01(fall) * (1 - up);
    c.save();
    c.translate(x0 + i * gap + Dw / 2, gy);
    c.rotate(a);
    c.fillStyle = i % 2 ? P.fg2 : P.fg;
    c.beginPath();
    rrect(c, -Dw, -Dh, Dw, Dh, Dw * 0.25);
    c.fill();
    c.restore();
  }
};

const waveDots: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const n = 7;
  const sp = S * 0.34;
  for (let i = 0; i < n; i++) {
    const k = win(fract(phase(t, 1.5) - i * 0.07), 0, 0.5);
    const hop = Math.sin(Math.PI * k);
    const r = S * 0.12;
    c.fillStyle = mix(P.fg, P.fg2, hop * hop);
    c.beginPath();
    c.ellipse(cx + (i - (n - 1) / 2) * sp, cy - hop * S * 0.45, r * (1 - 0.12 * hop), r * (1 + 0.15 * hop), 0, 0, TAU);
    c.fill();
  }
};

const gridCascade: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const cs = (S * 2.1) / 4;
  const p = phase(t, 3);
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      const d = (i + j) * 0.05;
      const k = win(p, 0.05 + d, 0.5 + d);
      const dip = Math.sin(Math.PI * ease.inOutCubic(k));
      const s = 1 - 0.75 * dip;
      c.save();
      c.translate(cx + (i - 1.5) * cs, cy + (j - 1.5) * cs);
      c.rotate((Math.PI / 2) * ease.inOutCubic(k));
      c.fillStyle = mix(P.fg, P.fg2, dip);
      c.beginPath();
      rrect(c, (-cs * 0.42) * s, (-cs * 0.42) * s, cs * 0.84 * s, cs * 0.84 * s, cs * 0.1 * s);
      c.fill();
      c.restore();
    }
};

const equalizer: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const n = 9;
  const bw = S * 0.16;
  const sp = S * 0.24;
  const base = cy + S * 0.8;
  for (let i = 0; i < n; i++) {
    const v = clamp01(0.5 + 0.38 * loopNoise(t, i * 3 + 1, 3) + 0.22 * loopNoise(t, i * 5 + 2, 1.5));
    const env = 1 - Math.abs(i - (n - 1) / 2) / n;
    const bh = S * 1.6 * (0.12 + 0.88 * v * env);
    const x = cx + (i - (n - 1) / 2) * sp - bw / 2;
    c.fillStyle = P.fg;
    c.beginPath();
    rrect(c, x, base - bh, bw, bh, bw * 0.5);
    c.fill();
    c.fillStyle = P.fg2;
    c.beginPath();
    rrect(c, x, base - bh - bw * 0.9, bw, bw * 0.45, bw * 0.22);
    c.fill();
  }
};

// a conveyor: one slot per second with a hop; 4 kinds, 12 hops per loop
const shapeParade: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const sp = S * 0.75;
  const m = stepper(t, 1, 0, (k) => ease.inOutCubic(win(k, 0.1, 0.6)));
  const k = win(phase(t, 1), 0.1, 0.6);
  const hop = Math.sin(Math.PI * k);
  const land = Math.sin(Math.PI * win(phase(t, 1), 0.6, 0.75));
  const r = S * 0.26;
  for (let i = -6; i <= 6; i++) {
    const slot = i - (m - Math.floor(m));
    const x = cx + slot * sp;
    const kind = mod(i + Math.floor(m), 4);
    const edge = clamp01(1.25 - Math.abs(slot) / 3);
    if (edge <= 0) continue;
    const sy = 1 - 0.18 * land + 0.12 * hop;
    const sx = 1 / Math.pow(sy, 0.75);
    c.save();
    c.translate(x, cy + r - hop * S * 0.35);
    c.scale(sx * edge, sy * edge);
    c.translate(0, -r);
    c.rotate((kind === 1 ? Math.PI / 2 : kind === 2 ? 2 * Math.PI / 3 : 0) * ease.inOutCubic(k));
    c.fillStyle = kind % 2 ? P.fg2 : P.fg;
    c.beginPath();
    if (kind === 0) dot(c, 0, 0, r);
    else if (kind === 1) rrect(c, -r * 0.88, -r * 0.88, r * 1.76, r * 1.76, r * 0.2);
    else if (kind === 2) poly(c, ngon(0, r * 0.1, r * 1.15, 3));
    else poly(c, ngon(0, 0, r * 1.1, 4, 0));
    c.fill();
    c.restore();
  }
};

// blocks drop one by one (gravity), squash, stack; the stack sinks away
const stackUp: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  const p = phase(t, 4);
  const gy = cy + S * 0.95;
  const bh = S * 0.42;
  const sink = ease.inOutCubic(win(p, 0.8, 0.95)) * bh * 4.3;
  c.strokeStyle = rgba(P.fg2, 0.6);
  c.lineWidth = 0.5 * u;
  c.beginPath();
  c.moveTo(cx - S * 1.3, gy);
  c.lineTo(cx + S * 1.3, gy);
  c.stroke();
  c.save();
  c.beginPath();
  c.rect(0, 0, w, gy);
  c.clip();
  for (let j = 0; j < 4; j++) {
    const a = 0.05 + j * 0.16;
    const fall = ease.inCubic(win(p, a, a + 0.1));
    if (fall <= 0) continue;
    const squash = Math.sin(Math.PI * win(p, a + 0.1, a + 0.17));
    const restY = gy - j * bh;
    const y = lerp(-bh * 2, restY, fall) + sink;
    const bw = S * (1.5 - j * 0.22);
    const sy = 1 - 0.22 * squash;
    const sx = 1 / Math.pow(sy, 0.75);
    c.fillStyle = j % 2 ? P.fg2 : P.fg;
    c.beginPath();
    rrect(c, cx - (bw * sx) / 2, y - bh * sy, bw * sx, bh * sy - 0.4 * u, bh * 0.16);
    c.fill();
  }
  c.restore();
};

// the stairs scroll one step per hop, so the ball stays put while it climbs
const stairHop: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  const p = phase(t, 1);
  const sw = S * 0.6;
  const sh = S * 0.34;
  const r = S * 0.17;
  const ox = -p * sw;
  const oy = p * sh;
  const base = cy + S * 0.35;
  c.fillStyle = rgba(P.fg2, 0.18);
  c.strokeStyle = P.fg2;
  c.lineWidth = 0.6 * u;
  c.beginPath();
  const pts: [number, number][] = [];
  for (let k = -5; k <= 5; k++) {
    const x = cx - sw / 2 + k * sw + ox;
    const y = base - k * sh + oy;
    pts.push([x, y], [x + sw, y]);
    pts.push([x + sw, y - sh]);
  }
  c.moveTo(pts[0][0], pts[0][1]);
  for (const [x, y] of pts) c.lineTo(x, y);
  c.stroke();
  const k = win(p, 0.12, 0.82);
  const hop = 4 * k * (1 - k);
  const crouch = Math.sin(Math.PI * win(p, 0, 0.14)) + Math.sin(Math.PI * win(p, 0.82, 1));
  const sy = 1 - 0.25 * crouch + 0.18 * Math.abs(1 - 2 * k) * clamp01(hop * 4);
  const sx = 1 / Math.pow(sy, 0.75);
  const y = base - hop * S * 0.55;
  c.fillStyle = P.fg;
  c.beginPath();
  c.ellipse(cx, y - r * sy, r * sx, r * sy, 0, 0, TAU);
  c.fill();
};

const loaderDots: Draw = (c, w, h, t, P) => {
  const {S, cx, cy} = box(w, h);
  const p = phase(t, 1);
  for (let i = 0; i < 3; i++) {
    const b = bump(win(fract(p - i * 0.14), 0, 0.5));
    c.fillStyle = mix(P.fg, P.fg2, 0.6 * b);
    c.beginPath();
    dot(c, cx + (i - 1) * S * 0.6, cy - b * S * 0.32, S * 0.17 * (1 + 0.25 * b));
    c.fill();
  }
};

// ================================ DRAW ================================

const squiggleDraw: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  const p = phase(t, 3);
  const f = (s: number): [number, number] => [cx - S * 1.2 + 2.4 * S * s + S * 0.2 * Math.cos(TAU * 4 * s + Math.PI), cy + S * 0.32 * Math.sin(TAU * 4 * s) - S * 0.08 * Math.sin(Math.PI * s)];
  const head = ease.outCubic(win(p, 0.05, 0.5));
  const tail = ease.inOutCubic(win(p, 0.6, 0.92));
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = P.fg;
  c.lineWidth = 2.6 * u;
  if (head - tail > 0.002) {
    c.beginPath();
    const n = 260;
    for (let i = 0; i <= n; i++) {
      const s = lerp(tail, head, i / n);
      const [x, y] = f(s);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
  }
  if (head > 0 && head < 1) {
    const [x, y] = f(head);
    c.fillStyle = P.fg2;
    c.beginPath();
    dot(c, x, y, 1.6 * u);
    c.fill();
  }
};

// hypotrochoid drawn with its rolling circle, then erased from its start
const spirograph: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  const p = phase(t, 6);
  const R = 5;
  const r = 3;
  const d = 4.2;
  const sc = (S * 1.15) / (R - r + d);
  const rot = (TAU * t) / LOOP;
  const f = (s: number): [number, number] => {
    const th = s * TAU * 3;
    const x = (R - r) * Math.cos(th) + d * Math.cos(((R - r) / r) * th);
    const y = (R - r) * Math.sin(th) - d * Math.sin(((R - r) / r) * th);
    return [cx + (x * Math.cos(rot) - y * Math.sin(rot)) * sc, cy + (x * Math.sin(rot) + y * Math.cos(rot)) * sc];
  };
  const head = ease.inOutSine(win(p, 0.02, 0.62));
  const tail = ease.inOutCubic(win(p, 0.7, 0.96));
  c.lineCap = 'round';
  c.strokeStyle = P.fg;
  c.lineWidth = 0.7 * u;
  if (head - tail > 0.001) {
    c.beginPath();
    const n = 900;
    for (let i = 0; i <= n; i++) {
      const [x, y] = f(lerp(tail, head, i / n));
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
  }
  if (head > 0 && head < 1) {
    const th = head * TAU * 3;
    const gx = (R - r) * Math.cos(th);
    const gy = (R - r) * Math.sin(th);
    const X = cx + (gx * Math.cos(rot) - gy * Math.sin(rot)) * sc;
    const Y = cy + (gx * Math.sin(rot) + gy * Math.cos(rot)) * sc;
    const [px, py] = f(head);
    c.strokeStyle = rgba(P.fg2, 0.55);
    c.lineWidth = 0.4 * u;
    c.beginPath();
    c.arc(X, Y, r * sc, 0, TAU);
    c.moveTo(X, Y);
    c.lineTo(px, py);
    c.stroke();
    c.fillStyle = P.fg2;
    c.beginPath();
    dot(c, px, py, 1.3 * u);
    c.fill();
  }
};

const pathFollow: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  const p = phase(t, 3);
  const f = (s: number): [number, number] => [cx + S * 1.15 * Math.sin(TAU * s), cy + S * 0.75 * Math.sin(2 * TAU * s)];
  const head = p + 0.07 * Math.sin(TAU * p);
  c.setLineDash([1.2 * u, 1.6 * u]);
  c.strokeStyle = rgba(P.fg2, 0.45);
  c.lineWidth = 0.45 * u;
  strokeSpan(c, f, 0, 1, 200);
  c.setLineDash([]);
  c.lineCap = 'round';
  for (let k = 0; k < 10; k++) {
    c.strokeStyle = rgba(P.fg, (1 - k / 10) * 0.9);
    c.lineWidth = (1.8 - k * 0.12) * u;
    strokeSpan(c, f, head - (k + 1) * 0.022, head - k * 0.022, 200);
  }
  const [x, y] = f(fract(head));
  c.fillStyle = P.fg;
  c.beginPath();
  dot(c, x, y, 2.4 * u);
  c.fill();
  c.strokeStyle = rgba(P.fg, 0.4);
  c.lineWidth = 0.5 * u;
  c.beginPath();
  c.arc(x, y, 4 * u + 1.2 * u * Math.sin(TAU * phase(t, 0.5)), 0, TAU);
  c.stroke();
};

// lemniscate chased by its own tail; the drawn length breathes
const infinityDraw: Draw = (c, w, h, t, P) => {
  const {u, S, cx, cy} = box(w, h);
  const p = phase(t, 3);
  const f = (s: number): [number, number] => {
    const a = TAU * s;
    const d = 1 + Math.sin(a) ** 2;
    return [cx + (S * 1.3 * Math.cos(a)) / d, cy + (S * 1.3 * Math.sin(a) * Math.cos(a)) / d];
  };
  const head = p + 0.05 * Math.sin(TAU * p);
  const len = 0.28 + 0.2 * Math.sin(TAU * p * 2);
  c.strokeStyle = rgba(P.fg2, 0.18);
  c.lineWidth = 2.6 * u;
  c.lineCap = 'round';
  strokeSpan(c, f, 0, 1, 240);
  c.strokeStyle = P.fg;
  strokeSpan(c, f, head - len, head, 300);
  const [x, y] = f(fract(head));
  c.fillStyle = P.fg2;
  c.beginPath();
  dot(c, x, y, 1.7 * u);
  c.fill();
};

export const SHAPES: Record<string, {family: string; draw: Draw}> = {
  circleToSquare: {family: 'morph', draw: circleToSquare},
  shapeCycle: {family: 'morph', draw: shapeCycle},
  blobMorph: {family: 'morph', draw: blobMorph},
  splitMerge: {family: 'morph', draw: splitMerge},
  paperFold: {family: 'morph', draw: paperFold},
  starMorph: {family: 'morph', draw: starMorph},
  cornerTwist: {family: 'morph', draw: cornerTwist},
  flipTiles: {family: 'morph', draw: flipTiles},
  bounceDrop: {family: 'bounce', draw: bounceDrop},
  squashStretch: {family: 'bounce', draw: squashStretch},
  elasticPop: {family: 'bounce', draw: elasticPop},
  newtonsCradle: {family: 'bounce', draw: newtonsCradle},
  jellyWobble: {family: 'bounce', draw: jellyWobble},
  spinSnap: {family: 'bounce', draw: spinSnap},
  slideThrough: {family: 'bounce', draw: slideThrough},
  heartbeat: {family: 'bounce', draw: heartbeat},
  confettiBurst: {family: 'burst', draw: confettiBurst},
  shapeExplosion: {family: 'burst', draw: shapeExplosion},
  firework: {family: 'burst', draw: firework},
  bubblePop: {family: 'burst', draw: bubblePop},
  shockwave: {family: 'burst', draw: shockwave},
  radialFan: {family: 'burst', draw: radialFan},
  particleOrbit: {family: 'burst', draw: particleOrbit},
  spiralOut: {family: 'burst', draw: spiralOut},
  dominoFall: {family: 'rhythm', draw: dominoFall},
  waveDots: {family: 'rhythm', draw: waveDots},
  gridCascade: {family: 'rhythm', draw: gridCascade},
  equalizer: {family: 'rhythm', draw: equalizer},
  shapeParade: {family: 'rhythm', draw: shapeParade},
  stackUp: {family: 'rhythm', draw: stackUp},
  stairHop: {family: 'rhythm', draw: stairHop},
  loaderDots: {family: 'rhythm', draw: loaderDots},
  squiggleDraw: {family: 'draw', draw: squiggleDraw},
  spirograph: {family: 'draw', draw: spirograph},
  pathFollow: {family: 'draw', draw: pathFollow},
  infinityDraw: {family: 'draw', draw: infinityDraw},
};
