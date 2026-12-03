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
import {VIDEO_LAG} from './lag';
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
import {loadFont as loadBebas} from '@remotion/google-fonts/BebasNeue';
import {loadFont as loadInterCG} from '@remotion/google-fonts/Inter';
import {fitText} from '@remotion/layout-utils';
import {Sfx, DynamicVideo, cameraAt} from './Main';
import {PresetBackdrop, ACCENT} from './Stage';
import {World} from './World';
import {LoopCanvas} from './loops';
import type {Scene} from './Stage';
import editData from '../public/edit-data.json';
import personData from '../public/person_box.json';
import trackData from '../public/track.json';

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
  // src "graphic:<name>" draws a bespoke band graphic; cues are absolute seconds
  // on the cut timeline (the spoken word each step lands on)
  cues?: Record<string, number>;
  props?: Record<string, unknown>;
};
type FollowCtaData = {start: number; end: number; at: number};
// LAYOUTS — the speaker in a rounded card with a graphic panel above ("panel")
// or as a small card under a full-height graphic ("pip"). Windows start and end
// ON take cuts, like splitInserts. `src` = "graphic:<name>" or an image/video.
type LayoutItem = {
  layout: 'panel' | 'pip';
  src: string;
  start: number;
  end: number;
  cues?: Record<string, number>;
  props?: Record<string, unknown>;
  fit?: 'cover' | 'contain';
  zoom?: number; // speaker scale inside the card
  focusY?: number; // SOURCE y that lands at the top of the card
};
// CHAPTER TITLES — eyebrow + condensed headline at the top, one per beat.
type Chapter = {start: number; end: number; title: string; eyebrow?: string; accent?: string; strike?: boolean};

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
  // CUT TRANSITIONS (below CUT FLASH): `style` picks the look; absent or "flash"
  // keeps the `kind` flash above. dir: whip direction. x/y: iris/zoom centre as
  // SOURCE fractions (default: the tracked face).
  style?: TStyle; dir?: 'left' | 'right' | 'up' | 'down'; x?: number; y?: number;
};

