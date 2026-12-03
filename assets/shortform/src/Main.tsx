/**
 * SHORT-FORM composition (Reels/TikTok/Shorts) — DATA-DRIVEN. DO NOT EDIT.
 *
 * All per-video values live in ../public/edit-data.json (schema in README.md):
 * camera zooms, hook headline, captions config, image inserts,
 * behind-the-subject windows, soundtrack. Machine-generated data files in
 * public/: captions.json (captions_for_remotion.py), track.json
 * (face_track.py), segments.json (EDL output-timeline boundaries).
 *
 * The ONE editable file is CustomGraphics.tsx — bespoke motion graphics only.
 *
 * Audio: keep layers low (whoosh ~0.09, pop ~0.12, music ~0.0445) and always run
 * a final loudnorm pass on the render — voice + music + SFX summed will clip.
 */
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  staticFile,
  interpolate,
  Easing,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {loadFont} from '@remotion/google-fonts/Poppins';
import {loadFont as loadInter} from '@remotion/google-fonts/Inter';
import {measureText} from '@remotion/layout-utils';
import captions from '../public/captions.json';
import track from '../public/track.json';
import segData from '../public/segments.json';
import editData from '../public/edit-data.json';
import {CustomGraphics, TransitionCamera} from './CustomGraphics';
import {VIDEO_LAG} from './lag';
import {Pointers} from './Pointers';
import {Stage} from './Stage';
import {Effects} from './Effects';
import {StackedCaptions} from './StackedCaptions';
import {ScatterCaptions} from './ScatterCaptions';
import {GradientCaptions} from './GradientCaptions';
import {SimpleCaptions, SIMPLE_VARIANTS} from './SimpleCaptions';
import {SelectionCaptions} from './SelectionCaptions';
import {HEROES, heroHides} from './heroWords';
import type {Hero} from './heroWords';
import {HookLoop} from './loops';
import type {LoopSpec} from './loops';

const {fontFamily} = loadFont('normal', {weights: ['400', '600', '900']});
// "caixa" headline: Instagram's own text-background look is a plain grotesk, not Poppins
const INTER = loadInter('normal', {weights: ['600', '800']}).fontFamily;

// ============ TYPES + DATA ====================================================
type Caption = {text: string; startMs: number; endMs: number};
type Insert = {src: string; start: number; end: number};
type BehindImage = {kind: 'image'; src: string; matte: string; start: number; dur: number};
type BehindWords = {kind: 'words'; words: {t: string; at: number}[]; matte: string; start: number; dur: number};
type Behind = BehindImage | BehindWords;

