// v24.43 the FPV skyline: from a drone the city beyond the streamed districts shows through a thinner haze.
// - with the drone up, the fog opens to the FPV range and building masses load around the drone
// - districts already drawn near the player are left out (no buildings drawn twice)
// - back on the street the fog is the street's again and the skyline is gone
// - ?maptiles=0 keeps the old drone view (street fog, nothing extra): screenshots and draw calls of both
// argv: [url] (default: vite preview)
import { launch, preview, gameUrl, pickRole, shot } from '../lib.mjs';
const srv = process.argv[2] || process.env.URL ? null : await preview(4244);
const base = gameUrl(process.argv[2] || srv?.url).replace(/\?.*$/, '');
const b = await launch();
const failed = [];
const check = (ok, what) => {
  console.log(ok ? '  ok  ' : '  FAIL', what);
  if (!ok) failed.push(what);
};

// start a game, put a drone 90 m over the player, hold it there and wait
async function fly(query, label, wantSkyline) {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  // (launching from a script is not a user gesture, so the browser refuses the pointer lock a key press would get)
  page.on('pageerror', e => /Pointer Lock/.test(String(e)) || errors.push(String(e)));
  await page.goto(base + query);
  await pickRole(page, { g: 'f' });
  // from a street (a spawn indoors ends the flight at once, as in v14.mjs), and hold it from the first frame
  const why = await page.evaluate(async () => {
    const g = window.__game,
      q = g.roadPt();
    g.tp(q[0], q[1]);
    await g.launchFPV();
    const f = g.fpv();
    f.pos.set(q[0], 90, q[1]);
    f.vel.set(0, 0, 0);
    f.thr = 0.47;
    window.__why = '';
    const oe = f.onEnd;
    f.onEnd = w => {
      window.__why = w;
      oe(w);
    };
    return f.active ? '' : 'not active';
  });
  if (why) throw new Error(`the drone did not launch (${why})`);
  const hold = () =>
    page.evaluate(() => {
      const g = window.__game,
        f = g.fpv(),
        P = g.player.pos;
      f.pos.set(P.x, 90, P.z);
      f.vel.set(0, 0, 0);
      f.thr = 0.47;
      return { active: f.active, why: window.__why, sky: g.skyline(), r: g.rinfo() };
    });
  let s = await hold();
  for (let i = 0; i < 90 && s.active; i++) {
    await page.waitForTimeout(1000);
    s = await hold();
    if (!wantSkyline && i >= 8) break;
    if (wantSkyline && s.sky.meshes >= 6 && i >= 8) break;
  }
  await page.waitForTimeout(1500);
  s = await hold();
  const frame = await page.evaluate(() => window.__game.frameInfo());
  await page.screenshot({ path: shot(`v2443-fpv-${label}.png`) });
  return { page, s, frame, errors };
}

const on = await fly('', 'skyline', true);
console.log(JSON.stringify({ skyline: on.s.sky, frame: on.frame }));
check(on.s.active, `the drone is flying (${on.s.why || 'still up'})`);
check(on.s.sky.on === true, 'the skyline is on by default');
check(on.s.sky.fog?.[0] > 60 && on.s.sky.fog?.[1] >= 650, `the fog opens while the drone flies (${on.s.sky.fog})`);
check(
  on.s.sky.meshes > 0 && on.s.sky.buildings > 100,
  `building masses around the drone (${on.s.sky.buildings} in ${on.s.sky.meshes} tiles)`,
);
check(on.s.sky.skippedNear > 0, `districts drawn near the player are left out (${on.s.sky.skippedNear})`);

// back on the street
const after = await on.page.evaluate(async () => {
  const g = window.__game;
  g.fpv().end('test');
  await new Promise(r => setTimeout(r, 1500));
  return g.skyline();
});
check(after.fog?.[0] === 60 && after.fog?.[1] === 160, `the street fog is back (${after.fog})`);
check(after.meshes === 0 && after.tiles === 0, `the skyline is dropped (${after.meshes} meshes, ${after.tiles} tiles)`);
check(on.errors.length === 0, `no page errors (${on.errors.slice(0, 2).join(' | ')})`);
await on.page.close();

const off = await fly('?maptiles=0', 'off', false);
console.log(JSON.stringify({ off: off.s.sky, frame: off.frame }));
check(off.s.sky.on === false && off.s.sky.fog?.[1] === 160, '?maptiles=0: street fog, no skyline');
check(off.errors.length === 0, `?maptiles=0: no page errors (${off.errors.slice(0, 2).join(' | ')})`);
console.log(
  JSON.stringify({
    drawCalls: { skyline: on.frame.calls, off: off.frame.calls },
    tris: { skyline: on.frame.tris, off: off.frame.tris },
  }),
);
await off.page.close();
await b.close();
srv?.stop();
if (failed.length) {
  console.log('FAILED:', failed.join('; '));
  process.exit(1);
}
console.log('v24.43 FPV skyline: all checks passed');
