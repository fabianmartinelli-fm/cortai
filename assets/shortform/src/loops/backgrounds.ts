/**
 * Background loops: full-bleed, 12 s seamless. Five families (depth, lines,
 * dots, shapes, minimal), eight each. The host has already filled P.bg.
 * See core.ts for the contract (pure of t, periods divide 12, u = min(w,h)/100).
 */
import {Draw, TAU, LOOP, phase, fract, rand, win, smooth, ease, stepper, loopNoise, proj, mix, rgba, dot, poly, ngon, rrect, clamp01, lerp, mod} from './core';

const U = (w: number, h: number) => Math.min(w, h) / 100;

// soft glow (a radial gradient, never ctx.filter blur). Depth loops glow in
// P.accent, not P.fg: an ink glow on the light tone reads as a smudge
const glow = (c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, a: number) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a));
  g.addColorStop(1, rgba(col, 0));
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
};

// ================================ DEPTH ================================

// floor grid streaming toward the camera; rows move one spacing per second,
// with a time-warp surge (a·TAU/6 < 1 so time never runs backwards)
const perspectiveFloor: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const hy = h * 0.47;
  const cx = w / 2;
  const f = h * 0.55;
  glow(c, cx, hy, w * 0.9, P.accent, 0.28);
  const tw = t + 0.5 * Math.sin((TAU * t) / 6);
  const s = phase(tw, 1);
  const fade = c.createLinearGradient(0, hy, 0, hy + (h - hy) * 0.45);
  fade.addColorStop(0, rgba(P.fg, 0));
  fade.addColorStop(1, rgba(P.fg, 0.85));
  c.strokeStyle = fade;
  c.lineWidth = 0.28 * u;
  c.beginPath();
  for (let k = 0; k < 60; k++) {
    const z = (k + 1 - s) * 0.5;
    const y = hy + f / z;
    if (y > h + 2 || z <= 0.05) continue;
    c.moveTo(0, y);
    c.lineTo(w, y);
  }
  // longitudinal lines, near z = 0.25 to the horizon
  for (let i = -40; i <= 40; i++) {
    const [x0, y0] = proj(i * 0.5, 1, 0.25, f, cx, hy);
    c.moveTo(x0, y0);
    c.lineTo(cx + (i * 0.5 * f) / 400, hy);
  }
  c.stroke();
  c.fillStyle = rgba(P.fg, 0.9);
  c.fillRect(0, hy - 0.15 * u, w, 0.3 * u);
};

// square tunnel of rings; depth fade is one radial gradient on every stroke
const gridTunnel: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const f = w * 0.2;
  const W = 1;
  const H = (h / w) * 1;
  const s = phase(t, 1.5);
  const roll = 0.05 * loopNoise(t, 3, 12);
  c.save();
  c.translate(cx, cy);
  c.rotate(roll);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, Math.min(w, h) * 0.55);
  g.addColorStop(0, rgba(P.fg, 0));
  g.addColorStop(0.35, rgba(P.fg, 0.35));
  g.addColorStop(1, rgba(P.fg, 0.95));
  c.strokeStyle = g;
  c.lineWidth = 0.3 * u;
  c.beginPath();
  for (let k = 0; k < 40; k++) {
    const z = (k + 1 - s) * 0.45;
    const x = (f * W) / z;
    const y = (f * H) / z;
    if (x > w * 2) continue;
    c.rect(-x, -y, x * 2, y * 2);
  }
  const n = 6;
  const z0 = 0.2;
  for (let i = 0; i <= n; i++) {
    const a = -W + (2 * W * i) / n;
    const b = -H + (2 * H * i) / n;
    for (const [px, py] of [[a, -H], [a, H], [-W, b], [W, b]] as [number, number][]) {
      c.moveTo((f * px) / z0, (f * py) / z0);
      c.lineTo((f * px) / 30, (f * py) / 30);
    }
  }
  c.stroke();
  c.restore();
  glow(c, cx, cy, w * 0.25, P.accent, 0.18);
};

// hidden-line ridgelines (far to near, each row fills below itself with bg)
const waveRidges: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const hy = h * 0.3;
  const cx = w / 2;
  const f = h * 0.42;
  const s = phase(t, 2);
  glow(c, cx, hy, w * 0.7, P.accent, 0.16);
  const R = 24;
  for (let k = R; k >= 0; k--) {
    const z = 0.6 + (k + 1 - s) * 0.16;
    const yb = hy + f / z;
    const amp = (f * 0.24) / z;
    // fade by depth, never by row index (rows trade places at the period)
    const near = clamp01((0.6 + R * 0.16 - z) / 1.6) * clamp01((z - 0.6) / 0.03);
    c.beginPath();
    for (let x = -4; x <= w + 4; x += 6) {
      const xw = ((x - cx) / f) * z;
      const ridge = Math.exp(-xw * xw * 1.6);
      const v =
        ridge * (0.65 + 0.35 * Math.sin(xw * 3.1 + (TAU * t) / 6 + z * 2.3)) +
        0.22 * Math.sin(xw * 7.3 - (TAU * t) / 4 + z * 4.1);
      const y = yb - amp * v;
      if (x === -4) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.lineTo(w + 4, h + 4);
    c.lineTo(-4, h + 4);
    c.closePath();
    c.fillStyle = P.bg;
    c.fill();
    c.strokeStyle = rgba(P.fg, 0.95 * near);
    c.lineWidth = Math.max(0.2 * u, (0.14 * u) / z);
    c.stroke();
  }
};

// rings of dots streaming at the camera; twist follows depth, so ring identity
// never shows at the period boundary
const dotTunnel: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const f = w * 0.16;
  const asp = (h / w) * 0.8;
  // two rings per 2 s period: the fg/fg2 alternation stays on its own rings
  const s = phase(t, 2);
  const n = 24;
  for (let k = 36; k >= 0; k--) {
    const z = (k + 1 - 2 * s) * 0.32;
    const a = clamp01((11.5 - z) / 3) * clamp01((z - 0.12) / 0.2);
    if (a <= 0) continue;
    const rot = z * 0.55 + (TAU * t) / LOOP;
    c.fillStyle = rgba(k % 2 ? P.fg2 : P.fg, a);
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const th = rot + (i * TAU) / n;
      const [x, y] = proj(Math.cos(th), Math.sin(th) * asp, z, f, cx, cy);
      dot(c, x, y, Math.min(3.2 * u, (0.06 * f) / z));
    }
    c.fill();
  }
};

