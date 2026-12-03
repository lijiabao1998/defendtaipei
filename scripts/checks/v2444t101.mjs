// v24.44 台北101 and the 信義 skyline: a landmark you can walk into and see from across the city.
// - the world is the v24.43.1 world: same buildings, same containers in the same places (the 101's own are new)
// - 28 places to search in the mall and the lobby, none empty; clear routes through every door, walls that stop you
// - outside the roof is on; in the lobby or the mall the roof lifts and you are indoors; a shop can be searched
// - 161 信義 towers at their real heights; budgets at the street (desktop and phone)
// - at night with power the top shows the colour of the day and the windows are lit; in a blackout they go dark and
//   the aviation lights keep blinking
// - the far pass draws in the drone view and in the scope
// - no page or shader errors
// argv: [url] (default: vite preview)
import { launch, preview, pickRole, gameUrl, shot, devices } from '../lib.mjs';
const srv = process.argv[2] || process.env.URL ? null : await preview(4245);
const url = gameUrl(process.argv[2] || srv?.url);
const b = await launch();
const failed = [];
const errs = [];
const check = (ok, what) => {
  console.log(ok ? '  ok  ' : '  FAIL', what);
  if (!ok) failed.push(what);
};
const watch = p => {
  // (launching from a script is not a user gesture, so the browser refuses the pointer lock a key press would get)
  p.on('pageerror', e => /Pointer Lock/.test(String(e)) || errs.push(String(e)));
  p.on('console', m => {
    if (m.type() === 'error' && /shader|webglprogram/i.test(m.text())) errs.push(m.text().slice(0, 300));
  });
};
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
const p = await ctx.newPage();
watch(p);
await p.goto(url);
await pickRole(p, { g: 'f', skipIntro: true });

// the world of v24.43.1 (a fresh game, nurse, measured on the live site 2026-12-02): buildings, then the containers by
// kind, each kind as count:hash of id@x,z,rotation=items
const fp = await p.evaluate(() => {
  const g = window.__game;
  const h = s => {
    let x = 2166136261;
    for (let i = 0; i < s.length; i++) {
      x ^= s.charCodeAt(i);
      x = Math.imul(x, 16777619);
    }
    return (x >>> 0).toString(16);
  };
  const by = {};
  for (const c of g.conts) {
    // 101's own, and those of the landmarks and posts that came after it (v24.45, v24.46)
    if (/^(lmk_(101|sy|dome|tb)_|pst_)/.test(String(c.id))) continue;
    const k = String(c.id).replace(/[0-9_].*$/, '') || String(c.id).slice(0, 3);
    const m = c.mesh;
    (by[k] ||= []).push(
      c.id +
        '@' +
        (m ? m.position.x.toFixed(2) + ',' + m.position.z.toFixed(2) + ',' + m.rotation.y.toFixed(4) : '') +
        '=' +
        JSON.stringify(c.items),
    );
  }
  const per = {};
  for (const k in by) per[k] = by[k].length + ':' + h(by[k].sort().join('|'));
  const blds = h(
    g.blds.map(b => b.id + ':' + (b.pts || []).map(q => q[0].toFixed(2) + ',' + q[1].toFixed(2)).join(';')).join('|'),
  );
  return { blds, per };
});
const WORLD = {
  b: '1285:1fb15c39',
  x: '114:fd904d6b',
  nm: '14:2ea069a2',
  hx: '38:f0650fe6',
  sm: '47:290397bf',
  lmk: '24:9b47b791',
  rb: '3:5730124c',
  start: '1:c3cd7960',
  m: '657:b3383d0e',
};
check(fp.blds === '39b6a255', `the same buildings as v24.43.1 (${fp.blds})`);
for (const k in WORLD) check(fp.per[k] === WORLD[k], `the same containers "${k}" as v24.43.1 (${fp.per[k]})`);

