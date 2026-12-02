// v24.45 臺北大巨蛋, built from photographs and OpenStreetMap (way 442195153). An ellipse 227 m east–west and 167 m
// north–south; the published figures (Wikipedia, only looked at): 64 m above the street, a fixed roof and walls clad in
// pale grey titanium, a baseball field of 400 ft to centre and 335 ft down the lines. From the photos: a band of wall that
// bulges a little, with long strips of glass, a lip where the wall meets the roof, and the roof rising to a flat crown.
// The field here is a little smaller than the real one (centre 114 m, lines 97 m) so that stands fit all round; it lies
// at street level (the real one is sunk 10.5 m). Inside you can walk the concourse round the bowl and go down the four
// tunnels onto the field. Next to it on the west, the mall of the same development (遠東 Garden City, way 442195152).
import * as THREE from 'three';
import type { LandCont, WalkIn } from './landmarks';
import { Buf, cap, capHoles, canvasTex, pipL, prism } from './t101';
import { cutMat, type LandBuilt } from './sunyat';

type V2 = [number, number];
type V3 = [number, number, number];

/** the outer wall (OSM), the inside of it, the back of the stands */
const AW = 113.4,
  BW = 83.4,
  AI = 110.4,
  BI = 80.4,
  AB = 104,
  BB = 76;
/** home plate; centre field is towards -z */
const H: V2 = [0, 50];
const CFR = 114,
  LINE = 97,
  BACK = 15,
  FOUL = 13;
const YB = 22, // the top of the stands
  GS = 5.5; // the street storey of the outer wall
const TUN = 2.6; // half width of the four tunnels
/** 遠東 Garden City (OSM way 442195152, simplified), against the dome's west side */
// prettier-ignore
const MALL: V2[] = [[-54.1,81.1],[-54.2,86.1],[-72.1,86.2],[-78.9,84.4],[-94.7,74.8],[-117.2,54.7],[-128.1,49.8],[-146.9,47.5],[-150.7,45.5],[-153.8,39.9],[-153.6,-37.4],[-150.6,-120.8],[-144.1,-127.2],[-119.2,-127.8],[-84.8,-126.7],[-80.7,-125.5],[-76.5,-121],[-78.8,-119.7],[-79,-64.6],[-97,-54.9],[-104.7,-41.1],[-112.4,-13.9],[-112.5,12.6],[-106.7,37.2],[-99.9,51.5],[-96.8,54.1],[-101.1,59.1],[-87.4,68.1],[-88.9,70.5],[-82.4,73.5]];
const MALL_H = 30;

let sd = 2023;
const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;

// ---- textures ----
/** the outer wall: titanium panels with strips of glass (4 m by 32 m: u along the wall, v up) */
const wallTex = () =>
  canvasTex(64, 512, c => {
    c.fillStyle = '#b9bfc4';
    c.fillRect(0, 0, 64, 512);
    for (let y = 0; y < 512; y += 16) {
      const v = 176 + rr() * 26;
      c.fillStyle = `rgb(${v},${v + 4},${v + 9})`;
      c.fillRect(0, y, 64, 15);
    }
    // glass strips (from the top of the texture = the top of the wall)
    for (const [y0, h] of [
      [60, 48],
      [190, 40],
      [300, 52],
    ]) {
      c.fillStyle = '#3b5566';
      c.fillRect(0, y0, 64, h);
      c.fillStyle = 'rgba(190,220,235,.28)';
      c.fillRect(0, y0, 64, h * 0.35);
      c.fillStyle = 'rgba(40,50,58,.9)';
      c.fillRect(0, y0, 2, h);
    }
  });
const wallLitTex = () =>
  canvasTex(64, 512, c => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, 64, 512);
    for (const [y0, h] of [
      [60, 48],
      [190, 40],
      [300, 52],
    ]) {
      c.fillStyle = rr() < 0.5 ? '#ffe2b0' : '#d8ecff';
      c.fillRect(2, y0 + 4, 60, h - 8);
    }
  });
/** the roof: titanium, seams running from the crown down to the lip */
const roofTex = () =>
  canvasTex(64, 256, c => {
    c.fillStyle = '#9aa3ab';
    c.fillRect(0, 0, 64, 256);
    for (let y = 0; y < 256; y += 8) {
      const v = 146 + rr() * 22;
      c.fillStyle = `rgb(${v},${v + 6},${v + 12})`;
      c.fillRect(0, y, 64, 7);
    }
    c.fillStyle = 'rgba(225,232,238,.6)';
    c.fillRect(0, 0, 3, 256);
    c.fillStyle = 'rgba(60,68,76,.35)';
    c.fillRect(3, 0, 1, 256);
  });
