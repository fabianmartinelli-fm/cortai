import React from 'react';
import {Img, staticFile, useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Icon, Layer, alpha, card, clamp, ease, pop} from '../info/shared';

// props {username, avatarSrc?, initials?, text, at, typeSpeed?, pinnedLabel?, truncate?, likes?, meta?}
export const PinnedComment: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const at = p.at !== undefined ? cueFrame(p.at) : 4;
  const speed: number = p.typeSpeed ?? 1.5;
  const W = Math.min(region.w, 940);

  let full: string = p.text ?? '';
  const cut = typeof p.truncate === 'number' && full.length > p.truncate;
  if (cut) full = full.slice(0, p.truncate).trimEnd() + '…';
  const t0 = at + 16;
  const n = clamp(Math.floor((f - t0) * speed), 0, full.length);
  const typing = f >= t0 && n < full.length;
  const doneAt = t0 + Math.ceil(full.length / speed);

  const k = pop(f, at, fps, {damping: 15, stiffness: 150, mass: 0.85});
  const heart = pop(f, doneAt + 8, fps, {damping: 8, stiffness: 260, mass: 0.6});
  const initials: string = p.initials ?? String(p.username ?? '?').slice(0, 2).toUpperCase();

  return (
    <Layer sp={sp} center>
      <div
        style={{
          ...card({borderRadius: 36}),
          width: W,
          padding: '34px 38px 32px 34px',
          display: 'flex',
          gap: 26,
          alignItems: 'flex-start',
          opacity: clamp(k * 1.5),
          scale: String(0.92 + 0.08 * k),
          translate: `0px ${(1 - k) * 44}px`,
        }}
      >
        <div
          style={{
            flexShrink: 0,
            width: 96,
            height: 96,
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
            fontSize: 38,
          }}
        >
          {p.avatarSrc ? <Img src={staticFile(p.avatarSrc)} style={{width: '100%', height: '100%', objectFit: 'cover'}} /> : initials}
        </div>

        <div style={{flex: 1, minWidth: 0}}>
          <div style={{display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap'}}>
            <div style={{color: '#fff', fontWeight: 900, fontSize: 34, lineHeight: 1.1}}>{p.username}</div>
            <div style={{color: C.muted, fontWeight: 600, fontSize: 26}}>{p.meta ?? '1 sem'}</div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: 'rgba(255,255,255,0.09)',
                borderRadius: 99,
                padding: '5px 16px 5px 12px',
                color: '#e6e8ec',
                fontWeight: 600,
                fontSize: 25,
                scale: String(0.85 + 0.15 * pop(f, at + 8, fps)),
                opacity: ease(f, at + 6, at + 16),
              }}
            >
              <Icon name="pin" size={24} color={accent} sw={2.4} fill={accent} />
              {p.pinnedLabel ?? 'Fixado'}
            </div>
          </div>

          <div style={{color: '#f3f4f6', fontWeight: 400, fontSize: 34, lineHeight: 1.4, marginTop: 14, wordBreak: 'break-word'}}>
            <span>{full.slice(0, n)}</span>
            {typing || f < t0 ? <span style={{display: 'inline-block', width: 4, height: '1em', background: accent, verticalAlign: '-0.14em', marginLeft: 2, opacity: Math.floor(f / 8) % 2 === 0 || typing ? 1 : 0.15}} /> : null}
            <span style={{opacity: 0}}>{full.slice(n)}</span>
            {cut ? <span style={{color: C.muted, fontWeight: 600, opacity: n >= full.length ? 1 : 0}}> ver mais</span> : null}
          </div>

          <div style={{color: C.muted, fontWeight: 600, fontSize: 26, marginTop: 16}}>Responder</div>
        </div>

        <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, paddingTop: 6, width: 56}}>
          <div style={{scale: String(f >= doneAt + 8 ? 0.8 + 0.2 * heart : 1)}}>
            <Icon name="heart" size={48} color={f >= doneAt + 8 ? accent : C.muted} sw={2} fill={f >= doneAt + 8 ? accent : undefined} />
          </div>
          {p.likes ? <div style={{color: C.sub, fontWeight: 600, fontSize: 24, whiteSpace: 'nowrap', opacity: f >= doneAt + 8 ? 1 : 0.5}}>{p.likes}</div> : null}
        </div>
      </div>
    </Layer>
  );
};