export const CustomGraphics: React.FC = () => {
  const d = editData as unknown as {
    splitInserts?: SplitInsert[];
    transitions?: CutFlash[];
    hookScrim?: HookScrimData;
    sceneTexts?: SceneText[];
    followCta?: FollowCtaData;
    layouts?: LayoutItem[];
    chapters?: Chapter[];
    world?: unknown;
  };
  const splits = d.splitInserts ?? [];
  const flashes = (d.transitions ?? []).filter((t) => t.kind !== 'mask' && styleOf(t) === 'flash');
  const masks = (d.transitions ?? []).filter((t) => t.kind === 'mask');
  return (
    <>
      {/* faceless video: the world covers the base picture (World.tsx) */}
      {d.world ? <World /> : null}
      {d.hookScrim ? <HookScrim {...d.hookScrim} /> : null}
      {splits.length ? <SplitScreen items={splits} /> : null}
      {d.layouts?.length ? <LayoutScreen items={d.layouts} chapters={d.chapters ?? []} /> : null}
      {d.chapters?.length ? <ChapterTitles items={d.chapters} layouts={d.layouts ?? []} /> : null}
      {d.followCta ? <FollowCta {...d.followCta} /> : null}
      {(d.sceneTexts ?? []).map((t, i) => (
        <SceneTextCard key={i} {...t} />
      ))}
      {masks.map((t, i) => (
        <MaskReveal key={`mr${i}`} t={t} />
      ))}
      {flashes.length ? <CutFlashes items={flashes} /> : null}
      {STYLED.length ? <CutTransitions /> : null}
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

// ============ CUT TRANSITIONS (styles) =========================================
// `style` on a transitions[] entry, or on `transitionStyle` for the whole video:
//   flash    (default) the CUT FLASH above, driven by `kind`
//   glow     light bloom: the picture over-exposes into the cut and settles
//   zoom     punch-through: the outgoing shot pushes in fast (blurred) and the
//            incoming one lands from 1.08 to 1, both centred on the face
//   whip     directional smear: picture slides + motion-blurs along `dir`
//            (left default) and the incoming shot arrives from the other side
//   glitch   2-4 frames of RGB split + horizontal slice offsets on the picture
//   blinds   8 dark bars close down over the outgoing shot and keep travelling
//            down to open on the incoming one
//   iris     a circle closes on the face, the cut happens inside it, it opens
//   filmburn a warm light leak sweeps across the cut
// Same strength table as the flash (window 7/10/14 frames). Every style PEAKS ON
// the cut frame c = round(at·fps) + VIDEO_LAG: the outgoing half accelerates into
// it (LEAVE), the incoming half decelerates out of it (LAND). zoom/whip/glitch/
// glow/filmburn act on the picture itself through <TransitionCamera> (Main wraps
// the picture layers in it); the overlays live here. One sound each: a whoosh
// whose peak sits on c (zoom, whip, glow, iris, filmburn) at the hit tier, or the
// flash's cut-click (glitch, blinds); `sfx` / `volume` per entry override it.
type TStyle = 'flash' | 'glow' | 'zoom' | 'whip' | 'glitch' | 'blinds' | 'iris' | 'filmburn';
const TSTYLE = (editData as {transitionStyle?: FlashStyle & {style?: TStyle}}).transitionStyle ?? {};
function styleOf(t: CutFlash): TStyle {
  return t.style ?? TSTYLE.style ?? 'flash';
}
const STYLED: CutFlash[] = ((editData as {transitions?: CutFlash[]}).transitions ?? []).filter(
  (t) => t.kind !== 'mask' && styleOf(t) !== 'flash',
);
const PICTURE_STYLES = new Set<TStyle>(['zoom', 'whip', 'glitch', 'glow', 'filmburn']);
const WHOOSH: Partial<Record<TStyle, string>> = {
  zoom: 'whoosh.mp3', whip: 'swoosh-fast.mp3', glow: 'swoosh-soft.mp3', iris: 'swoosh-soft.mp3', filmburn: 'swoosh-soft.mp3',
};
// ms from the file's start to its peak (measured): the sound starts that early
const SFX_PEAK_MS: Record<string, number> = {'whoosh.mp3': 270, 'swoosh-fast.mp3': 0, 'swoosh-soft.mp3': 20};

type TWin = {it: CutFlash; s: TStyle; c: number; t0: number; lead: number; len: number; k: number};
function tWindow(it: CutFlash, fps: number): TWin {
  const S = FLASH_STRENGTH[TSTYLE.strength ?? 'media'] ?? FLASH_STRENGTH.media;
  const s = styleOf(it);
  const c = Math.round(it.at * fps) + VIDEO_LAG;
  let len: number = S.len;
  let lead: number = S.lead;
  if (s === 'glitch') { len = Math.min(4, S.len - 3); lead = 2; } // c-2 … c+1
  else if (s === 'blinds' || s === 'iris') lead = Math.round(len * 0.45);
  else if (s === 'zoom' || s === 'whip') lead = Math.max(3, lead);
  return {it, s, c, t0: c - lead, lead, len, k: (it.intensity ?? 1) * S.k};
}
function activeT(items: CutFlash[], frame: number, fps: number): TWin | null {
  for (const it of items) {
    const w = tWindow(it, fps);
    if (frame >= w.t0 && frame < w.t0 + w.len) return w;
  }
  return null;
}
// 0 → 1 accelerating up to the cut (1 ON c), then 1 → 0 decelerating after it
function tEnv(w: TWin, frame: number): number {
  if (frame < w.c) return LEAVE(clamp((frame - w.t0 + 1) / (w.lead + 1), 0, 1));
  return 1 - LAND(clamp((frame - w.c) / Math.max(1, w.len - w.lead), 0, 1));
}
// the face (or the entry's x/y) in FRAME pixels at this frame
function focusAt(it: CutFlash, frame: number, width: number, height: number, fps: number): [number, number] {
  const pts = trackData.points as [number, number][];
  const [fx0, fy0] = it.x !== undefined && it.y !== undefined ? [it.x, it.y] : pts[Math.min(frame, pts.length - 1)] ?? [0.5, 0.4];
  const {S, tx, ty} = cameraAt(frame, width, height, fps);
  return [tx + fx0 * width * S, ty + fy0 * height * S];
}
const hash01 = (n: number) => Math.abs((Math.sin(n * 12.9898) * 43758.5453) % 1);

// Wraps the picture layers (Main). Renders its children untouched unless a styled
// transition that moves the picture exists — old edit-data render the same DOM.
const PIC_ITEMS = STYLED.filter((t) => PICTURE_STYLES.has(styleOf(t)));
export const TransitionCamera: React.FC<{children: React.ReactNode}> = ({children}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  if (!PIC_ITEMS.length) return <>{children}</>;
  const w = activeT(PIC_ITEMS, frame, fps);
  let transform = 'none';
  let origin = '50% 50%';
  let filter = 'none';
  let blurXY = '0 0';
  let glitch: {dx: number; sc: number; bands: string} | null = null;
  if (w) {
    const e = tEnv(w, frame);
    const pre = frame < w.c;
    if (w.s === 'zoom') {
      const [fx0, fy0] = focusAt(w.it, frame, width, height, fps);
      origin = `${fx0.toFixed(1)}px ${fy0.toFixed(1)}px`;
      // outgoing pushes in to 1.22 accelerating; incoming lands 1.08 → 1
      const sc = pre ? 1 + 0.22 * w.k * e : 1 + 0.08 * e;
      transform = `scale(${sc.toFixed(4)})`;
      const bl = pre ? 7 * w.k * e : 5 * w.k * (1 - LAND(clamp((frame - w.c) / 3, 0, 1)));
      if (bl > 0.05) filter = `blur(${bl.toFixed(2)}px)`;
    } else if (w.s === 'whip') {
      const dir = w.it.dir ?? 'left';
      const [ux, uy] = {left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1]}[dir];
      // outgoing leaves along dir; incoming arrives from the opposite side, same travel
      const off = (pre ? 1 : -1) * 70 * w.k * e;
      const sc = 1 + 0.13 * e; // covers the slide so no edge shows
      transform = `translate(${(ux * off).toFixed(1)}px, ${(uy * off).toFixed(1)}px) scale(${sc.toFixed(4)})`;
      const sm = 46 * w.k * e;
      blurXY = `${(Math.abs(ux) * sm).toFixed(1)} ${(Math.abs(uy) * sm).toFixed(1)}`;
      if (sm > 0.3) filter = 'url(#cg-whip)';
    } else if (w.s === 'glitch') {
      const amp = [0.6, 1, 0.85, 0.4][clamp(frame - w.t0, 0, 3)] * w.k;
      const rows: string[] = [];
      let y = 0;
      for (let i = 0; y < height; i++) {
        const r = hash01(frame * 31 + i * 7.13);
        const hgt = 18 + Math.round(hash01(frame * 17 + i * 3.7) * 150);
        // mostly still rows (128 = no offset), a few torn hard left/right
        const v = r > 0.62 ? Math.round(128 + (hash01(i * 5.1 + frame) - 0.5) * 250) : 128;
        rows.push(`<rect x='0' y='${y}' width='${width}' height='${hgt}' fill='rgb(${v},128,0)'/>`);
        y += hgt;
      }
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}'>${rows.join('')}</svg>`;
      glitch = {dx: 16 * amp, sc: 120 * amp, bands: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`};
      filter = 'url(#cg-glitch)';
    } else if (w.s === 'glow') {
      filter = `brightness(${(1 + 0.75 * w.k * e).toFixed(3)}) contrast(${(1 - 0.18 * e).toFixed(3)}) saturate(${(1 - 0.2 * e).toFixed(3)})`;
    } else if (w.s === 'filmburn') {
      filter = `brightness(${(1 + 0.35 * w.k * e).toFixed(3)}) sepia(${(0.3 * e).toFixed(3)}) saturate(${(1 + 0.35 * e).toFixed(3)})`;
    }
  }
  return (
    <>
      <svg width={0} height={0} style={{position: 'absolute'}}>
        <defs>
          <filter id="cg-whip" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feGaussianBlur stdDeviation={blurXY} edgeMode="duplicate" />
          </filter>
          {glitch ? (
            <filter id="cg-glitch" x="0" y="0" width="100%" height="100%" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
              <feImage href={glitch.bands} x={0} y={0} width={width} height={height} preserveAspectRatio="none" result="map" />
              <feDisplacementMap in="SourceGraphic" in2="map" scale={glitch.sc} xChannelSelector="R" yChannelSelector="G" result="d" />
              <feColorMatrix in="d" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
              <feOffset in="r" dx={glitch.dx} result="ro" />
              <feColorMatrix in="d" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
              <feColorMatrix in="d" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
              <feOffset in="b" dx={-glitch.dx} result="bo" />
              <feBlend in="ro" in2="g" mode="screen" result="rg" />
              <feBlend in="rg" in2="bo" mode="screen" />
            </filter>
          ) : null}
        </defs>
      </svg>
      <AbsoluteFill style={{transform, transformOrigin: origin, filter}}>{children}</AbsoluteFill>
    </>
  );
};

// overlays + sounds of the styled transitions
const CutTransitions: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const w = activeT(STYLED, frame, fps);
  let body: React.ReactNode = null;
  if (w) {
    const e = tEnv(w, frame);
    const pre = frame < w.c;
    if (w.s === 'glow') {
      const [gx, gy] = focusAt(w.it, frame, width, height, fps);
      body = (
        <AbsoluteFill
          style={{
            background: `radial-gradient(circle at ${gx.toFixed(0)}px ${gy.toFixed(0)}px, rgba(255,251,242,0.95) 0%, rgba(255,240,222,0.55) 30%, rgba(255,236,214,0) 72%)`,
            opacity: 0.7 * w.k * e,
            mixBlendMode: 'screen',
          }}
        />
      );
    } else if (w.s === 'filmburn') {
      // the leak enters from one side (picked per cut, stable) and keeps drifting
      const side = hash01(w.c) > 0.5 ? 1 : -1;
      const p = clamp((frame - w.t0) / Math.max(1, w.len - 1), 0, 1);
      const cx = width * (0.5 - side * (0.62 - 0.5 * LAND(p)));
      const L = (x: number, y: number, r: number, col: string) =>
        `radial-gradient(${r}px ${r * 1.35}px at ${x.toFixed(0)}px ${y.toFixed(0)}px, ${col}, rgba(255,60,0,0) 100%)`;
      body = (
        <AbsoluteFill
          style={{
            background: [
              L(cx, height * 0.42, width * 0.42, 'rgba(255,246,220,0.95)'),
              L(cx + side * width * 0.18, height * 0.62, width * 0.7, 'rgba(255,128,40,0.85)'),
              L(cx - side * width * 0.1, height * 0.2, width * 0.8, 'rgba(255,48,20,0.6)'),
            ].join(','),
            opacity: w.k * e,
            mixBlendMode: 'screen',
          }}
        />
      );
    } else if (w.s === 'whip') {
      // a few soft light streaks riding the smear, same direction
      const dir = w.it.dir ?? 'left';
      const horiz = dir === 'left' || dir === 'right';
      const sgn = dir === 'left' || dir === 'up' ? -1 : 1;
      const p = clamp((frame - w.t0) / Math.max(1, w.len - 1), 0, 1);
      const travel = (horiz ? width : height) * 1.6 * (p - 0.5) * sgn;
      body = (
        <AbsoluteFill style={{overflow: 'hidden', opacity: 0.45 * w.k * e, mixBlendMode: 'screen'}}>
          {[0.18, 0.47, 0.71].map((q, i) => (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: horiz ? -width * 0.2 : q * width,
                top: horiz ? q * height : -height * 0.2,
                width: horiz ? width * 1.4 : 14 + i * 10,
                height: horiz ? 14 + i * 10 : height * 1.4,
                transform: horiz ? `translateX(${(travel * (0.7 + i * 0.2)).toFixed(0)}px)` : `translateY(${(travel * (0.7 + i * 0.2)).toFixed(0)}px)`,
                background: `linear-gradient(${horiz ? 90 : 180}deg, rgba(255,255,255,0), rgba(255,255,255,0.9) 50%, rgba(255,255,255,0))`,
                filter: 'blur(6px)',
              }}
            />
          ))}
        </AbsoluteFill>
      );
    } else if (w.s === 'blinds') {
      // closed exactly on c; each bar's leading edge carries a thin accent line
      const n = 8;
      const h = height / n;
      const after = Math.max(1, w.len - w.lead - 1);
      body = (
        <AbsoluteFill>
          {Array.from({length: n}, (_, i) => {
            const lag = (0.35 * i) / (n - 1);
            const pc = clamp(((frame - w.t0) / w.lead) * 1.35 - lag, 0, 1);
            const po = clamp(((frame - w.c) / after) * 1.35 - lag, 0, 1);
            const top = i * h + (pre ? 0 : h * LAND(po));
            const bot = i * h + (pre ? h * LEAVE(pc) : h);
            if (bot - top < 0.5) return null;
            const moving = pre ? pc < 1 : po > 0;
            return (
              <div key={i} style={{position: 'absolute', left: 0, width, top, height: bot - top + 1, background: '#0a0a0c'}}>
                {moving ? (
                  <div style={{position: 'absolute', left: 0, right: 0, height: 4, [pre ? 'bottom' : 'top']: 0, background: ACC}} />
                ) : null}
              </div>
            );
          })}
        </AbsoluteFill>
      );
    } else if (w.s === 'iris') {
      const [ix, iy] = focusAt(w.it, frame, width, height, fps);
      const rMax = Math.hypot(width, height);
      const rMin = width * 0.25;
      // radius moves in log space so every frame of the close reads as a step
      // (linear px spends the close off-screen, then jumps)
      const q = pre
        ? Easing.in(Easing.quad)(clamp((frame - w.t0 + 1) / (w.lead + 1), 0, 1))
        : 1 - LAND(clamp((frame - w.c) / Math.max(1, w.len - w.lead), 0, 1));
      const r = rMax * (rMin / rMax) ** q;
      body = (
        <AbsoluteFill
          style={{
            background: `radial-gradient(circle ${r.toFixed(1)}px at ${ix.toFixed(1)}px ${iy.toFixed(1)}px, rgba(0,0,0,0) 0, rgba(0,0,0,0) ${(r - 6).toFixed(1)}px, ${accA(0.95)} ${(r - 5).toFixed(1)}px, ${accA(0.95)} ${(r - 1).toFixed(1)}px, #060607 ${r.toFixed(1)}px)`,
          }}
        />
      );
    }
  }
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      {body}
      {STYLED.map((it, i) => {
        const tw = tWindow(it, fps);
        const src = it.sfx ?? WHOOSH[tw.s] ?? 'cut-click.mp3';
        const leadF = Math.round(((SFX_PEAK_MS[src] ?? 0) / 1000) * fps);
        const vol = it.volume ?? (src === 'cut-click.mp3' ? 0.9 : sfxVolume(src, 'hit'));
        return (
          <Sequence key={i} from={Math.max(0, tw.c - leadF)} durationInFrames={Math.round(fps * 0.7)} layout="none">
            <Sfx src={src} volume={vol} />
          </Sequence>
        );
      })}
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
      : bg.kind === 'loop' ? <LoopCanvas spec={{...bg, loop: bg.loop ?? 'perspectiveFloor'}} width={width} height={height} />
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
  cues?: Record<string, number>;
  gprops?: Record<string, unknown>;
}> = ({src, bandH, fit, progress, layout, baseStartFrame, cues, gprops}) => {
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
        {src.startsWith('graphic:') ? (
          <BandGraphic name={src.slice(8)} cues={cues ?? {}} baseStartFrame={baseStartFrame} props={gprops} />
        ) : /\.(mp4|mov|webm)$/i.test(src) ? (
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

export {VIDEO_LAG};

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
        cues={active.cues}
        gprops={active.props}
      />
    </Sequence>
  );
};

// ============ BAND GRAPHICS (bespoke, data-driven) ============================
// Motion graphics drawn inside the split band (1080 x bandH). Selected with
// splitInserts[].src = "graphic:<name>"; every step lands on a spoken word given
// in splitInserts[].cues (absolute seconds). Essential content stays inside
// y 190-610: above is the platform's top UI, below is the caption on the seam.
const ACC: string = (editData as {hook?: {accent?: string}}).hook?.accent ?? ACCENT;
const EXPO = Easing.bezier(0.16, 1, 0.3, 1);
// Motion grammar. The shapes and lengths follow frame-by-frame measurements of
// professional motion design, not taste: a landing decelerates, a leaving
// accelerates, almost nothing bounces, and nothing grows from zero.
//   LAND   the default entry (12 frames): ~60% of the travel in the first quarter
//   SNAP   a hero entry (the hub, a title): most of the travel in 4 frames, long tail
//   LEAVE  an exit: starts slow, peak speed on the last frame, so the cut takes it
// Entries come DOWN to size (scale 1.06-1.1 -> 1) with opacity as a short helper.
// A pulse on a tick is 4-7%, and only one thing per beat pulses.
const LAND = Easing.out(Easing.poly(3));
const SNAP = EXPO;
const LEAVE = Easing.in(Easing.poly(2.6));
const ent = (f: number, at: number, dur = 12, easing = LAND) =>
  interpolate(f, [at, at + dur], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing});
