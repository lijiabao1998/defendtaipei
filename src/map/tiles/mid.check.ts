// Bundled and run by scripts/checks/modules.mjs (nothing imports it).
// v24.43 the FPV skyline: footprint masses face outwards whichever way a footprint is drawn, carry their colour, and
// the tile manager can stop at a distance.
import * as THREE from 'three';
import { midFootprints } from './mid';
import { lodFor, LOD_DROP } from './lod';
import { TileManager } from './manager';
import { skylineHeight } from './height';

let fails = 0;
const ok = (c: boolean, m: string) => (console.log(c ? '  ok  ' : '  FAIL', m), c || fails++);

// an L-shaped footprint (concave), drawn both ways round
const L: [number, number][] = [
  [0, 0],
  [20, 0],
  [20, 8],
  [8, 8],
  [8, 20],
  [0, 20],
];
for (const [name, pts] of [
  ['as drawn', L],
  ['reversed', [...L].reverse()],
] as const) {
  const g = midFootprints([{ pts: pts as [number, number][], h: 12, c: 0xff8000 }]);
  const p = g.attributes.position as THREE.BufferAttribute;
  const col = g.attributes.color as THREE.BufferAttribute;
  const tri = p.count / 3;
  let wallsOut = 0,
    walls = 0,
    roofUp = 0,
    roof = 0;
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    n = new THREE.Vector3(),
    m = new THREE.Vector3();
  for (let t = 0; t < tri; t++) {
    a.fromBufferAttribute(p, t * 3);
    b.fromBufferAttribute(p, t * 3 + 1);
    c.fromBufferAttribute(p, t * 3 + 2);
    n.subVectors(b, a).cross(m.subVectors(c, a)).normalize();
    if (Math.abs(n.y) > 0.9) {
      roof++;
      if (n.y > 0) roofUp++;
      continue;
    }
    walls++;
    // outward: a point just outside the wall along its normal is outside the footprint
    const mid = new THREE.Vector3().add(a).add(b).add(c).divideScalar(3).addScaledVector(n, 0.5);
    const inside = (() => {
      let ins = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, zi] = pts[i],
          [xj, zj] = pts[j];
        if (zi > mid.z !== zj > mid.z && mid.x < ((xj - xi) * (mid.z - zi)) / (zj - zi) + xi) ins = !ins;
      }
      return ins;
    })();
    if (!inside) wallsOut++;
  }
  ok(walls === 12 && wallsOut === walls, `${name}: 12 wall triangles, all facing out (${wallsOut}/${walls})`);
  ok(roof === 4 && roofUp === roof, `${name}: the roof is triangulated and faces up (${roofUp}/${roof})`);
  let orange = true;
  for (let i = 0; i < col.count; i++)
    if (Math.abs(col.getX(i) - 1) > 1e-6 || Math.abs(col.getZ(i)) > 1e-6) orange = false;
  ok(col.count === p.count && orange, `${name}: every vertex carries the building colour`);
}

ok(lodFor(600, undefined, 700) === 'mid' && lodFor(701, undefined, 700) === null, 'a drop distance cuts off tiles');
ok(lodFor(720, 'mid', 700) === 'mid' && lodFor(733, 'mid', 700) === null, 'the drop distance keeps its hysteresis');
ok(lodFor(3000) === 'far' && LOD_DROP === 4000, 'without one, the old 4 km drop applies');

// the skyline's manager: one LOD, so moving never rebuilds a tile for crossing 500 m; reload builds one tile again
{
  const loads: string[] = [];
  const live = new Set<string>();
  let n = 0;
  const m = new TileManager<string>(
    {
      load: (tx, tz, lod) => {
        const o = `${tx},${tz},${lod},${n++}`;
        loads.push(o);
        live.add(o);
        return o;
      },
      unload: (_tx, _tz, o) => void live.delete(o),
    },
    { drop: 900, single: true },
  );
  m.budget = 1e9;
  m.update(0, 0);
  const first = loads.length;
  ok(first > 0 && loads.every(s => s.split(',')[2] === 'mid'), `single: every tile loads as 'mid' (${first})`);
  m.update(300, 0); // the near ones are now past 500 m, new ones come into range
  ok(
    loads
      .slice(first)
      .every(
        s => !loads.slice(0, first).some(f => f.split(',').slice(0, 2).join() === s.split(',').slice(0, 2).join()),
      ),
    'single: moving loads only tiles new to the range',
  );
  const before = loads.length;
  m.reload(0, 0);
  ok(!m.tiles.has('0,0') && live.size === m.tiles.size, 'reload unloads the tile at once');
  m.update(300, 0);
  ok(loads.length === before + 1 && loads[before].startsWith('0,0,'), 'the next update builds it again');
  m.clear();
  ok(live.size === 0, 'clear unloads everything');
}

// heights follow the district builder: data levels win (capped by footprint size), else 3–5 / 6–8 storeys
ok(skylineHeight({ l: 4 }, 400, 0.5) === 3.8 + 3 * 3.2, 'data levels: 4 storeys');
ok(skylineHeight({ l: 30 }, 64, 0.5) === 3.8 + 5 * 3.2, 'a narrow footprint cannot carry 30 storeys');
ok(skylineHeight({}, 400, 0) === 3.8 + 2 * 3.2, 'no data, small: 3 storeys at r = 0');
ok(skylineHeight({}, 2000, 0.99) === 3.8 + 8 * 3.2, 'no data, big: 9 storeys at r ≈ 1');

if (fails) throw new Error(`${fails} check(s) failed`);
export {};
