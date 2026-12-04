// v24.47 (found while finishing the story) which areas count as taken back:
// - a page that finds a save builds its world from it (that game's fallen soldiers stay down, the areas they held count
//   as taken back, the starter box at home is left out). A new game chosen there now starts on a fresh page, with the
//   choices made (role, intro, day length): nothing taken back, every soldier up, the starter box at home
// - an area the resistance raids on the false contact's word (some of its soldiers still alive) stays taken back after
//   saving and loading; before, the reload counted the areas from the fallen soldiers and it reverted
// - no page or shader errors
// argv: [url] (default: vite preview)
import { launch, preview, pickRole, gameUrl, shot } from '../lib.mjs';
const srv = process.argv[2] || process.env.URL ? null : await preview(4249);
const url = gameUrl(process.argv[2] || srv?.url);
const b = await launch();
const failed = [];
const errs = [];
const check = (ok, what) => {
  console.log(ok ? '  ok  ' : '  FAIL', what);
  if (!ok) failed.push(what);
};
const UI = { timeout: 300000 };
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
const p = await ctx.newPage();
p.on('pageerror', e => /Pointer Lock/.test(String(e)) || errs.push(String(e)));
p.on('console', m => {
  if (m.type() === 'error' && /shader|webglprogram/i.test(m.text())) errs.push(m.text().slice(0, 300));
});
p.on('dialog', d => d.accept());
const entered = () =>
  p.waitForFunction(() => window.__game?.started() && !document.getElementById('entry-loading'), null, {
    timeout: 600000,
  });
const world = () =>
  p.evaluate(() => {
    const g = window.__game;
    const sv = JSON.parse(localStorage.getItem('defendtaipei-save-v1') || 'null');
    return {
      // (the 64 campaign soldiers come first; the map tiles add their own as they stream in)
      alive: g.sols.slice(0, 64).filter(s => s.state !== 'dead').length,
      posted: g.sols.slice(0, 64).filter(s => s.post && s.state !== 'dead').length,
      lib: g.sectors().libN,
      start: g.cont('start')?.items || null,
      role: g.role().id,
      dayh: g.dayh(),
      prologue: g.PRO.on,
      savedDead: sv ? (sv.dead || []).length : null,
    };
  });
await p.goto(url);

// ---- a first game on a fresh page: what a new game starts with
await pickRole(p, { g: 'f', skipIntro: true });
const fresh = await world();
console.log('   fresh:', JSON.stringify(fresh));
check(
  fresh.lib === 0 && fresh.alive === 64 && !!fresh.start,
  'a first game: nothing taken back, the starter box at home',
);

// ---- take six areas back and save
await p.evaluate(() => {
  window.__game.liberate(6);
  window.__game.save();
});
const old = await world();
check(old.lib === 6 && old.savedDead > 0, `the old game: 6 areas taken back, ${old.savedDead} fallen soldiers saved`);

// ---- reload: the title offers 繼續; 新遊戲 through the real menus (the overwrite question is accepted)
await p.reload();
await p.waitForSelector('#tmenu [data-a="cont"]', { state: 'visible', timeout: 600000 });
const before = await p.evaluate(() => localStorage.getItem('defendtaipei-save-v1'));
await p.locator('#tmenu [data-a="new"]').click(UI);
await p.locator('#gsel [data-x="f"]').click(UI);
await p.locator('.ch[data-r="nurse"]').click(UI);
await p.locator('#startgo').click(UI);
await p.locator('#skipintro').check(UI);
await p.evaluate(() => document.querySelector('#daylen button[data-h="2"]').click());
await p.locator('#startgo').click(UI);
check(
  (await p.evaluate(() => localStorage.getItem('defendtaipei-save-v1'))) === before,
  'choosing a new game leaves the save alone until departing',
);
await p.screenshot({ path: shot('v2447areas-depart.png'), timeout: 120000 });
const nav = p.waitForNavigation({ waitUntil: 'commit', timeout: 600000 }).then(
  () => true,
  () => false,
);
await p.locator('#startgo').click(UI);
check(await nav, 'departing starts the new game on a fresh page');
await entered();
await p.waitForTimeout(3000);
const ng = await world();
console.log('   new game:', JSON.stringify(ng));
check(ng.lib === 0, `the new game: no area taken back (${ng.lib}; before v24.47 the old game's ones stayed)`);
check(
  ng.alive === fresh.alive && ng.posted === fresh.posted,
  `the new game: every soldier up and posted as in a first game (${ng.alive}/${fresh.alive} up, ${ng.posted}/${fresh.posted} at checkpoints)`,
);
check(
  JSON.stringify(ng.start) === JSON.stringify(fresh.start),
  'the new game: the starter box at home, as in a first game',
);
check(
  ng.role === 'nurse' && ng.dayh === 2 && !ng.prologue,
  `the choices carry over: nurse, 2-hour days, no intro (${ng.role}, ${ng.dayh} h, intro ${ng.prologue})`,
);
await p.screenshot({ path: shot('v2447areas-newgame.png'), timeout: 120000 });

// ---- the false contact caught where they hide; they give nothing away, so the resistance raids their area
const raid = await p.evaluate(() => {
  const g = window.__game;
  const I = g.INF();
  I.hid = g.infPos().slice();
  I.caught = 0;
  const rnd = Math.random;
  Math.random = () => 0.99; // no reveal, and none of the area's soldiers fall in the raid
  try {
    g.talkInformant();
  } finally {
    Math.random = rnd;
  }
  const s = g.sectors();
  return { sec: g.INF().lib, lib: s.lib, libN: s.libN };
});
console.log('   raid:', JSON.stringify(raid));
check(
  typeof raid.sec === 'number' && raid.lib.includes(raid.sec) && raid.libN === 1,
  `the raid takes area ${raid.sec} back`,
);
await p.evaluate(() => {
  window.__game.save();
  sessionStorage.setItem('dt.autoload', '1');
});
await p.reload();
await entered();
await p.waitForTimeout(3000);
const back = await p.evaluate(() => ({ lib: window.__game.sectors().lib, inf: window.__game.INF().lib }));
console.log('   loaded:', JSON.stringify(back));
check(
  back.lib.includes(raid.sec) && back.inf === raid.sec,
  'saved and loaded: the raided area is still taken back (before v24.47 it reverted)',
);

console.log('errors:', errs.length, errs.slice(0, 3));
check(!errs.length, 'no page or shader errors');
await b.close();
srv?.close?.();
if (failed.length) {
  console.log('FAILED:', failed.join('; '));
  process.exit(1);
}
console.log('v24.47 taken-back areas across new games and loads: all checks passed');