// onsets of sibling rows: 2-3 frames apart and uneven (0,3,5,8,10), each move
// longer than the gap so the tails overlap and the group reads as one gesture
const stag = (i: number) => Math.round(i * 2.5);
// a held graphic is never a still: it creeps in 3% over ~5 seconds
const creep = (f: number) => 1 + Math.min(0.03, f * 0.0002);
const CARD = '#16181e';
const LINE = '#2a2e37';
const MUTED = 'rgba(255,255,255,0.62)';
// the accent at an alpha: the graphics follow the Estilo pick, never a fixed orange
const accA = (a: number) => {
  const h = ACC.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

const Check: React.FC<{p: number; size?: number; color?: string}> = ({p, size = 44, color = '#fff'}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{display: 'block', flexShrink: 0}}>
    <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={color} strokeWidth={3} strokeLinecap="round"
      strokeLinejoin="round" strokeDasharray={22} strokeDashoffset={22 * (1 - p)} />
  </svg>
);

// Sound levels are set against the voice, in dB under its peak (taken as -3 dBFS
// after the voice master), from each file's measured peak. Three tiers:
//   tick  -21  a row ticking, a count stepping: texture, barely there
//   step  -18  a bubble, a card, a page: the default
//   hit   -13  the one or two moments of a video that deserve to be heard
//              (a counter landing, the comment sent, the follow button pressed)
// A sound on every step at one level makes the hits indistinguishable; the tiers
// are what keep them apart. Do not pass raw volumes.
const SFX_PEAK: Record<string, number> = {
  'pop.mp3': -4.1, 'tick.mp3': -3.1, 'click.mp3': -4.9, 'ui-pop.mp3': -3.0, 'impact.mp3': -3.2,
  'swoosh-soft.mp3': -3.0, 'swoosh-fast.mp3': -3.0, 'whoosh.mp3': -2.3,
};
const SFX_LEVEL = {tick: -21, step: -18, hit: -13} as const;
export const sfxVolume = (src: string, level: keyof typeof SFX_LEVEL) =>
  10 ** ((-3 + SFX_LEVEL[level] - (SFX_PEAK[src] ?? -3)) / 20);
const Pop: React.FC<{at: number; src?: string; level?: keyof typeof SFX_LEVEL}> = ({at, src = 'pop.mp3', level}) => (
  <Sequence from={Math.max(0, at)} layout="none">
    <Sfx src={src} volume={sfxVolume(src, level ?? (src === 'tick.mp3' ? 'tick' : 'step'))} />
  </Sequence>
);

