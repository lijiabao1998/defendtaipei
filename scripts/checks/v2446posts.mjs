// v24.46 佔領軍的據點: 臺北大巨蛋 a holding camp, 國父紀念館 a command post, 松山文創 a supply depot, 台北101 an
// observation post. Each has guards, its own props, and something it is worth to take back.
// - the world is the v24.43.1 world: same buildings, same containers in the same places (the posts' own are new)
// - the four posts are built; the depot's crates and the others' can be searched (none empty); every guard's spot is
//   walkable; the routes by their sandbags, tables and the pen stay clear; the pen's fence, a tent, a stack of crates,
//   the sandbags and the mast stop you
// - going up to each: its guards stand there, all of them; the first sight of it says what it is and marks the map
// - at night the floodlights are lit and the beacons blink
// - day 2, 08:00: the radio tells of them, four markers on the map
// - each taken back (its guards shot): the title, the marker turns to 已奪回, and its reward: the dome → two people at
//   the shelter and one teammate; the command post → the outposts within 2 km on the map; the depot → rice ×8 and
//   water ×8 at the shelter; 101 → drones cannot pick you out within 1.2 km. The pen's people and the sign go, the
//   radar stops, the floodlights go out
// - saved and continued: still taken, nobody stands guard again
// - budgets at each (desktop and phone); no page or shader errors
// argv: [url] (default: vite preview)
import { launch, preview, pickRole, gameUrl, shot, devices } from '../lib.mjs';
const srv = process.argv[2] || process.env.URL ? null : await preview(4247);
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
const NEW = /^(lmk_(101|sy|dome|tb)_|pst_)/;
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
const p = await ctx.newPage();
watch(p);
await p.goto(url);
await pickRole(p, { g: 'f', skipIntro: true });

// the world of v24.43.1 (a fresh game, nurse; the same numbers v24.44's and v24.45's checks pin)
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

const posts = () => p.evaluate(() => window.__game.lmkPosts());
const P0 = await posts();
const by = Object.fromEntries(P0.map(q => [q.id, q]));
console.log('   ', JSON.stringify(P0.map(q => [q.id, q.kind, q.key, q.guards.length, q.stats])));
check(P0.length === 4, `four posts (${P0.map(q => q.id).join(', ')})`);
const KIND = { dome: 'camp', sunyat: 'command', tobacco: 'depot', t101: 'radar' };
for (const id in KIND) check(by[id]?.kind === KIND[id], `${id} is a ${KIND[id]}`);
const NC = { dome: 1, sunyat: 1, tobacco: 6, t101: 0 };
for (const id in NC)
  check(by[id]?.conts.length === NC[id], `${id}: ${NC[id]} places to search (${by[id]?.conts.length})`);
const allC = P0.flatMap(q => q.conts);
check(
  allC.every(c => Object.keys(c.items).length > 0),
  'none of them is empty',
);
check(new Set(allC.map(c => c.id)).size === allC.length, 'their ids are their own');
check(
  P0.every(q => !q.taken && q.spawned === 0),
  'none taken yet, no guard standing while their tiles are far away',
);

// where the guards stand: on open floor
const spots = await p.evaluate(
  P => P.flatMap(q => q.guards.map((g, k) => [q.id, k, window.__game.walkLine(g[0], g[1], g[0] + 0.05, g[1])])),
  P0,
);
const bad = spots.filter(s => s[2] !== true);
check(bad.length === 0, `every guard's spot is open floor${bad.length ? ' — not: ' + JSON.stringify(bad) : ''}`);

// routes, in each landmark's own frame (turned as it is)
const frame = (o, a) => (x, z) => [o[0] + x * Math.cos(a) - z * Math.sin(a), o[1] + x * Math.sin(a) + z * Math.cos(a)];
const SY = frame(by.sunyat.O, 0.0328),
  DO = frame(by.dome.O, 0),
  TB = frame(by.tobacco.O, 0.02243),
  T1 = frame(by.t101.O, 0);
const walk = (f, a, c, d, e) =>
  p.evaluate(q => window.__game.walkLine(q[0], q[1], q[2], q[3]), [...f(a, c), ...f(d, e)]);
