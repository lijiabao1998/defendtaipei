// v24.47 劇情補完: all four acts are played by the game, and the endings are kept.
// - act 1 (前兆) plays in the morning-commute prologue: its title card, the AM765 drill report on the radio, the
//   neighbours' chat about the queues, the siren test's short tone — all before the attack's real siren
// - acts 2, 3 and 4 open with a title card when their first event comes due (day 1 08:05, day 4 13:00, day 9 06:00)
// - act 4: by time (day 9, 12, 16) and by progress (5 and 10 areas taken back, all four landmark posts)
// - a save from before v24.47, continued past those points, gets them marked without a flood of messages; act 4's
//   card waits for its next timed event
// - the endings: taking back all of 萬華 plays the all-clear (its long tone, AM765 quoted on the screen); the
//   helicopter and the boat each quote their own narration; every ending screen says how many of the three you have
// - the title menu's 結局 lists the three, reached ones with their day, the rest with a hint; kept across games
// - no page or shader errors
// argv: [url] (default: vite preview)
import { launch, preview, pickRole, gameUrl, shot } from '../lib.mjs';
const srv = process.argv[2] || process.env.URL ? null : await preview(4248);
const url = gameUrl(process.argv[2] || srv?.url);
const b = await launch();
const failed = [];
const errs = [];
const check = (ok, what) => {
  console.log(ok ? '  ok  ' : '  FAIL', what);
  if (!ok) failed.push(what);
};
const watch = p => {
  p.on('pageerror', e => /Pointer Lock/.test(String(e)) || errs.push(String(e)));
  p.on('console', m => {
    if (m.type() === 'error' && /shader|webglprogram/i.test(m.text())) errs.push(m.text().slice(0, 300));
  });
};
const DAY = 1440;
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
// Each act card, watched from inside the page (right after a game starts, a test browser can take seconds to answer one
// query, longer than a card stays up): how far it faded in, and whether anything was over the middle of its title.
await ctx.addInitScript(() => {
  const rec = (window.__cardRec = {});
  addEventListener('DOMContentLoaded', () =>
    new MutationObserver(ms => {
      for (const m of ms)
        for (const el of m.addedNodes) {
          if (el.id !== 'act-card') continue;
          const r = (rec[el.dataset.act] = { max: 0, top: false, gone: false });
          const tick = () => {
            if (!el.isConnected) return void (r.gone = true);
            const op = +getComputedStyle(el).opacity;
            r.max = Math.max(r.max, op);
            if (op > 0.95 && !r.top) {
              const t = el.children[1].getBoundingClientRect();
              el.style.pointerEvents = 'auto';
              r.top = el.contains(document.elementFromPoint(t.left + t.width / 2, t.top + t.height / 2));
              el.style.pointerEvents = 'none';
            }
            setTimeout(tick, 100);
          };
          tick();
        }
    }).observe(document.body, { childList: true }),
  );
});
const p = await ctx.newPage();
watch(p);
await p.goto(url);
const story = () => p.evaluate(() => window.__game.story());
/** wait until f(state) holds, sampling the phone card meanwhile; returns the last state and the phone texts seen */
async function until(f, ms, phones = new Set()) {
  const t0 = Date.now();
  let s;
  while (Date.now() - t0 < ms) {
    s = await story();
    const ph = await p.evaluate(() => document.getElementById('phone')?.textContent || '');
    if (ph) phones.add(ph);
    if (f(s)) return { s, ok: true, phones };
    await p.waitForTimeout(400);
  }
  return { s, ok: false, phones };
}
/** the act card n comes up, faded all the way in, with nothing over its title; a screenshot while it is up */
const cardShot = async (n, name) => {
  const up = await p
    .waitForFunction(n => window.__cardRec?.[n], n, { timeout: 20000, polling: 200 })
    .then(
      () => true,
      () => false,
    );
  if (!up) return false;
  await p
    .waitForFunction(n => window.__cardRec[n].top, n, { timeout: 20000, polling: 100 })
    .then(() => p.screenshot({ path: shot(name), timeout: 120000 }))
    .catch(() => {});
  await p.waitForFunction(n => window.__cardRec[n].gone, n, { timeout: 30000, polling: 200 }).catch(() => {});
  const r = await p.evaluate(n => window.__cardRec[n], n);
  console.log(`   act ${n} card:`, JSON.stringify(r));
  return r.max > 0.95 && r.top;
};

