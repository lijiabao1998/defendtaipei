import { tr } from '../../i18n';
import { EV0, EV1 } from './timeline';
import type { StoryEvent } from './types';

const VOF = tr('📻 地下電台「自由之聲」', '📻 Underground radio: Voice of Freedom');

/** 第三幕 圍城：空投、地下電台、撤離窗口（第 4–8 天）。
 *  Played by the game at `at`. The IDs are the keys already stored in saves (`ut.ev`), so they must not change. */
export const ACT3: readonly StoryEvent[] = [
  {
    id: 'r3',
    act: 3,
    at: 3 * 1440 + 13 * 60,
    who: VOF,
    text: tr(
      '…注意！今天 15:00 前後會有一批物資空投到萬華，紅色煙霧就是信號。佔領軍也會去搶，動作要快！',
      '...Attention! Supplies will be airdropped into Wanhua around 15:00 today. Look for red smoke. Occupation troops will try to seize them too. Move fast!',
    ),
    emits: [],
  },
  {
    id: 'AD',
    act: 3,
    at: 3 * 1440 + 15 * 60,
    who: tr('🪂 空投', '🪂 Airdrop'),
    text: tr(
      '遠處升起一道紅色煙霧——物資箱落地了！佔領軍的巡邏隊正往那邊移動。',
      'Red smoke rises in the distance. The supply crate has landed! Occupation patrols are heading toward it.',
    ),
    emits: [{ type: 'airdrop.drop' }],
  },
  {
    id: 'r4',
    act: 3,
    at: 4 * 1440 + 20 * 60,
    who: VOF,
    text: tr(
      '…停水第一天。把水桶、臉盆放到頂樓或戶外，下雨就能接水。雨水記得煮過再喝…',
      '...First day without running water. Put buckets and basins on rooftops or outside to catch rain. Remember to boil rainwater before drinking...',
    ),
    emits: [],
  },
  {
    id: 'r5',
    act: 3,
    at: 6 * 1440 + 12 * 60,
    who: VOF,
    text: tr(
      '…西門町一帶已有三個街區被奪回！每一區的勝利，都讓他們更害怕…',
      '...Three districts around Ximending have been reclaimed! Every victory makes them more afraid...',
    ),
    emits: [],
  },
  {
    id: 'e0',
    act: 3,
    at: 5 * 1440 + 20 * 60,
    who: VOF,
    text: tr(
      '…有消息說，盟軍正在河濱準備一條撤離通道。明早請守在收音機旁…',
      '...Reports say allied forces are preparing an evacuation route by the river. Stay by your radio tomorrow morning...',
    ),
    emits: [],
  },
  {
    id: 'e1',
    act: 3,
    at: EV0,
    who: VOF,
    text: tr(
      '撤離窗口開啟！西側河濱撤離區（綠色 H、紅色信號彈）將有直升機接應，時限至第 8 天 18:00。想留下來奪回家園的人，我們也與你同在。',
      'The evacuation window is open! Helicopters will pick you up at the western riverside extraction zone, marked by a green H and red flare. Open until Day 8, 18:00. To those staying to reclaim their homes: we stand with you too.',
    ),
    emits: [{ type: 'time.slow', reason: tr('撤離廣播', 'Evacuation broadcast') }],
  },
  {
    id: 'e2',
    act: 3,
    at: EV1,
    who: VOF,
    text: tr(
      '撤離窗口已關閉。留下來的人——台北靠你們奪回。',
      'The evacuation window has closed. To everyone still here: reclaiming Taipei is in your hands.',
    ),
    emits: [],
  },
];
