// v24.45 松山文創園區: the tobacco factory (製菸工廠, 1937), built from photographs and OpenStreetMap (relation 3067837:
// the outline, its courtyard and two light wells; 2 storeys). A long ring of two storeys round a garden courtyard,
// turned 1.3° as OSM draws it. From the photos and published descriptions (Wikipedia and the park's pages, only
// looked at): walls of pale cream tile with long rows of steel windows on both floors, a parapet over them, low
// roofs of grey-blue sheet behind it; the courtyard is the "Baroque garden" (巴洛克花園): lawns edged with clipped
// hedges, a fountain in the middle, ponds in the corners. Inside, the ground floor can be walked: the two entrance
// halls on the axis, the long wings (now a shop, a café, a bookshop, a restaurant, exhibition rooms) and the old
// rolling and packing rooms in the west wing round its two light wells. East of it the boiler house's chimney.
import * as THREE from 'three';
import type { LandCont, WalkIn } from './landmarks';
import { Buf, canvasTex, cap, capHoles, edgeNormals, outset, pipL, prism } from './t101';
import { cutMat, turner, type LandBuilt } from './sunyat';

type V2 = [number, number];
type V3 = [number, number, number];

/** the building's turn: its local +x is world (cos, sin) */
export const TB_TURN = 0.02243;
const T = turner(TB_TURN);
/** the outer walls (local) */
const X0 = -82.4,
  X1 = 82.6,
  Z0 = -45.9,
  Z1 = 46;
// the courtyard and the two light wells (OSM inner ways 228920406, 228922787, 228922786, local)
// prettier-ignore
const COURT: V2[] = [[61.7,-28.3],[65.3,-24.6],[65.3,-7.1],[59.3,-7],[59.3,-2.6],[59.4,3.4],[59.4,7.6],[65.3,7.6],[65.3,23.5],[63.8,23.5],[58.7,28.9],[23.1,28.9],[22.9,20.6],[5.4,20.7],[5.3,28.9],[-31.6,28.9],[-35.7,25.1],[-35.7,7.6],[-29.9,7.4],[-29.9,3.2],[-29.8,-3],[-29.8,-7.1],[-35.6,-7],[-35.5,-24.5],[-31.1,-28.5],[5.2,-28.4],[5.3,-20],[23.2,-20.1],[23,-28.2]];
// prettier-ignore
const WELL_N: V2[] = [[-70.1,-24.5],[-70,-11.3],[-67.5,-11.3],[-67.4,-14.6],[-65.4,-14.6],[-65.1,-16.1],[-64.6,-17.4],[-63.7,-18.5],[-62.4,-19.4],[-60.9,-19.9],[-59.2,-20.2],[-57.8,-20.1],[-56.3,-19.6],[-54.6,-18],[-54,-16.9],[-53.5,-15.7],[-53.2,-14.4],[-51.7,-14.4],[-51.7,-11.4],[-49.1,-11.4],[-49.2,-28.5],[-52.9,-28.5],[-64.7,-28.4],[-64.6,-24.6]];
// prettier-ignore
const WELL_S: V2[] = [[-70.1,15],[-70,25],[-64.6,25],[-64.6,28.8],[-49,28.7],[-49.2,11.8],[-51.7,11.8],[-51.6,15.2],[-53.6,15.3],[-53.8,16.7],[-54.5,18.1],[-55.5,19.3],[-57.1,20.1],[-59,20.4],[-61.3,20.3],[-62.8,19.8],[-64.2,18.7],[-65.2,16.9],[-65.6,15.4],[-65.6,14.9]];
const OUTER: V2[] = [
  [X0, Z0],
  [X1, Z0],
  [X1, Z1],
  [X0, Z1],
];
const HOLES = [COURT, WELL_N, WELL_S];
/** the boiler house's chimney (OSM node 2376974974, local) */
const CHIM: V2 = [158.7, 89.3];
/** world-axis rects round the centre the district keeps vehicles and lamps out of, beside the factory's own */
export const TB_KEEP: [number, number, number, number][] = (() => {
  const c = T.out(CHIM);
  return [[c[0] - 3, c[1] - 3, c[0] + 3, c[1] + 3]];
})();

