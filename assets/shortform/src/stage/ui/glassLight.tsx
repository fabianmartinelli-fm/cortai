import React from 'react';
import {Easing, Img, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {loadFont} from '@remotion/google-fonts/Inter';
import type {StageComponentProps} from '../../Stage';
import {Icon, clamp, ease} from '../info/shared';

/**
 * glassLight — the light iOS frosted-glass card ("Vidro claro"). Front item in
 * the chest band, ~85% of the frame wide, black type, ONE accent (iOS blue).
 * Also what `glassCard` renders when its theme is light (props.theme or the
 * top-level `cardTheme: "light"`), so a director can flip a whole edit's cards.
 *
 * props (every `at` absolute seconds; all slots optional except title):
 *   {title, eyebrow?, sub?, at?, y?(0.74 = card centre, fraction of height), width?(896),
 *    number?: "01",
 *    icon?: "brand/wispr.png" (image in public/, never recoloured) | stroke icon name,
 *    wave?: true | {at?, until?},                    animated blue voice waveform
 *    chips?: [{text, at?, icon?}], arrows?: bool, activeAt?: number (last chip turns blue)
 *              or chips[].activeAt per chip,
 *    lines?: [{text, at}]                            checklist, one line per spoken item
 *    input?: {text, at?, typeSpeed?(chars/s 28), placeholder?, mic?(true)}
 *    ring?: {at, color?}                             ring on the mic (or the icon): "nesse ícone aqui"
 *    link?: {text, at?}                              small black tag above the card ("o link está aqui")
 *    accent?: "#007AFF"}
 *
 * Motion is contained on purpose: in = opacity + blur 12→0 + scale .96→1 over
 * 9 frames, ease-out, no spring, no slide; out = 6-frame fade. Inner slots
 * resolve on their own `at`. Swap two cards with a 3–6 frame gap between them.
 */
const INTER = loadFont('normal', {weights: ['400', '500', '600', '700']}).fontFamily;

const BLUE = '#007AFF';
// the deictic ring ("nesse ícone aqui") is green in the reference — the one second colour
const GREEN = '#34C759';
const INK = '#111113';
const GREY = '#8a8a8f';
const SUB = '#6c6c70';
const IN = 9;
const OUT = 6;

// deterministic bar noise (each frame renders alone — never Math.random)
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const Wave: React.FC<{f: number; live: boolean; color: string}> = ({f, live, color}) => {
  const N = 34;
  return (
    <div style={{display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 72}}>
      {Array.from({length: N}, (_, i) => {
        // a speech-like envelope: louder in the middle, two beating sines per bar
        const env = 0.35 + 0.65 * Math.sin((Math.PI * (i + 0.5)) / N);
        const m = live ? 0.5 + 0.5 * Math.sin(f / 2.6 + i * 1.7 + hash(i) * 6) * Math.sin(f / 5.1 + hash(i + 40) * 9) : 0.3;
        const h = 8 + 62 * env * (0.25 + 0.75 * Math.abs(m));
        return <div key={i} style={{width: 7, height: h, borderRadius: 4, background: color}} />;
      })}
    </div>
  );
};

export const GlassLight: React.FC<StageComponentProps> = ({props: p, cueFrame, total}) => {
  const f = useCurrentFrame();
  const accent: string = p.accent ?? BLUE;
  const at = p.at !== undefined ? cueFrame(p.at) : 0;
  const local = (x: number | undefined, d: number) => (x !== undefined ? cueFrame(x) : d);

  const e = interpolate(f, [at, at + IN], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const x = interpolate(f, [total - OUT, total], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const op = e * x;
  // inner slot: fades + un-blurs on its own cue (no movement)
  const slot = (a: number): React.CSSProperties => {
    const k = ease(f, a, a + 7);
    return {opacity: k, filter: k < 0.99 ? `blur(${(6 * (1 - k)).toFixed(2)}px)` : undefined};
  };

  const W = p.width ?? 896;
  const cy = (p.y ?? 0.74) * 1920;
  const icon: string | undefined = p.icon;
  const isImg = !!icon && /[./]/.test(icon);
  const wave = p.wave ? (p.wave === true ? {} : p.wave) : null;
  const chips: {text: string; at?: number; icon?: string; activeAt?: number}[] = p.chips ?? [];
  const lines: {text: string; at?: number}[] = p.lines ?? [];
  const input = p.input as {text: string; at?: number; typeSpeed?: number; placeholder?: string; mic?: boolean} | undefined;
  const ringA = p.ring ? cueFrame(p.ring.at) : null;
  const ring = ringA === null ? 0 : ease(f, ringA, ringA + 8);
  const ringColor: string = p.ring?.color ?? GREEN;
  const ringStyle: React.CSSProperties = ring
    ? {boxShadow: `0 0 0 ${(4 * ring).toFixed(2)}px #fff, 0 0 0 ${(9 * ring).toFixed(2)}px ${ringColor}`}
    : {};

  const head = (
    <div style={{display: 'flex', alignItems: 'center', gap: 26}}>
      {p.number ? (
        <div style={{fontSize: 64, fontWeight: 700, color: INK, letterSpacing: -2, fontVariantNumeric: 'tabular-nums', lineHeight: 1}}>{p.number}</div>
      ) : null}
      {icon ? (
        <div style={{width: 76, height: 76, borderRadius: 19, flexShrink: 0, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: isImg ? '#fff' : 'rgba(118,118,128,0.12)', ...(input ? {} : ringStyle)}}>
          {isImg ? <Img src={staticFile(icon)} style={{width: '100%', height: '100%', objectFit: 'cover'}} /> : <Icon name={icon} size={40} color={INK} sw={2} />}
        </div>
      ) : null}
      <div style={{flex: 1, minWidth: 0}}>
        {p.eyebrow ? <div style={{fontSize: 21, fontWeight: 600, letterSpacing: 2.6, textTransform: 'uppercase', color: GREY, marginBottom: 8}}>{p.eyebrow}</div> : null}
        <div style={{fontSize: 44, fontWeight: 600, color: INK, letterSpacing: -0.8, lineHeight: 1.12}}>{p.title}</div>
        {p.sub ? <div style={{fontSize: 27, fontWeight: 400, color: SUB, marginTop: 8, lineHeight: 1.25}}>{p.sub}</div> : null}
      </div>
    </div>
  );

  let typed = '';
  let caret = false;
  if (input) {
    const ia = local(input.at, at + 6);
    const n = Math.floor(Math.max(0, f - ia) * ((input.typeSpeed ?? 28) / 30));
    typed = input.text.slice(0, n);
    caret = f >= ia && Math.floor(f / 15) % 2 === 0;
  }

  return (
    <div style={{position: 'absolute', left: (1080 - W) / 2, top: cy, width: W, translate: '0px -50%', scale: String(0.96 + 0.04 * e), fontFamily: INTER}}>
      {p.link ? (
        <div style={{position: 'absolute', left: 4, bottom: '100%', marginBottom: 14, ...slot(local(p.link.at, at + 4)), opacity: Math.min(op, ease(f, local(p.link.at, at + 4), local(p.link.at, at + 4) + 7))}}>
          <span style={{background: '#000', color: '#fff', fontSize: 34, fontWeight: 600, padding: '2px 12px 6px', letterSpacing: -0.5}}>{p.link.text}</span>
        </div>
      ) : null}
      {/* the glass is a SIBLING of the content, never its child under a filter or
          opacity<1 wrapper: either would make a backdrop root and the blur would
          stop seeing the video behind the card */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: 30,
          background: 'rgba(255,255,255,0.80)',
          backdropFilter: 'blur(36px) saturate(1.6)',
          WebkitBackdropFilter: 'blur(36px) saturate(1.6)',
          border: '1.5px solid rgba(255,255,255,0.75)',
          boxShadow: '0 24px 60px rgba(20,22,30,0.20), 0 3px 10px rgba(20,22,30,0.08)',
          opacity: op,
        }}
      />
      <div style={{position: 'relative', padding: '32px 38px 34px', opacity: op, filter: e < 0.99 ? `blur(${(12 * (1 - e)).toFixed(2)}px)` : undefined}}>
        {head}
        {wave ? (
          <div style={{marginTop: 22, ...slot(local(wave.at, at + 3))}}>
            <Wave f={f} live={f < local(wave.until, total)} color={accent} />
          </div>
        ) : null}
        {chips.length ? (
          <div style={{display: 'flex', alignItems: 'center', gap: 12, marginTop: 24, flexWrap: 'nowrap'}}>
            {chips.map((c, i) => {
              const ca = local(c.at, at + 4 + i * 4);
              const aa = c.activeAt ?? (i === chips.length - 1 ? p.activeAt : undefined);
              const act = aa !== undefined ? ease(f, cueFrame(aa), cueFrame(aa) + 6) : 0;
              return (
                <React.Fragment key={i}>
                  {i && p.arrows ? (
                    <div style={slot(ca)}>
                      <Icon name="arrow" size={28} color={GREY} sw={2.2} />
                    </div>
                  ) : null}
                  <div
                    style={{
                      ...slot(ca),
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '12px 22px',
                      borderRadius: 999,
                      fontSize: 27,
                      fontWeight: 500,
                      whiteSpace: 'nowrap',
                      color: act > 0.5 ? '#fff' : '#3a3a3c',
                      background: act ? `color-mix(in srgb, ${accent} ${Math.round(act * 100)}%, rgba(118,118,128,0.12))` : 'rgba(118,118,128,0.12)',
                    }}
                  >
                    {c.icon ? <Icon name={c.icon} size={26} color={act > 0.5 ? '#fff' : '#3a3a3c'} sw={2} /> : null}
                    {c.text}
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        ) : null}
        {input ? (
          <div style={{marginTop: 24, display: 'flex', alignItems: 'center', gap: 14, padding: '16px 16px 16px 26px', borderRadius: 26, background: 'rgba(118,118,128,0.12)', ...slot(local(input.at, at + 6) - 4)}}>
            <div style={{flex: 1, fontSize: 28, color: typed ? INK : GREY, whiteSpace: 'nowrap', overflow: 'hidden'}}>
              {typed || input.placeholder || ''}
              {caret ? <span style={{display: 'inline-block', width: 3, height: 32, background: accent, marginLeft: 2, verticalAlign: -5}} /> : null}
            </div>
            {input.mic !== false ? (
              <div style={{width: 52, height: 52, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', ...ringStyle}}>
                <Icon name="mic" size={30} color={INK} sw={2} />
              </div>
            ) : null}
            <div style={{width: 52, height: 52, borderRadius: 999, background: INK, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
              <Icon name="send" size={26} color="#fff" sw={2.6} />
            </div>
          </div>
        ) : null}
        {lines.length ? (
          <div style={{marginTop: 22, display: 'flex', flexDirection: 'column', gap: 14}}>
            {lines.map((l, i) => {
              const la = local(l.at, at + 8 + i * 10);
              const k = ease(f, la, la + 7);
              return (
                <div key={i} style={{display: 'flex', alignItems: 'center', gap: 16, ...slot(la)}}>
                  <div style={{width: 34, height: 34, borderRadius: 999, flexShrink: 0, background: accent, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
                    <Icon name="check" size={22} color="#fff" sw={3} p={clamp(k * 1.4 - 0.2)} />
                  </div>
                  <div style={{fontSize: 29, fontWeight: 500, color: '#2c2c2e'}}>{l.text}</div>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
};
