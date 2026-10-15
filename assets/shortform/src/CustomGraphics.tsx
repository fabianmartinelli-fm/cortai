/**
 * CustomGraphics — the ONE file you edit in Phase 2, and ONLY when a spoken
 * word calls for a bespoke motion graphic instead of a stock image (e.g.
 * "animações" → animated shapes, "roteiro" → a typewriter script sheet,
 * "gráfico" → a growing chart). Everything else is data in edit-data.json.
 *
 * Default: renders nothing. To add graphics, build components here (worked
 * examples below — same upper-zone card motif as the image inserts) and mount
 * them in <CustomGraphics/> with their own <Sequence from/durationInFrames>.
 *
 * Timings: get the payoff word's timestamp from the cut transcript and land
 * the animation on it. Keep 0.5–2s per accent; whoosh on entry, pop on shapes.
 */
import {
  AbsoluteFill,
  Sequence,
  Img,
  Video,
  OffthreadVideo,
  staticFile,
  interpolate,
  Easing,
  useCurrentFrame,
  useVideoConfig,
  spring,
} from 'remotion';
import {loadFont} from '@remotion/google-fonts/Poppins';
import {Sfx, DynamicVideo, cameraAt} from './Main';
import {PresetBackdrop, ACCENT} from './Stage';
import type {Scene} from './Stage';
import editData from '../public/edit-data.json';
import personData from '../public/person_box.json';

const {fontFamily} = loadFont('normal', {weights: ['400', '600', '900']});
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// ============ MOUNT POINT (edit this) ==========================================
// STYLE "TELA DIVIDIDA" (split screen) — driven by edit-data.json `splitInserts`.
// Leave the array out and this renders nothing, as before.
type SplitInsert = {
  src: string;
  start: number;
  end: number;
  fit?: 'cover' | 'contain';
  bandH?: number;
  layout?: 'top' | 'bottom';
};

// Two variants of one idea — both PIN THE FACE to a fixed region and give the
// rest of the frame to the image:
//   'top'    "Tela dividida"   — art on top, head raised underneath
//   'bottom' "Tela dividida 2" — head held high, art underneath
// The zoom/focus pair is what pins the face and is NOT interchangeable between
// them. `focusY` is a SOURCE y that lands at the top of the video window, so a
// point y_src renders at (y_src - focusY) * zoom.
//   top:    the head must be lifted out of the source's headroom → zoom in hard.
//   bottom: that headroom is the point — it is what puts the face under the
//           frame edge instead of in the middle.
// MEASURE THE SOURCE before trusting these numbers: ffmpeg a frame out of
// cut.mp4, read the hair-top and chin y, and set focusY so the head lands where
// the user asked. The values below fit a head ~660px tall starting at y 455.
const LAYOUT = {
  top: {zoom: 1.25, focusY: 400},
  bottom: {zoom: 1.0, focusY: 225},
} as const;

// A cut transition: a light beam whips across the frame while a short flash
// blooms, with a click on the cut. Data, not JSX — `transitions` in
// edit-data.json — so the windows stay visible to the preview timeline and
// retimeable without touching code.
type CutFlash = {
  at: number; intensity?: number; sfx?: string; volume?: number; kind?: 'beam' | 'white' | 'zoom' | 'glitch' | 'mask';
  // kind "mask" only (see MASK REVEAL below)
  shape?: 'silhouette' | 'circle' | 'diagonal'; frames?: number; bg?: Scene['bg'];
};

export const CustomGraphics: React.FC = () => {
  const d = editData as {
    splitInserts?: SplitInsert[];
    transitions?: CutFlash[];
    hookScrim?: HookScrimData;
    sceneTexts?: SceneText[];
  };
  const splits = d.splitInserts ?? [];
  const flashes = (d.transitions ?? []).filter((t) => t.kind !== 'mask');
  const masks = (d.transitions ?? []).filter((t) => t.kind === 'mask');
  return (
    <>
      {d.hookScrim ? <HookScrim {...d.hookScrim} /> : null}
      {splits.length ? <SplitScreen items={splits} /> : null}
      {(d.sceneTexts ?? []).map((t, i) => (
        <SceneTextCard key={i} {...t} />
      ))}
      {masks.map((t, i) => (
        <MaskReveal key={`mr${i}`} t={t} />
      ))}
      {flashes.length ? <CutFlashes items={flashes} /> : null}
    </>
  );
};

