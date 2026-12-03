// v24.46 佔領軍的據點: four of the landmarks are held by the occupation, each for a purpose of its own, and each can be
// taken back. 臺北大巨蛋 is a holding camp (a wire pen on the field, tents, people sitting on the grass under
// floodlights); 國父紀念館 is a command post (a radio mast, a dish and a generator on the plaza, map tables in the
// entrance hall, armour parked out front); 松山文創園區 is a supply depot (crates stacked in the courtyard, and they can
// be opened); 台北101 is an observation post (a turning radar and a mast on the mall roof). Everything is made here,
// from boxes and rods merged per material, in each landmark's own frame (turned as it is); the guards' spots, the
// cover and the crates are handed back in world coordinates. Signs are generic; no real unit, flag or slogan.
import * as THREE from 'three';
import { makeMesh, type ArmorKind } from '../systems/armor';
import type { LandCont } from './landmarks';
import { cutMat, SY_TURN, turner } from './sunyat';
import { Buf, canvasTex } from './t101';
import { TB_TURN } from './tobacco';

type V2 = [number, number];
type V3 = [number, number, number];

export type PostId = 'dome' | 'sunyat' | 'tobacco' | 't101';
export type PostKind = 'camp' | 'command' | 'depot' | 'radar';
type Def = {
  kind: PostKind;
  /** its name, and the short one for the map (10 characters at most) */
  name: [string, string];
  short: [string, string];
  turn: number;
  /** where the guards stand, in the landmark's own frame */
  guards: V2[];
};
export const POSTS: Record<PostId, Def> = {
  dome: {
    kind: 'camp',
    name: ['臺北大巨蛋關押所', 'the Taipei Dome holding camp'],
    short: ['大巨蛋關押所', 'Dome camp'],
    turn: 0,
    // the pen's corners and its gate, the four tunnels onto the field, the concourse above the south one
    guards: [
      [-50, -24],
      [-10, -24],
      [-50, 4.5],
      [-10, 4.5],
      [-30, 5.5],
      [5, 59],
      [5, -58],
      [60.5, -4.8],
      [-60.5, 4.8],
      [6, 78],
    ],
  },
  sunyat: {
    kind: 'command',
    name: ['國父紀念館指揮所', 'the Sun Yat-sen Hall command post'],
    short: ['國父紀念館指揮所', 'Hall HQ'],
    turn: SY_TURN,
    // behind the sandbags out front, the entrance hall, the great hall's aisles, the east and west colonnades
    guards: [
      [-12, 56.6],
      [12, 56.6],
      [-9, 33],
      [8, 19],
      [10, -5],
      [-10, -12],
      [47, -3.5],
      [-47, 10],
    ],
  },
  tobacco: {
    kind: 'depot',
    name: ['松山文創補給倉庫', 'the Songshan depot'],
    short: ['松菸補給倉庫', 'Depot'],
    turn: TB_TURN,
    // the courtyard (by the fountain, the stacks), the two entrance halls, the east wing
    guards: [
      [14.8, -9],
      [2, -21],
      [44, 23],
      [14.8, 11.5],
      [16.5, -38],
      [16.5, 38],
      [72, 3],
    ],
  },
  t101: {
    kind: 'radar',
    name: ['台北101觀測站', 'the Taipei 101 observation post'],
    short: ['101觀測站', '101 radar'],
    turn: 0,
    // the lobby's doors (beside the sandbags), the lobby, the east door, the plaza door, the mall
    guards: [
      [7, 37.8],
      [-7, 37.8],
      [15, 12],
      [-24, 6],
      [34.5, 4.2],
      [6, -24],
      [-80, -6],
    ],
  },
};
export const POST_IDS = Object.keys(POSTS) as PostId[];
/** the first id the guards of a post have on their tile (the outposts use 0..7) */
export const POST_TID = 40;