const routes = [
  ['國父紀念館: up the steps between the sandbags', SY, -6, 66, -6, 30],
  ['國父紀念館: the east door between its sandbags', SY, 58, 0, 36, 0],
  ['國父紀念館: past the map tables into the great hall', SY, -19, 30, -19, 10.5],
  ['國父紀念館: along the plaza past the vehicles and the mast', SY, -55, 64, 55, 64],
  ['the dome: down the south tunnel onto the field', DO, 0, 78, 0, 20],
  ['the dome: across the field', DO, 0, 20, 0, -40],
  ["the dome: in at the pen's gate", DO, -30, 14, -30, -10],
  ['the dome: in from the west tunnel', DO, -70, 0, -56, 0],
  ['the dome: in from the east tunnel', DO, 70, 0, 56, 0],
  ['the dome: in from the north tunnel', DO, 0, -68, 0, -50],
  ['the factory: from the north hall into the courtyard', TB, 14.2, -38, 14.2, -15],
  ['the factory: along the courtyard past the stacks', TB, -20, -19, 50, -19],
  ['101: the lobby, south doors (east)', T1, 12, 44, 12, 26],
  ['101: the lobby, south doors (west)', T1, -12, 44, -12, 26],
  ['101: the lobby, east door', T1, 40, 0, 15, 0],
];
for (const [name, f, a, c, d, e] of routes) {
  const r = await walk(f, a, c, d, e);
  check(r === true, `${name}${r === true ? '' : ' blocked at ' + JSON.stringify(r)}`);
}
const blocked = [
  ["the dome: the pen's fence", DO, -6, -10, -16, -10],
  ['the dome: a tent', DO, -30, -12, -30, -21],
  ['the factory: a stack of crates', TB, -8, -19, -8, -27],
  ['國父紀念館: the sandbags out front', SY, -12, 62, -12, 54],
  ['國父紀念館: the radio mast', SY, 44, 62, 44, 54],
  ['101: the sandbags at the lobby door', T1, 7, 42, 7, 36],
];
for (const [name, f, a, c, d, e] of blocked) check((await walk(f, a, c, d, e)) !== true, `${name} stops you`);

// going up to each: the guards are there, and the first sight of it
const at = async (xz, ms, name) => {
  await p.evaluate(q => {
    const g = window.__game;
    g.player.hp = 100;
    g.tp(q[0], q[1]);
  }, xz);
  await p.waitForTimeout(ms);
  if (name) await p.screenshot({ path: shot(name), timeout: 120000 });
  return p.evaluate(() => ({ r: window.__game.rinfo(), hp: window.__game.player.hp }));
};
const budget = (r, what) =>
  check(r.calls <= 800 && r.tris <= 1.05e6, `desktop budget ${what} (${r.calls} calls, ${r.tris} tris)`);
await p.evaluate(() => window.__game.setMin(11 * 60));
const VIEW = {
  dome: [DO(0, 100), DO(-30, 34)],
  sunyat: [SY(0, 82), SY(30, 70)],
  tobacco: [TB(0, -66), TB(30, 64)],
  t101: [T1(0, 62), T1(-30, -112)],
};
for (const id of ['dome', 'sunyat', 'tobacco', 't101']) {
  const [o, i] = VIEW[id];
  const out = await at(o, 5000, `v2446-${id}-near.png`);
  budget(out.r, `outside ${id}`);
  console.log('   render', id, 'outside', JSON.stringify(out.r));
  const inn = await at(i, 3000, `v2446-${id}-post.png`);
  budget(inn.r, `by the ${id} post`);
  console.log('   render', id, 'post', JSON.stringify(inn.r));
  // (zoomed out as far as the wheel goes, for a picture of the whole post)
  await p.evaluate(() => window.__game.zoomTo(0.5));
  await p.waitForTimeout(1500);
  await p.screenshot({ path: shot(`v2446-${id}-wide.png`), timeout: 120000 });
  await p.evaluate(() => window.__game.zoomTo(1));
  const q = (await posts()).find(x => x.id === id);
  check(
    q.spawned === q.guards.length && q.alive === q.guards.length,
    `${id}: all its guards stand there (${q.alive}/${q.guards.length})`,
  );
  const seen = await p.evaluate(id => {
    const g = window.__game;
    return { ev: !!g.UT.ev['pst_see_' + id], mark: g.mapNotes().find(n => n.id === 'pst_' + id) };
  }, id);
  check(seen.ev && seen.mark?.k === 'out', `${id}: the first sight of it, and it is on the map (${seen.mark?.t})`);
}

