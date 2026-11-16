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
import {AbsoluteFill, Sequence, useVideoConfig, useCurrentFrame, OffthreadVideo, staticFile} from 'remotion';
import type {StageItem, StageComponentProps} from '../Stage';
import {ACCENT, personFromMatte} from '../Stage';
import type {PersonShape} from '../Stage';
import editData from '../../public/edit-data.json';
import {THREE_COMPONENTS} from './three';
import {INFO_COMPONENTS} from './info';
import {UI_COMPONENTS} from './ui';
import {LOOP_COMPONENTS} from '../loops';

const REG: Record<string, Record<string, React.FC<StageComponentProps>>> = {'3d': THREE_COMPONENTS, info: INFO_COMPONENTS, ui: UI_COMPONENTS, loop: LOOP_COMPONENTS};

const MATTE: string | undefined = (editData as {matte?: {src: string}}).matte?.src;

export type PlaygroundProps = {items: StageItem[]; background?: 'video' | 'dark' | 'light' | 'none'; videoFrom?: number};

// With background "video", items get the REAL silhouette of the speaker in
// that frame of cut.mp4 (raw framing, no camera), so behind-aware layouts can
// be checked here too. Background "none" = fully transparent canvas (no video,
// no matte, no fill) but the same live person data: stage_occlusion.py renders
// the item alone as a PNG with alpha and compares it to the silhouette.
const Host: React.FC<{it: StageItem; total: number; C: React.FC<StageComponentProps>; from: number; videoFrom: number; live: boolean}> = ({it, total, C, from, videoFrom, live}) => {
  const {fps, width, height} = useVideoConfig();
  const f = useCurrentFrame();
  const region = it.region ?? {x: 60, y: 150, w: 960, h: 760};
  // hull = union over the item (raw framing; the Stage opens the camera to 1.0× for items, so this matches)
  const hull = React.useMemo(() => {
    if (!live) return null;
    const rows = new Map<number, {y0: number; y1: number; x0: number; x1: number}>();
    for (let k = 0; k < total; k += 3) {
      const p = personFromMatte(videoFrom + from + k, region, width, height);
      p?.rows.forEach((r) => {
        const key = Math.round(r.y0);
        const a = rows.get(key);
        rows.set(key, a ? {y0: Math.min(a.y0, r.y0), y1: Math.max(a.y1, r.y1), x0: Math.min(a.x0, r.x0), x1: Math.max(a.x1, r.x1)} : {...r});
      });
    }
    const rs = [...rows.values()].sort((a, b) => a.y0 - b.y0);
    if (!rs.length) return null;
    const x = Math.min(...rs.map((r) => r.x0));
    const y = Math.min(...rs.map((r) => r.y0));
    const shape: PersonShape = {
      box: {x, y, w: Math.max(...rs.map((r) => r.x1)) - x, h: Math.max(...rs.map((r) => r.y1)) - y},
      rows: rs,
      hits: (q) => rs.some((r) => q.y < r.y1 && q.y + q.h > r.y0 && q.x < r.x1 && q.x + q.w > r.x0),
    };
    return shape;
  }, [live, total, videoFrom, from, region, width, height]);
  const now = live ? personFromMatte(videoFrom + from + f, region, width, height) : null;
  const person = now ? {...now, hull: hull ?? undefined} : null;
  return <C total={total} fps={fps} cueFrame={(at) => Math.round((at - it.start) * fps)} region={region} accent={ACCENT} props={it.props ?? {}} person={person} />;
};

export const StagePlayground: React.FC<PlaygroundProps> = ({items, background = 'video', videoFrom = 300}) => {
  const {fps} = useVideoConfig();
  return (
    <AbsoluteFill style={{background: background === 'none' ? 'transparent' : background === 'light' ? '#e9e6e1' : '#0b0d12'}}>
      {background === 'video' ? <AbsoluteFill><OffthreadVideo src={staticFile('cut.mp4')} startFrom={videoFrom} muted /></AbsoluteFill> : null}
      {[...items.filter((it) => (it.depth ?? 'front') === 'behind'), ...items.filter((it) => (it.depth ?? 'front') !== 'behind')].map((it, i, arr) => {
        const C = REG[it.kind]?.[it.component];
        if (!C) return null;
        const from = Math.round(it.start * fps);
        const total = Math.max(1, Math.round((it.end - it.start) * fps));
        return (
          <React.Fragment key={i}>
          {/* the speaker redrawn over the behind items, like the Stage does */}
          {background === 'video' && MATTE && (it.depth ?? 'front') !== 'behind' && i === arr.findIndex((x) => (x.depth ?? 'front') !== 'behind') ? (
            <AbsoluteFill><OffthreadVideo src={staticFile(MATTE)} transparent startFrom={videoFrom} muted /></AbsoluteFill>
          ) : null}
          <Sequence from={from} durationInFrames={total} layout="none">
            <Host it={it} total={total} C={C} from={from} videoFrom={videoFrom} live={background === 'video' || background === 'none'} />
          </Sequence>
          </React.Fragment>
        );
      })}
      {background === 'video' && MATTE && items.every((it) => (it.depth ?? 'front') === 'behind') ? (
        <AbsoluteFill><OffthreadVideo src={staticFile(MATTE)} transparent startFrom={videoFrom} muted /></AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};