// ============ HOOK SCRIM ======================================================
// Soft darkening at the top while the headline is up, so it reads over a bright
// wall. On from frame 0 with the headline: the first frame is the cover.
// Data: `hookScrim: {end, opacity}`.
type HookScrimData = {end: number; opacity?: number};
const HookScrim: React.FC<HookScrimData> = ({end, opacity = 0.55}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const e = Math.round(end * fps);
  const o = interpolate(frame, [e - 6, e], [opacity, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  if (frame > e) return null;
  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        opacity: o,
        background: 'linear-gradient(180deg, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.75) 22%, rgba(0,0,0,0) 45%)',
      }}
    />
  );
};

// ============ SCENE TEXTS (textos na tela) ===================================
// The key line of each beat, written by the user, on a card in the upper zone
// (face stays clear, captions own the lower third). Data, not JSX:
// `sceneTexts: [{text, start, end, accent?}]` — seconds on the cut timeline.
// `accent` is a substring painted in the accent colour (the number, the name).
type SceneText = {text: string; start: number; end: number; accent?: string; top?: number};
const SCENE_ACC: string =
  (editData as {captions?: {accent?: string}}).captions?.accent ?? '#ff5200';
const SceneTextCard: React.FC<SceneText> = ({text, start, end, accent, top = 250}) => {
  const {fps} = useVideoConfig();
  const from = Math.round(start * fps) + VIDEO_LAG;
  const dur = Math.max(1, Math.round((end - start) * fps));
  return (
    <Sequence from={from} durationInFrames={dur} layout="none">
      <SceneTextInner text={text} accent={accent} total={dur} top={top} />
    </Sequence>
  );
};
const SceneTextInner: React.FC<{text: string; accent?: string; total: number; top: number}> = ({text, accent, total, top}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pop = spring({frame: f, fps, config: {damping: 16, stiffness: 210, mass: 0.7}});
  const out = interpolate(f, [total - 7, total], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const i = accent ? text.indexOf(accent) : -1;
  const body =
    i < 0 ? (
      text
    ) : (
      <>
        {text.slice(0, i)}
        <span style={{color: SCENE_ACC}}>{accent}</span>
        {text.slice(i + accent!.length)}
      </>
    );
  return (
    <AbsoluteFill style={{alignItems: 'center', justifyContent: 'flex-start', paddingTop: top, pointerEvents: 'none'}}>
      <div
        style={{
          maxWidth: 820,
          background: 'rgba(14,15,19,0.9)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: 26,
          padding: '22px 38px 26px',
          fontFamily,
          fontWeight: 900,
          fontSize: 54,
          lineHeight: 1.12,
          letterSpacing: -1,
          color: '#fff',
          textAlign: 'center',
          boxShadow: '0 22px 60px rgba(0,0,0,0.5)',
          opacity: Math.min(clamp(pop * 1.4, 0, 1), out),
          scale: String(0.9 + 0.1 * pop),
          translate: `0px ${(1 - pop) * 26}px`,
        }}
      >
        {body}
      </div>
      <Sequence from={0} durationInFrames={10} layout="none">
        <Sfx src="whoosh.mp3" volume={0.09} />
      </Sequence>
    </AbsoluteFill>
  );
};

// ============ CUT FLASH =======================================================
// A transition accent ON a cut. Data, not JSX: `transitions[]` in edit-data.json
// (one {at} per cut, `at` exactly as segments.json states it) plus one
// `transitionStyle` for the whole video, picked on the Estilo card:
//   kind:     beam (light beam whip) · white (flash to white) ·
//             zoom (radial speed burst) · glitch (RGB slice jitter)
//   strength: sutil · media · forte  → length + peak opacity
// A per-entry `kind` / `intensity` overrides the style for that one cut.
// It starts BEFORE the cut and peaks on it: a transition that begins on the cut
// frame reads as a flash after the fact; leading it makes the light look like
// the thing that caused the change.
// `at` + VIDEO_LAG lines it up with the frame the picture actually changes on.
type FlashKind = 'beam' | 'white' | 'zoom' | 'glitch';
type FlashStyle = {kind?: FlashKind; strength?: 'sutil' | 'media' | 'forte'};
const FLASH_STRENGTH = {
  sutil: {len: 7, lead: 2, k: 0.6},
  media: {len: 10, lead: 3, k: 0.85},
  forte: {len: 14, lead: 4, k: 1},
} as const;

const CutFlashes: React.FC<{items: CutFlash[]}> = ({items}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const style = ((editData as {transitionStyle?: FlashStyle}).transitionStyle ?? {}) as FlashStyle;
  const S = FLASH_STRENGTH[style.strength ?? 'media'] ?? FLASH_STRENGTH.media;

  const active = items.find((it) => {
    const c = Math.round(it.at * fps) + VIDEO_LAG;
    return frame >= c - S.lead && frame < c - S.lead + S.len;
  });
  if (!active) return null;

  const c = Math.round(active.at * fps) + VIDEO_LAG;
  const kind: FlashKind = (active.kind as FlashKind | undefined) ?? style.kind ?? 'beam'; // 'mask' never gets here
  const k = (active.intensity ?? 1) * S.k;
  const t0 = c - S.lead;
  const p = (frame - t0) / Math.max(1, S.len - 1); // 0..1 across the window
  const clampOpt = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
  // shared envelope: fast attack up to the cut, slower release after it
  const env = interpolate(frame, [t0, c, c + 1, t0 + S.len], [0, 1, 1, 0], clampOpt);

  let body: React.ReactNode = null;
  if (kind === 'white') {
    body = <AbsoluteFill style={{backgroundColor: '#fff', opacity: env * k}} />;
  } else if (kind === 'zoom') {
    // radial speed streaks rushing out from the centre + a soft core bloom
    const s = interpolate(p, [0, 1], [0.6, 1.9]);
    body = (
      <AbsoluteFill style={{overflow: 'hidden'}}>
        <AbsoluteFill
          style={{
            background:
              'repeating-conic-gradient(from 0deg at 50% 45%, rgba(255,255,255,0.9) 0deg 1.2deg, rgba(255,255,255,0) 1.2deg 7deg)',
            WebkitMaskImage: 'radial-gradient(circle at 50% 45%, transparent 18%, black 55%)',
            maskImage: 'radial-gradient(circle at 50% 45%, transparent 18%, black 55%)',
            transform: `scale(${s.toFixed(3)})`,
            opacity: env * k * 0.75,
            filter: 'blur(1.5px)',
            mixBlendMode: 'screen',
          }}
        />
        <AbsoluteFill
          style={{
            background: 'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.9), rgba(255,255,255,0) 60%)',
            opacity: env * k * 0.5,
            mixBlendMode: 'screen',
          }}
        />
      </AbsoluteFill>
    );
  } else if (kind === 'glitch') {
    // deterministic slices (hashed off frame + index — never Math.random: each
    // frame renders independently and a true random re-rolls every frame)
    const bars = Array.from({length: 9}, (_, i) => {
      const h = (Math.sin((frame + 1) * 12.9898 + i * 78.233) * 43758.5453) % 1;
      const r = Math.abs(h);
      return {top: r * height, hgt: 14 + ((i * 37) % 70), dx: (r - 0.5) * 120, cyan: i % 2 === 0};
    });
    body = (
      <AbsoluteFill style={{overflow: 'hidden', opacity: env * k}}>
        {bars.map((b, i) => (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: 0,
              top: b.top,
              width,
              height: b.hgt,
              transform: `translateX(${b.dx.toFixed(1)}px)`,
              background: b.cyan ? 'rgba(0,255,240,0.45)' : 'rgba(255,0,170,0.45)',
              mixBlendMode: 'screen',
            }}
          />
        ))}
        <AbsoluteFill style={{backgroundColor: '#fff', opacity: 0.18, mixBlendMode: 'screen'}} />
      </AbsoluteFill>
    );
  } else {
    // beam: a light beam whips across while a short bloom lands ON the cut
    const x = interpolate(p, [0, 1], [-1.35 * width, 1.35 * width]);
    const beam = interpolate(p, [0, 0.35, 1], [0, k, 0], clampOpt);
    const bloom = interpolate(frame, [c - 1, c, c + 2], [0, 0.5 * k, 0], clampOpt);
    body = (
      <>
        <AbsoluteFill style={{backgroundColor: '#fff', opacity: bloom, mixBlendMode: 'screen'}} />
        <AbsoluteFill style={{overflow: 'hidden'}}>
          <div
            style={{
              position: 'absolute',
              top: '-30%',
              left: 0,
              width: width * 0.46,
              height: '160%',
              transform: `translateX(${x.toFixed(1)}px) rotate(-18deg)`,
              background:
                'linear-gradient(90deg,rgba(255,255,255,0) 0%,rgba(255,255,255,0.95) 50%,rgba(255,255,255,0) 100%)',
              opacity: beam,
              mixBlendMode: 'screen',
              filter: 'blur(16px)',
            }}
          />
        </AbsoluteFill>
      </>
    );
  }

  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      {body}
      <Sequence from={c} durationInFrames={10} layout="none">
        <Sfx src={active.sfx ?? 'cut-click.mp3'} volume={active.volume ?? 0.9} />
      </Sequence>
    </AbsoluteFill>
  );
};