// ---- act 1: the prologue (the player stands still, so it runs its full 75 s before the attack)
// The prologue's clock adds each frame's time, at most 50 ms a frame, and a test browser can draw only a few frames a
// second: the check moves the clock to just before each moment and lets the game's own frames play what comes due.
const proTo = (stage, t) =>
  p.evaluate(
    ([stage, t]) => {
      const P = window.__game.PRO;
      if (P.on && P.stage === stage && P.t < t) P.t = t;
    },
    [stage, t],
  );
await pickRole(p, { g: 'f', skipIntro: false });
await proTo(1, 4.3);
check(await cardShot(1, 'v2447-act1.png'), 'act 1: its title card in the prologue (前兆)');
const phones = new Set();
let a1;
for (const [t, id] of [
  [15.9, 'act1_drill_news'],
  [25, 'act1_drill_news'],
  [29.9, 'act1_panic_buying'],
  [45.9, 'act1_siren_test'],
]) {
  await proTo(1, t);
  a1 = await until(s => s.trace.includes(id), 30000, phones);
  if (!a1.ok) break;
  await p.waitForTimeout(2500);
}
check(a1.ok, 'act 1: all three of its events play in the prologue');
const tr1 = a1.s.trace;
const at = id => tr1.indexOf(id);
check(
  at('act1_drill_news') >= 0 &&
    at('act1_drill_news') < at('act1_panic_buying') &&
    at('act1_panic_buying') < at('act1_siren_test'),
  `act 1 in order: the drill report, the queues, the siren test (${tr1.filter(x => /^act1/.test(x)).join(', ')})`,
);
check(
  tr1.indexOf('alert:test') > at('act1_siren_test') && !tr1.slice(0, tr1.indexOf('alert:test')).includes('alert:alert'),
  `the siren test's short tone sounds before any real siren (${tr1.filter(x => /^alert/.test(x)).join(', ')})`,
);
const rlog = await p.evaluate(() => window.__game.radioLogHtml());
check(/AM765/.test(rlog) && /演習|exercise|drill/i.test(rlog), 'the AM765 drill report is in the radio log');
check(
  [...phones].some(t => /超市門口排到騎樓外面/.test(t)),
  `the neighbours' chat about the queues shows on the phone (${[...phones].length} cards seen)`,
);
await proTo(1, 74.9);
const atk = await until(s => s.trace.includes('alert:alert'), 30000);
check(
  atk.ok && atk.s.trace.indexOf('alert:alert') > atk.s.trace.indexOf('alert:test'),
  'then the attack: the real siren',
);
await p.waitForTimeout(2000);
await proTo(2, 15.9);
await p.waitForFunction(() => !document.getElementById('skipbtn'), null, { timeout: 60000 });
check(true, 'the prologue ends');

// ---- act 2 at day 1 08:05 (martial law), act 3 at day 4 13:00 (the airdrop warning), act 4 at day 9 06:00
await p.evaluate(() => window.__game.setMin(8 * 60 + 4));
check(await cardShot(2, 'v2447-act2.png'), 'act 2: its title card with martial law (警報)');
await p.waitForTimeout(6500);
await p.evaluate(m => window.__game.setMin(m), 3 * DAY + 13 * 60);
check(await cardShot(3, 'v2447-act3.png'), 'act 3: its title card with the airdrop warning (圍城)');
await p.waitForTimeout(6500);
await p.evaluate(m => window.__game.setMin(m), 8 * DAY + 6 * 60);
check(await cardShot(4, 'v2447-act4.png'), 'act 4: its title card on day 9 (反攻)');
let s = await story();
check(s.trace.includes('act4_stay'), 'act 4, day 9 06:00: Voice of Freedom speaks to the ones who stayed');
check(
  s.ev.includes('act_1') && s.ev.includes('act_2') && s.ev.includes('act_3') && s.ev.includes('act_4'),
  'all four cards are in the save',
);

