// Manual check: bundled and run by scripts/checks/modules.mjs (nothing imports it)
// v24.42.2 the collision grid moved out of core/main.ts: segments go into the 8 m buckets and the nav grid, queries
// see them, removal undoes both, and a temple-square building (setSegOff) leaves no walls.
import { addSeg, removeSeg, nearSegs, los, shotRay, segs, grid, setCollisionNav, setSegOff, CELL } from './collision';
import type { Seg, V2 } from './world';

let fails = 0;
const ok = (c: boolean, m: string) => (console.log(c ? '  ok  ' : '  FAIL', m), c || fails++);

// a wall across x = 5 from z = -10 to z = 10, spanning several 8 m cells
const wall: Seg = { a: [5, -10], b: [5, 10] };
// a sandbag line (low cover, 1 m) across x = 15
const bags: Seg = { a: [15, -3], b: [15, 3] };
const marks: string[] = [];
setCollisionNav({ markSeg: (a: V2, b: V2, d: number) => marks.push(`${a.join(',')}>${b.join(',')}:${d}`) } as any);

addSeg(wall);
addSeg(bags, true);
ok(segs.length === 2 && segs[0] === wall && segs[1] === bags, 'segments are kept in order');
ok(bags.low === true && bags.h === 1, 'low cover gets low = true and chest height 1 m');
ok(wall.h === undefined, 'a wall has no height (it stops everything)');
const cells = [...grid.entries()].filter(([, a]) => a.includes(wall)).map(([k]) => k);
ok(
  cells.length === Math.floor(10 / CELL) - Math.floor(-10 / CELL) + 1,
  `the wall is in every cell it spans (${cells})`,
);
ok(nearSegs(4, 0).has(wall) && !nearSegs(60, 0).has(wall), 'nearSegs sees the wall near it, not far away');
ok(!los([0, 0], [10, 0]) && los([0, 0], [0, 20]), 'line of sight is blocked by the wall only when crossing it');
ok(!los([10, 0], [20, 0]), 'line of sight is blocked by low cover too');
// bullets: a wall always stops them; low cover only where the ray passes below its top; own cover is ignored
ok(Math.abs(shotRay([0, 0], [10, 0], 1.2, 1.2) - 0.5) < 1e-9, 'a bullet stops at the wall (halfway)');
ok(shotRay([10, 0], [20, 0], 1.25, 1.25) === 1, 'a standing shot passes over 1 m sandbags');
ok(Math.abs(shotRay([10, 0], [20, 0], 0.75, 0.75) - 0.5) < 1e-9, 'a crouched shot hits the sandbags');
ok(shotRay([14.5, 0], [20, 0], 0.75, 0.75, 1.0) === 1, 'cover within 1 m of the shooter is ignored');
ok(marks.length === 2 && marks.every(m => m.endsWith(':1')), 'adding marks the nav grid once per segment');

removeSeg(wall);
ok(segs.length === 1 && segs[0] === bags, 'removal takes it out of the list');
ok(![...grid.values()].some(a => a.includes(wall)), 'and out of every cell');
ok(los([0, 0], [10, 0]), 'line of sight is clear again');
ok(marks[2] === '5,-10>5,10:-1', 'removal unmarks the nav grid');

setSegOff(true);
const ghost: Seg = { a: [30, 0], b: [30, 5] };
addSeg(ghost);
setSegOff(false);
ok(!segs.includes(ghost) && !nearSegs(30, 2).has(ghost) && marks.length === 3, 'setSegOff: no walls, no nav marks');

setCollisionNav(null);
const later: Seg = { a: [40, 0], b: [40, 5] };
addSeg(later);
ok(segs.includes(later) && marks.length === 3, 'without a nav grid, segments only go into the collision grid');

if (fails) throw new Error(`${fails} check(s) failed`);
export {};