export type PostBuilt = {
  id: PostId;
  kind: PostKind;
  /** the landmark's centre (world) */
  O: V2;
  /** where the guards stand (world) */
  guards: V2[];
  /** what can be searched there (world positions; the crates are part of the model) */
  conts: LandCont[];
  /** taken back: the sign comes down, the people in the pen go, the radar stops, the floodlights go out */
  setTaken: (b: boolean) => void;
  /** per frame: night 0..1, seconds */
  tick: (night: number, t: number) => void;
  stats: { tris: number; meshes: number };
};

const SAND = [0x8a7a58, 0x7f7050, 0x948560];
const OLIVE = 0x4f5536,
  OLIVE_D = 0x3c4029,
  STEEL = 0x55595c,
  DARK = 0x2a2c2e,
  WOOD = 0x8a6a42;
const CLOTHES = [0x3a4a6a, 0x8a3a32, 0xd8d2c4, 0x2e2e30, 0x5a6a4a, 0xb08a4a, 0x6a6a72, 0x9a5a7a, 0x3a6a7a, 0xc8b89a];
const SKIN = [0xd9b08c, 0xc49a74, 0xe0bc98, 0xb08460];

/** chain link: a diamond mesh, see-through between the wires */
const linkTex = () => {
  const t = canvasTex(64, 64, c => {
    c.clearRect(0, 0, 64, 64);
    c.strokeStyle = '#9aa0a2';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, 32);
    c.lineTo(32, 0);
    c.lineTo(64, 32);
    c.lineTo(32, 64);
    c.closePath();
    c.stroke();
  });
  t.anisotropy = 2;
  return t;
};
/** a painted sign: white characters on red (or black on yellow) */
const signTex = (text: string, bg: string, fg: string) => {
  const t = canvasTex(512, 96, c => {
    c.fillStyle = bg;
    c.fillRect(0, 0, 512, 96);
    c.fillStyle = fg;
    c.font = 'bold 60px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 256, 50);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
};

export function buildPost(
  scene: THREE.Scene,
  id: PostId,
  O: V2,
  /** a wall or cover in world coordinates: h is the cover's height (undefined: a wall) */
  addSeg: (a: V2, b: V2, h?: number) => void,
): PostBuilt {
  const D = POSTS[id];
  const T = turner(D.turn);
  const W = (p: V2): V2 => {
    const q = T.out(p);
    return [O[0] + q[0], O[1] + q[1]];
  };
  const seg = (a: V2, b: V2, h?: number) => addSeg(W(a), W(b), h);
  const rect = (x: number, z: number, hx: number, hz: number, h?: number) => {
    const P: V2[] = [
      [x - hx, z - hz],
      [x + hx, z - hz],
      [x + hx, z + hz],
      [x - hx, z + hz],
    ];
    for (let i = 0; i < 4; i++) seg(P[i], P[(i + 1) % 4], h);
  };
  let sd = 4600 + id.length * 31;
  const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;

  const root = new THREE.Group();
  root.name = 'post:' + id;
  root.position.set(O[0], 0, O[1]);
  root.rotation.y = -D.turn;
  scene.add(root);

  // what everything is made of: plain props, two-sided cloth, lamps, chain link, a roof that lifts with the mall's
  const props = new Buf(),
    two = new Buf(),
    lamps = new Buf(),
    fence = new Buf(),
    people = new Buf(),
    red = new Buf(),
    roof = new Buf(),
    radar = new Buf();
  const box = (B: Buf, w: number, h: number, d: number, x: number, y: number, z: number, col: number, ry = 0) => {
    const b = new THREE.BoxGeometry(w, h, d);
    if (ry) b.rotateY(ry);
    b.translate(x, y, z);
    B.add(b, col);
  };
  const UP = new THREE.Vector3(0, 1, 0);
  /** a thin prism from p to q */
  const rod = (B: Buf, p: V3, q: V3, r: number, col: number, n = 4) => {
    const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    const c = new THREE.CylinderGeometry(r, r, d.length(), n, 1, false);
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
    c.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2);
    B.add(c, col);
  };
  const Z2: V2 = [0, 0];
  /** a flat quad (two-sided material, any winding) */
  const quad = (B: Buf, a: V3, b: V3, c: V3, d: V3, out: V3, col: number, uv?: [V2, V2, V2, V2]) =>
    B.quad(a, b, c, d, out, ...(uv ?? [Z2, Z2, Z2, Z2]), col);
  /** a wall of sandbags from a to b, three courses (1 m), and the cover it gives */
  const bags = (a: V2, b: V2) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ux = (b[0] - a[0]) / L,
      uz = (b[1] - a[1]) / L;
    const ang = Math.atan2(uz, ux);
    const n = Math.max(2, Math.round(L / 0.62)),
      l = L / n;
    for (let r = 0; r < 3; r++)
      for (let k = 0; k < n - (r % 2); k++) {
        const o = (k + 0.5 + (r % 2) * 0.5) * l;
        const g = new THREE.BoxGeometry(l - 0.05, 0.3, 0.46 - r * 0.04);
        g.rotateY(-ang);
        g.translate(a[0] + ux * o, 0.15 + r * 0.3, a[1] + uz * o);
        props.add(g, SAND[(k + r) % 3]);
      }
    seg(a, b, 1.0);
  };
  /** a parked vehicle (looks only), its nose along ang; its hull is cover */
  const parked = (kind: ArmorKind, x: number, z: number, ang: number, L: number, Wd: number) => {
    const { g } = makeMesh(kind);
    g.position.set(x, 0, z);
    g.rotation.y = -ang;
    root.add(g);
    const c = Math.cos(ang),
      s = Math.sin(ang);
    const P: V2[] = [
      [-L / 2, -Wd / 2],
      [L / 2, -Wd / 2],
      [L / 2, Wd / 2],
      [-L / 2, Wd / 2],
    ].map(([u, v]) => [x + u * c - v * s, z + u * s + v * c] as V2);
    for (let i = 0; i < 4; i++) seg(P[i], P[(i + 1) % 4], 1.45);
  };
  /** a floodlight trailer: a mast, a bar of four lamps turned towards (tx, tz) */
  const flood = (x: number, z: number, tx: number, tz: number) => {
    const a = Math.atan2(tz - z, tx - x);
    box(props, 2.2, 0.7, 1.2, x, 0.75, z, 0xc8a020, -a);
    for (const s of [-1, 1]) {
      const w = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10);
      w.rotateX(Math.PI / 2);
      w.rotateY(-a);
      w.translate(x - Math.sin(a) * 0.7 * s, 0.32, z + Math.cos(a) * 0.7 * s);
      props.add(w, DARK);
    }
    rod(props, [x, 1.1, z], [x, 7, z], 0.07, STEEL);
    const nx = Math.cos(a),
      nz = Math.sin(a);
    rod(props, [x + nz * 0.9, 7, z - nx * 0.9], [x - nz * 0.9, 7, z + nx * 0.9], 0.05, STEEL);
    for (const o of [-0.7, -0.24, 0.24, 0.7]) {
      const h = new THREE.BoxGeometry(0.22, 0.4, 0.4);
      h.rotateZ(-0.35);
      h.rotateY(-a);
      h.translate(x + nz * o + nx * 0.12, 7.25, z - nx * o + nz * 0.12);
      lamps.add(h, 0xffffff);
    }
    rect(x, z, 1.1, 0.6, 1.0);
  };
  /** a stack of supply crates on pallets, w × d, two layers and a few on top; a tarp over half of it */
  const stack = (x: number, z: number, w: number, d: number) => {
    for (let i = 0; i < Math.round(w / 1.25); i++)
      for (let j = 0; j < Math.round(d / 1.25); j++) {
        const px = x - w / 2 + 0.625 + i * 1.25,
          pz = z - d / 2 + 0.625 + j * 1.25;
        box(props, 1.2, 0.14, 1.2, px, 0.07, pz, WOOD);
        const layers = 1 + Math.floor(rr() * 2.2);
        for (let l = 0; l < layers; l++) {
          const col = [OLIVE, OLIVE_D, 0x6a6a4a, WOOD][Math.floor(rr() * 4)];
          box(props, 1.1, 0.55, 1.1, px, 0.14 + 0.28 + l * 0.56, pz, col, (rr() - 0.5) * 0.08);
        }
      }
    // stencilled ammunition boxes on the front
    for (let k = 0; k < 4; k++) box(props, 0.7, 0.3, 0.4, x - 1.2 + k * 0.8, 0.15, z - d / 2 - 0.35, OLIVE_D);
    rect(x, z, w / 2 + 0.05, d / 2 + 0.05, 1.5);
  };
  /** a ridge tent, w along x, d along z */
  const tent = (x: number, z: number, w: number, d: number, col: number) => {
    const hx = w / 2,
      hz = d / 2,
      y1 = 1.3,
      y2 = 2.7;
    const P = (u: number, v: number, y: number): V3 => [x + u, y, z + v];
    for (const s of [-1, 1]) {
      quad(two, P(-hx, s * hz, 0), P(hx, s * hz, 0), P(hx, s * hz, y1), P(-hx, s * hz, y1), [0, 0, s], col);
      quad(two, P(-hx, s * hz, y1), P(hx, s * hz, y1), P(hx, 0, y2), P(-hx, 0, y2), [0, 1, s], col);
      quad(two, P(s * hx, -hz, 0), P(s * hx, hz, 0), P(s * hx, hz, y1), P(s * hx, -hz, y1), [s, 0, 0], col);
      two.tri(P(s * hx, -hz, y1), P(s * hx, hz, y1), P(s * hx, 0, y2), Z2, Z2, Z2, [s, 0, 0], col);
    }
    rect(x, z, hx, hz);
  };
  /** someone sitting on the ground, knees up, facing ang (an arm round the knees) */
  const sitter = (x: number, z: number, ang: number) => {
    const c = CLOTHES[Math.floor(rr() * CLOTHES.length)],
      pants = [0x2e3440, 0x4a4a52, 0x6a5a48, 0x26282c][Math.floor(rr() * 4)],
      sk = SKIN[Math.floor(rr() * SKIN.length)];
    const parts: [THREE.BufferGeometry, number][] = [];
    const add = (g: THREE.BufferGeometry, col: number) => parts.push([g, col]);
    const b = (w: number, h: number, d: number, px: number, py: number, pz: number, col: number, rx = 0) => {
      const g = new THREE.BoxGeometry(w, h, d);
      if (rx) g.rotateX(rx);
      g.translate(px, py, pz);
      add(g, col);
    };
    const lean = rr() * 0.25;
    b(0.38, 0.5, 0.22, 0, 0.42, -0.05, c, -lean); // torso
    b(0.34, 0.16, 0.45, 0, 0.1, 0.18, pants); // thighs on the ground
    b(0.32, 0.36, 0.14, 0, 0.22, 0.42, pants, 0.5); // shins up
    b(0.44, 0.1, 0.12, 0, 0.36, 0.36, c); // arms round the knees
    const h = new THREE.SphereGeometry(0.11, 8, 6);
    h.translate(0, 0.78, -0.08 + lean * 0.3);
    add(h, sk);
    if (rr() < 0.5) {
      const hair = new THREE.SphereGeometry(0.115, 8, 4, 0, Math.PI * 2, 0, 1.4);
      hair.translate(0, 0.8, -0.1 + lean * 0.3);
      add(hair, 0x1c1a18);
    }
    for (const [g, col] of parts) {
      g.rotateY(-ang + Math.PI / 2);
      g.translate(x, 0, z);
      people.add(g, col);
    }
  };
  const conts: LandCont[] = [];
  let ci = 0;
  const cont = (x: number, z: number, label: string, items: Record<string, number>) =>
    conts.push({ id: `pst_${id}_${ci++}`, p: W([x, z]), label, items });

  let sign: THREE.Mesh | null = null;
  const signAt = (text: string, x: number, y: number, z: number, w: number, ry: number, bg: string, fg: string) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, w * 0.19),
      new THREE.MeshStandardMaterial({ map: signTex(text, bg, fg), side: THREE.DoubleSide, roughness: 0.9 }),
    );
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.name = 'post:sign';
    root.add(m);
    sign = m;
  };

  let radarMesh: THREE.Mesh | null = null;
  /** 101: the radar and the mast on the mall's roof */
  const RX = 12,
    RZ = -82,
    MX = 0,
    MZ = -68;
  if (id === 'dome') {
    // ---- the pen: chain link on posts, wire along the top, one gate facing home plate ----
    const x0 = -48,
      x1 = -12,
      z0 = -22,
      z1 = 2,
      FH = 2.4;
    const run = (a: V2, b: V2) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = (b[1] - a[1]) / L,
        nz = -(b[0] - a[0]) / L;
      quad(fence, [a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], FH, b[1]], [a[0], FH, a[1]], [nx, 0, nz], 0xffffff, [
        [0, 0],
        [L / 0.6, 0],
        [L / 0.6, FH / 0.6],
        [0, FH / 0.6],
      ]);
      const n = Math.ceil(L / 3);
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const px = a[0] + (b[0] - a[0]) * t,
          pz = a[1] + (b[1] - a[1]) * t;
        rod(props, [px, 0, pz], [px, FH + 0.4, pz], 0.045, STEEL, 5);
      }
      for (const y of [FH, FH + 0.2, FH + 0.4]) rod(props, [a[0], y, a[1]], [b[0], y, b[1]], 0.012, 0x8a8e90, 3);
      // (the wire stops your feet, not a bullet or a look)
      seg(a, b, 0.05);
    };
    run([x0, z0], [x1, z0]);
    run([x1, z0], [x1, z1]);
    run([x0, z1], [x0, z0]);
    run([x1, z1], [-28, z1]);
    run([-32, z1], [x0, z1]);
    // the gate: two leaves swung open against the fence, a sign beside it
    for (const s of [-1, 1]) {
      const gx = -30 + s * 2;
      quad(fence, [gx, 0, z1], [gx, 0, z1 + 2], [gx, FH, z1 + 2], [gx, FH, z1], [1, 0, 0], 0xffffff, [
        [0, 0],
        [3.3, 0],
        [3.3, 4],
        [0, 4],
      ]);
      rod(props, [gx, FH, z1], [gx, FH, z1 + 2], 0.03, STEEL);
    }
    signAt('管制區　禁止靠近', -24, 1.6, z1 + 0.06, 5, 0, '#b8241c', '#f4f0e4');
    // tents along the back, cots and water inside the pen
    for (const x of [-41, -30, -19]) tent(x, -17, 6, 4, x === -30 ? 0x5a6040 : OLIVE);
    for (let k = 0; k < 6; k++) box(props, 0.5, 0.35, 0.32, -40 + k * 0.6, 0.18, -11.5, 0x2a6aa0);
    // sixteen people sitting in two rows, facing the gate
    for (let r = 0; r < 2; r++)
      for (let k = 0; k < 8; k++)
        sitter(-36.3 + k * 1.8 + (rr() - 0.5) * 0.4, -8 + r * 4 + (rr() - 0.5) * 0.5, Math.PI / 2 + (rr() - 0.5) * 0.5);
    // floodlights at the corners, the guards' sandbags at the gate and at the tunnel mouths, a car by home plate
    for (const [x, z] of [
      [-52.5, -27.5],
      [-7.5, -27.5],
      [-52.5, 7.5],
      [-7.5, 7.5],
    ] as V2[])
      flood(x, z, -30, -10);
    bags([-36, 7], [-33, 7]);
    bags([-27, 7], [-24, 7]);
    // (beside each tunnel's mouth, not across it)
    bags([3.4, 57], [7, 57]);
    bags([3.4, -56], [7, -56]);
    bags([58.5, -3.2], [58.5, -6.6]);
    bags([-58.5, 3.2], [-58.5, 6.6]);
    parked('mengshi', 6, 40, 0, 4.9, 2.2);
    cont(-29, 6.5, '看守的物資箱', { water: 2, ration: 2, bandage: 2, a556: 30 });
    box(props, 0.9, 0.5, 0.6, -29, 0.25, 7.6, OLIVE_D);
  } else if (id === 'sunyat') {
    // ---- out front: sandbags either side of the steps, the radio mast, a dish, a generator, armour ----
    bags([-14.5, 57.6], [-9.5, 57.6]);
    bags([9.5, 57.6], [14.5, 57.6]);
    {
      // a lattice mast, 18 m, three legs, guyed
      const mx = 44,
        mz = 57.5,
        H = 18;
      const leg = (k: number, y: number): V3 => {
        const a = (k / 3) * Math.PI * 2;
        const r = 0.45 * (1 - (y / H) * 0.4);
        return [mx + Math.cos(a) * r, y, mz + Math.sin(a) * r];
      };
      for (let k = 0; k < 3; k++) rod(props, leg(k, 0), leg(k, H), 0.04, 0xb8bcbe);
      for (let y = 1.2; y < H; y += 1.5)
        for (let k = 0; k < 3; k++) rod(props, leg(k, y), leg((k + 1) % 3, y + 0.75), 0.02, 0xb8bcbe, 3);
      rod(props, [mx, H, mz], [mx, H + 3, mz], 0.03, 0x2a2a2a);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + 0.5;
        rod(props, [mx, H * 0.7, mz], [mx + Math.cos(a) * 7, 0, mz + Math.sin(a) * 3.5], 0.01, 0x6a6e70, 3);
      }
      const b = new THREE.SphereGeometry(0.18, 8, 6);
      b.translate(mx, H + 3.1, mz);
      red.add(b, 0xffffff);
      rect(mx, mz, 0.6, 0.6);
      // the dish on a frame, looking up to the south
      const dish = new THREE.SphereGeometry(1.7, 18, 6, 0, Math.PI * 2, 0, 0.75);
      dish.rotateX(Math.PI - 0.8);
      dish.translate(35, 2.4, 57.5);
      two.add(dish, 0xd8dcd8);
      rod(two, [35, 0, 57.5], [35, 2.0, 57.5], 0.12, STEEL);
      rod(two, [35, 2.4, 57.5], [35, 3.8, 58.6], 0.03, STEEL);
      rect(35, 57.5, 0.8, 0.8, 1.0);
      // the generator, its cable to the mast
      box(props, 2.4, 1.3, 1.2, 39.5, 0.65, 58.6, OLIVE);
      box(props, 0.8, 0.9, 1.22, 40.3, 0.65, 58.6, DARK);
      rod(props, [38.3, 0.06, 58.6], [mx, 0.06, mz], 0.03, 0x1a1a1a, 3);
      rect(39.5, 58.6, 1.2, 0.6, 1.3);
    }
    parked('mengshi', -24, 58, 0, 4.9, 2.2);
    parked('zbl08', -40, 58.5, 0, 8, 3);
    // the east door: sandbags either side of it, between the columns
    bags([48.5, 2.8], [48.5, 5.6]);
    bags([48.5, -5.6], [48.5, -2.8]);
    // ---- in the entrance hall: two map tables, chairs, the radio, a map board ----
    const B = 0.25;
    for (const tz of [37, 40.5]) {
      box(props, 2.4, 0.05, 1.0, -17, B + 0.75, tz, 0x6a6a5a);
      for (const [lx, lz] of [
        [-1.1, -0.42],
        [1.1, -0.42],
        [-1.1, 0.42],
        [1.1, 0.42],
      ])
        box(props, 0.05, 0.75, 0.05, -17 + lx, B + 0.375, tz + lz, DARK);
      // maps (pale sheets), a pad, a field telephone
      box(props, 1.1, 0.01, 0.8, -17.5, B + 0.78, tz, 0xd8d0b0, 0.1);
      box(props, 0.7, 0.01, 0.55, -16.3, B + 0.78, tz - 0.1, 0xc8d0b8, -0.2);
      box(props, 0.3, 0.12, 0.22, -16.1, B + 0.84, tz + 0.3, OLIVE_D);
      for (const s of [-1, 1]) box(props, 0.42, 0.45, 0.42, -17 + s * 0.6, B + 0.225, tz + s * 0.85, STEEL);
      rect(-17, tz, 1.2, 0.5, 0.8);
    }
    box(props, 0.6, 0.35, 0.4, -17.6, B + 0.95, 37.1, OLIVE); // the radio set
    rod(props, [-17.4, B + 1.1, 37.1], [-17.4, B + 2.6, 37.1], 0.01, DARK, 3);
    // the map board on its legs, facing the tables
    box(props, 0.06, 1.6, 2.6, -21, B + 1.6, 38.7, 0xe8e4d8);
    box(props, 0.07, 1.2, 2.2, -20.98, B + 1.6, 38.7, 0xb8c4a8);
    for (const s of [-1, 1]) rod(props, [-21, B, 38.7 + s * 1.2], [-21, B + 2.4, 38.7 + s * 1.2], 0.03, DARK);
    seg([-21, 37.4], [-21, 40]);
    cont(-17, 38.75, '指揮台', { radio: 1, battery: 3, a556: 30 });
  } else if (id === 'tobacco') {
    // ---- the courtyard: four stacks of crates on pallets, a sign at each ----
    for (const [x, z] of [
      [-8, -23.5],
      [-8, 23.5],
      [37, -23.5],
      [37, 23.5],
    ] as V2[])
      stack(x, z, 5, 2.5);
    // (the sign stands west of the first stack, off the paths)
    signAt('物資管制　嚴禁擅入', -13.5, 2.3, -23.5, 3.4, 0, '#e8c020', '#1a1a1a');
    rod(props, [-15, 0, -23.5], [-15, 2.6, -23.5], 0.04, STEEL);
    rod(props, [-12, 0, -23.5], [-12, 2.6, -23.5], 0.04, STEEL);
    cont(-9.6, -21.6, '彈藥箱', { a556: 60, mag191: 2, grenade: 2 });
    cont(-6.4, -21.6, '口糧箱', { ration: 4, can: 2 });
    cont(-9.6, 21.6, '醫療箱', { medkit: 1, bandage: 4, pill: 2 });
    cont(-6.4, 21.6, '飲水箱', { water: 6 });
    cont(37, -21.6, '補給箱', { ration: 2, water: 2, battery: 2 });
    cont(37, 21.6, '補給箱', { a556: 30, bandage: 2, ration: 2 });
  } else if (id === 't101') {
    // ---- at the lobby's doors and the east door: sandbags ----
    bags([5, 39.2], [9, 39.2]);
    bags([-9, 39.2], [-5, 39.2]);
    bags([36, 2.5], [36, 6]);
    // ---- on the mall's roof (30 m): a radar turning on its cabin, a mast, a generator (cut with the roof) ----
    // (on its north block: from the game's camera, to the south-east, the tower hides the rest of the roof)
    const Y = 30;
    box(roof, 3.2, 2.4, 2.4, RX, Y + 1.2, RZ, OLIVE);
    box(roof, 0.9, 1.2, 0.05, RX, Y + 1.0, RZ + 1.22, DARK);
    rod(roof, [RX, Y + 2.4, RZ], [RX, Y + 3.4, RZ], 0.18, STEEL, 8);
    box(roof, 2.2, 1.0, 1.1, RX + 4, Y + 0.5, RZ, OLIVE);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      rod(roof, [MX + Math.cos(a) * 0.35, Y, MZ + Math.sin(a) * 0.35], [MX, Y + 12, MZ], 0.035, 0xb8bcbe);
      rod(roof, [MX, Y + 8, MZ], [MX + Math.cos(a + 0.4) * 5, Y, MZ + Math.sin(a + 0.4) * 5], 0.01, 0x6a6e70, 3);
    }
    rod(roof, [MX, Y + 12, MZ], [MX, Y + 14, MZ], 0.025, DARK);
    {
      const b = new THREE.SphereGeometry(0.16, 8, 6);
      b.translate(MX, Y + 14.1, MZ);
      red.add(b, 0xffffff);
    }
    // the antenna: a long open frame of bars, turning (its own mesh)
    for (let k = 0; k <= 8; k++) rod(radar, [-2.8 + k * 0.7, 0, 0], [-2.8 + k * 0.7, 1.3, 0.15], 0.03, 0xd0d4d2);
    for (const y of [0, 0.65, 1.3]) rod(radar, [-2.8, y, y * 0.11], [2.8, y, y * 0.11], 0.035, 0xd0d4d2);
    box(radar, 0.5, 0.4, 0.5, 0, -0.2, 0, STEEL);
  }

  // ---- the meshes ----
  let tris = 0,
    meshes = 0;
  const mk = (B: Buf, m: THREE.Material, name: string, shadow = true) => {
    const g = B.geo();
    if (!g) return null;
    const me = new THREE.Mesh(g, m);
    me.name = name;
    me.castShadow = shadow;
    me.receiveShadow = true;
    root.add(me);
    return me;
  };
  const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  const lampM = new THREE.MeshStandardMaterial({ color: 0xe8e4d8, emissive: 0xfff2cc, emissiveIntensity: 0 });
  const redM = new THREE.MeshStandardMaterial({ color: 0x701010, emissive: 0xff2a1a, emissiveIntensity: 0 });
  const linkM = new THREE.MeshStandardMaterial({
    map: linkTex(),
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.6,
    metalness: 0.4,
  });
  const roofM = cutMat({ vertexColors: true, roughness: 0.85 });
  mk(props, plain, 'post:props');
  mk(two, cloth, 'post:cloth');
  mk(lamps, lampM, 'post:lamps', false);
  mk(fence, linkM, 'post:fence', false);
  mk(red, redM, 'post:beacon', false);
  // (on the mall's roof: with the roof lifted, a shadow of theirs would lie on the shop floor)
  mk(roof, roofM, 'post:roof', false);
  const folk = mk(people, plain, 'post:people');
  if (radar.p.length) {
    radarMesh = mk(radar, roofM, 'post:radar', false);
    radarMesh?.position.set(RX, 30 + 3.6, RZ);
  }
  // (the parked vehicles and the sign are meshes of their own)
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    meshes++;
    tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
  });

  let taken = false;
  return {
    id,
    kind: D.kind,
    O,
    guards: D.guards.map(W),
    conts,
    setTaken(b) {
      taken = b;
      if (sign) (sign as THREE.Mesh).visible = !b;
      if (folk) folk.visible = !b;
    },
    tick(night, t) {
      // (they run on their own generator: lit whatever the city's power)
      lampM.emissiveIntensity = taken ? 0 : night * 2.2;
      redM.emissiveIntensity = taken ? 0 : Math.sin(t * 3) > 0.2 ? 1.6 : 0.1;
      if (radarMesh && !taken) radarMesh.rotation.y = t * 1.1;
    },
    stats: { tris: Math.round(tris), meshes },
  };
}