// ============ MASK REVEAL =====================================================
// A new scene background opens BEHIND the speaker, starting ON the cut:
// `transitions: [{at, kind: "mask", shape?, frames?, bg?}]`.
//   silhouette (default) — his own outline (person_box.json) grows out from the
//                          face until it fills the frame: the new world comes
//                          out of him
//   circle               — a disc from the face
//   diagonal             — a slanted edge sweeping left → right
// An accent rim rides the leading edge and dies as it lands. The speaker (matte)
// stays on top the whole time. `frames` 10–16 (default 14). The new background
// is `bg` or, by default, the bg of the `scenes[]` entry that starts at `at` —
// give that scene `transition: "cut"` so this reveal IS its entrance and it
// holds the new world after the last frame. Needs `matte.src` and person_box.
type PB = {rows: number; box: (number[] | null)[]; profile: (number[] | null)[][]};
const PBD = personData as unknown as PB;
const fx = (v: number) => v.toFixed(1);
const lerpN = (a: number, b: number, t: number) => a + (b - a) * t;
const closedCurve = (pts: [number, number][]) => {
  // closed Catmull-Rom → cubic Béziers
  const n = pts.length;
  let d = `M${fx(pts[0][0])} ${fx(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    d += ` C${fx(p1[0] + (p2[0] - p0[0]) / 6)} ${fx(p1[1] + (p2[1] - p0[1]) / 6)}, ${fx(p2[0] - (p3[0] - p1[0]) / 6)} ${fx(p2[1] - (p3[1] - p1[1]) / 6)}, ${fx(p2[0])} ${fx(p2[1])}`;
  }
  return d + ' Z';
};

// the silhouette outline at a global frame, in canvas px, scaled by g about (ox, oy)
function silhouette(gf: number, W: number, H: number, fps: number): {pts: [number, number][]; ox: number; oy: number} | null {
  const i = Math.max(0, Math.min((PBD.box?.length ?? 0) - 1, gf - VIDEO_LAG));
  const prof = PBD.profile?.[i];
  if (!prof) return null;
  const n = PBD.rows || prof.length;
  const {S, tx, ty} = cameraAt(gf, W, H, fps);
  const rows = prof.map((r, k) => (r ? {l: r[0], r: r[1], y: (k + 0.5) / n} : null)).filter((r): r is {l: number; r: number; y: number} => !!r);
  if (rows.length < 3) return null;
  const X = (x: number) => tx + x * W * S;
  const Y = (y: number) => ty + y * H * S;
  const top = rows[0];
  const left = rows.map((r): [number, number] => [X(r.l), Y(r.y)]);
  const right = rows.map((r): [number, number] => [X(r.r), Y(r.y)]).reverse();
  const last = rows[rows.length - 1];
  const pts: [number, number][] = [[X((top.l + top.r) / 2), Y(top.y - 0.6 / n)], ...left, [X(last.l), H + 80], [X(last.r), H + 80], ...right];
  // the face: middle of the head rows (top ~25% of the silhouette)
  const headRows = rows.slice(0, Math.max(2, Math.round(rows.length * 0.25)));
  const ox = X(headRows.reduce((s, r) => s + (r.l + r.r) / 2, 0) / headRows.length);
  const oy = Y(headRows[Math.floor(headRows.length / 2)].y);
  return {pts, ox, oy};
}

const MaskBgBody: React.FC<{bg: NonNullable<Scene['bg']>; cam?: Scene['bgCamera']}> = ({bg, cam}) => {
  const {width, height} = useVideoConfig();
  const a = cam?.from ?? {};
  const media: React.CSSProperties = {width, height, objectFit: 'cover'};
  const body =
    bg.kind === 'preset' ? <PresetBackdrop preset={bg.preset ?? 'studio'} />
      : bg.kind === 'color' ? <AbsoluteFill style={{background: bg.color ?? '#0b0d12'}} />
      : bg.kind === 'video' ? <OffthreadVideo src={staticFile(bg.src!)} muted style={media} />
      : <Img src={staticFile(bg.src!)} style={media} />;
  // the scene's own bgCamera start, so the hand-over to the scene is seamless
  return <AbsoluteFill style={{transform: `translate(${a.x ?? 0}px, ${a.y ?? 0}px) scale(${a.scale ?? 1})`, transformOrigin: '50% 50%'}}>{body}</AbsoluteFill>;
};

const MaskReveal: React.FC<{t: CutFlash}> = ({t}) => {
  const {fps} = useVideoConfig();
  const d = editData as {scenes?: Scene[]; matte?: {src: string}};
  const scene = (d.scenes ?? []).find((s) => s.bg && Math.abs(s.start - t.at) < 0.05);
  const bg = t.bg ?? scene?.bg;
  if (!bg || !d.matte) return null;
  const c = Math.round(t.at * fps) + VIDEO_LAG;
  const n = clamp(Math.round(t.frames ?? 14), 10, 16);
  return (
    <Sequence from={c} durationInFrames={n} layout="none">
      <MaskRevealInner t={t} c={c} n={n} bg={bg} cam={t.bg ? undefined : scene?.bgCamera} matte={d.matte.src} />
      {t.sfx ? <Sfx src={t.sfx} volume={t.volume ?? 0.2} /> : null}
    </Sequence>
  );
};

const MaskRevealInner: React.FC<{t: CutFlash; c: number; n: number; bg: NonNullable<Scene['bg']>; cam?: Scene['bgCamera']; matte: string}> = ({t, c, n, bg, cam, matte}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  // the last frame is fully open: the scene behind takes over on the next one
  const p = interpolate(f, [0, n - 1], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.45, 0, 0.3, 1)});
  const shape = t.shape ?? 'silhouette';
  const sil = shape === 'silhouette' ? silhouette(c + f, W, H, fps) : null;
  const ox = sil?.ox ?? W / 2;
  const oy = sil?.oy ?? H * 0.33;
  let d = '';
  if (sil) {
    // grow to the smallest scale that swallows the top corners and the sides
    const inside = (pts: [number, number][], x: number, y: number) => {
      let c = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i];
        const [xj, yj] = pts[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
      }
      return c;
    };
    const scaled = (g: number) => sil.pts.map(([x, y]): [number, number] => [ox + (x - ox) * g, oy + (y - oy) * g]);
    let G = 1.5;
    while (G < 14 && ![[0, 0], [W, 0], [0, oy], [W, oy]].every(([x, y]) => inside(scaled(G), x, y))) G += 0.25;
    d = closedCurve(scaled(Math.pow(G * 1.02, p))); // geometric: an even perceived speed
  } else if (shape === 'circle') {
    const R = Math.hypot(Math.max(ox, W - ox), Math.max(oy, H - oy)) * 1.02 * p;
    d = `M${fx(ox - R)} ${fx(oy)} a${fx(R)} ${fx(R)} 0 1 0 ${fx(2 * R)} 0 a${fx(R)} ${fx(R)} 0 1 0 ${fx(-2 * R)} 0 Z`;
  } else {
    const slant = H * 0.32;
    const x = -slant + (W + 2 * slant) * p;
    d = `M-10 -10 L${fx(x + slant)} -10 L${fx(x - slant)} ${H + 10} L-10 ${H + 10} Z`;
  }
  const rim = Math.sin(Math.PI * Math.min(1, p * 1.15)); // up, then gone as it lands
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      <DynamicVideo frameOffset={c} startFrom={c} muted />
      <AbsoluteFill style={{clipPath: p >= 0.999 ? undefined : `path('${d}')`}}>
        <MaskBgBody bg={bg} cam={cam} />
      </AbsoluteFill>
      {rim > 0.01 && p < 0.999 ? (
        <svg width={W} height={H} style={{position: 'absolute', inset: 0, filter: `drop-shadow(0 0 18px ${ACCENT})`}}>
          <path d={d} fill="none" stroke={ACCENT} strokeWidth={7} strokeLinejoin="round" opacity={0.9 * rim} />
        </svg>
      ) : null}
      <DynamicVideo src={matte} frameOffset={c} startFrom={c} transparent muted />
    </AbsoluteFill>
  );
};

// ============ SPLIT SCREEN ("tela dividida") ==================================
// Art on top, the talking head re-drawn underneath, seam at the subject's hairline.
//
// Each window gets a LOCAL clock so video inserts start at their own frame zero.
// The talking head still needs the GLOBAL composition frame, so its trimBefore is
// offset by the same window start. Keeping those clocks separate prevents the
// classic frozen-insert bug: passing the absolute timeline frame to the insert
// seeks beyond short media and leaves OffthreadVideo stuck on its last frame.
const SplitFrame: React.FC<{
  src: string;
  bandH: number;
  fit: 'cover' | 'contain';
  progress: number;
  layout: 'top' | 'bottom';
  baseStartFrame: number;
}> = ({src, bandH, fit, progress, layout, baseStartFrame}) => {
  // slow Ken-Burns so the band is not a dead still
  const artScale = 1 + 0.03 * progress;
  const {zoom, focusY} = LAYOUT[layout];
  const videoH = 1920 - bandH;
  const bandTop = layout === 'top' ? 0 : videoH;
  const videoTop = layout === 'top' ? bandH : 0;

  return (
    <AbsoluteFill style={{backgroundColor: '#0a0a0c'}}>
      <div style={{position: 'absolute', left: 0, top: videoTop, width: 1080, height: videoH, overflow: 'hidden'}}>
        <OffthreadVideo
          src={staticFile('cut.mp4')}
          muted
          trimBefore={baseStartFrame}
          style={{
            position: 'absolute',
            width: 1080 * zoom,
            height: 1920 * zoom,
            left: -(1080 * (zoom - 1)) / 2,
            top: -focusY * zoom,
          }}
        />
      </div>

      <div style={{position: 'absolute', left: 0, top: bandTop, width: 1080, height: bandH, overflow: 'hidden'}}>
        {/\.(mp4|mov|webm)$/i.test(src) ? (
          <Video
            src={staticFile(src)}
            muted
            loop
            style={{width: '100%', height: '100%', objectFit: fit, scale: String(artScale)}}
          />
        ) : (
          <Img
            src={staticFile(src)}
            style={{width: '100%', height: '100%', objectFit: fit, scale: String(artScale)}}
          />
        )}
        {/* Soft falloff into the seam — 'top' ONLY. There the caption sits ON the
            seam over the art and needs the darkening to stay legible. On
            'bottom' the caption sits above the seam over the video, so the same
            gradient only smears grey across the top of the photo. */}
        {layout === 'top' ? (
          <div
            style={{
              position: 'absolute',
              left: 0,
              bottom: 0,
              width: '100%',
              height: 110,
              background: 'linear-gradient(180deg,rgba(10,10,12,0),rgba(10,10,12,0.75))',
            }}
          />
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

// OffthreadVideo draws the source frame at or before frame/fps; on an exact frame
// boundary that lands one frame LATE, so the decoded picture changes one
// composition frame after the index says it should. Measured, not guessed: with
// the split disabled, the camera zoom (index-driven) steps at frame 350 while the
// take itself changes at 351. Delay the layout by the same frame or the split
// visibly precedes the cut.
export const VIDEO_LAG = 1;

export const SplitScreen: React.FC<{items: SplitInsert[]}> = ({items}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  // frame-indexed, not seconds: the window edges ARE cut frames
  const active = items.find((it) => {
    const a = Math.round(it.start * fps) + VIDEO_LAG;
    const b = Math.round(it.end * fps) + VIDEO_LAG;
    return frame >= a && frame < b;
  });
  if (!active) return null;
  const a = Math.round(active.start * fps) + VIDEO_LAG;
  const b = Math.round(active.end * fps) + VIDEO_LAG;
  return (
    <Sequence from={a} durationInFrames={Math.max(1, b - a)}>
      <SplitFrame
        src={active.src}
        bandH={active.bandH ?? 750}
        fit={active.fit ?? 'cover'}
        layout={active.layout ?? 'top'}
        progress={clamp((frame - a) / Math.max(1, b - a), 0, 1)}
        baseStartFrame={a}
      />
    </Sequence>
  );
};

// ============ WORKED EXAMPLE 1: editing timeline being cut + caption tracks =====
// For "os cortes, as legendas e as animações" — a mini editor UI: playhead
// sweeps and splits the video track, caption chips pop in, shapes pop last.
const TL_W = 800;
const TL_H = 378;
const PAD = 46;
const INNER = TL_W - PAD * 2;

const TimelineInner: React.FC<{totalFrames: number}> = ({totalFrames}) => {
  const f = useCurrentFrame();
  const appear = interpolate(f, [0, 9], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const exit = interpolate(f, [totalFrames - 7, totalFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const rise = interpolate(appear, [0, 1], [26, 0]);

  // playhead sweeps, bar splits into 3
  const gap = interpolate(f, [6, 16], [0, 16], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const pieceW = (INNER - gap * 2) / 3;
  const playX = interpolate(f, [0, 16], [0, INNER], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const playOp = interpolate(f, [0, 2, 15, 19], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

  return (
    <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center'}}>
      <Sfx src="whoosh.mp3" />
      <div style={{width: TL_W, height: TL_H, marginTop: 105, borderRadius: 28, background: '#15171c', border: '1px solid #262a31', boxShadow: '0 18px 50px rgba(0,0,0,0.5)', opacity: appear * exit, scale: String(interpolate(appear, [0, 1], [0.93, 1])), translate: `0px ${rise}px`, padding: PAD, boxSizing: 'border-box', position: 'relative', fontFamily}}>
        {/* window dots */}
        <div style={{display: 'flex', gap: 12}}>
          {['#ff5f57', '#febc2e', '#28c840'].map((c) => (<div key={c} style={{width: 16, height: 16, borderRadius: 999, background: c}} />))}
        </div>

        {/* VIDEO track — being cut */}
        <div style={{position: 'absolute', left: PAD, top: 92, width: INNER, height: 62}}>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{position: 'absolute', left: i * (pieceW + gap), width: pieceW, height: 62, borderRadius: 10, background: 'linear-gradient(180deg,#5b8dff,#3f6fe0)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.15)'}} />
          ))}
          <div style={{position: 'absolute', left: playX, top: -8, width: 3, height: 78, background: 'white', opacity: playOp, boxShadow: '0 0 8px rgba(255,255,255,0.8)'}} />
        </div>

        {/* LEGENDAS track — caption chips appear */}
        <div style={{position: 'absolute', left: PAD, top: 188, width: INNER, height: 46}}>
          {[0, 1, 2, 3].map((k) => {
            const ap = interpolate(f, [16 + k * 5, 24 + k * 5], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.back(1.5))});
            return (
              <div key={k} style={{position: 'absolute', left: k * (INNER / 4), width: INNER / 4 - 14, height: 46, borderRadius: 9, background: '#33e0a3', opacity: Math.min(1, ap), scale: String(Math.max(0.01, ap)), display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6, padding: '0 12px', boxSizing: 'border-box'}}>
                <div style={{height: 6, width: '80%', borderRadius: 4, background: 'rgba(0,0,0,0.55)'}} />
                <div style={{height: 6, width: '55%', borderRadius: 4, background: 'rgba(0,0,0,0.4)'}} />
              </div>
            );
          })}
        </div>

        {/* ANIMAÇÕES track — shapes pop */}
        <div style={{position: 'absolute', left: PAD, top: 270, width: INNER, height: 60, display: 'flex', gap: 20, alignItems: 'center'}}>
          {[0, 1, 2, 3].map((k) => {
            const ap = interpolate(f, [34 + k * 4, 42 + k * 4], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.back(1.8))});
            const rot = Math.sin((f + k * 7) * 0.2) * 20;
            const colors = ['#ffffff', '#ffd23f', '#ff5f9e', '#5b8dff'];
            const rounds = [999, 12, 6, 999];
            return (<div key={k} style={{width: 52, height: 52, background: colors[k], borderRadius: rounds[k], opacity: Math.min(1, ap), scale: String(Math.max(0.01, ap)), rotate: `${rot}deg`}} />);
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const TimelineGraphic: React.FC<{startSec: number; endSec: number}> = ({startSec, endSec}) => {
  const {fps} = useVideoConfig();
  const from = Math.round(startSec * fps);
  const duration = Math.round((endSec - startSec) * fps);
  return (
    <Sequence from={from} durationInFrames={duration} layout="none">
      <TimelineInner totalFrames={duration} />
    </Sequence>
  );
};

// ============ WORKED EXAMPLE 2: script sheet with typewriter text ===============
// For "ela leu o roteiro" — a tilted paper card, lines typing in with a cursor.
const ScriptInner: React.FC<{totalFrames: number; lines: string[]}> = ({totalFrames, lines}) => {
  const f = useCurrentFrame();
  const appear = interpolate(f, [0, 8], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const exit = interpolate(f, [totalFrames - 7, totalFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const cps = 1.7; // chars per frame

  return (
    <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center'}}>
      <Sfx src="whoosh.mp3" />
      <div style={{width: 640, height: 420, marginTop: 100, borderRadius: 16, background: '#f4f1e8', boxShadow: '0 22px 55px rgba(0,0,0,0.5)', opacity: appear * exit, scale: String(interpolate(appear, [0, 1], [0.94, 1])), rotate: '-2deg', translate: `0px ${interpolate(appear, [0, 1], [26, 0])}px`, padding: 46, boxSizing: 'border-box', fontFamily}}>
        <div style={{fontWeight: 900, fontSize: 26, letterSpacing: 3, color: '#c2492b'}}>ROTEIRO</div>
        <div style={{height: 4, width: 90, background: '#c2492b', borderRadius: 3, marginTop: 10, marginBottom: 30}} />
        {lines.map((line, i) => {
          const startLocal = 10 + i * 12;
          const shown = clamp(Math.floor((f - startLocal) * cps), 0, line.length);
          const isTyping = shown > 0 && shown < line.length;
          const cursor = isTyping && Math.floor(f / 6) % 2 === 0 ? '|' : '';
          return (
            <div key={i} style={{fontWeight: 400, fontSize: 32, color: '#2b2b2b', lineHeight: 1.5, minHeight: 40}}>
              {line.slice(0, shown)}
              <span style={{color: '#c2492b'}}>{cursor}</span>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

export const ScriptGraphic: React.FC<{startSec: number; endSec: number; lines: string[]}> = ({startSec, endSec, lines}) => {
  const {fps} = useVideoConfig();
  const from = Math.round(startSec * fps);
  const duration = Math.round((endSec - startSec) * fps);
  return (
    <Sequence from={from} durationInFrames={duration} layout="none">
      <ScriptInner totalFrames={duration} lines={lines} />
    </Sequence>
  );
};

// ============ WORKED EXAMPLE 3: playful shapes pop (for "animações") ============
const Shape: React.FC<{i: number; color: string; round: number}> = ({i, color, round}) => {
  const frame = useCurrentFrame();
  const appear = interpolate(frame, [i * 3, i * 3 + 8], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.back(1.6))});
  const pulse = 1 + 0.16 * Math.sin((frame + i * 6) * 0.28);
  const rot = Math.sin((frame + i * 8) * 0.12) * 22;
  return (
    <div
      style={{
        width: 92,
        height: 92,
        background: color,
        borderRadius: round,
        opacity: appear,
        scale: String(appear * pulse),
        rotate: `${rot}deg`,
        boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
      }}
    />
  );
};

const ShapesInner: React.FC<{totalFrames: number}> = ({totalFrames}) => {
  const frame = useCurrentFrame();
  const exit = interpolate(frame, [totalFrames - 7, totalFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const rise = interpolate(frame, [0, 8], [24, 0], {extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  return (
    <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center'}}>
      <Sfx src="pop.mp3" volume={0.12} />
      <div style={{marginTop: 210, display: 'flex', gap: 34, opacity: exit, translate: `0px ${rise}px`}}>
        <Shape i={0} color="white" round={46} />
        <Shape i={1} color="#33e0a3" round={20} />
        <Shape i={2} color="white" round={8} />
      </div>
    </AbsoluteFill>
  );
};

export const ShapesGraphic: React.FC<{startSec: number; endSec: number}> = ({startSec, endSec}) => {
  const {fps} = useVideoConfig();
  const from = Math.round(startSec * fps);
  const duration = Math.round((endSec - startSec) * fps);
  return (
    <Sequence from={from} durationInFrames={duration} layout="none">
      <ShapesInner totalFrames={duration} />
    </Sequence>
  );
};
