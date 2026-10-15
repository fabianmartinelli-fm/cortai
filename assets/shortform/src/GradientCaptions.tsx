/**
 * GradientCaptions — caption style "gradiente".
 *
 * A centred BLOCK of 2–3 short lines, Poppins 900, tight leading, case as
 * spoken (`gradientCase: "upper"` for ALL CAPS). Most words are pure white; the
 * block's ONE emphasis word is filled with a vertical gradient white (top) → the
 * Estilo accent (bottom). Depth comes from a blurred dark COPY of the text under
 * it (follows the letter shapes — no box). "gradiente-contorno" adds a black
 * outline, drawn on a copy under the fill so the gradient keeps its full glyph.
 * The block holds still until the next one replaces it — a 5-frame scale-in,
 * nothing per word.
 *
 * Position: the reference sits in the UPPER third, above the head
 * (`gradientPosition: "top"`, default). The block drops to the normal caption
 * band at the bottom whenever the top band is taken — hook headline up, any
 * stage[] item or captions.hero[] window overlapping the block. Decided once per
 * block, so it is a hard cut on a block boundary, never a jump mid-block.
 * The director overrides per moment with `captions.windows[].gradientY` (0–1,
 * block centre; a block takes it when its midpoint is inside the window), and a
 * split-screen window (`paddingBottom`) puts it on the seam like every style.
 *
 * Emphasis (deterministic): a number/price always wins ("5 VEZES", "US$ 2");
 * otherwise the longest content word (≥ 4 letters, not a stop word), ties → the
 * last one. A second emphasis only when the block has a number AND a name.
 *
 * Data: public/captions.json (word level) — no extra generation step.
 */
import React, {useMemo} from 'react';
import {AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {loadFont} from '@remotion/google-fonts/Poppins';
import {measureText} from '@remotion/layout-utils';
import captions from '../public/captions.json';
import editData from '../public/edit-data.json';
import {HEROES, heroHides} from './heroWords';

const {fontFamily} = loadFont('normal', {weights: ['900']});

type Word = {text: string; startMs: number; endMs: number};
type Block = {words: Word[]; emph: boolean[]; lines: number[][]; size: number};

const E = editData as any;
const C = E.captions ?? {};
const ACCENT: string = C.accent ?? '#ff5200';
const POSITION: 'top' | 'bottom' = C.gradientPosition === 'bottom' ? 'bottom' : 'top';
const MAX_SIZE: number = C.gradientFontSize ?? 92;
const SAFE_W: number = C.gradientSafeWidth ?? 860;
const MIN_SIZE = 58;
const LEADING = 0.95;
const TRACK_EM = -0.02;
const BOTTOM_PAD = 430; // the caption band of the other styles
const TOP_CENTRE = 0.17; // block centre, fraction of height
const TOP_SAFE = 130; // never inside the platform's top UI zone (120px)
const ENTER = 5; // frames
const MAX_HOLD_MS = 1500; // a block never lingers longer than this past its last word

const HOOK_END_MS = E.hook?.enabled ? (E.hook.endSec ?? 0) * 1000 : 0;
// the editorial effects own the top band (masthead, clippings, back panels), and
// so do the glass word, the paper stickers and the doodles round the head
const FX_TOP = ((E as {effects?: {type: string; start: number; end: number}[]}).effects ?? []).filter((x) => ['headlineWall', 'uiWorld', 'coverStory', 'glassType', 'paperCut', 'doodleBoil'].includes(x.type));
const TOP_TAKEN: {start: number; end: number}[] = [...(E.stage ?? []), ...HEROES, ...FX_TOP];

// pt-BR function words — never an emphasis, never the last word of a line
const STOP = new Set(
  ('mas e de a o os as que do da dos das para pra com em no na nos nas um uma se por ao aos eu ' +
    'voce vai foi ser ter ja so ate como isso esse essa aqui ali la meu minha seu sua te me ' +
    'mais menos muito porque quando onde pelo pela ele ela eles elas este esta isto pode tem ' +
    'mesmo mesma agora entao tambem ainda cada tudo ou nao e num numa sao era vem faz').split(' '),
);
const UNIT = new Set(
  'vezes vez x mil milhao milhoes bilhao bilhoes reais real dolares dolar euros horas minutos dias anos por cento'.split(' '),
);
const norm = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9$%.,]/g, '').replace(/[.,]+$/, '');
const letters = (t: string) => norm(t).replace(/[^a-z]/g, '');
const isNumber = (t: string) => /^(r\$|us\$|\$)?\d[\d.,]*(%|x|×|k)?$/.test(norm(t));
const isCurrency = (t: string) => /^(r\$|us\$|\$|€)$/.test(norm(t));
// a proper noun or a model name: capitalised mid-sentence, or letters + digits
const isName = (w: string, i: number, words: Word[]) =>
  (/[A-Za-z]/.test(w) && /\d/.test(w)) ||
  (/^[A-ZÀ-Ý]/.test(w) && i > 0 && !/[.!?…]$/.test(words[i - 1].text) && !isNumber(w));