// nested squares zooming in forever; two levels per period keeps the
// alternating fills on their own levels, rotation follows the level's position
const infiniteZoom: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const s = phase(t, 2);
  const r = 1.32;
  const diag = Math.hypot(w, h);
  for (let k = 14; k >= -16; k--) {
    const q = k + 2 * s;
    const size = 6 * u * Math.pow(r, q);
    if (size > diag * 1.6 || size < 0.6) continue;
    c.save();
    c.translate(cx, cy);
    c.rotate(q * 0.16);
    c.beginPath();
    c.rect(-size / 2, -size / 2, size, size);
    c.fillStyle = mod(k, 2) === 0 ? P.mid : P.bg;
    c.fill();
    c.lineWidth = Math.max(0.2 * u, size * 0.012);
    c.strokeStyle = rgba(P.fg, clamp01(size / (20 * u)));
    c.stroke();
    c.restore();
  }
};

// star streaks; each star wraps at depth 4, fading in at the far end
const warpStars: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const f = Math.min(w, h) * 0.25;
  const tw = t + 0.6 * Math.sin((TAU * t) / 6);
  glow(c, cx, cy, w * 0.5, P.accent, 0.12);
  c.lineCap = 'round';
  for (let i = 0; i < 420; i++) {
    const a = rand(i, 1) * TAU;
    const rr = 0.25 + rand(i, 2) * 2.2;
    const per = [1.5, 2, 3][Math.floor(rand(i, 3) * 3)];
    const z = 0.08 + 4 * (1 - phase(tw, per, rand(i, 4)));
    const x0 = Math.cos(a) * rr;
    const y0 = Math.sin(a) * rr * (h / w);
    const [x1, y1] = proj(x0, y0, z, f, cx, cy);
    const [x2, y2] = proj(x0, y0, z + 0.18 + 0.4 / per, f, cx, cy);
    const al = clamp01((4.08 - z) / 1.2);
    c.strokeStyle = rgba(rand(i, 5) < 0.18 ? P.fg : P.fg2, al * (0.4 + 0.6 * rand(i, 6)));
    c.lineWidth = Math.min(1.1 * u, (0.12 * u) / Math.sqrt(z));
    c.beginPath();
    c.moveTo(x2, y2);
    c.lineTo(x1, y1);
    c.stroke();
  }
};

// isometric city of cubes rising in a ring wave from the centre
const isometricCubes: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const s = 9 * u;
  const cx = w / 2;
  const cy = h / 2;
  const hx = s * 0.866;
  const top = mix(P.mid, P.fg, 0.15);
  const left = mix(P.bg, P.fg, 0.24);
  const right = mix(P.bg, P.fg, 0.1);
  const N = Math.ceil((h / s) * 1.2);
  const cells: [number, number][] = [];
  for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) cells.push([i, j]);
  cells.sort((A, B) => A[0] + A[1] - (B[0] + B[1]));
  for (const [i, j] of cells) {
    const x = cx + (i - j) * hx;
    const y = cy + (i + j) * s * 0.5;
    if (x < -2 * s || x > w + 2 * s || y < -3 * s || y > h + 3 * s) continue;
    const d = Math.hypot(i, j);
    const v = 0.5 + 0.5 * Math.sin((TAU * t) / 4 - d * 0.55);
    const hh = s * (0.25 + 1.1 * ease.inOutSine(v));
    const yt = y - hh;
    c.fillStyle = left;
    c.beginPath();
    poly(c, [[x - hx, yt], [x, yt + s * 0.5], [x, y + s * 0.5], [x - hx, y]]);
    c.fill();
    c.fillStyle = right;
    c.beginPath();
    poly(c, [[x + hx, yt], [x, yt + s * 0.5], [x, y + s * 0.5], [x + hx, y]]);
    c.fill();
    c.fillStyle = mix(top, P.fg, v * v);
    c.beginPath();
    poly(c, [[x, yt - s * 0.5], [x + hx, yt], [x, yt + s * 0.5], [x - hx, yt]]);
    c.fill();
  }
};

// gimbal rings turning on their own axes; segments sorted far to near
const gyroRings: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const R0 = Math.min(w, h) * 0.46;
  const segs: {z: number; x1: number; y1: number; x2: number; y2: number; col: string; r: number}[] = [];
  const D = 3.2;
  for (let k = 0; k < 5; k++) {
    const R = 1 - k * 0.16;
    const ax = (TAU * t * (k % 2 ? 1 : -1) * (1 + (k % 3))) / LOOP + k * 0.7;
    const ay = (TAU * t * (k % 2 ? -1 : 1)) / 6 + k * 1.1;
    const pts: [number, number, number][] = [];
    const M = 120;
    for (let i = 0; i <= M; i++) {
      const th = (i * TAU) / M;
      let x = Math.cos(th) * R;
      let y = Math.sin(th) * R;
      let z = 0;
      // about X
      const y1 = y * Math.cos(ax) - z * Math.sin(ax);
      const z1 = y * Math.sin(ax) + z * Math.cos(ax);
      y = y1;
      z = z1;
      // about Y
      const x2 = x * Math.cos(ay) + z * Math.sin(ay);
      const z2 = -x * Math.sin(ay) + z * Math.cos(ay);
      x = x2;
      z = z2;
      pts.push([x, y, z]);
    }
    for (let i = 0; i < M; i++) {
      const [xa, ya, za] = pts[i];
      const [xb, yb, zb] = pts[i + 1];
      const [X1, Y1] = proj(xa, ya, D + za, R0 * D, cx, cy);
      const [X2, Y2] = proj(xb, yb, D + zb, R0 * D, cx, cy);
      segs.push({z: (za + zb) / 2, x1: X1, y1: Y1, x2: X2, y2: Y2, col: k % 2 ? P.fg2 : P.fg, r: k});
    }
  }
  segs.sort((A, B) => B.z - A.z);
  c.lineCap = 'round';
  for (const sg of segs) {
    const near = clamp01(0.5 - sg.z * 0.5);
    c.strokeStyle = rgba(sg.col, 0.25 + 0.75 * near);
    c.lineWidth = (0.5 + 1.3 * near) * u;
    c.beginPath();
    c.moveTo(sg.x1, sg.y1);
    c.lineTo(sg.x2, sg.y2);
    c.stroke();
  }
  c.fillStyle = P.fg;
  c.beginPath();
  dot(c, cx, cy, 2.2 * u);
  c.fill();
};