const G1 = 5, // the first floor (the ground floor's ceiling)
  RF = 9.6, // the roof slab
  PT = 10.6, // the top of the parapet
  RE = 9.9, // the low roofs' eaves …
  RH = 1.6, // … and their rise to the ridge
  DH = 3.4, // doors
  DW = 4,
  TH = 0.35, // walls
  BAYS = 16; // the façade texture: four bays of 4 m
/** the courtyard's middle (the fountain) */
const CX = 14.8,
  CZ = 0.25;

/** doors: [x, z] on a wall line (local), all 4 m wide: the four outside, the four onto the courtyard */
const DOORS: V2[] = [
  [14.2, Z0],
  [14.2, Z1],
  [X1, 0.25],
  [X0, 0.2],
  [14.25, -20.05],
  [14.15, 20.65],
  [59.35, 0.4],
  [-29.85, 0.1],
];
/** the walls between rooms (local), each with an opening of 3 m in its middle */
const XWALLS: [V2, V2][] = [
  // the north wing
  [
    [-35.7, Z0],
    [-35.7, -28.9],
  ],
  [
    [5.2, Z0],
    [5.2, -28.4],
  ],
  [
    [23.2, Z0],
    [23.2, -28.2],
  ],
  [
    [45, Z0],
    [45, -28.3],
  ],
  // the south wing
  [
    [-35.7, 29.3],
    [-35.7, Z1],
  ],
  [
    [5.4, 28.9],
    [5.4, Z1],
  ],
  [
    [23.1, 28.9],
    [23.1, Z1],
  ],
  [
    [45, 28.9],
    [45, Z1],
  ],
  // the east wing
  [
    [61.6, -28.4],
    [X1, -28.4],
  ],
  [
    [65.3, -12],
    [X1, -12],
  ],
  [
    [65.3, 12.5],
    [X1, 12.5],
  ],
  [
    [58.7, 28.9],
    [X1, 28.9],
  ],
  // the west wing's corner rooms
  [
    [X0, -30],
    [-35.6, -30],
  ],
  [
    [X0, 30.3],
    [-35.7, 30.3],
  ],
];
/** what can be searched: [x, z] (local), what it is, what is in it, the furniture by it [dx, dz, w, d, colour] */
const ROOMS: [V2, string, Record<string, number>, [number, number, number, number, number]][] = [
  [[-15, -42.5], '展覽室', { cloth: 1, umbrella: 1, scrap: 1 }, [0, -1.6, 4, 0.6, 0x6a6058]],
  [[9, -33], '服務台', { mask: 2, tissue: 1, umbrella: 1, water: 1 }, [0, -1.1, 3.2, 0.7, 0x8a6a4a]],
  [[34, -42.5], '文創商店', { cloth: 2, battery: 1, powerbank: 1, snack: 1 }, [0, -1.6, 5, 0.6, 0x7a5a3a]],
  [[64, -42.5], '咖啡館', { coffee: 2, milktea: 1, bread: 1, water: 1 }, [0, -1.4, 4, 0.8, 0x5a4030]],
  [[-15, 42.5], '倉庫', { plank: 2, hammer: 1, scrap: 2, bucket: 1 }, [0, 1.6, 3.6, 1.2, 0x7a6a50]],
  [[9, 33], '寄物處', { umbrella: 1, poncho: 1, powerbank: 1 }, [0, 1.1, 3.2, 0.7, 0x8a6a4a]],
  [[34, 42.5], '書店', { tea: 1, tissue: 1, radio: 1, snack: 1 }, [0, 1.6, 5, 0.5, 0x6a4a30]],
  [[64, 42.5], '餐廳', { can: 2, rawrice: 1, noodle: 1, cstove: 1, butane: 1 }, [0, 1.4, 4, 0.8, 0x9a9890]],
  [[79, -20], '機械室', { hammer: 1, pipe: 1, scrap: 2, battery: 1 }, [1.6, 0, 0.8, 3, 0x4a5258]],
  [[79, 20], '員工休息室', { tea: 2, cupnoodle: 2, cig: 1, water: 1 }, [1.6, 0, 0.8, 2.4, 0x6a5a48]],
  [[-60, -38], '捲菸作業區', { cig: 3, mask: 1, tissue: 1 }, [0, -2, 6, 1.2, 0x5a6064]],
  [[-60, 38], '包裝室', { cig: 2, cloth: 1, scrap: 1 }, [0, 2, 6, 1.2, 0x6a6458]],
  [[-79.6, -18], '原料倉庫', { cig: 2, plank: 1, bucket: 1 }, [-1.5, 0, 1.2, 3.6, 0x7a6a50]],
  [[-40, -18], '辦公室', { radio: 1, battery: 2, powerbank: 1 }, [1.6, 0, 0.8, 2.4, 0x5a4a3a]],
  [[-40, 18], '醫務室', { bandage: 2, pill: 2, medkit: 1 }, [1.6, 0, 0.8, 2.4, 0xd8d8d0]],
];

