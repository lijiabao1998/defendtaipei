import { tr } from '../../i18n';
import { POWER_OFF, WATER_OFF } from './timeline';
import type { StoryEvent } from './types';

const VOF = tr('📻 地下電台「自由之聲」', '📻 Underground radio: Voice of Freedom');

/** 第二幕 警報：戒嚴、斷電、斷水（第 1–5 天）。
 *  Played by the game at `at`. The IDs are the keys already stored in saves (`ut.ev`), so they must not change. */
export const ACT2: readonly StoryEvent[] = [
  {
    id: 'a',
    act: 2,
    at: 8 * 60 + 5,
    who: tr('📱 國家級警報', '📱 National emergency alert'),
    text: tr(
      '萬華、中正一帶實施戒嚴，民眾非必要請勿外出。夜間 20:00 後宵禁。',
      'Martial law is in effect in Wanhua and Zhongzheng. Avoid nonessential travel. Curfew begins at 20:00.',
    ),
    emits: [],
  },
  {
    id: 'b',
    act: 2,
    at: 12 * 60,
    who: tr('📻 北廣 AM765（北都廣播電台）', '📻 Beiguang AM765 (Beidu Radio)'),
    text: tr(
      '…佔領當局宣稱「水電維持正常供應」，但多處變電所已遭接管…',
      '...Occupation authorities claim water and power supplies remain normal, but several substations have been seized...',
    ),
    emits: [],
  },
  {
    id: 'c',
    act: 2,
    at: 1440 + 9 * 60,
    who: tr('💬 里長通訊群組', '💬 Neighborhood chief group chat'),
    text: tr(
      '各位鄰居：聽說電力公司員工被帶走了，大家趕快把水桶裝滿、手機充飽電！',
      'Neighbors: we heard the power company staff were taken away. Fill your buckets and charge your phones now!',
    ),
    emits: [],
  },
  {
    id: 'd',
    act: 2,
    at: 2 * 1440 + 14 * 60,
    who: tr('📱 電力公司簡訊', '📱 Power company text'),
    text: tr(
      '【停電通知】因「軍事管制」，萬華區即日起停止供電，復電時間未定。',
      '[Power outage notice] Due to military control, power to Wanhua is suspended immediately. Restoration time unknown.',
    ),
    emits: [],
  },
  {
    id: 'P',
    act: 2,
    at: POWER_OFF,
    who: tr('⚡ 斷電', '⚡ Blackout'),
    text: tr(
      '整條街一瞬間暗了下來。冰箱停了，裡面的食物撐不了多久。',
      'The whole street goes dark at once. The fridge stops. The food inside will not last long.',
    ),
    emits: [{ type: 'utility.off', utility: 'power' }],
  },
  {
    id: 'e',
    act: 2,
    at: 3 * 1440 + 10 * 60,
    who: tr('📻 收音機（電池）', '📻 Radio (battery powered)'),
    text: tr(
      '…自來水事業處人員已撤離，加壓站停擺，高樓層將最先停水…',
      '...Water department staff have evacuated. Pumping stations are down. Upper floors will lose water first...',
    ),
    emits: [],
  },
  {
    id: 'r1',
    act: 2,
    at: 1440 + 7 * 60,
    who: VOF,
    text: tr(
      '…這裡是自由之聲。國軍與志願者仍在新店溪南岸堅守，請萬華的鄉親保持冷靜、儲水、避開大馬路…',
      '...This is Voice of Freedom. ROC troops and volunteers are still holding the south bank of the Xindian River. People of Wanhua, stay calm, store water and avoid main roads...',
    ),
    emits: [],
  },
  {
    id: 'r2',
    act: 2,
    at: 2 * 1440 + 21 * 60,
    who: VOF,
    text: tr(
      '…停電了？別慌。收音機用電池還能撐。宵禁時佔領軍會帶手電筒巡邏，看到光束就躲進騎樓…',
      '...No power? Stay calm. A battery-powered radio still works. Occupation troops patrol with flashlights during curfew. If you see a beam, duck under an arcade...',
    ),
    emits: [],
  },
  {
    id: 'W',
    act: 2,
    at: WATER_OFF,
    who: tr('🚱 停水', '🚱 Water supply cut'),
    text: tr(
      '水龍頭只流出幾滴黃水就停了。從現在起，每一瓶水都很珍貴。',
      'A few drops of yellow water trickle from the tap, then nothing. From now on, every bottle matters.',
    ),
    emits: [{ type: 'utility.off', utility: 'water' }],
  },
];