// case follows the transcript ("natural", default) or "upper" — accents kept either way
const UPPER = C.gradientCase === 'upper';
const display = (t: string) => {
  const s = t.replace(/[,;:]+$/, '');
  return UPPER ? s.toLocaleUpperCase('pt-BR') : s;
};
const sentenceEnd = (t: string) => /[.!?…]$/.test(t);

function pickEmphasis(words: Word[]): boolean[] {
  const emph = words.map(() => false);
  // numbers: the last one wins; take a currency before it and a unit after it
  let num = -1;
  words.forEach((w, i) => {
    if (isNumber(w.text)) num = i;
  });
  if (num >= 0) {
    emph[num] = true;
    if (num > 0 && isCurrency(words[num - 1].text)) emph[num - 1] = true;
    if (num + 1 < words.length && UNIT.has(letters(words[num + 1].text))) emph[num + 1] = true;
    let name = -1;
    words.forEach((w, i) => {
      if (!emph[i] && isName(w.text, i, words) && (name < 0 || letters(w.text).length >= letters(words[name].text).length)) name = i;
    });
    if (name >= 0) emph[name] = true;
    return emph;
  }
  let best = -1;
  let bestLen = 0;
  words.forEach((w, i) => {
    // a token can hold two words ("em tudo.") — score its longest content part
    const len = Math.max(0, ...w.text.split(/\s+/).map(letters).filter((l) => !STOP.has(l)).map((l) => l.length));
    const minLen = isName(w.text, i, words) ? 2 : 4;
    if (len >= minLen && len >= bestLen) {
      best = i;
      bestLen = len;
    }
  });
  if (best >= 0) emph[best] = true;
  return emph;
}

const widthAt100 = (text: string) =>
  measureText({text, fontFamily, fontSize: 100, fontWeight: 900, letterSpacing: `${TRACK_EM * 100}px`}).width;

// a line never ENDS on one of these (articles, prepositions, conjunctions)
const FUNC = new Set(
  'o a os as um uma de do da dos das em no na nos nas que e ou mas para pra por com se ao aos pelo pela num numa como'.split(' '),
);