// ================================ LINES ================================

// horizontal streaks streaming left to right at four speeds
const speedLines: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  c.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const y = rand(i, 1) * h;
    const len = (0.15 + rand(i, 2) * 0.55) * w;
    const per = [1, 1.5, 2, 3][Math.floor(rand(i, 4) * 4)];
    const x = -len + phase(t, per, rand(i, 5)) * (w + 2 * len);
    const hot = rand(i, 6) < 0.22;
    const g = c.createLinearGradient(x, 0, x + len, 0);
    g.addColorStop(0, rgba(hot ? P.fg : P.fg2, 0));
    g.addColorStop(1, rgba(hot ? P.fg : P.fg2, hot ? 0.95 : 0.35));
    c.strokeStyle = g;
    c.lineWidth = (0.2 + rand(i, 3) * 0.7) * u;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + len, y);
    c.stroke();
  }
};

// stacked sine lines; a brightness band travels down the stack
const sineStack: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const n = 30;
  c.lineWidth = 0.35 * u;
  for (let r = 0; r < n; r++) {
    const y0 = ((r + 0.5) * h) / n;
    const hl = Math.pow(0.5 + 0.5 * Math.cos(TAU * (t / 6 - r / n)), 4);
    c.strokeStyle = hl > 0.02 ? mix(P.mid, P.fg, hl) : P.mid;
    c.beginPath();
    for (let x = 0; x <= w; x += 6) {
      const e = Math.exp(-Math.pow((x - w / 2) / (w * 0.42), 2));
      const y = y0 + 3.4 * u * e * Math.sin((x / w) * TAU * 1.5 - (TAU * t) / 3 + r * 0.38);
      if (x === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
  }
};

// rays bursting from a centre ring; head and tail both run to the edge, so
// each ray is empty at both ends of its cycle
const lineBurst: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const R = Math.hypot(w, h) / 2;
  const r0 = 7 * u;
  c.lineCap = 'round';
  for (let i = 0; i < 72; i++) {
    const a = (i * TAU) / 72;
    const p = phase(t, 2, rand(i, 1));
    const hd = r0 + ease.outCubic(p) * R;
    const tl = r0 + ease.outCubic(win(p, 0.12, 1)) * R;
    c.strokeStyle = i % 3 === 0 ? P.fg : rgba(P.fg2, 0.7);
    c.lineWidth = (i % 3 === 0 ? 0.9 : 0.4) * u;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * tl, cy + Math.sin(a) * tl);
    c.lineTo(cx + Math.cos(a) * hd, cy + Math.sin(a) * hd);
    c.stroke();
  }
  c.strokeStyle = P.fg;
  c.lineWidth = 0.6 * u;
  c.beginPath();
  c.arc(cx, cy, r0 * (0.9 + 0.1 * Math.sin((TAU * t) / 2)), 0, TAU);
  c.stroke();
};

// streamlines of a still field; dashes flow along them by whole repeats
const flowLines: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const field = (x: number, y: number) => Math.sin(x / (w * 0.32)) * 1.4 + Math.cos(y / (h * 0.18) + x / (w * 0.9)) * 1.2;
  const dash = 6 * u;
  const step = 1.2 * u;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (let i = 0; i < 110; i++) {
    let x = (rand(i, 1) * 1.1 - 0.05) * w;
    let y = (rand(i, 2) * 1.1 - 0.05) * h;
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 70; k++) {
      const a = field(x, y);
      x += Math.cos(a) * step;
      y += Math.sin(a) * step;
      c.lineTo(x, y);
    }
    c.setLineDash([]);
    c.strokeStyle = rgba(P.mid, 0.7);
    c.lineWidth = 0.25 * u;
    c.stroke();
    c.setLineDash([dash, dash * 2]);
    c.lineDashOffset = -phase(t, 1.5, rand(i, 3)) * dash * 3;
    c.strokeStyle = i % 7 === 0 ? P.fg2 : P.fg;
    c.lineWidth = 0.5 * u;
    c.stroke();
  }
  c.setLineDash([]);
};

// vertical ribbons twisting: width = cos(angle), colour by which face shows
const stripeTwist: Draw = (c, w, h, t, P) => {
  const n = 8;
  const bw = w / n;
  const dy = 6;
  const back = mix(P.fg, P.bg, 0.55);
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * bw;
    for (let y = -dy; y < h + dy; y += dy) {
      const th = (y / h) * TAU * 0.9 + (TAU * t) / 6 + i * 0.45;
      const th2 = ((y + dy) / h) * TAU * 0.9 + (TAU * t) / 6 + i * 0.45;
      const a = Math.cos(th);
      const b = Math.cos(th2);
      const half = bw * 0.36;
      c.fillStyle = a > 0 ? mix(back, P.fg, a) : mix(P.bg, P.mid, 0.4 + 0.6 * -a);
      c.beginPath();
      poly(c, [[x - half * a, y], [x + half * a, y], [x + half * b, y + dy + 0.6], [x - half * b, y + dy + 0.6]]);
      c.fill();
    }
  }
};

// two families of concentric rings orbiting each other: the moiré is the point
const moire: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const R = Math.hypot(w, h);
  const o = Math.min(w, h) * 0.09;
  const a = (TAU * t) / 6;
  c.lineWidth = 0.55 * u;
  for (const [k, col] of [[1, P.fg], [-1, P.mid]] as [number, string][]) {
    const x = w / 2 + Math.cos(a) * o * k;
    const y = h / 2 + Math.sin(a) * o * k;
    c.strokeStyle = col;
    c.beginPath();
    for (let r = 2.6 * u; r < R; r += 2.6 * u) {
      c.moveTo(x + r, y);
      c.arc(x, y, r, 0, TAU);
    }
    c.stroke();
  }
};