export type EditData = {
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  camera: {
    enabled: boolean; zooms: number[]; pushIn: number; targetX: number; targetY: number;
    // "cuts" (default): zooms[] cycles on EVERY cut. "beats": the zoom only
    // steps where the script changes block — `beatCuts` lists those cuts (`at`
    // exactly as segments.json states it, same as transitions[]) and every
    // segment inside a block holds the block's zoom.
    zoomCutsMode?: 'cuts' | 'beats';
    beatCuts?: number[];
  };
  hook: {
    enabled: boolean; endSec: number; lines: string[]; logo: string | null; sign: string | null;
    // `text` is preferred over `lines`: the headline is ALWAYS re-broken into
    // exactly two balanced lines and the size fitted to them (see twoLines /
    // fitHeadline). Anything in `lines` is joined back into one string first.
    text?: string;
    // "outline" (default): white text + thick black stroke, no card — the
    //   MrBeast/TikTok headline.
    // "card": Poppins Black on a dark rounded card, UPPERCASE, optional logo row.
    // "realce": each line on its own solid orange marker block.
    // "misto": line 1 light white, line 2 heavy orange.
    // "caixa": Instagram-native text background — each line white on a tight
    //   square black box, centred at chest height, static, hard cut out.
    style?: 'outline' | 'card' | 'realce' | 'misto' | 'caixa';
    keywords?: string[];   // caixa: words set heavier (case/punctuation ignored)
    accent?: string;       // realce/misto paint (Estilo card pick; default #ff5200)
    fontSizePx?: number;   // auto-fit CEILING (alias of maxFontPx, kept for compat)
    maxFontPx?: number;    // auto-fit ceiling (per-style default)
    safeWidth?: number;    // auto-fit width budget (per-style default)
    strokePx?: number;     // outline: black stroke width (default 12)
    paddingTop?: number;   // distance from top (per-style default)
    lineHeight?: number;
    // motion loop behind the headline (src/loops): full frame or `region`,
    // on from frame 0, fades with the hook; dim defaults to 0.3
    loop?: LoopSpec & {region?: {x: number; y: number; w: number; h: number}};
  };
  captions: {
    enabled: boolean;
    fontSize: number;
    maxWords: number;
    safeWidth: number;
    paddingBottom: number;
    // ranges (seconds) where the caption sits somewhere else — used by the
    // "tela dividida" style to park it on the seam between image and video
    // gradientY (gradiente only): block centre, 0–1 of height, for blocks whose
    // midpoint falls in the window — the director's per-moment placement
    windows?: {start: number; end: number; paddingBottom?: number; gradientY?: number}[];
    // "karaoke" (default, single line), "stacked" (multi-font stack + pencil
    // outline + click/scratch SFX, reads public/caption-cues.json) or "scatter"
    // (serif, lowercase, scattered word-by-word — reads captions.json alone).
    // The three STATIC ones ("simples", "serifada", "classica") live in
    // SimpleCaptions.tsx and take no tunables — they ARE the tuning.
    // "gradiente" / "gradiente-contorno" (GradientCaptions.tsx): a heavy 2–3
    // line block, one emphasis word in a white→accent gradient; contorno adds a
    // black outline. Up top by default, dropping to the band while the
    // hook/stage/hero own the top; windows[].gradientY places it by hand.
    // "minimal" (SimpleCaptions.tsx) is the quiet static phrase caption that
    // hides itself whenever a front stage item or the hook is on screen.
    style?: 'karaoke' | 'stacked' | 'scatter' | 'simples' | 'serifada' | 'classica' | 'minimal' | 'gradiente' | 'gradiente-contorno';
    accent?: string;                    // gradiente/stacked paint (Estilo pick; default #ff5200)
    gradientPosition?: 'top' | 'bottom'; // gradiente: default "top"
    gradientCase?: 'natural' | 'upper'; // gradiente: default "natural" (as transcribed)
    gradientFontSize?: number;          // gradiente: size ceiling (default 92)
    gradientSafeWidth?: number;         // gradiente: width the widest line is fitted to (default 860)
    scatterOffsetY?: number;   // scatter: block centre, fraction of height
    scatterFontSize?: number;  // scatter: ordinary word size (default 58)
    scatterSafeWidth?: number; // scatter: layout width budget (default 940)
    stackedOffsetY?: number;
    fontScale?: number;
    sfx?: {enabled?: boolean; clickVolume?: number; scratchVolume?: number};
    // words shown BIG behind the head (Stage → ui `heroWord`); the caption skips
    // any cue mostly inside a hero window that shares one of its words
    hero?: Hero[];
  };
  inserts: Insert[];
  behind: Behind[];
  // whole-picture matte effects — schema in Effects.tsx / shortform.md "Efeitos com matte"
  effects?: import('./Effects').Effect[];
  // Fixed full-frame vignette overlay (see <Vignette/> below). Absent = nothing
  // drawn. NEVER bake `vignette` into the Phase-1 grade of an edit with zoom: the
  // camera crops it away. `src` is a black+alpha PNG in public/ (helpers/
  // make_vignette.py); `hideDuring` fades it out over windows that bring their
  // own canvas — a string names an effects[].type (or stage[].component), an
  // object is an explicit {start,end} in seconds.
  vignette?: {src?: string; hideDuring?: (string | {start: number; end: number})[]};
  soundtrack: {enabled: boolean; file: string; volume: number};
  // false = no template SFX at all (whoosh, pop, cut click, stage sfx) — the
  // "só voz" mix. The final loudnorm pass still runs.
  sfx?: boolean;
};

const D = editData as unknown as EditData;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const clamp01 = (v: number) => clamp(v, 0, 1);

// SFX played at an appearance (whoosh) or a pop for shapes. Every template
// sound goes through here, so `sfx: false` silences them all in one place.
export const Sfx: React.FC<{src: string; volume?: number}> = ({src, volume = 0.09}) =>
  D.sfx === false ? null : <Audio src={staticFile(`sfx/${src}`)} volume={volume} />;

