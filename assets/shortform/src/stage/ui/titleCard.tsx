import React from 'react';
import {Easing, interpolate, interpolateColors, useCurrentFrame} from 'remotion';
import {loadFont} from '@remotion/google-fonts/Inter';
import type {StageComponentProps} from '../../Stage';
import {ease} from '../info/shared';

/**
 * titleCard — the full-screen white title card ("Vidro claro" signature, once
 * per video at most). Front item; the voice keeps playing under it.
 *
 *   dip to white (8f) → words resolve one by one (blur + grey → sharp + black,
 *   4f stagger or each word's own `at`) → small grey sub fades in ~0.5s after
 *   the last word → hold → 0.5s crossfade back to the speaker (text leaves with it).
 *
 * props {text, sub?, at?, words?: [{t, at}], y?(0.40 = top of the text block)}
 *   `text` may carry "\n" for hand breaks; otherwise it wraps at ~820px.
 *   The item's start is the start of the dip; its end is the end of the crossfade.
 */
const INTER = loadFont('normal', {weights: ['500', '700']}).fontFamily;

const DIP = 8;
const XFADE = 15;
const STAGGER = 4;

export const TitleCard: React.FC<StageComponentProps> = ({props: p, cueFrame, total}) => {
  const f = useCurrentFrame();
  const opt = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
  const dip = interpolate(f, [0, DIP], [0, 1], {...opt, easing: Easing.out(Easing.cubic)});
  const out = interpolate(f, [total - XFADE, total], [1, 0], {...opt, easing: Easing.inOut(Easing.sin)});

  const first = p.at !== undefined ? cueFrame(p.at) : 3;
  const rows: string[][] = String(p.text ?? '')
    .split('\n')
    .map((r) => r.trim().split(/\s+/).filter(Boolean));
  const cues: {t: string; at: number}[] | undefined = p.words;
  let n = 0;
  const lastAt = cues?.length ? cueFrame(cues[cues.length - 1].at) : first + (rows.flat().length - 1) * STAGGER;
  const subA = lastAt + 15;

  return (
    <div style={{position: 'absolute', inset: 0, opacity: out, fontFamily: INTER}}>
      <div style={{position: 'absolute', inset: 0, background: '#fff', opacity: dip}} />
      <div style={{position: 'absolute', left: 90, right: 90, top: (p.y ?? 0.4) * 1920, textAlign: 'center'}}>
        <div style={{fontSize: 104, fontWeight: 700, lineHeight: 1.08, letterSpacing: -3}}>
          {rows.map((r, ri) => (
            <div key={ri}>
              {r.map((w, wi) => {
                const i = n++;
                const a = cues?.[i] ? cueFrame(cues[i].at) : first + i * STAGGER;
                const k = ease(f, a, a + 6);
                return (
                  <span
                    key={wi}
                    style={{
                      display: 'inline-block',
                      marginRight: wi < r.length - 1 ? '0.25em' : 0,
                      opacity: k,
                      color: interpolateColors(k, [0, 1], ['#a3a3a8', '#0b0b0d']),
                      filter: k < 0.99 ? `blur(${(10 * (1 - k)).toFixed(2)}px)` : undefined,
                    }}
                  >
                    {w}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
        {p.sub ? (
          <div style={{marginTop: 26, fontSize: 28, fontWeight: 500, color: '#8a8a8f', opacity: ease(f, subA, subA + 9)}}>{p.sub}</div>
        ) : null}
      </div>
    </div>
  );
};
