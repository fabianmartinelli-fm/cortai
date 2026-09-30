import React from 'react';
import {useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Layer, SHADOW, areaOf, clamp, clearY, ease, headX, hullOf, maxLineW, pop, wrap} from '../info/shared';

// props {text, accent?: substring painted in the accent, at?}
// The on-screen line as a card BEHIND the head top: it rises from behind the head,
// the hair overlaps only the card's bottom margin, the text stays clear of the hull.
const PX = 42;
const PY = 26;
// how far the card runs down behind the hair (the hull top sits above the hair of most frames)
const TUCK = 110;

export const SceneText: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const s = hullOf(sp);
  const text: string = p.text ?? '';
  const at = p.at !== undefined ? cueFrame(p.at) : 0;

  const L = React.useMemo(() => {
    const A = areaOf(region);
    const cx = headX(s, region.w / 2);
    let out = null as null | {size: number; lines: string[]; x: number; w: number; top: number};
    for (const size of [66, 60, 54, 48, 42, 38]) {
      const lines = wrap(text, size, 900, Math.min(A.w, 1000) - 2 * PX);
      const w = maxLineW(lines, size, 900) + 2 * PX;
      const x = clamp(cx - w / 2, A.x, A.x + A.w - w);
      const textH = lines.length * size * 1.1;
      const cy = clearY(s, x + PX - 8, x + w - PX + 8);
      const top = Number.isFinite(cy) ? cy - 14 - textH : A.y + PY + 40;
      out = {size, lines, x, w, top};
      if (top - PY >= A.y) break;
    }
    return out!;
  }, [s, text, region]);

  // accent: which words fall inside the accent substring
  const words = text.split(/\s+/).filter(Boolean);
  const acc: boolean[] = new Array(words.length).fill(false);
  const needle = String(p.accent ?? '').toLowerCase();
  const hit = needle ? text.toLowerCase().indexOf(needle) : -1;
  if (hit >= 0) {
    let pos = 0;
    words.forEach((w, i) => {
      const a = text.indexOf(w, pos);
      pos = a + w.length;
      acc[i] = a < hit + needle.length && pos > hit;
    });
  }

  const {size, lines, x, w, top} = L;
  const lh = size * 1.1;
  const h = lines.length * lh + PY + (s ? TUCK + PY : PY);
  const k = pop(f, at, fps, {damping: 17, stiffness: 130, mass: 0.9});
  const wordAt = (i: number) => at + 6 + i * 2;
  const markAt = wordAt(words.length) + 4;
  let wi = 0;

  return (
    <Layer sp={sp}>
      <div
        style={{
          position: 'absolute',
          left: x,
          top: top - PY,
          width: w,
          height: h,
          background: C.glass,
          border: `2px solid ${C.border}`,
          borderRadius: 34,
          boxShadow: SHADOW,
          boxSizing: 'border-box',
          opacity: clamp(k * 2),
          // rises out from behind the head
          translate: `0px ${(1 - k) * 90}px`,
        }}
      >
        <div style={{position: 'absolute', left: PX, top: -2, width: 120, height: 5, borderRadius: 3, background: accent, scale: `${ease(f, at + 4, at + 18)} 1`, transformOrigin: '0% 50%'}} />
      </div>
      {lines.map((ln, li) => (
        <div key={li} style={{position: 'absolute', left: x + PX, top: top + li * lh + (1 - k) * 90, height: lh, whiteSpace: 'nowrap', fontWeight: 900, fontSize: size, lineHeight: `${lh}px`, letterSpacing: -0.5, color: '#fff'}}>
          {ln.split(' ').map((word, j, arr) => {
            const i = wi++;
            const wk = pop(f, wordAt(i), fps, {damping: 15, stiffness: 210, mass: 0.6});
            const a = acc[i];
            // the underline runs through the space only between two accent words
            const joined = a && j < arr.length - 1 && acc[i + 1];
            const m = ease(f, markAt + i * 3, markAt + i * 3 + 12);
            return (
              <React.Fragment key={j}>
                <span
                  style={{
                    display: 'inline-block',
                    whiteSpace: 'pre',
                    opacity: clamp(wk * 1.8),
                    translate: `0px ${(1 - wk) * 24}px`,
                    color: a ? accent : '#fff',
                    backgroundImage: a ? `linear-gradient(${accent}, ${accent})` : undefined,
                    backgroundRepeat: 'no-repeat',
                    backgroundPosition: '0% 96%',
                    backgroundSize: a ? `${m * 100}% ${Math.round(size * 0.09)}px` : undefined,
                  }}
                >
                  {joined ? `${word} ` : word}
                </span>
                {j < arr.length - 1 && !joined ? ' ' : null}
              </React.Fragment>
            );
          })}
        </div>
      ))}
    </Layer>
  );
};
