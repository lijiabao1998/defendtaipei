// v24.44 台北101, built from photographs and OpenStreetMap. The tower stands where OSM puts it (way 198637969, the footprint of
// the tower; heights from its building:part ways: level 90 at 386 m, the 91F deck to 390.6, the top floors to 439, the
// roof to 448, the spire to 508). Its shape follows published descriptions and a photo from 象山 (Wikipedia, only looked
// at): a pedestal of 25 storeys leaning inwards, a band with one coin (古錢) on each face where pedestal and tower meet,
// eight modules of eight storeys that lean outwards 7°, each with a rim and a 如意 under it in the middle of every face,
// a narrower top in tiers, the roof and the spire. Green-grey glass in panels of 1.5 m by one 4.2 m storey; the corners
// are notched. The mall (台北101購物中心, way 64566862, 30 m) wraps the tower's west and north, with the long 如意 skylight
// on its roof (way 615183624); a 25 m podium (ways 1159328963/4) skirts the tower. Shop names are generic.
// The ground floor of the mall and the tower's lobby is one walk-in landmark: shops, a supermarket, a food court, the
// lift core; every shop can be searched. From a drone or through a scope the tower is also drawn beyond the fog
// (drawFar): the street fog would hide it at 160 m, and from anywhere in Taipei you can see 101.
import * as THREE from 'three';
import type { LandCont, WalkIn } from './landmarks';

type V2 = [number, number];
type V3 = [number, number, number];
type Geo = THREE.BufferGeometry;

const D2R = Math.PI / 180;
/** heights (m) and half widths (face to face / 2) of the tower */
export const T101 = {
  base: 110,
  band: 118,
  mod: 33.5,
  lv90: 386,
  deck: 390.6,
  top: 439,
  roof: 448,
  tip: 508,
  ground: 27,
  baseTop: 23,
  modB: 19.5,
};
const MOD_T = T101.modB + T101.mod * Math.tan(7 * D2R);
const PANEL_U = 24, // the glass texture is 16 panels of 1.5 m …
  PANEL_V = 33.6; // … by 8 storeys of 4.2 m
const NL = String.fromCharCode(10);

// ---------------------------------------------------------------------------------------------------------------------
// geometry: flat-shaded triangles with uv, collected per material
export class Buf {
  p: number[] = [];
  n: number[] = [];
  u: number[] = [];
  c: number[] = [];
  /** quad a b c d (in order around it); the side facing `out` is the front */
  quad(a: V3, b: V3, c: V3, d: V3, out: V3, ua: V2, ub: V2, uc: V2, ud: V2, col = 0xffffff) {
    let n = cross(sub(b, a), sub(c, a));
    if (len(n) < 1e-9) n = cross(sub(c, a), sub(d, a));
    if (dot(n, out) < 0) {
      [b, d] = [d, b];
      [ub, ud] = [ud, ub];
      n = [-n[0], -n[1], -n[2]];
    }
    const l = len(n) || 1;
    n = [n[0] / l, n[1] / l, n[2] / l];
    this.tri(a, b, c, ua, ub, uc, n, col);
    this.tri(a, c, d, ua, uc, ud, n, col);
  }
  tri(a: V3, b: V3, c: V3, ua: V2, ub: V2, uc: V2, n: V3, col = 0xffffff) {
    const C = new THREE.Color(col);
    for (const [v, w] of [
      [a, ua],
      [b, ub],
      [c, uc],
    ] as [V3, V2][]) {
      this.p.push(v[0], v[1], v[2]);
      this.n.push(n[0], n[1], n[2]);
      this.u.push(w[0], w[1]);
      this.c.push(C.r, C.g, C.b);
    }
  }
  /** a geometry already built elsewhere (non-indexed after this), tinted */
  add(g: Geo, col = 0xffffff) {
    const q = g.index ? g.toNonIndexed() : g;
    if (!q.attributes.normal) q.computeVertexNormals();
    const P = q.attributes.position,
      N = q.attributes.normal,
      U = q.attributes.uv;
    const C = new THREE.Color(col);
    for (let i = 0; i < P.count; i++) {
      this.p.push(P.getX(i), P.getY(i), P.getZ(i));
      this.n.push(N.getX(i), N.getY(i), N.getZ(i));
      this.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
      this.c.push(C.r, C.g, C.b);
    }
  }
  geo(): Geo | null {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
}
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);