const L = await p.evaluate(() => {
  const g = window.__game;
  const T = g.landmarks().list.find(q => q.kind === 't101');
  return {
    T,
    st: g.district.t101?.stats,
    conts: g.conts
      .filter(c => String(c.id).startsWith('lmk_101_'))
      .map(c => ({ id: c.id, n: Object.keys(c.items || {}).length, p: [c.mesh.position.x, c.mesh.position.z] })),
  };
});
const O = L.T;
check(!!O && !!L.st, `台北101 is built (${O && O.x},${O && O.z})`);
console.log('   ', JSON.stringify(L.st));
check(L.st.towers === 161, `the 信義 towers (${L.st.towers})`);
check(L.conts.length === 28, `places to search in the mall and the lobby (${L.conts.length})`);
check(
  L.conts.every(c => c.n > 0),
  'none of them is empty',
);
const walk = (a, c, d, e) =>
  p.evaluate(q => window.__game.walkLine(q[0], q[1], q[2], q[3]), [O.x + a, O.z + c, O.x + d, O.z + e]);
const routes = [
  ['the lobby, south doors (east)', 12, 40, 12, 26],
  ['the lobby, south doors (west)', -12, 40, -12, 26],
  ['the lobby, round the lift core', -12, 26, -20, 0],
  ['the lobby, east door', 40, 0, 15, 0],
  ['the podium, north door', 24, -40, 24, -20],
  ['the podium, door to the plaza', 2, -36, 2, -20],
  ['the mall, west door (north)', -104, -62, -75, -62],
  ['the mall, west door (south)', -104, -13, -75, -13],
  ['the mall, north door (east)', -9, -105, -9, -75],
  ['the mall, north door (west)', -54, -105, -54, -75],
  ['the mall, south-west door', -77, 30, -77, 0],
  ['the mall, east door', 35, -76, 10, -76],
  ['the mall, door from the plaza (north band)', 8.5, -50, 8.5, -70],
  ['the mall, door from the plaza (food court)', -5, -43, -16, -43],
  ['the annex, street door', -38, 20, -38, 8],
  ['from the mall into the annex', -64, 0, -50, 0],
  ['from the annex past the supermarket', -43, -8, -43, -18],
  ['to the food court', -31, -21, -20, -21],
  ['from the food court into the podium', -20.5, -25, -20.5, -33],
  ['into the supermarket (north door)', -44, -56, -44, -45],
  ['into the supermarket (south door)', -44, -14, -44, -25],
];
for (const [name, a, c, d, e] of routes) {
  const r = await walk(a, c, d, e);
  check(r === true, `${name}${r === true ? '' : ' blocked at ' + JSON.stringify(r)}`);
}
check((await walk(-104, -30, -80, -30)) !== true, "the mall's west wall stops you");
check((await walk(-20, 0, 0, 0)) !== true, 'the lift core stops you');

// outside, then in the lobby, then in the mall
const at = async (x, z, ms, name) => {
  await p.evaluate(q => window.__game.tp(q[0], q[1]), [x, z]);
  await p.waitForTimeout(ms);
  if (name) await p.screenshot({ path: shot(name), timeout: 120000 });
  return p.evaluate(() => ({
    cut: window.__game.cutY(),
    indoor: window.__game.indoorHere(),
    r: window.__game.rinfo(),
    prompt: document.getElementById('prompt')?.textContent || '',
  }));
};
await p.evaluate(() => window.__game.setMin(11 * 60));
const out = await at(O.x + 12, O.z + 45, 5000, 'v2444-101-street.png');
console.log('   render', JSON.stringify(out.r));
check(out.cut > 1000 && !out.indoor, 'outside: roofs on, not indoors');
check(
  out.r.calls <= 800 && out.r.tris <= 1.05e6,
  `desktop budget at the doors (${out.r.calls} calls, ${out.r.tris} tris)`,
);
const lob = await at(O.x + 20, O.z + 10, 2500, 'v2444-101-lobby.png');
check(lob.cut < 10 && lob.indoor, 'in the lobby: the roof lifts and you are indoors');
const mall = await at(O.x - 77, O.z - 5, 2500, 'v2444-101-mall.png');
check(mall.cut < 10 && mall.indoor, 'in the mall: the roof lifts and you are indoors');
const desk = L.conts.find(c => Math.hypot(c.p[0] - (O.x + 14), c.p[1] - (O.z + 20)) < 3);
const pr = await at(desk.p[0], desk.p[1] + 0.8, 1200);
console.log('   prompt:', pr.prompt);
check(/保全|搜刮|Search/i.test(pr.prompt), 'the security desk can be searched');
const ns = await at(6548, 769, 5000, 'v2444-nanshan.png');
console.log('   render', JSON.stringify(ns.r));
check(!ns.indoor, 'by 南山廣場: in the street');
check(
  ns.r.calls <= 800 && ns.r.tris <= 1.05e6,
  `desktop budget by the towers (${ns.r.calls} calls, ${ns.r.tris} tris)`,
);