/** the street storey: glass doors and shopfronts (6 m by 5.5 m) */
const shopTex = () =>
  canvasTex(128, 128, c => {
    c.fillStyle = '#2a3238';
    c.fillRect(0, 0, 128, 128);
    for (let k = 0; k < 3; k++) {
      c.fillStyle = '#4f6470';
      c.fillRect(k * 42 + 3, 14, 37, 110);
      c.fillStyle = 'rgba(200,225,235,.25)';
      c.fillRect(k * 42 + 3, 14, 37, 34);
    }
    c.fillStyle = '#c3c8cc';
    c.fillRect(0, 0, 128, 12);
  });
const shopLitTex = () =>
  canvasTex(128, 128, c => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, 128, 128);
    for (let k = 0; k < 3; k++) {
      c.fillStyle = '#ffe4b8';
      c.fillRect(k * 42 + 5, 16, 33, 106);
    }
  });
/** the mall: blue-green glass, a storey of 4.5 m, mullions every 4 m */
const mallTex = () =>
  canvasTex(64, 64, c => {
    const v = 0.9 + rr() * 0.2;
    c.fillStyle = `rgb(${70 * v},${100 * v},${112 * v})`;
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = 'rgba(200,225,232,.25)';
    c.fillRect(0, 0, 64, 22);
    c.fillStyle = '#2c3438';
    c.fillRect(0, 52, 64, 12);
    c.fillStyle = '#c8cdd0';
    c.fillRect(0, 0, 2, 64);
    c.fillRect(0, 51, 64, 2);
  });
const mallLitTex = () =>
  canvasTex(64, 64, c => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = '#ffe6c0';
    c.fillRect(3, 3, 59, 46);
  });
/** seats: rows of black, grey and white seats, an aisle of steps every so often (u along the row, v up the slope) */
const seatTex = () =>
  canvasTex(256, 128, c => {
    c.fillStyle = '#5a5d60';
    c.fillRect(0, 0, 256, 128);
    for (let r = 0; r < 8; r++)
      for (let k = 0; k < 64; k++) {
        const q = rr();
        c.fillStyle = q < 0.45 ? '#1e2023' : q < 0.8 ? '#7d8185' : '#d9dbdc';
        c.fillRect(k * 4, r * 16 + 4, 3, 9);
      }
    c.fillStyle = '#a7a39a';
    c.fillRect(124, 0, 8, 128);
    c.fillStyle = 'rgba(30,30,30,.5)';
    for (let r = 0; r < 8; r++) c.fillRect(0, r * 16 + 14, 256, 2);
  });
/** the field: turf mown in stripes (8 m) */
const turfTex = () =>
  canvasTex(64, 64, c => {
    for (let k = 0; k < 2; k++) {
      c.fillStyle = k ? '#3f7d3a' : '#468a40';
      c.fillRect(0, k * 32, 64, 32);
    }
    for (let i = 0; i < 300; i++) {
      c.fillStyle = `rgba(20,50,20,${rr() * 0.15})`;
      c.fillRect(rr() * 64, rr() * 64, 1, 1);
    }
  });
