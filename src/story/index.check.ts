// Manual check: npx tsx src/story/index.check.ts  (not bundled; nothing imports it)
// A test-level alert.issue emits alert kind 'test' (short test tone), not the full siren.
import { on } from '../core/bus';
import {
  ALL_CLEAR_ID,
  createStoryRunner,
  loadStory,
  playStoryEffects,
  runStoryEvent,
  STORY_TIMELINE,
  STORY_PROLOGUE,
  STORY_LATE,
  STORY_ACTS,
  ENDINGS,
  EVAC_HELI_ID,
  EVAC_BOAT_ID,
  broadcastText,
  POWER_OFF,
  WATER_OFF,
  EV0,
  EV1,
} from './index';

let fails = 0;
const ok = (c: boolean, m: string) => (console.log(c ? '  ok  ' : '  FAIL', m), c || fails++);

const hourly = loadStory().events.find(e => e.id === 'act1_siren_test');
ok(
  !!hourly && hourly.emits.some(s => s.type === 'alert.issue' && s.level === 'test'),
  'act 1 hourly air-raid test is alert.issue level test',
);

const kinds: string[] = [];
const stop = on('alert', e => kinds.push(e ? e.kind : 'bare'));
const ran = runStoryEvent('act1_siren_test');
stop();
ok(ran?.id === 'act1_siren_test', 'act1_siren_test runs');
ok(
  kinds.length === 1 && kinds[0] === 'test',
  `test-level alert.issue emits kind 'test' (${kinds.join(',') || 'none'})`,
);

const clearKinds: string[] = [];
const stopClear = on('alert', e => clearKinds.push(e ? e.kind : 'bare'));
runStoryEvent(ALL_CLEAR_ID);
stopClear();
ok(
  clearKinds.length === 1 && clearKinds[0] === 'clear',
  `alert.clear still emits kind 'clear' (${clearKinds.join(',') || 'none'})`,
);

const alerts: string[] = [];
const stopRestored = on('alert', e => alerts.push(e?.kind ?? 'bare'));
const session = createStoryRunner();
session.runStoryEvent('act1_siren_test');
session.runStoryEvent('act1_siren_test');
const saved = JSON.parse(JSON.stringify(session.snapshot()));
const resumed = createStoryRunner(saved);
resumed.runStoryEvent('act1_siren_test');
ok(alerts.length === 1, 'event fires once across save and restore; restore has no effects');
const fresh = createStoryRunner();
fresh.runStoryEvent('act1_siren_test');
ok(alerts.length === 2, 'new session starts with independent progress');
ok(
  createStoryRunner(['not-an-event', 4, 'act1_siren_test', 'act1_siren_test']).snapshot().length === 1,
  'restore ignores unknown and duplicate IDs',
);
ok(!fresh.runStoryEvent('not-an-event'), 'unknown event cannot fire');
stopRestored();

// v24.42.1 acts 2 and 3 are the timeline the game plays. Its IDs are save keys (`ut.ev`) and its order decides what
// plays first when several events fall due in one frame, so both are pinned to the pre-v24.42.1 timeline.
const legacy: [string, number][] = [
  ['a', 485],
  ['b', 720],
  ['c', 1980],
  ['d', 3720],
  ['P', 4020],
  ['e', 4920],
  ['r1', 1860],
  ['r2', 4140],
  ['r3', 5100],
  ['AD', 5220],
  ['r4', 6960],
  ['r5', 9360],
  ['e0', 8400],
  ['e1', 9000],
  ['e2', 11160],
  ['W', 6180],
];
ok(
  JSON.stringify(STORY_TIMELINE.map(e => [e.id, e.at])) === JSON.stringify(legacy),
  'timeline keeps its save IDs, times and order',
);
ok(
  POWER_OFF === 4020 && WATER_OFF === 6180 && EV0 === 9000 && EV1 === 11160,
  'blackout, water cut and evacuation window times',
);
ok(
  STORY_TIMELINE.every(e => (e.act === 2 || e.act === 3) && e.who && e.text),
  'every timeline event is in act 2 or 3 and has a sender and a message',
);
const acts = loadStory().events.reduce((n, e) => ((n[e.act] = (n[e.act] || 0) + 1), n), {} as Record<number, number>);
ok(acts[2] > 0 && acts[3] > 0, `acts 2 and 3 have events (${JSON.stringify(acts)})`);
const seen: string[] = [];
const stops = [
  on('utility', e => seen.push('utility:' + e.utility)),
  on('airdrop', () => seen.push('airdrop')),
  on('slowdown', e => seen.push('slowdown:' + (e.reason ? 'reason' : ''))),
  on('alert', () => seen.push('alert')),
  on('broadcast', () => seen.push('broadcast')),
];
for (const e of STORY_TIMELINE) playStoryEffects(e);
stops.forEach(s => s());
ok(
  JSON.stringify(seen) === JSON.stringify(['utility:power', 'airdrop', 'slowdown:reason', 'utility:water']),
  `timeline effects: blackout, airdrop, evacuation slow-down, water cut (${seen.join(',')})`,
);

// v24.47 act 1 plays in the prologue, act 4 after the evacuation window, and the endings list matches the endings
ok(
  STORY_PROLOGUE.map(e => e.id).join() === 'act1_drill_news,act1_panic_buying,act1_siren_test' &&
    STORY_PROLOGUE.every((e, i) => e.sec > 3 && e.sec < 75 && (i === 0 || e.sec > STORY_PROLOGUE[i - 1].sec)),
  `act 1 in the prologue, in order, before its 75 s run out (${STORY_PROLOGUE.map(e => e.sec).join(',')})`,
);
ok(
  STORY_LATE.length >= 5 &&
    STORY_LATE.every(e => e.act === 4 && e.who && e.text && (e.at === undefined) !== (e.when === undefined)),
  `act 4 has ${STORY_LATE.length} events, each by time or by progress, with a sender`,
);
ok(
  STORY_LATE.filter(e => e.at !== undefined).every(e => e.at! > EV1),
  'act 4 by time comes after the evacuation window closes',
);
ok(
  ENDINGS.map(e => e.id).join() === [ALL_CLEAR_ID, EVAC_HELI_ID, EVAC_BOAT_ID].join() &&
    ENDINGS.every(e => loadStory().events.some(q => q.id === e.id && q.act === 4 && q.ending) && e.name && e.hint),
  'the endings list: all-clear, helicopter, boat, each an act-4 ending with a name and a hint',
);
ok(
  STORY_ACTS.length === 4 && STORY_ACTS.every(a => a.title && a.line),
  'four acts, each with a title and a line for its card',
);
ok(broadcastText('am765_all_clear').length > 10, 'the all-clear script can be quoted');

if (fails) throw new Error(`${fails} check(s) failed`);
export {};