let sd = 1937;
const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;

// ---- textures ----
/** the façade: four bays of 4 m by 10.6 m (the top of the canvas is the top of the parapet) */
const PX = 192 / PT;
const py = (y: number) => (PT - y) * PX;
const WIN: [number, number][] = [
  [1.0, 4.2],
  [5.8, 8.8],
];
const facadeTex = () =>
  canvasTex(256, 192, c => {
    c.fillStyle = '#e2d4ab';
    c.fillRect(0, 0, 256, 192);
    // small cream tiles
    for (let y = 0; y < 192; y += 3)
      for (let x = (y / 3) % 2 ? 0 : 3; x < 256; x += 6) {
        const v = 0.93 + rr() * 0.12;
        c.fillStyle = `rgb(${226 * v},${212 * v},${171 * v})`;
        c.fillRect(x, y, 5, 2);
      }
    // the coping, a cornice band, the floor band, the plinth
    c.fillStyle = '#d4cdbc';
    c.fillRect(0, 0, 256, py(10.2));
    c.fillStyle = 'rgba(120,100,60,.22)';
    c.fillRect(0, py(9.8), 256, py(9.4) - py(9.8));
    c.fillRect(0, py(5.3), 256, py(4.8) - py(5.3));
    c.fillStyle = '#8c8272';
    c.fillRect(0, py(0.7), 256, 192 - py(0.7));
    // steel windows: a dark frame, glass in a grid of small panes
    for (let k = 0; k < 4; k++)
      for (const [y0, y1] of WIN) {
        const x0 = k * 64 + 9,
          w = 46,
          t = py(y1),
          h = py(y0) - py(y1);
        c.fillStyle = '#c9c0a8';
        c.fillRect(x0 - 3, t - 2, w + 6, h + 5);
        c.fillStyle = '#3a4042';
        c.fillRect(x0, t, w, h);
        const g = 0.9 + rr() * 0.2;
        c.fillStyle = `rgb(${82 * g},${100 * g},${106 * g})`;
        c.fillRect(x0 + 2, t + 2, w - 4, h - 4);
        c.fillStyle = 'rgba(210,225,228,.22)';
        c.fillRect(x0 + 2, t + 2, w - 4, (h - 4) * 0.4);
        c.fillStyle = '#2e3436';
        for (let i = 1; i < 4; i++) c.fillRect(x0 + (w * i) / 4 - 1, t, 2, h);
        for (let j = 1; j < 5; j++) c.fillRect(x0, t + (h * j) / 5 - 1, w, 2);
      }
  });
