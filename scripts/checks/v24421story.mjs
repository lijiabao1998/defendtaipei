// v24.42.1 the occupation timeline is story data (acts 2 and 3 in src/story/events) instead of an inline list in
// core/main.ts. This runs the real game and jumps the clock past each event with an effect:
// - before the blackout the power and water are on
// - day 3 19:00 the blackout (power off, the ⚡ message on the phone)
// - day 4 15:00 the airdrop (a supply crate appears)
// - day 5 07:00 the water cut
// - day 7 06:00 the evacuation window opens (its broadcast is in the radio log); day 8 18:00 it closes
// Every event is recorded once in the save keys (UT.ev) it always used. No page errors.
// argv: [url] (default: vite preview)
import { launch, preview, gameUrl, pickRole, shot } from '../lib.mjs';
const srv = process.argv[2] || process.env.URL ? null : await preview(4243);
const base = gameUrl(process.argv[2] || srv?.url);
const b = await launch();
const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
const failed = [];
const check = (ok, what) => {
  console.log(ok ? '  ok  ' : '  FAIL', what);
  if (!ok) failed.push(what);
};
try {
  await page.goto(base);
  await pickRole(page, { g: 'f' });
  // jump the clock to just after `m`, let the game run a few frames, and report what the timeline did
  const at = m =>
    page.evaluate(m => {
      const g = window.__game;
      g.setMin(m + 1);
      g.sim(5);
      return {
        power: g.UT.power,
        water: g.UT.water,
        ev: Object.keys(g.UT.ev),
        phone: document.getElementById('phone')?.innerText || '',
        airdrop: g.conts.some(c => c.id === 'airdrop'),
        evacOpen: g.evacOpen(),
        radio: g
          .radio()
          .log.map(r => r[2])
          .join('\n'),
      };
    }, m);
  const s0 = await page.evaluate(() => ({ power: window.__game.UT.power, water: window.__game.UT.water }));
  check(s0.power && s0.water, 'power and water are on at the start');

  const p = await at(4020); // POWER_OFF
  check(!p.power && p.water, 'day 3 19:00: blackout, water still on');
  check(/斷電|Blackout/.test(p.phone), `blackout message on the phone (${p.phone.slice(0, 40).replace(/\n/g, ' ')})`);
  check(
    ['a', 'b', 'c', 'd', 'P', 'r1'].every(id => p.ev.includes(id)),
    'earlier events recorded with their save keys',
  );
  // r2 (Voice of Freedom on the blackout) is day 3 21:00, two hours after it; e is day 4 10:00
  check(!p.ev.includes('r2') && !p.ev.includes('e'), 'later events have not played yet');
  await page.screenshot({ path: shot('v24421-blackout.png') });

  const ad = await at(5220); // airdrop
  check(ad.ev.includes('AD') && ad.airdrop, 'day 4 15:00: the airdrop crate is there');

  const w = await at(6180); // WATER_OFF
  check(!w.water && w.ev.includes('W'), 'day 5 07:00: water cut');

  const e1 = await at(9000); // EV0
  check(e1.evacOpen && e1.ev.includes('e1'), 'day 7 06:00: the evacuation window opens');
  check(/撤離窗口開啟|evacuation window is open/.test(e1.radio), 'its broadcast is in the radio log');
  await page.screenshot({ path: shot('v24421-evac-open.png') });

  const e2 = await at(11160); // EV1
  check(!e2.evacOpen && e2.ev.includes('e2'), 'day 8 18:00: the window closes');
  const keys = ['a', 'b', 'c', 'd', 'P', 'e', 'r1', 'r2', 'r3', 'AD', 'r4', 'r5', 'e0', 'e1', 'e2', 'W'];
  check(
    keys.every(k => e2.ev.includes(k)),
    `all 16 timeline events recorded (${e2.ev.filter(k => keys.includes(k)).length})`,
  );
  check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
} finally {
  await b.close();
  srv?.stop();
}
if (failed.length) {
  console.log('FAILED:', failed.join('; '));
  process.exit(1);
}
console.log('v24.42.1 story timeline: all checks passed');