// Library names (aliases keep older edits working): chat · checklist ·
// assemble (montagem) · approve (aprovacao) · grid (grade). Texts come from
// `props` (see each component's defaults); `bare` drops the backdrop and `dy`
// shifts the content, so the same graphic lives in a split band or a panel.
type GProps = Record<string, unknown>;
const BandGraphic: React.FC<{
  name: string; cues: Record<string, number>; baseStartFrame: number; props?: GProps; bare?: boolean; dy?: number; H?: number;
}> = ({name: rawName, cues, baseStartFrame, props = {}, bare, dy = 0, H = 420}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const name = ({montagem: 'assemble', aprovacao: 'approve', grade: 'grid'} as Record<string, string>)[rawName] ?? rawName;
  // local frame of a cue, 2 frames early so the motion lands WITH the syllable.
  // A cue is a named key of `cues` or a number of seconds given inline in props.
  const at = (k: string | number) =>
    Math.max(2, Math.round((typeof k === 'number' ? k : cues[k] ?? 0) * fps) + VIDEO_LAG - baseStartFrame - 2);
  const Comp = GRAPHICS[name];
  if (bare) {
    return (
      <AbsoluteFill style={{fontFamily, color: '#fff', translate: `0px ${dy}px`, scale: String(creep(f)), transformOrigin: `540px ${190 + H / 2}px`}}>
        {Comp ? <Comp f={f} at={at} p={props} H={H} /> : null}
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill
      style={{
        fontFamily,
        color: '#fff',
        background: 'radial-gradient(120% 90% at 50% 0%, #1b1e25 0%, #0a0a0c 72%)',
      }}
    >
      <AbsoluteFill
        style={{
          opacity: 0.5,
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.09) 1.5px, transparent 1.5px)',
          backgroundSize: '36px 36px',
        }}
      />
      <AbsoluteFill style={{scale: String(creep(f)), transformOrigin: '540px 400px'}}>
        {Comp ? <Comp f={f} at={at} p={props} H={H} /> : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
// H = height of the block the graphic may fill, from y 190 down (420 in a band or a
// panel). Only the graphics in TALL_GRAPHICS read it; the others stay 420 and are centred.
type G = {f: number; at: (k: string | number) => number; p: GProps; H: number};
const TALL_GRAPHICS = new Set(['nodes']);
const S = (p: GProps, k: string, d: string) => (typeof p[k] === 'string' ? (p[k] as string) : d);

const bubble = (p: number, y: number, side: 'left' | 'right', bg: string): React.CSSProperties => ({
  position: 'absolute', top: y, [side]: 70, opacity: p, translate: `0px ${(1 - p) * 26}px`,
  scale: String(1.06 - 0.06 * p), transformOrigin: `${side} bottom`, background: bg, borderRadius: 36,
  padding: '26px 40px', fontWeight: 600, fontSize: 46, lineHeight: 1.15, height: 108, boxSizing: 'border-box',
  display: 'flex', alignItems: 'center', gap: 22, boxShadow: '0 14px 40px rgba(0,0,0,0.45)',
});

// "o cliente manda uma mensagem, depois um áudio... alguém precisa perguntar de novo"
// props: {message, reply} — the client's text bubble and the company's question
const ChatG: React.FC<G> = ({f, at, p}) => {
  const m = at('msg'), a = at('audio'), q = at('ask');
  const played = clamp((f - a) / 80, 0, 1);
  return (
    <>
      <Pop at={m} /><Pop at={a} /><Pop at={q} src="ui-pop.mp3" />
      <div style={bubble(ent(f, m), 200, 'left', '#20232b')}>{S(p, 'message', 'Preciso de um orçamento')}</div>
      <div style={bubble(ent(f, a), 332, 'left', '#20232b')}>
        <div style={{width: 0, height: 0, borderLeft: '30px solid #fff', borderTop: '19px solid transparent', borderBottom: '19px solid transparent'}} />
        <div style={{display: 'flex', alignItems: 'center', gap: 7, height: 60}}>
          {Array.from({length: 24}, (_, i) => {
            const h = 14 + 44 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6 + 1));
            return <div key={i} style={{width: 8, height: h, borderRadius: 4, background: i / 24 < played ? ACC : 'rgba(255,255,255,0.4)'}} />;
          })}
        </div>
      </div>
      <div style={{...bubble(ent(f, q - 16), 474, 'right', ACC), fontWeight: 900}}>
        {f >= q ? S(p, 'reply', 'Qual é o prazo?') : (
          <div style={{display: 'flex', gap: 12, padding: '0 10px'}}>
            {[0, 1, 2].map((i) => (
              <div key={i} style={{width: 18, height: 18, borderRadius: 9, background: '#fff', opacity: 0.45 + 0.55 * Math.abs(Math.sin((f - i * 4) * 0.28))}} />
            ))}
          </div>
        )}
      </div>
    </>
  );
};

// "junta o pedido, aponta o que está faltando e prepara um rascunho"
// props: {inputs: [a, b], title, titleAfter, rows: [x, y, z], missing} — the
// last row is the one flagged as missing
const MontagemG: React.FC<G> = ({f, at, p}) => {
  const inputs = (p.inputs as string[]) ?? ['Mensagem', 'Áudio'];
  const rows = (p.rows as string[]) ?? ['Item', 'Quantidade', 'Prazo'];
  const missLabel = S(p, 'missing', 'faltando');
  const j = at('junta'), m = at('falta'), r = at('rascunho');
  const merge = ent(f, j, 14);
  const missing = ent(f, m, 10);
  const draft = ent(f, r, 16);
  return (
    <>
      <Pop at={j} src="whoosh.mp3" /><Pop at={m} src="ui-pop.mp3" /><Pop at={r} />
      {inputs.slice(0, 2).map((t, i) => (
        <div key={t} style={{position: 'absolute', left: 60, top: 250 + i * 150, width: 310, height: 104, borderRadius: 28,
          background: '#20232b', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 44, fontWeight: 600,
          opacity: ent(f, 3 + stag(i)) * (1 - merge), translate: `${merge * 170 - (1 - ent(f, 3 + stag(i))) * 30}px 0px`}}>{t}</div>
      ))}
      <div style={{position: 'absolute', left: 250 + (1 - merge) * 180, top: 195, width: 580, height: 418, borderRadius: 32, background: CARD,
        border: `2px solid ${LINE}`, boxSizing: 'border-box', padding: '30px 38px', opacity: merge, scale: String(0.95 + 0.05 * merge),
        boxShadow: '0 18px 50px rgba(0,0,0,0.5)'}}>
        <div style={{fontSize: 40, fontWeight: 600, color: MUTED, letterSpacing: 1}}>{f >= r ? S(p, 'titleAfter', 'Rascunho') : S(p, 'title', 'Pedido')}</div>
        <div style={{height: 5, borderRadius: 3, background: ACC, width: `${draft * 100}%`, marginTop: 10, marginBottom: 14}} />
        {rows.slice(0, 3).map((t, i) => {
          const p = ent(f, j + 6 + i * 5, 10);
          const miss = i === 2;
          return (
            <div key={t} style={{height: 88, display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 46, fontWeight: 600,
              opacity: p, translate: `0px ${(1 - p) * 14}px`, borderRadius: 18, padding: '0 18px', margin: '0 -18px',
              background: miss ? accA(0.16 * missing) : 'transparent'}}>
              {t}
              {miss ? (
                <div style={{fontSize: 40, fontWeight: 900, color: '#fff', background: ACC, borderRadius: 16, padding: '6px 20px',
                  opacity: missing, scale: String(1.15 - 0.15 * missing)}}>{missLabel}</div>
              ) : <Check p={ent(f, j + 12 + i * 5, 8)} color="rgba(255,255,255,0.8)" />}
            </div>
          );
        })}
      </div>
    </>
  );
};

