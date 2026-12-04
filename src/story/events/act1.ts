import { tr } from '../../i18n';
import type { StoryEvent } from './types';

/** 第一幕 前兆：演習新聞、搶購、防空警報測試。
 *  v24.47 played by the game during the morning-commute prologue, at `sec` seconds in (between the prologue's own
 *  phone pushes at 3, 12, 24 and 38 s), until the attack. A player who reaches the destination quickly, or skips the
 *  intro, misses the rest. Still fireable by hand with `?storydebug=1`. */
export const ACT1: readonly StoryEvent[] = [
  {
    id: 'act1_drill_news',
    act: 1,
    sec: 16,
    text: tr(
      '收音機傳來消息：解放軍今天又在台灣周邊展開演習。',
      'The radio reports another round of PLA exercises around Taiwan today.',
    ),
    emits: [{ type: 'broadcast.play', id: 'am765_drill_01' }],
  },
  {
    id: 'act1_panic_buying',
    act: 1,
    sec: 30,
    who: tr('💬 巷口鄰居群組', '💬 Neighbours group chat'),
    text: tr(
      '超市門口排到騎樓外面了，泡麵和瓶裝水的架子空了一半。要買的快去！',
      'The supermarket queue is out past the arcade. Half the shelves of instant noodles and bottled water are already empty. Go now if you need anything!',
    ),
    emits: [],
  },
  {
    id: 'act1_siren_test',
    act: 1,
    sec: 46,
    text: tr(
      '防空警報測試的短音響了一聲，路人只是抬頭看了一眼。',
      'The short tone of an air-raid siren test sounds once. Passersby barely glance up.',
    ),
    emits: [{ type: 'alert.issue', level: 'test' }],
  },
];