// soft bars sweeping down over a fine scanline field
const scanBars: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  c.fillStyle = rgba(P.mid, 0.55);
  for (let y = 0; y < h; y += 1.6 * u) c.fillRect(0, y, w, 0.3 * u);
  const per = [2, 3, 4, 6, 3, 12];
  for (let i = 0; i < per.length; i++) {
    const bh = (6 + rand(i, 1) * 22) * u;
    const y = -bh + phase(t, per[i], rand(i, 2)) * (h + bh * 2);
    const g = c.createLinearGradient(0, y, 0, y + bh);
    g.addColorStop(0, rgba(P.fg, 0));
    g.addColorStop(0.85, rgba(P.fg, 0.28 + 0.3 * rand(i, 3)));
    g.addColorStop(1, rgba(P.fg, 0));
    c.fillStyle = g;
    c.fillRect(0, y, w, bh);
    c.fillStyle = rgba(P.fg2, 0.85);
    c.fillRect(0, y + bh * 0.85, w, 0.25 * u);
  }
};

// topographic contours of a slowly drifting field (marching squares)
const contours: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const g = 1.8 * u;
  const nx = Math.ceil(w / g) + 1;
  const ny = Math.ceil(h / g) + 1;
  const a = (TAU * t) / LOOP;
  const F = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = (i * g) / w;
      const y = (j * g) / h;
      F[j * nx + i] =
        Math.sin(x * 4.1 + a) * 0.9 + Math.sin(y * 5.3 - 2 * a + x * 1.7) * 0.8 + Math.sin((x + y) * 7.7 + 3 * a) * 0.35 + Math.cos(Math.hypot(x - 0.5, y - 0.5) * 9 - a) * 0.6;
    }
  const L = 14;
  for (let l = 0; l < L; l++) {
    const iso = -2.2 + (4.4 * (l + 0.5)) / L;
    const major = l % 4 === 1;
    c.strokeStyle = major ? P.fg : P.mid;
    c.lineWidth = (major ? 0.55 : 0.3) * u;
    c.beginPath();
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const v0 = F[j * nx + i];
        const v1 = F[j * nx + i + 1];
        const v2 = F[(j + 1) * nx + i + 1];
        const v3 = F[(j + 1) * nx + i];
        const k = (v0 > iso ? 1 : 0) | (v1 > iso ? 2 : 0) | (v2 > iso ? 4 : 0) | (v3 > iso ? 8 : 0);
        if (k === 0 || k === 15) continue;
        const x = i * g;
        const y = j * g;
        const e = [
          [x + (g * (iso - v0)) / (v1 - v0), y],
          [x + g, y + (g * (iso - v1)) / (v2 - v1)],
          [x + (g * (iso - v3)) / (v2 - v3), y + g],
          [x, y + (g * (iso - v0)) / (v3 - v0)],
        ];
        const seg = (p: number, q: number) => {
          c.moveTo(e[p][0], e[p][1]);
          c.lineTo(e[q][0], e[q][1]);
        };
        switch (k) {
          case 1: case 14: seg(3, 0); break;
          case 2: case 13: seg(0, 1); break;
          case 3: case 12: seg(3, 1); break;
          case 4: case 11: seg(1, 2); break;
          case 6: case 9: seg(0, 2); break;
          case 7: case 8: seg(3, 2); break;
          case 5: seg(3, 0); seg(1, 2); break;
          case 10: seg(0, 1); seg(2, 3); break;
        }
      }
    c.stroke();
  }
};

// ================================ DOTS ================================

const hexGrid = (w: number, h: number, g: number, fn: (x: number, y: number, i: number, j: number) => void) => {
  const rh = g * 0.866;
  for (let j = -1; j * rh < h + g; j++) for (let i = -1; i * g < w + g; i++) fn(i * g + (j % 2 ? g / 2 : 0), j * rh, i, j);
};

// halftone dots swelling along a diagonal wave
const halftoneWave: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const g = 4.4 * u;
  c.fillStyle = P.fg;
  c.beginPath();
  hexGrid(w, h, g, (x, y) => {
    const v = 0.5 + 0.5 * Math.sin((TAU * t) / 3 - ((x / w) * 1.2 + (y / h) * 2.2) * Math.PI);
    dot(c, x, y, g * 0.5 * Math.pow(v, 1.4));
  });
  c.fill();
};

// halftone lit by three orbiting, breathing sources
const halftoneBloom: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const g = 3.4 * u;
  const src = [0, 1, 2].map((k) => {
    const a = (TAU * t * [1, -1, 2][k]) / LOOP + k * 2.1;
    return {
      x: w / 2 + Math.cos(a) * w * [0.28, 0.2, 0.1][k],
      y: h / 2 + Math.sin(a) * h * [0.25, 0.18, 0.3][k],
      s: Math.min(w, h) * [0.26, 0.2, 0.15][k] * (1 + 0.2 * Math.sin((TAU * t) / 4 + k * 2)),
    };
  });
  c.fillStyle = P.fg;
  c.beginPath();
  hexGrid(w, h, g, (x, y) => {
    let v = 0;
    for (const s of src) v = Math.max(v, Math.exp(-((x - s.x) ** 2 + (y - s.y) ** 2) / (s.s * s.s)));
    if (v > 0.03) dot(c, x, y, g * 0.52 * v);
  });
  c.fill();
};

// polar dot field with a ripple running outward (position and size)
const dotRipple: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const sp = 4.2 * u;
  const R = Math.hypot(w, h) / 2;
  c.fillStyle = P.fg;
  c.beginPath();
  dot(c, cx, cy, 1.2 * u);
  for (let r = sp; r < R; r += sp) {
    const ph = r / (10 * u) - (TAU * t) / 2;
    const rr = r + 1.4 * u * Math.sin(ph);
    const sz = (0.3 + 0.7 * (0.5 + 0.5 * Math.cos(ph))) * 1.15 * u;
    const n = Math.round((TAU * r) / sp);
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n + r * 0.01;
      dot(c, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, sz);
    }
  }
  c.fill();
};

