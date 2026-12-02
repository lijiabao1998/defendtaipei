// v24.42.2 the wall / cover collision grid, moved out of core/main.ts: every wall and cover segment in the world, an
// 8 m bucket grid over them, and the queries the game makes against it (nearby segments, line of sight, bullet rays
// that pass over low cover). Behaviour is unchanged; main.ts imports these instead of defining them.
import type { Nav } from '../systems/nav';
import { segInter } from './geom';
import type { Seg, V2 } from './world';

/** every collision segment currently in the world (walls, doors, furniture, cover) */
export const segs: Seg[] = [];
export const CELL = 8;
/** `${floor(x / CELL)},${floor(z / CELL)}` → the segments that touch that cell */
export const grid = new Map<string, Seg[]>();
export const gk = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;

// The navigation grid is built after the initial collision geometry; from then on every added / removed segment also
// marks it. Before that (and if there is none) segments only go into the collision grid.
let nav: Nav | null = null;
export function setCollisionNav(n: Nav | null) {
  nav = n;
}
/** v24.15 true while a building that stands on a temple square is generated: it leaves no walls behind */
let segOff = false;
export function setSegOff(v: boolean) {
  segOff = v;
}

export function addSeg(s: Seg, low = false) {
  if (segOff) return;
  if (low) s.low = true;
  if (low && s.h == null) s.h = 1.0; // sandbags / jersey barriers / hedges: chest-high cover
  segs.push(s);
  nav?.markSeg(s.a, s.b, 1);
  const x0 = Math.min(s.a[0], s.b[0]),
    x1 = Math.max(s.a[0], s.b[0]),
    z0 = Math.min(s.a[1], s.b[1]),
    z1 = Math.max(s.a[1], s.b[1]);
  for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++)
    for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) {
      const k = x + ',' + z;
      (grid.get(k) || grid.set(k, []).get(k)!).push(s);
    }
}
export function removeSeg(s: Seg) {
  nav?.markSeg(s.a, s.b, -1);
  const x0 = Math.min(s.a[0], s.b[0]),
    x1 = Math.max(s.a[0], s.b[0]),
    z0 = Math.min(s.a[1], s.b[1]),
    z1 = Math.max(s.a[1], s.b[1]);
  for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++)
    for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) {
      const a = grid.get(x + ',' + z);
      const i = a ? a.indexOf(s) : -1;
      if (i >= 0) a!.splice(i, 1);
    }
  const j = segs.indexOf(s);
  if (j >= 0) segs.splice(j, 1);
}
/** the segments in the 3×3 cells around (x, z) */
export function nearSegs(x: number, z: number) {
  const out = new Set<Seg>();
  const cx = Math.floor(x / CELL),
    cz = Math.floor(z / CELL);
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const a = grid.get(cx + i + ',' + (cz + j));
      if (a) a.forEach(s => out.add(s));
    }
  return out;
}
/** true when no segment (wall or cover, at any height) crosses p→q */
export function los(p: V2, q: V2) {
  const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const n = Math.ceil(d / (CELL * 0.5)) + 1;
  const seen = new Set<Seg>();
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = grid.get(gk(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t));
    if (!a) continue;
    for (const s of a) {
      if (seen.has(s)) continue;
      seen.add(s);
      if (segInter(p, q, s.a, s.b)) return false;
    }
  }
  return true;
}
// v21.4 cover shooting
// Bullets are a 2-D ray against the wall/cover segments with a height: walls (h undefined) always stop it, cover
// (cars 1.45 m, sandbags / barriers / hedges 1 m, trunks) only where the ray passes below its top. Cover within `own`
// metres of the shooter is ignored (you fire over / lean around your own cover). Returns the clear fraction (1 = hit).
export function shotRay(p: V2, q: V2, ys: number, yt: number, own = 1.0) {
  const dx = q[0] - p[0],
    dz = q[1] - p[1];
  const d = Math.hypot(dx, dz) || 1;
  const n = Math.ceil(d / (CELL * 0.5)) + 1;
  const seen = new Set<Seg>();
  let best = 1;
  for (let i = 0; i <= n; i++) {
    const a = grid.get(gk(p[0] + dx * (i / n), p[1] + dz * (i / n)));
    if (!a) continue;
    for (const s of a) {
      if (seen.has(s)) continue;
      seen.add(s);
      const ex = s.b[0] - s.a[0],
        ez = s.b[1] - s.a[1];
      const den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((s.a[0] - p[0]) * ez - (s.a[1] - p[1]) * ex) / den,
        u = ((s.a[0] - p[0]) * dz - (s.a[1] - p[1]) * dx) / den;
      if (t < 0 || t > best || u < 0 || u > 1 || t * d < own) continue;
      if (s.h != null && ys + (yt - ys) * t > s.h) continue;
      best = t;
    }
  }
  return best;
}
