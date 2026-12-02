// Tile manager: keeps tiles around a point loaded at the right LOD, unloads the rest.
// Renderer-agnostic: the caller supplies load/unload hooks. The only import outside src/map/ is core/bus.ts
// (emit tileLoaded/tileUnloaded). v24.43 the FPV skyline (map/skyline.ts) uses it while a drone flies; `?maptiles=0`
// turns that off.
import { TILE, keyOf, parseKey, tileDist, tileOf, type TileKey } from './grid';
import { emit } from '../../core/bus';
import { LOD_DROP, LOD_HYST, lodFor, type Lod } from './lod';

export const MAP_TILES_ON =
  typeof location === 'undefined' || new URLSearchParams(location.search).get('maptiles') !== '0';

export interface TileHooks<T> {
  /** build/load tile content at a LOD; may be async (fetch a baked tile file) */
  load: (tx: number, tz: number, lod: Lod) => T | Promise<T>;
  unload: (tx: number, tz: number, obj: T) => void;
  /** optional: tile has content (skip empty tiles) */
  has?: (tx: number, tz: number) => boolean;
  /** optional notifications, e.g. to forward to core/bus.ts later */
  onLoaded?: (tx: number, tz: number, lod: Lod) => void;
  onUnloaded?: (tx: number, tz: number) => void;
}
/** bus tileLoaded.lod: 0 near / 1 mid / 2 far */
export const LOD_NUM: Record<Lod, number> = { near: 0, mid: 1, far: 2 };
/** shown: tileLoaded has been emitted for this tile (so tileUnloaded may be) */
type Entry<T> = { lod: Lod; obj?: T; gen: number; shown?: boolean };

export class TileManager<T> {
  tiles = new Map<TileKey, Entry<T>>();
  /** max load starts per update, to spread work across frames */
  budget = 4;
  private gen = 0;
  /** tiles further than this (m) are not loaded; default LOD_DROP */
  readonly dropDist: number;
  /** one LOD ('mid') for every tile in range: a tile is never rebuilt for crossing a LOD distance */
  readonly single: boolean;
  /** v24.43.1 a tile whose load failed (offline, a server error) is not asked for again for this long (ms). It used to be
   *  asked for again on the very next update: with the network down, a drone in flight re-requested its tiles about 27
   *  times a second. Same wait as the district streamer (map/district.ts, v24.37). */
  readonly retryMs: number;
  private retryAt = new Map<TileKey, number>();
  private now: () => number;
  constructor(
    public hooks: TileHooks<T>,
    opts: { drop?: number; single?: boolean; retryMs?: number; now?: () => number } = {},
  ) {
    this.dropDist = opts.drop ?? LOD_DROP;
    this.single = !!opts.single;
    this.retryMs = opts.retryMs ?? 2000;
    this.now = opts.now ?? (() => performance.now());
  }

  /** call each frame (or every few) with the player position */
  update(x: number, z: number) {
    const [cx, cz] = tileOf(x, z);
    const r = Math.ceil((this.dropDist + LOD_HYST) / TILE);
    const want: { tx: number; tz: number; lod: Lod; d: number }[] = [];
    const seen = new Set<TileKey>();
    for (let tz = cz - r; tz <= cz + r; tz++)
      for (let tx = cx - r; tx <= cx + r; tx++) {
        if (this.hooks.has && !this.hooks.has(tx, tz)) continue;
        const k = keyOf(tx, tz);
        const d = tileDist(tx, tz, x, z);
        const l = lodFor(d, this.tiles.get(k)?.lod, this.dropDist);
        if (!l) continue;
        const lod: Lod = this.single ? 'mid' : l;
        seen.add(k);
        want.push({ tx, tz, lod, d });
      }
    for (const [k, e] of this.tiles)
      if (!seen.has(k)) {
        const [tx, tz] = parseKey(k);
        this.drop(k, tx, tz, e);
      }
    want.sort((a, b) => a.d - b.d); // nearest first
    let n = 0;
    const now = this.retryAt.size ? this.now() : 0;
    for (const w of want) {
      const k = keyOf(w.tx, w.tz);
      const e = this.tiles.get(k);
      if (e && e.lod === w.lod) continue;
      // a tile that failed waits out its retry time; it does not use up this update's budget meanwhile
      const t = e ? undefined : this.retryAt.get(k);
      if (t !== undefined) {
        if (t > now) continue;
        this.retryAt.delete(k);
      }
      if (n++ >= this.budget) break;
      this.start(k, w.tx, w.tz, w.lod, e);
    }
  }

  private start(k: TileKey, tx: number, tz: number, lod: Lod, old?: Entry<T>) {
    const gen = ++this.gen;
    const e: Entry<T> = { lod, gen, obj: old?.obj, shown: old?.shown }; // keep old LOD visible until the new one is ready
    this.tiles.set(k, e);
    const done = (obj: T) => {
      if (this.tiles.get(k) !== e || e.gen !== gen) return this.hooks.unload(tx, tz, obj); // stale
      if (e.obj !== undefined) this.hooks.unload(tx, tz, e.obj);
      e.obj = obj;
      e.shown = true;
      this.hooks.onLoaded?.(tx, tz, lod);
      emit('tileLoaded', { tx, tz, lod: LOD_NUM[lod] });
    };
    const fail = () => {
      if (this.tiles.get(k) !== e || e.gen !== gen) return; // superseded; newer entry owns e.obj
      this.retryAt.set(k, this.now() + this.retryMs);
      this.drop(k, tx, tz, e); // unloads the previous LOD object kept in e.obj (no leak)
    };
    let r: T | Promise<T>;
    try {
      r = this.hooks.load(tx, tz, lod);
    } catch {
      fail();
      return;
    }
    if (r instanceof Promise) r.then(done, fail);
    else done(r);
  }

  private drop(k: TileKey, tx: number, tz: number, e: Entry<T>) {
    this.tiles.delete(k);
    if (e.obj !== undefined) this.hooks.unload(tx, tz, e.obj);
    if (!e.shown) return; // never reported loaded → no tileUnloaded
    this.hooks.onUnloaded?.(tx, tz);
    emit('tileUnloaded', { tx, tz });
  }

  /** unload one tile now (a load in flight is discarded when it lands); the next update loads it again if wanted */
  reload(tx: number, tz: number) {
    const k = keyOf(tx, tz);
    const e = this.tiles.get(k);
    if (e) this.drop(k, tx, tz, e);
  }

  clear() {
    for (const [k, e] of this.tiles) {
      const [tx, tz] = parseKey(k);
      this.drop(k, tx, tz, e);
    }
    this.retryAt.clear();
  }
}
