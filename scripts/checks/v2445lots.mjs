// v24.45 the empty lots by 101: 國父紀念館, 臺北大巨蛋 (and 遠東 Garden City), 松山文創園區's tobacco factory.
// - the world is the v24.43.1 world: same buildings, same containers in the same places (the landmarks' own are new)
// - each is built, every place to search in it has something in it; clear routes through their doors, walls that stop
//   you; nothing grows inside the tobacco factory (its courtyard is a park in OSM)
// - outside the roofs are on; inside them they lift and you are indoors (in the factory's courtyard: lifted, outdoors)
// - a place can be searched; at night with power the windows are lit, in a blackout dark (the chimney's beacon blinks)
// - budgets at each of them (desktop and phone)
// - no page or shader errors
// argv: [url] (default: vite preview)
import { launch, preview, pickRole, gameUrl, shot, devices } from '../lib.mjs';
const srv = process.argv[2] || process.env.URL ? null : await preview(4246);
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
const NEW = /^lmk_(101|sy|dome|tb)_/;
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
const p = await ctx.newPage();
watch(p);
await p.goto(url);
await pickRole(p, { g: 'f', skipIntro: true });

// the world of v24.43.1 (a fresh game, nurse; the same numbers v24.44's check pins)
const fp = await p.evaluate(src => {
  const NEW = new RegExp(src);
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
    if (NEW.test(String(c.id))) continue;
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
}, NEW.source);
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
  const list = g.landmarks().list;
  const at = k => list.find(q => q.kind === k);
  return {
    O: { sy: at('sunyat'), dome: at('dome'), tb: at('tobacco') },
    st: g.district.landStats,
    conts: g.conts
      .filter(c => /^lmk_(sy|dome|tb)_/.test(c.id))
      .map(c => ({
        id: c.id,
        label: c.label,
        n: Object.keys(c.items || {}).length,
        p: [c.mesh.position.x, c.mesh.position.z],
      })),
  };
});
const { O } = L;
console.log('   ', JSON.stringify(L.st));
check(!!O.sy && !!L.st.sunyat, `國父紀念館 is built (${O.sy?.x},${O.sy?.z})`);
check(!!O.dome && !!L.st.dome, `臺北大巨蛋 is built (${O.dome?.x},${O.dome?.z})`);
check(!!O.tb && !!L.st.tobacco, `松山文創園區 is built (${O.tb?.x},${O.tb?.z})`);
const count = pre => L.conts.filter(c => c.id.startsWith(pre)).length;
check(count('lmk_sy_') === 12, `places to search in 國父紀念館 (${count('lmk_sy_')})`);
check(count('lmk_dome_') === 11, `places to search in the dome (${count('lmk_dome_')})`);
check(count('lmk_tb_') === 15, `places to search in the tobacco factory (${count('lmk_tb_')})`);
check(
  L.conts.every(c => c.n > 0),
  'none of them is empty',
);
check(new Set(L.conts.map(c => c.id)).size === L.conts.length, 'their ids are their own');

// routes, in each landmark's own frame (turned as it is)
const frame = (o, a) => (x, z) => [o.x + x * Math.cos(a) - z * Math.sin(a), o.z + x * Math.sin(a) + z * Math.cos(a)];
const SY = frame(O.sy, 0.0328),
  DO = frame(O.dome, 0),
  TB = frame(O.tb, 0.02243);
const walk = (f, a, c, d, e) =>
  p.evaluate(q => window.__game.walkLine(q[0], q[1], q[2], q[3]), [...f(a, c), ...f(d, e)]);
