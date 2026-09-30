import React from 'react';
import {Img, staticFile, useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Icon, Layer, alpha, areaOf, card, clamp, clearY, ease, headX, hullOf, pop, textW, wrap} from '../info/shared';

// props {username, avatarSrc?, initials?, text, at, typeSpeed?, pinnedLabel?, truncate?, likes?, meta?}
// Behind the speaker in the top zone: the card runs down behind his head, so the
// hair overlaps its bottom edge; the comment is wrapped to the free width and cut
// ("… ver mais") at the last line that stays clear of the silhouette.
const PAD = 30;
const AV = 88;
const GAP = 22;
const HEART = 64;
const NAME_H = 46;
const TUCK = 110;
const MORE = '… ver mais';

export const PinnedComment: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const s = hullOf(sp);
  const at = p.at !== undefined ? cueFrame(p.at) : 4;
  const speed: number = p.typeSpeed ?? 1.5;

  const L = React.useMemo(() => {
    const A = areaOf(region);
    const W = Math.min(A.w, 1000);
    const x = clamp(headX(s, region.w / 2) - W / 2, A.x, A.x + A.w - W);
    const top = A.y - 6;
    const tx = x + PAD + AV + GAP;
    const tw = W - 2 * PAD - AV - GAP - HEART - 10;
    const ty = top + PAD + NAME_H + 8;
    let src: string = p.text ?? '';
    let cut = typeof p.truncate === 'number' && src.length > p.truncate;
    if (cut) src = src.slice(0, p.truncate).replace(/[\s…]+$/, '');
    const cy = clearY(s, x + PAD, x + W - PAD);
    let res = {size: 30, lh: 40, lines: [] as string[], cut, reply: true};
    for (const size of [34, 32, 30]) {
      const lh = Math.round(size * 1.34);
      const all = wrap(src, size, 400, tw);
      const room = Number.isFinite(cy) ? Math.floor((cy - 12 - ty) / lh) : all.length + 1;
      let lines = all;
      let c = cut;
      if (all.length > room) {
        lines = all.slice(0, Math.max(1, room));
        // last line + "… ver mais" must still fit the width
        let last = lines[lines.length - 1].split(' ');
        while (last.length > 1 && textW(`${last.join(' ')}${MORE}`, size, 400) > tw) last = last.slice(0, -1);
        lines[lines.length - 1] = last.join(' ').replace(/[.,;:]+$/, '');
        c = true;
      }
      res = {size, lh, lines, cut: c, reply: ty + (lines.length + 1) * lh <= (Number.isFinite(cy) ? cy - 12 : Infinity)};
      if (room >= 3 || size === 30) break;
    }
    const textBottom = ty + res.lines.length * res.lh + (res.reply ? res.lh + 6 : 0);
    const h = Math.max(textBottom + PAD, Number.isFinite(cy) ? cy + TUCK : 0) - top;
    return {x, W, top, h, ...res};
  }, [s, region, p.text, p.truncate]);

  const {x, W, top, h, size, lh, lines, cut, reply} = L;
  const full = lines.join('\n');
  const t0 = at + 16;
  const n = clamp(Math.floor((f - t0) * speed), 0, full.length);
  const typing = f >= t0 && n < full.length;
  const doneAt = t0 + Math.ceil(full.length / speed);

  const k = pop(f, at, fps, {damping: 16, stiffness: 140, mass: 0.9});
  const heart = pop(f, doneAt + 8, fps, {damping: 8, stiffness: 260, mass: 0.6});
  const liked = f >= doneAt + 8;
  const initials: string = p.initials ?? String(p.username ?? '?').slice(0, 2).toUpperCase();
  const rise = (1 - k) * 80;

  let used = 0;
  return (
    <Layer sp={sp}>
      <div style={{position: 'absolute', left: x, top: top + rise, width: W, height: h, ...card({borderRadius: 36}), opacity: clamp(k * 2)}}>
        <div
          style={{
            position: 'absolute',
            left: PAD,
            top: PAD,
            width: AV,
            height: AV,
            borderRadius: 99,
            background: alpha(accent, 0.16),
            border: `3px solid ${accent}`,
            boxSizing: 'border-box',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: accent,
            fontWeight: 900,
            fontSize: 36,
          }}
        >
          {p.avatarSrc ? <Img src={staticFile(p.avatarSrc)} style={{width: '100%', height: '100%', objectFit: 'cover'}} /> : initials}
        </div>

        <div style={{position: 'absolute', left: PAD + AV + GAP, top: PAD, height: NAME_H, display: 'flex', alignItems: 'center', gap: 16, whiteSpace: 'nowrap'}}>
          <div style={{color: '#fff', fontWeight: 900, fontSize: 34}}>{p.username}</div>
          <div style={{color: C.muted, fontWeight: 600, fontSize: 28}}>{p.meta ?? '1 sem'}</div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: 'rgba(255,255,255,0.09)',
              borderRadius: 99,
              padding: '4px 16px 4px 12px',
              color: '#e6e8ec',
              fontWeight: 600,
              fontSize: 26,
              scale: String(0.85 + 0.15 * pop(f, at + 8, fps)),
              opacity: ease(f, at + 6, at + 16),
            }}
          >
            <Icon name="pin" size={24} color={accent} sw={2.4} fill={accent} />
            {p.pinnedLabel ?? 'Fixado'}
          </div>
        </div>

        {lines.map((ln, i) => {
          const a = used;
          used += ln.length + 1;
          const shown = clamp(n - a, 0, ln.length);
          const caretHere = (typing && n >= a && n <= a + ln.length) || (f < t0 && i === 0);
          const lastLine = i === lines.length - 1;
          return (
            <div key={i} style={{position: 'absolute', left: PAD + AV + GAP, top: PAD + NAME_H + 8 + i * lh, height: lh, whiteSpace: 'pre', color: '#f3f4f6', fontWeight: 400, fontSize: size, lineHeight: `${lh}px`}}>
              <span>{ln.slice(0, shown)}</span>
              {caretHere ? <span style={{display: 'inline-block', width: 4, height: '1em', background: accent, verticalAlign: '-0.14em', marginLeft: 2, opacity: Math.floor(f / 8) % 2 === 0 || typing ? 1 : 0.15}} /> : null}
              <span style={{opacity: 0}}>{ln.slice(shown)}</span>
              {lastLine && cut ? <span style={{color: C.muted, fontWeight: 600, opacity: n >= full.length ? 1 : 0}}>{MORE}</span> : null}
            </div>
          );
        })}

        {reply ? <div style={{position: 'absolute', left: PAD + AV + GAP, top: PAD + NAME_H + 14 + lines.length * lh, color: C.muted, fontWeight: 600, fontSize: 28}}>Responder</div> : null}

        <div style={{position: 'absolute', right: PAD - 6, top: PAD + 4, width: HEART, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6}}>
          <div style={{scale: String(liked ? 0.8 + 0.2 * heart : 1)}}>
            <Icon name="heart" size={48} color={liked ? accent : C.muted} sw={2} fill={liked ? accent : undefined} />
          </div>
          {p.likes ? <div style={{color: C.sub, fontWeight: 600, fontSize: 26, whiteSpace: 'nowrap', opacity: liked ? 1 : 0.5}}>{p.likes}</div> : null}
        </div>
      </div>
    </Layer>
  );
};
