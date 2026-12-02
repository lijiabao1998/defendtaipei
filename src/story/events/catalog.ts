import { tr } from '../../i18n';
import { ACT1 } from './act1';
import { ACT2 } from './act2';
import { ACT3 } from './act3';
import { ACT4 } from './act4';
import type { StoryEvent } from './types';

/** Four-act outline. Acts 2 and 3 are the occupation timeline the game plays; act 1 and act 4 are manual (debug). */
export const STORY_ACTS = [
  { act: 1, title: tr('前兆', 'Warning Signs') },
  { act: 2, title: tr('警報', 'Alarm') },
  { act: 3, title: tr('圍城', 'Under Siege') },
  { act: 4, title: tr('結局', 'Endings') },
] as const;

export const STORY_EVENTS: readonly StoryEvent[] = [...ACT1, ...ACT2, ...ACT3, ...ACT4];

/** v24.42.1 the events the game plays by time, in the order it checks them each frame. This is the order of the
 *  timeline as it was written in core/main.ts before v24.42.1; when several become due in the same frame (a jump in
 *  time, a long fast-forward) they play in this order, so it is kept rather than sorted by time. */
const TIMELINE_ORDER = ['a', 'b', 'c', 'd', 'P', 'e', 'r1', 'r2', 'r3', 'AD', 'r4', 'r5', 'e0', 'e1', 'e2', 'W'];
export const STORY_TIMELINE: readonly (StoryEvent & { at: number; who: string })[] = TIMELINE_ORDER.map(id => {
  const ev = [...ACT2, ...ACT3].find(e => e.id === id);
  if (!ev || ev.at === undefined || ev.who === undefined) throw new Error(`story: timeline event ${id} is missing`);
  return ev as StoryEvent & { at: number; who: string };
});
