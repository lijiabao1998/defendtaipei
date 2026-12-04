import { tr } from '../../i18n';
import type { StoryEvent } from './types';

const VOF = tr('📻 地下電台「自由之聲」', '📻 Underground radio: Voice of Freedom');
const ROCR = tr('📻 國軍無線電', '📻 ROC military radio');
const DAY = 1440;

/** 第四幕結局：解除警報。 */
export const ALL_CLEAR_ID = 'ending_all_clear';
/** v24.47 the two evacuation endings (helicopter from the riverside zone, the contact's boat) */
export const EVAC_HELI_ID = 'ending_evac_heli';
export const EVAC_BOAT_ID = 'ending_evac_boat';

/** 第四幕 反攻 (v24.47): after the evacuation window, for the ones who stayed. Played by the game, by time (`at`) or
 *  once the player has got far enough (`when`), and the endings, played by the ending itself. */
export const ACT4: readonly StoryEvent[] = [
  {
    id: 'act4_stay',
    act: 4,
    at: 8 * DAY + 6 * 60,
    who: VOF,
    text: tr(
      '第九天清晨。直升機都走了，留下來的人，現在就是萬華。國軍主力還在新店溪南岸，他們在等城裡的人先把佔領軍的據點一個一個拔掉。',
      'Dawn on day nine. The helicopters are gone. The ones who stayed are Wanhua now. The ROC main force is still on the south bank of the Xindian River, waiting for the people inside the city to pull the occupation’s outposts out one by one.',
    ),
    emits: [{ type: 'time.slow', reason: tr('第四幕', 'Act four') }],
  },
  {
    id: 'act4_five',
    act: 4,
    when: { sectors: 5 },
    who: VOF,
    text: tr(
      '萬華已經有五個街區回到街坊手裡。佔領軍開始把巡邏收回大路上——巷子是我們的了。',
      'Five areas of Wanhua are back in the neighbours’ hands. The occupation is pulling its patrols back to the main roads. The alleys are ours now.',
    ),
    emits: [],
  },
  {
    id: 'act4_ten',
    act: 4,
    when: { sectors: 10 },
    who: ROCR,
    text: tr(
      '南岸收到：萬華已經拿回十個街區。裝甲部隊正在準備渡河，再拔掉幾個據點，我們就進城。',
      'South bank copies: ten areas of Wanhua taken back. The armour is getting ready to cross the river. Pull out a few more outposts and we come in.',
    ),
    emits: [],
  },
  {
    id: 'act4_posts',
    act: 4,
    when: { posts: 4 },
    who: VOF,
    text: tr(
      '大巨蛋的人回家了，指揮所的天線倒了，松菸的倉庫空了，101 的雷達停了。信義那邊的佔領軍沒了眼睛、沒了耳朵。',
      'The people held in the Dome have gone home, the command post’s mast is down, the Songshan depot is empty and the radar on 101 has stopped. The occupation in Xinyi has lost its eyes and its ears.',
    ),
    emits: [],
  },
  {
    id: 'act4_day12',
    act: 4,
    at: 11 * DAY + 8 * 60,
    who: VOF,
    text: tr(
      '第十二天。海上的補給線開始有船靠岸，外面的世界正在看萬華。每一面插回窗口的旗子，都有人拍下來傳出去。',
      'Day twelve. Supply ships have started to come in by sea, and the world outside is watching Wanhua. Every flag put back in a window is photographed and sent out.',
    ),
    emits: [],
  },
  {
    id: 'act4_day16',
    act: 4,
    at: 15 * DAY + 8 * 60,
    who: VOF,
    text: tr(
      '兩個禮拜了。佔領軍的補給也開始吃緊，他們的兵比你還累、還怕。撐下去，一區一區拿回來。',
      'Two weeks. The occupation’s supplies are running short too. Their soldiers are more tired than you, and more afraid. Hold on, and take it back one area at a time.',
    ),
    emits: [],
  },
  {
    id: 'act4_day20',
    act: 4,
    at: 19 * DAY + 8 * 60,
    who: VOF,
    text: tr(
      '第二十天。自由之聲還在，因為你們還在。南岸的人每天都在問：萬華還好嗎？',
      'Day twenty. Voice of Freedom is still on the air because you are still here. Every day the south bank asks: is Wanhua all right?',
    ),
    emits: [],
  },
  {
    id: ALL_CLEAR_ID,
    act: 4,
    ending: true,
    text: tr(
      '長長一聲警報響過，這次是解除警報。街上的人慢慢走出地下室。',
      'One long siren sounds. This time, it is the all-clear. People slowly emerge from their basements.',
    ),
    emits: [{ type: 'alert.clear' }, { type: 'broadcast.play', id: 'am765_all_clear' }],
  },
  {
    id: EVAC_HELI_ID,
    act: 4,
    ending: true,
    text: tr(
      '直升機離地的時候，你從艙門往下看：河堤、屋頂、還在冒煙的巷子。萬華越來越小。',
      'As the helicopter lifts off you look down from the door: the levee, the roofs, the alleys still smoking. Wanhua grows smaller and smaller.',
    ),
    emits: [],
  },
  {
    id: EVAC_BOAT_ID,
    act: 4,
    ending: true,
    text: tr(
      '小艇關掉引擎順著淡水河漂出去。聯絡人一句話也沒說，只是一直看著岸上的燈。',
      'The boat cuts its engine and drifts out down the Tamsui River. The contact says nothing at all, only keeps watching the lights on the shore.',
    ),
    emits: [],
  },
];

/** v24.47 the endings a player can reach, in the order the endings list shows them, with a hint for the ones not yet
 *  reached */
export const ENDINGS: readonly { id: string; name: string; hint: string }[] = [
  {
    id: ALL_CLEAR_ID,
    name: tr('奪回萬華', 'Wanhua Reclaimed'),
    hint: tr(
      '把萬華十五個街區全部拿回來，等國軍開進來。',
      'Take back all fifteen areas of Wanhua and wait for the ROC to roll in.',
    ),
  },
  {
    id: EVAC_HELI_ID,
    name: tr('直升機撤離', 'Out by Helicopter'),
    hint: tr(
      '第 7 天早上到第 8 天傍晚，河濱撤離區有直升機。',
      'From the morning of day 7 to the evening of day 8, helicopters wait at the riverside zone.',
    ),
  },
  {
    id: EVAC_BOAT_ID,
    name: tr('小艇出海', 'Out by Boat'),
    hint: tr(
      '有人說河堤下藏著一艘小艇。先弄清楚誰能相信。',
      'They say a boat is hidden below the levee. First find out who can be trusted.',
    ),
  },
];