// night: the floodlights are on, the beacons blink
await p.evaluate(() => window.__game.setMin(21 * 60 + 30));
await at(VIEW.dome[1], 2500, 'v2446-dome-night.png');
const lights = await p.evaluate(async () => {
  const m = {};
  window.__game.scene.traverse(o => {
    if (/^post:/.test(o.parent?.name || '') && /^post:(lamps|beacon)$/.test(o.name))
      (m[o.parent.name + '/' + o.name] ||= []).push(o.material);
  });
  let blink = 0;
  for (let i = 0; i < 12; i++) {
    await new Promise(r => setTimeout(r, 200));
    if (m['post:sunyat/post:beacon'][0].emissiveIntensity > 0.5) blink++;
  }
  return { lamps: +m['post:dome/post:lamps'][0].emissiveIntensity.toFixed(2), blink };
});
console.log('   night', JSON.stringify(lights));
check(lights.lamps > 1, `the pen's floodlights are on at night (${lights.lamps})`);
check(lights.blink > 0 && lights.blink < 12, `the mast's beacon blinks (${lights.blink}/12)`);

// day 2, 08:00: the radio
await p.evaluate(() => window.__game.setMin(1440 + 8 * 60 + 5));
await p.waitForTimeout(2500);
const news = await p.evaluate(() => {
  const g = window.__game;
  return {
    ev: !!g.UT.ev.pst_news,
    marks: g.mapNotes().filter(n => /^pst_(dome|sunyat|tobacco|t101)$/.test(n.id)).length,
    radio: /四個地標|four landmarks/.test(g.radioLogHtml()),
  };
});
check(news.ev && news.radio, 'day 2, 08:00: the radio tells of the posts');
check(news.marks === 4, `four posts on the map (${news.marks})`);

// each taken back
const take = async (id, near) => {
  await at(near, 3500);
  const before = await p.evaluate(() => ({
    stash: window.__game.stash(),
    group: window.__game.survGroup().length,
    mates: window.__game.mateCount(),
  }));
  await p.evaluate(id => window.__game.postWipe(id), id);
  await p.waitForTimeout(2500);
  const after = await p.evaluate(id => {
    const g = window.__game;
    const q = g.lmkPosts().find(x => x.id === id);
    return {
      taken: q.taken,
      alive: q.alive,
      title: document.getElementById('reclaim-title')?.textContent || '',
      mark: g.mapNotes().find(n => n.id === 'pst_' + id),
      stash: g.stash(),
      group: g.survGroup(),
      mates: g.mateCount(),
      ops: g.mapNotes().filter(n => /^pst_op_/.test(n.id)).length,
    };
  }, id);
  console.log('   taken', id, JSON.stringify({ ...after, group: after.group.map(g => g.id) }));
  check(after.taken && after.alive === 0, `${id}: taken back`);
  check(after.title.length > 0, `${id}: the title (${after.title.slice(0, 40)})`);
  check(after.mark?.k === 'safe', `${id}: its marker says so (${after.mark?.t})`);
  return { before, after };
};
const dome = await take('dome', DO(-30, 40));
check(
  ['dome1', 'dome2'].every(k => dome.after.group.some(g => g.id === k && g.here)),
  'the dome: two of the people held there are at the shelter',
);
check(dome.after.mates === dome.before.mates + 1, `the dome: one stays with you (${dome.after.mates} teammates)`);
await p.screenshot({ path: shot('v2446-dome-taken.png'), timeout: 120000 });
const folk = await p.evaluate(() => {
  let v = null,
    s = null;
  window.__game.scene.traverse(o => {
    if (o.parent?.name === 'post:dome' && o.name === 'post:people') v = o.visible;
    if (o.parent?.name === 'post:dome' && o.name === 'post:sign') s = o.visible;
  });
  return { v, s };
});
check(folk.v === false && folk.s === false, 'the dome: the pen is empty and its sign is down');
const hq = await take('sunyat', SY(0, 82));
check(hq.after.ops >= 3, `the command post: its maps put the outposts within 2 km on yours (${hq.after.ops})`);
const dep = await take('tobacco', TB(0, -66));
check(
  dep.after.stash.rice === (dep.before.stash.rice || 0) + 8 &&
    dep.after.stash.water === (dep.before.stash.water || 0) + 8,
  `the depot: rice ×8 and water ×8 at the shelter (${JSON.stringify(dep.after.stash)})`,
);
const radarAt = async () =>
  p.evaluate(() => {
    let r = null;
    window.__game.scene.traverse(o => {
      if (o.name === 'post:radar') r = o.rotation.y;
    });
    return r;
  });