// golden-angle spiral turning once per loop; size wave runs out from the core
const phyllotaxis: Draw = (c, w, h, t, P) => {
  const cx = w / 2;
  const cy = h / 2;
  const N = 1100;
  const k = Math.hypot(w, h) / 2 / Math.sqrt(N);
  const GA = Math.PI * (3 - Math.sqrt(5));
  const rot = (TAU * t) / LOOP;
  for (const pass of [0, 1]) {
    c.fillStyle = pass ? P.fg2 : P.fg;
    c.beginPath();
    for (let i = 1; i < N; i++) {
      if ((i % 21 === 0 ? 1 : 0) !== pass) continue;
      const r = k * Math.sqrt(i);
      const a = i * GA + rot;
      const s = k * 0.42 * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin((TAU * t) / 3 - Math.sqrt(i) * 0.5)));
      dot(c, cx + Math.cos(a) * r, cy + Math.sin(a) * r, s);
    }
    c.fill();
  }
};

// two polka layers drifting in opposite directions by whole repeats
const polkaDrift: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const g2 = 5 * u;
  const o2 = phase(t, 3) * g2;
  c.fillStyle = P.mid;
  c.beginPath();
  for (let y = -g2; y < h + g2; y += g2) for (let x = -g2; x < w + g2; x += g2) dot(c, x - o2, y + o2, 0.6 * u);
  c.fill();
  const g = 11 * u;
  const rh = g * 0.866;
  const p = phase(t, 6);
  // one spacing across and two rows down per period: hex parity is kept
  const ox = p * g;
  const oy = p * 2 * rh;
  c.fillStyle = P.fg;
  c.beginPath();
  for (let j = -3; j * rh < h + 3 * rh; j++)
    for (let i = -2; i * g < w + 2 * g; i++) dot(c, i * g + (mod(j, 2) ? g / 2 : 0) + ox, j * rh + oy - 2 * rh, 2.3 * u);
  c.fill();
};

// radar sweep lighting a dot grid; brightness binned so the fills batch
const dotSweep: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const g = 4.6 * u;
  const A = (TAU * t) / 4;
  const BINS = 10;
  const paths: Path2D[] = Array.from({length: BINS}, () => new Path2D());
  for (let y = g / 2; y < h; y += g)
    for (let x = g / 2; x < w; x += g) {
      const since = mod(A - Math.atan2(y - cy, x - cx), TAU);
      const v = Math.exp(-since * 1.3);
      const b = Math.min(BINS - 1, Math.floor(v * BINS));
      const r = (0.22 + 0.78 * v) * g * 0.3;
      paths[b].moveTo(x + r, y);
      paths[b].arc(x, y, r, 0, TAU);
    }
  paths.forEach((p, b) => {
    c.fillStyle = mix(P.mid, P.fg, (b + 0.5) / BINS);
    c.fill(p);
  });
  c.strokeStyle = rgba(P.mid, 0.9);
  c.lineWidth = 0.25 * u;
  c.beginPath();
  for (let r = 15 * u; r < Math.hypot(w, h) / 2; r += 15 * u) {
    c.moveTo(cx + r, cy);
    c.arc(cx, cy, r, 0, TAU);
  }
  c.stroke();
};

// columns of square pixels falling with fading trails, snapped to the grid
const pixelRain: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const g = 3.4 * u;
  const cols = Math.ceil(w / g);
  const rows = Math.ceil(h / g);
  const sz = g * 0.8;
  for (let i = 0; i < cols; i++) {
    for (const d of [0, 1]) {
      const per = [2, 3, 4][Math.floor(rand(i, 1 + d) * 3)];
      const L = 6 + Math.floor(rand(i, 3 + d) * 16);
      const head = Math.floor(phase(t, per, rand(i, 5 + d)) * (rows + L));
      for (let k = 0; k < L; k++) {
        const r = head - k;
        if (r < 0 || r >= rows) continue;
        const a = Math.pow(1 - k / L, 1.6);
        c.fillStyle = k === 0 ? P.fg2 : rgba(P.fg, a * 0.9);
        c.fillRect(i * g + (g - sz) / 2, r * g + (g - sz) / 2, sz, sz);
      }
    }
  }
};

// concentric orbits; inner orbits turn faster (whole turns per loop), comet tails
const orbitDots: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const R = Math.min(w, h) * 0.065;
  c.lineCap = 'round';
  for (let k = 1; k <= 7; k++) {
    const r = k * R;
    c.strokeStyle = P.mid;
    c.lineWidth = 0.25 * u;
    c.beginPath();
    c.arc(cx, cy, r, 0, TAU);
    c.stroke();
    const turns = (8 - k) * (k % 2 ? 1 : -1);
    const m = 1 + (k % 3);
    for (let j = 0; j < m; j++) {
      const a = (TAU * turns * t) / LOOP + (j * TAU) / m + k;
      const dir = Math.sign(turns);
      for (let s = 0; s < 8; s++) {
        c.strokeStyle = rgba(P.fg, (1 - s / 8) * 0.55);
        c.lineWidth = (1.1 - s * 0.1) * u;
        c.beginPath();
        c.arc(cx, cy, r, a - dir * (s + 1) * 0.06, a - dir * s * 0.06, dir < 0);
        c.stroke();
      }
      c.fillStyle = j === 0 && k % 2 ? P.fg2 : P.fg;
      c.beginPath();
      dot(c, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.2 * u);
      c.fill();
    }
  }
};

// ================================ SHAPES ================================

// motif in a unit cell [-0.5, 0.5]²
const motif = (c: CanvasRenderingContext2D, kind: number, s: number) => {
  c.beginPath();
  if (kind === 0) {
    c.moveTo(-s / 2, -s / 2);
    c.arc(-s / 2, -s / 2, s, 0, Math.PI / 2);
  } else if (kind === 1) {
    c.moveTo(-s / 2, 0);
    c.arc(0, 0, s / 2, Math.PI, TAU);
  } else if (kind === 2) {
    dot(c, 0, 0, s * 0.32);
  } else if (kind === 3) {
    poly(c, [[-s / 2, -s / 2], [s / 2, -s / 2], [-s / 2, s / 2]]);
  } else {
    c.moveTo(-s / 2, -s / 2);
    c.arc(-s / 2, -s / 2, s / 2, 0, Math.PI / 2);
    c.moveTo(s / 2, s / 2);
    c.arc(s / 2, s / 2, s / 2, Math.PI, Math.PI * 1.5);
  }
  c.closePath();
  c.fill();
};

