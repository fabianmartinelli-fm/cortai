/**
 * World — the faceless video: a persistent 3D set with one prop per scene.
 *
 * No speaker on screen. The whole frame is a small world (a table, a blurred
 * room behind it, dust in the light) and each beat of the narration puts ONE
 * object on the table whose state changes on the spoken words: a phone gets
 * messages, a calendar flips its pages, a monitor ticks its steps, a sheet
 * fills its rows. The set never changes, so the video reads as one place.
 *
 * It is CSS 3D, not WebGL: every prop is DOM, so text stays crisp at any tilt,
 * interface mockups are plain markup, and the render needs no --gl flag.
 *
 * Data: edit-data.json `world`:
 *   {theme: "wood"|"tech"|"clean", note?: "Ilustração",
 *    scenes: [{start, end, prop, props, cues?, camera?: {from, to}}]}
 * `cues` are seconds on the cut timeline; a prop lands each step 2 frames early.
 * Scenes are hard cuts (start/end on take cuts). `camera.from/to` = {z, ry, y}:
 * a slow push and drift over the scene, eased in-out.
 */
import {AbsoluteFill, Img, Sequence, staticFile, interpolate, Easing, useCurrentFrame, useVideoConfig} from 'remotion';
import {loadFont as loadPoppins} from '@remotion/google-fonts/Poppins';
import {loadFont as loadInter} from '@remotion/google-fonts/Inter';
import editData from '../public/edit-data.json';
import {Sfx} from './Main';

const POP = loadPoppins('normal', {weights: ['600', '900']}).fontFamily;
const INT = loadInter('normal', {weights: ['500', '600']}).fontFamily;

type P = Record<string, unknown>;
type Cam = {z?: number; ry?: number; y?: number};
type WScene = {start: number; end: number; prop: string; props?: P; cues?: Record<string, number>; camera?: {from?: Cam; to?: Cam}};
export type WorldData = {theme?: string; note?: string; scenes: WScene[]};

const D = editData as unknown as {world?: WorldData; hook?: {accent?: string}; captions?: {accent?: string}};
const ACC = D.hook?.accent ?? D.captions?.accent ?? '#ff5200';
const GROUND = 1400; // y of the table's front line; props stand on it

const THEMES: Record<string, {bg: string; bokeh: string[]; plankA: string; plankB: string; wood: string; far: string}> = {
  wood: {bg: '#140c07', bokeh: ['#b8651f', '#7a3c12', '#e0a050', '#4d2a12'], plankA: '#b5733a', plankB: '#9a5c2a', wood: '#b4532a', far: '#1b1009'},
  tech: {bg: '#07080d', bokeh: ['#3b5bdb', '#7048e8', '#1c7ed6', '#22264a'], plankA: '#1b1f2b', plankB: '#151824', wood: '#2b3145', far: '#090a10'},
  clean: {bg: '#d9d5cd', bokeh: ['#ffffff', '#efe6d6', '#c9c2b6', '#f6f1e7'], plankA: '#e9e4da', plankB: '#dfd9cd', wood: '#b9b1a2', far: '#cfcac1'},
};

const EXPO = Easing.bezier(0.16, 1, 0.3, 1);
const INOUT = Easing.bezier(0.65, 0, 0.35, 1);
const ent = (f: number, at: number, dur = 12) =>
  interpolate(f, [at, at + dur], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: EXPO});