// "a pessoa revisa os valores e aprova antes de mandar para o cliente"
// props: {title, currency, button: [before, pressed, sent]}
const AprovacaoG: React.FC<G> = ({f, at, p}) => {
  const btn = (p.button as string[]) ?? ['Aprovar', 'Aprovado', 'Enviado'];
  const v = at('valores'), a = at('aprova'), c = at('cliente');
  const on = ent(f, 2, 12);
  const press = ent(f, a, 10);
  const dip = 1 - 0.06 * Math.sin(Math.PI * clamp((f - a) / 8, 0, 1));
  return (
    <>
      <Pop at={v} src="tick.mp3" /><Pop at={a} src="click.mp3" level="hit" /><Pop at={c} src="ui-pop.mp3" />
      <div style={{position: 'absolute', left: 80, top: 190, width: 920, height: 425, borderRadius: 32, background: CARD, border: `2px solid ${LINE}`,
        boxSizing: 'border-box', padding: '28px 40px', opacity: on, translate: `0px ${(1 - on) * 22}px`, boxShadow: '0 18px 50px rgba(0,0,0,0.5)'}}>
        <div style={{fontSize: 40, fontWeight: 600, color: MUTED, marginBottom: 8}}>{S(p, 'title', 'Rascunho do orçamento')}</div>
        {[330, 410, 280].map((w, i) => (
          <div key={i} style={{height: 76, display: 'flex', alignItems: 'center', gap: 18, borderTop: `2px solid ${LINE}`}}>
            <div style={{width: w, height: 24, borderRadius: 12, background: LINE}} />
            <div style={{flex: 1}} />
            <div style={{fontSize: 42, fontWeight: 600, color: MUTED}}>{S(p, 'currency', 'R$')}</div>
            <div style={{width: 130, height: 24, borderRadius: 12, background: 'rgba(255,255,255,0.35)'}} />
            <Check p={ent(f, v + i * 6, 8)} color={ACC} />
          </div>
        ))}
        <div style={{position: 'absolute', right: 40, bottom: 26, height: 84, padding: '0 44px', borderRadius: 42, display: 'flex', alignItems: 'center', gap: 14,
          fontSize: 44, fontWeight: 900, scale: String(dip), border: `3px solid ${ACC}`, boxSizing: 'border-box',
          background: accA(press), color: '#fff'}}>
          {f >= c ? btn[2] : f >= a ? btn[1] : btn[0]}
          {f >= a ? <Check p={ent(f, a + 2, 8)} size={46} /> : null}
        </div>
      </div>
    </>
  );
};

// "teste com alguns pedidos, veja se ficou mais rápido, confira as informações"
// props: {items: [{text, at}]} — up to 3 rows, `at` in seconds or a cues key
const ChecklistG: React.FC<G> = ({f, at, p}) => {
  const items = (p.items as {text: string; at: string | number}[]) ?? [
    {text: 'Testar com alguns pedidos', at: 'teste'}, {text: 'Ficou mais rápido?', at: 'rapido'}, {text: 'Informações certas?', at: 'certas'}];
  const rows: [string, number][] = items.slice(0, 3).map((it) => [it.text, at(it.at)]);
  // mark: "x" turns the ticks into crosses and strikes the row: a list of what
  // something is NOT, or of what the viewer no longer needs
  const cross = p.mark === 'x';
  return (
    <>
      {rows.map(([t, c], i) => {
        const p = ent(f, 2 + stag(i));
        const d = ent(f, c, 10);
        return (
          <div key={t} style={{position: 'absolute', left: 80, top: 198 + i * 138, width: 920, height: 116, borderRadius: 30, background: CARD,
            border: `2px solid ${d > 0 && !cross ? ACC : LINE}`, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 28, padding: '0 34px',
            fontSize: 46, fontWeight: 600, opacity: p * (cross ? 1 - 0.45 * d : 0.6 + 0.4 * d), translate: `0px ${(1 - p) * 20}px`,
            textDecoration: cross && d > 0.5 ? 'line-through' : 'none'}}>
            <Pop at={c} src="tick.mp3" />
            <div style={{width: 60, height: 60, borderRadius: 30, border: `3px solid ${d > 0 ? ACC : 'rgba(255,255,255,0.4)'}`, boxSizing: 'border-box',
              background: cross ? 'transparent' : accA(d), display: 'flex', alignItems: 'center', justifyContent: 'center', scale: String(1 + 0.06 * Math.sin(Math.PI * d))}}>
              {cross ? (
                <svg width={34} height={34} viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" fill="none" stroke={ACC} strokeWidth={3.4}
                  strokeLinecap="round" strokeDasharray={40} strokeDashoffset={40 * (1 - d)} /></svg>
              ) : <Check p={d} size={38} />}
            </div>
            {t}
          </div>
        );
      })}
    </>
  );
};

// "começar com um projeto pequeno e descobrir o que já ajuda de verdade na rotina"
// props: {label} — the one tile that lights up first
const GradeG: React.FC<G> = ({f, at, p: gp}) => {
  const label = S(gp, 'label', 'Orçamento');
  const s = at('pequeno'), a = at('ajuda');
  const lit = ent(f, s, 12);
  const order = [1, 3, 5, 7, 0, 2, 6, 8];
  return (
    <>
      <Pop at={s} /><Pop at={a} src="ui-pop.mp3" />
      {Array.from({length: 9}, (_, i) => {
        const p = ent(f, 2 + i * 2, 10);
        const mid = i === 4;
        const k = order.indexOf(i);
        const g = mid ? 0 : ent(f, a + k * 3, 10);
        return (
          <div key={i} style={{position: 'absolute', left: 70 + (i % 3) * 320, top: 198 + Math.floor(i / 3) * 140, width: 300, height: 122, borderRadius: 26,
            boxSizing: 'border-box', border: `2px solid ${mid ? ACC : g > 0 ? 'rgba(255,255,255,0.7)' : LINE}`,
            background: mid ? accA(lit) : CARD, opacity: p, scale: String((1.1 - 0.1 * p) * (mid ? 1 + 0.07 * Math.sin(Math.PI * lit) : 1)),
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16, fontSize: 44, fontWeight: 900}}>
            {mid ? <span style={{opacity: lit}}>{label}</span> : (
              <>
                <div style={{width: 150 - (i % 2) * 40, height: 22, borderRadius: 11, background: g > 0 ? 'rgba(255,255,255,0.45)' : LINE}} />
                {g > 0 ? <Check p={g} size={40} /> : null}
              </>
            )}
          </div>
        );
      })}
    </>
  );
};

// "antes × depois": two columns; on cue `right` the left one dims and the right one lights up
// props: {left: {label, items[3]}, right: {label, items[3]}}
const CompareG: React.FC<G> = ({f, at, p}) => {
  const L = (p.left as {label: string; items: string[]}) ?? {label: 'Antes', items: []};
  const R = (p.right as {label: string; items: string[]}) ?? {label: 'Depois', items: []};
  const sw = ent(f, at('right'), 12);
  const col = (side: {label: string; items: string[]}, i: number) => {
    const on = i === 1 ? sw : 1 - 0.55 * sw;
    const inP = ent(f, 2 + stag(i), 12);
    return (
      <div key={i} style={{position: 'absolute', left: 60 + i * 490, top: 195, width: 470, height: 415, borderRadius: 30, background: CARD, boxSizing: 'border-box',
        padding: '26px 30px', border: `2px solid ${i === 1 && sw > 0 ? ACC : LINE}`, opacity: inP * (i === 1 ? 0.45 + 0.55 * sw : on),
        translate: `0px ${(1 - inP) * 22}px`, scale: String(i === 1 ? 0.97 + 0.03 * sw : 1)}}>
        <div style={{fontSize: 30, fontWeight: 600, letterSpacing: 4, color: i === 1 ? ACC : MUTED, marginBottom: 14}}>{side.label.toUpperCase()}</div>
        {side.items.slice(0, 3).map((t, k) => {
          const q = i === 1 ? ent(f, at('right') + 4 + k * 5, 10) : 1;
          return (
            <div key={k} style={{height: 100, display: 'flex', alignItems: 'center', gap: 16, fontSize: 40, fontWeight: 600, lineHeight: 1.12,
              borderTop: `2px solid ${LINE}`, opacity: i === 1 ? 0.35 + 0.65 * q : 1}}>
              {i === 1 ? <Check p={q} size={40} color={ACC} /> : <div style={{width: 26, height: 5, borderRadius: 3, background: 'rgba(255,255,255,0.4)', flexShrink: 0}} />}
              {t}
            </div>
          );
        })}
      </div>
    );
  };
  return <><Pop at={at('right')} src="swoosh-soft.mp3" />{[L, R].map(col)}</>;
};