/** the tower's plan at half width h: a square whose corners are notched (12 points, going round) */
export function sec(h: number, n = h * 0.11): V2[] {
  const q: V2[] = [
    [h, h - n],
    [h - n, h - n],
    [h - n, h],
  ];
  const out: V2[] = [];
  for (let k = 0; k < 4; k++)
    for (const p of q) {
      let [x, z] = p;
      for (let r = 0; r < k; r++) [x, z] = [-z, x];
      out.push([x, z]);
    }
  return out;
}
/** sides between plan A at y0 and plan B at y1 (same point count) */
export function sides(B: Buf, A: V2[], y0: number, Bp: V2[], y1: number, col = 0xffffff) {
  const per = (S: V2[]) => {
    const s = [0];
    for (let i = 0; i < S.length; i++) {
      const a = S[i],
        b = S[(i + 1) % S.length];
      s.push(s[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    return s;
  };
  const sa = per(A),
    sb = per(Bp);
  for (let i = 0; i < A.length; i++) {
    const j = (i + 1) % A.length;
    const a: V3 = [A[i][0], y0, A[i][1]],
      b: V3 = [A[j][0], y0, A[j][1]],
      c: V3 = [Bp[j][0], y1, Bp[j][1]],
      d: V3 = [Bp[i][0], y1, Bp[i][1]];
    const mx = (A[i][0] + A[j][0]) / 2,
      mz = (A[i][1] + A[j][1]) / 2;
    B.quad(
      a,
      b,
      c,
      d,
      [mx, 0, mz],
      [sa[i] / PANEL_U, y0 / PANEL_V],
      [sa[i + 1] / PANEL_U, y0 / PANEL_V],
      [sb[i + 1] / PANEL_U, y1 / PANEL_V],
      [sb[i] / PANEL_U, y1 / PANEL_V],
      col,
    );
  }
}
/** a flat cap over plan S at height y, facing up (1) or down (-1) */
export function cap(B: Buf, S: V2[], y: number, up: 1 | -1, col = 0xffffff) {
  const tri = THREE.ShapeUtils.triangulateShape(
    S.map(p => new THREE.Vector2(p[0], p[1])),
    [],
  );
  for (const [i, j, k] of tri) {
    const a: V3 = [S[i][0], y, S[i][1]],
      b: V3 = [S[j][0], y, S[j][1]],
      c: V3 = [S[k][0], y, S[k][1]];
    let n = cross(sub(b, a), sub(c, a));
    const flip = n[1] * up < 0;
    n = [0, up, 0];
    if (flip) B.tri(a, c, b, [a[0] / 8, a[2] / 8], [c[0] / 8, c[2] / 8], [b[0] / 8, b[2] / 8], n, col);
    else B.tri(a, b, c, [a[0] / 8, a[2] / 8], [b[0] / 8, b[2] / 8], [c[0] / 8, c[2] / 8], n, col);
  }
}
/** a flat face over a ring with holes, facing up */
export function capHoles(B: Buf, outer: V2[], holes: V2[][], y: number, col: number, us = 8) {
  const tri = THREE.ShapeUtils.triangulateShape(
    outer.map(p => new THREE.Vector2(p[0], p[1])),
    holes.map(h => h.map(p => new THREE.Vector2(p[0], p[1]))),
  );
  const all = [...outer, ...holes.flat()];
  for (const [i, j, k] of tri) {
    const a = all[i],
      b = all[j],
      c = all[k];
    // facing up: (b - a) × (c - a) has a positive y
    const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0;
    const [p, q] = up ? [b, c] : [c, b];
    B.tri(
      [a[0], y, a[1]],
      [p[0], y, p[1]],
      [q[0], y, q[1]],
      [a[0] / us, a[1] / us],
      [p[0] / us, p[1] / us],
      [q[0] / us, q[1] / us],
      [0, 1, 0],
      col,
    );
  }
}
export const slab = (B: Buf, S: V2[], y0: number, y1: number, col = 0xffffff) => {
  sides(B, S, y0, S, y1, col);
  cap(B, S, y1, 1, col);
  cap(B, S, y0, -1, col);
};
const frustum = (B: Buf, h0: number, y0: number, h1: number, y1: number) => sides(B, sec(h0), y0, sec(h1), y1);
/** a round section (n sides) */
export const ring = (r: number, n = 16): V2[] =>
  Array.from({ length: n }, (_, i) => [Math.cos((i / n) * 2 * Math.PI) * r, Math.sin((i / n) * 2 * Math.PI) * r] as V2);

/** outward unit normals of a ring's edges, whichever way it winds */
export function edgeNormals(P: V2[]): V2[] {
  let A = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[i],
      b = P[(i + 1) % P.length];
    A += a[0] * b[1] - b[0] * a[1];
  }
  const s = A > 0 ? 1 : -1;
  return P.map((a, i) => {
    const b = P[(i + 1) % P.length];
    const dx = b[0] - a[0],
      dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return [(s * dz) / l, (-s * dx) / l] as V2;
  });
}
/** the ring pushed out by d (mitred corners, a sharp one no further than 3 d) */
export function outset(P: V2[], d: number): V2[] {
  const N = edgeNormals(P);
  return P.map((p, i) => {
    const a = N[(i + P.length - 1) % P.length],
      b = N[i];
    const k = Math.max(0.12, 1 + a[0] * b[0] + a[1] * b[1]);
    let mx = (a[0] + b[0]) / k,
      mz = (a[1] + b[1]) / k;
    const m = Math.hypot(mx, mz);
    if (m > 3) {
      mx *= 3 / m;
      mz *= 3 / m;
    }
    return [p[0] + mx * d, p[1] + mz * d] as V2;
  });
}
/** upright walls round a ring from y0 to y1, the texture repeating every su metres along it and sv up */
export function prism(B: Buf, P: V2[], y0: number, y1: number, col = 0xffffff, su = PANEL_U, sv = PANEL_V) {
  const N = edgeNormals(P);
  let s = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[i],
      b = P[(i + 1) % P.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.05) continue;
    B.quad(
      [a[0], y0, a[1]],
      [b[0], y0, b[1]],
      [b[0], y1, b[1]],
      [a[0], y1, a[1]],
      [N[i][0], 0, N[i][1]],
      [s / su, y0 / sv],
      [(s + l) / su, y0 / sv],
      [(s + l) / su, y1 / sv],
      [s / su, y1 / sv],
      col,
    );
    s += l;
  }
}

/** half width of the tower's outer face at height y (for things fixed on it) */
export function halfAt(y: number) {
  if (y <= T101.base) return T101.ground + (T101.baseTop - T101.ground) * (y / T101.base);
  if (y <= T101.band) return 23.8;
  if (y <= T101.lv90) {
    const f = ((y - T101.band) % T101.mod) / T101.mod;
    return T101.modB + (MOD_T - T101.modB) * f;
  }
  return 14;
}

/** 如意: two curls over a short stem, in a face's plane (x across, y up), w wide */
function ruyiShape(w: number) {
  const s = new THREE.Shape();
  const r = w * 0.27;
  s.moveTo(0, -w * 0.55);
  s.lineTo(w * 0.09, -w * 0.12);
  s.absarc(r * 0.95, r * 0.25, r, Math.PI * 1.15, Math.PI * 2.85, false);
  s.absarc(0, r * 0.95, r * 0.9, -0.1, Math.PI + 0.1, false);
  s.absarc(-r * 0.95, r * 0.25, r, Math.PI * 0.15, Math.PI * 1.85, false);
  s.lineTo(-w * 0.09, -w * 0.12);
  s.lineTo(0, -w * 0.55);
  return s;
}
/** 古錢: a disc with a square hole */
function coinShape(r: number) {
  const s = new THREE.Shape();
  s.absarc(0, 0, r, 0, Math.PI * 2, false);
  const h = new THREE.Path();
  const a = r * 0.3;
  h.moveTo(-a, -a);
  h.lineTo(-a, a);
  h.lineTo(a, a);
  h.lineTo(a, -a);
  h.lineTo(-a, -a);
  s.holes.push(h);
  return s;
}
/** a flat ornament on face k (0 +x, 1 +z, 2 -x, 3 -z) at height y, standing off the face by off */
function onFace(g: Geo, k: number, y: number, off: number) {
  g.translate(0, y, 0);
  // the shape is drawn in x/y and extruded along +z: put +z outwards on face k
  const ry = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][k];
  g.applyMatrix4(new THREE.Matrix4().makeRotationY(ry));
  const d = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ][k];
  g.translate(d[0] * off, 0, d[1] * off);
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// textures
export function canvasTex(w: number, h: number, f: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  f(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
let sd = 101;
const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
/** 16 panels × 8 storeys of green-grey glass: the spandrel at each floor darker, mullions light */
const glassTex = () =>
  canvasTex(256, 256, c => {
    for (let r = 0; r < 8; r++)
      for (let k = 0; k < 16; k++) {
        const v = 114 + rr() * 22;
        c.fillStyle = `rgb(${v * 0.78},${v},${v * 0.97})`;
        c.fillRect(k * 16, r * 32, 16, 32);
        // sky caught in the upper part of a pane
        c.fillStyle = `rgba(200,222,226,${0.1 + rr() * 0.12})`;
        c.fillRect(k * 16, r * 32, 16, 12);
        c.fillStyle = 'rgba(36,52,52,.45)';
        c.fillRect(k * 16, r * 32 + 25, 16, 7);
      }
    c.fillStyle = 'rgba(200,210,205,.55)';
    for (let k = 0; k < 16; k++) c.fillRect(k * 16, 0, 1, 256);
    for (let r = 0; r < 8; r++) c.fillRect(0, r * 32 + 25, 256, 1);
  });
/** the same grid: which panes are lit at night (offices, some floors more than others) */
const litTex = () =>
  canvasTex(256, 256, c => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 8; r++) {
      const busy = rr() < 0.45 ? 0.6 : 0.15;
      for (let k = 0; k < 16; k++) {
        if (rr() > busy) continue;
        const w = 200 + rr() * 55;
        c.fillStyle = rr() < 0.7 ? `rgb(${w},${w * 0.88},${w * 0.66})` : `rgb(${w * 0.85},${w * 0.95},${w})`;
        c.fillRect(k * 16 + 1, r * 32 + 2, 14, 22);
      }
    }
  });