const ell = (A, B, t) => {
  const r = 1 / Math.hypot(Math.cos(t) / A, Math.sin(t) / B);
  return [Math.cos(t) * r, Math.sin(t) * r];
};
const d8 = Math.PI / 8;
const routes = [
  ['國父紀念館: the main entrance', SY, -6, 58, -6, 30],
  ['國父紀念館: into the great hall', SY, -19, 30, -19, 10.5],
  ['國父紀念館: the east door (between two columns)', SY, 58, 0, 36, 0],
  ['國父紀念館: from the east gallery into the hall', SY, 36, -2, 24, -2],
  ['國父紀念館: the stage door', SY, -24, -56, -24, -40],
  ['國父紀念館: the west doors', SY, -58, 22, -36, 22],
  ['國父紀念館: the west door by the hall (between two columns)', SY, -58, 0, -36, 0],
  ['the dome: a door in the street storey', DO, ...ell(121.4, 91.4, d8), ...ell(107.2, 78.2, d8)],
  ['the dome: another, on the east', DO, ...ell(121.4, 91.4, -d8), ...ell(107.2, 78.2, -d8)],
  ['the dome: down the south tunnel onto the field', DO, 0, 78, 0, 20],
  ['the dome: across the field', DO, 0, 20, 0, -40],
  ['the factory: the north door into its hall', TB, 14.2, -52, 14.2, -38],
  ['the factory: from the north hall into the courtyard', TB, 14.2, -38, 14.2, -15],
  ['the factory: the south door, on into the courtyard', TB, 14.2, 52, 14.2, 15],
  ['the factory: the east door', TB, 89, 0.3, 70, 0.3],
  ['the factory: from the east wing into the courtyard', TB, 70, 0.4, 50, 0.4],
  ['the factory: the west door', TB, -89, 0.2, -60, 0.2],
  ['the factory: from the west wing into the courtyard', TB, -60, 0.1, -20, 0.1],
  ['the factory: down the north wing through its rooms', TB, -20, -37.15, 30, -37.15],
  ['the factory: down the south wing through its rooms', TB, -20, 37.45, 60, 37.45],
];
for (const [name, f, a, c, d, e] of routes) {
  const r = await walk(f, a, c, d, e);
  check(r === true, `${name}${r === true ? '' : ' blocked at ' + JSON.stringify(r)}`);
}
const blocked = [
  ["國父紀念館's south wall", SY, 30, 58, 30, 36],
  ['國父紀念館: the stage', SY, -10, 8, -10, -28],
  ["the dome's wall between its doors", DO, 122, 0, 108, 0],
  ['the dome: the stands (away from a tunnel)', DO, ...ell(107.2, 78.2, Math.PI / 4), 0, -10],
  ['遠東 Garden City', DO, -165, -50, -140, -50],
  ["the factory's north wall", TB, 40, -52, 40, -38],
  ['the factory: a light well', TB, -60, -5, -60, -20],
  ['the factory: a pond in the courtyard', TB, 45, -20, 60, -20],
  ['the factory: the fountain', TB, 4, 0.25, 25, 0.25],
  ['the chimney', TB, 152, 89.3, 165, 89.3],
];
for (const [name, f, a, c, d, e] of blocked) check((await walk(f, a, c, d, e)) !== true, `${name} stops you`);

// nothing grows inside the factory (OSM draws its courtyard as a park)
const trees = await p.evaluate(o => {
  let n = 0;
  window.__game.district.d.scene.traverse(m => {
    if (!m.isInstancedMesh || !/^forest:/.test(m.name)) return;
    m.updateMatrixWorld();
    const w = m.matrixWorld.elements,
      a = m.instanceMatrix.array;
    for (let i = 0; i < m.count; i++) {
      const x = a[i * 16 + 12] + w[12] - o.x,
        z = a[i * 16 + 14] + w[14] - o.z;
      if (Math.abs(x) < 83 && Math.abs(z) < 46) n++;
    }
  });
  return n;
}, O.tb);
check(trees === 0, `no trees, shrubs or benches of the park inside the factory (${trees})`);

// outside, inside
const at = async (f, x, z, ms, name) => {
  await p.evaluate(q => window.__game.tp(q[0], q[1]), f(x, z));
  await p.waitForTimeout(ms);
  if (name) await p.screenshot({ path: shot(name), timeout: 120000 });
  return p.evaluate(() => ({
    cut: window.__game.cutY(),
    indoor: window.__game.indoorHere(),
    r: window.__game.rinfo(),
    prompt: document.getElementById('prompt')?.textContent || '',
  }));
};
const budget = (r, what) =>
  check(r.calls <= 800 && r.tris <= 1.05e6, `desktop budget ${what} (${r.calls} calls, ${r.tris} tris)`);