// Lines balanced by MEASURED width: every split into 2 or 3 lines is scored by
// its widest line (that sets the font size) plus a little imbalance. A line
// ending on a function word ("o", "de", "uma") costs more than any width gain,
// so it only survives when every split has one. 1 word → 1 line, 2–4 → 2 lines,
// 5–6 → 3 lines unless only 2 lines avoid the dangling function word.
function splitLines(words: Word[]): number[][] {
  const n = words.length;
  const idx = words.map((_, i) => i);
  if (n <= 1) return [idx];
  const w = (a: number, b: number) => widthAt100(words.slice(a, b).map((x) => display(x.text)).join(' '));
  const orphan = (i: number) => (FUNC.has(letters(words[i].text)) ? 1000 : 0);
  let best: number[][] = [idx];
  let bestScore = Infinity;
  const two = idx.slice(1).map((a) => [a]);
  const three = idx.slice(1).flatMap((a) => idx.slice(a + 1).map((b) => [a, b]));
  for (const c of n <= 4 ? two : [...three, ...two]) {
    const edges = [0, ...c, n];
    const widths = edges.slice(1).map((e, j) => w(edges[j], e));
    const score =
      Math.max(...widths) + (Math.max(...widths) - Math.min(...widths)) * 0.25 + c.reduce((s, e) => s + orphan(e - 1), 0);
    if (score < bestScore) {
      bestScore = score;
      best = edges.slice(1).map((e, j) => idx.slice(edges[j], e));
    }
  }
  return best;
}

// A phrase ends on sentence punctuation, on a comma once it has 2+ words, or on a
// speech gap of 400ms+. A phrase longer than 6 words is cut into EVEN blocks
// (8 → 4+4, not 6+2), nudging a cut that would end a block on a function word.
function buildBlocks(words: Word[]): Word[][] {
  const phrases: Word[][] = [];
  let cur: Word[] = [];
  words.forEach((w, i) => {
    cur.push(w);
    const next = words[i + 1];
    const gap = next ? next.startMs - w.endMs : Infinity;
    if (sentenceEnd(w.text) || /[;:]$/.test(w.text) || (/,$/.test(w.text) && cur.length >= 2) || gap >= 400) {
      phrases.push(cur);
      cur = [];
    }
  });
  if (cur.length) phrases.push(cur);
  const blocks: Word[][] = [];
  for (const p of phrases) {
    const parts = Math.ceil(p.length / 6);
    let from = 0;
    for (let j = 1; j <= parts; j++) {
      let to = j === parts ? p.length : Math.round((p.length * j) / parts);
      if (to < p.length && FUNC.has(letters(p[to - 1].text)) && to - from < 6) to += 1;
      blocks.push(p.slice(from, to));
      from = to;
    }
  }
  return blocks.filter((b) => b.length);
}

function layout(words: Word[]): Block {
  const lines = splitLines(words);
  const widest = Math.max(...lines.map((l) => widthAt100(l.map((i) => display(words[i].text)).join(' '))));
  const size = Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.floor((SAFE_W / Math.max(1, widest)) * 100)));
  return {words, emph: pickEmphasis(words), lines, size};
}

const SHADOW = 'drop-shadow(0 4px 24px rgba(0,0,0,0.55)) drop-shadow(0 1px 2px rgba(0,0,0,0.6))';
// the gradient has to sit on the span that OWNS the glyphs, next to its filter —
// on a parent, background-clip:text comes out transparent (see ScatterCaptions)
const GRAD: React.CSSProperties = {
  backgroundImage: `linear-gradient(180deg, #ffffff 30%, ${ACCENT} 74%)`,
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  WebkitTextFillColor: 'transparent',
  color: 'transparent',
};
const STROKE_PX = 11; // drawn on a copy UNDER the fill, so only the outer ~5.5px shows
const LAYER: React.CSSProperties = {position: 'absolute', inset: 0, pointerEvents: 'none'};

type Win = {start: number; end: number; paddingBottom?: number; gradientY?: number};

