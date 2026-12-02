// v24.43 the city beyond the streamed districts, seen from an FPV drone.
// While a drone flies, the 256 m tiles within `drop` metres of it (map/tiles TileManager) each get one merged mesh of
// building masses (map/tiles/mid.ts midFootprints) for every building whose 200 m district tile is not drawn near the
// player. Heights follow the district builder's rule; colours are its wall tints, a little greyer. No collision, no
// shadows, no interaction. Nothing exists outside FPV flight (the street camera never sees past ~50 m).
import * as THREE from 'three';
import { TileManager, MAP_TILES_ON } from './tiles/manager';
import { legacyKeys } from './tiles/legacy';
import { keyOf, parseKey, tileBounds, type TileKey } from './tiles/grid';
import { midFootprints } from './tiles/mid';
import { dataUrl } from '../core/datav';
import type { DBld, District } from './district';
import { skylineHeight } from './tiles/height';

export interface SkylineDeps {
  scene: THREE.Scene;
  district: District;
  /** import.meta.env.BASE_URL */
  base: string;
  /** the core map is built whole; its buildings are always drawn */
  inCore: (x: number, z: number) => boolean;
  /** metres around the drone (the FPV fog's far distance) */
  drop: number;
}

// the district builder's wall tints (map/district.ts WALLTINT), toned down a little for distance
const TINT = [0xd6d2c8, 0xcbc3b0, 0xbfbab2, 0xd3c7b8, 0xbac1bc, 0xccbcb0, 0xb6b1a2, 0xc4cbc7];
const hash = (x: number, z: number) => {
  const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

export class Skyline {
  readonly on = MAP_TILES_ON;
  private mgr: TileManager<THREE.Mesh | null>;
  private mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private foot = new Map<string, DBld[]>();
  private avail: Set<string> | null = null;
  /** per 256 m tile: the district tiles that were drawn near the player when it was built */
  private near = new Map<TileKey, string[]>();
  private recheckT = 0;
  stats = { meshes: 0, buildings: 0, tris: 0, fetched: 0, skippedNear: 0, rebuilt: 0 };

  constructor(private d: SkylineDeps) {
    this.mgr = new TileManager<THREE.Mesh | null>(
      {
        has: (tx, tz) => this.sources(tx, tz).length > 0,
        load: (tx, tz) => this.build(tx, tz),
        unload: (tx, tz, m) => {
          if (!this.mgr.tiles.has(keyOf(tx, tz))) this.near.delete(keyOf(tx, tz));
          this.dispose(m);
        },
      },
      { drop: d.drop, single: true },
    );
  }

  /** 200 m district tiles that overlap a 256 m tile */
  private sources(tx: number, tz: number) {
    const ix = this.d.district.ix;
    if (!ix) return [];
    this.avail ||= new Set(Object.keys(ix.tiles));
    return legacyKeys(tx, tz, ix.T, this.avail);
  }

  private async footprints(k: string): Promise<DBld[]> {
    const got = this.foot.get(k);
    if (got) return got;
    const res = await fetch(dataUrl(this.d.base + `data/district/${k}.json`));
    if (!res.ok) throw new Error(`skyline: ${k} ${res.status}`);
    const td: { b: DBld[] } = await res.json();
    const b = td.b.concat(this.d.district.extra?.(k) ?? []);
    this.stats.fetched++;
    if (this.foot.size > 160) this.foot.delete(this.foot.keys().next().value!); // keep the last ~160 tiles
    this.foot.set(k, b);
    return b;
  }

  private async build(tx: number, tz: number): Promise<THREE.Mesh | null> {
    const bb = tileBounds(tx, tz);
    const out: { pts: [number, number][]; h: number; c: number }[] = [];
    const src = this.sources(tx, tz);
    // drawn near the player already (or being built): leave those to the district renderer. recheck() rebuilds this
    // tile if that changes while the drone is up
    const near = src.filter(k => this.drawnNear(k));
    this.near.set(keyOf(tx, tz), near);
    this.stats.skippedNear += near.length;
    for (const k of src) {
      if (near.includes(k)) continue;
      for (const b of await this.footprints(k)) {
        const p = b.p;
        if (!p || p.length < 3) continue;
        let cx = 0,
          cz = 0,
          A = 0;
        for (let i = 0; i < p.length; i++) {
          cx += p[i][0];
          cz += p[i][1];
          A += p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1];
        }
        cx /= p.length;
        cz /= p.length;
        A = Math.abs(A / 2);
        // one 256 m tile owns a building by its centre, so neighbouring tiles never draw it twice
        if (cx < bb.minx || cx >= bb.maxx || cz < bb.minz || cz >= bb.maxz) continue;
        if (A < 12 || A > 8000 || this.d.inCore(cx, cz)) continue;
        const r = hash(cx, cz);
        out.push({
          pts: p as [number, number][],
          h: skylineHeight(b, A, r),
          c: TINT[Math.floor(r * 997) % TINT.length],
        });
      }
    }
    if (!out.length) return null;
    const g = midFootprints(out);
    const m = new THREE.Mesh(g, this.mat);
    m.matrixAutoUpdate = false;
    m.castShadow = m.receiveShadow = false;
    m.userData.skyline = out.length;
    this.d.scene.add(m);
    this.stats.meshes++;
    this.stats.buildings += out.length;
    this.stats.tris += g.attributes.position.count / 3;
    return m;
  }

  private dispose(m: THREE.Mesh | null) {
    if (!m) return;
    this.d.scene.remove(m);
    this.stats.meshes--;
    this.stats.buildings -= m.userData.skyline;
    this.stats.tris -= m.geometry.attributes.position.count / 3;
    m.geometry.dispose();
  }

  private drawnNear(k: string) {
    return this.d.district.tiles.has(k) || this.d.district.pending.has(k);
  }

  /** a district tile near the player loaded or unloaded since a skyline tile was built over it: build that tile again,
   *  so no building is drawn twice and none goes missing */
  private recheck() {
    for (const [tk, near] of this.near) {
      const [tx, tz] = parseKey(tk);
      if (this.sources(tx, tz).some(k => near.includes(k) !== this.drawnNear(k))) {
        this.near.delete(tk);
        this.stats.rebuilt++;
        this.mgr.reload(tx, tz);
      }
    }
  }

  /** call while a drone flies, with its position and the frame time (cheap; a few tiles start loading per call) */
  update(x: number, z: number, dt = 0) {
    if (!this.on) return;
    if ((this.recheckT += dt) > 0.5) {
      this.recheckT = 0;
      this.recheck();
    }
    this.mgr.update(x, z);
  }
  /** the drone came down: drop everything */
  clear() {
    if (this.mgr.tiles.size) this.mgr.clear();
    this.near.clear();
  }
  get tiles() {
    return this.mgr.tiles.size;
  }
}