const facadeLitTex = () =>
  canvasTex(256, 192, c => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, 256, 192);
    for (let k = 0; k < 4; k++)
      for (const [y0, y1] of WIN)
        if (rr() < 0.7) {
          c.fillStyle = rr() < 0.5 ? '#ffd9a0' : '#fff0d0';
          c.fillRect(k * 64 + 11, py(y1) + 2, 42, py(y0) - py(y1) - 4);
        }
  });
/** the low roofs: grey-blue sheet with standing seams (4 m) */
const roofTex = () =>
  canvasTex(64, 64, c => {
    c.fillStyle = '#5f6e78';
    c.fillRect(0, 0, 64, 64);
    for (let k = 0; k < 8; k++) {
      const v = 0.92 + rr() * 0.14;
      c.fillStyle = `rgb(${95 * v},${110 * v},${120 * v})`;
      c.fillRect(k * 8 + 1, 0, 6, 64);
      c.fillStyle = 'rgba(200,210,215,.35)';
      c.fillRect(k * 8, 0, 1, 64);
    }
  });
/** the floor: worn grey terrazzo in squares of 2 m */
const floorTex = () =>
  canvasTex(64, 64, c => {
    c.fillStyle = '#a19c92';
    c.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 400; i++) {
      const v = 120 + rr() * 80;
      c.fillStyle = `rgba(${v},${v - 4},${v - 10},.5)`;
      c.fillRect(rr() * 64, rr() * 64, 1, 1);
    }
    c.fillStyle = 'rgba(60,55,50,.35)';
    c.fillRect(0, 0, 64, 1);
    c.fillRect(0, 0, 1, 64);
  });