export const GradientCaptions: React.FC<{stroke?: boolean}> = ({stroke = false}) => {
  const frame = useCurrentFrame();
  const {fps, height, durationInFrames} = useVideoConfig();
  // measured inside the component: the font is loaded by now (delayRender)
  const blocks = useMemo(() => buildBlocks(captions as Word[]), []);

  let idx = -1;
  for (let i = 0; i < blocks.length; i++) {
    if (frame >= Math.round((blocks[i][0].startMs / 1000) * fps)) idx = i;
  }
  if (idx < 0) return null;
  const ws = blocks[idx];
  const startMs = ws[0].startMs;
  const lastEnd = ws[ws.length - 1].endMs;
  const next = blocks[idx + 1];
  const endMs = Math.min(next ? next[0].startMs : Infinity, lastEnd + MAX_HOLD_MS);
  const from = Math.round((startMs / 1000) * fps);
  if (frame >= Math.min(durationInFrames, Math.round((endMs / 1000) * fps))) return null;
  if (heroHides(startMs, lastEnd, ws.map((w) => w.text))) return null;

  const b = layout(ws);
  const p = interpolate(frame - from, [0, ENTER], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

  // where, first match wins:
  //   1. a captions.windows[] entry with gradientY covering the block MIDPOINT
  //      (the director placing this moment by hand, 0–1 of height = block centre)
  //   2. a split-screen window (paddingBottom) — ride the seam like every style
  //   3. gradientPosition "bottom" → the caption band, always
  //   4. top band, unless the hook / a stage item / a hero word owns it
  const mid = (startMs + endMs) / 2000;
  const wins: Win[] = C.windows ?? [];
  // both on the block MIDPOINT: a block that starts two frames before a window
  // ends belongs to what comes after it, not to the window
  const placed = wins.find((x) => x.gradientY !== undefined && mid >= x.start && mid < x.end);
  const win = wins.find((x) => x.paddingBottom !== undefined && mid >= x.start && mid < x.end);
  const taken =
    startMs < HOOK_END_MS || TOP_TAKEN.some((it) => it.start * 1000 < endMs && it.end * 1000 > startMs);
  const centreY = placed ? placed.gradientY! : !win && POSITION === 'top' && !taken ? TOP_CENTRE : null;

  const blockH = b.lines.length * b.size * LEADING;
  const closing = sentenceEnd(ws[ws.length - 1].text) && ws.length >= 3 && !b.emph[ws.length - 1];
  // the same lines, painted three times: a blurred dark copy (depth that follows
  // the letter shapes — no box), the black outline copy (contorno only), the fill
  const lines = (paint: (i: number) => React.CSSProperties | null) =>
    b.lines.map((ln, li) => (
      <div key={li}>
        {ln.map((i, k) => (
          <span key={i} style={paint(i) ?? undefined}>
            {display(ws[i].text) + (k < ln.length - 1 ? ' ' : '')}
          </span>
        ))}
      </div>
    ));
  const text = (
    <div
      style={{
        position: 'relative',
        textAlign: 'center',
        fontFamily,
        fontWeight: 900,
        fontSize: b.size,
        lineHeight: LEADING,
        letterSpacing: `${TRACK_EM}em`,
        color: '#fff',
        whiteSpace: 'pre',
        opacity: p,
        transform: `scale(${interpolate(p, [0, 1], [0.96, 1])})`,
      }}
    >
      <div style={{...LAYER, color: 'rgba(0,0,0,0.8)', filter: `blur(${Math.round(b.size * 0.18)}px)`, transform: 'scale(1.02)'}}>
        {lines(() => null)}
      </div>
      {stroke ? (
        <div style={{...LAYER, color: '#000', WebkitTextStroke: `${STROKE_PX}px #000`, filter: SHADOW}}>
          {lines(() => null)}
        </div>
      ) : null}
      <div style={{position: 'relative'}}>
        {lines((i) => ({
          filter: stroke ? undefined : SHADOW,
          ...(b.emph[i] ? GRAD : closing && i === ws.length - 1 ? {color: 'rgba(255,255,255,0.8)'} : {}),
        }))}
      </div>
    </div>
  );

  if (centreY !== null) {
    const y = Math.max(TOP_SAFE, Math.round(height * centreY - blockH / 2));
    return (
      <AbsoluteFill style={{alignItems: 'center'}}>
        <div style={{position: 'absolute', top: y}}>{text}</div>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill
      style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: win ? win.paddingBottom : BOTTOM_PAD}}
    >
      {text}
    </AbsoluteFill>
  );
};