const r0 = await radarAt();
await p.waitForTimeout(600);
check((await radarAt()) !== r0, 'the radar turns while 101 is held');
const t1 = await take('t101', T1(0, 62));
const shade = await p.evaluate(
  O => [window.__game.postShade(O[0] + 600, O[1] + 700), window.__game.postShade(O[0] + 1300, O[1])],
  by.t101.O,
);
check(shade[0] && !shade[1], `101: within 1.2 km no drone picks you out, beyond it they do (${shade})`);
const r1 = await radarAt();
await p.waitForTimeout(600);
check((await radarAt()) === r1, 'the radar has stopped');
await at(T1(-30, -112), 3000, 'v2446-t101-taken.png');
await at(SY(-17, 34), 3000, 'v2446-sunyat-hall.png');
await at(TB(14.8, 10), 3000, 'v2446-tobacco-court.png');
// (a crate at the depot can be searched)
const pr = await p.evaluate(async P => {
  const c = P.find(q => q.id === 'tobacco').conts[0];
  window.__game.tp(c.p[0], c.p[1] + 1.2);
  await new Promise(r => setTimeout(r, 1200));
  return document.getElementById('prompt')?.textContent || '';
}, P0);
console.log('   prompt:', pr);
check(/彈藥箱|搜刮|Search|Ammunition/i.test(pr), 'the depot: its crates can be searched');

// saved and continued: still taken, nobody stands guard again
await p.evaluate(() => window.__game.save());
await p.reload();
await p.waitForSelector('button[data-a="cont"]', { state: 'visible', timeout: 600000 });
await p.click('button[data-a="cont"]');
await p.waitForFunction(() => window.__game?.started() && !document.getElementById('entry-loading'), null, {
  timeout: 300000,
});
await at(DO(-30, 30), 4000);
const back = await posts();
check(
  back.every(q => q.taken),
  `after continuing, all four are still taken (${back.map(q => q.id + ':' + q.taken).join(', ')})`,
);
check(back.find(q => q.id === 'dome').spawned === 0, 'nobody stands guard at the dome again');
const grp = await p.evaluate(() => window.__game.survGroup().map(g => g.id));
check(grp.includes('dome1') && grp.includes('dome2'), 'the two from the dome are still at the shelter');
// a new game: the posts are held again
await p.reload();
await pickRole(p, { g: 'f', skipIntro: true });
const fresh = await posts();
check(
  fresh.every(q => !q.taken),
  'a new game: the posts are held again',
);
await ctx.close();

// phone
const ph = await b.newContext({ ...devices['Pixel 7'] });
const q = await ph.newPage();
watch(q);
await q.goto(url);
await pickRole(q, { g: 'f', skipIntro: true });
for (const [name, xz] of [
  ['by the pen', VIEW.dome[1]],
  ['in front of the command post', VIEW.sunyat[0]],
  ['by 101', VIEW.t101[0]],
]) {
  const r = await q.evaluate(async c => {
    const g = window.__game;
    g.setMin(11 * 60);
    g.player.hp = 100;
    g.tp(c[0], c[1]);
    await new Promise(r => setTimeout(r, 5000));
    return g.rinfo();
  }, xz);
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
console.log('v24.46 the occupation posts: all checks passed');