// ============ DYNAMIC CAMERA (hard zoom on cuts + push-in + eye tracking) ======
// 0…1: how far the camera is opened for a stage item (`stage[].makeRoom`,
// default true). Eases over 8 frames at both ends; VIDEO_LAG = OffthreadVideo lag (src/lag.ts).
type RoomItem = {start: number; end: number; makeRoom?: boolean; enter?: string; component?: string};
const STAGE_ITEMS = (editData as {stage?: RoomItem[]}).stage ?? [];
// chest-band cards and the full-screen title card need no headroom: opening the
// camera under them would undo the punch-in the edit is built on
const NO_ROOM = new Set(['glassLight', 'titleCard']);
// hero words (captions.hero) sit in the same band above the head: they open it too.
// effects[]: orbit (its ring needs the band round the head) and the editorial
// group (headlineWall, uiWorld, coverStory: they need the room round him) and the
// style group's glassType / paperCut (the word / the stickers live in that band) open it
const FX_ROOM_TYPES = new Set(['orbit', 'headlineWall', 'uiWorld', 'coverStory', 'glassType', 'paperCut']);
const FX_ROOM = ((editData as {effects?: (RoomItem & {type: string})[]}).effects ?? []).filter((e) => FX_ROOM_TYPES.has(e.type));
const ROOM_ITEMS = [...STAGE_ITEMS, ...HEROES, ...FX_ROOM].filter((it) => it.makeRoom ?? !NO_ROOM.has((it as RoomItem).component ?? ''));
// `enter: "zoomThrough"` items push the whole picture in a touch as they fly past
const PUSH_ITEMS = STAGE_ITEMS.filter((it) => it.enter === 'zoomThrough');
function pushFactor(frame: number, fps: number): number {
  let k = 0;
  for (const it of PUSH_ITEMS) {
    const a = Math.round(it.start * fps) + VIDEO_LAG;
    const v =
      frame < a + 5
        ? interpolate(frame, [a - 3, a + 5], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)})
        : interpolate(frame, [a + 5, a + 22], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.sin)});
    k = Math.max(k, v);
  }
  return k;
}
function roomFactor(frame: number, fps: number): number {
  let r = 0;
  for (const it of ROOM_ITEMS) {
    const a = Math.round(it.start * fps) + VIDEO_LAG;
    const b = Math.round(it.end * fps) + VIDEO_LAG;
    const v = Math.min(
      interpolate(frame, [a - 8, a], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)}),
      interpolate(frame, [b - 8, b], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
    );
    r = Math.max(r, v);
  }
  return r;
}

// The camera transform of the base picture at a GLOBAL frame: draw at
// translate(tx,ty) scale(S) from the top-left. Exported so the Stage can map
// source-space positions (the person silhouette) into the frame.
export function cameraAt(frame: number, width: number, height: number, fps: number): {S: number; tx: number; ty: number} {
  const cam = D.camera;

  let S = 1;
  let tx = 0;
  let ty = 0;
  if (cam.enabled) {
    // which cut segment is this frame in?
    const segs = segData.segments;
    let idx = 0;
    // VIDEO_LAG (src/lag.ts): the hard zoom steps on the frame the picture cuts.
    for (let i = 0; i < segs.length; i++) {
      if (frame - VIDEO_LAG >= Math.round(segs[i].start * fps)) idx = i;
    }
    const segFrom = Math.round(segs[idx].start * fps) + VIDEO_LAG;
    const segLen = Math.max(1, Math.round(segs[idx].dur * fps));
    // beats mode: the zoom index is the BLOCK, not the segment — count the beat
    // cuts at or before this segment's start (in frames, like everything here)
    const zi =
      cam.zoomCutsMode === 'beats'
        ? (cam.beatCuts ?? []).filter((b) => Math.round(b * fps) <= Math.round(segs[idx].start * fps)).length
        : idx;
    const base = cam.zooms[zi % cam.zooms.length] ?? 1.14;
    const push = cam.pushIn * clamp01((frame - segFrom) / segLen);
    S = base + push;

    const pts = track.points as [number, number][];
    const [cx, cy] = pts[Math.min(frame, pts.length - 1)] ?? [0.5, 0.4];
    tx = cam.targetX * width - cx * width * S;
    ty = cam.targetY * height - cy * height * S;
    tx = clamp(tx, width - width * S, 0); // never reveal an edge
    ty = clamp(ty, height - height * S, 0);

    // make room: while a stage item is up, open to the widest framing so the
    // band above the head is free for it (a close-up at 1.2× leaves no headroom)
    const room = roomFactor(frame, fps);
    if (room > 0) {
      S = S + (1 - S) * room;
      tx *= 1 - room;
      ty *= 1 - room;
    }

    // zoomThrough push: scale about the frame centre (never reveals an edge, z ≥ 1)
    const z = 1 + 0.05 * pushFactor(frame, fps);
    if (z > 1) {
      tx = width / 2 - (width / 2 - tx) * z;
      ty = height / 2 - (height / 2 - ty) * z;
      S *= z;
    }
  }

  return {S, tx, ty};
}