// ---- act 4 by progress and by time
await p.waitForTimeout(6500);
await p.evaluate(() => window.__game.liberate(5));
check((await until(s => s.trace.includes('act4_five'), 8000)).ok, 'five areas taken back: Voice of Freedom says so');
await p.evaluate(() => window.__game.liberate(10));
check((await until(s => s.trace.includes('act4_ten'), 8000)).ok, 'ten: the ROC radio says the armour gets ready');
await p.evaluate(m => window.__game.setMin(m), 11 * DAY + 8 * 60);
check((await until(s => s.trace.includes('act4_day12'), 8000)).ok, 'day 12 08:00: the ships and the world outside');
for (const P of await p.evaluate(() => window.__game.lmkPosts()))
  await p.evaluate(id => window.__game.postWipe(id), P.id);
const pr = await until(s => s.trace.includes('act4_posts'), 15000);
check(pr.ok, `all four landmark posts taken back: Voice of Freedom tells of it (${pr.s.posts} posts)`);
check(!pr.s.trace.some(x => /^~/.test(x)), 'everything in this game played as it came due (nothing only marked)');

// ---- a save from before v24.47: its act-4 events and the act-4 card unset, continued at day 12
// (taken out of the stored save with the game page gone: the running game would play them again on its next frame,
// and it saves once more as the page unloads)
const OLD = ['act4_stay', 'act4_five', 'act4_ten', 'act4_day12', 'act4_posts', 'act_4'];
await p.evaluate(() => window.__game.save());
await p.goto(new URL('manifest.webmanifest', url).href);
const edited = await p.evaluate(OLD => {
  const sv = JSON.parse(localStorage.getItem('defendtaipei-save-v1') || 'null');
  if (!sv?.ut?.ev) return null;
  const had = OLD.filter(k => sv.ut.ev[k]);
  for (const k of OLD) delete sv.ut.ev[k];
  localStorage.setItem('defendtaipei-save-v1', JSON.stringify(sv));
  return { had, left: Object.keys(sv.ut.ev).length };
}, OLD);
check(
  edited?.had.length === OLD.length && edited.left > 10,
  `the stored save made old: ${edited?.had.length} act-4 keys taken out, ${edited?.left} others kept`,
);
await p.goto(url);
await p.waitForSelector('button[data-a="cont"]', { state: 'visible', timeout: 600000 });
await p.click('button[data-a="cont"]');
await p.waitForFunction(() => window.__game?.started() && !document.getElementById('entry-loading'), null, {
  timeout: 120000,
});
await p.waitForTimeout(5000);
s = await story();
console.log('   continued:', JSON.stringify(s.trace), 'areas', s.lib, 'posts', s.posts);
// (the test hook's `liberate` marks soldiers dead but writes no garrison record for the outer areas, so a reload counts
// fewer areas taken back than before: only what is due at loading time is expected)
const due = [
  'act4_stay',
  'act4_day12',
  ...(s.lib >= 5 ? ['act4_five'] : []),
  ...(s.lib >= 10 ? ['act4_ten'] : []),
  ...(s.posts >= 4 ? ['act4_posts'] : []),
];
check(
  due.length >= 4 &&
    due.every(k => s.ev.includes(k) && s.trace.includes('~' + k)) &&
    !s.trace.some(x => /^act4_/.test(x)),
  `continued: the act-4 events already due are marked, not played (${due.join(', ')})`,
);
check(!s.ev.includes('act_4') && s.card === null, 'continued: no act card on loading');
await p.evaluate(m => window.__game.setMin(m), 15 * DAY + 8 * 60);
check(await cardShot(4, 'v2447-act4-late.png'), 'day 16: the old save gets the act-4 card with its next event');
check((await story()).trace.includes('act4_day16'), 'day 16 08:00: two weeks, Voice of Freedom');