export function buildTobacco(g: THREE.Group, addSeg0: (a: V2, b: V2) => void): LandBuilt {
  sd = 1937;
  const root = new THREE.Group();
  root.rotation.y = -TB_TURN;
  g.add(root);
  const addSeg = (a: V2, b: V2) => addSeg0(T.out(a), T.out(b));
  const facade = new Buf(),
    roof = new Buf(),
    top = new Buf(),
    plaster = new Buf(),
    floor = new Buf(),
    garden = new Buf(),
    hedge = new Buf(),
    water = new Buf(),
    props = new Buf(),
    chim = new Buf(),
    glow = new Buf(),
    red = new Buf();
  const box = (B: Buf, w: number, h: number, d: number, x: number, y: number, z: number, col: number, ry = 0) => {
    const b = new THREE.BoxGeometry(w, h, d);
    if (ry) b.rotateY(ry);
    b.translate(x, y, z);
    B.add(b, col);
  };
  const cyl = (B: Buf, r0: number, r1: number, h: number, x: number, y: number, z: number, col: number, n = 12) => {
    const c = new THREE.CylinderGeometry(r1, r0, h, n);
    c.translate(x, y + h / 2, z);
    B.add(c, col);
  };
  const lerp = (a: V2, b: V2, t: number): V2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const vq = (
    B: Buf,
    a: V2,
    b: V2,
    y0: number,
    y1: number,
    out: V2,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    col = 0xffffff,
  ) =>
    B.quad(
      [a[0], y0, a[1]],
      [b[0], y0, b[1]],
      [b[0], y1, b[1]],
      [a[0], y1, a[1]],
      [out[0], 0, out[1]],
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
      col,
    );
  const ring = (c: V2, r: number, n: number): V2[] =>
    Array.from({ length: n }, (_, i) => [
      c[0] + Math.cos((i / n) * Math.PI * 2) * r,
      c[1] + Math.sin((i / n) * Math.PI * 2) * r,
    ]);
  const segRing = (P: V2[]) => P.forEach((p, i) => addSeg(p, P[(i + 1) % P.length]));

  // ---- the walls: outside (and round the courtyard and the wells) cream tile, inside white plaster; doors ----
  const PLAST = 0xe8e4da,
    CONC = 0xc9c3b5;
  const wallRing = (P: V2[], hole: boolean) => {
    const NO = edgeNormals(P);
    // the inside face, mitred: the building is outside a hole, inside the outer ring
    const Q = outset(P, hole ? TH : -TH);
    let arc = 0;
    for (let i = 0; i < P.length; i++) {
      const i1 = (i + 1) % P.length;
      const a = P[i],
        b = P[i1];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.05) continue;
      const d: V2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      const n: V2 = hole ? [-NO[i][0], -NO[i][1]] : NO[i];
      const at = (s: number) => lerp(a, b, s / L),
        inn = (s: number) => lerp(Q[i], Q[i1], s / L);
      const cuts: [number, number][] = [];
      for (const D of DOORS) {
        const s = (D[0] - a[0]) * d[0] + (D[1] - a[1]) * d[1];
        const e = Math.abs((D[0] - a[0]) * d[1] - (D[1] - a[1]) * d[0]);
        if (e < 0.6 && s > DW / 2 - 0.01 && s < L - DW / 2 + 0.01) cuts.push([s - DW / 2, s + DW / 2]);
      }
      cuts.sort((p, q) => p[0] - q[0]);
      const run = (s0: number, s1: number, door: boolean) => {
        const p = at(s0),
          q = at(s1),
          pi = inn(s0),
          qi = inn(s1);
        const y0 = door ? DH : 0;
        vq(facade, p, q, y0, PT, n, (arc + s0) / BAYS, (arc + s1) / BAYS, y0 / PT, 1);
        vq(plaster, pi, qi, y0, G1, [-n[0], -n[1]], 0, 1, 0, 1, PLAST);
        // the parapet's back and its coping
        vq(top, pi, qi, RF, PT, [-n[0], -n[1]], 0, 1, 0, 1, CONC);
        top.quad(
          [p[0], PT, p[1]],
          [q[0], PT, q[1]],
          [qi[0], PT, qi[1]],
          [pi[0], PT, pi[1]],
          [0, 1, 0],
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
          0xd8d2c4,
        );
        if (!door) addSeg(p, q);
        else {
          // the jambs through the wall's thickness, and the head over the opening
          vq(plaster, p, pi, 0, DH, d, 0, 1, 0, 1, CONC);
          vq(plaster, q, qi, 0, DH, [-d[0], -d[1]], 0, 1, 0, 1, CONC);
          plaster.quad(
            [p[0], DH, p[1]],
            [q[0], DH, q[1]],
            [qi[0], DH, qi[1]],
            [pi[0], DH, pi[1]],
            [0, -1, 0],
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
            CONC,
          );
        }
      };
      let s0 = 0;
      for (const [c0, c1] of cuts) {
        if (c0 > s0 + 0.01) run(s0, c0, false);
        run(c0, c1, true);
        s0 = c1;
      }
      if (s0 < L - 0.01) run(s0, L, false);
      arc += L;
    }
  };
  wallRing(OUTER, false);
  for (const H of HOLES) wallRing(H, true);

  // ---- the roofs: a flat slab inside the parapets, low roofs of grey-blue sheet over the three long wings ----
  capHoles(top, OUTER, HOLES, RF, 0xa8a49a);
  const gable = (x0: number, x1: number, z0: number, z1: number, alongX: boolean) => {
    // (s along the ridge, t across it)
    const P = (s: number, t: number, y: number): V3 => (alongX ? [s, y, t] : [t, y, s]);
    const [s0, s1, t0, t1] = alongX ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
    const tm = (t0 + t1) / 2,
      half = (t1 - t0) / 2;
    const sl = Math.hypot(half, RH);
    const up = (k: number): V3 => (alongX ? [0, half, k * RH] : [k * RH, half, 0]);
    const along = (k: number): V3 => (alongX ? [k, 0, 0] : [0, 0, k]);
    const across = (k: number): V3 => (alongX ? [0, 0, k] : [k, 0, 0]);
    for (const [t, k] of [
      [t0, -1],
      [t1, 1],
    ] as [number, number][]) {
      roof.quad(
        P(s0, t, RE),
        P(s1, t, RE),
        P(s1, tm, RE + RH),
        P(s0, tm, RE + RH),
        up(k),
        [s0 / 4, 0],
        [s1 / 4, 0],
        [s1 / 4, sl / 4],
        [s0 / 4, sl / 4],
      );
      // the fascia under the eave
      top.quad(P(s0, t, RF), P(s1, t, RF), P(s1, t, RE), P(s0, t, RE), across(k), [0, 0], [1, 0], [1, 1], [0, 1], CONC);
    }
    for (const [s, k] of [
      [s0, -1],
      [s1, 1],
    ] as [number, number][]) {
      top.quad(
        P(s, t0, RE),
        P(s, t1, RE),
        P(s, tm, RE + RH),
        P(s, tm, RE + RH),
        along(k),
        [0, 0],
        [1, 0],
        [0.5, 1],
        [0.5, 1],
        CONC,
      );
      top.quad(P(s, t0, RF), P(s, t1, RF), P(s, t1, RE), P(s, t0, RE), along(k), [0, 0], [1, 0], [1, 1], [0, 1], CONC);
    }
  };
  gable(X0 + 0.6, X1 - 0.6, Z0 + 0.6, -29, true);
  gable(X0 + 0.6, X1 - 0.6, 29.6, Z1 - 0.6, true);
  gable(65.9, X1 - 0.6, -28.4, 28.9, false);
  // the west wing's flat roof: water tanks and a stair house
  box(top, 3, 2.2, 3, -76, RF + 1.1, -6, 0x9a968c);
  box(top, 3, 2.2, 3, -76, RF + 1.1, 6, 0x9a968c);
  box(top, 5, 3, 4, -42.5, RF + 1.5, 0, CONC);

  // ---- inside: the floor, the walls between rooms, a row of columns down each wing, what can be searched ----
  capHoles(floor, OUTER, HOLES, 0.02, 0xffffff, 2);
  for (const [a, b] of XWALLS) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n: V2 = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
    const m0 = L / 2 - 1.5,
      m1 = L / 2 + 1.5;
    for (const [s0, s1] of [
      [0, m0],
      [m1, L],
    ]) {
      const p = lerp(a, b, s0 / L),
        q = lerp(a, b, s1 / L);
      vq(plaster, p, q, 0, G1, n, 0, 1, 0, 1, PLAST);
      addSeg(p, q);
    }
    vq(plaster, lerp(a, b, m0 / L), lerp(a, b, m1 / L), 2.6, G1, n, 0, 1, 0, 1, PLAST);
  }
  const col = (x: number, z: number) => box(props, 0.6, G1, 0.6, x, G1 / 2, z, 0xd8d4ca);
  const clear = (v: number, avoid: number[]) => avoid.every(a => Math.abs(v - a) > 2.2);
  for (let x = -30; x <= 80; x += 6.5)
    if (clear(x, [5.2, 23.2, 45, 14.2])) {
      col(x, -37.15);
      col(x, 37.45);
    }
  for (let z = -24; z <= 24; z += 6.5)
    if (clear(z, [-12, 12.5, 0.25])) {
      col(74, z);
      col(-76, z);
      col(-42.4, z);
    }
  const conts: LandCont[] = [];
  ROOMS.forEach(([p, label, items, [dx, dz, w, dd, c]], i) => {
    box(props, w, 1.0, dd, p[0] + dx, 0.5, p[1] + dz, c);
    conts.push({ id: `lmk_tb_${i}`, p: T.out(p), label, items: { ...items } });
  });

  // ---- the Baroque garden: gravel, four lawns edged with clipped hedges, the fountain, ponds in the corners ----
  cap(garden, COURT, 0.03, 1, 0xcbbf9f);
  cap(garden, WELL_N, 0.03, 1, 0xb5ab95);
  cap(garden, WELL_S, 0.03, 1, 0xb5ab95);
  const HEDGE = 0x2f5a2a;
  for (const [x0, x1, z0, z1] of [
    [-26, 9.8, -18, -4.8],
    [19.8, 56, -18, -4.8],
    [-26, 9.8, 5.3, 18.5],
    [19.8, 56, 5.3, 18.5],
  ]) {
    cap(
      garden,
      [
        [x0, z0],
        [x1, z0],
        [x1, z1],
        [x0, z1],
      ],
      0.06,
      1,
      0x5f8f45,
    );
    const mx = (x0 + x1) / 2,
      mz = (z0 + z1) / 2;
    // the hedge round it, open in the middle of the long sides
    for (const [a, b] of [
      [x0, mx - 1.2],
      [mx + 1.2, x1],
    ])
      for (const z of [z0, z1]) box(hedge, b - a, 0.8, 0.6, (a + b) / 2, 0.4, z, HEDGE);
    for (const x of [x0, x1]) box(hedge, 0.6, 0.8, z1 - z0, x, 0.4, mz, HEDGE);
    // a diamond of low hedge inside it, a clipped cone in the middle
    const rx = (x1 - x0) / 2 - 3,
      rz = (z1 - z0) / 2 - 2.5;
    const D: V2[] = [
      [mx - rx, mz],
      [mx, mz - rz],
      [mx + rx, mz],
      [mx, mz + rz],
    ];
    for (let k = 0; k < 4; k++) {
      const a = D[k],
        b = D[(k + 1) % 4];
      box(
        hedge,
        Math.hypot(b[0] - a[0], b[1] - a[1]),
        0.5,
        0.45,
        (a[0] + b[0]) / 2,
        0.25,
        (a[1] + b[1]) / 2,
        0x3a6a32,
        -Math.atan2(b[1] - a[1], b[0] - a[0]),
      );
    }
    cyl(hedge, 1.1, 0.25, 2.2, mx, 0, mz, HEDGE, 8);
  }
  // the fountain
  const STONE = 0xd6d0c2;
  cyl(props, 4.2, 4.2, 0.55, CX, 0, CZ, STONE, 24);
  cap(water, ring([CX, CZ], 3.8, 24), 0.56, 1);
  cyl(props, 0.55, 0.35, 1.8, CX, 0.55, CZ, STONE, 10);
  cyl(props, 0.9, 1.3, 0.3, CX, 2.2, CZ, STONE, 16);
  cyl(props, 0.15, 0.1, 0.6, CX, 2.5, CZ, STONE, 6);
  segRing(ring([CX, CZ], 4.3, 12));
  // the corner ponds, triangles against the corners of the courtyard
  for (const P of [
    [
      [52, -25.4],
      [62.3, -25.4],
      [62.3, -15.1],
    ],
    [
      [52, 25.9],
      [62.3, 25.9],
      [62.3, 15.6],
    ],
    [
      [-22.4, -25.4],
      [-32.7, -25.4],
      [-32.7, -15.1],
    ],
    [
      [-22.4, 25.9],
      [-32.7, 25.9],
      [-32.7, 15.6],
    ],
  ] as V2[][]) {
    prism(props, P, 0, 0.45, STONE, 4, 4);
    cap(props, P, 0.45, 1, STONE);
    cap(water, outset(P, -0.45), 0.46, 1);
    segRing(P);
  }
  // benches along the cross walk, lamps at the fountain
  for (const x of [0, 29.6]) for (const z of [CZ - 3.9, CZ + 3.9]) box(props, 1.8, 0.45, 0.5, x, 0.23, z, 0x6a4a30);
  for (const [x, z] of [
    [CX - 7.5, CZ - 3.3],
    [CX + 7.5, CZ - 3.3],
    [CX - 7.5, CZ + 3.3],
    [CX + 7.5, CZ + 3.3],
  ]) {
    cyl(props, 0.09, 0.07, 3.2, x, 0, z, 0x2a2e30, 6);
    box(glow, 0.35, 0.45, 0.35, x, 3.4, z, 0xfff0d0);
  }

  // ---- the boiler house's chimney, east of the factory ----
  box(chim, 4.2, 1.2, 4.2, CHIM[0], 0.6, CHIM[1], 0x9c958a);
  cyl(chim, 1.8, 1.1, 40, CHIM[0], 1.2, CHIM[1], 0xcfc6b4, 16);
  cyl(chim, 1.24, 1.22, 0.8, CHIM[0], 36.4, CHIM[1], 0x6a625a, 16);
  cyl(chim, 1.25, 1.25, 0.6, CHIM[0], 40.8, CHIM[1], 0x5a524a, 16);
  box(red, 0.3, 0.3, 0.3, CHIM[0], 41.6, CHIM[1], 0xffffff);
  segRing(ring(CHIM, 2.2, 8));

  // ---- materials and meshes ----
  const facadeM = cutMat({
    map: facadeTex(),
    roughness: 0.75,
    emissive: 0xffffff,
    emissiveMap: facadeLitTex(),
    emissiveIntensity: 0,
  });
  const roofM = cutMat({ map: roofTex(), roughness: 0.55, metalness: 0.35 });
  const topM = cutMat({ vertexColors: true, roughness: 0.85 });
  const plasterM = cutMat({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  const floorM = new THREE.MeshStandardMaterial({
    map: floorTex(),
    roughness: 0.6,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const gardenM = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const hedgeM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const waterM = new THREE.MeshStandardMaterial({ color: 0x3f6a78, roughness: 0.08, metalness: 0.3 });
  const propsM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  const chimM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const glowM = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffe6b0, emissiveIntensity: 0 });
  const redM = new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff2010, emissiveIntensity: 0 });
  let tris = 0,
    meshes = 0;
  const mk = (B: Buf, m: THREE.Material, name: string, shadow = true) => {
    const geo = B.geo();
    if (!geo) return;
    const me = new THREE.Mesh(geo, m);
    me.name = 'tobacco:' + name;
    me.castShadow = shadow;
    me.receiveShadow = true;
    root.add(me);
    tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    meshes++;
  };
  mk(facade, facadeM, 'walls');
  mk(roof, roofM, 'roof');
  // (no shadow: the tanks on the roof would leave theirs on the floor when the roof is lifted off)
  mk(top, topM, 'top', false);
  mk(plaster, plasterM, 'inside', false);
  mk(floor, floorM, 'floor', false);
  mk(garden, gardenM, 'garden', false);
  mk(hedge, hedgeM, 'hedges');
  mk(water, waterM, 'water', false);
  mk(props, propsM, 'props');
  mk(chim, chimM, 'chimney');
  mk(glow, glowM, 'lamps', false);
  mk(red, redM, 'beacon', false);

  const local = (x: number, z: number) => T.in(x, z);
  const walk: WalkIn = {
    O: [0, 0],
    U: T.U,
    ub: [X0 - 1.5, X1 + 1.5, Z0 - 1.5, Z1 + 1.5],
    // under a roof only in the ring itself; the cut applies in the courtyard too (walled in on every side)
    roofAt: (x, z) => {
      const [u, v] = local(x, z);
      return u > X0 && u < X1 && v > Z0 && v < Z1 && !HOLES.some(H => pipL([u, v], H));
    },
    inside: (x, z) => {
      const [u, v] = local(x, z);
      return u > X0 + 0.1 && u < X1 - 0.1 && v > Z0 + 0.1 && v < Z1 - 0.1;
    },
  };
  return {
    conts,
    walk,
    stats: { tris: Math.round(tris), meshes },
    tick(night, power, t) {
      const lit = power ? night : 0;
      facadeM.emissiveIntensity = lit * 0.85;
      glowM.emissiveIntensity = lit > 0.2 ? 1.4 : 0;
      // the beacon on the chimney blinks at night while there is power
      redM.emissiveIntensity = lit > 0.2 ? (Math.sin(t * 3.5) > 0.3 ? 1.6 : 0.1) : 0;
    },
  };
}