/** 信義's apartment towers: tiled walls, 4 bays × 8 storeys of 3.3 m (14 m × 26.4 m); a window and a slab line per
 *  storey, every other bay a balcony with its rail */
const aptTex = () =>
  canvasTex(256, 256, c => {
    for (let r = 0; r < 8; r++)
      for (let k = 0; k < 4; k++) {
        const x = k * 64,
          y = r * 32,
          v = 206 + rr() * 16;
        c.fillStyle = `rgb(${v},${v * 0.985},${v * 0.955})`;
        c.fillRect(x, y, 64, 32);
        const bal = (k + r) % 2 === 0;
        c.fillStyle = bal ? '#4a5254' : '#3c4649';
        c.fillRect(x + 8, y + 5, 48, bal ? 23 : 18);
        c.fillStyle = 'rgba(190,210,214,.22)';
        c.fillRect(x + 8, y + 5, 48, 6);
        c.fillStyle = 'rgba(200,200,196,.8)';
        c.fillRect(x + 31, y + 5, 2, bal ? 23 : 18);
        if (bal) {
          c.fillStyle = 'rgba(150,150,144,.85)';
          c.fillRect(x + 6, y + 19, 52, 9);
          c.fillStyle = 'rgba(70,72,70,.5)';
          for (let b = 0; b < 52; b += 4) c.fillRect(x + 6 + b, y + 19, 1, 9);
        }
      }
    c.fillStyle = 'rgba(150,146,138,.55)';
    for (let r = 0; r < 8; r++) c.fillRect(0, r * 32 + 30, 256, 2);
  });
/** the same grid at night: a home lit here and there, warm bulbs and the white tubes Taipei likes */
const aptLitTex = () =>
  canvasTex(256, 256, c => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 8; r++)
      for (let k = 0; k < 4; k++) {
        if (rr() > 0.3) continue;
        const bal = (k + r) % 2 === 0;
        const w = 190 + rr() * 50;
        c.fillStyle = rr() < 0.5 ? `rgb(${w},${w * 0.86},${w * 0.62})` : `rgb(${w * 0.88},${w * 0.96},${w})`;
        c.fillRect(k * 64 + 9, r * 32 + 6, rr() < 0.4 ? 22 : 46, bal ? 12 : 16);
      }
  });
/** mall, upper floors: pale stone panels with a band of dark glass per 5 m storey (12 m × 10 m) */
const mallTex = () =>
  canvasTex(256, 256, c => {
    c.fillStyle = '#c9c2b4';
    c.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 2; r++) {
      c.fillStyle = '#3a4448';
      c.fillRect(0, r * 128 + 40, 256, 46);
      c.fillStyle = 'rgba(170,195,200,.25)';
      c.fillRect(0, r * 128 + 40, 256, 14);
      c.fillStyle = 'rgba(80,80,74,.6)';
      for (let k = 0; k < 8; k++) c.fillRect(k * 32, r * 128 + 40, 2, 46);
      c.fillStyle = 'rgba(120,112,100,.5)';
      c.fillRect(0, r * 128 + 126, 256, 2);
    }
    for (let k = 0; k < 4; k++) {
      c.fillStyle = 'rgba(120,112,100,.35)';
      c.fillRect(k * 64, 0, 2, 256);
    }
  });
/** mall and lobby, street storey: tall shop windows in dark frames (12 m × 6 m) */
const shopTex = () =>
  canvasTex(256, 128, c => {
    c.fillStyle = '#2b3236';
    c.fillRect(0, 0, 256, 128);
    for (let k = 0; k < 4; k++) {
      c.fillStyle = '#56666b';
      c.fillRect(k * 64 + 4, 10, 56, 104);
      c.fillStyle = 'rgba(210,225,228,.22)';
      c.fillRect(k * 64 + 4, 10, 56, 30);
    }
    c.fillStyle = '#bdb6a8';
    c.fillRect(0, 0, 256, 8);
    c.fillRect(0, 116, 256, 12);
  });
const shopLitTex = () =>
  canvasTex(256, 128, c => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, 256, 128);
    for (let k = 0; k < 4; k++) {
      c.fillStyle = '#e8c890';
      c.fillRect(k * 64 + 6, 12, 52, 100);
    }
  });
const floorTex = () =>
  canvasTex(128, 128, c => {
    c.fillStyle = '#b9b2a6';
    c.fillRect(0, 0, 128, 128);
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) {
        const v = 172 + rr() * 26;
        c.fillStyle = `rgb(${v},${v * 0.97},${v * 0.92})`;
        c.fillRect(k * 32 + 1, r * 32 + 1, 30, 30);
      }
  });