// a tilted wall of tiles drifting past ("50 horas de curso", "milhares de pedidos") with a counter pill
// props: {images?: string[], label, count: {to, prefix?, suffix?}} + cue `count`
const fmt = (n: number) => Math.round(n).toLocaleString('pt-BR');
const WallG: React.FC<G> = ({f, at, p}) => {
  const imgs = (p.images as string[]) ?? [];
  const cnt = p.count as {to: number; prefix?: string; suffix?: string} | undefined;
  const c = interpolate(f, [at('count'), at('count') + 28], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const inP = ent(f, 2, 14);
  return (
    <>
      <Pop at={at('count')} src="tick.mp3" />
      <div style={{position: 'absolute', left: 60, top: 190, width: 960, height: 420, overflow: 'hidden', borderRadius: 26, perspective: 900, opacity: inP}}>
        <div style={{position: 'absolute', left: -120, top: -150 - f * 0.9, width: 1200, display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 14,
          transform: 'rotateX(34deg) rotateZ(-9deg) scale(1.15)', transformOrigin: '50% 40%'}}>
          {Array.from({length: 54}, (_, i) => (
            <div key={i} style={{height: 112, borderRadius: 12, overflow: 'hidden', background: `linear-gradient(135deg, #2a2e37, #1a1d24 ${40 + (i * 37) % 50}%)`,
              boxShadow: 'inset 0 0 0 1.5px rgba(255,255,255,0.07)'}}>
              {imgs.length ? <Img src={staticFile(imgs[i % imgs.length])} style={{width: '100%', height: '100%', objectFit: 'cover'}} /> : (
                <div style={{margin: 14, height: 10, width: `${40 + (i * 53) % 45}%`, borderRadius: 5, background: 'rgba(255,255,255,0.16)'}} />
              )}
            </div>
          ))}
        </div>
        <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(12,12,15,0.85) 0%, rgba(12,12,15,0) 30%, rgba(12,12,15,0) 55%, rgba(12,12,15,0.92) 100%)'}} />
      </div>
      {cnt ? (
        <div style={{position: 'absolute', left: 60, right: 60, top: 500, display: 'flex', justifyContent: 'center'}}>
          <div style={{background: '#0b0b0e', borderRadius: 22, padding: '12px 30px', display: 'flex', alignItems: 'baseline', gap: 16, boxShadow: `inset 0 0 0 2px ${ACC}`,
            opacity: ent(f, at('count') - 4, 8)}}>
            <span style={{fontSize: 68, fontWeight: 900, color: ACC, fontVariantNumeric: 'tabular-nums'}}>{cnt.prefix ?? ''}{fmt(cnt.to * c)}{cnt.suffix ?? ''}</span>
            <span style={{fontSize: 40, fontWeight: 600}}>{S(p, 'label', '')}</span>
          </div>
        </div>
      ) : null}
    </>
  );
};