// ---- the ending: all of 萬華 taken back
await p.waitForTimeout(6500);
await p.evaluate(() => window.__game.liberate(15));
await p.waitForSelector('#evacend.win', { timeout: 60000 });
await p.waitForTimeout(1800);
await p.screenshot({ path: shot('v2447-end-liberation.png'), timeout: 120000 });
const lib = await p.evaluate(() => ({
  t: document.getElementById('evacend').innerText,
  aclear: !!document.querySelector('#evacend .aclear'),
  endn: document.querySelector('#evacend .endn')?.textContent,
  rec: window.__game.endings(),
  trace: window.__game.story().trace,
}));
console.log('   liberation:', JSON.stringify({ endn: lib.endn, rec: lib.rec }));
check(
  lib.trace.includes('ending_all_clear') && lib.trace.includes('alert:clear'),
  'the all-clear plays: its long tone',
);
check(lib.aclear && /解除警報|all-clear/i.test(lib.t), 'the ending screen quotes AM765’s all-clear');
check(/1 \/ 3/.test(lib.endn || ''), `the ending screen: endings reached 1 / 3 (${lib.endn})`);
check(lib.rec.ending_all_clear?.day === 16, 'kept: 奪回萬華 on day 16');

// ---- the title menu's 結局
const endingsPanel = async name => {
  await p.reload();
  await p.waitForSelector('#tmenu button[data-a="end"]', { state: 'visible', timeout: 600000 });
  await p.click('#tmenu button[data-a="end"]');
  await p.waitForSelector('#modal .endi', { timeout: 10000 });
  await p.screenshot({ path: shot(name), timeout: 120000 });
  const r = await p.evaluate(() => ({
    n: document.querySelectorAll('#modal .endi').length,
    got: [...document.querySelectorAll('#modal .endi.got')].map(e => e.dataset.id),
    text: document.getElementById('modal').innerText,
  }));
  await p.evaluate(() => document.querySelector('#modal .mclose').click());
  return r;
};
let ep = await endingsPanel('v2447-endings-1.png');
check(
  ep.n === 3 && ep.got.join() === 'ending_all_clear',
  `the title menu lists three endings, one reached (${ep.got})`,
);
check(
  /第 16 天達成|day 16/i.test(ep.text) && /第 7 天早上|河堤下/.test(ep.text),
  'reached: its day; the others: a hint',
);

// ---- the helicopter, then (staying on) the boat
await pickRole(p, { g: 'f', skipIntro: true });
await p.evaluate(() => window.__game.evacNow('heli'));
await p.waitForSelector('#evacend #evcont', { timeout: 180000 });
await p.waitForTimeout(1800);
await p.screenshot({ path: shot('v2447-end-heli.png'), timeout: 120000 });
let ev = await p.evaluate(() => ({ t: document.getElementById('evacend').innerText, rec: window.__game.endings() }));
check(/直升機離地|helicopter lifts off/i.test(ev.t), 'the helicopter: its narration on the screen');
check(/2 \/ 3/.test(ev.t) && !!ev.rec.ending_evac_heli, 'the helicopter: kept, 2 / 3');
await p.click('#evacend #evcont');
await p.waitForTimeout(1500);
await p.evaluate(() => window.__game.evacNow('boat'));
await p.waitForSelector('#evacend #evcont', { timeout: 180000 });
await p.waitForTimeout(1800);
await p.screenshot({ path: shot('v2447-end-boat.png'), timeout: 120000 });
ev = await p.evaluate(() => ({ t: document.getElementById('evacend').innerText, rec: window.__game.endings() }));
check(/小艇關掉引擎|boat cuts its engine/i.test(ev.t), 'the boat: its narration on the screen');
check(/3 \/ 3/.test(ev.t) && Object.keys(ev.rec).length === 3, 'the boat: kept, 3 / 3');
ep = await endingsPanel('v2447-endings-3.png');
check(ep.got.length === 3, `the title menu: all three reached (${ep.got})`);

console.log('errors:', errs.length, errs.slice(0, 3));
check(!errs.length, 'no page or shader errors');
await b.close();
srv?.close?.();
if (failed.length) {
  console.log('FAILED:', failed.join('; '));
  process.exit(1);
}
console.log('v24.47 the story, all four acts and the endings: all checks passed');