// Bauhaus tiles turning a quarter every 3 s (4 per loop), overshoot, staggered
const bauhausGrid: Draw = (c, w, h, t, P) => {
  const cs = w / 4;
  const rows = Math.ceil(h / cs);
  const oy = (h - rows * cs) / 2;
  const cellBg = [P.bg, P.mid, P.bg];
  const ink = [P.fg, P.fg2, P.fg];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < 4; i++) {
      const id = j * 4 + i;
      const x = i * cs;
      const y = oy + j * cs;
      c.fillStyle = cellBg[Math.floor(rand(id, 1) * 3)];
      c.fillRect(x, y, cs + 0.5, cs + 0.5);
      const dir = rand(id, 2) < 0.5 ? 1 : -1;
      const q = stepper(t, 3, -(i + j) * 0.06, (k) => ease.outBack(win(k, 0, 0.32), 1.4));
      c.save();
      c.beginPath();
      c.rect(x, y, cs, cs);
      c.clip();
      c.translate(x + cs / 2, y + cs / 2);
      c.rotate(dir * q * (Math.PI / 2) + Math.floor(rand(id, 3) * 4) * (Math.PI / 2));
      c.fillStyle = ink[Math.floor(rand(id, 4) * 3)];
      motif(c, Math.floor(rand(id, 5) * 5), cs);
      c.restore();
    }
};

// Truchet quarter arcs; dashes flow along them by whole dash repeats
const truchetFlow: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const g = 10 * u;
  const q = (Math.PI * g) / 4;
  const path = new Path2D();
  for (let y = 0; y < h + g; y += g)
    for (let x = 0; x < w + g; x += g) {
      const flip = rand(Math.floor(x / g) * 131 + Math.floor(y / g), 1) < 0.5;
      if (flip) {
        path.moveTo(x + g / 2, y);
        path.arc(x, y, g / 2, 0, Math.PI / 2);
        path.moveTo(x + g / 2, y + g);
        path.arc(x + g, y + g, g / 2, Math.PI, Math.PI * 1.5);
      } else {
        path.moveTo(x + g, y + g / 2);
        path.arc(x + g, y, g / 2, Math.PI / 2, Math.PI);
        path.moveTo(x, y + g / 2);
        path.arc(x, y + g, g / 2, Math.PI * 1.5, TAU);
      }
    }
  c.lineCap = 'round';
  c.strokeStyle = P.mid;
  c.lineWidth = 1.6 * u;
  c.stroke(path);
  // butt caps on the dashes: each arc is exactly one dash period long, so a
  // round cap turns the sliver of dash born at an arc's end into a popping dot
  c.lineCap = 'butt';
  c.setLineDash([q * 0.5, q * 0.5]);
  c.lineDashOffset = -phase(t, 1.5) * q;
  c.strokeStyle = P.fg;
  c.lineWidth = 1.6 * u;
  c.stroke(path);
  c.setLineDash([]);
};

// circles popping in a ring wave: spring in, hold, shrink out, rest
const circlePop: Draw = (c, w, h, t, P) => {
  const cs = w / 6;
  const rows = Math.ceil(h / cs) + 1;
  const oy = (h - rows * cs) / 2;
  const cols = [P.fg, P.fg2, P.mid];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < 6; i++) {
      const x = (i + 0.5) * cs;
      const y = oy + (j + 0.5) * cs;
      const d = Math.hypot(x - w / 2, y - h / 2) / cs;
      const p = phase(t, 3, -d * 0.07);
      const s = ease.spring(win(p, 0, 0.3), 1.6, 4) * (1 - ease.inCubic(win(p, 0.62, 0.82)));
      if (s <= 0.002) continue;
      c.fillStyle = cols[(i + j) % 3];
      c.beginPath();
      dot(c, x, y, cs * 0.4 * s);
      c.fill();
    }
};

const shapeAt = (c: CanvasRenderingContext2D, kind: number, r: number) => {
  c.beginPath();
  if (kind === 0) dot(c, 0, 0, r);
  else if (kind === 1) poly(c, ngon(0, 0, r * 1.15, 3));
  else if (kind === 2) c.rect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
  else if (kind === 3) {
    c.rect(-r, -r * 0.3, r * 2, r * 0.6);
    c.rect(-r * 0.3, -r, r * 0.6, r * 2);
  } else poly(c, ngon(0, 0, r, 5, 0, 0.5));
};

// assorted shapes rising past the frame; off-screen wrap, whole turns per period
const floatingShapes: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const m = 14 * u;
  for (let i = 0; i < 28; i++) {
    const per = rand(i, 1) < 0.5 ? 6 : 12;
    const r = (2.5 + rand(i, 2) * 6) * u;
    const y = h + m - phase(t, per, rand(i, 3)) * (h + 2 * m);
    const x = rand(i, 4) * w + 3 * u * Math.sin((TAU * t) / per + i);
    const kind = Math.floor(rand(i, 5) * 5);
    const ring = rand(i, 6) < 0.35;
    const col = [P.fg, P.fg2, P.mid][Math.floor(rand(i, 7) * 3)];
    c.save();
    c.translate(x, y);
    c.rotate(((rand(i, 8) < 0.5 ? 1 : -1) * TAU * t) / per);
    shapeAt(c, kind, r);
    if (ring) {
      c.strokeStyle = col;
      c.lineWidth = 0.7 * u;
      c.stroke();
    } else {
      c.fillStyle = col;
      c.fill();
    }
    c.restore();
  }
};

// mirrored wedge, 8-fold; content streams outward by whole periods
const kaleidoscope: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const n = 8;
  const wa = TAU / n;
  const R = Math.hypot(w, h) / 2;
  for (let s = 0; s < n; s++) {
    c.save();
    c.translate(cx, cy);
    c.rotate(s * wa + (TAU * t) / LOOP / 2);
    if (s % 2) c.scale(1, -1);
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, R, -0.001, wa + 0.001);
    c.closePath();
    c.clip();
    for (let i = 0; i < 9; i++) {
      const p = phase(t, 3, i / 9);
      const r = Math.pow(p, 1.6) * R;
      const a = wa * (0.15 + 0.7 * rand(i, 1));
      const sz = (1 + 9 * p) * u * clamp01(p / 0.08);
      c.save();
      c.translate(Math.cos(a) * r, Math.sin(a) * r);
      c.rotate(TAU * p);
      c.fillStyle = [P.fg, P.fg2, P.mid][i % 3];
      shapeAt(c, i % 3, sz);
      c.fill();
      c.restore();
    }
    c.restore();
  }
};