const rnd = (i: number, k: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const S = (p: P, k: string, d = '') => (typeof p[k] === 'string' ? (p[k] as string) : d);
type At = (k: string | number | undefined) => number;
// one quiet sound per step, on the frame the step lands (silent when edit-data `sfx` is false)
const Pop: React.FC<{at: number; src?: string; volume?: number}> = ({at, src = 'pop.mp3', volume = 0.1}) => (
  <Sequence from={Math.max(0, at)} layout="none"><Sfx src={src} volume={volume} /></Sequence>
);
type PropFC = React.FC<{f: number; at: At; p: P}>;

export const World: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const w = D.world;
  if (!w) return null;
  const T = THEMES[w.theme ?? 'wood'] ?? THEMES.wood;
  const sc = w.scenes.find((s) => frame >= Math.round(s.start * fps) && frame < Math.round(s.end * fps));
  return (
    <AbsoluteFill style={{background: T.bg, overflow: 'hidden'}}>
      {/* the room behind: out-of-focus lights, drifting slowly */}
      <AbsoluteFill style={{filter: 'blur(70px)', opacity: 0.75}}>
        {Array.from({length: 10}, (_, i) => (
          <div key={i} style={{position: 'absolute', width: 260 + rnd(i, 1) * 320, height: 200 + rnd(i, 2) * 260, borderRadius: '50%',
            left: -200 + rnd(i, 3) * 1300 + Math.sin(frame / 90 + i) * 26, top: -100 + rnd(i, 4) * 1000 + Math.cos(frame / 110 + i * 2) * 18,
            background: T.bokeh[i % T.bokeh.length], opacity: 0.35 + rnd(i, 5) * 0.4}} />
        ))}
      </AbsoluteFill>
      <AbsoluteFill style={{background: `linear-gradient(180deg, ${T.bg}cc 0%, ${T.bg}00 30%, ${T.bg}00 55%, ${T.far} 74%)`}} />
      {sc ? <SceneView key={sc.start} sc={sc} T={T} /> : null}
      {/* dust in the light: over everything, never over the captions' contrast */}
      {Array.from({length: 46}, (_, i) => {
        const y = (rnd(i, 7) * 1920 - frame * (0.25 + rnd(i, 8) * 0.5) + 3840) % 1920;
        return <div key={i} style={{position: 'absolute', left: rnd(i, 6) * 1080 + Math.sin(frame / 40 + i) * 14, top: y, width: 3 + rnd(i, 9) * 4,
          height: 3 + rnd(i, 9) * 4, borderRadius: '50%', background: '#fff4dc', opacity: 0.1 + rnd(i, 10) * 0.28, filter: 'blur(1px)'}} />;
      })}
      <AbsoluteFill style={{background: 'radial-gradient(120% 80% at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.5) 100%)'}} />
      {w.note ? (
        <div style={{position: 'absolute', left: 54, top: 1500, fontFamily: INT, fontWeight: 500, fontSize: 24, color: 'rgba(255,255,255,0.55)'}}>{w.note}</div>
      ) : null}
    </AbsoluteFill>
  );
};

