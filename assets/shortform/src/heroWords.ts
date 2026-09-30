/**
 * HERO WORDS — `captions.hero[]` in edit-data.json. A hero word is drawn BIG,
 * behind the speaker's head, by the Stage (ui component `heroWord`); the
 * regular caption renderers skip any cue it would duplicate.
 */
import editData from '../public/edit-data.json';

export type Hero = {
  text: string;
  start: number; // seconds on the cut timeline
  end: number;
  style?: 'impact' | 'serif' | 'outline';
  accent?: boolean;
  makeRoom?: boolean; // default true: the camera opens like for a stage item
};

export const HEROES: Hero[] = (editData as {captions?: {hero?: Hero[]}}).captions?.hero ?? [];

// "Está," → "esta", "5×" → "5", "US$" → "us"
const norm = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** True when a caption cue [startMs, endMs] is mostly (>50%) inside a hero window whose text shares a word with the cue. */
export function heroHides(startMs: number, endMs: number, words: string[]): boolean {
  if (!HEROES.length) return false;
  const dur = Math.max(1, endMs - startMs);
  const ws = new Set(words.map(norm).filter(Boolean));
  return HEROES.some((h) => {
    const ov = Math.min(endMs, h.end * 1000) - Math.max(startMs, h.start * 1000);
    return ov > 0.5 * dur && h.text.split(/\s+/).map(norm).some((t) => t && ws.has(t));
  });
}
