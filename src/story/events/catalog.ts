import { tr } from '../../i18n';
import { ACT1 } from './act1';
import { ACT2 } from './act2';
import { ACT3 } from './act3';
import { ACT4 } from './act4';
import type { StoryEvent } from './types';

/** Four-act outline. v24.47: all four are played by the game — act 1 during the prologue, acts 2 and 3 by time, act 4
 *  by time and by progress, and its endings by the ending itself. `line` is the subtitle of the act's title card. */
export const STORY_ACTS = [
  { act: 1, title: tr('前兆', 'Warning Signs'), line: tr('一個普通的早晨。', 'An ordinary morning.') },
  { act: 2, title: tr('警報', 'Alarm'), line: tr('戒嚴的第一天。', 'The first day of martial law.') },
  {
    act: 3,
    title: tr('圍城', 'Under Siege'),
    line: tr('沒有電，沒有水，城被圍住了。', 'No power, no water. The city is surrounded.'),
  },
  {
    act: 4,
    title: tr('反攻', 'Counteroffensive'),
    line: tr('留下來的人，把萬華拿回來。', 'The ones who stayed take Wanhua back.'),
  },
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

/** v24.47 act 1, in the order the prologue plays it */
export const STORY_PROLOGUE: readonly (StoryEvent & { sec: number })[] = ACT1.filter(
  (e): e is StoryEvent & { sec: number } => e.sec !== undefined,
)
  .slice()
  .sort((a, b) => a.sec - b.sec);

/** v24.47 act 4 apart from its endings: the game checks these every frame after the timeline, in this order */
export const STORY_LATE: readonly (StoryEvent & { who: string })[] = ACT4.filter(
  (e): e is StoryEvent & { who: string } => !e.ending && e.who !== undefined,
);