// hexagon rings at the camera; two rings per period keeps the colour alternation
const shapeTunnel: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const f = Math.min(w, h) * 0.12;
  const s = phase(t, 3);
  c.lineJoin = 'round';
  for (let k = 40; k >= 0; k--) {
    const z = (k + 1 - 2 * s) * 0.22;
    if (z < 0.08) continue;
    const r = (f * 1.0) / z;
    if (r > Math.hypot(w, h)) continue;
    const a = clamp01((8.5 - z) / 2);
    c.strokeStyle = rgba(mod(k, 2) ? P.fg2 : P.fg, a);
    c.lineWidth = Math.min(6 * u, (0.05 * f) / z);
    c.beginPath();
    poly(c, ngon(cx, cy, r, 6, z * 0.6 + (TAU / 6) * (t / LOOP)));
    c.stroke();
  }
};

// confetti falling with flutter (flip = cos of an integer frequency per loop)
const confettiFall: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const m = 6 * u;
  for (let i = 0; i < 120; i++) {
    const per = [4, 6, 12][Math.floor(rand(i, 1) * 3)];
    const y = -m + phase(t, per, rand(i, 2)) * (h + 2 * m);
    const x = rand(i, 3) * w + 4 * u * Math.sin((TAU * t) / per + i);
    const nf = [2, 3, 4][Math.floor(rand(i, 4) * 3)];
    const flip = Math.cos((TAU * nf * t) / LOOP * 3 + i);
    const col = [P.fg, P.fg2, P.mid, P.fg][Math.floor(rand(i, 5) * 4)];
    c.save();
    c.translate(x, y);
    c.rotate(rand(i, 6) * TAU + (TAU * t) / per);
    c.scale(1, flip);
    c.fillStyle = col;
    c.beginPath();
    if (rand(i, 7) < 0.25) dot(c, 0, 0, 1 * u);
    else c.rect(-1.6 * u, -0.8 * u, 3.2 * u, 1.6 * u);
    c.fill();
    c.restore();
  }
};

// pinwheels turning in quarter steps (4 per loop), checkerboard directions
const pinwheels: Draw = (c, w, h, t, P) => {
  const cs = w / 4;
  const rows = Math.ceil(h / cs);
  const oy = (h - rows * cs) / 2;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < 4; i++) {
      const dir = (i + j) % 2 ? 1 : -1;
      const q = stepper(t, 3, -(i * 0.05 + j * 0.03), (k) => ease.outBack(win(k, 0, 0.4), 1.6));
      c.save();
      c.translate((i + 0.5) * cs, oy + (j + 0.5) * cs);
      c.rotate((dir * q * Math.PI) / 2);
      const r = cs * 0.42;
      for (let b = 0; b < 4; b++) {
        c.rotate(Math.PI / 2);
        c.fillStyle = b % 2 ? P.fg2 : P.fg;
        c.beginPath();
        poly(c, [[0, 0], [r, 0], [0, -r]]);
        c.fill();
      }
      c.restore();
    }
};

// ================================ MINIMAL ================================

const breathingCircle: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const R = Math.min(w, h) * 0.22 * (1 + 0.1 * ease.inOutSine(0.5 - 0.5 * Math.cos((TAU * t) / 4)));
  for (let k = 0; k < 3; k++) {
    const p = phase(t, 4, k / 3);
    c.strokeStyle = rgba(P.fg, 0.7 * (1 - p));
    c.lineWidth = 0.45 * u;
    c.beginPath();
    c.arc(cx, cy, R * (1 + ease.outCubic(p) * 1.6), 0, TAU);
    c.stroke();
  }
  c.fillStyle = P.fg;
  c.beginPath();
  dot(c, cx, cy, R);
  c.fill();
};

// three panels whose gutters ease between positions, with holds
const splitPanels: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const tri = (p: number) => (p < 0.5 ? ease.inOutCubic(win(p, 0.05, 0.4)) : 1 - ease.inOutCubic(win(p, 0.55, 0.9)));
  const xs = w * lerp(0.36, 0.64, tri(phase(t, 6)));
  const ys = h * lerp(0.3, 0.7, tri(phase(t, 6, 0.25)));
  const gap = 0.8 * u;
  c.fillStyle = P.fg;
  c.fillRect(0, 0, xs - gap, h);
  c.fillStyle = P.mid;
  c.fillRect(xs + gap, 0, w - xs - gap, ys - gap);
  c.fillStyle = P.fg2;
  c.fillRect(xs + gap, ys + gap, w - xs - gap, h - ys - gap);
  c.fillStyle = P.bg;
  c.beginPath();
  dot(c, xs, ys, 3 * u);
  c.fill();
};

const arcRotation: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const cx = w / 2;
  const cy = h / 2;
  c.lineCap = 'round';
  for (let k = 0; k < 7; k++) {
    const r = Math.min(w, h) * (0.1 + k * 0.055);
    const len = (0.25 + rand(k, 1) * 0.5) * TAU;
    const dir = k % 2 ? 1 : -1;
    const q = stepper(t, 3, -k * 0.045, (p) => ease.inOutCubic(win(p, 0, 0.55)));
    const a0 = dir * q * (Math.PI / 2) + rand(k, 2) * TAU;
    c.strokeStyle = [P.fg, P.fg2, P.mid][k % 3];
    c.lineWidth = 2.6 * u;
    c.beginPath();
    c.arc(cx, cy, r, a0, a0 + len);
    c.stroke();
  }
};

// diagonal stripes stepping one repeat every 3 s, ease in-out with a hold
const slidingStripes: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const rep = 14 * u;
  const off = stepper(t, 3, 0, (p) => ease.inOutCubic(win(p, 0, 0.5))) * rep;
  const D = Math.hypot(w, h);
  c.save();
  c.translate(w / 2, h / 2);
  c.rotate(-Math.PI / 4);
  c.fillStyle = P.fg;
  for (let x = -D - rep + mod(off, rep); x < D; x += rep) c.fillRect(x, -D, rep * 0.38, 2 * D);
  c.fillStyle = P.mid;
  for (let x = -D - rep - mod(off * 0.5, rep); x < D; x += rep) c.fillRect(x + rep * 0.62, -D, rep * 0.08, 2 * D);
  c.restore();
};