// src defaults to the base cut. frameOffset lets a windowed layer (e.g. a person
// matte inside a <Sequence>) use the GLOBAL frame for the camera math so it stays
// aligned with the base. transparent enables ProRes alpha (person matte).
// children render inside the same transformed space.
// startFrom: first frame of `src` to play — a full-length person matte mounted
// inside a window starts at the window, not at its own frame 0.
// muted: a second copy of the cut (effects[] redraw the picture) must not play
// the voice twice — default mutes everything but the cut itself.
export const DynamicVideo: React.FC<{src?: string; frameOffset?: number; startFrom?: number; transparent?: boolean; muted?: boolean; children?: React.ReactNode}> = ({
  src = 'cut.mp4',
  frameOffset = 0,
  startFrom = 0,
  transparent = false,
  muted,
  children,
}) => {
  const frame = useCurrentFrame() + frameOffset;
  const {width, height, fps} = useVideoConfig();
  const {S, tx, ty} = cameraAt(frame, width, height, fps);

  return (
    <AbsoluteFill>
      <div
        style={{
          width,
          height,
          transformOrigin: '0 0',
          transform: `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${S.toFixed(4)})`,
        }}
      >
        <OffthreadVideo src={staticFile(src)} transparent={transparent} startFrom={startFrom || undefined} muted={muted ?? src !== 'cut.mp4'} style={{width, height}} />
        {children}
      </div>
    </AbsoluteFill>
  );
};