function signTex(text: string, bg: string, fg: string) {
  const t = canvasTex(512, 96, c => {
    c.fillStyle = bg;
    c.fillRect(0, 0, 512, 96);
    c.fillStyle = fg;
    c.font = 'bold 58px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 256, 50);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// ---------------------------------------------------------------------------------------------------------------------
// plan of the ground floor (local metres, origin at the tower's centre; +x east, +z south)
/** the mall (OSM way 64566862, simplified) */
export const MALL: V2[] = [
  [-96, 22],
  [-57, 22],
  [-57, -13.5],
  [-29, -13.5],
  [-29, -29],
  [-12, -29],
  [-11.5, -56.5],
  [26, -56],
  [26, -95.5],
  [-94, -97],
];
/** the tower with its podium and the west annex (ways 198637969, 1159328963/4, simplified) */
export const PODIUM: V2[] = [
  [-57, -13.5],
  [-29, -13.5],
  [-29, -29],
  [15.5, -29],
  [15.5, -31.5],
  [32.5, -31.5],
  [32.5, 32.5],
  [-33, 32.5],
  [-33, 14],
  [-57, 14],
];
export const T101_BOX: [number, number, number, number] = [-96.5, 33, -97.5, 33];
export function pipL(p: V2, poly: V2[]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i],
      [xj, zj] = poly[j];
    if (zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
export const inT101 = (x: number, z: number) => pipL([x, z], MALL) || pipL([x, z], PODIUM);

const DOOR_H = 3.4,
  GF = 6;
/** one wall from a to b: openings [t0, t1] along it (metres from a) are doors up to DOOR_H */
type Wall = { a: V2; b: V2; doors: number[]; h: number; y0?: number; inner?: boolean; own: V2[] };

type Shop = { label: string; items: Record<string, number>; col: number };
const SHOPS: Shop[] = [
  { label: '超市', items: { can: 2, noodle: 2, water: 2, cracker: 1, rawrice: 2, peanutcan: 1 }, col: 0x3f7a4a },
  { label: '藥妝店', items: { pill: 2, bandage: 2, mask: 2, tissue: 2 }, col: 0x3a6fa8 },
  { label: '戶外用品', items: { poncho: 1, umbrella: 1, cstove: 1, butane: 2 }, col: 0x7a5a2a },
  { label: '3C 賣場', items: { battery: 3, powerbank: 1, radio: 1 }, col: 0x2a3a4a },
  { label: '服飾店', items: { cloth: 3, umbrella: 1 }, col: 0x8a5a6a },
  { label: '咖啡店', items: { coffee: 2, bread: 1, milktea: 1 }, col: 0x5a3a2a },
  { label: '書店', items: { battery: 1, snack: 1, tissue: 1 }, col: 0x6a5a3a },
  { label: '便利商店', items: { snack: 2, water: 2, cupnoodle: 2, sausage: 1, tea: 1 }, col: 0x2f6a5a },
  { label: '精品店', items: { cloth: 1, tissue: 1 }, col: 0x1f1f22 },
  { label: '鐘錶行', items: { battery: 2 }, col: 0x3a3226 },
  { label: '麵包店', items: { bread: 3, milktea: 1 }, col: 0x9a6a3a },
  { label: '運動用品', items: { sport: 2, water: 1, poncho: 1 }, col: 0x2a5a8a },
];

// ---------------------------------------------------------------------------------------------------------------------
export type T101Built = {
  conts: LandCont[];
  walk: WalkIn;
  stats: { tris: number; meshes: number; towers: number };
  /** per frame: night 0..1, the city's power, seconds, the game's day (1…) */
  tick: (night: number, power: boolean, t: number, day: number) => void;
  /** true while a drone or a scope looks: the tower's own haze (far()) instead of the street fog */
  farMode: (on: boolean) => void;
  /** draw the tower beyond the camera's far plane: call between clearing and drawing the scene */
  drawFar: (r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, fog: THREE.Color, rain: number) => void;
  /** the main scene's sun and sky light, which the far pass copies */
  setLights: (l: { sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight }) => void;
};

/** what the tower looks like near and far: shared uniforms */
const U = {
  far: { value: 0 },
  tau: { value: 4200 },
  hazeC: { value: new THREE.Color(0x9aa4ac) },
};
/** v24.44 the tower's own materials: through the base hook (occlusion.ts), then (1) in a drone or scope view the street
 *  fog is replaced by a long haze, as in drawFar, so the tower does not jump at the camera's far plane; (2) from the
 *  street camera a wide hole is cut through the tower above the podium (25 m) around the player, who would otherwise
 *  be hidden behind hundreds of metres of glass anywhere north-west of it */
function towerMat<M extends THREE.Material>(m: M, wide: boolean): M {
  const base = THREE.Material.prototype.onBeforeCompile;
  m.onBeforeCompile = function (this: THREE.Material, sh, r) {
    base.call(this, sh, r);
    sh.uniforms.uFar = U.far;
    sh.uniforms.uTau = U.tau;
    sh.fragmentShader =
      'uniform float uFar;' +
      NL +
      'uniform float uTau;' +
      NL +
      sh.fragmentShader.replace(
        '#include <fog_fragment>',
        '#ifdef USE_FOG' +
          NL +
          'float fogFactor = uFar > 0.5 ? clamp(1.0 - exp(-vFogDepth / uTau), 0.0, 0.96) : smoothstep(fogNear, fogFar, vFogDepth);' +
          NL +
          'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);' +
          NL +
          '#endif',
      );
    if (wide && sh.fragmentShader.includes('uniform vec3 uOccP;'))
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>' +
          NL +
          `if (isOrthographic && uOccOn > 0.5) {
             vec3 tW = cameraPosition + transpose(mat3(viewMatrix)) * (-vViewPosition);
             vec3 tD = transpose(mat3(viewMatrix)) * vec3(0.0, 0.0, 1.0);
             vec3 tQ = tW - uOccP;
             float tA = dot(tQ, tD);
             float tR = length(tQ - tD * tA);
             if (tA > 3.0 && tW.y > 25.5 && tR < 17.0) {
               if (tR < 13.0 || mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) > 0.5) discard;
             }
           }`,
      );
  };
  m.customProgramCacheKey = () => 't101' + (wide ? 'w' : '');
  m.userData.cut = true;
  return m;
}
/** materials for the far pass: lit by its own two lights, hazed by distance, no fog, no occlusion */
function farMat<M extends THREE.Material>(m: M): M {
  m.userData.noOcc = true;
  m.onBeforeCompile = sh => {
    sh.uniforms.uTau = U.tau;
    sh.uniforms.uHazeC = U.hazeC;
    sh.fragmentShader =
      'uniform float uTau;' +
      NL +
      'uniform vec3 uHazeC;' +
      NL +
      sh.fragmentShader.replace(
        '#include <dithering_fragment>',
        '#include <dithering_fragment>' +
          NL +
          'gl_FragColor.rgb = mix(gl_FragColor.rgb, uHazeC, clamp(1.0 - exp(-length(vViewPosition) / uTau), 0.0, 0.97));',
      );
  };
  m.customProgramCacheKey = () => 't101far';
  return m;
}

// ---------------------------------------------------------------------------------------------------------------------
/** v24.44 信義區的高樓 (index.json, landmark t101, field t, written by scripts/towers.mjs): one row per building or
 *  building part, [height, y0, flags, tint, x0, z0, x1, z1, …] in metres from 101's centre, walls from y0 up.
 *  flags 4: over a district building, which the district builder still makes as before (ground floor, door, shops,
 *  rooms, at most 14 storeys); the tower stands 1.1 m outside its walls from y0 = 3.8, so the district's own upper
 *  storeys vanish inside. flags 2: a footprint the district leaves empty (over 8000 m²), with shopfronts and walls to
 *  the street. Neither: a part standing on another row's roof. flags 1: tiled flats in one of STONES, else glass in one of TINTS. */
export type TowerRow = number[];
const TINTS = [0xffffff, 0xb4c8ec, 0xd9d2c4, 0x93a3a8];
/** the apartment towers' tiles: off-white, sand, grey, the brownish pink of older 信義 blocks */
const STONES = [0xffffff, 0xeadfcc, 0xcfd2d4, 0xdcc6b6];

export function buildT101(g: THREE.Group, addSeg: (a: V2, b: V2) => void, rows: TowerRow[] = []): T101Built {
  sd = 101;
  const glass = new Buf(),
    top = new Buf(),
    band = new Buf(),
    orn = new Buf(),
    coin = new Buf(),
    mallUp = new Buf(),
    shopF = new Buf(),
    roof = new Buf(),
    vault = new Buf(),
    plaster = new Buf(),
    floor = new Buf(),
    props = new Buf(),
    signs: { geo: Geo; tex: THREE.Texture }[] = [];

  // ---- the tower ----
  // (the lowest 25 m are inside the podium)
  frustum(glass, halfAt(25), 25, T101.baseTop, T101.base);
  slab(band, sec(23.8), T101.base, T101.band);
  for (let k = 0; k < 4; k++) {
    // the coin where pedestal and tower meet (one on each face)
    const cg = new THREE.ExtrudeGeometry(coinShape(6.2), { depth: 1.1, bevelEnabled: false, curveSegments: 14 });
    coin.add(onFace(cg, k, (T101.base + T101.band) / 2, 23.8 - 0.2));
  }
  for (let i = 0; i < 8; i++) {
    const y0 = T101.band + i * T101.mod,
      y1 = y0 + T101.mod;
    frustum(glass, T101.modB, y0, MOD_T, y1);
    // the rim, and a 如意 hanging under it in the middle of every face
    slab(band, sec(MOD_T + 0.7), y1 - 0.35, y1 + 0.85);
    for (let k = 0; k < 4; k++) {
      const rg = new THREE.ExtrudeGeometry(ruyiShape(4.4), { depth: 0.6, bevelEnabled: false, curveSegments: 6 });
      orn.add(onFace(rg, k, y1 - 2.9, halfAt(y1 - 2.9) + 0.05));
    }
  }
  // 91F deck, then the top in four narrowing tiers, the roof and the spire
  slab(band, sec(16.5, 2), T101.lv90, T101.deck);
  const tiers: [number, number, number, number][] = [
    [T101.deck, 402, 12.6, 14.2],
    [402.8, 413.2, 11.8, 13.1],
    [414, 424.4, 11, 12.1],
    [425.2, T101.top, 10.2, 11],
  ];
  for (const [y0, y1, h0, h1] of tiers) {
    sides(top, sec(h0), y0, sec(h1), y1);
    slab(band, sec(h1 + 0.6), y1 - 0.2, y1 + 0.8);
  }
  sides(band, ring(7.4), T101.top, ring(6.6), T101.roof);
  cap(band, ring(6.6), T101.roof, 1);
  slab(band, ring(8.2), T101.top + 2.6, T101.top + 3.4);
  sides(band, ring(2.3, 10), T101.roof, ring(1.5, 10), 470);
  sides(band, ring(1.5, 10), 470, ring(0.35, 10), T101.tip);
  for (const y of [458, 476, 492]) slab(band, ring(y < 470 ? 2.8 : 1.9, 10), y, y + 1.2);

  // ---- podium (25 m) and mall (30 m): walls with doors, roofs ----
  const walls: Wall[] = [];
  const W = (a: V2, b: V2, h: number, doors: number[] = [], y0 = 0, inner = false) =>
    walls.push({ a, b, doors, h, y0, inner, own: h === 25 ? PODIUM : MALL });
  // mall, outer walls (doors are the centre of a 4 m opening, metres from a)
  W([-96, 22], [-57, 22], 30, [19]);
  W([-57, 22], [-57, 14], 30);
  W([-12, -29], [-11.5, -56.5], 30, [14]);
  W([-11.5, -56.5], [26, -56], 30, [20]);
  W([26, -56], [26, -95.5], 30, [20]);
  W([26, -95.5], [-94, -97], 30, [35, 80]);
  W([-94, -97], [-96, 22], 30, [35, 84]);
  // the mall stands 5 m over the podium where they meet
  W([-57, 14], [-57, -13.5], 30, [], 25);
  W([-57, -13.5], [-29, -13.5], 30, [], 25);
  W([-29, -13.5], [-29, -29], 30, [], 25);
  W([-29, -29], [-12, -29], 30, [], 25);
  // podium, outer walls
  W([-12, -29], [15.5, -29], 25, [14]);
  W([15.5, -29], [15.5, -31.5], 25);
  W([15.5, -31.5], [32.5, -31.5], 25, [8.5]);
  W([32.5, -31.5], [32.5, 32.5], 25, [31.5]);
  W([32.5, 32.5], [-33, 32.5], 25, [20.5, 44.5]);
  W([-33, 32.5], [-33, 14], 25);
  W([-33, 14], [-57, 14], 25, [5]);
  // inside: where mall and podium meet (wide openings), one storey
  W([-57, 14], [-57, -13.5], GF, [13.5], 0, true);
  W([-57, -13.5], [-29, -13.5], GF, [14], 0, true);
  W([-29, -13.5], [-29, -29], GF, [7.5], 0, true);
  W([-29, -29], [-12, -29], GF, [8.5], 0, true);
  const DW = 4;
  for (const w of walls) {
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const ux = (w.b[0] - w.a[0]) / L,
      uz = (w.b[1] - w.a[1]) / L;
    // outward: away from the outline the wall belongs to
    const mx = (w.a[0] + w.b[0]) / 2,
      mz = (w.a[1] + w.b[1]) / 2;
    let nx = uz,
      nz = -ux;
    if (pipL([mx + nx * 0.5, mz + nz * 0.5], w.own)) ((nx = -nx), (nz = -nz));
    const at = (t: number): V2 => [w.a[0] + ux * t, w.a[1] + uz * t];
    const wide = w.inner ? 6 : DW;
    const gaps = w.doors.map(t => [t - wide / 2, t + wide / 2] as [number, number]);
    const solid: [number, number][] = [];
    let t = 0;
    for (const [g0, g1] of gaps) {
      if (g0 > t) solid.push([t, g0]);
      t = g1;
    }
    if (L > t) solid.push([t, L]);
    // collision (only for the storey you walk in)
    if ((w.y0 ?? 0) === 0) for (const [t0, t1] of solid) addSeg(at(t0), at(t1));
    const y0 = w.y0 ?? 0;
    const quad = (B: Buf, t0: number, t1: number, ya: number, yb: number, out: V3, us: number, vs: number) => {
      const p = at(t0),
        q = at(t1);
      B.quad(
        [p[0], ya, p[1]],
        [q[0], ya, q[1]],
        [q[0], yb, q[1]],
        [p[0], yb, p[1]],
        out,
        [t0 / us, ya / vs],
        [t1 / us, ya / vs],
        [t1 / us, yb / vs],
        [t0 / us, yb / vs],
      );
    };
    if (w.inner) {
      for (const s of [1, -1]) {
        const o: V3 = [nx * s, 0, nz * s];
        for (const [t0, t1] of solid) quad(plaster, t0, t1, 0, w.h, o, 4, 4);
        for (const [g0, g1] of gaps) quad(plaster, g0, g1, DOOR_H + 1, w.h, o, 4, 4);
      }
      continue;
    }
    const out: V3 = [nx, 0, nz];
    const tall = w.h === 25 ? glass : mallUp;
    if (y0 > 0) {
      quad(mallUp, 0, L, y0, w.h, out, 12, 10);
      continue;
    }
    // street storey: shop windows (doors are openings in it), above: the facade
    for (const [t0, t1] of solid) quad(shopF, t0, t1, 0, GF, out, 12, 6);
    for (const [g0, g1] of gaps) quad(shopF, g0, g1, DOOR_H, GF, out, 12, 6);
    if (tall === glass) {
      // the podium is the tower's own glass
      const p = at(0),
        q = at(L);
      glass.quad(
        [p[0], GF, p[1]],
        [q[0], GF, q[1]],
        [q[0], w.h, q[1]],
        [p[0], w.h, p[1]],
        out,
        [0, GF / PANEL_V],
        [L / PANEL_U, GF / PANEL_V],
        [L / PANEL_U, w.h / PANEL_V],
        [0, w.h / PANEL_V],
      );
    } else quad(mallUp, 0, L, GF, w.h, out, 12, 10);
    // the inside of the street storey, and a dark frame round each door
    for (const [t0, t1] of solid) quad(plaster, t0, t1, 0, GF, [-nx, 0, -nz], 4, 4);
    for (const [g0, g1] of gaps) {
      for (const tt of [g0, g1]) {
        const p = at(tt);
        const f = new THREE.BoxGeometry(0.3, DOOR_H, 0.5);
        f.rotateY(Math.atan2(ux, uz));
        f.translate(p[0], DOOR_H / 2, p[1]);
        props.add(f, 0x2a2d30);
      }
      // the sign over a door: the tower's name over the lobby doors, the mall's over the mall's
      const c = at((g0 + g1) / 2);
      const sg = new THREE.PlaneGeometry(5.2, 0.95);
      sg.rotateY(Math.atan2(nx, nz));
      sg.translate(c[0] + nx * 0.12, DOOR_H + 1.1, c[1] + nz * 0.12);
      signs.push({
        geo: sg,
        tex: w.h === 25 ? SIGN_TOWER() : SIGN_MALL(),
      });
    }
  }
  cap(roof, MALL, 30, 1);
  cap(roof, PODIUM, 25, 1);
  // the 如意 skylight on the mall's roof (OSM way 615183624: 30 to 42 m), a long curved vault of green glass
  {
    const V: V2[] = [
      [-83.5, -73],
      [-70.4, -54.2],
      [-54.7, -37.7],
      [-39.7, -25.7],
      [-37.4, -34.7],
      [-30.3, -39.1],
      [-24.6, -40.4],
      [-31.2, -49.7],
      [-46.2, -66.6],
      [-63.5, -81.4],
      [-69.9, -85.9],
      [-73.9, -81.4],
      [-78.6, -76.8],
    ];
    const cx = V.reduce((s, p) => s + p[0], 0) / V.length,
      cz = V.reduce((s, p) => s + p[1], 0) / V.length;
    const inset = (k: number) => V.map(p => [cx + (p[0] - cx) * k, cz + (p[1] - cz) * k] as V2);
    sides(vault, V, 30, inset(0.82), 37);
    sides(vault, inset(0.82), 37, inset(0.45), 42);
    cap(vault, inset(0.45), 42, 1);
  }

  // ---- inside: floors, shops, the supermarket, the food court, the lift core ----
  cap(floor, MALL, 0.03, 1);
  cap(floor, PODIUM, 0.03, 1);
  const conts: LandCont[] = [];
  let ci = 0;
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, col: number, ry = 0) => {
    const b = new THREE.BoxGeometry(w, h, d);
    if (ry) b.rotateY(ry);
    b.translate(x, y, z);
    props.add(b, col);
  };
  const seg = (ax: number, az: number, bx: number, bz: number) => addSeg([ax, az], [bx, bz]);
  /** an inner wall (both faces), one storey */
  const inWall = (ax: number, az: number, bx: number, bz: number) => {
    seg(ax, az, bx, bz);
    const L = Math.hypot(bx - ax, bz - az);
    const nx = (bz - az) / L,
      nz = -(bx - ax) / L;
    for (const s of [1, -1]) {
      plaster.quad(
        [ax + nx * 0.08 * s, 0, az + nz * 0.08 * s],
        [bx + nx * 0.08 * s, 0, bz + nz * 0.08 * s],
        [bx + nx * 0.08 * s, 4.6, bz + nz * 0.08 * s],
        [ax + nx * 0.08 * s, 4.6, az + nz * 0.08 * s],
        [nx * s, 0, nz * s],
        [0, 0],
        [L / 4, 0],
        [L / 4, 1.15],
        [0, 1.15],
      );
    }
  };
  /** a shop unit: side walls, a front with a 6 m opening, shelves, a counter, something to search */
  const unit = (x0: number, z0: number, x1: number, z1: number, front: 'n' | 's' | 'e' | 'w', shop: Shop) => {
    // side walls
    if (front === 'n' || front === 's') {
      inWall(x0, z0, x0, z1);
      inWall(x1, z0, x1, z1);
      const zf = front === 'n' ? z0 : z1,
        m = (x0 + x1) / 2;
      inWall(x0, zf, m - 3, zf);
      inWall(m + 3, zf, x1, zf);
      const zb = front === 'n' ? z1 - 0.5 : z0 + 0.5;
      box(x1 - x0 - 1.2, 1.9, 0.6, m, 0.95, zb, shop.col);
      box(2.6, 1.0, 0.8, m - 2, 0.5, (z0 + z1) / 2, 0xd9d4c8);
      box(0.6, 1.5, (z1 - z0) * 0.5, x0 + 0.7, 0.75, (z0 + z1) / 2, shop.col);
      conts.push({ id: `lmk_101_${ci++}`, p: [m + 1.5, (z0 + z1) / 2], label: shop.label, items: { ...shop.items } });
    } else {
      inWall(x0, z0, x1, z0);
      inWall(x0, z1, x1, z1);
      const xf = front === 'w' ? x0 : x1,
        m = (z0 + z1) / 2;
      inWall(xf, z0, xf, m - 3);
      inWall(xf, m + 3, xf, z1);
      const xb = front === 'w' ? x1 - 0.5 : x0 + 0.5;
      box(0.6, 1.9, z1 - z0 - 1.2, xb, 0.95, m, shop.col);
      box(0.8, 1.0, 2.6, (x0 + x1) / 2, 0.5, m - 2, 0xd9d4c8);
      box((x1 - x0) * 0.5, 1.5, 0.6, (x0 + x1) / 2, 0.75, z0 + 0.7, shop.col);
      conts.push({ id: `lmk_101_${ci++}`, p: [(x0 + x1) / 2, m + 1.5], label: shop.label, items: { ...shop.items } });
    }
  };
  let si = 1; // the supermarket (0) is its own room
  const next = () => SHOPS[1 + (si++ % (SHOPS.length - 1))];
  // north row, along the north wall (12 m deep); the bays at the two north doors are entrance halls
  for (let x = -90; x < 20; x += 10) if (x !== -10 && x !== -60) unit(x, -95.2, x + 10, -83, 's', next());
  // the north band's south row, facing the plaza side
  unit(-10, -68, 0, -56.8, 'n', next());
  unit(14, -68, 24, -56.8, 'n', next());
  // west row, along the west wall; the bay at the west door is a hall
  for (let z = -54; z < 16; z += 10) if (z !== -14) unit(-94.5, z, -83, z + 10, 'e', next());
  // inner row of the west band (the annex passage at z ≈ 0 stays open)
  for (let z = -50; z < -10; z += 10) unit(-69, z, -58, z + 10, 'w', next());
  // the supermarket: shelves in rows, doors north and south
  {
    const [x0, z0, x1, z1] = [-55, -50, -33, -20];
    inWall(x0, z0, -47, z0);
    inWall(-41, z0, x1, z0);
    inWall(x0, z1, -47, z1);
    inWall(-41, z1, x1, z1);
    inWall(x0, z0, x0, z1);
    inWall(x1, z0, x1, z1);
    for (let k = 0; k < 5; k++) {
      const x = x0 + 3.2 + k * 3.8;
      box(1.0, 1.7, 18, x, 0.85, (z0 + z1) / 2, k % 2 ? 0x4f7a5a : 0x7a6a4a);
      seg(x, (z0 + z1) / 2 - 9, x, (z0 + z1) / 2 + 9);
    }
    box(5, 1.1, 1.2, -39, 0.55, z1 - 2.2, 0xd9d4c8);
    conts.push({ id: `lmk_101_${ci++}`, p: [x0 + 5.1, -35], label: SHOPS[0].label, items: { ...SHOPS[0].items } });
    conts.push({
      id: `lmk_101_${ci++}`,
      p: [x0 + 12.7, -30],
      label: '超市後場',
      items: { can: 2, rawrice: 3, water: 2 },
    });
  }
  // the food court: tables under the skylight's end, counters along its east side
  {
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 4; j++) {
        const x = -27 + i * 4.2,
          z = -52 + j * 4.4;
        box(1.2, 0.75, 1.2, x, 0.375, z, 0xb8b0a0);
        box(0.5, 0.45, 0.5, x - 1, 0.225, z, 0x6a6a6a);
        box(0.5, 0.45, 0.5, x + 1, 0.225, z, 0x6a6a6a);
      }
    box(9, 1.1, 1.2, -22, 0.55, -35.5, 0xd9d4c8);
    seg(-26.5, -35.5, -17.5, -35.5);
    conts.push({
      id: `lmk_101_${ci++}`,
      p: [-24, -34.2],
      label: '美食街',
      items: { bento: 1, chicken: 1, tea: 2, milktea: 1 },
    });
    conts.push({ id: `lmk_101_${ci++}`, p: [-19.5, -34.2], label: '美食街', items: { oden: 1, rice: 1, egg: 2 } });
  }
  // the atrium of the north band: escalators up to the dead second floor, planters
  {
    for (const [x, z, ry] of [
      [-40, -76, 0],
      [-30, -76, Math.PI],
    ] as [number, number, number][]) {
      const e = new THREE.BoxGeometry(1.4, 0.5, 11);
      e.rotateX(-0.48);
      e.rotateY(ry);
      e.translate(x, 2.9, z);
      props.add(e, 0x8a8f94);
      seg(x - 0.8, z - 5.5, x - 0.8, z + 5.5);
      seg(x + 0.8, z - 5.5, x + 0.8, z + 5.5);
    }
    for (const x of [-52, -18]) box(3, 0.7, 3, x, 0.35, -75.5, 0x6a7a5a);
  }
  // the tower's lobby: the lift core in the middle, the security desk, a coffee bar; a shop in the west annex
  {
    const C = 9;
    box(2 * C, GF, 2 * C, 0, GF / 2, 0, 0x8c8f8a);
    for (const [ax, az, bx, bz] of [
      [-C, -C, C, -C],
      [C, -C, C, C],
      [C, C, -C, C],
      [-C, C, -C, -C],
    ])
      seg(ax, az, bx, bz);
    // lift doors on the core's faces
    for (let k = 0; k < 4; k++)
      for (const o of [-5, -1.7, 1.7, 5]) {
        const d = new THREE.BoxGeometry(2.4, 3, 0.12);
        d.translate(o, 1.5, C + 0.06);
        d.rotateY((k * Math.PI) / 2);
        props.add(d, 0x5a5f64);
      }
    box(6, 1.1, 1.4, 14, 0.55, 22, 0x3a3a3a);
    seg(11, 21.3, 17, 21.3);
    conts.push({
      id: `lmk_101_${ci++}`,
      p: [14, 20],
      label: '大樓保全台',
      items: { battery: 2, radio: 1, bandage: 1 },
    });
    box(4, 1.1, 1.2, -18, 0.55, 24, 0x6a4a32);
    conts.push({ id: `lmk_101_${ci++}`, p: [-18, 22], label: '大廳咖啡吧', items: { coffee: 1, bread: 1, water: 1 } });
    // (the passage from the mall's west band, z ≈ 0, and the annex's street door stay clear)
    unit(
      -55,
      4.5,
      -45,
      13,
      'e',
      SHOPS.find(s => s.label === '便利商店')!,
    );
  }

  // ---- 信義區的高樓 (rows: see TowerRow) ----
  const tGlass = new Buf(),
    tApt = new Buf();
  let nTowers = 0;
  for (const r of rows) {
    const [H, y0, flags, tint] = r;
    const P: V2[] = [];
    for (let i = 4; i + 1 < r.length; i += 2) P.push([r[i], r[i + 1]]);
    if (P.length < 3 || H < y0 + 3) continue;
    nTowers++;
    // over a district building: outside its walls and what hangs on them (鐵窗 cages up to 0.9 m, sign blades,
    // air conditioners), so its own storeys vanish inside
    const Q = flags & 4 ? outset(P, 1.1) : P;
    let yb = y0;
    if (flags & 2) {
      // a footprint the district leaves empty: shopfronts and a wall to the street
      yb = Math.min(GF, H - 1.2);
      prism(shopF, Q, 0, yb, 0xffffff, 12, 6);
      for (let i = 0; i < P.length; i++) addSeg(P[i], P[(i + 1) % P.length]);
    }
    if (H - 1.2 > yb + 0.1) {
      if (flags & 1) prism(tApt, Q, yb, H - 1.2, STONES[tint % STONES.length], 14, 26.4);
      else prism(tGlass, Q, yb, H - 1.2, TINTS[tint % TINTS.length]);
    }
    // the crown, the roof and (on the tall ones) a plant room
    const C = outset(Q, 0.25);
    prism(band, C, H - 1.2, H + 0.6);
    cap(roof, C, H + 0.6, 1);
    if (H > 70) {
      const cx = Q.reduce((s, p) => s + p[0], 0) / Q.length,
        cz = Q.reduce((s, p) => s + p[1], 0) / Q.length;
      const M = Q.map(p => [cx + (p[0] - cx) * 0.5, cz + (p[1] - cz) * 0.5] as V2);
      prism(roof, M, H + 0.6, H + 4.6);
      cap(roof, M, H + 4.6, 1);
    }
  }

  // ---- materials and meshes ----
  const gTex = glassTex(),
    lTex = litTex();
  const glassM = towerMat(
    new THREE.MeshStandardMaterial({
      map: gTex,
      roughness: 0.3,
      metalness: 0.2,
      emissive: 0xffe6b8,
      emissiveMap: lTex,
      emissiveIntensity: 0,
    }),
    true,
  );
  const tGlassM = towerMat(
    new THREE.MeshStandardMaterial({
      map: gTex,
      vertexColors: true,
      roughness: 0.3,
      metalness: 0.2,
      emissive: 0xffe6b8,
      emissiveMap: lTex,
      emissiveIntensity: 0,
    }),
    true,
  );
  const aptM = towerMat(
    new THREE.MeshStandardMaterial({
      map: aptTex(),
      vertexColors: true,
      roughness: 0.8,
      emissive: 0xffffff,
      emissiveMap: aptLitTex(),
      emissiveIntensity: 0,
    }),
    true,
  );
  const topM = towerMat(
    new THREE.MeshStandardMaterial({
      map: gTex,
      roughness: 0.3,
      metalness: 0.2,
      emissive: 0xffffff,
      emissiveIntensity: 0,
    }),
    true,
  );
  const bandM = towerMat(new THREE.MeshStandardMaterial({ color: 0xb7bcb7, roughness: 0.5, metalness: 0.3 }), true);
  const ornM = towerMat(
    new THREE.MeshStandardMaterial({
      color: 0xeef0ea,
      roughness: 0.35,
      metalness: 0.4,
      emissive: 0xfff2d8,
      emissiveIntensity: 0,
    }),
    true,
  );
  const coinM = towerMat(new THREE.MeshStandardMaterial({ color: 0x59636a, roughness: 0.4, metalness: 0.5 }), true);
  const mallM = towerMat(new THREE.MeshStandardMaterial({ map: mallTex(), roughness: 0.75 }), false);
  const shopM = towerMat(
    new THREE.MeshStandardMaterial({
      map: shopTex(),
      roughness: 0.4,
      emissive: 0xffffff,
      emissiveMap: shopLitTex(),
      emissiveIntensity: 0,
    }),
    false,
  );
  const roofM = towerMat(new THREE.MeshStandardMaterial({ color: 0x8e918d, roughness: 0.9 }), false);
  const vaultM = towerMat(new THREE.MeshStandardMaterial({ color: 0x6f918a, roughness: 0.22, metalness: 0.45 }), false);
  const plasterM = towerMat(
    new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.85, side: THREE.DoubleSide }),
    false,
  );
  const floorM = new THREE.MeshStandardMaterial({ map: floorTex(), roughness: 0.35 });
  const propsM = towerMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), false);
  let tris = 0,
    meshes = 0;
  const towerGeo: [Geo, THREE.Material, string][] = [];
  const mk = (B: Buf, m: THREE.Material, name: string, shadow = true, far = false) => {
    const geo = B.geo();
    if (!geo) return;
    const me = new THREE.Mesh(geo, m);
    me.name = 't101:' + name;
    me.castShadow = shadow;
    me.receiveShadow = true;
    g.add(me);
    tris += geo.attributes.position.count / 3;
    meshes++;
    if (far) towerGeo.push([geo, m, name]);
  };
  mk(glass, glassM, 'glass', true, true);
  mk(tGlass, tGlassM, 'towers', true, true);
  mk(tApt, aptM, 'flats', true, true);
  mk(top, topM, 'top', true, true);
  mk(band, bandM, 'band', true, true);
  mk(orn, ornM, 'ruyi', false, true);
  mk(coin, coinM, 'coin', false, true);
  mk(mallUp, mallM, 'mall', true, true);
  mk(shopF, shopM, 'shopfront', true);
  mk(roof, roofM, 'roof', false, true);
  mk(vault, vaultM, 'skylight', false, true);
  mk(plaster, plasterM, 'inside', false);
  mk(floor, floorM, 'floor', false);
  mk(props, propsM, 'props', true);
  for (const s of signs) {
    const sm = towerMat(
      new THREE.MeshStandardMaterial({ map: s.tex, emissive: 0xffffff, emissiveMap: s.tex, emissiveIntensity: 0.12 }),
      false,
    );
    const me = new THREE.Mesh(s.geo, sm);
    me.name = 't101:sign';
    g.add(me);
    meshes++;
    tris += 2;
  }
  // aviation lights: the spire's tip, the roof, the deck's corners (red, blinking, seen from anywhere)
  const avP: number[] = [0, T101.tip + 0.5, 0];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    avP.push(Math.cos(a) * 7, T101.roof + 0.5, Math.sin(a) * 7);
    avP.push(Math.cos(a) * 22, T101.deck + 0.5, Math.sin(a) * 22);
    avP.push(Math.cos(a) * 33, T101.lv90 - 1, Math.sin(a) * 33);
  }
  const avG = new THREE.BufferGeometry();
  avG.setAttribute('position', new THREE.Float32BufferAttribute(avP, 3));
  const avM = new THREE.PointsMaterial({ color: 0xff2a14, size: 4, sizeAttenuation: false, fog: false });
  const av = new THREE.Points(avG, avM);
  av.name = 't101:aviation';
  av.visible = false;
  av.frustumCulled = false;
  g.add(av);

  // ---- the far view: the same geometry, its own lights and haze ----
  const farScene = new THREE.Scene();
  const farGroup = new THREE.Group();
  farGroup.position.copy(g.position);
  farScene.add(farGroup);
  const farHemi = new THREE.HemisphereLight(0xcfe3ff, 0x4a4030, 0.9);
  const farSun = new THREE.DirectionalLight(0xffe8c0, 2.2);
  farScene.add(farHemi, farSun, farSun.target);
  const farMats: THREE.MeshLambertMaterial[] = [];
  for (const [geo, m, name] of towerGeo) {
    const s = m as THREE.MeshStandardMaterial;
    const fm = farMat(
      new THREE.MeshLambertMaterial({
        color: s.color,
        map: s.map,
        vertexColors: s.vertexColors,
        emissive: s.emissive,
        emissiveMap: s.emissiveMap,
        emissiveIntensity: 0,
      }),
    ) as THREE.MeshLambertMaterial;
    fm.userData.src = s;
    farMats.push(fm);
    const me = new THREE.Mesh(geo, fm);
    me.name = 't101far:' + name;
    farGroup.add(me);
  }
  const farAv = new THREE.Points(avG, avM);
  farAv.frustumCulled = false;
  farGroup.add(farAv);
  const farCam = new THREE.PerspectiveCamera(60, 1, 20, 40000);
  const tmpV = new THREE.Vector3();
  let lights: { sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight } | null = null;
  g.updateMatrixWorld(true);

  const DAYC = [0xff3b30, 0xff8c1a, 0xffd60a, 0x34c759, 0x2f8cff, 0x4a5bd4, 0xaf52de];
  const walk: WalkIn = {
    O: [0, 0],
    ub: T101_BOX,
    roofAt: (x, z) => inT101(x, z),
    inside: inT101,
  };
  return {
    conts,
    walk,
    stats: { tris: Math.round(tris), meshes, towers: nTowers },
    tick(night, power, t, day) {
      const lit = power ? night : 0;
      glassM.emissiveIntensity = lit * 0.85;
      tGlassM.emissiveIntensity = lit * 0.85;
      aptM.emissiveIntensity = lit * 0.8;
      shopM.emissiveIntensity = lit * 0.9;
      // at night, while there is power, the top is lit in the colour of the day of the week (Monday red … Sunday purple)
      topM.emissive.setHex(DAYC[(((day - 1) % 7) + 7) % 7]);
      topM.emissiveIntensity = lit * 0.55;
      ornM.emissiveIntensity = lit * 0.6;
      // the aviation lights keep their own power
      av.visible = night > 0.25 && t % 1.6 < 0.9;
    },
    farMode(on) {
      U.far.value = on ? 1 : 0;
    },
    drawFar(r, cam, fog, rain) {
      cam.getWorldPosition(tmpV);
      const d = Math.hypot(tmpV.x - g.position.x, tmpV.z - g.position.z);
      if (d < 60) return;
      U.hazeC.value.copy(fog);
      farAv.visible = av.visible;
      // a clear day shows 101 from across the city; rain all but hides it
      U.tau.value = 4200 * (1 - rain * 0.8);
      farCam.fov = cam.fov;
      farCam.aspect = cam.aspect;
      farCam.near = Math.max(20, d * 0.05);
      farCam.updateProjectionMatrix();
      cam.matrixWorld.decompose(farCam.position, farCam.quaternion, farCam.scale);
      farCam.updateMatrixWorld(true);
      if (lights) {
        farSun.position.copy(lights.sun.position).sub(lights.sun.target.position).normalize().multiplyScalar(100);
        farSun.target.position.set(0, 0, 0);
        farSun.color.copy(lights.sun.color);
        farSun.intensity = lights.sun.intensity;
        farHemi.color.copy(lights.hemi.color);
        farHemi.groundColor.copy(lights.hemi.groundColor);
        farHemi.intensity = lights.hemi.intensity;
      }
      for (const fm of farMats) {
        const s = fm.userData.src as THREE.MeshStandardMaterial;
        fm.emissive.copy(s.emissive);
        fm.emissiveIntensity = s.emissiveIntensity;
      }
      r.render(farScene, farCam);
    },
    setLights(l) {
      lights = l;
    },
  };
}
const SIGN_TOWER = (() => {
  let t: THREE.Texture | null = null;
  return () => (t ||= signTex('台北101', '#1c2a2a', '#e8ecea'));
})();
const SIGN_MALL = (() => {
  let t: THREE.Texture | null = null;
  return () => (t ||= signTex('台北101 購物中心', '#e8e4dc', '#2a2a2a'));
})();
