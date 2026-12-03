// v24.45 國父紀念館, built from photographs and OpenStreetMap (way 189788192: the footprint, 30 m with a 10 m roof). A
// square hall of 100 m a side, turned 1.9° as OSM draws it, its front to the south (仁愛路, the pool 映池 before it). Its
// shape follows published descriptions and photos (Wikipedia, only looked at): fourteen grey columns on every side hold up
// a roof of yellow glazed tile whose eaves curve up at the four corners; over the entrance the roof is lifted, its grey
// ends curling up like the corners of a page; the walls behind the colonnade are red tile; the roof is flat on top.
// Inside, on the ground floor you can walk through: the entrance hall with the seated bronze statue, the great hall
// (大會堂) with its stage and rows of red seats, the galleries, the library, a shop, a café, the backstage rooms.
import * as THREE from 'three';
import type { LandCont, WalkIn } from './landmarks';
import { Buf, cap, canvasTex, prism } from './t101';

type V2 = [number, number];
type V3 = [number, number, number];
type Geo = THREE.BufferGeometry;

/** the building's turn: its local +x is world (cos, sin) */
export const SY_TURN = 0.0328;
const COLS = 14,
  CL = 50, // the column line
  WL = 44, // the walls behind the colonnade
  EAVE = 53.5,
  TOP = 31,
  YE = 17.5, // eave
  YT = 27.5, // the flat top
  BASE = 0.25,
  RAISE = 16; // half width of the lifted roof over the entrance

let sd = 1972;
const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;

// ---- textures ----
/** glazed tile, 4 m × 4 m: rows of barrel tiles down the slope */
const roofTex = () =>
  canvasTex(256, 256, c => {
    c.fillStyle = '#d8a230';
    c.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 12; k++) {
      const x = k * 21.33;
      const v = 0.9 + rr() * 0.2;
      c.fillStyle = `rgb(${226 * v},${176 * v},${58 * v})`;
      c.fillRect(x + 3, 0, 13, 256);
      c.fillStyle = 'rgba(255,240,170,.35)';
      c.fillRect(x + 6, 0, 3, 256);
      c.fillStyle = 'rgba(90,60,10,.45)';
      c.fillRect(x + 17, 0, 4, 256);
    }
    c.fillStyle = 'rgba(110,70,10,.25)';
    for (let r = 0; r < 8; r++) c.fillRect(0, r * 32, 256, 2);
  });
/** red tile wall, one bay (7.7 m) by 16 m: small square windows on two levels */
const wallTex = () =>
  canvasTex(128, 256, c => {
    c.fillStyle = '#9a3d27';
    c.fillRect(0, 0, 128, 256);
    for (let y = 0; y < 256; y += 4)
      for (let x = (y / 4) % 2 ? 0 : 4; x < 128; x += 8) {
        const v = 0.85 + rr() * 0.25;
        c.fillStyle = `rgb(${160 * v},${66 * v},${44 * v})`;
        c.fillRect(x, y, 7, 3);
      }
    for (const y of [64, 168])
      for (const x of [26, 86]) {
        c.fillStyle = '#d9d2c0';
        c.fillRect(x - 2, y - 2, 20, 20);
        c.fillStyle = '#2c3236';
        c.fillRect(x, y, 16, 16);
      }
  });
const wallLitTex = () =>
  canvasTex(128, 256, c => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, 128, 256);
    for (const y of [64, 168])
      for (const x of [26, 86])
        if (rr() < 0.6) {
          c.fillStyle = '#ffd9a0';
          c.fillRect(x, y, 16, 16);
        }
  });
const floorTex = () =>
  canvasTex(128, 128, c => {
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) {
        const v = 150 + rr() * 30;
        c.fillStyle = `rgb(${v},${v * 0.97},${v * 0.93})`;
        c.fillRect(k * 32, r * 32, 32, 32);
        c.fillStyle = 'rgba(60,55,50,.35)';
        c.fillRect(k * 32, r * 32, 32, 1);
        c.fillRect(k * 32, r * 32, 1, 32);
      }
  });
