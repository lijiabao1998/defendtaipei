// Manual check: npx tsx src/map/tiles/manager.check.ts  (not bundled; nothing imports it)
import { on } from '../../core/bus';
import { TileManager } from './manager';
import { keyOf } from './grid';

let fails = 0;
const ok = (c: boolean, m: string) => (console.log(c ? '  ok  ' : '  FAIL', m), c || fails++);
const live = new Set<string>();
const ev: string[] = [];
on('tileLoaded', e => ev.push(`L${e.tx},${e.tz},${e.lod}`));
on('tileUnloaded', e => ev.push(`U${e.tx},${e.tz}`));
let reject = false;
const m = new TileManager<string>({
  load: (x, z, l) => {
    if (reject) return Promise.reject(new Error('fail'));
    const k = `${x},${z},${l}`;
    live.add(k);
    return k;
  },
  unload: (_x, _z, o) => void live.delete(o),
});
m.budget = 1e9;
m.update(0, 0);
ok(ev.includes('L0,0,0') && ev.some(s => s.endsWith(',1')) && ev.some(s => s.endsWith(',2')), 'tileLoaded lod 0/1/2');
ok(live.size === m.tiles.size, `loaded ${live.size}`);
reject = true; // every LOD change now fails asynchronously
m.update(1500, 0);
await new Promise(r => setTimeout(r, 0));
const leaked = [...live].filter(k => !m.tiles.has(k.split(',').slice(0, 2).join(',')));
ok(leaked.length === 0, `no leaked objects after failed loads (${leaked.length})`);
ok(
  ev.some(s => s.startsWith('U')),
  'tileUnloaded emitted',
);
// a tile whose first load fails, or that is dropped before its first load finishes, must not emit tileUnloaded
const m2 = new TileManager<string>({
  load: (x, z) => (x === 0 && z === 0 ? Promise.reject(new Error('fail')) : new Promise<string>(() => {})),
  unload: () => {},
});
m2.budget = 1e9;
ev.length = 0;
m2.update(0, 0);
await new Promise(r => setTimeout(r, 0));
m2.update(100000, 0); // drop all still-pending tiles
await new Promise(r => setTimeout(r, 0));
ok(ev.filter(s => s.startsWith('U')).length === 0, `no tileUnloaded for never-loaded tiles (${ev.length})`);
m2.clear();
m.clear();
ok(live.size === 0, `clear leaves ${live.size}`);

// A synchronous failure during a LOD transition must clean up the old tile and allow retry.
let throwSync = false;
const syncLive = new Set<string>();
const syncEvents: string[] = [];
const stopLoaded = on('tileLoaded', e => syncEvents.push(`L${e.tx},${e.tz},${e.lod}`));
const stopUnloaded = on('tileUnloaded', e => syncEvents.push(`U${e.tx},${e.tz}`));
let clock3 = 0;
const m3 = new TileManager<string>(
  {
    has: (x, z) => x === 0 && z === 0,
    load: (_x, _z, lod) => {
      if (throwSync) throw new Error('synchronous load failure');
      syncLive.add(lod);
      return lod;
    },
    unload: (_x, _z, obj) => void syncLive.delete(obj),
  },
  { now: () => clock3 },
);
m3.update(0, 0);
throwSync = true;
m3.update(1000, 0);
ok(m3.tiles.size === 0 && syncLive.size === 0, 'synchronous LOD failure releases previous tile');
ok(syncEvents.join('|') === 'L0,0,0|U0,0', 'synchronous failure reports unload only for the loaded tile');
throwSync = false;
// v24.43.1 not on the very next update: a failed tile waits out retryMs first
m3.update(1000, 0);
ok(m3.tiles.size === 0 && syncLive.size === 0, 'a failed tile is not asked for again at once');
clock3 += m3.retryMs + 1;
m3.update(1000, 0);
ok(syncLive.has('mid') && syncEvents[syncEvents.length - 1] === 'L0,0,1', 'tile can retry after synchronous failure');
m3.clear();
stopLoaded();
stopUnloaded();

// v24.43.1 an asynchronous failure (a fetch that does not come back: offline, a server error) is asked for again only
// after retryMs, however many updates come in between, and loads once the network is back
let clock4 = 0,
  calls4 = 0,
  offline = true;
const m4 = new TileManager<string>(
  {
    has: (x, z) => x === 0 && z === 0,
    load: () => {
      calls4++;
      return offline ? Promise.reject(new Error('offline')) : Promise.resolve('ok');
    },
    unload: () => {},
  },
  { now: () => clock4 },
);
const frame = async () => {
  m4.update(0, 0);
  await new Promise(r => setTimeout(r, 0));
  clock4 += 16;
};
for (let i = 0; i < 60; i++) await frame(); // about one second of frames
ok(calls4 === 1, `no re-request while it waits (${calls4} loads in ${clock4} ms of updates)`);
clock4 = m4.retryMs + 100;
await frame();
ok(calls4 === 2, `asked again once the wait is over (${calls4})`);
offline = false;
for (let i = 0; i < 10; i++) await frame();
ok(calls4 === 2, `and then waits again (${calls4})`);
clock4 = 2 * m4.retryMs + 300;
await frame();
ok(calls4 === 3 && m4.tiles.get(keyOf(0, 0))?.obj === 'ok', `loads when the network is back (${calls4})`);
for (let i = 0; i < 10; i++) await frame();
ok(calls4 === 3, `a loaded tile is not asked for again (${calls4})`);
m4.clear();
if (fails) throw new Error(`${fails} check(s) failed`);
export {};
