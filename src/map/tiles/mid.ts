// Mid/far LOD geometry builders (three.js). Mid: one merged mesh of extruded footprint boxes per tile.
// Far: a coarse terrain grid. Skyline colour blocks come with baked tile data in a later PR.
import * as THREE from 'three';
import type { V2 } from './types';

/** merge building footprints into one extruded-box geometry (axis-aligned bbox per footprint) */
export function midBuildings(blds: { pts: V2[]; h: number }[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (const b of blds) {
    let x0 = Infinity,
      z0 = Infinity,
      x1 = -Infinity,
      z1 = -Infinity;
    for (const [x, z] of b.pts) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
    }
    const h = b.h;
    quad([x0, h, z0], [x0, h, z1], [x1, h, z1], [x1, h, z0]); // roof
    quad([x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1]);
    quad([x1, 0, z0], [x0, 0, z0], [x0, h, z0], [x1, h, z0]);
    quad([x1, 0, z1], [x1, 0, z0], [x1, h, z0], [x1, h, z1]);
    quad([x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** v24.43 mid LOD from the real footprints: walls along every edge, a triangulated flat roof, one colour per building
 *  (0xRRGGBB). Non-indexed, so every wall and the roof get flat normals. Footprints that cannot be triangulated keep
 *  their walls. */
export function midFootprints(blds: { pts: V2[]; h: number; c: number }[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  for (const b of blds) {
    const n = b.pts.length;
    if (n < 3) continue;
    c.setHex(b.c);
    const before = pos.length;
    // walls: wind them so the outside faces out, whichever way the footprint is drawn
    let A = 0;
    for (let i = 0; i < n; i++) A += b.pts[i][0] * b.pts[(i + 1) % n][1] - b.pts[(i + 1) % n][0] * b.pts[i][1];
    const ccw = A > 0;
    for (let i = 0; i < n; i++) {
      const [ax, az] = b.pts[i];
      const [bx, bz] = b.pts[(i + 1) % n];
      const p = ccw ? [bx, bz, ax, az] : [ax, az, bx, bz];
      pos.push(p[0], 0, p[1], p[2], 0, p[3], p[2], b.h, p[3], p[0], 0, p[1], p[2], b.h, p[3], p[0], b.h, p[1]);
    }
    const tris = THREE.ShapeUtils.triangulateShape(
      b.pts.map(([x, z]) => new THREE.Vector2(x, z)),
      [],
    );
    for (const t of tris) {
      // the triangulator picks its own winding, so turn each roof triangle to face up (normal y > 0)
      const [p0, p1, p2] = t.map(i => b.pts[i]);
      const up = (p1[1] - p0[1]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[1] - p0[1]) > 0;
      for (const q of up ? [p0, p1, p2] : [p0, p2, p1]) pos.push(q[0], b.h, q[1]);
    }
    for (let i = before; i < pos.length; i += 3) col.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** far LOD: (n+1)² vertex terrain grid over one tile, heights from a sampler (flat by default) */
export function farTerrain(
  x0: number,
  z0: number,
  size: number,
  n = 4,
  hAt: (x: number, z: number) => number = () => 0,
) {
  const g = new THREE.PlaneGeometry(size, size, n, n);
  g.rotateX(-Math.PI / 2);
  g.translate(x0 + size / 2, 0, z0 + size / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, hAt(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  return g;
}
