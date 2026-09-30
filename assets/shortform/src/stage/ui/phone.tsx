import React from 'react';
import {Img, OffthreadVideo, staticFile, useCurrentFrame} from 'remotion';
import type {StageComponentProps} from '../../Stage';
import {C, Layer, clamp, pop} from '../info/shared';

const isVideo = (s: string) => /\.(mp4|mov|webm|m4v)$/i.test(s);

// props {src, at, tilt?, startFrom?}   src is relative to public/
export const Phone: React.FC<StageComponentProps> = (sp) => {
  const {props: p, cueFrame, fps, region} = sp;
  const f = useCurrentFrame();
  const at = p.at !== undefined ? cueFrame(p.at) : 0;
  const tilt: number = p.tilt ?? -5;
  const k = pop(f, at, fps, {damping: 15, stiffness: 110, mass: 1});
  // phone sized from the region: 9:19.5 screen + bezel
  const bez = 16;
  const ph = Math.min(region.h, (region.w * 0.86 * 19.5) / 9);
  const pw = ph * (9 / 19.5);
  const float = Math.sin((f / fps) * 1.6) * 9;
  const swayR = Math.sin((f / fps) * 1.1 + 1) * 0.9;

  return (
    <Layer sp={sp} center>
      <div style={{perspective: 1800}}>
        <div
          style={{
            position: 'relative',
            width: pw,
            height: ph,
            borderRadius: pw * 0.15,
            background: '#0a0b0e',
            border: '3px solid #3a3e48',
            boxSizing: 'border-box',
            padding: bez,
            boxShadow: '0 60px 120px rgba(4,5,8,0.6), 0 14px 30px rgba(4,5,8,0.45), inset 0 0 0 2px rgba(255,255,255,0.05)',
            opacity: clamp(k * 1.6),
            transform: `translateY(${(1 - k) * 150 + float}px) rotate(${tilt * k + swayR}deg) rotateY(${(1 - k) * 22}deg)`,
          }}
        >
          <div style={{position: 'relative', width: '100%', height: '100%', borderRadius: pw * 0.15 - bez + 4, overflow: 'hidden', background: C.ink}}>
            {p.src ? (
              isVideo(p.src) ? (
                <OffthreadVideo src={staticFile(p.src)} muted startFrom={p.startFrom ?? 0} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
              ) : (
                <Img src={staticFile(p.src)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
              )
            ) : null}
            <div style={{position: 'absolute', left: '50%', top: 16, width: pw * 0.27, height: pw * 0.075, borderRadius: 99, background: '#000', transform: 'translateX(-50%)'}} />
            <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(115deg, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0) 28%)', pointerEvents: 'none'}} />
          </div>
        </div>
      </div>
    </Layer>
  );
};
