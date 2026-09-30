import React from 'react';
import {useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Icon, Layer, alpha, clamp, ease, pop} from '../info/shared';

// props {placeholder?, text, at, sendAt?, typeSpeed?}
export const ChatInput: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const at = p.at !== undefined ? cueFrame(p.at) : 4;
  const text: string = p.text ?? '';
  const speed: number = p.typeSpeed ?? 1.5;
  const t0 = at + 14;
  const n = clamp(Math.floor((f - t0) * speed), 0, text.length);
  const typedAt = t0 + Math.ceil(text.length / speed);
  const sendAt = p.sendAt !== undefined ? cueFrame(p.sendAt) : typedAt + 18;
  const sent = f >= sendAt;

  const k = pop(f, at, fps, {damping: 15, stiffness: 150, mass: 0.85});
  const ready = f >= typedAt && !sent;
  const rk = pop(f, typedAt, fps, {damping: 10, stiffness: 240, mass: 0.6});
  // press: dip then spring back
  const press = f < sendAt + 3 ? 0.84 : 0.84 + 0.16 * pop(f, sendAt + 3, fps, {damping: 8, stiffness: 300, mass: 0.5});
  const ring = ease(f, sendAt, sendAt + 20);
  const bubble = pop(f, sendAt + 6, fps, {damping: 15, stiffness: 170});
  const W = Math.min(region.w, 940);
  const shown = sent ? '' : text.slice(0, n);

  return (
    <Layer sp={sp} center>
      <div style={{width: W, position: 'relative', opacity: clamp(k * 1.5), scale: String(0.94 + 0.06 * k), translate: `0px ${(1 - k) * 44}px`}}>
        {/* the sent message lifts out of the box */}
        {sent ? (
          <div style={{position: 'absolute', bottom: '100%', right: 6, marginBottom: 26, maxWidth: '86%', background: '#2b2f38', border: `2px solid ${C.border}`, borderRadius: '34px 34px 10px 34px', padding: '20px 30px 22px', color: '#fff', fontWeight: 400, fontSize: 34, lineHeight: 1.35, boxShadow: '0 20px 50px rgba(4,5,8,0.5)', opacity: clamp(bubble * 1.6), translate: `0px ${(1 - bubble) * 56}px`, scale: String(0.94 + 0.06 * bubble), transformOrigin: '100% 100%'}}>
            {text}
          </div>
        ) : null}

        <div style={{display: 'flex', alignItems: 'center', gap: 22, background: C.glass, border: `2px solid ${ready ? alpha(accent, 0.6) : C.border}`, borderRadius: 56, padding: '22px 22px 22px 26px', boxShadow: '0 30px 70px rgba(4,5,8,0.5), 0 6px 18px rgba(4,5,8,0.35), inset 0 1px 0 rgba(255,255,255,0.05)', boxSizing: 'border-box'}}>
          <div style={{flexShrink: 0, width: 64, height: 64, borderRadius: 99, background: 'rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
            <Icon name="plus" size={34} color={C.sub} sw={2.4} />
          </div>
          <div style={{flex: 1, minWidth: 0, fontSize: 36, lineHeight: 1.32, color: '#f3f4f6', wordBreak: 'break-word', minHeight: 64, display: 'flex', alignItems: 'center'}}>
            {n === 0 && !sent && f < t0 + 2 ? (
              <span style={{color: C.muted}}>
                {p.placeholder ?? 'Pergunte qualquer coisa'}
                <span style={{display: 'inline-block', width: 4, height: '1em', background: accent, verticalAlign: '-0.14em', marginLeft: 4, opacity: Math.floor(f / 8) % 2 === 0 ? 1 : 0}} />
              </span>
            ) : sent ? (
              <span style={{color: C.muted, opacity: ease(f, sendAt + 8, sendAt + 18)}}>{p.placeholder ?? 'Pergunte qualquer coisa'}</span>
            ) : (
              <span>
                {shown}
                <span style={{display: 'inline-block', width: 4, height: '1em', background: accent, verticalAlign: '-0.14em', marginLeft: 2, opacity: n < text.length || Math.floor(f / 8) % 2 === 0 ? 1 : 0}} />
                <span style={{opacity: 0}}>{text.slice(n)}</span>
              </span>
            )}
          </div>
          <div style={{position: 'relative', flexShrink: 0, width: 72, height: 72}}>
            <div style={{position: 'absolute', inset: 0, borderRadius: 99, border: `4px solid ${accent}`, opacity: f >= sendAt ? (1 - ring) * 0.9 : 0, scale: String(1 + ring * 0.9)}} />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: 99,
                background: ready || sent ? accent : '#3a3e48',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                scale: String(sent ? press : ready ? 0.9 + 0.1 * rk : 1),
                boxShadow: ready ? `0 0 ${30}px ${alpha(accent, 0.5)}` : undefined,
              }}
            >
              <Icon name="send" size={38} color={ready || sent ? C.ink : C.muted} sw={3} />
            </div>
          </div>
        </div>
      </div>
    </Layer>
  );
};