/** the plaque over the door: black, gold characters read right to left */
const plaqueTex = () => {
  const t = canvasTex(512, 110, c => {
    c.fillStyle = '#101418';
    c.fillRect(0, 0, 512, 110);
    c.strokeStyle = '#b8963a';
    c.lineWidth = 6;
    c.strokeRect(8, 8, 496, 94);
    c.fillStyle = '#e2c062';
    c.font = 'bold 70px "Noto Serif TC", "Microsoft JhengHei", serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const s = '館念紀父國';
    for (let i = 0; i < 5; i++) c.fillText(s[i], 76 + i * 90, 58);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
};

const CONC = 0xb9b6ae,
  CONC_D = 0x8f8c86,
  STONE = 0xcfc9bc,
  BRONZE = 0x5a4a32;

export type LandBuilt = {
  conts: LandCont[];
  walk: WalkIn;
  stats: { tris: number; meshes: number };
  /** per frame: night 0..1, the city's power, seconds */
  tick: (night: number, power: boolean, t: number) => void;
};

/** a material the building cut applies to (inside, everything over the floor is lifted off) */
export function cutMat(o: THREE.MeshStandardMaterialParameters, cut = true) {
  const m = new THREE.MeshStandardMaterial(o);
  m.userData.cut = cut;
  return m;
}
/** turn local (building) coordinates into the landmark's frame (world axes, origin at its centre) */
export const turner = (a: number) => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return {
    out: (p: V2): V2 => [p[0] * c - p[1] * s, p[0] * s + p[1] * c],
    in: (x: number, z: number): V2 => [x * c + z * s, -x * s + z * c],
    U: [c, s] as V2,
  };
};

export function buildSunYat(g: THREE.Group, addSeg0: (a: V2, b: V2) => void): LandBuilt {
  sd = 1972;
  const T = turner(SY_TURN);
  const root = new THREE.Group();
  root.rotation.y = -SY_TURN;
  g.add(root);
  const addSeg = (a: V2, b: V2) => addSeg0(T.out(a), T.out(b));
  const roof = new Buf(),
    wall = new Buf(),
    conc = new Buf(),
    top = new Buf(),
    glass = new Buf(),
    floor = new Buf(),
    plaster = new Buf(),
    props = new Buf(),
    bronze = new Buf();
  const box = (B: Buf, w: number, h: number, d: number, x: number, y: number, z: number, col: number, ry = 0) => {
    const b = new THREE.BoxGeometry(w, h, d);
    if (ry) b.rotateY(ry);
    b.translate(x, y, z);
    B.add(b, col);
  };

  // ---- the platform and the steps up to the entrance ----
  const sq = (h: number): V2[] => [
    [-h, -h],
    [h, -h],
    [h, h],
    [-h, h],
  ];
  prism(conc, sq(CL + 2.5), 0, BASE, STONE, 4, 4);
  cap(floor, sq(CL + 2.5), BASE, 1);
  for (let i = 0; i < 3; i++) {
    const z0 = CL + 2.5 + i * 1.1;
    box(conc, 2 * RAISE + 4 - i * 2, BASE * (1 - i / 3), 1.1, 0, (BASE * (1 - i / 3)) / 2, z0 + 0.55, STONE);
  }

  // ---- the colonnade: 14 grey columns a side (none in front of the lifted entrance roof) ----
  const colG = (x: number, z: number, h: number, r: number) => {
    const c = new THREE.CylinderGeometry(r * 0.94, r, h, 8, 1, true);
    c.rotateY(Math.PI / 8);
    c.translate(x, BASE + h / 2, z);
    conc.add(c, CONC);
    addSeg([x - r, z], [x + r, z]);
    addSeg([x, z - r], [x, z + r]);
  };
  const step = (2 * CL) / (COLS - 1);
  const colAt = new Set<string>();
  for (let k = 0; k < 4; k++)
    for (let i = 0; i < COLS; i++) {
      const s = -CL + i * step;
      const [x, z] = [
        [s, -CL],
        [CL, s],
        [s, CL],
        [-CL, s],
      ][k] as V2;
      const key = `${x.toFixed(1)},${z.toFixed(1)}`;
      if (colAt.has(key)) continue;
      colAt.add(key);
      if (z === CL && Math.abs(x) < RAISE + 1) continue;
      colG(x, z, YE - 1.2 - BASE, 0.85);
    }
  // the entrance: four tall columns under the lifted roof
  for (const x of [-12, -4, 4, 12]) colG(x, CL + 2.6, 24.2 - BASE, 0.95);

  // ---- walls behind the colonnade (red tile), doors in them; the beam and the gallery ceiling ----
  const DOOR = 3.6;
  type Side = { a: V2; b: V2; doors: [number, number][] };
  // openings are [from, to] in metres along the wall from a
  const sides: Side[] = [
    {
      a: [-WL, -WL],
      b: [WL, -WL],
      doors: [
        [18, 22],
        [66, 70],
      ],
    }, // north: the stage doors
    {
      a: [WL, -WL],
      b: [WL, WL],
      // (between two columns of the colonnade)
      doors: [
        [42, 46],
        [64, 68],
      ],
    },
    { a: [WL, WL], b: [-WL, WL], doors: [[WL - 9, WL + 9]] }, // south: the main entrance
    {
      a: [-WL, WL],
      b: [-WL, -WL],
      doors: [
        [42, 46],
        [20, 24],
      ],
    },
  ];
  const WH = YE - 2.5;
  for (const s of sides) {
    const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    const ux = (s.b[0] - s.a[0]) / L,
      uz = (s.b[1] - s.a[1]) / L;
    // outward: away from the centre
    let nx = uz,
      nz = -ux;
    const mx = (s.a[0] + s.b[0]) / 2,
      mz = (s.a[1] + s.b[1]) / 2;
    if (nx * mx + nz * mz < 0) ((nx = -nx), (nz = -nz));
    const at = (t: number): V2 => [s.a[0] + ux * t, s.a[1] + uz * t];
    const solid: [number, number][] = [];
    let t = 0;
    for (const [d0, d1] of [...s.doors].sort((p, q) => p[0] - q[0])) {
      if (d0 > t) solid.push([t, d0]);
      t = d1;
    }
    if (L > t) solid.push([t, L]);
    for (const [t0, t1] of solid) addSeg(at(t0), at(t1));
    const q = (
      B: Buf,
      t0: number,
      t1: number,
      y0: number,
      y1: number,
      o: number,
      us: number,
      vs: number,
      col = 0xffffff,
    ) => {
      const p = at(t0),
        r = at(t1);
      B.quad(
        [p[0], y0, p[1]],
        [r[0], y0, r[1]],
        [r[0], y1, r[1]],
        [p[0], y1, p[1]],
        [nx * o, 0, nz * o],
        [t0 / us, y0 / vs],
        [t1 / us, y0 / vs],
        [t1 / us, y1 / vs],
        [t0 / us, y1 / vs],
        col,
      );
    };
    for (const [t0, t1] of solid) {
      q(wall, t0, t1, BASE, WH, 1, step, 16);
      q(plaster, t0, t1, BASE, 6, -1, 4, 4, 0xe9e3d6);
    }
    for (const [d0, d1] of s.doors) {
      const big = d1 - d0 > 6;
      // the entrance: tall glass and dark frames; the other doors: glass under a red lintel
      const dh = big ? 11 : DOOR;
      q(glass, d0, d1, BASE, dh, 1, 2, dh);
      q(wall, d0, d1, dh, WH, 1, step, 16);
      if (big)
        for (let k = 0; k <= 6; k++) {
          const p = at(d0 + ((d1 - d0) * k) / 6);
          box(conc, 0.35, dh, 0.35, p[0] + nx * 0.1, BASE + dh / 2, p[1] + nz * 0.1, 0x30302e);
        }
      // (the glass of a door is a picture: the opening itself is open)
    }
  }
  // the beam round the colonnade and the gallery's ceiling
  prism(conc, sq(CL + 1.2), YE - 1.6, YE, CONC, 4, 4);
  prism(conc, sq(WL), WH, YE, CONC_D, 4, 4);
  {
    // the gallery ceiling: a frame between the walls and the beam
    const yC = YE - 1.6;
    const o = CL + 1.2,
      i = WL;
    const fr: [V3, V3, V3, V3][] = [
      [
        [-o, yC, -o],
        [o, yC, -o],
        [i, yC, -i],
        [-i, yC, -i],
      ],
      [
        [o, yC, -o],
        [o, yC, o],
        [i, yC, i],
        [i, yC, -i],
      ],
      [
        [o, yC, o],
        [-o, yC, o],
        [-i, yC, i],
        [i, yC, i],
      ],
      [
        [-o, yC, o],
        [-o, yC, -o],
        [-i, yC, -i],
        [-i, yC, i],
      ],
    ];
    // (with what casts no shadow: a ceiling would throw its own across the floor once the roof is lifted off)
    for (const [a, b, c2, d] of fr) top.quad(a, b, c2, d, [0, -1, 0], [0, 0], [1, 0], [1, 1], [0, 1], CONC_D);
  }

  // ---- the roof: glazed tile from the eaves (curving up at the corners) to the flat top ----
  // rings from the eave (t = 0) to the top (t = 1); on every side samples s from -1 to 1 along it
  const RT = [0, 0.07, 0.16, 0.28, 0.43, 0.6, 0.79, 1];
  const half = (t: number) => EAVE + (TOP - EAVE) * t;
  const yAt = (t: number) => YE + (YT - YE) * Math.pow(t, 1.6);
  const kick = (t: number) => (1 - t) * (1 - t);
  /** a point of ring t on side k (0 north, 1 east, 2 south, 3 west) at s ∈ [-1, 1] */
  const rp = (k: number, t: number, s: number): V3 => {
    const n = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ][k];
    const a = [-n[1], n[0]];
    const h = half(t);
    const x = n[0] * h + a[0] * s * h,
      z = n[1] * h + a[1] * s * h;
    const e = Math.pow(Math.abs(s), 6) * kick(t);
    // at the corners the eave sweeps out along the diagonal and up
    const l = Math.hypot(n[0] + a[0] * s, n[1] + a[1] * s);
    return [x + ((n[0] + a[0] * s) / l) * e * 3.2, yAt(t) + e * 3.6, z + ((n[1] + a[1] * s) / l) * e * 3.2];
  };
  const NS = 22;
  for (let k = 0; k < 4; k++) {
    // the south side has a gap where the lifted roof is: two halves, the gap's edge at x = ±RAISE
    const n = k === 2 ? NS / 2 : NS;
    const F = Array.from({ length: n + 1 }, (_, j) => j / n);
    for (let ri = 0; ri < (k === 2 ? 2 : 1); ri++) {
      // s = -1 is one corner, 1 the other; on the south side two runs, from each corner to |x| = RAISE
      const ss = (t: number) => {
        if (k !== 2) return F.map(f => -1 + 2 * f);
        const lim = RAISE / half(t);
        return F.map(f => (ri === 0 ? -1 + (1 - lim) * f : lim + (1 - lim) * f));
      };
      for (let i = 0; i + 1 < RT.length; i++) {
        const A = ss(RT[i]),
          B = ss(RT[i + 1]);
        for (let j = 0; j + 1 < A.length; j++) {
          const p0 = rp(k, RT[i], A[j]),
            p1 = rp(k, RT[i], A[j + 1]),
            p2 = rp(k, RT[i + 1], B[j + 1]),
            p3 = rp(k, RT[i + 1], B[j]);
          const u0 = (A[j] * half(RT[i])) / 4,
            u1 = (A[j + 1] * half(RT[i])) / 4;
          const v0 = (RT[i] * (EAVE - TOP)) / 4,
            v1 = (RT[i + 1] * (EAVE - TOP)) / 4;
          roof.quad(
            p0,
            p1,
            p2,
            p3,
            [0, 1, 0],
            [u0, v0],
            [u1, v0],
            [(B[j + 1] * half(RT[i + 1])) / 4, v1],
            [(B[j] * half(RT[i + 1])) / 4, v1],
          );
        }
      }
      // the eave's edge: a grey fascia under the first ring
      const A = ss(0);
      for (let j = 0; j + 1 < A.length; j++) {
        const p0 = rp(k, 0, A[j]),
          p1 = rp(k, 0, A[j + 1]);
        conc.quad(
          p0,
          p1,
          [p1[0], p1[1] - 0.9, p1[2]],
          [p0[0], p0[1] - 0.9, p0[2]],
          [p0[0], 0, p0[2]],
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
          CONC,
        );
      }
    }
  }
  // the flat top: a terrace with a white parapet
  cap(top, sq(TOP), YT, 1, 0x8a5a44);
  prism(conc, sq(TOP), YT, YT + 0.9, 0xe8e6e0, 4, 4);
  // the plant boxes on it (in top, which casts no shadow: under the lifted roof they would shade the seats)
  for (let i = 0; i < 9; i++)
    box(top, 2.2, 1.6, 2.2, -18 + (i % 3) * 18 + rr() * 4, YT + 0.8, -18 + Math.floor(i / 3) * 18, 0xd9d6cf);

  // ---- the lifted roof over the entrance: tile on top, grey underneath, its two ends curling up ----
  {
    const zE = CL + 6.5,
      zB = TOP;
    const yE = (x: number) => 24.6 + 6 * Math.pow(Math.abs(x) / RAISE, 5);
    const zEx = (x: number) => zE + 2.2 * Math.pow(Math.abs(x) / RAISE, 5);
    const NX = 16,
      NZ = 4;
    const P = (i: number, j: number): V3 => {
      const x = -RAISE + (2 * RAISE * i) / NX;
      const f = j / NZ;
      const z = zEx(x) + (zB - zEx(x)) * f;
      const y = yE(x) + (YT + 0.2 - yE(x)) * Math.pow(f, 1.4);
      return [x, y, z];
    };
    for (let i = 0; i < NX; i++)
      for (let j = 0; j < NZ; j++)
        roof.quad(
          P(i, j),
          P(i + 1, j),
          P(i + 1, j + 1),
          P(i, j + 1),
          [0, 1, 0],
          [P(i, j)[0] / 4, j],
          [P(i + 1, j)[0] / 4, j],
          [P(i + 1, j + 1)[0] / 4, j + 1],
          [P(i, j + 1)[0] / 4, j + 1],
        );
    // fascia along its eave and the flat grey soffit under it
    for (let i = 0; i < NX; i++) {
      const a = P(i, 0),
        b = P(i + 1, 0);
      conc.quad(
        a,
        b,
        [b[0], b[1] - 1.4, b[2]],
        [a[0], a[1] - 1.4, a[2]],
        [0, 0, 1],
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
        CONC,
      );
    }
    top.quad(
      [-RAISE, 23.4, zE],
      [RAISE, 23.4, zE],
      [RAISE, 23.4, WL],
      [-RAISE, 23.4, WL],
      [0, -1, 0],
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      CONC,
    );
    // the wall over the entrance up to the soffit, and the beam the plaque hangs on
    conc.quad(
      [-RAISE, WH, WL],
      [RAISE, WH, WL],
      [RAISE, 23.4, WL],
      [-RAISE, 23.4, WL],
      [0, 0, 1],
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      CONC_D,
    );
    box(conc, 2 * RAISE, 1.6, 1.2, 0, 19.2, CL + 2.6, CONC);
    // the ends: grey plates curling up and out (a shape in the z/y plane, 0.9 m thick)
    for (const sx of [-1, 1]) {
      const s = new THREE.Shape();
      s.moveTo(WL - 1, YE - 1.6);
      s.lineTo(CL + 3, YE - 1.6);
      s.quadraticCurveTo(zE + 1.5, 21, zE + 3.2, 31.4);
      s.quadraticCurveTo(zE + 0.4, 30.4, zE - 2, 30.6);
      s.quadraticCurveTo(zE - 10, 29.2, zB, YT + 0.3);
      s.lineTo(zB, YT - 2);
      s.lineTo(WL - 1, YE);
      const eg = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: false, curveSegments: 8 });
      // shape x → world z, shape y → world y, extrusion → world x
      eg.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
      eg.translate(sx * RAISE - (sx > 0 ? 0 : 0.9), 0, 0);
      conc.add(eg, 0xc9c6be);
    }
  }
  // the plaque: 國父紀念館, black and gold, on the beam over the entrance
  const plaque = new THREE.PlaneGeometry(10, 2.15);
  plaque.translate(0, 19.4, CL + 3.25);

  // ---- inside: the floor, the entrance hall and the statue, the great hall, galleries, backstage ----
  cap(floor, sq(WL), BASE + 0.02, 1);
  const conts: LandCont[] = [];
  let ci = 0;
  const cont = (x: number, z: number, label: string, items: Record<string, number>) =>
    conts.push({ id: `lmk_sy_${ci++}`, p: T.out([x, z]), label, items });
  const inWall = (ax: number, az: number, bx: number, bz: number, gaps: [number, number][] = []) => {
    const L = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / L,
      uz = (bz - az) / L;
    const nx = uz,
      nz = -ux;
    let t = 0;
    const solid: [number, number][] = [];
    for (const [g0, g1] of gaps) {
      if (g0 > t) solid.push([t, g0]);
      t = g1;
    }
    if (L > t) solid.push([t, L]);
    for (const [t0, t1] of solid) {
      const a: V2 = [ax + ux * t0, az + uz * t0],
        b: V2 = [ax + ux * t1, az + uz * t1];
      addSeg(a, b);
      for (const s of [1, -1])
        plaster.quad(
          [a[0] + nx * 0.1 * s, BASE, a[1] + nz * 0.1 * s],
          [b[0] + nx * 0.1 * s, BASE, b[1] + nz * 0.1 * s],
          [b[0] + nx * 0.1 * s, 6, b[1] + nz * 0.1 * s],
          [a[0] + nx * 0.1 * s, 6, a[1] + nz * 0.1 * s],
          [nx * s, 0, nz * s],
          [0, 0],
          [(t1 - t0) / 4, 0],
          [(t1 - t0) / 4, 1.5],
          [0, 1.5],
          0xe9e3d6,
        );
    }
  };
  // the entrance hall: the statue at its north end, facing the door
  {
    const sz = 20;
    box(props, 7, 3.1, 5, 0, BASE + 1.55, sz, STONE);
    for (const [ax, az, bx, bz] of [
      [-3.5, sz - 2.5, 3.5, sz - 2.5],
      [3.5, sz - 2.5, 3.5, sz + 2.5],
      [3.5, sz + 2.5, -3.5, sz + 2.5],
      [-3.5, sz + 2.5, -3.5, sz - 2.5],
    ])
      addSeg([ax, az], [bx, bz]);
    const y0 = BASE + 3.1;
    // chair, legs, lap, robe, arms, head (bronze, seated, facing south)
    box(bronze, 3.4, 2.6, 2.6, 0, y0 + 1.3, sz - 0.5, BRONZE);
    box(bronze, 3.4, 2.4, 0.5, 0, y0 + 3.8, sz - 1.65, BRONZE);
    for (const x of [-0.55, 0.55]) box(bronze, 0.8, 2.6, 0.8, x, y0 + 1.3, sz + 1.3, BRONZE);
    box(bronze, 2.2, 0.8, 2.1, 0, y0 + 2.2, sz + 0.45, BRONZE);
    {
      const t = new THREE.CylinderGeometry(0.95, 1.2, 2.4, 8);
      t.scale(1, 1, 0.62);
      t.translate(0, y0 + 3.75, sz - 0.6);
      bronze.add(t, BRONZE);
    }
    for (const x of [-1.25, 1.25]) box(bronze, 0.5, 0.5, 1.9, x, y0 + 2.85, sz + 0.1, BRONZE);
    {
      const h = new THREE.SphereGeometry(0.5, 10, 8);
      h.translate(0, y0 + 5.4, sz - 0.5);
      bronze.add(h, BRONZE);
    }
    // the guards' two stands and the rope line
    for (const x of [-5, 5]) box(props, 1.4, 0.3, 1.4, x, BASE + 0.15, sz + 6, 0x8a2a24);
    box(props, 12, 0.9, 0.12, 0, BASE + 0.45, sz + 4, 0xb89a4a);
    addSeg([-6, sz + 4], [6, sz + 4]);
    // the information desk
    box(props, 5, 1.1, 1.2, 11, BASE + 0.55, 36, 0xd9d4c8);
    addSeg([8.5, 36.6], [13.5, 36.6]);
    cont(11, 34.8, '服務台', { water: 2, tissue: 1, battery: 1 });
  }
  // the great hall: walls round it, doors to the entrance hall and the side galleries
  {
    const x0 = -28,
      x1 = 28,
      z0 = -34,
      z1 = 12;
    inWall(x0, z1, x1, z1, [
      [6, 12],
      [44, 50],
    ]);
    inWall(x0, z0, x0, z1, [[30, 34]]);
    inWall(x1, z0, x1, z1, [[30, 34]]);
    // the stage at the north end (raised, you cannot climb it) and the curtain
    box(props, 50, 1.1, 10, 0, BASE + 0.55, -29, 0x6a4a30);
    for (const [ax, az, bx, bz] of [
      [-25, -24, 25, -24],
      [-25, -34, -25, -24],
      [25, -34, 25, -24],
    ])
      addSeg([ax, az], [bx, bz]);
    box(props, 48, 7, 0.4, 0, BASE + 1.1 + 3.5, -33.4, 0x8a1c22);
    // rows of red seats, three blocks with aisles between them
    for (let r = 0; r < 18; r++) {
      const z = -19 + r * 1.65;
      if (z > 10) break;
      for (const [a, b] of [
        [-26.5, -11],
        [-9, 9],
        [11, 26.5],
      ]) {
        box(props, b - a, 0.45, 0.7, (a + b) / 2, BASE + 0.225, z, 0x8a1c22);
        box(props, b - a, 0.95, 0.12, (a + b) / 2, BASE + 0.48, z + 0.4, 0x6e1418);
        addSeg([a, z], [b, z]);
      }
    }
    cont(-22, -21.5, '舞台控制台', { battery: 2, powerbank: 1 });
    box(props, 3, 1.0, 1, -22, BASE + 0.5, -22.6, 0x2a2d30);
  }
  // backstage, behind the stage: dressing room, props, store
  {
    inWall(-28, -34, -28, -44 + 0.2);
    inWall(28, -34, 28, -44 + 0.2);
    inWall(-28, -34, 28, -34);
    inWall(-6, -44, -6, -34, [[3, 7]]);
    inWall(10, -44, 10, -34, [[3, 7]]);
    box(props, 6, 0.9, 0.7, -17, BASE + 0.45, -43.2, 0x7a6a5a);
    box(props, 1.4, 1.9, 4, -27, BASE + 0.95, -39, 0x5a4a3a);
    cont(-17, -41.6, '後台化妝間', { tissue: 2, water: 1, mask: 1 });
    box(props, 4, 1.6, 0.9, 1, BASE + 0.8, -43, 0x6a5a3a);
    cont(2, -41.2, '舞台道具間', { cloth: 2, plank: 1, hammer: 1 });
    box(props, 3, 1.8, 0.8, 20, BASE + 0.9, -43, 0x4a4f54);
    cont(19, -41.4, '器材室', { battery: 2, radio: 1 });
  }
  // the west gallery: the library, the great painting, the souvenir shop
  {
    inWall(-44, -12, -28, -12, [[6, 10]]);
    inWall(-44, 14, -28, 14, [[6, 10]]);
    inWall(-28, 14, -28, 44 - 0.2, [[10, 16]]);
    for (let k = 0; k < 4; k++) {
      box(props, 0.6, 2.2, 7, -42 + k * 3.4, BASE + 1.1, -28, 0x6a4a2e);
      addSeg([-42 + k * 3.4, -31.5], [-42 + k * 3.4, -24.5]);
    }
    cont(-31, -36, '孫逸仙博士圖書館', { battery: 1, tissue: 2, mask: 1 });
    // the painting on the west wall (a frame and a dark canvas)
    box(props, 0.3, 5, 11, -43.7, BASE + 3, 1, 0x8a6a2a);
    box(props, 0.32, 4.4, 10.2, -43.6, BASE + 3, 1, 0x3a3226);
    box(props, 2.4, 1.0, 1, -33, BASE + 0.5, 6, 0x3a3a3a);
    cont(-33, 4.6, '展覽廳', { battery: 1, bandage: 1 });
    box(props, 1.2, 1.6, 12, -43.2, BASE + 0.8, 29, 0x7a5a3a);
    box(props, 4, 1.0, 1.2, -36, BASE + 0.5, 22, 0xd9d4c8);
    cont(-36, 23.6, '紀念品店', { pineapple: 2, tea: 1, umbrella: 1 });
  }
  // the east gallery: a gallery, first aid, a café
  {
    inWall(28, -12, 44, -12, [[6, 10]]);
    inWall(28, 14, 44, 14, [[6, 10]]);
    inWall(28, 14, 28, 44 - 0.2, [[10, 16]]);
    box(props, 2.4, 1.0, 1, 33, BASE + 0.5, 6, 0x3a3a3a);
    cont(33, 4.6, '展覽廳', { water: 1, snack: 1 });
    inWall(34, -12, 34, -30, [[7, 11]]);
    box(props, 2, 0.8, 1.9, 40, BASE + 0.4, -24, 0xeeeeee);
    cont(39, -20, '醫護室', { bandage: 2, pill: 2, medkit: 1 });
    box(props, 6, 1.1, 1.2, 37, BASE + 0.55, 24, 0x6a4a32);
    for (let i = 0; i < 4; i++)
      box(props, 1, 0.75, 1, 31 + (i % 2) * 6, BASE + 0.375, 31 + Math.floor(i / 2) * 6, 0xb8b0a0);
    cont(37, 22.5, '咖啡廳', { coffee: 2, bread: 1, milktea: 1 });
    cont(40, -38, '衛兵休息室', { ration: 1, water: 2 });
    box(props, 3, 0.8, 1, 40, BASE + 0.4, -40, 0x4a5a3a);
  }

  // ---- materials and meshes ----
  // (floodlit at night: the glow follows the rows of tile)
  const roofMap = roofTex();
  const roofM = cutMat({
    map: roofMap,
    roughness: 0.35,
    metalness: 0.15,
    emissive: 0xffe0a0,
    emissiveMap: roofMap,
    emissiveIntensity: 0,
  });
  const wallM = cutMat({
    map: wallTex(),
    roughness: 0.85,
    emissive: 0xffffff,
    emissiveMap: wallLitTex(),
    emissiveIntensity: 0,
  });
  const concM = cutMat({ vertexColors: true, roughness: 0.8 });
  const topM = cutMat({ vertexColors: true, roughness: 0.9 });
  const glassM = cutMat({ color: 0x22292e, roughness: 0.15, metalness: 0.5, emissive: 0xffd9a0, emissiveIntensity: 0 });
  const floorM = new THREE.MeshStandardMaterial({ map: floorTex(), roughness: 0.4 });
  const plasterM = cutMat({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  const propsM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  const bronzeM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.6 });
  const plaqueM = cutMat({ map: plaqueTex(), emissive: 0xffffff, emissiveMap: plaqueTex(), emissiveIntensity: 0.1 });
  let tris = 0,
    meshes = 0;
  const mk = (B: Buf | Geo, m: THREE.Material, name: string, shadow = true) => {
    const geo = B instanceof Buf ? B.geo() : B;
    if (!geo) return;
    const me = new THREE.Mesh(geo, m);
    me.name = 'sunyat:' + name;
    me.castShadow = shadow;
    me.receiveShadow = true;
    root.add(me);
    tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    meshes++;
  };
  // (the roof casts no shadow: lifted off over you inside, its slopes would still darken parts of the floor, the
  // flat top in between none, as the roof of no other building does)
  mk(roof, roofM, 'roof', false);
  mk(wall, wallM, 'walls');
  mk(conc, concM, 'concrete');
  mk(top, topM, 'top', false);
  mk(glass, glassM, 'glass', false);
  mk(floor, floorM, 'floor', false);
  mk(plaster, plasterM, 'inside', false);
  mk(props, propsM, 'props');
  mk(bronze, bronzeM, 'statue');
  mk(plaque, plaqueM, 'plaque', false);

  const inWalls = (x: number, z: number) => {
    const [u, v] = T.in(x, z);
    return Math.abs(u) < WL && Math.abs(v) < WL;
  };
  const walk: WalkIn = {
    O: [0, 0],
    U: T.U,
    ub: [-CL - 7, CL + 7, -CL - 7, CL + 10],
    roofAt: (x, z) => {
      const [u, v] = T.in(x, z);
      return Math.abs(u) < CL + 2 && Math.abs(v) < CL + 2;
    },
    inside: inWalls,
  };
  return {
    conts,
    walk,
    stats: { tris: Math.round(tris), meshes },
    tick(night, power) {
      const lit = power ? night : 0;
      // floodlit at night while there is power: the yellow roof glows, the windows and the entrance are lit
      roofM.emissiveIntensity = lit * 0.32;
      wallM.emissiveIntensity = lit * 0.8;
      glassM.emissiveIntensity = lit * 0.5;
      plaqueM.emissiveIntensity = 0.1 + lit * 0.5;
    },
  };
}
