/**
 * StagePlayground — renders stage items in isolation, over a still of the
 * speaker or a neutral backdrop, so a component can be built and checked
 * without touching edit-data.json:
 *
 *   npx remotion still StagePlayground out.png --frame=40 --gl=angle \
 *     --props='{"items":[{"kind":"3d","component":"bars","start":0,"end":4,"props":{…}}]}'
 *
 * Item times are seconds on the playground clock (it starts at 0).
 */
import React from 'react';
import {AbsoluteFill, Sequence, useVideoConfig, OffthreadVideo, staticFile} from 'remotion';
import type {StageItem, StageComponentProps} from '../Stage';
import {ACCENT} from '../Stage';
import {THREE_COMPONENTS} from './three';
import {INFO_COMPONENTS} from './info';
import {UI_COMPONENTS} from './ui';

const REG: Record<string, Record<string, React.FC<StageComponentProps>>> = {'3d': THREE_COMPONENTS, info: INFO_COMPONENTS, ui: UI_COMPONENTS};

export type PlaygroundProps = {items: StageItem[]; background?: 'video' | 'dark' | 'light'; videoFrom?: number};

export const StagePlayground: React.FC<PlaygroundProps> = ({items, background = 'video', videoFrom = 300}) => {
  const {fps} = useVideoConfig();
  return (
    <AbsoluteFill style={{background: background === 'light' ? '#e9e6e1' : '#0b0d12'}}>
      {background === 'video' ? <OffthreadVideo src={staticFile('cut.mp4')} startFrom={videoFrom} muted /> : null}
      {items.map((it, i) => {
        const C = REG[it.kind]?.[it.component];
        if (!C) return null;
        const from = Math.round(it.start * fps);
        const total = Math.max(1, Math.round((it.end - it.start) * fps));
        return (
          <Sequence key={i} from={from} durationInFrames={total} layout="none">
            <C total={total} fps={fps} cueFrame={(at) => Math.round((at - it.start) * fps)} region={it.region ?? {x: 60, y: 150, w: 960, h: 760}} accent={ACCENT} props={it.props ?? {}} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
