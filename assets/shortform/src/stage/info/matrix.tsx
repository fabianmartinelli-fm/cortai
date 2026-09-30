import React from 'react';
import {useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Eyebrow, Icon, Layer, alpha, card, clamp, ease, pop, toneColor} from './shared';

type Col = {header: string; icon?: string; tone?: 'neutral' | 'accent' | 'ok'; at: number; items?: {text: string; at?: number}[]};

export const Matrix: React.FC<StageComponentProps> = (sp) => {
  const {props: p, accent, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const cols: Col[] = p.columns ?? [];
  const n = cols.length;
  if (!n) return null;
  const gap = 18;
  const colW = (region.w - gap * (n - 1)) / n;
  const titleH = p.title ? 84 : 0;

  return (
    <Layer sp={sp}>
      {p.title ? (
        <div style={{position: 'absolute', left: 0, top: 0, ...card({borderRadius: 22, padding: '14px 26px'}), opacity: ease(f, 0, 12), translate: `0px ${(1 - ease(f, 0, 12)) * -14}px`}}>
          <Eyebrow text={p.title} color={accent} style={{fontSize: 30, letterSpacing: 4}} />
        </div>
      ) : null}

      {cols.map((c, i) => {
        const col = toneColor(c.tone ?? 'neutral', accent, '#d6d8de');
        const focus = c.tone === 'accent';
        const at = cueFrame(c.at);
        const k = pop(f, at, fps, {damping: 14, stiffness: 160});
        const ic = ease(f, at + 4, at + 20);
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: i * (colW + gap),
              top: titleH + (focus ? 0 : 20),
              width: colW,
              ...card({
                borderRadius: 30,
                border: `2px solid ${focus ? alpha(accent, 0.8) : c.tone === 'ok' ? alpha(C.ok, 0.5) : C.border}`,
                boxShadow: focus ? `0 34px 80px rgba(4,5,8,0.55), 0 0 0 7px ${alpha(accent, 0.15)}` : undefined,
              }),
              padding: '30px 22px 28px',
              opacity: clamp(k * 1.6),
              scale: String(0.9 + 0.1 * k),
              translate: `0px ${(1 - k) * 44}px`,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: 84,
                height: 84,
                borderRadius: c.tone === 'ok' ? 99 : 26,
                background: focus ? accent : alpha(col, 0.16),
                border: focus ? 'none' : `2px solid ${alpha(col, 0.6)}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name={c.icon ?? 'check'} size={46} color={focus ? C.ink : col} sw={2.3} p={ic} />
            </div>
            <div style={{color: '#fff', fontWeight: 900, fontSize: 36, lineHeight: 1.08, marginTop: 22, minHeight: 80}}>{c.header}</div>
            <div style={{height: 3, background: alpha(col, 0.4), borderRadius: 2, margin: '18px 0 6px', transformOrigin: '0% 50%', scale: `${ease(f, at + 6, at + 22)} 1`}} />
            {(c.items ?? []).map((it, j) => {
              const ia = it.at !== undefined ? cueFrame(it.at) : at + 16 + j * 10;
              const ik = ease(f, ia, ia + 12);
              return (
                <div key={j} style={{display: 'flex', gap: 14, alignItems: 'flex-start', marginTop: 18, opacity: ik, translate: `0px ${(1 - ik) * 14}px`}}>
                  <div style={{flexShrink: 0, marginTop: 6}}>
                    <Icon name="check" size={28} color={col} sw={3.2} p={ease(f, ia + 3, ia + 15)} />
                  </div>
                  <div style={{color: '#e6e8ec', fontWeight: 600, fontSize: 30, lineHeight: 1.22}}>{it.text}</div>
                </div>
              );
            })}
          </div>
        );
      })}
    </Layer>
  );
};
