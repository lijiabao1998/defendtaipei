// v24.42.1 fixed times of the occupation timeline, in game minutes since day 1 00:00.
// The game uses them outside the story too (food spoiling after the blackout, the evacuation zone and its HUD timer).
const DAY = 1440;
/** 第 3 天 19:00 斷電 */
export const POWER_OFF = 2 * DAY + 19 * 60;
/** 第 5 天 07:00 斷水 */
export const WATER_OFF = 4 * DAY + 7 * 60;
/** 第 7 天 06:00 撤離窗口開啟 */
export const EV0 = 6 * DAY + 6 * 60;
/** 第 8 天 18:00 撤離窗口關閉 */
export const EV1 = 7 * DAY + 18 * 60;