// night: lit with power, dark in a blackout, the aviation lights on regardless
const lights = () =>
  p.evaluate(async () => {
    const g = window.__game;
    const m = {};
    g.scene.traverse(o => {
      if (/^t101:(top|towers|flats|glass)$/.test(o.name)) m[o.name.slice(5)] = o.material.emissiveIntensity;
      if (o.name === 't101:aviation') m.av = o;
    });
    let blink = 0;
    for (let i = 0; i < 16; i++) {
      await new Promise(r => setTimeout(r, 200));
      if (m.av.visible) blink++;
    }
    return { top: m.top, towers: m.towers, flats: m.flats, glass: m.glass, blink };
  });
await p.evaluate(() => window.__game.setMin(21 * 60 + 30));
await p.waitForTimeout(2000);
const lit = await lights();
console.log('   night', JSON.stringify(lit));
check(lit.top > 0.3 && lit.towers > 0.5 && lit.flats > 0.5, 'at night the top and the windows are lit');
check(lit.blink > 0 && lit.blink < 16, `the aviation lights blink (${lit.blink}/16)`);
await p.evaluate(() => (window.__game.UT.power = false));
await p.waitForTimeout(1500);
const dark = await lights();
console.log('   blackout', JSON.stringify(dark));
check(dark.top === 0 && dark.towers === 0 && dark.flats === 0, 'in a blackout the windows and the top go dark');
check(dark.blink > 0, 'in a blackout the aviation lights still blink');
await p.evaluate(() => {
  window.__game.UT.power = true;
  window.__game.setMin(11 * 60);
});

// the far pass, in the drone view and in the scope (counted on the landmark)
await p.evaluate(() => {
  const T = window.__game.district.t101;
  const f = T.drawFar;
  window.__far = 0;
  T.drawFar = (...a) => {
    window.__far++;
    return f.apply(T, a);
  };
});
const fpv = await p.evaluate(async () => {
  const g = window.__game;
  g.tp(6548, 769);
  await new Promise(r => setTimeout(r, 1500));
  await g.launchFPV();
  const f = g.fpv();
  const hold = () => {
    f.pos.set(g.player.pos.x, 90, g.player.pos.z);
    f.vel.set(0, 0, 0);
    f.thr = 0.47;
  };
  hold();
  const t = setInterval(hold, 100);
  window.__far = 0;
  await new Promise(r => setTimeout(r, 4000));
  const n = window.__far,
    active = f.active;
  clearInterval(t);
  f.end('test');
  return { n, active };
});
await p.waitForTimeout(1500);
check(fpv.active && fpv.n > 0, `the drone view draws 101 and the skyline beyond its range (${fpv.n} frames)`);
const sc = await p.evaluate(async () => {
  const g = window.__game;
  g.equipSet('t93');
  await new Promise(r => setTimeout(r, 500));
  // from 南山廣場's street towards 101 (west)
  g.scopeOn(-Math.PI / 2, 0.15);
  window.__far = 0;
  await new Promise(r => setTimeout(r, 2500));
  const n = window.__far;
  g.scopeOff();
  return n;
});
check(sc > 0, `the scope draws 101 beyond its range (${sc} frames)`);
await ctx.close();

// phone
const ph = await b.newContext({ ...devices['Pixel 7'] });
const q = await ph.newPage();
watch(q);
await q.goto(url);
await pickRole(q, { g: 'f', skipIntro: true });
const r2 = await q.evaluate(
  async c => {
    const g = window.__game;
    g.setMin(11 * 60);
    g.tp(c[0], c[1]);
    await new Promise(r => setTimeout(r, 5000));
    return g.rinfo();
  },
  [O.x + 12, O.z + 45],
);
console.log('   phone', JSON.stringify(r2));
check(r2.calls <= 450 && r2.tris <= 0.99e6, `phone budget at the doors (${r2.calls} calls, ${r2.tris} tris)`);
await ph.close();
console.log('errors:', errs.length, errs.slice(0, 3));
await b.close();
srv?.stop();
if (failed.length || errs.length) {
  console.log('FAILED:', failed.join('; '));
  process.exit(1);
}
console.log('v24.44 台北101: all checks passed');