// ============ BEHIND-THE-SUBJECT (element between person and background) ========
// Layer: base cut (bg+person) → element → person matte on top (person redrawn,
// so the element sits behind it). The matte is a ProRes 4444 alpha .mov from
// person_matte.py, one file per window, frame 0 = window start. Elements anchor
// to the TOP of the frame (a centered element hides behind the torso).
const BehindImageEl: React.FC<{src: string; totalFrames: number}> = ({src, totalFrames}) => {
  const f = useCurrentFrame();
  const enter = interpolate(f, [0, 9], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const exit = interpolate(f, [totalFrames - 8, totalFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const op = Math.min(enter, exit);
  const grow = interpolate(f, [0, totalFrames], [1, 1.08], {extrapolateRight: 'clamp'});
  const scale = interpolate(enter, [0, 1], [0.94, 1]) * grow;
  return (
    <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center'}}>
      <Sfx src="whoosh.mp3" />
      {/* top-weighted so the image frames the head instead of hiding behind the torso */}
      <div style={{width: 1000, height: 1250, marginTop: 40, borderRadius: 30, overflow: 'hidden', opacity: op, scale: String(scale), boxShadow: '0 24px 70px rgba(0,0,0,0.55)'}}>
        <Img src={staticFile(src)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
      </div>
    </AbsoluteFill>
  );
};

const BehindWordsEl: React.FC<{words: {t: string; at: number}[]; startSec: number; totalFrames: number}> = ({words, startSec, totalFrames}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const scrim = interpolate(f, [0, 8, totalFrames - 8, totalFrames], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center', paddingTop: 180}}>
      <AbsoluteFill style={{background: 'rgba(0,0,0,0.26)', opacity: scrim}} />
      {words.map((w, i) => {
        const from = Math.round((w.at - startSec) * fps);
        const to = i + 1 < words.length ? Math.round((words[i + 1].at - startSec) * fps) : totalFrames;
        if (f < from || f >= to) return null;
        const local = f - from;
        const pop = interpolate(local, [0, 6], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.back(1.7))});
        const op = interpolate(local, [0, 4], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
        return (
          <div key={i} style={{position: 'absolute', fontFamily, fontWeight: 900, fontSize: 360, color: '#fff', opacity: op, scale: String(0.72 + 0.28 * pop), letterSpacing: -12, textShadow: '0 6px 30px rgba(0,0,0,0.5)'}}>
            {w.t}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const BehindSubject: React.FC = () => {
  const {fps} = useVideoConfig();
  return (
    <>
      {D.behind.map((b, i) => {
        const from = Math.round(b.start * fps);
        const duration = Math.round(b.dur * fps);
        return (
          <Sequence key={i} from={from} durationInFrames={duration} layout="none">
            {b.kind === 'image' ? (
              <BehindImageEl src={b.src} totalFrames={duration} />
            ) : (
              <BehindWordsEl words={b.words} startSec={b.start} totalFrames={duration} />
            )}
            <DynamicVideo src={b.matte} frameOffset={from} transparent />
          </Sequence>
        );
      })}
    </>
  );
};

// ============ KARAOKE CAPTIONS (1 line, ≤3 words, rise up, safe-margin fit) =====
const cleanW = (t: string) => t.replace(/[.,!?…]+$/, '');
const isBreak = (t: string) => /[.,!?…]$/.test(t);

function buildLines(caps: Caption[], maxWords: number): Caption[][] {
  const lines: Caption[][] = [];
  let cur: Caption[] = [];
  for (const w of caps) {
    cur.push(w);
    if (cur.length >= maxWords || isBreak(w.text)) {
      lines.push(cur);
      cur = [];
    }
  }
  if (cur.length) lines.push(cur);
  return lines;
}
const LINES = buildLines(captions as Caption[], D.captions.maxWords);

const Word: React.FC<{caption: Caption; lineFromFrame: number}> = ({caption, lineFromFrame}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const startLocal = (caption.startMs / 1000) * fps - lineFromFrame;
  const p = interpolate(frame, [startLocal, startLocal + 7], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  return (
    <span
      style={{
        display: 'inline-block',
        opacity: p,
        translate: `0px ${interpolate(p, [0, 1], [34, 0])}px`,
        marginRight: 18,
      }}
    >
      {cleanW(caption.text)}
    </span>
  );
};

// captions.windows lets the caption sit somewhere else for part of the video —
// the "tela dividida" style parks it on the seam between image and video. It is
// resolved PER FRAME, not per line: a line that starts before a window and runs
// into it has to move mid-line, otherwise it stays stuck at the bottom.
const CaptionShell: React.FC<{fromFrame: number; children: React.ReactNode}> = ({fromFrame, children}) => {
  const {fps} = useVideoConfig();
  const local = useCurrentFrame();
  const C = D.captions;
  // Compared in FRAMES, never seconds: window bounds are rounded in the JSON, and
  // an epsilon comparison there lands a frame off. VIDEO_LAG: src/lag.ts.
  const f = fromFrame + local;
  const w = (C.windows || []).find(
    (x) => x.paddingBottom !== undefined && f >= Math.round(x.start * fps) + VIDEO_LAG && f < Math.round(x.end * fps) + VIDEO_LAG,
  );
  return (
    <AbsoluteFill
      style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: w ? w.paddingBottom : C.paddingBottom}}
    >
      {children}
    </AbsoluteFill>
  );
};

const Karaoke: React.FC = () => {
  const {fps, durationInFrames} = useVideoConfig();
  const C = D.captions;
  return (
    <>
      {LINES.map((line, i) => {
        const from = Math.round((line[0].startMs / 1000) * fps);
        const nextFrom =
          i + 1 < LINES.length ? Math.round((LINES[i + 1][0].startMs / 1000) * fps) : durationInFrames;
        const duration = Math.max(1, nextFrom - from);
        if (heroHides(line[0].startMs, line[line.length - 1].endMs, line.map((w) => w.text))) return null;
        const lineText = line.map((w) => cleanW(w.text)).join(' ');
        const {width} = measureText({
          text: lineText,
          fontFamily,
          fontSize: C.fontSize,
          fontWeight: 900,
          letterSpacing: '-1px',
        });
        // safe-margin fit: scale down so the line clears the platform action rail
        const fit = Math.min(1, C.safeWidth / width);
        return (
          <Sequence key={i} from={from} durationInFrames={duration} layout="none">
            <CaptionShell fromFrame={from}>
              <div
                style={{
                  fontFamily,
                  fontWeight: 900,
                  fontSize: C.fontSize,
                  color: 'white',
                  lineHeight: 1,
                  letterSpacing: -1,
                  whiteSpace: 'nowrap',
                  scale: String(fit),
                  textShadow: '0 4px 20px rgba(0,0,0,0.55)',
                }}
              >
                {line.map((w, j) => (
                  <Word key={j} caption={w} lineFromFrame={from} />
                ))}
              </div>
            </CaptionShell>
          </Sequence>
        );
      })}
    </>
  );
};

// ============ ILLUSTRATIVE IMAGE INSERTS (rounded card + shadow, upper zone) ====
const CARD_W = 780;
const CARD_H = 500;
const CARD_TOP = 90;

const InsertCard: React.FC<{src: string; totalFrames: number}> = ({src, totalFrames}) => {
  const frame = useCurrentFrame();
  const enter = interpolate(frame, [0, 9], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const exit = interpolate(frame, [totalFrames - 7, totalFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const opacity = Math.min(enter, exit);
  // dynamic zoom: the image itself grows slowly while on screen (Ken-Burns)
  const grow = interpolate(frame, [0, totalFrames], [1, 1.08], {extrapolateRight: 'clamp'});
  const scale = interpolate(enter, [0, 1], [0.92, 1]) * grow;
  const y = interpolate(enter, [0, 1], [26, 0]);
  return (
    <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center'}}>
      <Sfx src="whoosh.mp3" />
      <div style={{width: CARD_W, height: CARD_H, marginTop: CARD_TOP, borderRadius: 28, overflow: 'hidden', opacity, scale: String(scale), translate: `0px ${y}px`, boxShadow: '0 18px 50px rgba(0,0,0,0.45)'}}>
        <Img src={staticFile(src)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
      </div>
    </AbsoluteFill>
  );
};

const Inserts: React.FC = () => {
  const {fps} = useVideoConfig();
  return (
    <>
      {D.inserts.map((it, i) => {
        const from = Math.round(it.start * fps);
        const duration = Math.round((it.end - it.start) * fps);
        return (
          <Sequence key={i} from={from} durationInFrames={duration} layout="none">
            <InsertCard src={it.src} totalFrames={duration} />
          </Sequence>
        );
      })}
    </>
  );
};

// ============ SOUNDTRACK (local ACE-Step AI track or a user file) — background bed ===
const Soundtrack: React.FC = () => {
  const {durationInFrames} = useVideoConfig();
  const S = D.soundtrack;
  return (
    <Audio
      src={staticFile(S.file)}
      volume={(f) =>
        interpolate(f, [0, 10, durationInFrames - 24, durationInFrames], [0, S.volume, S.volume, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      }
    />
  );
};

// ============ VISUAL HOOK (static headline in the first ~4s — always on) =======
// Copy comes from edit-data.json `hook.lines` — written like a copywriting/
// virality specialist from the cut transcript (curiosity gap · high stakes ·
// specificity · urgency). Four styles via `hook.style`, ALL of them two lines
// with the size fitted to the text:
//   "outline" (default): white + thick black stroke, no card, sentence-case,
//     sits lower (paddingTop~330, may overlap the top of the head) — TikTok.
//   "card": Poppins Black on a dark-gray rounded card, UPPERCASE, optional
//     logo + symbol row above.
//   "realce": each line on its own solid orange marker block.
//   "misto": line 1 light white, line 2 heavy orange.
// The FIRST FRAME IS THE COVER: the feed and the profile grid show frame 0, so
// the headline is fully on screen from frame 0 — no fade or rise in, only a
// fade out at endSec. A soft whoosh plays at the start. Tunables:
// fontSizePx / maxFontPx (ceiling for the fit — NOT a fixed size), safeWidth,
// strokePx, paddingTop, lineHeight.
// ---- ALWAYS two lines, size fitted to them ----------------------------------
// The headline has one job: be read in a glance. A third line shrinks the type
// and costs exactly that, so whatever comes in is re-broken into TWO balanced
// lines and the size is fitted to the widest one. Author `hook.text` as a plain
// sentence and let this do the breaking — hand-broken `lines` get rejoined.
const HL_MIN = 28;

type HlStyle = {weights: [number, number]; cap: number; safeW: number; lh: number; top: number; family?: string};
const HL_STYLES: Record<string, HlStyle> = {
  outline: {weights: [800, 800], cap: 51, safeW: 900, lh: 1.02, top: 330},
  card: {weights: [900, 900], cap: 46, safeW: 820, lh: 1.06, top: 120},
  realce: {weights: [900, 900], cap: 48, safeW: 830, lh: 1.04, top: 300},
  misto: {weights: [400, 900], cap: 55, safeW: 900, lh: 0.98, top: 300},
  // measured at 700: lines mix 600 with 800 keywords; `top` unused (centred at 65%)
  caixa: {weights: [700, 700], cap: 56, safeW: 820, lh: 1.16, top: 0, family: INTER},
};

const hlWidth = (text: string, size: number, weight: number, family = fontFamily) =>
  text
    ? measureText({text, fontFamily: family, fontSize: size, fontWeight: weight, letterSpacing: '-1px'}).width
    : 0;

// Balance by MEASURED width, not word count: "É assim que vai" and "ficar a sua
// headline" are 4 words and 3 words but nearly the same width — counting words
// would break it in the wrong place.
function twoLines(text: string, weights: [number, number], family?: string): [string, string] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return [words[0] ?? '', ''];
  let best: [string, string] = [words[0], words.slice(1).join(' ')];
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const d = Math.abs(hlWidth(a, 100, weights[0], family) - hlWidth(b, 100, weights[1], family));
    if (d < bestDiff) {
      bestDiff = d;
      best = [a, b];
    }
  }
  return best;
}

// "caixa" only: the reference hook runs to three short lines when the sentence
// is long. Same measured balance, minimising the widest of the three.
function threeLines(text: string, weight: number, family?: string): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  let best: string[] = [];
  let bestW = Infinity;
  for (let i = 1; i < words.length - 1; i++) {
    for (let j = i + 1; j < words.length; j++) {
      const ls = [words.slice(0, i), words.slice(i, j), words.slice(j)].map((w) => w.join(' '));
      const w = Math.max(...ls.map((l) => hlWidth(l, 100, weight, family)));
      if (w < bestW) {
        bestW = w;
        best = ls;
      }
    }
  }
  return best;
}

// Width scales with size, but letterSpacing (-1px per gap) does NOT — so the
// first estimate is off by a few px on long lines. One refinement pass at the
// estimated size fixes that; iterating further buys nothing.
function fitHeadline(lines: string[], s: HlStyle): number {
  const widest = (size: number) =>
    Math.max(...lines.map((l, i) => hlWidth(l, size, s.weights[Math.min(i, 1)], s.family)));
  let size = Math.floor((s.safeW / Math.max(1, widest(100))) * 100);
  size = clamp(Math.floor((s.safeW / Math.max(1, widest(size))) * size), HL_MIN, s.cap);
  return size;
}

const HookInner: React.FC<{totalFrames: number}> = ({totalFrames}) => {
  const f = useCurrentFrame();
  const H = D.hook;
  // no entry animation: frame 0 is the video's cover and must already read
  const op = interpolate(f, [totalFrames - 9, totalFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const y = 0;
  const accent = H.accent ?? '#ff5200';

  const styleId = H.style ?? 'outline';
  const S = HL_STYLES[styleId] ?? HL_STYLES.outline;
  const raw = (H.text ?? (H.lines || []).join(' ')).trim();
  let lines: string[] = twoLines(styleId === 'card' ? raw.toUpperCase() : raw, S.weights, S.family);
  // fontSizePx is a CEILING, never a fixed size. As a hard override it silently
  // defeats the whole point: at a size the text cannot fit in, the line wraps and
  // the headline becomes three lines again — which is exactly what happened with
  // the uppercase "card" style at the project's inherited fontSizePx of 66.
  const cap = H.fontSizePx ?? H.maxFontPx ?? S.cap;
  let size = fitHeadline(lines, {...S, cap, safeW: H.safeWidth ?? S.safeW});
  // Two lines stay the rule. "caixa" goes to three only when two would shrink
  // below 80% of the cap (a long sentence) AND three actually reads bigger.
  if (styleId === 'caixa' && size < cap * 0.8 && raw.split(/\s+/).length >= 4) {
    const three = threeLines(raw, S.weights[0], S.family);
    const size3 = fitHeadline(three, {...S, cap, safeW: H.safeWidth ?? S.safeW});
    if (size3 > size) {
      lines = three;
      size = size3;
    }
  }
  const lh = H.lineHeight ?? S.lh;
  const top = H.paddingTop ?? S.top;
  const shell: React.CSSProperties = {
    opacity: op,
    translate: `0px ${y}px`,
    textAlign: 'center',
    fontFamily,
    lineHeight: lh,
    letterSpacing: -1,
    // the two-line promise is structural: if a fit is ever off, this overflows
    // visibly instead of quietly wrapping into a third line
    whiteSpace: 'nowrap',
  };

  if (styleId === 'caixa') {
    // No fade and no whoosh: it is on from frame 0 (the cover) and leaves on a
    // hard cut, the way a native text box does. Keywords go heavier, not coloured.
    const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const keys = new Set((H.keywords ?? []).flatMap((k) => k.split(/\s+/)).map(norm).filter(Boolean));
    return (
      <AbsoluteFill>
        <div style={{position: 'absolute', left: 0, right: 0, top: '65%', translate: '0px -50%', display: 'flex', flexDirection: 'column', alignItems: 'center', fontFamily: INTER, lineHeight: lh, letterSpacing: -1, whiteSpace: 'nowrap'}}>
          {lines.filter(Boolean).map((l, i) => (
            <div key={i} style={{background: '#000', color: '#fff', fontSize: size, fontWeight: 600, padding: '0.02em 0.2em 0.06em'}}>
              {l.split(' ').map((w, j) => (
                <span key={j} style={{fontWeight: keys.has(norm(w)) ? 800 : 600}}>
                  {j ? ' ' : ''}
                  {w}
                </span>
              ))}
            </div>
          ))}
        </div>
      </AbsoluteFill>
    );
  }

  if (styleId === 'realce') {
    return (
      <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center', paddingTop: top}}>
        <Sfx src="whoosh.mp3" volume={0.1} />
        <div style={{...shell, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10}}>
          {lines.filter(Boolean).map((l, i) => (
            <div
              key={i}
              style={{
                background: accent,
                color: '#fff',
                fontWeight: 900,
                fontSize: size,
                padding: '0.08em 0.3em 0.16em',
                borderRadius: 12,
                boxShadow: '0 10px 28px rgba(0,0,0,0.45)',
              }}
            >
              {l}
            </div>
          ))}
        </div>
      </AbsoluteFill>
    );
  }

  if (styleId === 'misto') {
    return (
      <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center', paddingTop: top}}>
        <Sfx src="whoosh.mp3" volume={0.1} />
        <div style={{...shell, filter: 'drop-shadow(0 6px 16px rgba(0,0,0,0.55))'}}>
          <div style={{fontWeight: 400, fontSize: size, color: '#fff'}}>{lines[0]}</div>
          <div style={{fontWeight: 900, fontSize: size, color: accent}}>{lines[1]}</div>
        </div>
      </AbsoluteFill>
    );
  }

  if (styleId === 'card') {
    return (
      <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center', paddingTop: top}}>
        <Sfx src="whoosh.mp3" volume={0.1} />
        <div style={{opacity: op, translate: `0px ${y}px`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 28}}>
          {H.logo || H.sign ? (
            <div style={{display: 'flex', alignItems: 'center', gap: 34}}>
              {H.logo ? <Img src={staticFile(H.logo)} style={{width: 300, borderRadius: 18, boxShadow: '0 12px 34px rgba(0,0,0,0.4)'}} /> : null}
              {H.sign ? <Img src={staticFile(H.sign)} style={{width: 128, filter: 'drop-shadow(0 8px 20px rgba(0,0,0,0.45))'}} /> : null}
            </div>
          ) : null}
          <div style={{background: '#232326', borderRadius: 24, padding: '28px 46px', textAlign: 'center', fontFamily, fontWeight: 900, fontSize: size, color: '#fff', lineHeight: lh, letterSpacing: -1, textShadow: '0 4px 20px rgba(0,0,0,0.55)', boxShadow: '0 18px 50px rgba(0,0,0,0.45)'}}>
            {lines.filter(Boolean).map((l, i) => (<div key={i}>{l}</div>))}
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  const stroke = H.strokePx ?? 7;
  return (
    <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center', paddingTop: top}}>
      <Sfx src="whoosh.mp3" volume={0.1} />
      <div
        style={{
          ...shell,
          fontWeight: 800,
          fontSize: size,
          color: '#fff',
          WebkitTextStroke: `${stroke}px #000`,
          paintOrder: 'stroke fill',
          filter: 'drop-shadow(0 6px 14px rgba(0,0,0,0.45))',
          padding: '0 60px',
        }}
      >
        {lines.filter(Boolean).map((l, i) => (<div key={i}>{l}</div>))}
      </div>
    </AbsoluteFill>
  );
};

const HookIntro: React.FC = () => {
  const {fps} = useVideoConfig();
  const dur = Math.round(D.hook.endSec * fps);
  return (
    <Sequence from={0} durationInFrames={dur} layout="none">
      {D.hook.loop ? <HookLoop spec={D.hook.loop} totalFrames={dur} /> : null}
      <HookInner totalFrames={dur} />
    </Sequence>
  );
};

// ============ VIGNETTE ============
// Phase-1 vignette lives HERE, not in the graded picture: zoomCuts/zoomAuto
// crop a baked-in vignette away, so the look fades as zoom accumulates. A fixed
// overlay above the video, below graphics/hook/captions never moves.
const VIGNETTE = D.vignette;
const VIGNETTE_HIDE: {start: number; end: number}[] = (VIGNETTE?.hideDuring ?? []).flatMap((h) =>
  typeof h === 'string'
    ? [...(D.effects ?? []).filter((e) => (e as {type: string}).type === h), ...STAGE_ITEMS.filter((s) => (s as {component?: string}).component === h)]
        .map((e) => ({start: (e as {start: number}).start, end: (e as {end: number}).end}))
    : [h],
);
const Vignette: React.FC = () => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  let o = 1;
  for (const h of VIGNETTE_HIDE) {
    const a = h.start * fps, b = h.end * fps;
    o = Math.min(o, interpolate(f, [a, a + 6, b - 7, b], [1, 0, 0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
  }
  if (o <= 0) return null;
  return <Img src={staticFile(VIGNETTE?.src ?? 'vignette.png')} style={{position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: o, pointerEvents: 'none'}} />;
};

// ============ MAIN ============
export const Main: React.FC = () => {
  return (
    <AbsoluteFill style={{backgroundColor: 'black'}}>
      {D.soundtrack.enabled ? <Soundtrack /> : null}
      {/* base video + scene backgrounds + 3D/infographic/UI items + person matte */}
      {/* TransitionCamera: styled cut transitions that move the picture (zoom,
          whip, glitch, glow, filmburn); a pass-through when there are none */}
      <TransitionCamera>
        <Stage />
        <BehindSubject />
        {/* effects[]: matte effects, editorial + style groups (Effects.tsx) */}
        <Effects />
        <Inserts />
        {VIGNETTE ? <Vignette /> : null}
        {/* pointers[]: annotations in source space, following the camera (Pointers.tsx) */}
        <Pointers />
        <CustomGraphics />
      </TransitionCamera>
      {D.hook.enabled ? <HookIntro /> : null}
      {D.captions.enabled
        ? D.captions.style === 'stacked'
          ? <StackedCaptions />
          : D.captions.style === 'scatter'
            ? <ScatterCaptions />
            : D.captions.style === 'gradiente' || D.captions.style === 'gradiente-contorno'
              ? <GradientCaptions stroke={D.captions.style === 'gradiente-contorno'} />
            : (D.captions.style as string) === 'selecao'
              ? <SelectionCaptions />
            : SIMPLE_VARIANTS[D.captions.style as string]
              ? <SimpleCaptions variant={D.captions.style as string} />
              : <Karaoke />
        : null}
    </AbsoluteFill>
  );
};