const screenTex = () => {
  const t = canvasTex(512, 288, c => {
    c.fillStyle = '#081018';
    c.fillRect(0, 0, 512, 288);
    c.fillStyle = '#1c3a5a';
    c.fillRect(10, 10, 492, 70);
    c.fillStyle = '#ffd24a';
    c.font = 'bold 46px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('TAIPEI DOME', 256, 46);
    c.font = 'bold 40px monospace';
    c.fillStyle = '#e8eef2';
    for (let r = 0; r < 2; r++) {
      c.fillText(['HOME', 'AWAY'][r], 110, 130 + r * 56);
      c.fillText('0  0  0  0  0  0  0  0  0', 330, 130 + r * 56);
    }
    c.fillStyle = '#3ad06a';
    c.fillText('B ●●●  S ●●  O ●●', 256, 250);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
};

/** a point on the ellipse (a, b) in direction θ from the centre */
const ell = (a: number, b: number, t: number): V2 => {
  const c = Math.cos(t),
    s = Math.sin(t);
  const r = 1 / Math.hypot(c / a, s / b);
  return [c * r, s * r];
};
/** where the ray from the centre in direction θ leaves polygon P (P contains the centre) */
function rayOut(P: V2[], t: number): V2 {
  const dx = Math.cos(t),
    dz = Math.sin(t);
  let best = 1e9;
  for (let i = 0; i < P.length; i++) {
    const a = P[i],
      b = P[(i + 1) % P.length];
    const ex = b[0] - a[0],
      ez = b[1] - a[1];
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const s = (a[0] * ez - a[1] * ex) / den;
    const u = (a[0] * dz - a[1] * dx) / den;
    if (s > 0 && u >= 0 && u <= 1 && s < best) best = s;
  }
  return [dx * best, dz * best];
}
/** where the line through (0,0) + o·n in direction d leaves polygon P */
function lineOut(P: V2[], o: V2, d: V2): V2 {
  let best = 1e9;
  for (let i = 0; i < P.length; i++) {
    const a = P[i],
      b = P[(i + 1) % P.length];
    const ex = b[0] - a[0],
      ez = b[1] - a[1];
    const den = d[0] * ez - d[1] * ex;
    if (Math.abs(den) < 1e-9) continue;
    const s = ((a[0] - o[0]) * ez - (a[1] - o[1]) * ex) / den;
    const u = ((a[0] - o[0]) * d[1] - (a[1] - o[1]) * d[0]) / den;
    if (s > 0 && u >= 0 && u <= 1 && s < best) best = s;
  }
  return [o[0] + d[0] * best, o[1] + d[1] * best];
}
/** where the same line meets the ellipse (a, b) */
function lineEll(a: number, b: number, o: V2, d: V2): V2 {
  // (ox + s dx)²/a² + (oz + s dz)²/b² = 1, larger root
  const A = (d[0] * d[0]) / (a * a) + (d[1] * d[1]) / (b * b);
  const B = 2 * ((o[0] * d[0]) / (a * a) + (o[1] * d[1]) / (b * b));
  const C = (o[0] * o[0]) / (a * a) + (o[1] * o[1]) / (b * b) - 1;
  const s = (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
  return [o[0] + d[0] * s, o[1] + d[1] * s];
}
export const inEll = (x: number, z: number, a: number, b: number) => (x / a) ** 2 + (z / b) ** 2 < 1;

/** the field: fair ground to the fence, foul ground to the stands, round behind home plate */
function fieldOutline(): { F: V2[]; fair: (p: V2) => boolean } {
  const d = (f: number): V2 => [Math.sin(f), -Math.cos(f)];
  const R = (f: number) => LINE + (CFR - LINE) * Math.cos(2 * f);
  const P: V2[] = [];
  const q = Math.PI / 4;
  for (let i = 0; i <= 24; i++) {
    const f = -q + (2 * q * i) / 24;
    P.push([H[0] + d(f)[0] * R(f), H[1] + d(f)[1] * R(f)]);
  }
  // first-base side: out from the pole, back along the line 13 m off it, round behind home, out along third
  const side = (sg: number) => {
    const u = d(sg * q),
      n: V2 = [sg * Math.cos(q), Math.sin(q)];
    const t0 = Math.sqrt(BACK * BACK - FOUL * FOUL);
    return { u, n, t0 };
  };
  const r1 = side(1),
    r3 = side(-1);
  P.push([H[0] + r1.u[0] * LINE + r1.n[0] * FOUL, H[1] + r1.u[1] * LINE + r1.n[1] * FOUL]);
  P.push([H[0] + r1.u[0] * r1.t0 + r1.n[0] * FOUL, H[1] + r1.u[1] * r1.t0 + r1.n[1] * FOUL]);
  const a0 = Math.atan2(r1.u[1] * r1.t0 + r1.n[1] * FOUL, r1.u[0] * r1.t0 + r1.n[0] * FOUL);
  const a1 = Math.atan2(r3.u[1] * r3.t0 + r3.n[1] * FOUL, r3.u[0] * r3.t0 + r3.n[0] * FOUL);
  for (let i = 1; i < 12; i++) {
    const a = a0 + ((a1 - a0) * i) / 12;
    P.push([H[0] + Math.cos(a) * BACK, H[1] + Math.sin(a) * BACK]);
  }
  P.push([H[0] + r3.u[0] * r3.t0 + r3.n[0] * FOUL, H[1] + r3.u[1] * r3.t0 + r3.n[1] * FOUL]);
  P.push([H[0] + r3.u[0] * LINE + r3.n[0] * FOUL, H[1] + r3.u[1] * LINE + r3.n[1] * FOUL]);
  const fair = (p: V2) => {
    const x = p[0] - H[0],
      z = p[1] - H[1];
    return -z > Math.abs(x) - 0.5;
  };
  return { F: P, fair };
}

export function buildDome(g: THREE.Group, addSeg: (a: V2, b: V2) => void): LandBuilt {
  sd = 2023;
  const shell = new Buf(),
    roof = new Buf(),
    street = new Buf(),
    metal = new Buf(),
    plaster = new Buf(),
    stands = new Buf(),
    walls = new Buf(),
    turf = new Buf(),
    marks = new Buf(),
    props = new Buf(),
    mall = new Buf(),
    mallStreet = new Buf(),
    mallTop = new Buf(),
    floor = new Buf();
  const box = (B: Buf, w: number, h: number, d: number, x: number, y: number, z: number, col: number, ry = 0) => {
    const b = new THREE.BoxGeometry(w, h, d);
    if (ry) b.rotateY(ry);
    b.translate(x, y, z);
    B.add(b, col);
  };
  const vq = (
    B: Buf,
    a: V2,
    b: V2,
    y0: number,
    y1: number,
    out: V2,
    u0: number,
    u1: number,
    vs: number,
    col = 0xffffff,
  ) =>
    B.quad(
      [a[0], y0, a[1]],
      [b[0], y0, b[1]],
      [b[0], y1, b[1]],
      [a[0], y1, a[1]],
      [out[0], 0, out[1]],
      [u0, y0 / vs],
      [u1, y0 / vs],
      [u1, y1 / vs],
      [u0, y1 / vs],
      col,
    );
  const N = 144;
  const TH = Array.from({ length: N }, (_, i) => (i / N) * Math.PI * 2);

  // ---- the shell: the street storey (doors), the wall with its glass, the lip, the roof up to the crown ----
  // eight entrances in the street storey (angles), 7 m wide
  // (none where the mall stands against it)
  const DOORS = [0, 1, 2, 3, 4, 5, 6, 7]
    .map(k => (k * Math.PI) / 4 + Math.PI / 8)
    .filter(a => !pipL(ell(AW + 3, BW + 3, a), MALL));
  const doorAt = (t: number) => DOORS.some(a => Math.abs(Math.atan2(Math.sin(t - a), Math.cos(t - a))) * 97 < 3.5);
  let arc = 0;
  for (let i = 0; i < N; i++) {
    const t0 = TH[i],
      t1 = TH[(i + 1) % N];
    const a = ell(AW, BW, t0),
      b = ell(AW, BW, t1);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const out: V2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const door = doorAt((t0 + t1) / 2);
    vq(street, a, b, door ? 3.6 : 0, GS, out, arc / 6, (arc + L) / 6, GS);
    const ai = ell(AI, BI, t0),
      bi = ell(AI, BI, t1);
    if (!door) {
      addSeg(a, b);
      addSeg(ai, bi);
      vq(plaster, ai, bi, 0, 6, [-out[0], -out[1]], 0, 1, 1, 0xd8d6d0);
    } else {
      vq(metal, a, b, 3.6, 3.9, out, 0, 1, 1, 0x30363a);
      // the doorway through the wall's thickness, where a door run starts and ends
      if (!doorAt(TH[(i + N - 1) % N] + Math.PI / N)) {
        vq(plaster, a, ai, 0, 3.6, [b[0] - a[0], b[1] - a[1]], 0, 1, 1, 0x8f8c86);
        addSeg(a, ai);
      }
      if (!doorAt(t1 + Math.PI / N)) {
        vq(plaster, b, bi, 0, 3.6, [a[0] - b[0], a[1] - b[1]], 0, 1, 1, 0x8f8c86);
        addSeg(b, bi);
      }
    }
    arc += L;
  }
  // [scale of the footprint, height] up the wall, the lip and the roof
  const PROF: [number, number][] = [
    [1.0, GS],
    [1.012, 12],
    [1.015, 19],
    [1.008, 25],
    [0.996, 29.6],
    [1.03, 30.4],
    [1.03, 31.8],
    [0.99, 32.6],
    [0.95, 39],
    [0.88, 46.5],
    [0.78, 53],
    [0.64, 58.4],
    [0.46, 62],
    [0.26, 63.6],
    [0.001, 64],
  ];
  const ring = (k: number) => TH.map(t => ell(AW * k, BW * k, t));
  let v = 0;
  for (let j = 0; j + 1 < PROF.length; j++) {
    const [k0, y0] = PROF[j],
      [k1, y1] = PROF[j + 1];
    const R0 = ring(k0),
      R1 = ring(k1);
    const dl = Math.hypot((k1 - k0) * BW, y1 - y0);
    const roofPart = j >= 7;
    const B = roofPart ? roof : j >= 4 && j < 7 ? metal : shell;
    let s = 0;
    for (let i = 0; i < N; i++) {
      const i1 = (i + 1) % N;
      const L = Math.hypot(R0[i1][0] - R0[i][0], R0[i1][1] - R0[i][1]);
      const out: V3 = [R0[i][0] + R0[i1][0], 1, R0[i][1] + R0[i1][1]];
      // roof seams: u by angle (one panel per sample), wall: by metres
      const ua = roofPart ? i : s / 4,
        ub = roofPart ? i + 1 : (s + L) / 4;
      const va = roofPart ? v / 32 : 1 - (y0 - GS) / 32,
        vb = roofPart ? (v + dl) / 32 : 1 - (y1 - GS) / 32;
      B.quad(
        [R0[i][0], y0, R0[i][1]],
        [R0[i1][0], y0, R0[i1][1]],
        [R1[i1][0], y1, R1[i1][1]],
        [R1[i][0], y1, R1[i][1]],
        out,
        [ua, va],
        [ub, va],
        [ub, vb],
        [ua, vb],
        roofPart ? 0xffffff : B === metal ? 0xd7dbde : 0xffffff,
      );
      s += L;
    }
    v += dl;
  }

  // ---- the bowl: stands from the field wall up to the concourse, cut by four tunnels ----
  const { F, fair } = fieldOutline();
  // the four tunnels: along ±x and ±z through the centre, each [direction, its two side lines' offset normal]
  const TUNS: { d: V2; n: V2 }[] = [
    { d: [1, 0], n: [0, 1] },
    { d: [-1, 0], n: [0, 1] },
    { d: [0, 1], n: [1, 0] },
    { d: [0, -1], n: [1, 0] },
  ];
  type Col = { f: V2; b: V2 };
  const cols: (Col | null)[] = [];
  const inTun = (t: number) =>
    TUNS.find(T => {
      const p = ell(AB, BB, t);
      return p[0] * T.d[0] + p[1] * T.d[1] > 0 && Math.abs(p[0] * T.n[0] + p[1] * T.n[1]) < TUN;
    });
  for (const t of TH) cols.push(inTun(t) ? null : { f: rayOut(F, t), b: ell(AB, BB, t) });
  // the tunnels' edges, exact: lines offset ±TUN from the axis
  const edge = (T: { d: V2; n: V2 }, sg: number): Col => {
    const o: V2 = [T.n[0] * TUN * sg, T.n[1] * TUN * sg];
    return { f: lineOut(F, o, T.d), b: lineEll(AB, BB, o, T.d) };
  };
  // walk round: a run of columns between two tunnels, bounded by their edges
  const runs: Col[][] = [];
  {
    let cur: Col[] = [];
    let start = cols.findIndex((c, i) => c && !cols[(i + N - 1) % N]);
    if (start < 0) start = 0;
    for (let k = 0; k < N; k++) {
      const i = (start + k) % N;
      const c = cols[i];
      if (c) {
        if (!cur.length) {
          // the edge of the tunnel just behind
          const T = inTun(TH[(i + N - 1) % N])!;
          const e1 = edge(T, 1),
            e2 = edge(T, -1);
          cur.push(
            Math.hypot(e1.b[0] - c.b[0], e1.b[1] - c.b[1]) < Math.hypot(e2.b[0] - c.b[0], e2.b[1] - c.b[1]) ? e1 : e2,
          );
        }
        cur.push(c);
      } else if (cur.length) {
        const T = inTun(TH[i])!;
        const last = cur[cur.length - 1];
        const e1 = edge(T, 1),
          e2 = edge(T, -1);
        cur.push(
          Math.hypot(e1.b[0] - last.b[0], e1.b[1] - last.b[1]) < Math.hypot(e2.b[0] - last.b[0], e2.b[1] - last.b[1])
            ? e1
            : e2,
        );
        runs.push(cur);
        cur = [];
      }
    }
    if (cur.length) runs.push(cur);
  }
  const yF = (p: V2) => (fair(p) ? 3.5 : 1.4);
  const ROWS = 6;
  for (const run of runs) {
    let s = 0;
    for (let j = 0; j + 1 < run.length; j++) {
      const A = run[j],
        B = run[j + 1];
      const L = Math.hypot(B.b[0] - A.b[0], B.b[1] - A.b[1]);
      for (let r = 0; r < ROWS; r++) {
        const f0 = r / ROWS,
          f1 = (r + 1) / ROWS;
        const P = (c: Col, f: number): V3 => {
          const y0 = yF(c.f);
          return [c.f[0] + (c.b[0] - c.f[0]) * f, y0 + (YB - y0) * Math.pow(f, 1.12), c.f[1] + (c.b[1] - c.f[1]) * f];
        };
        const da = Math.hypot(A.b[0] - A.f[0], A.b[1] - A.f[1]);
        stands.quad(
          P(A, f0),
          P(B, f0),
          P(B, f1),
          P(A, f1),
          [0, 1, 0],
          [s / 32, (f0 * da) / 6],
          [(s + L) / 32, (f0 * da) / 6],
          [(s + L) / 32, (f1 * da) / 6],
          [s / 32, (f1 * da) / 6],
        );
      }
      // the field wall (padded, dark green) and the back of the stands
      const ya = yF(A.f),
        yb = yF(B.f);
      walls.quad(
        [A.f[0], 0, A.f[1]],
        [B.f[0], 0, B.f[1]],
        [B.f[0], yb, B.f[1]],
        [A.f[0], ya, A.f[1]],
        [-(A.f[0] + B.f[0]), 0, -(A.f[1] + B.f[1])],
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
        ya > 2 ? 0x1f4a3a : 0x24323e,
      );
      walls.quad(
        [A.f[0], ya, A.f[1]],
        [B.f[0], yb, B.f[1]],
        [B.f[0], yb + 0.1, B.f[1]],
        [A.f[0], ya + 0.1, A.f[1]],
        [0, 1, 0],
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
        0xe0c040,
      );
      addSeg(A.f, B.f);
      vq(walls, A.b, B.b, 0, YB, [A.b[0] + B.b[0], A.b[1] + B.b[1]], 0, 1, 1, 0x9a9890);
      addSeg(A.b, B.b);
      s += L;
    }
    // the tunnel walls at both ends of the run
    for (const c of [run[0], run[run.length - 1]]) {
      const y0 = yF(c.f);
      const nx = -(c.b[1] - c.f[1]),
        nz = c.b[0] - c.f[0];
      for (const sg of [1, -1])
        walls.quad(
          [c.f[0], 0, c.f[1]],
          [c.b[0], 0, c.b[1]],
          [c.b[0], YB, c.b[1]],
          [c.f[0], y0, c.f[1]],
          [nx * sg, 0, nz * sg],
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
          0x8c8a84,
        );
      addSeg(c.f, c.b);
    }
  }

  // ---- the field: turf, the warning track, the dirt cut-outs, the lines, the bases ----
  cap(turf, F, 0.04, 1);
  // the concourse and the ground under the stands: polished concrete inside the outer wall
  // (round the field, not under it: the turf is only 2 cm over it)
  capHoles(
    floor,
    TH.map(t => ell(AI, BI, t)),
    [F],
    0.02,
    0xb9b6ae,
  );
  {
    // warning track: a dirt band inside the fence
    const d = (f: number): V2 => [Math.sin(f), -Math.cos(f)];
    const R = (f: number) => LINE + (CFR - LINE) * Math.cos(2 * f);
    for (let i = 0; i < 24; i++) {
      const f0 = -Math.PI / 4 + (Math.PI / 2) * (i / 24),
        f1 = -Math.PI / 4 + (Math.PI / 2) * ((i + 1) / 24);
      const o = (f: number, r: number): V3 => [H[0] + d(f)[0] * r, 0.07, H[1] + d(f)[1] * r];
      marks.quad(
        o(f0, R(f0) - 4.5),
        o(f1, R(f1) - 4.5),
        o(f1, R(f1)),
        o(f0, R(f0)),
        [0, 1, 0],
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
        0x9a6a44,
      );
    }
    const disc = (x: number, z: number, r: number, col: number, y = 0.08, n = 20) => {
      const P: V2[] = Array.from({ length: n }, (_, i) => [
        x + Math.cos((i / n) * Math.PI * 2) * r,
        z + Math.sin((i / n) * Math.PI * 2) * r,
      ]);
      cap(marks, P, y, 1, col);
    };
    const DIRT = 0xa87650;
    const b1: V2 = [H[0] + 19.4, H[1] - 19.4],
      b2: V2 = [H[0], H[1] - 38.8],
      b3: V2 = [H[0] - 19.4, H[1] - 19.4];
    disc(H[0], H[1], 4.2, DIRT);
    disc(H[0], H[1] - 18.4, 2.8, DIRT);
    for (const b of [b1, b2, b3]) disc(b[0], b[1], 2.8, DIRT);
    // base paths (dirt strips) and the white lines
    const strip = (a: V2, b: V2, w: number, col: number, y: number) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = (-(b[1] - a[1]) / L) * w,
        nz = ((b[0] - a[0]) / L) * w;
      marks.quad(
        [a[0] + nx, y, a[1] + nz],
        [b[0] + nx, y, b[1] + nz],
        [b[0] - nx, y, b[1] - nz],
        [a[0] - nx, y, a[1] - nz],
        [0, 1, 0],
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
        col,
      );
    };
    for (const [a, b] of [
      [H, b1],
      [b1, b2],
      [b2, b3],
      [b3, H],
    ] as [V2, V2][])
      strip(a, b, 0.9, DIRT, 0.075);
    const u1: V2 = [Math.SQRT1_2, -Math.SQRT1_2],
      u3: V2 = [-Math.SQRT1_2, -Math.SQRT1_2];
    strip(H, [H[0] + u1[0] * LINE, H[1] + u1[1] * LINE], 0.12, 0xf2f2ee, 0.09);
    strip(H, [H[0] + u3[0] * LINE, H[1] + u3[1] * LINE], 0.12, 0xf2f2ee, 0.09);
    for (const b of [b1, b2, b3]) box(props, 0.4, 0.1, 0.4, b[0], 0.13, b[1], 0xffffff, Math.PI / 4);
    box(props, 0.45, 0.06, 0.45, H[0], 0.12, H[1], 0xffffff, Math.PI / 4);
    // the foul poles
    for (const u of [u1, u3]) box(props, 0.35, 26, 0.35, H[0] + u[0] * LINE, 13, H[1] + u[1] * LINE, 0xf0d020);
  }
  const conts: LandCont[] = [];
  let ci = 0;
  const cont = (p: V2, label: string, items: Record<string, number>) =>
    conts.push({ id: `lmk_dome_${ci++}`, p, label, items });
  // the dugouts along the lines, against the foul-ground wall
  for (const [sg, label, items] of [
    [1, '一壘休息區', { bat: 1, sport: 2, water: 1 }],
    [-1, '三壘休息區', { bat: 1, sport: 1, bandage: 1 }],
  ] as [number, string, Record<string, number>][]) {
    const u: V2 = [sg * Math.SQRT1_2, -Math.SQRT1_2],
      n: V2 = [sg * Math.SQRT1_2, Math.SQRT1_2];
    const c: V2 = [H[0] + u[0] * 30 + n[0] * (FOUL - 1.6), H[1] + u[1] * 30 + n[1] * (FOUL - 1.6)];
    const ry = Math.atan2(u[0], u[1]);
    box(props, 0.5, 0.45, 12, c[0], 0.23, c[1], 0x2a4a7a, ry);
    box(props, 2.6, 0.15, 13, c[0] - n[0] * 0.4, 2.6, c[1] - n[1] * 0.4, 0x2a3036, ry);
    box(props, 1.1, 1.0, 0.6, c[0] + u[0] * 5, 0.5, c[1] + u[1] * 5, 0x5a4a3a, ry);
    cont([c[0] - n[0] * 1.2, c[1] - n[1] * 1.2], label, items);
  }

  // ---- the concourse: stands selling food and things, against the back of the bowl ----
  const STALLS: [number, string, Record<string, number>, number][] = [
    [-Math.PI / 2 + 0.35, '販賣部', { bento: 1, chicken: 1, tea: 2 }, 0xb04a2a],
    [Math.PI / 2 - 0.35, '販賣部', { sausage: 2, water: 2, oden: 1 }, 0xb04a2a],
    [0.3, '飲料攤', { water: 2, tea: 1, sport: 1 }, 0x2a6ab0],
    [Math.PI - 0.3, '球迷商品店', { bat: 1, cloth: 1, umbrella: 1 }, 0x1f3f8a],
    [Math.PI / 2 + 0.9, '便利商店', { snack: 2, cupnoodle: 2, water: 2 }, 0x2f6a5a],
    [Math.PI / 2 - 0.9, '醫護站', { bandage: 2, pill: 1, medkit: 1 }, 0xd8d8d8],
    [-0.75, '器材室', { sport: 2, battery: 2, radio: 1 }, 0x4a4f54],
    [-Math.PI + 0.75, '清潔用品間', { bucket: 1, tissue: 2, mask: 1 }, 0x6a6a5a],
    [Math.PI / 2 + 0.3, '轉播控制室', { battery: 2, powerbank: 1 }, 0x3a3a3a],
  ];
  for (const [t, label, items, col] of STALLS) {
    const p = ell(AB, BB, t);
    const n: V2 = [p[0] / (AB * AB), p[1] / (BB * BB)];
    const nl = Math.hypot(n[0], n[1]);
    const nx = n[0] / nl,
      nz = n[1] / nl;
    const ry = Math.atan2(nx, nz);
    box(props, 6, 2.4, 0.8, p[0] + nx * 0.45, 1.2, p[1] + nz * 0.45, col, ry);
    box(props, 5, 1.05, 0.7, p[0] + nx * 1.6, 0.53, p[1] + nz * 1.6, 0xd9d4c8, ry);
    cont([p[0] + nx * 2.6, p[1] + nz * 2.6], label, items);
  }

  // ---- the scoreboard over centre field, hung from the roof ----
  const scr = new THREE.PlaneGeometry(30.7, 17.3);
  scr.translate(0, 38, -BB + 2.5);
  {
    box(props, 32, 18.5, 1.2, 0, 38, -BB + 1.8, 0x22262a);
  }

  // ---- 遠東 Garden City (way 442195152), the mall on the west: glass over a street storey of shops ----
  prism(mallStreet, MALL, 0, GS, 0xffffff, 6, GS);
  prism(mall, MALL, GS, MALL_H, 0xffffff, 4, 4.5);
  prism(mallTop, MALL, MALL_H, MALL_H + 1.2, 0xc9ccce);
  cap(mallTop, MALL, MALL_H + 1.2, 1, 0x8e918d);
  for (let i = 0; i < MALL.length; i++) addSeg(MALL[i], MALL[(i + 1) % MALL.length]);

  // ---- materials and meshes ----
  const shellM = cutMat({
    map: wallTex(),
    roughness: 0.35,
    metalness: 0.45,
    emissive: 0xffffff,
    emissiveMap: wallLitTex(),
    emissiveIntensity: 0,
  });
  const roofM = cutMat({ map: roofTex(), roughness: 0.4, metalness: 0.5 });
  const streetM = cutMat({
    map: shopTex(),
    roughness: 0.3,
    emissive: 0xffffff,
    emissiveMap: shopLitTex(),
    emissiveIntensity: 0,
  });
  const metalM = cutMat({
    vertexColors: true,
    roughness: 0.35,
    metalness: 0.5,
    emissive: 0xfff0d0,
    emissiveIntensity: 0,
  });
  const plasterM = cutMat({ vertexColors: true, roughness: 0.85 });
  const standM = new THREE.MeshStandardMaterial({ map: seatTex(), roughness: 0.8 });
  const wallsM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const turfM = new THREE.MeshStandardMaterial({ map: turfTex(), roughness: 0.95 });
  const marksM = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const propsM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  const floorM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  // the mall is not cut away when you are inside the dome (part of it stands within the dome's box)
  const mallM = new THREE.MeshStandardMaterial({
    map: mallTex(),
    roughness: 0.25,
    metalness: 0.3,
    emissive: 0xffffff,
    emissiveMap: mallLitTex(),
    emissiveIntensity: 0,
  });
  const mallStreetM = new THREE.MeshStandardMaterial({
    map: shopTex(),
    roughness: 0.3,
    emissive: 0xffffff,
    emissiveMap: shopLitTex(),
    emissiveIntensity: 0,
  });
  const mallTopM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4 });
  const scrTex = screenTex();
  const scrM = new THREE.MeshStandardMaterial({
    color: 0x111111,
    emissive: 0xffffff,
    emissiveMap: scrTex,
    emissiveIntensity: 0,
  });
  let tris = 0,
    meshes = 0;
  const mk = (B: Buf | THREE.BufferGeometry, m: THREE.Material, name: string, shadow = true) => {
    const geo = B instanceof Buf ? B.geo() : B;
    if (!geo) return;
    const me = new THREE.Mesh(geo, m);
    me.name = 'dome:' + name;
    me.castShadow = shadow;
    me.receiveShadow = true;
    g.add(me);
    tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    meshes++;
  };
  mk(shell, shellM, 'wall');
  mk(roof, roofM, 'roof');
  mk(street, streetM, 'street', false);
  mk(metal, metalM, 'lip');
  mk(plaster, plasterM, 'inside', false);
  mk(stands, standM, 'stands');
  mk(walls, wallsM, 'bowl');
  mk(turf, turfM, 'field', false);
  mk(floor, floorM, 'floor', false);
  mk(marks, marksM, 'marks', false);
  mk(props, propsM, 'props');
  mk(scr, scrM, 'screen', false);
  mk(mall, mallM, 'mall');
  mk(mallStreet, mallStreetM, 'mall-street', false);
  mk(mallTop, mallTopM, 'mall-top');

  const walk: WalkIn = {
    O: [0, 0],
    ub: [-AW - 4, AW + 4, -BW - 4, BW + 4],
    roofAt: (x, z) => inEll(x, z, AW, BW),
    inside: (x, z) => inEll(x, z, AI, BI),
  };
  return {
    conts,
    walk,
    stats: { tris: Math.round(tris), meshes },
    tick(night, power) {
      const lit = power ? night : 0;
      shellM.emissiveIntensity = lit * 0.9;
      streetM.emissiveIntensity = lit * 0.9;
      mallM.emissiveIntensity = lit * 0.8;
      mallStreetM.emissiveIntensity = lit * 0.9;
      metalM.emissiveIntensity = lit * 0.25;
      // the scoreboard is on whenever there is power
      scrM.emissiveIntensity = power ? 0.9 : 0;
    },
  };
}