const SceneView: React.FC<{sc: WScene; T: (typeof THEMES)[string]}> = ({sc, T}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const a = Math.round(sc.start * fps);
  const n = Math.max(1, Math.round(sc.end * fps) - a);
  const f = frame - a;
  const at: At = (k) => Math.max(2, Math.round((typeof k === 'number' ? k : sc.cues?.[k ?? ''] ?? sc.start) * fps) - a - 2);
  // linear on purpose: a drift has no ease. An in-out curve parks the camera for the
  // first and last half second of every scene, and a parked camera over a prop that
  // has finished its steps is a still frame (rhythm_check.py --video found six).
  const t = interpolate(f, [0, n], [0, 1], {extrapolateRight: 'clamp'});
  // default: start close enough that the prop fills ~60% of the width, push in a little
  // (z 260 clipped the 900px monitor at the frame edge — 160 is the ceiling for the widest prop)
  const c0 = {z: 70, ry: -5, y: 30, ...sc.camera?.from};
  const c1 = {z: 160, ry: 5, y: 30, ...sc.camera?.to};
  const mix = (k: 'z' | 'ry' | 'y') => c0[k] + (c1[k] - c0[k]) * t;
  const settle = ent(f, 0, 14);
  const Prop = PROPS[sc.prop] ?? CardProp;
  return (
    <AbsoluteFill style={{perspective: 1700, perspectiveOrigin: '50% 40%'}}>
      <AbsoluteFill style={{transformStyle: 'preserve-3d', transform: `translate3d(0px, ${mix('y')}px, ${mix('z')}px) rotateY(${mix('ry')}deg)`}}>
        {/* the table: planks running away from the camera, raking light across them */}
        <div style={{position: 'absolute', left: 540 - 1700, top: GROUND - 1700, width: 3400, height: 3400, transform: 'rotateX(90deg)',
          background: `repeating-linear-gradient(90deg, ${T.plankA} 0 172px, ${T.plankB} 172px 178px, ${T.plankA} 178px 350px, ${T.plankB} 350px 360px)`}}>
          <div style={{position: 'absolute', inset: 0, background: 'repeating-linear-gradient(78deg, rgba(0,0,0,0) 0 260px, rgba(0,0,0,0.13) 260px 330px)'}} />
          <div style={{position: 'absolute', inset: 0, background: `linear-gradient(180deg, ${T.far} 0%, ${T.far} 40%, rgba(0,0,0,0) 62%)`}} />
        </div>
        {/* contact shadow under the prop */}
        <div style={{position: 'absolute', left: 540 - 430, top: GROUND - 120, width: 860, height: 240, transform: 'rotateX(90deg)',
          background: 'radial-gradient(closest-side, rgba(0,0,0,0.55), rgba(0,0,0,0))'}} />
        <div style={{position: 'absolute', left: 0, top: 0, width: 1080, height: GROUND, transformStyle: 'preserve-3d', display: 'flex',
          alignItems: 'flex-end', justifyContent: 'center', opacity: settle, transform: `translateZ(60px) scale(${0.95 + 0.05 * settle})`,
          transformOrigin: '50% 100%', fontFamily: POP, color: '#15171c'}}>
          <Prop f={f} at={at} p={{...sc.props, _wood: T.wood}} />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Check: React.FC<{p: number; size?: number; color?: string}> = ({p, size = 40, color = '#fff'}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{display: 'block', flexShrink: 0}}>
    <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"
      strokeDasharray={22} strokeDashoffset={22 * (1 - p)} />
  </svg>
);

// ---- phone: {screen: "chat"|"lock", name, bubbles: [{text?, audio?, side, at}], time, timeAfter, date} + cue "tick"
const PhoneProp: PropFC = ({f, at, p}) => {
  const bubbles = (p.bubbles as {text?: string; audio?: boolean; side?: string; at?: string | number}[]) ?? [];
  const lock = S(p, 'screen', 'chat') === 'lock';
  return (
    <div style={{width: 520, height: 900, borderRadius: 70, background: '#0b0b0d', padding: 14, boxSizing: 'border-box', transform: 'rotateY(-10deg) rotateX(4deg)',
      boxShadow: '0 30px 70px rgba(0,0,0,0.55), inset 0 0 0 2px rgba(255,255,255,0.12)'}}>
      <div style={{width: '100%', height: '100%', borderRadius: 56, overflow: 'hidden', position: 'relative', background: lock ? 'linear-gradient(160deg,#3a2616,#8a5a2c 60%,#2a1a10)' : '#f3f1ec'}}>
        {lock ? (
          <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 170, color: '#fff'}}>
            <div style={{fontFamily: INT, fontWeight: 600, fontSize: 34, opacity: 0.85}}>{S(p, 'date')}</div>
            <div style={{fontWeight: 600, fontSize: 168, lineHeight: 1.1}}>{f >= at('tick') && p.timeAfter ? S(p, 'timeAfter') : S(p, 'time', '9:00')}</div>
          </div>
        ) : (
          <>
            <div style={{height: 132, background: ACC, color: '#fff', display: 'flex', alignItems: 'flex-end', gap: 18, padding: '0 26px 20px', boxSizing: 'border-box'}}>
              <div style={{width: 62, height: 62, borderRadius: 31, background: 'rgba(255,255,255,0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, fontWeight: 900}}>
                {S(p, 'name', 'Cliente').slice(0, 1)}</div>
              <div><div style={{fontSize: 34, fontWeight: 600, lineHeight: 1.1}}>{S(p, 'name', 'Cliente')}</div>
                <div style={{fontFamily: INT, fontSize: 22, opacity: 0.85}}>online</div></div>
            </div>
            <div style={{padding: '26px 22px', display: 'flex', flexDirection: 'column', gap: 18}}>
              {bubbles.map((b, i) => {
                const q = ent(f, at(b.at), 10);
                const me = b.side === 'right';
                return (
                  <div key={i} style={{alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: 400, background: me ? ACC : '#fff', color: me ? '#fff' : '#15171c',
                    borderRadius: 26, padding: '18px 24px', fontSize: 36, fontWeight: 600, lineHeight: 1.18, opacity: q, translate: `0px ${(1 - q) * 22}px`,
                    scale: String(1.06 - 0.06 * q), transformOrigin: me ? 'right bottom' : 'left bottom', boxShadow: '0 4px 14px rgba(0,0,0,0.12)'}}>
                    <Pop at={at(b.at)} />
                    {b.audio ? (
                      <div style={{display: 'flex', alignItems: 'center', gap: 6, height: 48}}>
                        <div style={{width: 0, height: 0, borderLeft: '24px solid #15171c', borderTop: '15px solid transparent', borderBottom: '15px solid transparent', marginRight: 10}} />
                        {Array.from({length: 18}, (_, k) => (
                          <div key={k} style={{width: 7, borderRadius: 4, height: 12 + 34 * Math.abs(Math.sin(k * 1.7) * Math.cos(k * 0.6 + 1)),
                            background: k / 18 < (f - at(b.at)) / 70 ? ACC : '#b9b6ae'}} />
                        ))}
                      </div>
                    ) : b.text}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

// ---- calendar: {month, pages: [{dow, day, at?}]} — each page after the first flips in on its `at`
const CalendarProp: PropFC = ({f, at, p}) => {
  const pages = (p.pages as {dow: string; day: string | number; at?: string | number}[]) ?? [{dow: 'SEG', day: 1}];
  let cur = 0;
  pages.forEach((pg, i) => { if (i > 0 && f >= at(pg.at)) cur = i; });
  const flip = cur > 0 ? ent(f, at(pages[cur].at), 9) : 1;
  const Page: React.FC<{pg: {dow: string; day: string | number}; style?: React.CSSProperties}> = ({pg, style}) => (
    <div style={{position: 'absolute', inset: 0, background: '#f6f3ec', borderRadius: 14, overflow: 'hidden', backfaceVisibility: 'hidden', ...style}}>
      <div style={{height: 138, background: ACC, color: '#fff', fontSize: 74, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', letterSpacing: 2}}>{pg.dow}</div>
      <div style={{fontSize: 300, fontWeight: 900, textAlign: 'center', lineHeight: 1.12}}>{pg.day}</div>
      <div style={{fontFamily: INT, fontWeight: 600, fontSize: 34, textAlign: 'center', color: '#8d877b', letterSpacing: 3}}>{S(p, 'month').toUpperCase()}</div>
    </div>
  );
  return (
    <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', transform: 'rotateY(8deg)', transformStyle: 'preserve-3d'}}>
      <div style={{width: 540, height: 600, position: 'relative', perspective: 1400, boxShadow: '0 24px 50px rgba(0,0,0,0.45)', borderRadius: 14}}>
        {pages.slice(1).map((pg, i) => <Pop key={i} at={at(pg.at)} src="swoosh-soft.mp3" volume={0.08} />)}
        <Page pg={pages[cur]} />
        {cur > 0 && flip < 1 ? <Page pg={pages[cur - 1]} style={{transformOrigin: '50% 0%', transform: `rotateX(${-100 * flip}deg)`, opacity: 1 - flip * 0.3}} /> : null}
      </div>
      <div style={{width: 640, height: 74, background: S(p, '_wood'), borderRadius: 12, marginTop: -6, boxShadow: 'inset 0 -14px 0 rgba(0,0,0,0.22)'}} />
    </div>
  );
};

// ---- monitor: {title, status, steps: [{text, sub?, at}]} — steps tick on their words, the bar follows
const MonitorProp: PropFC = ({f, at, p}) => {
  const steps = (p.steps as {text: string; sub?: string; at?: string | number}[]) ?? [];
  const done = steps.map((s) => ent(f, at(s.at), 10));
  const pct = done.reduce((a, b) => a + b, 0) / Math.max(1, steps.length);
  const active = done.findIndex((d) => d === 0);
  return (
    <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', transform: 'rotateY(-7deg)', transformStyle: 'preserve-3d'}}>
      <div style={{width: 900, borderRadius: 30, background: '#111318', color: '#fff', padding: '34px 40px 40px', boxSizing: 'border-box',
        boxShadow: '0 30px 70px rgba(0,0,0,0.55), inset 0 0 0 3px #2a2e37'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22}}>
          <div style={{fontSize: 38, fontWeight: 600}}>{S(p, 'title', 'Painel')}</div>
          <div style={{fontFamily: INT, fontSize: 28, fontWeight: 600, color: ACC}}>{S(p, 'status', 'IA ativa')}</div>
        </div>
        {steps.map((s, i) => (
          <div key={i} style={{display: 'flex', alignItems: 'center', gap: 24, height: 104, borderRadius: 22, padding: '0 24px', marginBottom: 12,
            background: '#1a1d24', boxShadow: i === active ? `inset 0 0 0 2.5px ${ACC}` : 'none', opacity: i > active && active >= 0 ? 0.5 : 1}}>
            <Pop at={at(s.at)} src="tick.mp3" />
            <div style={{width: 56, height: 56, borderRadius: 28, boxSizing: 'border-box', border: `3px solid ${done[i] > 0 ? ACC : 'rgba(255,255,255,0.35)'}`,
              background: done[i] > 0 ? ACC : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', scale: String(1 + 0.07 * Math.sin(Math.PI * done[i]))}}>
              <Check p={done[i]} size={36} />
            </div>
            <div><div style={{fontSize: 42, fontWeight: 600, lineHeight: 1.15}}>{s.text}</div>
              {s.sub ? <div style={{fontFamily: INT, fontSize: 28, color: 'rgba(255,255,255,0.55)'}}>{s.sub}</div> : null}</div>
          </div>
        ))}
        <div style={{display: 'flex', alignItems: 'center', gap: 22, marginTop: 20}}>
          <div style={{flex: 1, height: 12, borderRadius: 6, background: '#2a2e37', overflow: 'hidden'}}><div style={{height: '100%', width: `${pct * 100}%`, background: ACC}} /></div>
          <div style={{fontFamily: INT, fontWeight: 600, fontSize: 32, width: 96, textAlign: 'right'}}>{Math.round(pct * 100)}%</div>
        </div>
      </div>
      <div style={{width: 90, height: 110, background: 'linear-gradient(90deg,#8d939c,#c9ced6,#8d939c)'}} />
      <div style={{width: 340, height: 26, borderRadius: 13, background: '#aeb4bd', boxShadow: '0 10px 20px rgba(0,0,0,0.4)'}} />
    </div>
  );
};

// ---- sheet: {title, sub, rows: [{label, value?, at}], total?: {label, value, at}}
const SheetProp: PropFC = ({f, at, p}) => {
  const rows = (p.rows as {label: string; value?: string; at?: string | number}[]) ?? [];
  const total = p.total as {label: string; value: string; at?: string | number} | undefined;
  const tp = total ? ent(f, at(total.at), 12) : 0;
  return (
    <div style={{width: 800, minHeight: 860, background: '#f6f3ec', borderRadius: 10, overflow: 'hidden', transform: 'rotateX(7deg) rotateY(6deg)',
      boxShadow: '0 30px 60px rgba(0,0,0,0.5)', display: 'flex', flexDirection: 'column'}}>
      <div style={{background: ACC, color: '#fff', fontSize: 62, fontWeight: 900, padding: '28px 44px', letterSpacing: 1}}>{S(p, 'title', 'ORÇAMENTO').toUpperCase()}</div>
      {p.sub ? <div style={{fontFamily: INT, fontWeight: 500, fontSize: 32, color: '#6f6a60', padding: '22px 44px 0'}}>{S(p, 'sub')}</div> : null}
      <div style={{padding: '14px 44px', flex: 1}}>
        {rows.map((r, i) => {
          const q = ent(f, at(r.at), 10);
          return (
            <div key={i} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 104, borderBottom: '2px solid #e2ddd2',
              fontSize: 46, fontWeight: 600, opacity: q, translate: `${(1 - q) * -26}px 0px`}}>
              <Pop at={at(r.at)} src="tick.mp3" />
              {r.label}{r.value ? <span style={{fontWeight: 900}}>{r.value}</span> : <Check p={ent(f, at(r.at) + 4, 8)} size={48} color={ACC} />}
            </div>
          );
        })}
      </div>
      {total ? (
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '26px 44px 34px', background: `${ACC}1f`, opacity: tp}}>
          <span style={{fontSize: 44, fontWeight: 900}}>{total.label}</span>
          <span style={{fontSize: 76, fontWeight: 900, color: ACC, scale: String(1.1 - 0.1 * tp), transformOrigin: 'right center'}}>{total.value}</span>
        </div>
      ) : null}
    </div>
  );
};

// ---- easel: {src?, text?, tag?, chips?: [{label, src, at}]} — a framed picture on wooden legs; chips swap the picture
const EaselProp: PropFC = ({f, at, p}) => {
  const chips = (p.chips as {label: string; src?: string; at?: string | number}[]) ?? [];
  let cur = -1;
  chips.forEach((c, i) => { if (f >= at(c.at)) cur = i; });
  const src = cur >= 0 && chips[cur].src ? chips[cur].src : (p.src as string | undefined);
  const swing = Math.sin(f / 14) * 3 * Math.exp(-f / 60);
  const wood = S(p, '_wood');
  return (
    <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', transform: 'rotateY(6deg)', transformStyle: 'preserve-3d'}}>
      <div style={{width: 800, height: 700, background: '#fbfaf7', padding: 26, boxSizing: 'border-box', boxShadow: '0 30px 60px rgba(0,0,0,0.5)', position: 'relative'}}>
        {src ? <Img src={staticFile(src)} style={{width: '100%', height: '100%', objectFit: 'cover'}} /> : (
          <div style={{width: '100%', height: '100%', background: '#ebe7de', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
            fontSize: 84, fontWeight: 900, lineHeight: 1.08, padding: 50, boxSizing: 'border-box'}}>{S(p, 'text')}</div>
        )}
        {p.tag ? (
          <div style={{position: 'absolute', right: 30, top: 44, transformOrigin: '50% 0%', rotate: `${swing + 3}deg`, background: '#f3efe6', borderRadius: 16,
            padding: '22px 34px', fontSize: 56, fontWeight: 900, boxShadow: '0 12px 26px rgba(0,0,0,0.35)', opacity: ent(f, at('tag'), 10)}}>{S(p, 'tag')}</div>
        ) : null}
        {chips.length ? (
          <div style={{position: 'absolute', left: 0, right: 0, bottom: 50, display: 'flex', justifyContent: 'center', gap: 14}}>
            {chips.map((c, i) => (
              <div key={i} style={{fontFamily: INT, fontWeight: 600, fontSize: 32, padding: '10px 22px', borderRadius: 14, color: '#fff',
                background: i === cur ? ACC : 'rgba(20,22,27,0.78)'}}>{c.label}</div>
            ))}
          </div>
        ) : null}
      </div>
      <div style={{width: 880, height: 34, background: wood, boxShadow: 'inset 0 -10px 0 rgba(0,0,0,0.22)'}} />
      <div style={{width: 760, height: 90, display: 'flex', justifyContent: 'space-between'}}>
        <div style={{width: 34, height: '100%', background: wood}} /><div style={{width: 34, height: '100%', background: wood}} />
      </div>
    </div>
  );
};

// ---- card: {eyebrow, text, accent} — a statement; the fallback prop
const CardProp: PropFC = ({f, p}) => {
  const text = S(p, 'text');
  const acc = S(p, 'accent');
  const cut = acc ? text.indexOf(acc) : -1;
  const q = ent(f, 4, 12);
  return (
    <div style={{width: 880, minHeight: 520, borderRadius: 40, background: '#111318', color: '#fff', padding: '60px 56px', boxSizing: 'border-box', marginBottom: 90,
      transform: 'rotateY(-6deg) rotateX(3deg)', boxShadow: '0 30px 70px rgba(0,0,0,0.55), inset 0 0 0 3px #2a2e37', display: 'flex', flexDirection: 'column', justifyContent: 'center'}}>
      {p.eyebrow ? <div style={{fontFamily: INT, fontWeight: 600, fontSize: 30, letterSpacing: 6, color: 'rgba(255,255,255,0.6)', marginBottom: 20}}>{S(p, 'eyebrow').toUpperCase()}</div> : null}
      <div style={{fontSize: 104, fontWeight: 900, lineHeight: 1.04, opacity: q, translate: `0px ${(1 - q) * 30}px`}}>
        {cut < 0 ? text : <>{text.slice(0, cut)}<span style={{color: ACC}}>{acc}</span>{text.slice(cut + acc.length)}</>}
      </div>
    </div>
  );
};

const PROPS: Record<string, PropFC> = {phone: PhoneProp, calendar: CalendarProp, monitor: MonitorProp, sheet: SheetProp, easel: EaselProp, card: CardProp};