await p.evaluate(() => window.__game.setMin(11 * 60));
const S = [
  ['國父紀念館', SY, [0, 75], [-36, 0], 'v2445-sy'],
  ['the dome', DO, [0, 100], [0, 78], 'v2445-dome'],
  ['the factory', TB, [0, -62], [-15, -37], 'v2445-tb'],
];
for (const [name, f, o, i, pic] of S) {
  const out = await at(f, ...o, 5000, `${pic}-street.png`);
  console.log('   render', name, 'outside', JSON.stringify(out.r));
  check(out.cut > 1000 && !out.indoor, `${name}, outside: roofs on, not indoors`);
  budget(out.r, `outside ${name}`);
  const inn = await at(f, ...i, 2500, `${pic}-inside.png`);
  console.log('   render', name, 'inside', JSON.stringify(inn.r));
  check(inn.cut < 10 && inn.indoor, `${name}, inside: the roof lifts and you are indoors`);
  budget(inn.r, `inside ${name}`);
}
const field = await at(DO, 0, 0, 2500, 'v2445-dome-field.png');
check(field.cut < 10 && field.indoor, 'on the field: the roof lifts and you are indoors');
budget(field.r, 'on the field');
const court = await at(TB, 14, -10, 2500, 'v2445-tb-court.png');
check(court.cut < 10 && !court.indoor, "in the factory's courtyard: lifted, and out of doors");
budget(court.r, 'in the courtyard');
const rolling = L.conts.find(c => c.label === '捲菸作業區');
const pr = await at((x, z) => [x, z], rolling.p[0], rolling.p[1] + 0.8, 1200);
console.log('   prompt:', pr.prompt);
check(/捲菸|搜刮|Search/i.test(pr.prompt), 'the rolling room can be searched');

// night: lit with power, dark in a blackout; the beacon on the chimney blinks while there is power
const lights = () =>
  p.evaluate(async () => {
    const g = window.__game;
    const m = {};
    g.scene.traverse(o => {
      if (/^(sunyat:walls|dome:wall|dome:screen|tobacco:walls|tobacco:beacon)$/.test(o.name)) m[o.name] = o.material;
    });
    let blink = 0;
    for (let i = 0; i < 16; i++) {
      await new Promise(r => setTimeout(r, 200));
      if (m['tobacco:beacon'].emissiveIntensity > 0.5) blink++;
    }
    const e = k => +m[k].emissiveIntensity.toFixed(2);
    return { sy: e('sunyat:walls'), dome: e('dome:wall'), screen: e('dome:screen'), tb: e('tobacco:walls'), blink };
  });
await p.evaluate(() => window.__game.setMin(21 * 60 + 30));
await p.waitForTimeout(2000);
const lit = await lights();
console.log('   night', JSON.stringify(lit));
check(lit.sy > 0.3 && lit.dome > 0.3 && lit.tb > 0.3, 'at night their windows are lit');
check(lit.screen > 0.5, "the dome's scoreboard is on");
check(lit.blink > 0 && lit.blink < 16, `the chimney's beacon blinks (${lit.blink}/16)`);
await p.evaluate(() => (window.__game.UT.power = false));
await p.waitForTimeout(1500);
const dark = await lights();
console.log('   blackout', JSON.stringify(dark));
check(dark.sy === 0 && dark.dome === 0 && dark.tb === 0 && dark.screen === 0, 'in a blackout they go dark');
check(dark.blink === 0, 'in a blackout the beacon is out');
await p.evaluate(() => {
  window.__game.UT.power = true;
  window.__game.setMin(11 * 60);
});
await ctx.close();

// phone
const ph = await b.newContext({ ...devices['Pixel 7'] });
const q = await ph.newPage();
watch(q);
await q.goto(url);
await pickRole(q, { g: 'f', skipIntro: true });
for (const [name, f, x, z] of [
  ['in front of 國父紀念館', SY, 0, 75],
  ['on the dome field', DO, 0, 0],
  ['outside the dome', DO, 0, 100],
  ["in the factory's courtyard", TB, 14, -10],
]) {
  const r = await q.evaluate(
    async c => {
      const g = window.__game;
      g.setMin(11 * 60);
      g.tp(c[0], c[1]);
      await new Promise(r => setTimeout(r, 5000));
      return g.rinfo();
    },
    f(x, z),
  );
  console.log('   phone', name, JSON.stringify(r));
  check(r.calls <= 450 && r.tris <= 0.99e6, `phone budget ${name} (${r.calls} calls, ${r.tris} tris)`);
}
await ph.close();
console.log('errors:', errs.length, errs.slice(0, 3));
await b.close();
srv?.stop();
if (failed.length || errs.length) {
  console.log('FAILED:', failed.join('; '));
  process.exit(1);
}
console.log('v24.45 the lots by 101: all checks passed');