// one number the speaker says, counting up to its value
// props: {to, prefix?, suffix?, label, eyebrow?} + cue `count`
const CounterG: React.FC<G> = ({f, at, p}) => {
  const a = at('count');
  const c = interpolate(f, [a, a + 30], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const land = ent(f, a + 30, 10);
  const inP = ent(f, 2, 12);
  return (
    <div style={{position: 'absolute', left: 60, top: 190, width: 960, height: 420, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      opacity: inP, translate: `0px ${(1 - inP) * 20}px`}}>
      <Pop at={a} src="tick.mp3" /><Pop at={a + 30} src="impact.mp3" level="hit" />
      {p.eyebrow ? <div style={{fontSize: 32, fontWeight: 600, letterSpacing: 6, color: MUTED}}>{S(p, 'eyebrow', '').toUpperCase()}</div> : null}
      {/* sized by the FINAL string so it never wraps or grows while counting (Poppins 900 ≈ 0.66em per glyph) */}
      <div style={{fontSize: Math.min(190, 940 / (0.66 * (S(p, 'prefix', '') + fmt((p.to as number) ?? 0) + S(p, 'suffix', '')).length)), fontWeight: 900, lineHeight: 1.1,
        whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', color: '#fff', scale: String(1 + 0.04 * Math.sin(Math.PI * land))}}>
        <span style={{color: ACC}}>{S(p, 'prefix', '')}</span>{fmt(((p.to as number) ?? 0) * c)}<span style={{color: ACC}}>{S(p, 'suffix', '')}</span>
      </div>
      <div style={{fontSize: 46, fontWeight: 600, color: MUTED, marginTop: 4}}>{S(p, 'label', '')}</div>
    </div>
  );
};

// a hub and up to four branches, each drawn on its word: line first, then the card
// props: {hub, branches: [{label, at}]}
// In a tall block (pip) the branches go to the corners and everything grows, so
// the card is filled and the labels stay readable at phone size.
const NodesG: React.FC<G> = ({f, at, p, H}) => {
  const br = ((p.branches as {label: string; at: string | number}[]) ?? []).slice(0, 4);
  const hub = ent(f, 2, 12, SNAP);
  const tall = H > 500;
  const w = tall ? 400 : 300, hgt = tall ? 130 : 100, hw = tall ? 340 : 280, hh = tall ? 190 : 160;
  const cy = 190 + H / 2;
  // an odd last branch in a tall block sits centred under (or over) the hub, so
  // three branches do not leave a corner of the card empty
  const mid = (i: number) => tall && br.length % 2 === 1 && i === br.length - 1;
  const pos = (i: number) => [mid(i) ? 540 - w / 2 : i % 2 ? 1020 - w : 60, i < 2 ? 190 : 190 + H - hgt];
  return (
    <>
      <svg width={1080} height={190 + H + 40} style={{position: 'absolute', left: 0, top: 0}}>
        {br.map((b, i) => {
          const [x, y] = pos(i);
          const d = ent(f, at(b.at), 12);
          const x2 = i % 2 ? x : x + w, y2 = y + hgt / 2;
          // short block: out of the hub's side; tall block: out of its top or bottom
          const x1 = tall ? (i % 2 ? 600 : 480) : (i % 2 ? 540 + hw / 2 : 540 - hw / 2);
          const y1 = tall ? cy + (i < 2 ? -hh / 2 : hh / 2) : cy;
          const yEdge = i < 2 ? y + hgt : y;
          const path = mid(i) ? `M540 ${y1} V${yEdge}` : tall ? `M${x1} ${y1} V${y2} H${x2}` : `M${x1} ${y1} H${(x1 + x2) / 2} V${y2} H${x2}`;
          const len = mid(i) ? Math.abs(yEdge - y1) + 10 : Math.abs(x2 - x1) + Math.abs(y2 - y1) + 40;
          return <path key={i} d={path} fill="none" stroke={ACC} strokeWidth={4} strokeLinecap="round"
            strokeDasharray={len} strokeDashoffset={len * (1 - d)} style={{filter: `drop-shadow(0 0 8px ${ACC})`}} />;
        })}
      </svg>
      <div style={{position: 'absolute', left: 540 - hw / 2, top: cy - hh / 2, width: hw, height: hh, borderRadius: 34, background: CARD, border: `2.5px solid ${ACC}`, boxSizing: 'border-box',
        display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontSize: tall ? 58 : 46, fontWeight: 900, lineHeight: 1.05,
        opacity: hub, scale: String(1.1 - 0.1 * hub), boxShadow: `0 0 50px ${ACC}55`}}>{S(p, 'hub', 'IA')}</div>
      {br.map((b, i) => {
        const [x, y] = pos(i);
        const q = ent(f, at(b.at) + 8, 10);
        return (
          <div key={i} style={{position: 'absolute', left: x, top: y, width: w, height: hgt, borderRadius: 24, background: CARD, border: `2px solid ${LINE}`, boxSizing: 'border-box',
            display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontSize: tall ? 48 : 40, fontWeight: 600, lineHeight: 1.1, padding: '0 14px',
            opacity: q, scale: String(1.1 - 0.1 * q)}}>
            <Pop at={at(b.at) + 8} />{b.label}
          </div>
        );
      })}
    </>
  );
};

// the CTA acted out: the keyword typed in a comment box, sent, then the DM arriving
// props: {keyword, placeholder?, dm} + cues `type`, `send`, `dm`
const CommentG: React.FC<G> = ({f, at, p}) => {
  const kw = S(p, 'keyword', 'QUERO');
  const t = at('type'), s = at('send'), m = at('dm');
  const n = Math.max(0, Math.min(kw.length, Math.floor((f - t) / 3)));
  const sent = ent(f, s, 10);
  const dm = ent(f, m, 12);
  const inP = ent(f, 2, 12);
  return (
    <>
      <Pop at={s} src="click.mp3" level="hit" /><Pop at={m} src="ui-pop.mp3" />
      <div style={{position: 'absolute', left: 70, top: 230, width: 940, height: 124, borderRadius: 62, background: '#fff', color: '#15171c', boxSizing: 'border-box',
        display: 'flex', alignItems: 'center', padding: '0 20px 0 44px', fontSize: 50, fontWeight: n ? 900 : 600, opacity: inP, translate: `0px ${(1 - inP) * 20}px`,
        boxShadow: '0 18px 50px rgba(0,0,0,0.5)'}}>
        <span style={{flex: 1, color: n ? ACC : '#9a968c'}}>{n ? kw.slice(0, n) : S(p, 'placeholder', 'Adicione um comentário…')}
          {f >= t && f < s && Math.floor(f / 8) % 2 === 0 ? <span style={{color: '#15171c'}}>|</span> : null}</span>
        <div style={{width: 88, height: 88, borderRadius: 44, background: ACC, display: 'flex', alignItems: 'center', justifyContent: 'center',
          scale: String(1 - 0.1 * Math.sin(Math.PI * sent))}}>
          {sent > 0 ? <Check p={sent} size={50} /> : <div style={{width: 0, height: 0, borderBottom: '26px solid #fff', borderLeft: '16px solid transparent', borderRight: '16px solid transparent'}} />}
        </div>
      </div>
      <div style={{position: 'absolute', left: 70, top: 420, width: 940, height: 130, borderRadius: 30, background: CARD, border: `2px solid ${LINE}`, boxSizing: 'border-box',
        display: 'flex', alignItems: 'center', gap: 26, padding: '0 34px', opacity: dm, translate: `0px ${(1 - dm) * -26}px`}}>
        <div style={{width: 70, height: 70, borderRadius: 35, background: ACC, flexShrink: 0}} />
        <div><div style={{fontSize: 30, fontWeight: 600, color: MUTED}}>Direct · agora</div>
          <div style={{fontSize: 44, fontWeight: 900, lineHeight: 1.1}}>{S(p, 'dm', 'Te enviei o link')}</div></div>
      </div>
    </>
  );
};

// "conta as conversas em que a última mensagem é do cliente... ficou sem resposta...
// queria comprar" — an inbox of three chats, the client's message last on each.
// props: {rows: [{text, at}] (≤3, the client's last message), tag, tagAfter}
// cues: sem (the "sem resposta" tag lands on every row), comprar (the tag turns
// into tagAfter, in the accent: what was really lost)
const InboxG: React.FC<G> = ({f, at, p}) => {
  const rows = ((p.rows as {text: string; at: string | number}[]) ?? [
    {text: 'Ainda tem disponível?', at: 2}, {text: 'Quanto fica?', at: 2}, {text: 'Entrega amanhã?', at: 2}]).slice(0, 3);
  const s = at('sem'), c = at('comprar');
  const tag = S(p, 'tag', 'sem resposta');
  const tagAfter = S(p, 'tagAfter', 'queria comprar');
  const turn = ent(f, c, 10);
  return (
    <>
      <Pop at={c} src="swoosh-soft.mp3" />
      {rows.map((r, i) => {
        const a = at(r.at);
        const e = ent(f, a);
        const t = ent(f, s + stag(i), 10);
        // the unread badge breathes while the row waits for an answer (no dead frame)
        const breathe = 0.75 + 0.25 * Math.sin((f + i * 9) * 0.12);
        return (
          <div key={i} style={{position: 'absolute', left: 60, top: 196 + i * 140, width: 960, height: 120, borderRadius: 30,
            background: CARD, border: `2px solid ${turn > 0.5 ? ACC : LINE}`, boxSizing: 'border-box', display: 'flex',
            alignItems: 'center', gap: 24, padding: '0 28px', opacity: Math.min(1, e * 1.6),
            translate: `${(1 - e) * 40}px 0px`, scale: String(1.06 - 0.06 * e), transformOrigin: 'left center'}}>
            <Pop at={a} />
            <Pop at={s + stag(i)} src="tick.mp3" />
            <div style={{width: 68, height: 68, borderRadius: 34, background: '#2b2f39', flexShrink: 0, display: 'flex',
              alignItems: 'center', justifyContent: 'center'}}>
              <svg width={34} height={34} viewBox="0 0 24 24"><circle cx={12} cy={8} r={4.2} fill="rgba(255,255,255,0.55)" />
                <path d="M3.8 21c.9-4.4 4.2-6.6 8.2-6.6s7.3 2.2 8.2 6.6" fill="rgba(255,255,255,0.55)" /></svg>
            </div>
            <div style={{flex: 1, fontSize: 42, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>
              {r.text}
            </div>
            <div style={{position: 'relative', height: 60, minWidth: 60, display: 'flex', alignItems: 'center', justifyContent: 'flex-end'}}>
              {t < 0.05 ? (
                <div style={{width: 46, height: 46, borderRadius: 23, background: '#e9e9ec', color: '#111', fontSize: 28, fontWeight: 900,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: breathe}}>1</div>
              ) : (
                <div style={{height: 56, padding: '0 22px', borderRadius: 28, display: 'flex', alignItems: 'center', fontSize: 40, fontWeight: 900,
                  whiteSpace: 'nowrap', opacity: t, translate: `${(1 - t) * 30}px 0px`,
                  background: turn > 0.5 ? ACC : 'transparent', border: `2px solid ${turn > 0.5 ? ACC : 'rgba(255,255,255,0.5)'}`,
                  color: turn > 0.5 ? '#fff' : MUTED, scale: String(1 + 0.05 * Math.sin(Math.PI * turn))}}>
                  {turn > 0.5 ? tagAfter : tag}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </>
  );
};

// the graphic library: name → component (see the table in references/auto.md)
const GRAPHICS: Record<string, React.FC<G>> = {
  chat: ChatG, assemble: MontagemG, approve: AprovacaoG, checklist: ChecklistG, grid: GradeG,
  compare: CompareG, wall: WallG, counter: CounterG, nodes: NodesG, comment: CommentG, inbox: InboxG,
};

// ============ LAYOUTS ("panel" / "pip") =======================================
// The reference look of creator Reels: a dark canvas, the speaker in a rounded
// card, and a motion-design panel that changes with every idea. Alternating
// these windows with full-frame talking head is what gives the edit its rhythm.
// Geometry (1080x1920):
//   panel  graphic card x36 y(70|330)..820 · speaker card x36 y860 1008x1024
//   pip    graphic card x36 y(70|330)..1240 · speaker card 470x600 centred at y1270
// The panel starts at 330 when a chapter title overlaps the window (the title
// owns y 150-320). Captions belong on the gap between the cards (y ~840 for
// panel): stackedOffsetY -0.062 / selectionY 0.4375 in captions.windows.
const BEBAS = loadBebas().fontFamily;
const INTER_CG = loadInterCG('normal', {weights: ['600']}).fontFamily;
const LAYOUT_GEO = {
  panel: {bottom: 820, card: {x: 36, y: 860, w: 1008, h: 1024}, zoom: 1.12, focusY: 300},
  pip: {bottom: 1240, card: {x: 305, y: 1270, w: 470, h: 600}, zoom: 0.66, focusY: 300},
} as const;

const LayoutScreen: React.FC<{items: LayoutItem[]; chapters: Chapter[]}> = ({items, chapters}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const active = items.find((it) => {
    const a = Math.round(it.start * fps) + VIDEO_LAG;
    const b = Math.round(it.end * fps) + VIDEO_LAG;
    return frame >= a && frame < b;
  });
  if (!active) return null;
  const a = Math.round(active.start * fps) + VIDEO_LAG;
  const b = Math.round(active.end * fps) + VIDEO_LAG;
  const titled = chapters.some((c) => c.start < active.end && c.end > active.start);
  const geo = LAYOUT_GEO[active.layout];
  const top = titled ? 330 : 70;
  const h = geo.bottom - top;
  const {x, y, w, h: ch} = geo.card;
  const s = active.zoom ?? geo.zoom;
  const src = active.src;
  // a graphic that can grow fills a tall card (pip); the others keep their 420 block
  const gH = src.startsWith('graphic:') && TALL_GRAPHICS.has(src.slice(8)) && h >= 700 ? Math.min(h - 180, 650) : 420;
  return (
    <Sequence from={a} durationInFrames={Math.max(1, b - a)}>
      <AbsoluteFill style={{backgroundColor: '#08080a'}}>
        <div style={{position: 'absolute', left: 36, top, width: 1008, height: h, borderRadius: 40, overflow: 'hidden',
          background: 'radial-gradient(120% 90% at 50% 0%, #1b1e25 0%, #0c0c0f 72%)', boxShadow: 'inset 0 0 0 1.5px rgba(255,255,255,0.08)'}}>
          {src.startsWith('graphic:') ? null : /\.(mp4|mov|webm)$/i.test(src) ? (
            <Video src={staticFile(src)} muted loop style={{width: '100%', height: '100%', objectFit: active.fit ?? 'cover', objectPosition: 'top'}} />
          ) : (
            <Img src={staticFile(src)} style={{width: '100%', height: '100%', objectFit: active.fit ?? 'cover', objectPosition: 'top'}} />
          )}
        </div>
        {src.startsWith('graphic:') ? (
          // graphics are authored from y 190 down: centre that block in the panel
          <BandGraphic name={src.slice(8)} cues={active.cues ?? {}} baseStartFrame={a} props={active.props} bare
            H={gH} dy={top + (h - gH) / 2 - 190} />
        ) : null}
        <div style={{position: 'absolute', left: x, top: y, width: w, height: ch, borderRadius: 44, overflow: 'hidden',
          boxShadow: '0 0 0 2px rgba(255,255,255,0.14), 0 24px 60px rgba(0,0,0,0.6)'}}>
          <OffthreadVideo src={staticFile('cut.mp4')} muted trimBefore={a}
            style={{position: 'absolute', width: 1080 * s, height: 1920 * s, left: -(1080 * s - w) / 2,
              top: -(active.focusY ?? geo.focusY) * s}} />
        </div>
      </AbsoluteFill>
    </Sequence>
  );
};

// ============ CHAPTER TITLES ==================================================
// One short headline per beat at the top of the frame: a tracked eyebrow and a
// condensed title fitted to the width, one word in the accent. `strike` crosses
// the title out (the thing the video says you no longer need).
const ChapterTitles: React.FC<{items: Chapter[]; layouts: LayoutItem[]}> = ({items, layouts}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const c = items.find((it) => frame >= Math.round(it.start * fps) + VIDEO_LAG && frame < Math.round(it.end * fps) + VIDEO_LAG);
  if (!c) return null;
  const a = Math.round(c.start * fps) + VIDEO_LAG;
  const b = Math.round(c.end * fps) + VIDEO_LAG;
  const f = frame - a;
  const p = ent(f, 0, 11, SNAP);
  const out = interpolate(frame, [b - 4, b], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  // the title leaves by moving: up through its own mask, accelerating into the cut
  const lv = interpolate(frame, [b - 7, b], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: LEAVE});
  const title = c.title.toLocaleUpperCase('pt-BR');
  // over the plain camera the title sits on the speaker's forehead: keep it a label
  // (128px), not a banner. Inside a layout window it owns its own dark strip (172px).
  const t = frame / fps;
  const inLayout = layouts.some((l) => t >= l.start && t < l.end);
  const size = Math.min(inLayout ? 172 : 128, fitText({text: title, withinWidth: 940, fontFamily: BEBAS, fontWeight: 400}).fontSize);
  const acc = (c.accent ?? '').toLocaleUpperCase('pt-BR');
  const cut = acc ? title.indexOf(acc) : -1;
  const strike = c.strike ? ent(f, 10, 9) : 0;
  return (
    <AbsoluteFill style={{alignItems: 'center', opacity: out}}>
      <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0.55) 16%, rgba(0,0,0,0) 26%)', opacity: p}} />
      {c.eyebrow ? (
        <div style={{position: 'absolute', top: 152, fontFamily: INTER_CG, fontWeight: 600, fontSize: 28, letterSpacing: 6,
          color: 'rgba(255,255,255,0.8)', opacity: p}}>{c.eyebrow.toLocaleUpperCase('pt-BR')}</div>
      ) : null}
      <div style={{position: 'absolute', top: 190, height: size * 1.02, overflow: 'hidden'}}>
        <div style={{position: 'relative', fontFamily: BEBAS, fontSize: size, lineHeight: 1.02, letterSpacing: 1, whiteSpace: 'nowrap',
          color: `rgba(255,255,255,${1 - 0.15 * strike})`, translate: `0px ${(1 - p) * size * 0.6 - lv * size * 1.05}px`, opacity: p, scale: String(1 + (creep(f) - 1) / 2),
          // a struck title stays legible on a bright wall: tight dark edge + the soft glow
          textShadow: c.strike ? '0 0 3px rgba(0,0,0,0.85), 0 2px 10px rgba(0,0,0,0.7), 0 6px 30px rgba(0,0,0,0.55)' : '0 6px 30px rgba(0,0,0,0.55)'}}>
          {cut < 0 ? title : (
            <>{title.slice(0, cut)}<span style={{color: ACC}}>{acc}</span>{title.slice(cut + acc.length)}</>
          )}
          {c.strike ? (
            <div style={{position: 'absolute', left: 0, top: '46%', height: Math.max(6, size * 0.06), width: `${strike * 100}%`, background: ACC, boxShadow: '0 0 0 2px rgba(0,0,0,0.45)'}} />
          ) : null}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// CTA: a follow button tapped on "me segue". Data: followCta {start, end, at}.
const FollowCta: React.FC<FollowCtaData> = ({start, end, at}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const a = Math.round(start * fps) + VIDEO_LAG;
  const b = Math.round(end * fps);
  const f = frame - a;
  if (f < 0 || frame >= b) return null;
  const tap = Math.round(at * fps) + VIDEO_LAG - a;
  const p = ent(f, 3, 12);
  const on = ent(f, tap, 10);
  const out = interpolate(frame, [b - 6, b], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const dip = 1 - 0.07 * Math.sin(Math.PI * clamp((f - tap) / 8, 0, 1));
  return (
    <AbsoluteFill style={{alignItems: 'center', fontFamily}}>
      <Pop at={a + tap} src="click.mp3" level="hit" />
      <div style={{marginTop: 212, height: 100, padding: '0 52px', borderRadius: 50, display: 'flex', alignItems: 'center', gap: 16, fontSize: 48, fontWeight: 900,
        background: on > 0.5 ? ACC : '#fff', color: on > 0.5 ? '#fff' : '#0a0a0c', opacity: p * out, translate: `0px ${(1 - p) * -24}px`, scale: String(dip),
        boxShadow: '0 16px 44px rgba(0,0,0,0.45)'}}>
        {on > 0.5 ? 'Seguindo' : '+ Seguir'}
        {on > 0.5 ? <Check p={on} size={48} /> : null}
      </div>
    </AbsoluteFill>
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