const nestedSquares: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const S = Math.min(w, h) * 0.86;
  for (let k = 0; k < 10; k++) {
    const s = S * Math.pow(0.8, k);
    const q = stepper(t, 3, -k * 0.035, (p) => ease.outBack(win(p, 0, 0.4), 1.2));
    c.save();
    c.translate(cx, cy);
    c.rotate((q * Math.PI) / 2 + k * 0.08);
    c.beginPath();
    c.rect(-s / 2, -s / 2, s, s);
    if (k === 9) {
      c.fillStyle = P.fg;
      c.fill();
    } else {
      c.strokeStyle = k % 3 === 2 ? P.fg2 : P.fg;
      c.lineWidth = 0.7 * u;
      c.stroke();
    }
    c.restore();
  }
};

// three soft fields drifting on closed paths; restrained (a light, not decoration)
const softOrbs: Draw = (c, w, h, t, P) => {
  const cols = [P.fg, P.fg, mix(P.fg, P.fg2, 0.45)];
  for (let k = 0; k < 3; k++) {
    const x = w * (0.5 + 0.32 * loopNoise(t, k * 7 + 1, 12));
    const y = h * (0.5 + 0.3 * loopNoise(t, k * 7 + 4, 12));
    glow(c, x, y, Math.min(w, h) * [0.8, 0.55, 0.35][k], cols[k], [0.45, 0.3, 0.22][k]);
  }
};

const singleWave: Draw = (c, w, h, t, P) => {
  const u = U(w, h);
  const cy = h / 2;
  const A = h * 0.07 * (0.75 + 0.25 * Math.sin((TAU * t) / 6));
  const y = (x: number, ph: number) => cy + A * Math.sin((x / w) * TAU * 1.2 - (TAU * t) / 3 + ph);
  c.lineCap = 'round';
  c.strokeStyle = P.mid;
  c.lineWidth = 0.8 * u;
  c.beginPath();
  for (let x = 0; x <= w; x += 6) (x ? c.lineTo : c.moveTo).call(c, x, y(x, 1.1) + 6 * u);
  c.stroke();
  c.strokeStyle = P.fg;
  c.lineWidth = 2.2 * u;
  c.beginPath();
  for (let x = 0; x <= w; x += 6) (x ? c.lineTo : c.moveTo).call(c, x, y(x, 0));
  c.stroke();
  c.fillStyle = P.fg2;
  c.beginPath();
  dot(c, w / 2, y(w / 2, 0), 2.4 * u);
  c.fill();
};

// one motif, quarter turns travelling across the grid as a wave
const quarterTurns: Draw = (c, w, h, t, P) => {
  const cs = w / 6;
  const rows = Math.ceil(h / cs);
  const oy = (h - rows * cs) / 2;
  c.fillStyle = P.fg;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < 6; i++) {
      const q = stepper(t, 3, -(i + j) * 0.035, (p) => ease.outBack(win(p, 0, 0.3), 1.3));
      c.save();
      c.translate((i + 0.5) * cs, oy + (j + 0.5) * cs);
      c.rotate((q + ((i + j) % 2)) * (Math.PI / 2));
      c.beginPath();
      c.moveTo(-cs / 2, -cs / 2);
      c.arc(-cs / 2, -cs / 2, cs, 0, Math.PI / 2);
      c.closePath();
      c.fill();
      c.restore();
    }
};

export const BACKGROUNDS: Record<string, {family: string; draw: Draw}> = {
  perspectiveFloor: {family: 'depth', draw: perspectiveFloor},
  gridTunnel: {family: 'depth', draw: gridTunnel},
  waveRidges: {family: 'depth', draw: waveRidges},
  dotTunnel: {family: 'depth', draw: dotTunnel},
  infiniteZoom: {family: 'depth', draw: infiniteZoom},
  warpStars: {family: 'depth', draw: warpStars},
  isometricCubes: {family: 'depth', draw: isometricCubes},
  gyroRings: {family: 'depth', draw: gyroRings},
  speedLines: {family: 'lines', draw: speedLines},
  sineStack: {family: 'lines', draw: sineStack},
  lineBurst: {family: 'lines', draw: lineBurst},
  flowLines: {family: 'lines', draw: flowLines},
  stripeTwist: {family: 'lines', draw: stripeTwist},
  moire: {family: 'lines', draw: moire},
  scanBars: {family: 'lines', draw: scanBars},
  contours: {family: 'lines', draw: contours},
  halftoneWave: {family: 'dots', draw: halftoneWave},
  halftoneBloom: {family: 'dots', draw: halftoneBloom},
  dotRipple: {family: 'dots', draw: dotRipple},
  phyllotaxis: {family: 'dots', draw: phyllotaxis},
  polkaDrift: {family: 'dots', draw: polkaDrift},
  dotSweep: {family: 'dots', draw: dotSweep},
  pixelRain: {family: 'dots', draw: pixelRain},
  orbitDots: {family: 'dots', draw: orbitDots},
  bauhausGrid: {family: 'shapes', draw: bauhausGrid},
  truchetFlow: {family: 'shapes', draw: truchetFlow},
  circlePop: {family: 'shapes', draw: circlePop},
  floatingShapes: {family: 'shapes', draw: floatingShapes},
  kaleidoscope: {family: 'shapes', draw: kaleidoscope},
  shapeTunnel: {family: 'shapes', draw: shapeTunnel},
  confettiFall: {family: 'shapes', draw: confettiFall},
  pinwheels: {family: 'shapes', draw: pinwheels},
  breathingCircle: {family: 'minimal', draw: breathingCircle},
  splitPanels: {family: 'minimal', draw: splitPanels},
  arcRotation: {family: 'minimal', draw: arcRotation},
  slidingStripes: {family: 'minimal', draw: slidingStripes},
  nestedSquares: {family: 'minimal', draw: nestedSquares},
  softOrbs: {family: 'minimal', draw: softOrbs},
  singleWave: {family: 'minimal', draw: singleWave},
  quarterTurns: {family: 'minimal', draw: quarterTurns},
};

