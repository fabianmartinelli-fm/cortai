/**
 * SelectionCaptions — caption style "selecao".
 *
 * A small dark pill with a short phrase in Inter; ONE word per cue is set in a
 * serif italic inside a design-tool selection box (thin outline + four corner
 * handles). It reads as "someone picked this word", which is the emphasis.
 *
 * Phrases, not words: a cue is up to 5 words that fit one line of 820px, ends on
 * punctuation or a speech gap, and simply replaces the previous one (3-frame
 * fade). Nothing moves while it is being read.
 *
 * Position: `captions.selectionY` (0-1 of the height, pill centre; default 0.72
 * = over the chest on a talking head; ~0.19 on a faceless video). A
 * `captions.windows[]` entry with `selectionY` moves the cues whose midpoint
 * falls inside it (the gap between the cards of a "panel" layout is 0.4375).
 *
 * Data: public/captions.json (word level) — no extra generation step.
 */
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {loadFont as loadInter} from '@remotion/google-fonts/Inter';
import {loadFont as loadSerif} from '@remotion/google-fonts/InstrumentSerif';
import {measureText} from '@remotion/layout-utils';
import captions from '../public/captions.json';
import editData from '../public/edit-data.json';
import {heroHides} from './heroWords';

const INTER = loadInter('normal', {weights: ['600']}).fontFamily;
const SERIF = loadSerif('italic', {weights: ['400']}).fontFamily;

type Word = {text: string; startMs: number; endMs: number};
type Win = {start: number; end: number; selectionY?: number};
const C = ((editData as unknown as {captions?: Record<string, unknown>}).captions ?? {}) as {
  accent?: string; selectionY?: number; windows?: Win[];
};
const SIZE = 42;
const MAX_W = 820;
const MAX_WORDS = 5;

const clean = (t: string) => t.replace(/[.,!?…]+$/, '');
const isBreak = (t: string) => /[.!?…]$/.test(t);
const STOP = /^(o|a|os|as|e|é|de|do|da|dos|das|em|no|na|nos|nas|um|uma|que|se|ao|à|por|com|para|pra|mais|mas|como|isso|essa|esse|ela|ele|você|não|já|até|seu|sua)$/i;

const widthOf = (ws: Word[]) =>
  measureText({text: ws.map((w) => w.text).join(' '), fontFamily: INTER, fontSize: SIZE, fontWeight: 600}).width;

function buildCues(words: Word[]): Word[][] {
  const cues: Word[][] = [];
  let cur: Word[] = [];
  words.forEach((w, i) => {
    const trial = [...cur, w];
    if (cur.length && (trial.length > MAX_WORDS || widthOf(trial) > MAX_W)) {
      cues.push(cur);
      cur = [w];
    } else {
      cur = trial;
    }
    const next = words[i + 1];
    const gap = next ? next.startMs - w.endMs : 0;
    if (cur.length && (isBreak(w.text) || gap > 450)) {
      cues.push(cur);
      cur = [];
    }
  });
  if (cur.length) cues.push(cur);
  // a cue never ends on a lone function word ("Já tentei o robô de"): it rides
  // with the phrase it introduces, unless a pause or punctuation put it there
  for (let i = 0; i < cues.length - 1; i++) {
    const c = cues[i];
    const last = c[c.length - 1];
    if (c.length > 1 && STOP.test(clean(last.text)) && !isBreak(last.text) && cues[i + 1][0].startMs - last.endMs <= 450) {
      cues[i + 1].unshift(c.pop() as Word);
    }
  }
  return cues;
}

// A number always wins; otherwise the longest content word, ties to the last.
function emphasis(ws: Word[]): number {
  let best = -1;
  let score = 0;
  ws.forEach((w, i) => {
    const t = clean(w.text);
    const s = /\d/.test(t) ? 100 : STOP.test(t) || t.length < 4 ? 0 : t.length;
    if (s && s >= score) {
      score = s;
      best = i;
    }
  });
  return best;
}

const Handle: React.FC<{pos: React.CSSProperties; color: string}> = ({pos, color}) => (
  <span style={{position: 'absolute', width: 9, height: 9, background: '#fff', border: `2px solid ${color}`, boxSizing: 'border-box', ...pos}} />
);

export const SelectionCaptions: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, height} = useVideoConfig();
  const cues = buildCues(captions as Word[]);
  const startOf = (c: Word[]) => Math.round((c[0].startMs / 1000) * fps);

  let idx = -1;
  for (let i = 0; i < cues.length; i++) if (frame >= startOf(cues[i])) idx = i;
  if (idx < 0) return null;
  const cw = cues[idx];
  const next = cues[idx + 1];
  const end = next ? startOf(next) : Math.min(durationInFrames, Math.round((cw[cw.length - 1].endMs / 1000) * fps) + fps);
  if (frame >= end) return null;
  if (heroHides(cw[0].startMs, cw[cw.length - 1].endMs, cw.map((w) => w.text))) return null;

  const mid = (cw[0].startMs + cw[cw.length - 1].endMs) / 2000;
  const win = (C.windows ?? []).find((w) => w.selectionY !== undefined && mid >= w.start && mid < w.end);
  const y = win?.selectionY ?? C.selectionY ?? 0.72;
  const em = emphasis(cw);
  const color = C.accent ?? '#7aa2ff';
  // the box closes round the word when it is SPOKEN, not when the phrase appears
  const picked = em >= 0 && frame >= Math.round((cw[em].startMs / 1000) * fps) - 1;
  const opacity = interpolate(frame, [startOf(cw), startOf(cw) + 3], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

  return (
    <AbsoluteFill style={{alignItems: 'center'}}>
      <div
        style={{
          position: 'absolute',
          top: y * height,
          translate: '0px -50%',
          opacity,
          background: 'rgba(16,16,19,0.86)',
          borderRadius: 16,
          padding: '14px 26px',
          fontFamily: INTER,
          fontWeight: 600,
          fontSize: SIZE,
          letterSpacing: -0.6,
          lineHeight: 1.25,
          color: '#fff',
          whiteSpace: 'nowrap',
          boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
        }}
      >
        {cw.map((w, i) => {
          const t = w.text;
          const tail = t.slice(clean(t).length);
          if (i !== em) return <span key={i}>{t}{i < cw.length - 1 ? ' ' : ''}</span>;
          return (
            <span key={i}>
              <span
                style={{
                  position: 'relative',
                  display: 'inline-block',
                  fontFamily: SERIF,
                  fontStyle: 'italic',
                  fontWeight: 400,
                  fontSize: SIZE * 1.2,
                  lineHeight: 1,
                  letterSpacing: 0,
                  padding: '2px 8px 4px',
                  margin: '0 3px',
                  background: picked ? `${color}33` : 'transparent',
                  boxShadow: picked ? `inset 0 0 0 2px ${color}` : 'none',
                }}
              >
                {clean(t)}
                {picked ? (
                  <>
                    <Handle color={color} pos={{left: -4, top: -4}} />
                    <Handle color={color} pos={{right: -4, top: -4}} />
                    <Handle color={color} pos={{left: -4, bottom: -4}} />
                    <Handle color={color} pos={{right: -4, bottom: -4}} />
                  </>
                ) : null}
              </span>
              {tail}{i < cw.length - 1 ? ' ' : ''}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
