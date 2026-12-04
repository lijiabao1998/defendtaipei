import { tr, getLanguage, initTitleLanguage, showTitleLanguage } from '../i18n';
import { translateLabel } from '../labels';
// Main game module: renderer, world state, the gameplay systems that share it, the main loop and boot.
// Self-contained pieces live in their own files (textures, geom, world, portrait, pla-loot, joystick) and so do
// the bigger systems (armor, drive, roads, traffic, roc, fpv, map, interiors, decay, alley, ...).
// Sections, in order (search for "// ----------"):
//   utils · renderer · world state (collision grid, line of sight) · sectors · build map · FPV + recon drones ·
//   國軍 support · PLA armour · street lamps · characters · player role / vehicles / road tiles / traffic ·
//   multiplayer glue · weather · airdrop · 聯絡人 informant · curfew flashlights · time system, noise, log ·
//   effects · input · inventory UI · combat · save · story timeline · main loop + HUD · prologue · boot
// Test/debug hooks are exposed on window.__game at the end of boot().
import { buildEvacZone, playEvac, cine } from '../story/events/evac';
import * as THREE from 'three';
import { FAST, fastCull, fastShowAll } from './fastscene';
import { COMPACT, RELEASE, compact } from './compact';
import { buildFacade } from '../map/facade';
import { buildParks } from '../map/park';
import { dressLots, lotMaterial, LOT_SHADOW, type LotResult } from '../map/lots';
import { ArmorSystem, type ArmorKind } from '../systems/armor';
import { Recon, boom, setBoomFx } from '../systems/drone';
import { BlastFX } from '../systems/blastfx';
import { SPEC, DriveSystem, type DKind } from '../systems/drive';
import { ROLES, roleById, type Role, type Skills } from '../player/roles';
import type { FPV } from '../systems/fpv';
import type { GameMap } from '../map/map';
import { RocSystem, ROC_NAME, flagPole, rocFlagTex, type RocKind } from '../npc/roc';
import {
  type RoofShed,
  placeRooftop,
  dressRoof,
  pickRoofMat,
  setShackNight,
  roofClass,
  roofStats,
} from '../map/rooftin';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeLampBatches } from './lamps';
import { ITEMS, LOOT } from '../systems/items';
import { iconURL, iconMat } from '../ui/icons';
import {
  GF,
  FH,
  ARC,
  arcadeFits,
  buildArcade,
  flushArcades,
  setArcadeDeps,
  arcadeAudit,
  arcFronts,
} from '../map/arcade';
import { RainFx, makeUmbrella } from '../systems/rain';
import { Reclaim, reclaimTitle } from '../systems/reclaim';
import { buildHuaxi } from '../map/huaxi';
import { AV_LOADOUT, avTick, avFire, avReload, avStatus } from '../systems/avgun';
import { HeliPatrols, HELI_NAME, makeHeli, type HeliKind } from '../systems/heli';
import { buildMarket } from '../map/market';
import { buildPost, POSTS, POST_IDS, POST_TID, type PostBuilt, type PostId } from '../map/posts';
import { RemnantSystem, type RemSave } from '../npc/remnant';
import { JapanSupport, JP_LABEL, type JpKind } from '../systems/japan';
import { buildWreckage, wreckStats } from '../map/wreckage';
import { chunkify, type ChunkStats } from './chunk';
import {
  makeRig,
  animate,
  setWeapon,
  setLodFocus,
  Rig,
  AnimState,
  startMelee,
  meleeQ,
  hitStop,
  fireShot,
} from '../npc/human';
import { RECOIL } from '../npc/firearms';
import { Casings } from '../systems/casings';
import { SwingTrail } from '../systems/trail';
import * as SQ from '../npc/squadai';
import * as CL from '../map/clutter';
import * as UP from '../map/upstairs';
import { DATA_V, dataUrl } from './datav';
import { setLitWindows, litStats } from '../map/litwin';
import * as BC from '../story/broadcasts/broadcast';
import { Nav, smooth } from '../systems/nav';
import { segs, grid, addSeg, removeSeg, nearSegs, los, shotRay, setCollisionNav, setSegOff, CELL } from './collision';
import { RoadTiles } from '../map/roads';
import { Skyline } from '../map/skyline';
import { Traffic } from '../systems/traffic';
import { rolePortrait } from '../ui/portrait';
import {
  type MatePick,
  type MateSave,
  type FireRule,
  mateMax,
  mateName,
  mateLine,
  relation,
  Trail,
  pickWeapon,
  pickConsumable,
  ruleName,
  engages,
} from '../npc/mates';
import { frontageInfill } from '../map/infill';
import { blockInfill } from '../map/blocks';
import { type V2, type Seg, type Door, type Bld, type Cont, ROADW } from './world';
import { clamp, pip, area, segX } from './geom';
import {
  canvasTex,
  wallMats,
  wallMatsT,
  tinMat,
  tankMat,
  floorMat,
  roadTex,
  groundTex,
  roadMat,
  groundMat,
  signTex,
  b2sign,
  extraSign,
  shopSignTex,
  contMat,
} from '../map/textures';
import { plaDrop } from '../systems/pla-loot';
import { joy, initJoystick } from '../player/joystick';
import {
  buildMetro,
  ensureInterior,
  metroTick,
  metroStats,
  metroShown,
  svc,
  stationOrigin,
  METRO_Z,
  inMetro,
  STATIONS as METRO_STOPS,
  pryLoot,
  setPried,
  type Shop,
  type Station,
} from '../map/metro';
import * as SV from '../systems/survival';
import { clearSave, hasSave, readSave, writeSave, setMultiplayerSession } from '../systems/save';
import { VehicleSystem, VehicleKind } from '../systems/vehicles';
import { furnish, nightMarket, setPower } from '../map/interiors';
import { buildDecay } from '../map/decay';
import { buildAlley } from '../map/alley';
import { updateOcclusion, OCC, CUT, setBuildingCut } from '../map/occlusion';
import { lotTex } from '../map/paving';
import { walkH } from '../map/roads';
import { dressWalkup, District, type TileInfo, type DEnter, type DBld } from '../map/district';
import { buildDoorDeco, DoorView, doorSound, isHomeDoor, type LiveDoor } from '../map/doors';
import { SniperSys, findPosts, sniperActive, type Sniper } from '../systems/sniper';
import { Scope, SCOPED, ballistic } from '../systems/scope';
import * as AU from '../audio/audio';
import { SET, QPIX, isKey, K, keyLabel, markMusic, vibrate, applyBtnSize } from '../ui/settings';
import { ctxLabel, ctxHint } from '../player/touchctl';
import {
  openPanel,
  openSettings,
  openHelp,
  openAbout,
  modalOpen,
  closeModal,
  histPush,
  histPop,
  setBackHandler,
} from '../ui/menu';
import { VERSION } from './version';
import { emit, on } from './bus';
import {
  createStoryRunner,
  playStoryEffects,
  loadStory,
  broadcastText,
  STORY_TIMELINE,
  STORY_PROLOGUE,
  STORY_LATE,
  STORY_ACTS,
  ALL_CLEAR_ID,
  EVAC_HELI_ID,
  EVAC_BOAT_ID,
  ENDINGS,
  AM765_STATION,
  POWER_OFF,
  WATER_OFF,
  EV0,
  EV1,
  type StoryEvent,
  type StoryProgress,
} from '../story';
import { MPQ, MP_ON, MATES_ON } from '../debug/flags';
import { PRO_NEWS } from '../story/broadcasts/prologue';

initTitleLanguage();

// ---------- utils ----------
let seed = 20261024;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
const $ = (id: string) => document.getElementById(id)!;

// ---------- renderer ----------
// Low is a real rendering budget, not a simulation shortcut. Medium/high retain the previous appearance.
const renderer = new THREE.WebGLRenderer({ antialias: SET.quality !== 'low', powerPreference: 'high-performance' });
const MOBILE =
  matchMedia('(pointer: coarse)').matches ||
  'ontouchstart' in window ||
  navigator.maxTouchPoints > 0 ||
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
if (MOBILE) document.body.classList.add('mobile');
{
  // v21.5.1 portrait layout flag (title screen + HUD), follows rotation / resize
  const pq = matchMedia('(orientation: portrait)');
  const pu = () => document.body.classList.toggle('portrait', MOBILE && pq.matches);
  pu();
  addEventListener('resize', pu);
  pq.addEventListener?.('change', pu);
}
renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? Math.min(1.25, QPIX[SET.quality]) : QPIX[SET.quality]));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = SET.quality !== 'low';
renderer.shadowMap.type = MOBILE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
$('app').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x9aa4ac, 60, 160);
let zoom = 1;
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -200, 400);
function resize() {
  const a = innerWidth / innerHeight,
    s = (MOBILE && a < 1 ? Math.max(22, 16 / a) * 0.62 : 22) / zoom;
  camera.left = -s * a;
  camera.right = s * a;
  camera.top = s;
  camera.bottom = -s;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
resize();
const CAM_OFF = new THREE.Vector3(40, 56, 40);
const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x4a4030, 0.9);
scene.add(hemi);
// Short-range visual adaptation, not a gameplay flashlight: nearby geometry remains
// readable at night without revealing distant streets or changing enemy detection.
const nightAdapt = new THREE.PointLight(0xb8c8df, 0, 6, 2);
scene.add(nightAdapt);
const sun = new THREE.DirectionalLight(0xffe8c0, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 });
sun.shadow.bias = -0.0002;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const flash = new THREE.SpotLight(0xfff2cc, 0, 26, 0.5, 0.5, 1.2);
scene.add(flash, flash.target);
// ---------- world state ----------
const blds: Bld[] = [];
const conts: Cont[] = [];
const doors: Door[] = [];
const roads: { p: V2[]; t: string; n: string }[] = [];
let nav: Nav | null = null;
// v24.26 quarter-metre cells, around the player. Soldiers further than 120 m are dormant, and the window moves once the player is
// 40 m from its centre, so anyone awake is on it unless they are at the far end of that and well out of sight.
const NAV_HALF = 130,
  NAV_CELL = 0.25,
  NAV_MOVE = 40,
  /** the collision radius is 0.35: a path along cell centres clears it */
  NAV_BODY = 0.36;
// v21: hand-built core = the original 1.1 × 1.0 km bbox (西門町–龍山寺); the rest of 萬華區 streams via district.ts
const CORE = { minx: -555, maxx: 555, minz: -497, maxz: 497 };
const inCore = (x: number, z: number) => x > CORE.minx && x < CORE.maxx && z > CORE.minz && z < CORE.maxz;
const district = new District({
  scene,
  base: import.meta.env.BASE_URL,
  addSeg: s => addSeg(s as Seg),
  removeSeg: s => removeSeg(s as Seg),
  inCore,
  onLoad: t => onTileLoad(t),
  onUnload: k => onTileUnload(k),
});
// v24.29 district tiles let go of vertex data the graphics card has taken; if the card loses it (a phone that put the page
// aside), the renderer has nothing to restore them from, so they are built again. Registered after the renderer's own handler.
renderer.domElement.addEventListener('webglcontextrestored', () => {
  if (RELEASE.attrs) district.reloadAll();
});
function roadDist(x: number, z: number) {
  let best = 1e9;
  if (district?.ix && (x < CORE.minx + 40 || x > CORE.maxx - 40 || z < CORE.minz + 40 || z > CORE.maxz - 40))
    best = district.roadDist(x, z);
  for (const r of roads) {
    const hw = (ROADW[r.t.replace('_link', '')] ?? 3) / 2;
    for (let i = 0; i < r.p.length - 1; i++) {
      const [ax, az] = r.p[i],
        [bx, bz] = r.p[i + 1];
      const dx = bx - ax,
        dz = bz - az,
        l2 = dx * dx + dz * dz || 1;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1);
      const d = Math.hypot(ax + dx * t - x, az + dz * t - z) - hw;
      if (d < best) best = d;
    }
  }
  return best;
}
// the collision grid (segs, addSeg, removeSeg, nearSegs, los, shotRay) lives in core/collision.ts since v24.42.2
// ---------- v21.4 cover shooting ----------
// shotRay (bullets vs walls and the height of cover) is in core/collision.ts
/** aim-point height of the player: crouched behind low cover → 0.75 m (pops up to 1.25 m while firing) */
const coverStats = { enemyShots: 0, blocked: 0 };
/** cover spot for a soldier: just behind (relative to the target) the nearest cover segment within 8 m */
function solCover(s: { pos: THREE.Vector3 }, tg: V2): V2 | null {
  let best: V2 | null = null,
    bd = 8;
  const dT = Math.hypot(tg[0] - s.pos.x, tg[1] - s.pos.z);
  for (const g of nearSegs(s.pos.x, s.pos.z)) {
    if (g.door || g.h == null) continue;
    const mx = (g.a[0] + g.b[0]) / 2,
      mz = (g.a[1] + g.b[1]) / 2;
    const tx = mx - tg[0],
      tz = mz - tg[1],
      tl = Math.hypot(tx, tz) || 1;
    if (tl > dT || tl < 4) continue;
    const c: V2 = [mx + (tx / tl) * 0.7, mz + (tz / tl) * 0.7];
    const d = Math.hypot(c[0] - s.pos.x, c[1] - s.pos.z);
    if (d < bd && !bldAt(c[0], c[1]) && los([s.pos.x, s.pos.z], c)) ((best = c), (bd = d));
  }
  return best;
}
const playerAimH = () => (player.cover?.low && player.cd <= 0.05 ? 0.75 : player.sneak ? 0.9 : 1.25);
/** nearest cover segment within r of (x, z): low (h ≤ 1.6, crouch) or tall (lean-peek) */
function findCover(x: number, z: number, r = 1.4) {
  let best: { s: Seg; d: number } | null = null;
  for (const s of nearSegs(x, z)) {
    if (s.door) continue;
    const ex = s.b[0] - s.a[0],
      ez = s.b[1] - s.a[1];
    const t = clamp(((x - s.a[0]) * ex + (z - s.a[1]) * ez) / (ex * ex + ez * ez || 1), 0, 1);
    const d = Math.hypot(s.a[0] + ex * t - x, s.a[1] + ez * t - z);
    if (d < r && (!best || d < best.d)) best = { s, d };
  }
  return best && { low: (best.s.h ?? 99) <= 1.6, x, z, seg: best.s };
}
/** nearest live soldier in sight within r m */
function nearestFoe(r: number) {
  let best: Sol | null = null,
    bd = r;
  for (const s of sols) {
    if (s.state === 'dead' || !s.mesh.visible) continue;
    const d = Math.hypot(s.pos.x - player.pos.x, s.pos.z - player.pos.z);
    if (d < bd && los([player.pos.x, player.pos.z], [s.pos.x, s.pos.z])) ((best = s), (bd = d));
  }
  return best;
}
/** v22.7 mobile portrait: one big context button (打 / 搜 / 開門 / 爬上 / 上車… / 瞄) + one 蹲 toggle (cover ⇄ sneak,
 * long-press = 撤退); weapon swap by tapping the weapon label; map next to ☰; inventory / shelter / map in ☰ */
const PB = {
  act: null as HTMLButtonElement | null,
  sec: null as HTMLButtonElement | null,
  hint: null as HTMLElement | null,
};
let pbScope: { x: number; y: number } | null = null;
function cycleWeapon() {
  const ws = Object.keys(player.inv).filter(k => ITEMS[k] && (ITEMS[k].kind === 'melee' || ITEMS[k].kind === 'gun'));
  const list = ['', ...ws];
  const nx = list[(list.indexOf(player.equip || '') + 1) % list.length];
  if (scope.on) scopeExit();
  player.equip = nx;
  syncHeldWeapon();
  log(
    nx
      ? getLanguage() === 'en'
        ? `Equipped ${ITEMS[nx].name}`
        : `裝備了 ${ITEMS[nx].name}`
      : tr('收起武器', 'Weapon holstered'),
  );
  vibrate(10);
}
function secTap() {
  if (scope.on) return scopeExit();
  if (player.cover) return toggleCover();
  if (findCover(player.pos.x, player.pos.z)) {
    player.sneak = false;
    return toggleCover();
  }
  player.sneak = !player.sneak;
  log(player.sneak ? tr('蹲低潛行', 'Crouching and sneaking') : tr('起身', 'Standing up'));
}
/** refreshed from drawHud: label + colour of the two buttons */
function updatePortraitButtons(prompt: string) {
  if (!PB.act) return;
  const ctx = ctxLabel(prompt, keyLabel('interact'));
  const sc = !!player.equip && SCOPED.has(player.equip);
  const l = scope.on ? tr('射', 'Fire') : (ctx ?? (sc ? tr('瞄', 'Aim') : tr('打', 'Hit')));
  const mode = scope.on ? 'fire' : ctx ? 'ctx' : sc ? 'scope' : 'fire';
  if (PB.act.textContent !== l) PB.act.textContent = l;
  PB.act.dataset.mode = mode;
  PB.act.classList.toggle('long', l.length > 1);
  const hint = scope.on
    ? tr('拖曳瞄準・放開射擊', 'Drag to aim · Release to fire')
    : ctx
      ? ctxHint(prompt, keyLabel('interact')).replace(/[（(].*$/, '') +
        tr('・點按互動／長按 0.38 秒攻擊', ' · Tap to interact / hold 0.38s to attack')
      : '';
  if (PB.hint!.textContent !== hint) PB.hint!.textContent = hint;
  PB.hint!.style.display = hint ? '' : 'none';
  const s = scope.on ? '✕' : player.cover ? tr('起', 'Up') : player.sneak ? tr('起', 'Up') : tr('蹲', 'Crouch');
  if (PB.sec!.textContent !== s) PB.sec!.textContent = s;
  PB.sec!.classList.toggle('lit', !!player.cover || player.sneak);
}
function initPortraitButtons() {
  const wrap = document.createElement('div');
  wrap.id = 'pbtns';
  const hint = document.createElement('div');
  hint.id = 'pbhint';
  wrap.appendChild(hint);
  PB.hint = hint;
  const mk = (id: string, title: string) => {
    const b = document.createElement('button');
    b.id = id;
    b.title = title;
    b.className = 'pbtn';
    b.addEventListener('contextmenu', e => e.preventDefault());
    wrap.appendChild(b);
    return b;
  };
  const sec = mk('pbsec', tr('蹲下／掩體（長按：撤退）', 'Crouch / Cover (hold: retreat)'));
  const act = mk('pbact', tr('攻擊／互動（依情境）', 'Attack / Interact (contextual)'));
  PB.act = act;
  PB.sec = sec;
  // ---- context button
  let holdT = 0,
    mode = '',
    acted = false;
  act.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    act.setPointerCapture(e.pointerId);
    act.classList.add('on');
    vibrate(15);
    mode = act.dataset.mode || 'fire';
    acted = false;
    clearTimeout(holdT);
    if (mode === 'ctx') {
      act.classList.add('holding');
      holdT = window.setTimeout(() => {
        act.classList.remove('holding');
        if (panelOpen) return;
        acted = true;
        act.classList.add('hold-ready');
        MB.fire = true;
        vibrate(25);
      }, 380);
    } else if (mode === 'scope') {
      scopeEnter();
      pbScope = { x: e.clientX, y: e.clientY };
    } else if (scope.on) pbScope = { x: e.clientX, y: e.clientY };
    else MB.fire = true;
  });
  act.addEventListener('pointermove', e => {
    if (!pbScope || !scope.on) return;
    scope.look((e.clientX - pbScope.x) * 1.6, (e.clientY - pbScope.y) * 1.6, SET.sens);
    pbScope = { x: e.clientX, y: e.clientY };
  });
  const actEnd = (fire: boolean) => {
    act.classList.remove('on', 'holding', 'hold-ready');
    clearTimeout(holdT);
    if (mode === 'ctx' && !acted && fire && !panelOpen) interact();
    if (pbScope && scope.on && fire) scopeFire();
    pbScope = null;
    MB.fire = false;
  };
  act.addEventListener('pointerup', () => actEnd(true));
  act.addEventListener('pointercancel', () => actEnd(false));
  // ---- 蹲 / 掩: tap toggles cover (when a wall is near) or sneak; long-press = sprint away (撤)
  let secT = 0,
    secLong = false;
  sec.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    sec.setPointerCapture(e.pointerId);
    sec.classList.add('on');
    vibrate(15);
    secLong = false;
    secT = window.setTimeout(() => {
      secLong = true;
      if (player.cover) toggleCover();
      player.sneak = false;
      MB.retreat = 1.6;
      MB.rn++;
      log(tr('撤退！', 'Retreat!'), '#fd9');
      vibrate(30);
    }, 450);
  });
  const secEnd = (ok: boolean) => {
    sec.classList.remove('on');
    clearTimeout(secT);
    if (ok && !secLong) secTap();
  };
  sec.addEventListener('pointerup', () => secEnd(true));
  sec.addEventListener('pointercancel', () => secEnd(false));
  // ---- weapon label: tap to cycle (portrait only; harmless elsewhere)
  $('equip').addEventListener('pointerdown', e => {
    if (!document.body.classList.contains('portrait')) return;
    e.preventDefault();
    e.stopPropagation();
    cycleWeapon();
  });
  // small 🗺 next to ☰
  const mp = document.createElement('button');
  mp.id = 'pmapbtn';
  mp.textContent = '🗺';
  mp.title = tr('地圖', 'Map');
  mp.onclick = () => gmap?.toggle();
  document.body.appendChild(mp);
  document.body.appendChild(wrap);
  // ☰ menu: pause / map / save, reachable on portrait phones
  const mb = document.createElement('button');
  mb.id = 'menubtn';
  mb.textContent = '☰';
  mb.title = tr('選單', 'Menu');
  mb.onclick = () => togglePause();
  document.body.appendChild(mb);
  const upd = () => document.body.classList.toggle('portrait', MOBILE && matchMedia('(orientation: portrait)').matches);
  upd();
  addEventListener('resize', upd);
  matchMedia('(orientation: portrait)').addEventListener?.('change', upd);
}
function toggleCover() {
  if (player.cover) {
    player.cover = null;
    log(tr('離開掩體', 'Left cover'));
  } else {
    const c = findCover(player.pos.x, player.pos.z);
    if (!c) return log(tr('附近沒有掩體', 'No cover nearby'));
    player.cover = c;
    log(
      c.low
        ? tr('進入掩體：蹲低（開火時探身）', 'In cover: crouched (peek out to fire)')
        : tr('進入掩體：貼牆側身射擊', 'In cover: lean out from the wall to fire'),
      '#9cf',
    );
  }
  updateCoverUI();
}
function updateCoverUI() {
  let el = document.getElementById('coverind');
  if (!el) {
    el = document.createElement('div');
    el.id = 'coverind';
    document.body.appendChild(el);
  }
  el.textContent = player.cover
    ? player.cover.low
      ? tr('🛡 掩體・蹲低', '🛡 Cover · Crouched')
      : tr('🛡 掩體・側身', '🛡 Cover · Leaning')
    : '';
  el.style.display = player.cover ? 'block' : 'none';
}
function collide(pos: THREE.Vector3, r: number) {
  for (let it = 0; it < 2; it++)
    for (const s of nearSegs(pos.x, pos.z)) {
      const ax = s.a[0],
        az = s.a[1],
        bx = s.b[0],
        bz = s.b[1];
      const dx = bx - ax,
        dz = bz - az;
      const l2 = dx * dx + dz * dz || 1;
      const t = clamp(((pos.x - ax) * dx + (pos.z - az) * dz) / l2, 0, 1);
      const cx = ax + dx * t,
        cz = az + dz * t;
      const ox = pos.x - cx,
        oz = pos.z - cz;
      const d = Math.hypot(ox, oz);
      if (d < r && d > 1e-6) {
        pos.x = cx + (ox / d) * r;
        pos.z = cz + (oz / d) * r;
      }
    }
  // v23.4 the off-map spaces (the metro far to the north, upstairs floors far to the east) have their own walls;
  // clamping them to the map bounds snapped the player out of the station on the first step
  if (offMap(pos.x, pos.z)) return;
  pos.x = clamp(pos.x, WORLD.minx, WORLD.maxx);
  pos.z = clamp(pos.z, WORLD.minz, WORLD.maxz);
}

// ---- v21.2 spawn reachability: grid BFS (0.25 m) honouring walls (los + 0.35 m player radius) until a road is reached ----
function walkable(x: number, z: number) {
  const q = new THREE.Vector3(x, 0, z);
  collide(q, 0.35);
  return Math.hypot(q.x - x, q.z - z) < 0.03;
}
function escapeCheck(px: number, pz: number, R = 70) {
  const S = 0.25,
    N = Math.ceil(R / S);
  const seen = new Set<number>();
  const key = (i: number, j: number) => (i + N) * 8192 + (j + N);
  const qu: [number, number, number][] = [[0, 0, 0]];
  seen.add(key(0, 0));
  let n = 0;
  let qh = 0;
  while (qh < qu.length && n < 400000) {
    const [i, j, d] = qu[qh++];
    n++;
    const x = px + i * S,
      z = pz + j * S;
    if (d > 12 && !bldAt(x, z) && roadDist(x, z) < 2.5) return { ok: true, dist: d * S, x, z };
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const a = i + di,
        b = j + dj;
      if (Math.abs(a) > N || Math.abs(b) > N || seen.has(key(a, b))) continue;
      const nx = px + a * S,
        nz = pz + b * S;
      if (!los([x, z], [nx, nz]) || !walkable(nx, nz)) continue;
      seen.add(key(a, b));
      qu.push([a, b, d + 1]);
    }
  }
  return { ok: false, dist: -1, x: px, z: pz };
}
/** v22.4.1 the BFS route (waypoints every ~1 m) from a point to the street, for the walk-out test autopilot */
function escapePath(px: number, pz: number, R = 70): V2[] | null {
  const S = 0.25,
    N = Math.ceil(R / S);
  const key = (i: number, j: number) => (i + N) * 8192 + (j + N);
  const par = new Map<number, number>([[key(0, 0), -1]]);
  const qu: [number, number, number][] = [[0, 0, 0]];
  let qh = 0;
  while (qh < qu.length && qh < 400000) {
    const [i, j, d] = qu[qh++];
    const x = px + i * S,
      z = pz + j * S;
    if (d > 12 && !placeAt(x, z) && roadDist(x, z) < 2.5) {
      const out: V2[] = [];
      for (let k = key(i, j); k !== -1; k = par.get(k)!) {
        const a = Math.floor(k / 8192) - N,
          b = (k % 8192) - N;
        out.push([px + a * S, pz + b * S]);
      }
      return out.reverse();
    }
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const a = i + di,
        b = j + dj,
        k = key(a, b);
      if (Math.abs(a) > N || Math.abs(b) > N || par.has(k)) continue;
      const nx = px + a * S,
        nz = pz + b * S;
      if (!los([x, z], [nx, nz]) || !walkable(nx, nz)) continue;
      par.set(k, key(i, j));
      qu.push([a, b, d + 1]);
    }
  }
  return null;
}
/** test autopilot: steers the normal movement input (real collision, no teleport) along waypoints */
const AUTO: { path: V2[]; i: number } = { path: [], i: 0 };
/** fallback: if the player cannot reach a street, nudge to the nearest point that can (rings out to 25 m) */
let nudges = 0;
function unstuck() {
  const P = player.pos;
  if (escapeCheck(P.x, P.z).ok) return false;
  for (let r = 0.5; r <= 25; r += 0.5)
    for (let k = 0; k < Math.max(8, r * 6); k++) {
      const t = (k / Math.max(8, r * 6)) * Math.PI * 2;
      const x = P.x + Math.cos(t) * r,
        z = P.z + Math.sin(t) * r;
      if (walkable(x, z) && escapeCheck(x, z, 50).ok) {
        P.set(x, 0, z);
        nudges++;
        return true;
      }
    }
  return false;
}
const bounds = { minx: -500, maxx: 500, minz: -500, maxz: 500 };
/** whole-district clamp (set from the district index; falls back to the core bounds) */
const WORLD = { minx: -500, maxx: 500, minz: -500, maxz: 500 };
const WORLD_B = { ...WORLD };
/** v23.4 metro (below) or upstairs floor (east): spaces outside the map with their own walls */
const offMap = (x: number, z: number) => inMetro(z) || UP.isUp(x);
/** v23.4 the 2F the player is on (one at a time, off-map), with the ground point it is anchored to */
type UpState = {
  b: Bld | DEnter;
  dist: DEnter | null;
  P: CL.Plan;
  room: UP.UpRoom;
  furn: THREE.Group;
  segs: Seg[];
  conts: Cont[];
  /** ground-floor point at the foot of the stairs: map streaming, saving and the HUD use it while upstairs */
  anchor: V2;
  /** v24.1 floor number (2 = 2F) and the building's top floor */
  f: number;
  top: number;
  /** v24.30 map → upstairs-space translation of this building, and the height of this floor above the street */
  off: V2;
  fy: number;
  /** v24.30 this is the rooftop (f = top + 1): outdoors, nothing cut away, the real roof underfoot */
  roof?: boolean;
  /** pieces of furniture planned for this floor (checks) */
  np?: number;
  /** v24.32 on a rooftop: how many solid things stand on it besides the houses (checks) */
  ro?: number;
};
let up: UpState | null = null;
/** upstairs and under a ceiling (the rooftop is not) */
const upIn = () => !!up && (!up.roof || !!roofShed());
/** v24.31 where the player really stands (upstairs lives off-map): map x, z and the height of the floor underfoot */
const realX = () => (up && REAL_UP ? player.pos.x - up.off[0] : player.pos.x);
const realZ = () => (up && REAL_UP ? player.pos.z - up.off[1] : player.pos.z);
const realY = () => (roofB ? roofB.h : up && REAL_UP ? up.fy : 0);
const realPos = new THREE.Vector3();
/**
 * v24.38 where the player is for what flies over the city (drones, helicopters, the FPV, the JSDF): the real place
 * upstairs (the floor lives off-map), and down in a station the street exit above it. These were given player.pos,
 * which upstairs and underground is far off the map: the drones drifted out of the city, a helicopter hunting the
 * player gave up when they went up to a roof.
 */
function skyPos(v: THREE.Vector3) {
  if (inMetro(player.pos.z) && metro.length) {
    const [x, z] = streetPos();
    return v.set(x, 0, z);
  }
  return v.set(realX(), realY(), realZ());
}
/** v24.32 seconds since the player last fired down at the street: the muzzle flash gives the window away */
let upFireT = 0;
/** the last round fired down at the street (checks) */
let upShot: Record<string, unknown> | null = null;
/** v24.32 how far the player upstairs is from the outer wall (or parapet), going toward (x, z) on the map */
function upExit(x: number, z: number) {
  const pts = up!.b.pts as V2[];
  const rx = realX(),
    rz = realZ();
  const D = Math.hypot(x - rx, z - rz) || 1;
  const ux = (x - rx) / D,
    uz = (z - rz) / D;
  for (let t = 0.2; t < 30; t += 0.2) if (!pip([rx + ux * t, rz + uz * t], pts)) return t;
  return 30;
}
/**
 * v24.32 a clear line between a point in the street (at height sy) and the head of the player upstairs: the player has
 * to be at the wall on that side (a window, or the parapet of the roof) for the sill not to hide them, and nothing taller
 * than the line may stand between.
 */
function upLos(sx: number, sz: number, sy = 1.6) {
  const u = up!;
  if (u.roof && roofShed()) return false;
  const rx = realX(),
    rz = realZ();
  const D = Math.hypot(sx - rx, sz - rz);
  if (D < 0.6) return false;
  const e = upExit(sx, sz);
  const py = u.fy + 1.55;
  if (e > (u.roof ? 2.5 : 1.6) || ((py - sy) * e) / D > 0.55) return false;
  const pts = u.b.pts as V2[];
  for (let t = 1; t < D - e; t += 1) {
    const x = sx + ((rx - sx) * t) / D,
      z = sz + ((rz - sz) * t) / D;
    if (roofAt(x, z) > sy + ((py - sy) * t) / D + 0.2 && !pip([x, z], pts)) return false;
  }
  return true;
}
function tracer3(a: THREE.Vector3, b: THREE.Vector3) {
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), tracerMat);
  scene.add(l);
  fx.push({ o: l, t: 0.1 });
}
const aimSt = new THREE.Vector3();
/**
 * v24.32 from a window upstairs or over the parapet, a round aimed at the street goes down into the street: the cursor is
 * read on the real ground (through the camera of the world pass), a soldier near it is what is aimed at, and the round
 * is stopped by whatever stands taller than its path. Returns false when the aim is inside the building (an ordinary shot).
 */
function streetShot(d: any): boolean {
  const u = up!;
  if (u.roof && roofShed()) return false;
  const rx = realX(),
    rz = realZ(),
    ey = u.fy + 1.4;
  let tx: number, tz: number;
  if (MOBILE) {
    const ax = aimPt.x - player.pos.x,
      az = aimPt.z - player.pos.z,
      L = Math.hypot(ax, az) || 1;
    tx = rx + (ax / L) * 25;
    tz = rz + (az / L) * 25;
  } else {
    ray.setFromCamera(mouse, upCam);
    if (!ray.ray.intersectPlane(plane, aimSt)) return false;
    tx = aimSt.x;
    tz = aimSt.z;
  }
  const pts = u.b.pts as V2[];
  if (pip([tx, tz], pts)) return false;
  if (upExit(tx, tz) > (u.roof ? 2.5 : 2.2)) return false; // not at the window: the round stays in the room
  // what is aimed at: the soldier nearest the cursor (on a phone, nearest the way the player faces)
  let best: Sol | null = null,
    bd = MOBILE ? 0.35 : 2.6;
  const a0 = Math.atan2(tz - rz, tx - rx);
  for (const q of sols) {
    if (q.state === 'dead' || !q.mesh.visible) continue;
    const dd = MOBILE
      ? Math.abs(
          Math.atan2(
            Math.sin(Math.atan2(q.pos.z - rz, q.pos.x - rx) - a0),
            Math.cos(Math.atan2(q.pos.z - rz, q.pos.x - rx) - a0),
          ),
        )
      : Math.hypot(q.pos.x - tx, q.pos.z - tz);
    if (dd < bd && Math.hypot(q.pos.x - rx, q.pos.z - rz, ey) < d.range * 1.5) ((bd = dd), (best = q));
  }
  if (best) ((tx = best.pos.x), (tz = best.pos.z));
  const o = new THREE.Vector3(rx, ey, rz);
  const dir = new THREE.Vector3(tx - rx, 1.0 - ey, tz - rz);
  const reach = Math.min(d.range * 1.5, (dir.length() * ey) / (ey - 1.0) + 0.5); // to the ground at the latest
  dir.normalize();
  const e = upExit(tx, tz);
  let hit: Sol | null = null,
    end = reach;
  walk: for (let t = 0.4; t < reach; t += 0.35) {
    const x = rx + dir.x * t,
      y = ey + dir.y * t,
      z = rz + dir.z * t;
    if (y < 0) {
      end = t;
      break;
    }
    if (Math.hypot(dir.x, dir.z) * t > e + 0.3 && !pip([x, z], pts) && roofAt(x, z) > y) {
      end = t;
      break;
    }
    for (const q of sols) {
      if (q.state === 'dead' || !q.mesh.visible) continue;
      if (Math.hypot(q.pos.x - x, q.pos.z - z) < 0.5 && y < (q.crouch ? 1.2 : 1.75)) {
        hit = q;
        end = t;
        break walk;
      }
    }
  }
  tracer3(o, o.clone().addScaledVector(dir, end));
  upFireT = 6;
  upShot = { aim: [tx, tz], snapped: !!best, exit: e, reach, end, hit: !!hit };
  if (hit) damageSol(hit, d.dmg * (0.8 + rnd() * 0.4), false);
  return true;
}
/** v24.31 the player has come up the stairs to where this sniper is: his roof, or his room on the top floor */
const snpLevel = (s: Sniper) =>
  !!up && REAL_UP && up.b === s.b && (s.kind === 'window' ? !up.roof && up.f === up.top : !!up.roof);
/**
 * v24.30 upstairs, the real world is drawn in place around and below the floor (two passes, see drawUpstairs) instead of
 * stand-in boxes and a stand-in street. ?fakeup=1 brings the stand-ins back, for comparison.
 */
const REAL_UP = !/[?&]fakeup=1/.test(location.search);
/** v24.1 storeys of a building (ground floor = 1), from its modelled height */
const storeys = (b: { h: number }) => Math.max(1, Math.min(14, Math.round((b.h - GF) / FH) + 1));
const floorZh = (f: number) =>
  getLanguage() === 'en'
    ? f === 1
      ? 'ground floor'
      : `floor ${f}`
    : (['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四'][f] || f) + '樓';
/** where the player is on the map (the stairwell while upstairs) */
const mapPos = (): V2 => (up ? up.anchor : [player.pos.x, player.pos.z]);
/**
 * v24.38 where the player is for what lands or goes off near them: upstairs the place they really stand on that floor
 * or roof (with ?fakeup=1 the stairwell, as mapPos); in the street and in a station, where they are
 */
const nearPos = (): V2 => (up && REAL_UP ? [realX(), realZ()] : mapPos());
/**
 * v24.39 where a soldier who is hit or shoved looks for the player: upstairs where the floor really is (with ?fakeup=1
 * the stairwell), in a station the street exit above it. It was player.pos, which upstairs is in the space all the floors
 * share 24 km east of the city: a soldier wounded from a window ran off the map after the one who shot him.
 */
const hitFrom = (): V2 => (inMetro(player.pos.z) ? streetPos() : nearPos());
// v23.9 20 m bucket grid over the core footprints (rebuilt when blds grows), bldAt is called a lot at boot
const BG = 20;
let bgN = -1;
const bGrid = new Map<number, Bld[]>();
let keepOutRects: [number, number, number, number][] | null = null;
/** v24.17 inside a walk-in landmark or on the temple square: no vehicles, wrecks or lamps here */
function onLandmark(x: number, z: number) {
  keepOutRects ??= district.ix ? District.keepOut(district.ix) : [];
  return keepOutRects.some(r => x > r[0] && x < r[2] && z > r[1] && z < r[3]);
}
/** every core building that is actually in the world (v24.15) */
const liveBlds = () => blds.filter(b => !(b as any).ghost);
function bldAt(x: number, z: number) {
  if (bgN !== blds.length) {
    bGrid.clear();
    for (const b of blds) {
      if ((b as any).ghost) continue; // v24.15 not in the world
      for (let i = Math.floor(b.minx / BG); i <= Math.floor(b.maxx / BG); i++)
        for (let j = Math.floor(b.minz / BG); j <= Math.floor(b.maxz / BG); j++) {
          const k = i * 4096 + j;
          (bGrid.get(k) || bGrid.set(k, []).get(k)!).push(b);
        }
    }
    bgN = blds.length;
  }
  const L = bGrid.get(Math.floor(x / BG) * 4096 + Math.floor(z / BG));
  if (L) for (const b of L) if (x > b.minx && x < b.maxx && z > b.minz && z < b.maxz && pip([x, z], b.pts)) return b;
  return null;
}
/** v23.3 core building or enterable district building at (x, z): stable identity for same-room comparisons */
function placeAt(x: number, z: number): Bld | DEnter | null {
  return bldAt(x, z) ?? district.enterAt(x, z);
}
/** v23.3 indoors for player-facing checks (sleep, shelter, drones, muffled sound): core or district building */
function indoorAt(x: number, z: number) {
  return (
    (UP.isUp(x) && upIn()) ||
    !!placeAt(x, z) ||
    district.landmarkRoofAt(x, z) ||
    !!huaxi?.covers(x, z) ||
    !!market?.covers(x, z)
  );
}

// ---------- sectors ----------
// v21: named 萬華 areas (nearest anchor). Core areas are liberated by clearing their soldiers; outer areas by
// wiping the garrison at their outpost tile (streamed, saved per tile).
const SECTORS: { n: string; x: number; z: number }[] = [
  { n: tr('西門町', 'Ximending'), x: 330, z: -230 },
  { n: tr('中華路', 'Zhonghua Road'), x: 420, z: 260 },
  { n: tr('康定路', 'Kangding Road'), x: -40, z: 60 },
  { n: tr('龍山寺', 'Longshan Temple'), x: -260, z: 360 },
  { n: tr('貴陽街', 'Guiyang Street'), x: -430, z: -220 },
  { n: tr('華西街', 'Huaxi Street'), x: -480, z: 330 },
  { n: tr('西園路', 'Xiyuan Road'), x: -600, z: 1100 },
  { n: tr('華江', 'Huajiang'), x: -1300, z: 820 },
  { n: tr('東園', 'Dongyuan'), x: -1000, z: 1550 },
  { n: tr('萬大路', 'Wanda Road'), x: -200, z: 1430 },
  { n: tr('南機場', 'Nanjichang'), x: 150, z: 1320 },
  { n: tr('青年公園', 'Youth Park'), x: 300, z: 1990 },
  { n: tr('加蚋仔', 'Kalah'), x: -1000, z: 2120 },
  { n: tr('馬場町', 'Machangding'), x: 420, z: 2350 },
  { n: tr('雙園', 'Shuangyuan'), x: -1300, z: 2560 },
];
/** the 萬華 campaign: these are the areas that have to be taken back to win */
const NSEC = SECTORS.length;
// v24.33 the neighbouring districts (中正, then 大同; v24.34 大安 and 中山; v24.35 松山 and 信義; v24.36 士林 and 內湖; v24.37 文山, 南港 and 北投: all twelve). Their areas are held by a garrison like the outer areas of 萬華
// and can be taken back the same way, but they are not part of the campaign: its count, the offensive and the ending
// are about the fifteen above.
SECTORS.push(
  { n: tr('台北車站', 'Taipei Station'), x: 1450, z: -560 },
  { n: tr('博愛特區', 'Bo-ai Quarter'), x: 950, z: 120 },
  { n: tr('華山', 'Huashan'), x: 2660, z: -340 },
  { n: tr('東門', 'East Gate'), x: 1500, z: 230 },
  { n: tr('南門', 'South Gate'), x: 1470, z: 900 },
  { n: tr('植物園', 'Botanical Garden'), x: 800, z: 950 },
  { n: tr('古亭', 'Guting'), x: 1850, z: 1500 },
  { n: tr('廈門街', 'Xiamen Street'), x: 1750, z: 2050 },
  { n: tr('水源', 'Shuiyuan'), x: 3000, z: 2850 },
  { n: tr('北門', 'North Gate'), x: 700, z: -1050 },
  { n: tr('後車站', 'Rear Station'), x: 1250, z: -950 },
  { n: tr('大稻埕', 'Dadaocheng'), x: 700, z: -1820 },
  { n: tr('雙連', 'Shuanglian'), x: 1780, z: -1840 },
  { n: tr('民權西路', 'Minquan West Road'), x: 1650, z: -2420 },
  { n: tr('大橋頭', 'Daqiaotou'), x: 980, z: -2450 },
  { n: tr('大龍峒', 'Dalongdong'), x: 1340, z: -3500 },
  // v24.34 大安區
  { n: tr('永康街', 'Yongkang Street'), x: 2700, z: 900 },
  { n: tr('大安森林公園', 'Forest Park'), x: 3250, z: 1050 },
  { n: tr('師大路', 'Shida Road'), x: 2500, z: 1750 },
  { n: tr('溫州街', 'Wenzhou Street'), x: 3000, z: 2350 },
  { n: tr('光華', 'Guanghua'), x: 3050, z: -150 },
  { n: tr('東區', 'East District'), x: 4400, z: -50 },
  { n: tr('敦南', 'Dunnan'), x: 4700, z: 700 },
  { n: tr('復興南路', 'Fuxing South Road'), x: 4080, z: 1650 },
  { n: tr('通化街', 'Tonghua Street'), x: 5100, z: 1000 },
  { n: tr('六張犁', 'Liuzhangli'), x: 5050, z: 1900 },
  // v24.34 中山區
  { n: tr('條通', 'Tiaotong'), x: 2100, z: -950 },
  { n: tr('晴光', 'Qingguang'), x: 1950, z: -2500 },
  { n: tr('松江路', 'Songjiang Road'), x: 3030, z: -1200 },
  { n: tr('行天宮', 'Xingtian Temple'), x: 3040, z: -2050 },
  { n: tr('遼寧街', 'Liaoning Street'), x: 4000, z: -950 },
  { n: tr('民生東路', 'Minsheng East Road'), x: 4150, z: -2200 },
  { n: tr('濱江', 'Binjiang'), x: 3400, z: -3000 },
  { n: tr('大直', 'Dazhi'), x: 4480, z: -4300 },
  { n: tr('劍南', 'Jiannan'), x: 5300, z: -4850 },
  // v24.35 松山區
  { n: tr('敦化北路', 'Dunhua North Road'), x: 4650, z: -1700 },
  { n: tr('小巨蛋', 'Arena'), x: 4900, z: -1150 },
  { n: tr('八德路', 'Bade Road'), x: 5600, z: -700 },
  { n: tr('三民路', 'Sanmin Road'), x: 6180, z: -1150 },
  { n: tr('民生社區', 'Minsheng Community'), x: 5450, z: -2050 },
  { n: tr('松山機場', 'Songshan Airport'), x: 5000, z: -2800 },
  { n: tr('撫遠街', 'Fuyuan Street'), x: 6550, z: -1900 },
  { n: tr('饒河街', 'Raohe Street'), x: 7450, z: -1050 },
  // v24.35 信義區
  { n: tr('國父紀念館', 'Sun Yat-sen Hall'), x: 5750, z: 100 },
  { n: tr('信義計畫區', 'Xinyi Centre'), x: 6300, z: 400 },
  { n: tr('世貿', 'World Trade Centre'), x: 6000, z: 850 },
  { n: tr('吳興街', 'Wuxing Street'), x: 6050, z: 1550 },
  { n: tr('象山', 'Elephant Mountain'), x: 6900, z: 1300 },
  { n: tr('虎山', 'Tiger Mountain'), x: 8000, z: 900 },
  { n: tr('永春', 'Yongchun'), x: 7350, z: 100 },
  { n: tr('虎林街', 'Hulin Street'), x: 7000, z: -350 },
  { n: tr('五分埔', 'Wufenpu'), x: 7500, z: -650 },
  { n: tr('福德街', 'Fude Street'), x: 8300, z: 250 },
  { n: tr('崇德街', 'Chongde Street'), x: 6500, z: 2500 },
  // v24.36 士林區
  { n: tr('士林夜市', 'Shilin Night Market'), x: 2100, z: -5200 },
  { n: tr('後港', 'Hougang'), x: 1300, z: -4900 },
  { n: tr('社子', 'Shezi'), x: 400, z: -5300 },
  { n: tr('社子島', 'Shezi Island'), x: -2300, z: -7200 },
  { n: tr('士林官邸', 'Shilin Residence'), x: 2850, z: -5650 },
  { n: tr('芝山', 'Zhishan'), x: 2100, z: -6900 },
  { n: tr('蘭雅', 'Lanya'), x: 2400, z: -7400 },
  { n: tr('天母', 'Tianmu'), x: 2700, z: -8500 },
  { n: tr('外雙溪', 'Waishuangxi'), x: 4500, z: -6600 },
  { n: tr('內雙溪', 'Neishuangxi'), x: 8270, z: -9300 },
  { n: tr('山仔后', 'Shanzihou'), x: 3700, z: -10500 },
  { n: tr('平等里', 'Pingdeng'), x: 7400, z: -10200 },
  { n: tr('菁山', 'Jingshan'), x: 6350, z: -11600 },
  { n: tr('擎天崗', 'Qingtiangang'), x: 7260, z: -13900 },
  // v24.36 內湖區
  { n: tr('西湖', 'Xihu'), x: 6500, z: -4600 },
  { n: tr('港墘', 'Gangqian'), x: 7280, z: -4320 },
  { n: tr('內湖科學園區', 'Technology Park'), x: 7500, z: -3500 },
  { n: tr('舊宗路', 'Jiuzong Road'), x: 7560, z: -2320 },
  { n: tr('潭美', 'Tanmei'), x: 8780, z: -1880 },
  { n: tr('文德', 'Wende'), x: 8260, z: -4150 },
  { n: tr('內湖路', 'Neihu Road'), x: 9200, z: -4700 },
  { n: tr('大湖', 'Dahu'), x: 10020, z: -4730 },
  { n: tr('葫洲', 'Huzhou'), x: 10530, z: -3500 },
  { n: tr('東湖', 'Donghu'), x: 10950, z: -2920 },
  { n: tr('內溝', 'Neigou'), x: 11100, z: -4860 },
  { n: tr('碧山', 'Bishan'), x: 8570, z: -6300 },
);
/** v24.37 the areas of 文山, 南港 and 北投 begin here (the land of a district goes to the areas added with it: areaSet) */
const NSEC36 = SECTORS.length;
SECTORS.push(
  // v24.37 文山區
  { n: tr('景美', 'Jingmei'), x: 3800, z: 5300 },
  { n: tr('萬隆', 'Wanlong'), x: 3650, z: 4300 },
  { n: tr('興隆路', 'Xinglong Road'), x: 4700, z: 4550 },
  { n: tr('辛亥', 'Xinhai'), x: 5450, z: 3950 },
  { n: tr('萬芳', 'Wanfang'), x: 5900, z: 4650 },
  { n: tr('木柵', 'Muzha'), x: 7000, z: 4900 },
  { n: tr('動物園', 'Zoo'), x: 7800, z: 4800 },
  { n: tr('政大', 'Chengchi University'), x: 7400, z: 5950 },
  { n: tr('木新路', 'Muxin Road'), x: 5850, z: 6600 },
  { n: tr('指南', 'Zhinan'), x: 8450, z: 6750 },
  { n: tr('老泉', 'Laoquan'), x: 6250, z: 7600 },
  { n: tr('貓空', 'Maokong'), x: 8500, z: 8000 },
  // v24.37 南港區
  { n: tr('後山埤', 'Houshanpi'), x: 8050, z: -420 },
  { n: tr('昆陽', 'Kunyang'), x: 9100, z: -1050 },
  { n: tr('南港車站', 'Nangang Station'), x: 10500, z: -1250 },
  { n: tr('展覽館', 'Exhibition Hall'), x: 11500, z: -1500 },
  { n: tr('軟體園區', 'Software Park'), x: 11400, z: -2100 },
  { n: tr('中研院', 'Academia Sinica'), x: 11300, z: -200 },
  { n: tr('舊莊', 'Jiuzhuang'), x: 12000, z: 350 },
  { n: tr('茶山', 'Tea Hills'), x: 13400, z: 1550 },
  { n: tr('大坑', 'Dakeng'), x: 14500, z: 1800 },
  // v24.37 北投區
  { n: tr('洲美', 'Zhoumei'), x: 200, z: -6400 },
  { n: tr('明德', 'Mingde'), x: 1600, z: -7600 },
  { n: tr('石牌', 'Shipai'), x: 1250, z: -8150 },
  { n: tr('榮總', 'Veterans Hospital'), x: 1750, z: -8750 },
  { n: tr('唭哩岸', 'Qilian'), x: 300, z: -8850 },
  { n: tr('奇岩', 'Qiyan'), x: -200, z: -9350 },
  { n: tr('北投市場', 'Beitou Market'), x: -500, z: -10000 },
  { n: tr('新北投', 'Xinbeitou'), x: 50, z: -10600 },
  { n: tr('復興崗', 'Fuxinggang'), x: -1750, z: -10650 },
  { n: tr('忠義', 'Zhongyi'), x: -3000, z: -9950 },
  { n: tr('關渡', 'Guandu'), x: -3600, z: -9350 },
  { n: tr('關渡平原', 'Guandu Plain'), x: -2000, z: -8300 },
  { n: tr('行義路', 'Xingyi Road'), x: 2400, z: -10600 },
  { n: tr('十八份', 'Shibafen'), x: 700, z: -11600 },
  { n: tr('陽明公園', 'Yangming Park'), x: 4050, z: -12700 },
  { n: tr('竹子湖', 'Zhuzihu'), x: 3750, z: -14900 },
  { n: tr('大屯山', 'Mount Datun'), x: 2200, z: -14000 },
);
const sectorNames = SECTORS.map(s => s.n);
/** v24.33 the boundaries of the districts added to 萬華 (set once the district index is in) */
let extRings: V2[][] = [];
let extBox = [0, 0, 0, 0];
/** v24.36 the box of each of them (士林's ring alone is a thousand points: it is walked only for a point in its box) */
let extBoxes: number[][] = [];
/** v24.37 the ring of 文山區 in the boundary: from it on, the districts of v24.37 */
let ring37 = Infinity;
/** v24.37 the ring of the district a point is in (1 is 中正區; 萬華 is 0 and not in extRings), -1 in none or in the core */
const extraRing = (x: number, z: number) => {
  if (!extRings.length || x <= extBox[0] || x >= extBox[2] || z <= extBox[1] || z >= extBox[3] || inCore(x, z))
    return -1;
  for (let i = 0; i < extRings.length; i++) {
    const b = extBoxes[i];
    if (x > b[0] && x < b[2] && z > b[1] && z < b[3] && pip([x, z], extRings[i])) return i + 1;
  }
  return -1;
};
/**
 * v24.37 the set of areas a point belongs to: 0 the campaign's (萬華, the core, and anywhere off the districts), 1 those of
 * the districts of v24.33 – v24.36, 2 those of 文山, 南港 and 北投. The areas added with a district take that district's
 * land only: searched among all the others, the anchors of v24.37 took a hundred tiles of 士林, 大安, 信義 and 內湖 from
 * the areas they had been part of, and a street taken back in an old save was occupied again.
 */
const areaSet = (x: number, z: number) => {
  const r = extraRing(x, z);
  return r < 0 ? 0 : r < ring37 ? 1 : 2;
};
/** the first and the last + 1 of the areas of each set */
const setRange = (k: number) => (k === 0 ? [0, NSEC] : k === 1 ? [NSEC, NSEC36] : [NSEC36, SECTORS.length]);
/** the area a point belongs to: the nearest anchor of its set */
const sectorOf = (x: number, z: number) => {
  let bi = 0,
    bd = 1e18;
  const [i0, i1] = setRange(areaSet(x, z));
  for (let i = i0; i < i1; i++) {
    const d = (SECTORS[i].x - x) ** 2 + (SECTORS[i].z - z) ** 2;
    if (d < bd) ((bd = d), (bi = i));
  }
  return bi;
};
/** how many of the campaign's areas are taken back */
const libN = () => {
  let n = 0;
  for (const i of liberated) if (i < NSEC) n++;
  return n;
};
const SECTOR_LABEL = (i: number) => sectorNames[i] ?? tr('第', 'Sector ') + (i + 1) + tr('區', '');
const outerSector = (i: number) => !inCore(SECTORS[i].x, SECTORS[i].z);
/** v24.35 the name of an area as the street sign gives it: "…區" / "… district", once (東區, 信義計畫區 and 民生社區 end
 * in the word already, and were shown as 東區區) */
const areaLabel = (i: number) => {
  const n = SECTOR_LABEL(i);
  return getLanguage() === 'en' ? (/district$/i.test(n) ? n : n + ' district') : /區$/.test(n) ? n : n + '區';
};

// ---------- build map ----------
function shopType(s: string, n: string) {
  if (/convenience|supermarket/.test(s)) return 'store';
  if (/pharmacy|chemist/.test(s)) return 'pharmacy';
  if (/police/.test(s)) return 'police';
  const r = rnd();
  return r < 0.06 ? 'store' : r < 0.1 ? 'pharmacy' : r < 0.115 ? 'police' : 'home';
}
function setSign(b: Bld, k: string) {
  let tex = signTex[k];
  if (!tex) {
    const [t, bg, fg] = b2sign[k];
    tex =
      extraSign[k] ||
      (extraSign[k] = canvasTex(256, 64, c => {
        c.fillStyle = bg;
        c.fillRect(0, 0, 256, 64);
        c.fillStyle = fg;
        c.font = 'bold 38px sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(t, 128, 34);
      }));
  }
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: k === 'betel' ? 1.2 : 0.4,
    side: THREE.DoubleSide,
  });
  if (b.sign) b.sign.material = mat;
  else if (b.door) {
    const d = b.door;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.9), mat);
    const ux = d.c[0] - d.a[0],
      uz = d.c[1] - d.a[1];
    const L = Math.hypot(ux, uz);
    let nx = -uz / L,
      nz = ux / L;
    if (pip([d.p[0] + nx * 0.6, d.p[1] + nz * 0.6], b.pts)) {
      nx = -nx;
      nz = -nz;
    }
    m.position.set(d.p[0] + nx * 0.2, 3.0, d.p[1] + nz * 0.2);
    m.lookAt(d.p[0] + nx * 5, 3.0, d.p[1] + nz * 5);
    b.group.add(m);
    b.sign = m;
  }
}
function dropGun(c: Cont, p: THREE.Vector3, it: Record<string, number>) {
  const g = Object.keys(it).find(k => ITEMS[k].kind === 'gun') || Object.keys(it).find(k => ITEMS[k].mag);
  if (!g) return;
  const L = ITEMS[g].kind === 'gun' ? (g === 'qsz92' ? 0.45 : g === 'qjy88' ? 1.5 : 1.15) : 0.5;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(L * 1.7, L * 1.7), iconMat(g));
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = Math.random() * 6.28;
  m.position.set(p.x + 0.7, 0.04, p.z + 0.3);
  scene.add(m);
  (c as any).gunMesh = m;
}
// ---------- FPV kamikaze drones + PLA recon drones ----------
let fpv: FPV | null = null,
  recon: Recon | null = null;
// v22.9 artillery: realistic radii (old: 7 m linear, ±7 m spread, no telegraph, soldiers unhurt)
const SHELL = { core: 6, wound: 18, spread: 4.5, lead: 6, gap: 1.3, n: 4, coreDmg: 85, woundDmg: 50 };
const shells: {
  t: number;
  p: V2;
  w?: ReturnType<BlastFX['warn']>;
  wh?: boolean;
  /** v24.21 what is coming down (default: the old artillery shell) */
  k?: WarWeapon;
}[] = [];
const blastFx = new BlastFX(scene, SET.quality, {
  wind: () => (raining() ? [2.2, 0.9] : [0.9, 0.35]),
});
setBoomFx((p, big) => {
  // upstairs you are on another part of the map: hear it from where you really stand (v24.38, it was the foot of the
  // stairs). Down in a station a blast in the street is heard from the exit, through the ground
  // (a blast in the space where the floors are built, the player's own grenade up there, from where they are in it)
  const above = inMetro(player.pos.z) && !inMetro(p.z);
  const q: V2 = above ? streetPos() : UP.isUp(p.x) ? [player.pos.x, player.pos.z] : nearPos();
  const d = Math.hypot(q[0] - p.x, q[1] - p.z);
  blastFx.explode(p, big);
  blastFx.kick(d, big);
  AU.shellBoom(d, upIn() || indoorAt(player.pos.x, player.pos.z) || above, big);
});
/** shell damage factor at distance d: full lethal core, then quadratic falloff to the wounding radius */
function shellDmg(d: number) {
  if (d < SHELL.core) return SHELL.coreDmg * (1 - 0.4 * (d / SHELL.core));
  if (d < SHELL.wound) return SHELL.woundDmg * ((SHELL.wound - d) / (SHELL.wound - SHELL.core)) ** 2;
  return 0;
}
let lastBlast: unknown = null;
function blast(p: THREE.Vector3, fromAbove: boolean, by?: HitBy) {
  lastBlast = { x: p.x, y: p.y, z: p.z, fromAbove };
  boom(scene, p, 1);
  noise(p.x, p.z, 45);
  // (v24.41 a JSDF bomb: theirs, and the wounded look for where it fell, not for the player)
  for (const s of sols)
    if (s.state !== 'dead' && Math.hypot(s.pos.x - p.x, s.pos.z - p.z) < 6) damageSol(s, 220, !by, by);
  if (armor) armor.hit(p.x, p.z, fromAbove ? 160 : 55, true);
  // (v24.38 upstairs from where the player really stands, and how far above or below it: an FPV flown from a roof
  // that crashes on it next to them; a bomb in the street under the roof does not reach them)
  const dy = up && REAL_UP ? realY() + 1 - p.y : 0;
  const dp = Math.hypot(realX() - p.x, realZ() - p.z, dy);
  if (dp < 6) {
    player.hp -= 45 * (1 - dp / 6);
    player.rig.hurtT = 0.35;
  }
  if (mates.length) matesBlast([p.x, p.z], 6, d => 45 * (1 - d / 6), { up: { y: p.y } }); // v24.41
}
const fpvP = new THREE.Vector3();
async function launchFPV() {
  const { FPV } = await import('../systems/fpv');
  fpv =
    fpv ||
    new FPV({
      scene,
      renderer,
      player: () => skyPos(fpvP),
      mobile: MOBILE,
      surf: (x, z) => bldAt(x, z)?.h ?? 0,
      wind: () => (raining() ? 2.2 : 0.8),
      blocked: (x, z, y) => {
        const b = bldAt(x, z);
        if (b && y < b.h + 0.5) return true;
        return !!armor && armor.list.some(a => Math.hypot(a.g.position.x - x, a.g.position.z - z) < 2.6 && y < 3.2);
      },
      los: (a, b) => los(a, b),
      jammers: () =>
        checkpoints.filter((_, i) => i % 2 === 0 && !liberated.has(sectorOf(checkpoints[i][0], checkpoints[i][1]))),
      explode: blast,
      log,
    });
  if (district.t101 && !fpv.pre)
    fpv.pre = (r, cam) => district.t101!.drawFar(r, cam, (scene.fog as THREE.Fog).color, WX.amt);
  if (!MOBILE) renderer.domElement.requestPointerLock?.();
  fpv.launch(why => {
    if (document.pointerLockElement) document.exitPointerLock();
    log('📡 ' + why, '#9cf');
  });
}
function setupRecon(c: V2) {
  const cs: V2[] = checkpoints.slice(0, 2).map(q => [q[0], q[1]] as V2);
  while (cs.length < 2) cs.push([c[0] + 60 * (cs.length ? 1 : -1), c[1] + 40]);
  const reconP = new THREE.Vector3();
  recon = new Recon(
    scene,
    {
      player: () => skyPos(reconP),
      log,
      hidden: () => {
        const P = player.pos;
        return (
          inMetro(P.z) || // (v24.38 down in a station nothing in the sky sees you)
          indoorAt(P.x, P.z) ||
          postShade(P.x, P.z) || // (v24.46 near 101 once its radar is down)
          [
            [1.6, 0],
            [-1.6, 0],
            [0, 1.6],
            [0, -1.6],
          ].some(([dx, dz]) => bldAt(P.x + dx, P.z + dz))
        );
      },
      muted: () => inMetro(player.pos.z), // (v24.38 it circles over the station's exit then)
      // v24.42 a teammate in the open under it is reported as the player would be
      others: () => matesOut().map(o => ({ p: [o.p.x, o.p.z] as V2, hidden: o.hidden || postShade(o.p.x, o.p.z) })),
      spotTime: () => (isNight() ? 1.5 : 2.5),
      spotCd: () => (isNight() ? 40 : 70),
      spotted: (p, you = true) => {
        radio(p, null, tr('無人機回報目標位置', 'Drone reporting target position'));
        log(
          you
            ? tr(
                '⚠ 解放軍偵察無人機發現你！砲擊與巡邏隊正趕來——快躲進騎樓或室內！',
                '⚠ A PLA recon drone spotted you! Artillery and patrols are on their way—get under an arcade or indoors!',
              )
            : tr(
                '⚠ 解放軍偵察無人機發現你的隊友！砲擊與巡邏隊正往那裡去——快帶他們躲進騎樓或室內！',
                '⚠ A PLA recon drone spotted your companion! Artillery and patrols are heading there. Get them under an arcade or indoors!',
              ),
          '#f66',
        );
        slowDown(tr('被無人機發現', 'Spotted by a drone'));
        for (let i = 0; i < SHELL.n; i++) {
          const a = Math.random() * 6.28,
            r = SHELL.spread * Math.sqrt(Math.random());
          const q: V2 = [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r];
          shells.push({ t: SHELL.lead + i * SHELL.gap, p: q, w: blastFx.warn(q[0], q[1], SHELL.core, SHELL.wound) });
        }
        sols
          .filter(s => s.state !== 'dead' && !s.post)
          .sort((a, b) => Math.hypot(a.pos.x - p[0], a.pos.z - p[1]) - Math.hypot(b.pos.x - p[0], b.pos.z - p[1]))
          .slice(0, 3)
          .forEach(s => {
            s.state = 'investigate';
            s.target = p;
            s.timer = 300;
          });
      },
    },
    cs,
  );
}
function updateShells(dt: number) {
  for (let i = shells.length - 1; i >= 0; i--) {
    const s = shells[i];
    s.t -= dt;
    if (!s.wh && s.t < 1.6) {
      s.wh = true;
      const np = nearPos();
      AU.whistle(Math.hypot(np[0] - s.p[0], np[1] - s.p[1]), Math.max(0.3, s.t));
    }
    if (s.t > 0) continue;
    shells.splice(i, 1);
    blastFx.unwarn(s.w);
    const p = new THREE.Vector3(s.p[0], 0.5, s.p[1]);
    const W = s.k;
    boom(scene, p, W ? W.big : 1.4);
    noise(p.x, p.z, W ? W.wound * 2 : 60, !!W);
    if (W) warImpact(W, s.p);
    const dmgAt = (d: number) => (W ? weaponDmg(W, d) : shellDmg(d));
    const wound = W ? W.wound : SHELL.wound,
      core = W ? W.core : SHELL.core;
    for (const o of sols) {
      if (o.state === 'dead') continue;
      const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z);
      if (d < wound) damageSol(o, d < core ? 300 : dmgAt(d) * 1.5, true);
    }
    // v24.41 the teammates, by the player's rule here (wherever the player is: they may be in the street above)
    if (mates.length)
      matesBlast(s.p, wound, d => dmgAt(d), {
        indoor: d => (W ? (d < core ? 0.6 : 0.25) : 0.15),
        cover: 0.5,
        bleed: true,
      });
    // v24.38 down in a station the shells fall in the street above: nothing reaches you
    if (inMetro(player.pos.z)) continue;
    // on an upper floor or a roof, from where you really stand in that building (v24.38: the drones and helicopters
    // aim there now; it was the foot of the stairs, 20 m off on a big roof)
    const mp = nearPos();
    const dp = Math.hypot(mp[0] - p.x, mp[1] - p.z);
    if (W) blastFx.kick(dp, W.big);
    let dmg = dmgAt(dp);
    if (dmg <= 0) continue;
    // indoors the walls stop almost all fragments; low walls / arcade pillars (cover) halve them
    // (a missile is another matter: close in, the blast comes through the walls)
    if (up || indoorAt(player.pos.x, player.pos.z)) dmg *= W ? (dp < core ? 0.6 : 0.25) : 0.15;
    else if (findCover(player.pos.x, player.pos.z, 1.4)) dmg *= 0.5;
    lastShellHit = Math.round(dmg);
    player.hp -= dmg;
    player.rig.hurtT = 0.4;
    if (dmg > 15 && !player.bleed) {
      player.bleed = true;
      log(tr('被砲彈破片擊中，流血了！', 'Shell fragments hit you. You are bleeding!'), '#f66');
    }
  }
}
let lastShellHit = 0;
// ---------- v24.24 helicopters ----------
let heli: HeliPatrols | null = null;
const flyingNow = () => !!drive.cur?.s.air && (drive.cur.alt ?? 0) > 2;
let camLift = 0,
  rotorT = 0;
const heliStat = { wrecks: 0 };
/** a wide road long enough to fly along, or an empty lot big enough to land on */
function setupHeli() {
  const len = (r: { p: V2[] }) =>
    r.p.reduce((a, q, i) => (i ? a + Math.hypot(q[0] - r.p[i - 1][0], q[1] - r.p[i - 1][1]) : 0), 0);
  const routes = roads.filter(r => /^(primary|secondary|trunk)/.test(r.t) && len(r) > 90).map(r => r.p);
  const heliP = new THREE.Vector3();
  heli = new HeliPatrols({
    scene,
    player: () => skyPos(heliP),
    hidden: () => !flyingNow() && (upIn() || heliCover()),
    night: () => isNight(),
    routes: () => routes,
    roofAt,
    log,
    alert: (x, z) => {
      noise(x, z, 60, true);
      radio([x, z], null, tr('直升機回報目標位置', 'A helicopter is reporting a target'));
    },
    hurt: n => {
      player.hp -= n;
      player.rig.hurtT = 0.3;
      if (n > 9 && !player.bleed && Math.random() < 0.3) {
        player.bleed = true;
        log(tr('被機槍打中，流血了！', 'A round from above hits you. You are bleeding!'), '#f66');
      }
    },
    gun: dist => AU.gunshot('mg', dist, upIn() || indoorAt(player.pos.x, player.pos.z) || inMetro(player.pos.z)),
    // (v24.38 they fly over the station's exit now: not heard down in it)
    rotor: dist => {
      if (!inMetro(player.pos.z)) AU.rotor(dist, 1.2);
    },
    salvo: (x, z) => warBarrage(2, [x, z]),
    // v24.42 a teammate in the open: spotted, circled and fired on as the player would be
    others: () =>
      matesOut().map(o => ({
        id: o.id,
        name: o.name,
        p: o.p,
        hidden: o.hidden,
        hurt: (n: number) => mateShot(o.m, n, n > 9 ? 0.3 : 0),
      })),
    smoke: (x, y, z, fire) => {
      blastFx.smoke.spawn({ k: 2, x, y, z, vy: 1, life: 2.6, s0: 1.2, s1: 3.6, a0: 0.5 });
      if (fire) blastFx.fire.spawn({ k: 0, x, y, z, vy: 0.5, life: 0.5, s0: 1.2, s1: 2.2, a0: 0.9 });
    },
    crash: heliCrash,
  });
}
/** indoors, or close under a wall, where nobody up there can see you */
function heliCover() {
  const P = player.pos;
  return (
    inMetro(P.z) || // (v24.38 down in a station)
    indoorAt(P.x, P.z) ||
    [
      [1.6, 0],
      [-1.6, 0],
      [0, 1.6],
      [0, -1.6],
    ].some(([dx, dz]) => bldAt(P.x + dx, P.z + dz))
  );
}
function roofAt(x: number, z: number) {
  return Math.max(bldAt(x, z)?.h ?? 0, district.enterAt(x, z)?.h ?? 0);
}
function heliCrash(x: number, z: number, kind: HeliKind) {
  const p = new THREE.Vector3(x, 0.5, z);
  boom(scene, p, 2.4);
  noise(x, z, 90);
  for (const s of sols) {
    if (s.state === 'dead') continue;
    const d = Math.hypot(s.pos.x - x, s.pos.z - z);
    if (d < 14) damageSol(s, 240 * (1 - d / 18), true);
  }
  const mp = nearPos();
  const dp = Math.hypot(mp[0] - x, mp[1] - z);
  if (dp < 14) {
    player.hp -= 60 * (1 - dp / 14);
    player.rig.hurtT = 0.4;
  }
  if (mates.length) matesBlast([x, z], 14, d => 60 * (1 - d / 14)); // v24.41
  warFires.push({ x, z, r: 3, t: 60 });
  if (warFires.length > 5) warFires.shift();
  // what is left: burnt out, on its side, with whatever was on board
  const w = makeHeli(kind);
  w.g.position.set(x, 0.35, z);
  w.g.rotation.set(0.12, Math.random() * 6.28, 0.5);
  w.g.traverse(o => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.material = heliBurnt;
      m.castShadow = true;
    }
  });
  w.blur.visible = false;
  scene.add(w.g);
  heliStat.wrecks++;
  player.kills++;
  const items = rollLoot('armory', Math.random);
  const c = makeCont('hw' + heliStat.wrecks, [x + 3, z], 'crate', undefined, items);
  c.label = tr('墜毀直升機的殘骸', 'Wreck of a downed helicopter');
  log(
    getLanguage() === 'en'
      ? `💥 The ${HELI_NAME[kind]} has come down! Search the wreck if you dare.`
      : `💥 ${HELI_NAME[kind]}墜毀了！敢的話去翻翻殘骸。`,
    '#ffd76a',
  );
}
const heliBurnt = new THREE.MeshStandardMaterial({ color: 0x17140f, roughness: 1 });
heliBurnt.userData.noOcc = true;
/** an empty lot well away from the start, big enough for the rotor; failing that, the middle of a wide road */
function heliSpots(c: V2) {
  const free = (x: number, z: number, r: number) => {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283;
      if (bldAt(x + Math.cos(a) * r, z + Math.sin(a) * r) || onLandmark(x + Math.cos(a) * r, z + Math.sin(a) * r))
        return false;
    }
    return !bldAt(x, z) && !onLandmark(x, z);
  };
  const lots: { x: number; z: number; d: number; off: number }[] = [];
  for (let x = c[0] - 480; x <= c[0] + 480; x += 12)
    for (let z = c[1] - 480; z <= c[1] + 480; z += 12) {
      const d = Math.hypot(x - c[0], z - c[1]);
      // (the roles start up to a hundred metres or so from this point)
      if (d < 300 || d > 480 || !free(x, z, 9) || !free(x, z, 5)) continue;
      lots.push({ x, z, d, off: roadDist(x, z) });
    }
  // off the road if it can be, and not all in one place
  lots.sort((a, b) => b.off - a.off);
  const out: { x: number; z: number }[] = [];
  for (const q of lots) {
    if (out.every(o => Math.hypot(o.x - q.x, o.z - q.z) > 220)) out.push(q);
    if (out.length === 2) break;
  }
  return out;
}
function spawnAbandonedHeli(c: V2) {
  let sd = 90210;
  const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (const q of heliSpots(c)) {
    const v = drive.spawn('uh60', q.x, q.z, r() * 6.28, r);
    heliLots.push({ v, seen: false });
  }
}
const heliLots: { v: NonNullable<typeof drive.cur>; seen: boolean; moved?: boolean }[] = [];
/** word of them gets around when you come near; and only then are the outer blocks loaded, so that is when it gets a place */
function heliLotsTick() {
  for (const q of heliLots) {
    if (q.seen) continue;
    const d = Math.hypot(q.v.pos.x - player.pos.x, q.v.pos.z - player.pos.z);
    if (d > 200) continue;
    if (drive.cur !== q.v && !q.moved) {
      // a real clearing if there is one nearby, or at least room for the rotor
      const clear = (x: number, z: number, R: number) => {
        if (roofAt(x, z) > 0 || !walkable(x, z)) return false;
        for (const k of [0.55, 1])
          for (let i = 0; i < 12; i++)
            if (roofAt(x + Math.cos(i * 0.5236) * R * k, z + Math.sin(i * 0.5236) * R * k) > 0) return false;
        return true;
      };
      const { x, z } = q.v.pos;
      if (!clear(x, z, 16))
        search: for (const R of [16, 11, 8.5])
          for (let r = 4; r < 110; r += 4)
            for (let i = 0; i < r; i++) {
              const a = (i / r) * 6.283;
              if (clear(x + Math.cos(a) * r, z + Math.sin(a) * r, R)) {
                q.v.pos.x = x + Math.cos(a) * r;
                q.v.pos.z = z + Math.sin(a) * r;
                break search;
              }
            }
      // settled for good once it has been seen close to
      if (d < 90) q.moved = true;
    }
    if (d > 70) continue;
    q.seen = true;
    gmap?.intel('heli' + q.v.id, q.v.pos.x, q.v.pos.z, 'sup', tr('棄置的黑鷹直升機', 'Abandoned Black Hawk'));
    log(tr('前面的空地上停著一架沒人的黑鷹直升機。', 'An empty Black Hawk stands on the lot ahead.'), '#9f9');
  }
}
// ---------- v24.22 fighting from captured armour: the turret follows the mouse, a shot goes to the first thing it meets ----------
const avStat = { shots: 0, kills: 0, hullHits: 0, airHits: 0 };
let avHpAt = 100;
const avTracer = new THREE.LineSegments(
  new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)),
  new THREE.LineBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.95 }),
);
avTracer.frustumCulled = false;
avTracer.visible = false;
let avTracerT = 0;
function avControl(v: NonNullable<typeof drive.cur>, dt: number) {
  const gun = v.gun!;
  if (!avTracer.parent) scene.add(avTracer);
  if (avTracerT > 0 && (avTracerT -= dt) <= 0) avTracer.visible = false;
  const can = avTick(gun, dt);
  // the turret traverses at its own speed towards the mouse (or the nearest foe on a phone)
  ray.setFromCamera(mouse, camera);
  ray.ray.intersectPlane(plane, aimPt);
  // v24.24 a helicopter under the cursor is what you are aiming at
  let hc = heli?.pick(ray.ray) ?? null;
  if (MB.fire) {
    const e = nearestFoe(60);
    if (e) aimPt.set(e.pos.x, 0, e.pos.z);
    else hc = heli?.nearestTo(v.pos.x, v.pos.z, 60) ?? null;
  }
  if (hc) aimPt.set(hc.g.position.x, 0, hc.g.position.z);
  const want = Math.atan2(aimPt.x - v.pos.x, aimPt.z - v.pos.z);
  const L = AV_LOADOUT[v.kind as keyof typeof AV_LOADOUT];
  const tur = v.tur!;
  const rel = want - v.hd;
  const dr = Math.atan2(Math.sin(rel - tur.rotation.y), Math.cos(rel - tur.rotation.y));
  tur.rotation.y += Math.sign(dr) * Math.min(Math.abs(dr), L.traverse * dt);
  // a shot goes out along the barrel, not to the mouse: aim first, then fire
  if ((clicking || MB.fire) && !panelOpen && can) {
    const w = avFire(gun);
    avStat.shots++;
    const yaw = v.hd + tur.rotation.y;
    const ux = Math.sin(yaw),
      uz = Math.cos(yaw);
    const flying = !!v.s.air && (v.alt ?? 0) > 2;
    const o: V2 = v.s.air ? [v.pos.x, v.pos.z] : [v.pos.x + ux * (v.s.L * 0.5), v.pos.z + uz * (v.s.L * 0.5)];
    const muzzleY = flying ? v.alt! + 1.4 : 1.9;
    if (hc) {
      // up, along the barrel's bearing: it has to be pointing the right way
      const dh = Math.atan2(hc.g.position.x - o[0], hc.g.position.z - o[1]) - yaw;
      const off = Math.abs(Math.atan2(Math.sin(dh), Math.cos(dh)));
      if (off < 0.14 && Math.hypot(hc.g.position.x - o[0], hc.g.position.z - o[1]) < w.range) {
        heli!.hit(hc, w.air);
        avStat.airHits++;
        const a = avTracer.geometry.attributes.position as THREE.BufferAttribute;
        a.setXYZ(0, o[0], muzzleY, o[1]);
        a.setXYZ(1, hc.g.position.x, hc.g.position.y, hc.g.position.z);
        a.needsUpdate = true;
        avTracer.visible = true;
        avTracerT = 0.09;
        AU.gunshot(w.sound, 0, false);
        noise(v.pos.x, v.pos.z, w.noise, true);
        return;
      }
    }
    // walls and cover stop it first (the muzzle is at 1.9 m, so it clears a parked car close by; from the air they do not)
    let reach = flying ? w.range : w.range * shotRay(o, [o[0] + ux * w.range, o[1] + uz * w.range], 1.9, 1.2, 1.5);
    let target: Sol | null = null;
    for (const s of sols) {
      if (s.state === 'dead' || !s.mesh.visible) continue;
      const dx = s.pos.x - o[0],
        dz = s.pos.z - o[1];
      const along = dx * ux + dz * uz;
      if (along < 0 || along > reach) continue;
      if (Math.abs(dx * uz - dz * ux) < 0.75) ((reach = along), (target = s));
    }
    // and a hull in the way takes the round
    let hull = false;
    for (const a of armor?.list ?? []) {
      if (a.dead) continue;
      const dx = a.g.position.x - o[0],
        dz = a.g.position.z - o[1];
      const along = dx * ux + dz * uz;
      if (along < 0 || along > reach) continue;
      if (Math.abs(dx * uz - dz * ux) < 2.2) ((reach = along), (target = null), (hull = true));
    }
    const end = new THREE.Vector3(o[0] + ux * reach, 0.8, o[1] + uz * reach);
    if (target) {
      damageSol(target, w.dmg, false);
      if (target.state === 'dead') avStat.kills++;
    }
    if (hull && w.antiArmor) {
      avStat.hullHits++;
      armor!.hit(end.x, end.z, w.antiArmor, true);
    }
    if (w.splash) {
      if (w.splash > 4 || avStat.shots % 3 === 0) boom(scene, end, w.splash > 4 ? 2.2 : 0.5);
      for (const s of sols) {
        if (s === target || s.state === 'dead') continue;
        const d = Math.hypot(s.pos.x - end.x, s.pos.z - end.z);
        // from just in front of where it burst: a wall it hit shelters whoever is behind it
        if (d < w.splash && blastReach([end.x - ux * 0.3, end.z - uz * 0.3], [s.pos.x, s.pos.z]))
          damageSol(s, w.dmg * 0.5 * (1 - d / w.splash), false);
      }
    }
    // tracer
    const a = avTracer.geometry.attributes.position as THREE.BufferAttribute;
    a.setXYZ(0, o[0], muzzleY, o[1]);
    a.setXYZ(1, end.x, end.y, end.z);
    a.needsUpdate = true;
    avTracer.visible = true;
    avTracerT = 0.09;
    AU.gunshot(w.sound, 0, false);
    noise(v.pos.x, v.pos.z, w.noise, true);
  }
}
/** v24.22 inside armour only one tenth of what would have hit you gets through; no bleeding */
function avArmorShield() {
  if (!drive.cur?.gun) {
    avHpAt = player.hp;
    return;
  }
  if (player.hp < avHpAt) player.hp = avHpAt - (avHpAt - player.hp) * 0.1;
  player.bleed = false;
  avHpAt = player.hp;
}
// ---------- v24.21 the war gets worse: distant gunfire, shelling, and now and then a rocket or a missile ----------
// Radii and damage are rough game values scaled from public figures for warhead weight and tuned for play. Not a simulation.
type WarWeapon = {
  id: string;
  name: string;
  core: number;
  wound: number;
  coreDmg: number;
  woundDmg: number;
  big: number;
  lead: number;
};
const WAR: Record<'mortar' | 'rocket' | 'srbm' | 'cruise', WarWeapon> = {
  mortar: {
    id: 'mortar',
    name: tr('迫擊砲彈', 'Mortar round'),
    core: 6,
    wound: 18,
    coreDmg: 85,
    woundDmg: 50,
    big: 1.4,
    lead: 5,
  },
  rocket: {
    id: 'rocket',
    name: tr('遠程火箭彈', 'Long-range rocket'),
    core: 16,
    wound: 45,
    coreDmg: 190,
    woundDmg: 70,
    big: 2.6,
    lead: 8,
  },
  srbm: {
    id: 'srbm',
    name: tr('短程彈道飛彈', 'Short-range ballistic missile'),
    core: 24,
    wound: 70,
    coreDmg: 240,
    woundDmg: 80,
    big: 4,
    lead: 10,
  },
  cruise: {
    id: 'cruise',
    name: tr('巡弋飛彈', 'Cruise missile'),
    core: 22,
    wound: 62,
    coreDmg: 230,
    woundDmg: 75,
    big: 3.6,
    lead: 9,
  },
};
const weaponDmg = (W: WarWeapon, d: number) =>
  d < W.core
    ? W.coreDmg * (1 - 0.4 * (d / W.core))
    : d < W.wound
      ? W.woundDmg * ((W.wound - d) / (W.wound - W.core))
      : 0;
const warStat = { level: 0, gunfire: 0, shells: 0, rockets: 0, missiles: 0, craters: 0 };
/** the level at which shells start to fall: about the evening of the first day */
const WAR_START = 0.1;
let warGunT = 18,
  warShellT = 160,
  warBigT = 420,
  warFireT = 0;
/** 0 at the landing, 1 about a week in; a counter-offensive makes it hotter */
const warLevel = () => clamp((gameMin / 1440 - 0.25) / 6 + liberated.size * 0.015, 0, 1);
const warFires: { x: number; z: number; r: number; t: number }[] = [];
/** where to bring it down: a ring around the player */
function warSpot(minD: number, maxD: number): V2 {
  // (v24.38 down in a station: around its street exit; the interior is off the map, and the shells fell in it)
  const P = streetPos();
  const a = Math.random() * Math.PI * 2,
    d = minD + Math.random() * (maxD - minD);
  return [P[0] + Math.cos(a) * d, P[1] + Math.sin(a) * d];
}
function warBarrage(n: number, p: V2) {
  warStat.shells += n;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283,
      r = 3 + Math.random() * 16;
    const q: V2 = [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r];
    shells.push({
      t: WAR.mortar.lead + i * (0.9 + Math.random() * 1.2),
      p: q,
      k: WAR.mortar,
      w: blastFx.warn(q[0], q[1], WAR.mortar.core, WAR.mortar.wound),
    });
  }
}
function warStrike(W: WarWeapon, p: V2) {
  if (W.id === 'rocket') warStat.rockets++;
  else warStat.missiles++;
  shells.push({ t: W.lead, p, k: W, w: blastFx.warn(p[0], p[1], W.core, W.wound) });
  siren(true, 'alert');
  log(
    getLanguage() === 'en'
      ? `⚠ Air raid warning! ${W.name} incoming. Get indoors or out of the ring!`
      : `⚠ 防空警報！${W.name}來襲，快躲進室內或離開紅圈！`,
    '#f66',
  );
  slowDown(tr('防空警報', 'Air raid warning'));
}
/** what a big warhead leaves behind: a burning crater */
function warImpact(W: WarWeapon, p: V2) {
  if (W.id === 'mortar') return;
  warStat.craters++;
  // a big warhead throws fire and earth above the rooftops
  const col = W.big * 5;
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * 6.283,
      r = Math.random() * W.core * 0.22,
      y = 3 + Math.random() * col;
    blastFx.fire.spawn({
      k: 0,
      x: p[0] + Math.cos(a) * r,
      y,
      z: p[1] + Math.sin(a) * r,
      vy: 3 + Math.random() * 6,
      life: 0.5 + Math.random() * 0.7,
      s0: W.big * 1.1,
      s1: W.big * 2.6,
      a0: 0.85,
    });
    blastFx.smoke.spawn({
      k: 2,
      x: p[0] + Math.cos(a) * r,
      y: y + 2,
      z: p[1] + Math.sin(a) * r,
      vy: 2 + Math.random() * 5,
      age: -0.3 - Math.random() * 0.5,
      life: 6 + Math.random() * 5,
      s0: W.big * 1.2,
      s1: W.big * 4,
      a0: 0.9,
    });
  }
  warFires.push({ x: p[0], z: p[1], r: W.core * 0.35, t: 45 });
  if (warFires.length > 5) warFires.shift();
  // (v24.38 down in a station, from its exit: the war falls in the street above)
  const sp = inMetro(player.pos.z) && !inMetro(p[1]) ? streetPos() : nearPos();
  const d = Math.hypot(sp[0] - p[0], sp[1] - p[1]);
  log(
    getLanguage() === 'en'
      ? `💥 ${W.name} hit about ${Math.round(d)} m from you. The ground shakes and windows blow in.`
      : `💥 ${W.name}落在約 ${Math.round(d)} 公尺外，地面在晃，玻璃全碎了。`,
    '#fa8',
  );
}
function warTick(dt: number) {
  const L = (warStat.level = warLevel());
  // the war in the distance: bursts of small arms, more often as it goes on
  if ((warGunT -= dt) <= 0) {
    warGunT = (40 - 32 * L) * (0.6 + Math.random() * 0.8);
    warStat.gunfire++;
    const dist = 140 + Math.random() * 380;
    const kind = Math.random() < 0.3 ? 'mg' : 'rifle';
    const n = 3 + Math.floor(Math.random() * (5 + 10 * L));
    const indoors = upIn() || indoorAt(player.pos.x, player.pos.z) || inMetro(player.pos.z);
    for (let i = 0; i < n; i++)
      setTimeout(() => AU.gunshot(kind as any, dist, indoors), i * (kind === 'mg' ? 90 : 170 + Math.random() * 240));
  }
  // burning craters
  if (warFires.length && (warFireT -= dt) <= 0) {
    warFireT = 0.28;
    for (let i = warFires.length - 1; i >= 0; i--) {
      const f = warFires[i];
      f.t -= 0.28;
      if (f.t <= 0) {
        warFires.splice(i, 1);
        continue;
      }
      const a = Math.random() * 6.283,
        r = Math.random() * f.r;
      const x = f.x + Math.cos(a) * r,
        z = f.z + Math.sin(a) * r;
      blastFx.fire.spawn({ k: 0, x, y: 0.5, z, vy: 1.6, life: 0.8, s0: 1.2, s1: 2.2, a0: 0.8 });
      blastFx.smoke.spawn({ k: 2, x, y: 1.2, z, vy: 1.8, life: 4.5, s0: 1.8, s1: 6, a0: 0.42 });
    }
  }
  // nothing falls on the first day, or while you are asleep with nobody on watch
  if (L < WAR_START || player.sleeping) return;
  if ((warShellT -= dt) <= 0) {
    warShellT = (260 - 190 * L) * (0.7 + Math.random() * 0.6);
    warBarrage(2 + Math.floor(Math.random() * (2 + 3 * L)), warSpot(30, 130));
  }
  if (L > 0.3 && (warBigT -= dt) <= 0) {
    warBigT = (900 - 600 * L) * (0.7 + Math.random() * 0.6);
    const r = Math.random();
    const W = r < 0.55 ? WAR.rocket : r < 0.8 ? WAR.cruise : WAR.srbm;
    // inside the wound ring only once the war is at its worst
    warStrike(W, warSpot(W.core + 8 + (1 - L) * 60, 240));
  }
}
// ---------- v24.20 hand grenades: thrown the way you face, a four-second-ish fuse, about 5 m lethal, 15 m wounding ----------
const GREN = { core: 5, wound: 15, fuse: 3.5, range: 13, coreDmg: 95, woundDmg: 42, oldDud: 0.3 };
const grenades: {
  m: THREE.Mesh;
  t: number;
  fly: number;
  flyT: number;
  a: V2;
  b: V2;
  dud: boolean;
  indoorP: boolean;
}[] = [];
let grenadeMat: THREE.Material | null = null;
function playerThrow(k: string) {
  if (!player.inv[k]) return;
  MS.fireAt = performance.now(); // v24.41
  player.inv[k]--;
  if (player.inv[k] <= 0) delete player.inv[k];
  const P = player.pos;
  // it lands where you aim, as far as an arm can throw; it sails over low cover and stops at the first wall
  const ax = aimPt.x - P.x,
    az = aimPt.z - P.z,
    al = Math.hypot(ax, az) || 1;
  const ux = ax / al,
    uz = az / al;
  const want = clamp(al, 4, GREN.range);
  const clear = shotRay([P.x, P.z], [P.x + ux * want, P.z + uz * want], 1.7, 1.7, 0.4);
  const d = clear < 1 ? Math.max(1, want * clear - 0.4) : want;
  grenadeMat ||= new THREE.MeshStandardMaterial({ color: 0x3a4a2e, roughness: 0.6 });
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), grenadeMat);
  m.scale.set(1, 1.25, 1);
  m.castShadow = true;
  scene.add(m);
  grenades.push({
    m,
    t: GREN.fuse,
    fly: 0.25 + d * 0.055,
    flyT: 0,
    a: [P.x, P.z],
    b: [P.x + ux * d, P.z + uz * d],
    dud: k === 'oldgrenade' && Math.random() < GREN.oldDud,
    indoorP: false,
  });
  log(tr('你把手榴彈丟了出去！', 'You throw the grenade!'), '#ffd27a');
  noise(P.x, P.z, 6);
}
/** can a blast reach q from p? A wall stops it, but low cover is blown over and a trunk or a post hides nobody */
function blastReach(p: V2, q: V2) {
  const dx = q[0] - p[0],
    dz = q[1] - p[1],
    L = Math.hypot(dx, dz) || 1;
  const nx = (-dz / L) * 0.8,
    nz = (dx / L) * 0.8;
  return (
    shotRay(p, q, 1.5, 1.5, 0) >= 1 ||
    shotRay(p, [q[0] + nx, q[1] + nz], 1.5, 1.5, 0) >= 1 ||
    shotRay(p, [q[0] - nx, q[1] - nz], 1.5, 1.5, 0) >= 1
  );
}
function grenadeTick(dt: number) {
  for (let i = grenades.length - 1; i >= 0; i--) {
    const g = grenades[i];
    g.t -= dt;
    g.flyT = Math.min(g.fly, g.flyT + dt);
    const f = g.flyT / g.fly;
    g.m.position.set(
      g.a[0] + (g.b[0] - g.a[0]) * f,
      0.12 + 1.5 * 4 * f * (1 - f) + (1 - f) * 1.2,
      g.a[1] + (g.b[1] - g.a[1]) * f,
    );
    if (g.t > 0) continue;
    grenades.splice(i, 1);
    scene.remove(g.m);
    if (g.dud) {
      log(tr('……沒有炸。放了太多年，它啞了。', '...Nothing. After so many years, it is a dud.'), '#ccc');
      continue;
    }
    const p = new THREE.Vector3(g.b[0], 0.4, g.b[1]);
    boom(scene, p, 0.9);
    noise(p.x, p.z, 45);
    for (const o of sols) {
      if (o.state === 'dead') continue;
      const dd = Math.hypot(o.pos.x - p.x, o.pos.z - p.z);
      if (dd < GREN.wound && blastReach([p.x, p.z], [o.pos.x, o.pos.z]))
        damageSol(o, dd < GREN.core ? 240 : GREN.woundDmg * 1.6 * ((GREN.wound - dd) / (GREN.wound - GREN.core)), true);
    }
    // v24.41 the player's own grenade reaches the teammates too
    if (mates.length)
      matesBlast(
        [p.x, p.z],
        GREN.wound,
        d =>
          d < GREN.core
            ? GREN.coreDmg * (1 - 0.4 * (d / GREN.core))
            : GREN.woundDmg * ((GREN.wound - d) / (GREN.wound - GREN.core)),
        { reach: true, bleed: true },
      );
    const dp = Math.hypot(player.pos.x - p.x, player.pos.z - p.z);
    if (dp < GREN.wound && blastReach([p.x, p.z], [player.pos.x, player.pos.z])) {
      const dmg =
        dp < GREN.core
          ? GREN.coreDmg * (1 - 0.4 * (dp / GREN.core))
          : GREN.woundDmg * ((GREN.wound - dp) / (GREN.wound - GREN.core));
      player.hp -= dmg;
      player.rig.hurtT = 0.4;
      if (dmg > 15 && !player.bleed) {
        player.bleed = true;
        log(tr('被破片擊中，流血了！', 'Fragments hit you. You are bleeding!'), '#f66');
      }
    }
  }
}
// ---------- 國軍 (ROC) support: weapons unlock, radio call-in, final counter-offensive ----------
const ROC = { unlocked: false, cd: 0, offensive: false, ended: false, n: 0 };
let roc: RocSystem | null = null;
let mainRoads: { p: V2[]; t: string; n: string }[] = [];
const ROC_PRESETS: Record<string, number>[] = [
  { t91: 1, stanag: 2, a556n: 30, bandage: 2 },
  { t65k2: 1, stanag: 1, a556n: 40, kestrel: 1, r67: 2 },
  { t75saw: 1, a556n: 120, at4: 1 },
  { t93: 1, a762n: 10, t75p: 1, a9: 15 },
];
function fireAT(k: string, d: (typeof ITEMS)[string], dir: THREE.Vector3) {
  const P = player.pos;
  let end = P.clone().addScaledVector(dir, d.range!),
    hitA: any = null;
  // v24.24 at a helicopter under the cursor (on a phone, the nearest one). (v24.38 on an open roof, from where the
  // player really stands and through the camera that draws the city there: the helicopters can see them up there now)
  const onRoof = !!up && REAL_UP && !upIn();
  const Ph = onRoof ? new THREE.Vector3(realX(), realY() + 1.5, realZ()) : P;
  if (onRoof && !MOBILE) ray.setFromCamera(mouse, upCam);
  const hc = heli && (heli.pick(ray.ray) ?? (MOBILE ? heli.nearestTo(Ph.x, Ph.z, d.range!) : null));
  if (hc && Math.hypot(hc.g.position.x - Ph.x, hc.g.position.z - Ph.z) < d.range!) {
    if (onRoof) tracer3(Ph, hc.g.position);
    else tracer(P, hc.g.position);
    boom(scene, hc.g.position.clone(), 1.2);
    const [nx, nz] = onRoof ? mapPos() : [P.x, P.z];
    noise(nx, nz, 50);
    heli!.hit(hc, 100);
    if (k === 'at4') {
      delete player.inv.at4;
      player.equip = '';
      log(tr('AT4 已射出——空筒拋棄', 'AT4 fired—empty tube discarded'), '#ccc');
    }
    return;
  }
  if (armor)
    for (const a of armor.list) {
      if (a.dead) continue;
      const to = a.g.position.clone().sub(P);
      to.y = 0;
      const t = to.dot(dir);
      if (
        t > 0 &&
        t < d.range! &&
        to.clone().sub(dir.clone().multiplyScalar(t)).length() < 2.6 &&
        (k === 'jav' || los([P.x, P.z], [a.g.position.x, a.g.position.z]))
      ) {
        hitA = a;
        end = a.g.position.clone();
        break;
      }
    }
  if (!hitA) {
    for (let t = 2; t < d.range!; t += 1) {
      const q = P.clone().addScaledVector(dir, t);
      if (bldAt(q.x, q.z)) {
        end = q;
        break;
      }
    }
  }
  tracer(P, end);
  const e = end.clone().setY(1.4);
  boom(scene, e, 1.2);
  noise(e.x, e.z, 50);
  if (hitA) armor!.hit(hitA.g.position.x, hitA.g.position.z, d.at!, true);
  for (const s of sols)
    if (s.state !== 'dead' && Math.hypot(s.pos.x - e.x, s.pos.z - e.z) < 4.5) damageSol(s, d.dmg!, true);
  if (k === 'at4') {
    delete player.inv.at4;
    player.equip = '';
    log(tr('AT4 已射出——空筒拋棄', 'AT4 fired—empty tube discarded'), '#ccc');
  } else if (k === 'jav') log(tr('標槍飛彈頂部攻擊！', 'Javelin top attack!'), '#ffd76a');
}
function rocTargets() {
  const T: { x: number; z: number; kind: 'armor' | 'sol' | 'post'; ref: unknown }[] = [];
  if (armor)
    for (const a of armor.list) if (!a.dead) T.push({ x: a.g.position.x, z: a.g.position.z, kind: 'armor', ref: a });
  checkpoints.forEach((c, i) => {
    if (sols.some(s => s.state !== 'dead' && Math.hypot(s.pos.x - c[0], s.pos.z - c[1]) < 15))
      T.push({ x: c[0], z: c[1], kind: 'post', ref: i });
  });
  for (const s of sols) if (s.state !== 'dead') T.push({ x: s.pos.x, z: s.pos.z, kind: 'sol', ref: s });
  return T;
}
function setupRoc() {
  const len = (r: { p: V2[] }) =>
    r.p.reduce((a, q, i) => (i ? a + Math.hypot(q[0] - r.p[i - 1][0], q[1] - r.p[i - 1][1]) : 0), 0);
  mainRoads = roads.filter(
    r =>
      (/^(primary|secondary|trunk)/.test(r.t) || /西園路|環河南路|和平西路|康定路|中華路|艋舺大道/.test(r.n || '')) &&
      r.p.length >= 2 &&
      len(r) > 60,
  );
  roc = new RocSystem(scene, {
    targets: rocTargets,
    los: (a, b) => los(a, b),
    log,
    fire: (t, from) => {
      const to = new THREE.Vector3(t.x, 1.2, t.z);
      tracer(from, to);
      boom(scene, to, t.kind === 'sol' ? 0.6 : 1.3);
      noise(t.x, t.z, 50);
      if (t.kind === 'armor') {
        const a = t.ref as any;
        if (armor && !a.dead) {
          armor.hit(a.g.position.x, a.g.position.z, 120, true);
        }
      } else if (t.kind === 'post') {
        for (const s of sols)
          if (s.state !== 'dead' && Math.hypot(s.pos.x - t.x, s.pos.z - t.z) < 15 && Math.random() < 0.6)
            damageSol(s, 300, true);
        log(tr('國軍砲火摧毀了佔領軍據點！', 'ROC artillery destroyed an occupation outpost!'), '#9cf');
      } else damageSol(t.ref as Sol, 300, true);
      const dp = Math.hypot(player.pos.x - t.x, player.pos.z - t.z);
      if (dp < 3.5) {
        player.hp -= 25;
        player.rig.hurtT = 0.3;
      }
      if (mates.length) matesBlast([t.x, t.z], 3.5, () => 25, { up: 'skip' }); // v24.41
      checkSectors();
    },
  });
}
function routeNear(r: { p: V2[] }, x: number, z: number): V2[] {
  const a = r.p[0],
    b = r.p[r.p.length - 1];
  return Math.hypot(a[0] - x, a[1] - z) > Math.hypot(b[0] - x, b[1] - z) ? r.p.slice() : r.p.slice().reverse();
}
function nearestRoad(x: number, z: number, name?: RegExp) {
  let best = mainRoads[0],
    bd = 1e9;
  for (const r of mainRoads) {
    if (name && !name.test(r.n || '')) continue;
    for (const q of r.p) {
      const d = Math.hypot(q[0] - x, q[1] - z);
      if (d < bd) {
        bd = d;
        best = r;
      }
    }
  }
  return best;
}
function callSupport() {
  if (!roc) return;
  if (ROC.cd > 0) {
    log(
      getLanguage() === 'en'
        ? `📻 “Roger. Support units are resupplying—call again in ${Math.ceil(ROC.cd)} seconds.”`
        : `📻 「收到，支援單位整補中——${Math.ceil(ROC.cd)} 秒後再呼叫。」`,
      '#ccc',
    );
    return;
  }
  ROC.cd = 240;
  // (v24.38 the street the player is in: upstairs the foot of the stairs, underground the station's exit)
  const sp = streetPos();
  const P = { x: sp[0], z: sp[1] };
  noise(P.x, P.z, 70);
  sols
    .filter(s => s.state !== 'dead' && !s.post)
    .sort((a, b) => Math.hypot(a.pos.x - P.x, a.pos.z - P.z) - Math.hypot(b.pos.x - P.x, b.pos.z - P.z))
    .slice(0, 4)
    .forEach(s => {
      s.state = 'investigate';
      s.target = [P.x, P.z];
      s.timer = 300;
    });
  const kind: RocKind = (['cm32', 'cm11', 'm1a2t'] as RocKind[])[ROC.n++ % 3];
  const r = nearestRoad(P.x, P.z);
  roc.spawn(kind, routeNear(r, P.x, P.z), 150, 8);
  log(
    getLanguage() === 'en'
      ? `📻 Liaison: “${ROC_NAME[kind]} will advance along ${r.n || 'the main road'} in 8 seconds!”—The radio call attracted a patrol`
      : `📻 聯絡官：「${ROC_NAME[kind]} 8 秒後沿 ${r.n || '主要道路'} 推進！」——通話聲引來了巡邏隊`,
    '#9cf',
  );
  phone(
    tr('📻 國軍無線電', '📻 ROC military radio'),
    getLanguage() === 'en'
      ? `${ROC_NAME[kind]} is advancing along ${r.n || 'the main road'} to support you. Cooldown: 4 minutes.`
      : `${ROC_NAME[kind]} 正沿 ${r.n || '主要道路'} 推進支援，冷卻 4 分鐘。`,
  );
  slowDown(tr('呼叫支援', 'Called for support'));
}
function rocCheck(silent: boolean) {
  if (!started && !silent) return;
  if (!ROC.unlocked && libN() >= 2) {
    ROC.unlocked = true;
    if (!silent) {
      phone(
        tr('📻 地下電台「自由之聲」', '📻 Underground radio: Voice of Freedom'),
        tr(
          '國軍特戰部隊已在萬華外圍活動！他們在幾個被奪回的據點留下了補給——留意國軍武器與空投。有人看到一名受傷的聯絡官倒在附近，他身上有無線電。',
          'ROC special forces are operating on the outskirts of Wanhua! They left supplies at several reclaimed outposts—watch for ROC weapons and airdrops. A wounded liaison was seen lying nearby, carrying a radio.',
        ),
      );
      log(
        tr(
          '📻 自由之聲：國軍特戰部隊就在附近！據點與空投開始出現國軍武器',
          '📻 Voice of Freedom: ROC special forces are nearby! ROC weapons are now appearing at outposts and in airdrops',
        ),
        '#9cf',
      );
      slowDown(tr('國軍消息', 'ROC military news'));
    }
    checkpoints.slice(0, 4).forEach((c, i) => {
      const p: V2 = [c[0] + 3, c[1] + 3];
      const ct = makeCont('roc' + i, p, 'crate', undefined, ROC_PRESETS[i % ROC_PRESETS.length]);
      ct.label = '國軍補給箱';
    });
    // (v24.38 near the street the player is in: it was dropped off the map when they were upstairs or underground)
    const sp = streetPos();
    let lp: V2 = [sp[0] + 14, sp[1] + 10];
    for (let k = 0; k < 40 && bldAt(lp[0], lp[1]); k++) lp = [sp[0] + 14 + k * 1.5, sp[1] + 10 - k];
    const li = makeCont('liaison', lp, 'crate', undefined, { rocradio_b: 1, t75p: 1, a9: 15, bandage: 1 });
    li.label = '受傷聯絡官的背包';
    (ROC as any).liaison = lp;
  }
  if (ROC.unlocked && !ROC.offensive && libN() >= NSEC - 2 && roc && !silent) {
    ROC.offensive = true;
    // v24.47 the counteroffensive opens act four if day 9 has not already
    actCard(4);
    const rest = [...Array(NSEC).keys()].filter(i => !liberated.has(i));
    const r = nearestRoad(player.pos.x, player.pos.z, /西園路/) || mainRoads[0];
    const route = r.p.length > 1 ? (r.p[0][1] > r.p[r.p.length - 1][1] ? r.p.slice() : r.p.slice().reverse()) : r.p;
    (ROC as any).col = route;
    (['m1a2t', 'm1a2t', 'cm11', 'cm32'] as RocKind[]).forEach((kd, i) => roc!.spawn(kd, route, 99999, i * 3.5));
    phone(
      tr('📻 國軍無線電', '📻 ROC military radio'),
      getLanguage() === 'en'
        ? `The full counteroffensive has begun! An ROC armored column is entering ${r.n || 'Xiyuan Road'}, heading for the last occupation outposts (${rest.map(SECTOR_LABEL).join(', ')}).`
        : `全面反攻開始！國軍戰車縱隊開進 ${r.n || '西園路'}，目標：最後的佔領軍據點（${rest.map(SECTOR_LABEL).join('、')}）。`,
    );
    log(
      getLanguage() === 'en'
        ? `🎖 ROC counteroffensive! An M1A2T, Brave Tiger, and Clouded Leopard column is entering ${r.n || 'Xiyuan Road'}—reclaim the last outposts!`
        : `🎖 國軍反攻！M1A2T、勇虎、雲豹縱隊開進 ${r.n || '西園路'}——奪回最後的據點！`,
      '#ffd76a',
    );
    slowDown(tr('國軍反攻', 'ROC counteroffensive'));
  }
  if (ROC.offensive && !ROC.ended && libN() >= NSEC && !silent) {
    ROC.ended = true;
    rocEnding();
  }
}
let rocCine: { t: number; T: number } | null = null;
function rocEnding() {
  UT.ev.win = 1;
  save();
  closePanel();
  setSpeed(1);
  started = false;
  // v24.47 the story's ending: the all-clear sounds over the column (the siren's long tone and AM765), and the
  // ending is kept in the endings list
  endingReached(ALL_CLEAR_ID);
  const allClear = loadStory().events.find(e => e.id === ALL_CLEAR_ID);
  if (allClear) playStory(allClear);
  const ov = document.createElement('div');
  ov.id = 'roccine';
  ov.innerHTML = tr(
    '<div class="lb t"></div><div class="lb b"></div><div class="ttl">奪回萬華</div><div class="sub">國軍戰車縱隊・西園路</div>',
    '<div class="lb t"></div><div class="lb b"></div><div class="ttl">Reclaim Wanhua</div><div class="sub">ROC armored column · Xiyuan Road</div>',
  );
  document.body.appendChild(ov);
  rocCine = { t: 0, T: 11 };
}
function rocCineStep(dt: number) {
  const c = rocCine!;
  c.t += dt;
  const lead = roc?.list[0]?.g.position || player.pos;
  const a = 0.6 + c.t * 0.18,
    r = 26 - c.t * 0.8,
    h = 9 + Math.sin(c.t * 0.4) * 3;
  camera.position.set(lead.x + Math.cos(a) * r, h, lead.z + Math.sin(a) * r);
  camera.lookAt(lead.x, 2, lead.z);
  roc?.update(dt);
  if (c.t > c.T) {
    rocCine = null;
    document.getElementById('roccine')?.remove();
    const day = Math.floor(gameMin / 1440) + 1;
    const d = document.createElement('div');
    d.id = 'evacend';
    d.className = 'win';
    d.innerHTML =
      getLanguage() === 'en'
        ? `<h1>Wanhua Reclaimed</h1><h2>Ending: ROC forces and the people of Wanhua stood together and drove the occupation forces out of Monga.</h2><p class="aclear">${AM765_STATION}: “${broadcastText('am765_all_clear')}”</p><p class="survend">${SV.endingText(surv)}</p><table><tr><td>Days survived</td><td>${day} days</td></tr><tr><td>Neighborhoods reclaimed</td><td>${libN()} / ${NSEC}</td></tr><tr><td>Occupation soldiers defeated</td><td>${player.kills}</td></tr><tr><td>Armored vehicles destroyed</td><td>${armor ? armor.list.filter(a => a.dead).length : 0}</td></tr></table><p>Two other endings await: evacuate by helicopter or small boat to the USS Gerald R. Ford.</p>${endingsLine()}<button onclick="location.reload()">Play again</button>`
        : `<h1>奪回萬華</h1><h2>結局：國軍與萬華的街坊並肩，把佔領軍趕出了艋舺。</h2><p class="aclear">${AM765_STATION}：「${broadcastText('am765_all_clear')}」</p><p class="survend">${SV.endingText(surv)}</p><table><tr><td>存活天數</td><td>${day} 天</td></tr><tr><td>奪回街區</td><td>${libN()} / ${NSEC}</td></tr><tr><td>擊倒佔領軍</td><td>${player.kills}</td></tr><tr><td>擊毀裝甲</td><td>${armor ? armor.list.filter(a => a.dead).length : 0}</td></tr></table><p>另有兩種結局：搭直升機或小艇撤離至福特號航空母艦。</p>${endingsLine()}<button onclick="location.reload()">再玩一次</button>`;
    document.body.appendChild(d);
  }
}
// ---------- PLA armour on main roads ----------
let armor: ArmorSystem | null = null;
function setupArmor(c: V2) {
  armor = new ArmorSystem(scene, {
    canSee: (ax, az, bx, bz) => !indoorAt(bx, bz) && los([ax, az], [bx, bz]),
    hurt: dmg => {
      if (player.sleeping) player.sleeping = false;
      AU.gunshot('mg', 30, false);
      player.rig.hurtT = 0.35;
      player.rig.hurtSide = 1;
      player.stun = 0.25;
      player.hp -= dmg;
      if (!player.bleed && Math.random() < 0.35) {
        player.bleed = true;
        log(tr('你被機槍擊中，流血了！', 'Machine-gun fire hit you. You are bleeding!'), '#f66');
      }
    },
    alert: (x, z, tx, tz) => {
      sols
        .filter(s => s.state !== 'dead' && !s.post)
        .sort((a, b) => Math.hypot(a.pos.x - x, a.pos.z - z) - Math.hypot(b.pos.x - x, b.pos.z - z))
        .slice(0, 3)
        .forEach(s => {
          s.state = 'investigate';
          s.target = [tx, tz]; // (v24.42 whoever it saw; it was always where the player was)
          s.timer = 300;
        });
    },
    // v24.42 a teammate in the street in sight of its gun
    others: () => matesOut().map(o => ({ p: o.p, hurt: (n: number) => mateShot(o.m, n, 0.35) })),
    log,
    player: () => player.pos,
    // v24.22 badly hurt: the crew bails out and leaves it where it stands, and it can be taken
    bail: a => {
      const P = a.g.position;
      let sd = Math.floor(P.x * 13 + P.z * 7) | 1;
      const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      const v = drive.spawn(a.kind as DKind, P.x, P.z, a.g.rotation.y + Math.PI / 2, r, { eng: 0.4 });
      log(
        getLanguage() === 'en'
          ? `The crew bails out of the ${v.s.name}! It can still be driven.`
          : `${v.s.name}的乘員棄車逃了！這台還能開。`,
        '#9f9',
      );
      return true;
    },
  });
  const len = (r: { p: V2[] }) =>
    r.p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - r.p[i - 1][0], q[1] - r.p[i - 1][1]) : 0), 0);
  const main = roads
    .filter(
      r => /^(primary|secondary|trunk)/.test(r.t) || /西園路|環河南路|和平西路|康定路|中華路|艋舺大道/.test(r.n || ''),
    )
    .filter(r => r.p.length >= 2 && (ROADW[r.t.replace('_link', '')] ?? 0) >= 9 && len(r) > 70)
    .filter(r => r.p.some(q => Math.hypot(q[0] - c[0], q[1] - c[1]) < 420))
    .sort((a, b) => len(b) - len(a));
  const kinds: ArmorKind[] = ['zbl08', 'zbd05', 'mengshi', 'ztd05'];
  const used = new Set<string>();
  for (const r of main) {
    if (armor.list.length >= kinds.length) break;
    const key = (r.n || '') + r.p[0].join();
    if (used.has(key)) continue;
    if (r.p.some(q => Math.hypot(q[0] - c[0], q[1] - c[1]) < 30)) continue;
    used.add(key);
    armor.spawn(
      kinds[armor.list.length],
      r.p.map(q => [q[0], q[1]] as V2),
      Math.floor(r.p.length / 3),
    );
  }
  // pre-placed burnt wrecks
  let w = 0;
  for (const r of main.slice().reverse()) {
    if (w >= 3) break;
    const q = r.p[Math.floor(r.p.length / 2)],
      q2 = r.p[Math.floor(r.p.length / 2) + 1] || r.p[0];
    if (Math.hypot(q[0] - c[0], q[1] - c[1]) < 25) continue;
    const ang = Math.atan2(-(q2[1] - q[1]), q2[0] - q[0]);
    const off = (ROADW[r.t.replace('_link', '')] ?? 9) / 2 - 2.2;
    armor.wreck(
      (['zbd05', 'mengshi', 'zbl08'] as ArmorKind[])[w],
      q[0] - Math.sin(ang) * off,
      q[1] - Math.cos(ang) * off,
      ang + 0.3,
    );
    w++;
  }
  (UT as any).armorN = armor.list.length;
}
function makeCont(id: string, p: V2, type: string, b?: Bld, preset?: Record<string, number>, keepRnd = false) {
  const items: Record<string, number> = preset || {};
  if (!preset) {
    const table = LOOT[type];
    const n = 1 + Math.floor(rnd() * 3);
    const tot = table.reduce((s, x) => s + x[1], 0);
    for (let i = 0; i < n; i++) {
      if (rnd() < 0.18) continue;
      let r = rnd() * tot;
      for (const [k, w, m] of table) {
        r -= w;
        if (r <= 0) {
          items[k] = (items[k] || 0) + 1 + Math.floor(rnd() * m);
          break;
        }
      }
    }
  }
  const kind =
    type === 'store'
      ? rnd() < 0.4
        ? 'fridge'
        : 'shelf'
      : type === 'pharmacy'
        ? 'shelf'
        : type === 'crate'
          ? 'crate'
          : 'cab';
  const label = { fridge: '冷藏櫃', shelf: '貨架', cab: '櫥櫃', crate: '遺留物' }[kind];
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(kind === 'crate' ? 0.8 : 1.1, kind === 'fridge' ? 1.9 : kind === 'crate' ? 0.4 : 1.2, 0.6),
    contMat[kind],
  );
  m.position.set(p[0], m.geometry.parameters.height / 2, p[1]);
  // v24.44 (keepRnd) a container added since does not draw from rnd(): the stream is shared with what is set up after it
  m.rotation.y = keepRnd ? 0 : rnd() * Math.PI;
  m.castShadow = true;
  m.receiveShadow = true;
  (b ? b.group : scene).add(m);
  const c: Cont = { id, p, items, label, mesh: m, b };
  conts.push(c);
  return c;
}

function buildMap(data: any) {
  let minx = 1e9,
    maxx = -1e9,
    minz = 1e9,
    maxz = -1e9;
  for (const r of data.roads)
    for (const p of r.p) {
      minx = Math.min(minx, p[0]);
      maxx = Math.max(maxx, p[0]);
      minz = Math.min(minz, p[1]);
      maxz = Math.max(maxz, p[1]);
    }
  Object.assign(bounds, { minx: minx + 10, maxx: maxx - 10, minz: minz + 10, maxz: maxz - 10 });
  const W = maxx - minx,
    H = maxz - minz;
  // v21.3 everything off the carriageway is paved (worn concrete + tile/brick patchwork, 1 texture = 2 m)
  groundMat.map = lotTex; // 1 texture = 8 m
  lotTex.repeat.set((W + 200) / 8, (H + 200) / 8);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W + 200, H + 200), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((minx + maxx) / 2, 0, (minz + maxz) / 2);
  ground.receiveShadow = true;
  scene.add(ground);
  // roads
  const RW: Record<string, number> = ROADW;
  const rg: THREE.BufferGeometry[] = [],
    lg: THREE.BufferGeometry[] = [];
  for (const r of data.roads) {
    roads.push(r);
    const w = RW[r.t.replace('_link', '')] ?? 3;
    for (let i = 0; i < r.p.length - 1; i++) {
      const [ax, az] = r.p[i],
        [bx, bz] = r.p[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.1) continue;
      const g = new THREE.PlaneGeometry(len + w * 0.5, w);
      g.rotateX(-Math.PI / 2);
      g.rotateY(-Math.atan2(bz - az, bx - ax));
      g.translate((ax + bx) / 2, 0.02 + w * 0.0005, (az + bz) / 2);
      rg.push(g);
      // v19.2: global centre line removed (per OSM way it doubled up on dual carriageways); markings live in roads.ts
    }
  }
  roadTex.repeat.set(1, 1);
  const roadMesh = new THREE.Mesh(mergeGeometries(rg), roadMat);
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);
  if (lg.length)
    scene.add(
      new THREE.Mesh(
        mergeGeometries(lg),
        new THREE.MeshStandardMaterial({
          color: 0xd8b040,
          roughness: 0.8,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        }),
      ),
    );
  // buildings
  setArcadeDeps({ roadDist, pip: pip as any, addSeg });
  let seed0: number | null = null;
  const fillFloors: THREE.BufferGeometry[] = [];
  const squares = district.ix ? District.squares(district.ix) : [];
  data.buildings.forEach((ob: any, id: number) => {
    // v23.9 infill lots come last and use their own RNG stream, so OSM buildings, loot and soldiers stay put
    if (ob.fill && seed0 === null) ((seed0 = seed), (seed = 0x5f11));
    const pts: V2[] = ob.p;
    const A = area(pts);
    if (A < 12 || A > 6000) return;
    let xs = pts.map(p => p[0]),
      zs = pts.map(p => p[1]);
    const hh = (k: number) => {
      const v = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
    if (!ob.l) rnd();
    const rr = hh(1);
    const lv = ob.l
      ? Math.min(ob.l, rr < 0.45 ? 3 : 9)
      : rr < 0.5
        ? 2 + Math.floor(hh(2) * 2)
        : rr < 0.88
          ? 4 + Math.floor(hh(2) * 2)
          : 6 + Math.floor(hh(2) * 2);
    /* 透天 2-3F, 公寓 4-5F, few taller; v19.3 ground floor 3.8 m, upper floors 3.2 m */ const h =
      GF + (Math.min(lv, 7) - 1) * FH;
    const type = shopType(ob.s, ob.n);
    const cx = xs.reduce((a, b) => a + b) / xs.length,
      cz = zs.reduce((a, b) => a + b) / zs.length;
    // v24.15 a building on the temple square is generated as usual, so ids and rnd() stay as they were and infill keeps
    // off its plot, but it is never placed in the world: no meshes, no walls, no door, no containers
    const ghost = squares.some(r => cx > r[0] && cx < r[2] && cz > r[1] && cz < r[3]);
    setSegOff(ghost);
    const group = new THREE.Group();
    if (!ghost) scene.add(group);
    const b: Bld = {
      id,
      pts,
      h,
      type,
      group,
      walls: null as any,
      roof: new THREE.Group(),
      c: [cx, cz],
      minx: Math.min(...xs),
      maxx: Math.max(...xs),
      minz: Math.min(...zs),
      maxz: Math.max(...zs),
    };
    // v23.6 schools, hospitals, temples, markets, stations, offices get their own fit-out (clutter.ts)
    if (ob.fill) (b as any).fill = 1;
    const kind = CL.specialKind('', ob.s, ob.n);
    if (kind) (b as any).kind = kind;
    // v24.20 invented police stations: not at any real address, spread by position, big enough to hold the rooms
    else if (!ob.fill && A > 180 && A < 900) {
      const ph = Math.abs(Math.sin(cx * 3.1 + cz * 7.7) * 43758.5453) % 1;
      if (ph < 0.035) (b as any).kind = 'police';
    }
    // door: longest edge
    let di = 0,
      dl = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i],
        c = pts[(i + 1) % pts.length];
      const l = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (l > dl) {
        dl = l;
        di = i;
      }
    }
    // v23.9 infill lots: the street front is edge 0 (lots are often deeper than wide)
    if (ob.fill) ((di = 0), (dl = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])));
    const wg: THREE.BufferGeometry[] = [];
    const wins: { x: number; z: number; y: number; ry: number; f: number }[] = [];
    (b as any).wins = wins;
    const wallBox = (a: V2, c: V2, y0: number, y1: number, win = y0 === 0) => {
      const l = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (l < 0.05) return;
      const g = new THREE.BoxGeometry(l + 0.25, y1 - y0, 0.25);
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++)
        uv.setXY(k, (uv.getX(k) * l) / 3.2, (y0 - (GF - FH) + uv.getY(k) * (y1 - y0)) / FH); // floor bands in world height
      g.rotateY(-Math.atan2(c[1] - a[1], c[0] - a[0]));
      g.translate((a[0] + c[0]) / 2, (y0 + y1) / 2, (a[1] + c[1]) / 2);
      wg.push(g);
      /* window slots matching the painted wall-texture windows (for 3D window units near the player) */
      if (win && h > GF + 1 && (!ob.fill || edge === di)) {
        const ux = (c[0] - a[0]) / l,
          uz = (c[1] - a[1]) / l;
        let nx = -uz,
          nz = ux,
          back = false;
        if (pip([(a[0] + c[0]) / 2 + nx * 0.5, (a[1] + c[1]) / 2 + nz * 0.5], pts)) {
          nx = -nx;
          nz = -nz;
          back = true;
        }
        const T = (3.2 * (l + 0.25)) / l;
        for (let k = 0; k < 40; k++) {
          const sd = back ? l + 0.125 - (k + 0.5) * T : -0.125 + (k + 0.5) * T;
          if (back ? sd < 0.9 : sd > l - 0.9) break;
          if (sd < 0.9 || sd > l - 0.9) continue;
          for (let f = 1; GF + (f - 1) * FH + 2.7 < h; f++)
            wins.push({
              x: a[0] + ux * sd + nx * 0.126,
              z: a[1] + uz * sd + nz * 0.126,
              y: GF + (f - 1) * FH + 1.95,
              ry: Math.atan2(nx, nz),
              f,
            });
        }
      }
    };
    let edge = -1;
    for (let i = 0; i < pts.length; i++) {
      edge = i;
      const a = pts[i],
        c = pts[(i + 1) % pts.length];
      if (i === di && dl > 2.6 && A > 20) {
        const ux = (c[0] - a[0]) / dl,
          uz = (c[1] - a[1]) / dl,
          m = dl / 2;
        const d1: V2 = [a[0] + ux * (m - 0.8), a[1] + uz * (m - 0.8)],
          d2: V2 = [a[0] + ux * (m + 0.8), a[1] + uz * (m + 0.8)];
        let mid: V2 = [(d1[0] + d2[0]) / 2, (d1[1] + d2[1]) / 2];
        // outward normal
        let nx = -uz,
          nz = ux;
        if (pip([mid[0] + nx * 0.6, mid[1] + nz * 0.6], pts)) {
          nx = -nx;
          nz = -nz;
        }
        const arcOk = h > 6 && rnd() < 0.7 ? arcadeFits(pts, a, c, ux, uz, nx, nz, dl, h) : null;
        let da = d1,
          dc = d2;
        if (arcOk) {
          // upper floors flush with the footprint edge; ground floor recessed behind the columns
          wallBox(a, c, GF, h, true);
          const ia: V2 = [a[0] - nx * ARC, a[1] - nz * ARC],
            ic: V2 = [c[0] - nx * ARC, c[1] - nz * ARC];
          da = [d1[0] - nx * ARC, d1[1] - nz * ARC];
          dc = [d2[0] - nx * ARC, d2[1] - nz * ARC];
          wallBox(ia, da, 0, GF, false);
          wallBox(dc, ic, 0, GF, false);
          wallBox(da, dc, 2.4, GF, false);
          addSeg({ a: ia, b: da });
          addSeg({ a: dc, b: ic });
          mid = [(da[0] + dc[0]) / 2, (da[1] + dc[1]) / 2];
        } else {
          wallBox(a, d1, 0, h);
          wallBox(d2, c, 0, h);
          wallBox(d1, d2, 2.4, h);
          addSeg({ a, b: d1 });
          addSeg({ a: d2, b: c });
        }
        const door: Door = { b, p: mid, a: da, c: dc, barricaded: false };
        b.door = door;
        if (!ghost) doors.push(door);
        // v19.3 騎樓: built inside the footprint — columns on the street edge under the upper floors,
        // shopfront recessed ARC m behind them, continuous ceiling; only on edges facing a road
        if (arcOk && !ghost) buildArcade(arcOk, b.roof);
        // v23.9 infill: no per-house fascia sign (decay.ts hangs vertical signs on the street fronts)
        if ((h > 6 && rnd() < 0.6 && !ob.fill) || type !== 'home') {
          const tex = type !== 'home' ? signTex[type] : pick(shopSignTex);
          const sg = new THREE.Mesh(
            new THREE.PlaneGeometry(Math.min(dl * 0.8, 5), 1.1),
            new THREE.MeshStandardMaterial({
              map: tex,
              emissive: 0xffffff,
              emissiveMap: tex,
              emissiveIntensity: 0.25,
              side: THREE.DoubleSide,
            }),
          );
          const sy = arcOk ? GF + 0.75 : 3.0,
            so = arcOk ? ARC + 0.16 : 0.16; // attached flat to the facade (fascia above the arcade)
          sg.position.set(mid[0] + nx * so, sy, mid[1] + nz * so);
          sg.lookAt(mid[0] + nx * (so + 5), sy, mid[1] + nz * (so + 5));
          group.add(sg);
          b.sign = sg;
        }
      } else {
        wallBox(a, c, 0, h);
        addSeg({ a, b: c });
      }
    }
    const mi = id % wallMats.length;
    (b as any).mi = mi;
    b.walls = new THREE.Mesh(mergeGeometries(wg), wallMats[mi]);
    b.walls.castShadow = !ob.fill; // v23.9 infill row-houses don't cast (shadow-pass cost on phones/CI)
    b.walls.receiveShadow = true;
    group.add(b.walls);
    const shape = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
    const rgeo = new THREE.ShapeGeometry(shape);
    rgeo.rotateX(Math.PI / 2);
    const roof = new THREE.Mesh(
      rgeo,
      pickRoofMat(() => hh(9)),
    );
    roof.position.y = h;
    roof.castShadow = !ob.fill;
    b.roof.add(roof);
    if (ob.fill)
      fillFloors.push(rgeo.clone().translate(0, 0.03, 0)); // v23.9 one merged floor mesh for all infill
    else {
      const fl = new THREE.Mesh(rgeo, floorMat);
      fl.position.y = 0.03;
      fl.receiveShadow = true;
      group.add(fl);
      b.floor = fl;
    }
    // rooftop additions 頂樓加蓋 + water tanks
    {
      const rcls = roofClass(pts as any, lv, type + ' ' + (ob.n || ''));
      if (A > 40) rnd(); // keep the world RNG sequence identical to v21 (soldier/loot placement)
      const shack = A > 30 && (rcls !== 'row' || hh(3) < 0.9);
      const s7 = Math.floor(hh(7) * 1e6) + 1,
        s8 = Math.floor(hh(8) * 1e6) + 7,
        roofG = b.roof;
      roofJobs.push({
        x: cx,
        z: cz,
        g: roofG,
        f: () => {
          if (shack) {
            let sd = s7;
            const pr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
            placeRooftop(roofG, pts as any, h, pr, pip as any, rcls, true);
          }
          {
            let sd = s8;
            const pr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
            dressRoof(roofG, pts as any, h, pr, pip as any, A > 25, undefined, (roofG.userData.obs ??= []));
          }
          if (A < 600) {
            let sd = s8 ^ 0x5bd1;
            const pr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
            if (!ob.fill) dressWalkup(pts as any, h, roadDist, pr, roofG);
          }
        },
      });
    }
    const tq = rnd();
    if (!ob.fill && (tq < 0.5 || hh(4) < (lv <= 3 ? 0.5 : 0))) {
      const st = lv <= 3 ? 1.6 : 0;
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.4, 10), tankMat);
      const tp: V2 =
        tq < 0.5 ? [cx + (rnd() - 0.5) * 2, cz + (rnd() - 0.5) * 2] : [cx + (hh(5) - 0.5) * 2, cz + (hh(6) - 0.5) * 2];
      if (pip(tp, pts)) {
        t.position.set(tp[0], h + 0.7 + st, tp[1]);
        t.castShadow = true;
        b.roof.add(t);
        if (st)
          for (const [ox, oz] of [
            [-0.45, -0.45],
            [0.45, -0.45],
            [0.45, 0.45],
            [-0.45, 0.45],
          ]) {
            const lg = new THREE.Mesh(new THREE.BoxGeometry(0.07, st, 0.07), tinMat);
            lg.position.set(tp[0] + ox, h + st / 2, tp[1] + oz);
            b.roof.add(lg);
          }
      }
    }
    group.add(b.roof);
    blds.push(b);
    if (ghost) (b as any).ghost = true;
    (b as any).nm = ob.n || '';
    // containers
    if (b.door) {
      const n = clamp(Math.floor(A / 60), 1, type === 'store' ? 5 : 3);
      let tries = 0,
        k = 0;
      while (k < n && tries++ < 40) {
        const p: V2 = [b.minx + rnd() * (b.maxx - b.minx), b.minz + rnd() * (b.maxz - b.minz)];
        if (pip(p, pts) && Math.hypot(p[0] - b.door.p[0], p[1] - b.door.p[1]) > 1.8) {
          makeCont(`b${id}_${k}`, p, type, b);
          if (ghost) {
            const gc = conts.pop()!;
            gc.mesh.parent?.remove(gc.mesh);
          }
          k++;
        }
      }
    }
  });
  setSegOff(false);
  if (seed0 !== null) seed = seed0;
  if (fillFloors.length) {
    const fl = new THREE.Mesh(mergeGeometries(fillFloors), floorMat);
    fl.receiveShadow = true;
    scene.add(fl);
  }
  flushArcades(scene);
  // parked vehicles (scooters on sidewalks, cars/taxis on bigger roads, occupation trucks) + street lamps
  const spots: { x: number; z: number; ang: number; kind: VehicleKind }[] = [];
  for (const r of roads) {
    const w = RW[r.t] ?? 3;
    if (w < 6) continue;
    for (let i = 0; i < r.p.length - 1; i++) {
      const [ax, az] = r.p[i],
        [bx, bz] = r.p[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 4) continue;
      const ang = Math.atan2(bz - az, bx - ax);
      const ux = Math.cos(ang),
        uz = Math.sin(ang),
        nx = -uz,
        nz = ux;
      for (let s = 2; s < L - 2; s += 26) {
        const side = rnd() < 0.5 ? 1 : -1;
        const lx = ax + ux * s + nx * (w / 2 + 0.4) * side,
          lz = az + uz * s + nz * (w / 2 + 0.4) * side;
        if (!bldAt(lx, lz)) lamps.push([lx, lz, Math.atan2(-nx * side, -nz * side)]);
      }
      if (rnd() < 0.06) {
        const t = rnd() * 0.6 + 0.2;
        const side = rnd() < 0.5 ? 1 : -1;
        const n = 2 + Math.floor(rnd() * 3);
        for (let k = 0; k < n; k++) {
          const x = ax + (bx - ax) * t + ux * k * 0.75 + nx * (w / 2 - 0.7) * side,
            z = az + (bz - az) * t + uz * k * 0.75 + nz * (w / 2 - 0.7) * side;
          if (!bldAt(x, z)) spots.push({ x, z, ang: Math.atan2(-nx * side, -nz * side), kind: 'scooter' });
        }
      }
      if (w >= 9 && rnd() < 0.05) {
        const t = rnd() * 0.6 + 0.2;
        const side = rnd() < 0.5 ? 1 : -1;
        const x = ax + (bx - ax) * t + nx * (w / 2 - 1.6) * side,
          z = az + (bz - az) * t + nz * (w / 2 - 1.6) * side;
        const kind: VehicleKind = rnd() < 0.15 ? 'truck' : rnd() < 0.35 ? 'taxi' : 'car';
        if (!bldAt(x, z)) {
          spots.push({ x, z, ang: Math.atan2(ux, uz), kind });
          const hl = kind === 'truck' ? 3.25 : 2.2,
            hw = kind === 'truck' ? 1.15 : 0.9;
          const cs: V2[] = [
            [-hw, -hl],
            [hw, -hl],
            [hw, hl],
            [-hw, hl],
          ].map(([a, b]) => [x + a * nx + b * ux, z + a * nz + b * uz] as V2);
          if (!onLandmark(x, z))
            for (let q = 0; q < 4; q++) addSeg({ a: cs[q], b: cs[(q + 1) % 4], h: kind === 'truck' ? 2.8 : 1.45 });
        }
      }
    }
  }
  // rnd() is spent per spot, so a vehicle on a landmark is sent far off the map rather than dropped from the list
  for (const q of spots) if (onLandmark(q.x, q.z)) ((q.x = 1e5), (q.z = 1e5));
  vehicles.build(spots, mergeGeometries, rnd);
  for (let i = lamps.length - 1; i >= 0; i--) if (onLandmark(lamps[i][0], lamps[i][1])) lamps.splice(i, 1);
  buildLamps();
}

let facade: ReturnType<typeof buildFacade> | null = null;
let decay: ReturnType<typeof buildDecay> | null = null;
let alley: ReturnType<typeof buildAlley> | null = null;
let checkpoints: V2[] = [];
/** v24.46 the four landmarks the occupation holds (map/posts.ts), built with the world */
const posts: PostBuilt[] = [];
/** the tile a post's guards belong to: the one its landmark's centre is on */
function postKey(P: PostBuilt) {
  const T = district.ix!.T;
  return `${Math.floor(P.O[0] / T)}_${Math.floor(P.O[1] / T)}`;
}
// ---------- street lamps ----------
const lamps: [number, number, number][] = [];
const lampPool: THREE.PointLight[] = [];
let lampHeadMat: THREE.MeshStandardMaterial;
const vehicles = new VehicleSystem(scene);
function buildLamps() {
  const pole = new THREE.CylinderGeometry(0.07, 0.09, 5, 6);
  pole.translate(0, 2.5, 0);
  const arm = new THREE.BoxGeometry(0.08, 0.08, 1.2);
  arm.translate(0, 4.95, 0.55);
  const poleG = mergeGeometries([pole, arm]);
  const head = new THREE.BoxGeometry(0.35, 0.12, 0.5);
  head.translate(0, 4.88, 1.1);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x5a6066, metalness: 0.5, roughness: 0.5 });
  lampHeadMat = new THREE.MeshStandardMaterial({ color: 0xdddddd, emissive: 0xffc070, emissiveIntensity: 0 });
  scene.add(...makeLampBatches(lamps, poleG, head, poleMat, lampHeadMat));
  for (let i = 0; i < 8; i++) {
    const l = new THREE.PointLight(0xffc070, 0, 22, 1.6);
    scene.add(l);
    lampPool.push(l);
  }
}
let lampT = 0;
function updateLamps(night: number, dt: number) {
  setShackNight(night);
  setLitWindows(UT.power ? night : 0); // v24.32 windows lit in the walls, while there is power
  lampHeadMat.emissiveIntensity = night * 2.5;
  lampT -= dt;
  if (lampT > 0) return;
  lampT = 0.5;
  const near = lamps
    .map(l => [l, (l[0] - player.pos.x) ** 2 + (l[1] - player.pos.z) ** 2] as const)
    .sort((a, b) => a[1] - b[1])
    .slice(0, lampPool.length);
  lampPool.forEach((L, i) => {
    const e = near[i];
    if (!e) {
      L.intensity = 0;
      return;
    }
    const [x, z, a] = e[0];
    L.position.set(x + Math.sin(a) * 1.1, 4.7, z + Math.cos(a) * 1.1);
    L.intensity = night * 40;
  });
}

// ---------- characters ----------
const SOLDIER_OPTS = {
  gender: 'm' as const,
  hair: 0x111111,
  top: 0x55603c,
  bottom: 0x4a5434,
  shoes: 0x1a1a1a,
  soldier: true,
};
const HERO: Record<string, any> = {
  m: {
    gender: 'm',
    hair: 0x1a1410,
    top: 0xd8d4c8,
    jacket: 0x3d5a78,
    bottom: 0x34363e,
    shoes: 0xe8e8e8,
    pack: 0x2f3a2a,
  },
  f: { gender: 'f', hair: 0x1e1410, top: 0xb84a52, bottom: 0x2a3a5a, shoes: 0xe8e8e8, pack: 0x6a5240 },
};
function spawnRig(o: any) {
  const r = makeRig(o);
  scene.add(r.root);
  return r;
}
const player = {
  mesh: null as any as THREE.Group,
  rig: null as any as Rig,
  gender: 'm',
  anim: 'idle' as AnimState,
  moving: 0,
  pos: new THREE.Vector3(),
  hp: 100,
  hunger: 85,
  thirst: 85,
  fatigue: 10,
  bleed: false,
  inv: { water: 1, noodle: 1 } as Record<string, number>,
  vel: new THREE.Vector3(),
  vaultT: 0,
  stun: 0,
  vFrom: new THREE.Vector3(),
  vTo: new THREE.Vector3(),
  equip: '' as string,
  sneak: false,
  cd: 0,
  kills: 0,
  sleeping: false,
  light: false,
  cover: null as null | { low: boolean; x: number; z: number; seg: Seg },
};
type Sol = {
  rig: Rig;
  stun?: number;
  vs?: number;
  post?: V2;
  path?: V2[];
  pi?: number;
  /** v24.26 not getting anywhere: see solUnstick */
  prog?: {
    x: number;
    z: number;
    t: number;
    stage: number;
    tries: number;
    best: number;
    gx: number;
    gz: number;
    since: number;
  };
  good?: V2;
  detour?: V2;
  detourT?: number;
  holdT?: number;
  navQ?: boolean;
  navG?: V2;
  pgoal?: V2;
  speed?: number;
  aiming?: boolean;
  cov?: V2 | null;
  covT?: number;
  crouch?: boolean;
  peekT?: number;
  /** v22.10 rifle-butt melee: cooldown and time until the blow lands */
  mCd?: number;
  mHit?: number;
  /** v22.11 squad tactics */
  day?: boolean;
  /** v24.46 a guard of one of the landmark posts (map/posts.ts) */
  lmk?: PostId;
  role?: SQ.Role;
  slot?: number;
  sqN?: number;
  flankT?: number;
  retreatT?: number;
  retreated?: boolean;
  search?: V2[];
  id: number;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  hp: number;
  route: V2[];
  wi: number;
  dir: number;
  state: 'patrol' | 'investigate' | 'combat' | 'dead';
  target?: V2;
  alert: number;
  timer: number;
  cd: number;
  sector: number;
  cone: THREE.Mesh;
  night: boolean;
  lastSeen?: V2;
  /** v24.39 the mark (plaMarks) this soldier last saw, when there is anyone besides the player */
  foe?: string;
  /** v21: streamed district soldier (tile key + index within tile) */
  tile?: string;
  tid?: number;
};
const sols: Sol[] = [];
const coneGeo = new THREE.CircleGeometry(1, 20, -Math.PI / 5, (Math.PI * 2) / 5);
coneGeo.rotateX(-Math.PI / 2);
coneGeo.rotateY(Math.PI / 2);
function spawnSoldiers(dead: Set<number>) {
  const big = roads.filter(r => r.p.length >= 3 && r.t !== 'footway');
  for (let i = 0; i < 64; i++) {
    const r = pick(big);
    const s0 = Math.floor(rnd() * (r.p.length - 1));
    const route = r.p.slice(Math.max(0, s0 - 3), s0 + 4) as V2[];
    const night = i >= 48;
    const rig = spawnRig(SOLDIER_OPTS);
    setWeapon(rig, i % 4 === 1 ? 'qbz95' : 'rifle'); // v23.5 a mix of QBZ-191 and bullpup QBZ-95-1 silhouettes
    const mesh = rig.root;
    const cone = new THREE.Mesh(
      coneGeo,
      new THREE.MeshBasicMaterial({ color: 0xffee88, transparent: true, opacity: 0.12, depthWrite: false }),
    );
    cone.position.y = 0.06;
    scene.add(cone);
    const p = route[0];
    const s: Sol = {
      rig,
      id: i,
      mesh,
      pos: new THREE.Vector3(p[0], 0, p[1]),
      hp: 100,
      route,
      wi: 1,
      dir: 0,
      state: 'patrol',
      alert: 0,
      timer: 0,
      cd: 0,
      sector: sectorOf(p[0], p[1]),
      cone,
      night,
    };
    if (dead.has(i)) {
      s.state = 'dead';
      s.hp = 0;
      rig.deadT = 1;
      mesh.visible = false;
      cone.visible = false;
    }
    sols.push(s);
  }
}

// ---------- v21: district tile content (per-tile density budget, deterministic per-tile seed) ----------
const GARRISON = 5;
const DBUDGET = { loot: 3, patrol: 2, solCap: 36 };
const gKeys = new Map<number, string | null>();
function garrisonKey(i: number) {
  if (gKeys.has(i)) return gKeys.get(i)!;
  if (!district.ix) return null;
  const T = district.ix.T,
    a = SECTORS[i];
  let best: string | null = null,
    bd = 1e18;
  for (const [k, [nb, nr]] of Object.entries(district.ix.tiles)) {
    if (nr < 3 || nb < 4) continue;
    const [tx, tz] = k.split('_').map(Number);
    const cx = (tx + 0.5) * T,
      cz = (tz + 0.5) * T;
    if (inCore(cx, cz)) continue;
    const d = (cx - a.x) ** 2 + (cz - a.z) ** 2;
    if (d < bd) ((bd = d), (best = k));
  }
  gKeys.set(i, best);
  return best;
}
const garrisonOf = (i: number) => {
  const k = garrisonKey(i);
  return k ? { key: k } : null;
};
function rollLoot(type: string, r: () => number) {
  const items: Record<string, number> = {};
  const table = LOOT[type] || LOOT.home;
  const tot = table.reduce((s, x) => s + x[1], 0);
  for (let i = 0, n = 1 + Math.floor(r() * 3); i < n; i++) {
    let q = r() * tot;
    for (const [k, w, m] of table) {
      q -= w;
      if (q <= 0) {
        items[k] = (items[k] || 0) + 1 + Math.floor(r() * m);
        break;
      }
    }
  }
  if (type === 'armory') {
    // v24.20 a station's locker always holds a gun, and rounds for it
    if (!items.t75p && !items.t65k2 && !items.t93 && !items.huntsg) items.t75p = 1;
    for (const [g, a, n] of [
      ['t75p', 'a9', 12],
      ['t65k2', 'a556n', 30],
      ['t93', 'a762n', 10],
      ['huntsg', 'a12', 4],
    ] as const)
      if (items[g] && !items[a]) items[a] = n;
  }
  return spoilRolled(items, r);
}
/**
 * v24.2 once the power has been out a full day, fresh food found in fridges, counters and stalls has gone bad in
 * the heat: most of it turns into 腐壞的食物, the rest was thrown away (deterministic: same stream as the roll)
 */
function spoilRolled(items: Record<string, number>, r: () => number) {
  let late = false;
  try {
    late = gameMin >= POWER_OFF + 1440;
  } catch {
    return items; // rolled while the module is still booting: nothing has spoiled yet
  }
  if (!late) return items;
  for (const k of Object.keys(items)) {
    if (!ITEMS[k]?.perish) continue;
    const n = items[k];
    delete items[k];
    if (r() < 0.75) items.rotten = (items.rotten || 0) + Math.min(2, n);
  }
  return items;
}
const dTile = new Map<string, { sols: Sol[]; conts: Cont[]; marks: THREE.Object3D[]; cps: V2[] }>();
let dSolId = 100000;
const sandMat = new THREE.MeshStandardMaterial({ color: 0x8a7a58, roughness: 1 });
/** v21.5 a visible sandbag wall (cover, 1 m) of n bags at (x, z) facing ang; returns the group */
function sandbags(x: number, z: number, ang: number, n = 4) {
  const g = new THREE.Group();
  const ux = Math.cos(ang),
    uz = Math.sin(ang);
  for (let row = 0; row < 3; row++)
    for (let k = 0; k < n - (row === 2 ? 1 : 0); k++) {
      const sb = new THREE.Mesh(sandGeo, sandMat);
      const o = (k - (n - 1) / 2 + (row % 2) * 0.5) * 0.62;
      sb.position.set(x + ux * o, 0.17 + row * 0.3, z + uz * o);
      sb.rotation.y = -ang;
      sb.castShadow = true;
      g.add(sb);
    }
  scene.add(g);
  const hl = (n * 0.62) / 2;
  addSeg({ a: [x - ux * hl, z - uz * hl], b: [x + ux * hl, z + uz * hl] }, true);
  return g;
}
const sandGeo = new THREE.BoxGeometry(0.6, 0.3, 0.45);
function dSoldier(key: string, tid: number, route: V2[], sector: number, post?: V2) {
  const rig = spawnRig(SOLDIER_OPTS);
  setWeapon(rig, tid % 4 === 1 ? 'qbz95' : 'rifle');
  const cone = new THREE.Mesh(
    coneGeo,
    new THREE.MeshBasicMaterial({ color: 0xffee88, transparent: true, opacity: 0.12, depthWrite: false }),
  );
  cone.position.y = 0.06;
  scene.add(cone);
  const p = post || route[0];
  const s: Sol = {
    rig,
    id: dSolId++,
    mesh: rig.root,
    pos: new THREE.Vector3(p[0], 0, p[1]),
    hp: 100,
    route,
    wi: 1,
    dir: 0,
    state: 'patrol',
    alert: 0,
    timer: 0,
    cd: 0,
    sector,
    cone,
    night: false,
    tile: key,
    tid,
  };
  if (post) s.post = post;
  sols.push(s);
  return s;
}
/** v24.37 an outpost at cp: its five posts (2.5 m out) and ten sandbags (4.2 m) stand in no building */
function outpostClear(cp: V2, t: TileInfo) {
  const solid = (x: number, z: number) =>
    !!bldAt(x, z) ||
    !!district.enterAt(x, z) ||
    t.enter.some(e => x > e.minx && x < e.maxx && z > e.minz && z < e.maxz && pip([x, z], e.pts));
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    if (solid(cp[0] + Math.cos(a) * 4.2, cp[1] + Math.sin(a) * 4.2)) return false;
  }
  for (let k = 0; k < GARRISON; k++) {
    const a = (k / GARRISON) * Math.PI * 2;
    if (solid(cp[0] + Math.cos(a) * 2.5, cp[1] + Math.sin(a) * 2.5)) return false;
  }
  return !solid(cp[0], cp[1]);
}
function onTileLoad(t: TileInfo) {
  const rec = { sols: [] as Sol[], conts: [] as Cont[], marks: [] as THREE.Object3D[], cps: [] as V2[] };
  dTile.set(t.key, rec);
  const sv = district.saved[t.key] || {};
  const dead = sv.dead || {};
  const r = t.rnd;
  // loot: a few caches on the shop frontage
  const types = ['home', 'store', 'stall', 'breakfast', 'hardware', 'kitchen'];
  const nL = t.fronts.length ? Math.min(DBUDGET.loot, Math.floor(t.fronts.length / 8) + (r() < 0.5 ? 1 : 0)) : 0;
  for (let i = 0; i < nL; i++) {
    const f = t.fronts[Math.floor(r() * t.fronts.length)];
    const ty = types[Math.floor(r() * types.length)];
    const rolled = rollLoot(ty, r);
    const preset = sv.c?.[i] ?? rolled;
    rec.conts.push(
      makeCont(`t${t.key}:${i}`, [f.x + f.ux * (r() - 0.5) * 2, f.z + f.uz * (r() - 0.5) * 2], 'crate', undefined, {
        ...preset,
      }),
    );
  }
  // v23.3 enterable buildings are furnished lazily near the player (clutterTick → districtClutter)
  const big = t.roads.filter(q => q.p.length >= 2 && !/foot|path|steps|cycle|service/.test(q.t));
  // garrison outpost for the area this tile anchors
  const gs = SECTORS.findIndex((_, i) => outerSector(i) && garrisonKey(i) === t.key);
  // v24.37 on a tile whose roads are all footpaths, steps and service lanes (a park: 青年公園, 大安森林公園, 萬芳…) the
  // outpost was never built, so its area could never be taken back. 青年公園 is one of the fifteen: the campaign could
  // not be won. The outpost goes on whatever road the tile has (no random number is drawn for it).
  const postOn = big.length ? big : t.roads.filter(q => q.p.length >= 2);
  if (gs >= 0 && postOn.length) {
    let cp: V2 = postOn[0].p[0],
      bd = 1e9;
    for (const q of postOn)
      for (const v of q.p) {
        const d = Math.hypot(v[0] - t.cx, v[1] - t.cz);
        if (d < bd) ((bd = d), (cp = v));
      }
    // (a footpath often ends at a building's door, and a park's tile can have a building in its middle: of the
    // footpaths' points, the nearest whose ring of posts and sandbags is clear of every building)
    if (!big.length) {
      const pts = postOn
        .flatMap(q => q.p)
        .sort((a, b) => Math.hypot(a[0] - t.cx, a[1] - t.cz) - Math.hypot(b[0] - t.cx, b[1] - t.cz));
      const ok = pts.find(v => outpostClear(v, t));
      if (ok) cp = ok;
    }
    const g = new THREE.Group();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const sb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.6), sandMat);
      sb.position.set(cp[0] + Math.cos(a) * 4.2, 0.25 + (k % 2) * 0.02, cp[1] + Math.sin(a) * 4.2);
      sb.rotation.y = -a + Math.PI / 2;
      sb.castShadow = true;
      g.add(sb);
    }
    scene.add(g);
    rec.marks.push(g);
    rec.cps.push(cp);
    checkpoints.push(cp);
    for (let k = 0; k < GARRISON; k++) {
      if (dead[k]) continue;
      const a = (k / GARRISON) * Math.PI * 2;
      const post: V2 = [cp[0] + Math.cos(a) * 2.5, cp[1] + Math.sin(a) * 2.5];
      rec.sols.push(dSoldier(t.key, k, [post, cp], gs, post));
    }
  }
  // v24.19 a patrol never starts on top of where the player began
  const farFromSpawn = (q: { p: V2[] }) =>
    !spawnC || q.p.slice(0, 6).every(v => Math.hypot(v[0] - spawnC![0], v[1] - spawnC![1]) > 40);
  // patrols (bounded globally)
  const live = sols.filter(q => q.tile && !q.lmk && q.state !== 'dead').length;
  const nP =
    big.length && live < DBUDGET.solCap ? Math.min(DBUDGET.patrol, (r() < 0.6 ? 1 : 0) + (r() < 0.3 ? 1 : 0)) : 0;
  for (let j = 0; j < nP; j++) {
    const q = big[Math.floor(r() * big.length)];
    if (dead[GARRISON + j] || q.p.length < 2 || !farFromSpawn(q as any)) continue;
    rec.sols.push(dSoldier(t.key, GARRISON + j, q.p.slice(0, 6) as V2[], -1));
  }
  // v22.11 daytime: one extra patrol per tile (inactive during curfew, when flashlights + drones take over)
  if (big.length && live + nP < DBUDGET.solCap && r() < 0.55) {
    const q = big[Math.floor(r() * big.length)];
    if (!dead[GARRISON + 2] && q.p.length >= 2 && farFromSpawn(q as any)) {
      const ds = dSoldier(t.key, GARRISON + 2, q.p.slice(0, 6).reverse() as V2[], -1);
      ds.day = true;
      rec.sols.push(ds);
    }
  }
  // v24.46 a landmark post's guards, on its centre's tile (no number is drawn for them)
  if (!MP)
    for (const P of posts)
      if (postKey(P) === t.key)
        P.guards.forEach((g, k) => {
          if (dead[POST_TID + k]) return;
          const s = dSoldier(t.key, POST_TID + k, [g, g], -1, g);
          s.lmk = P.id;
          rec.sols.push(s);
        });
  reclaimDressTile(t); // v24.18
}
function onTileUnload(key: string) {
  const rec = dTile.get(key);
  if (!rec) return;
  for (const [e, live] of dClut) if (e.key === key) dropDClut(e, live);
  for (const q of rec.sols) {
    scene.remove(q.rig.root);
    scene.remove(q.cone);
    const i = sols.indexOf(q);
    if (i >= 0) sols.splice(i, 1);
  }
  const c: Record<number, Record<string, number>> = { ...(district.saved[key]?.c || {}) };
  for (const q of rec.conts) {
    c[+q.id.split(':')[1]] = q.items;
    q.mesh.parent?.remove(q.mesh);
    const i = conts.indexOf(q);
    if (i >= 0) conts.splice(i, 1);
  }
  if (rec.conts.length) district.save(key, 'c', c);
  for (const m of rec.marks) {
    scene.remove(m);
    if (m.userData.ownGeo) (m as THREE.Mesh).geometry.dispose(); // v24.18 reclaimed-district dressing
  }
  for (const cp of rec.cps) {
    const i = checkpoints.indexOf(cp);
    if (i >= 0) checkpoints.splice(i, 1);
  }
  dTile.delete(key);
}

// ---------- player role, drivable vehicles, streamed road detail, traffic ----------
let ROLE: Role = roleById('courier');
function roadWAt(x: number, z: number) {
  let best = 1e9,
    w = 0;
  for (const r of roads) {
    const hw = ROADW[r.t.replace('_link', '')] ?? 3;
    for (let i = 0; i < r.p.length - 1; i++) {
      const [ax, az] = r.p[i],
        [bx, bz] = r.p[i + 1];
      const dx = bx - ax,
        dz = bz - az,
        l2 = dx * dx + dz * dz || 1;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1);
      const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
      if (d < best) {
        best = d;
        w = hw;
      }
    }
  }
  return best < w / 2 + 1.5 ? w : 0;
}
const drive = new DriveSystem({
  scene,
  bldAt: (x, z) => bldAt(x, z),
  noise: (x, z, r) => noise(x, z, r),
  log: (m, c) => log(m, c || '#ddd'),
  power: () => UT.power,
  armor: () => (armor ? armor.list.map((a: any) => a.g.position) : []),
  // v24.40 a teammate beside the player hot-wires and repairs for them (never `ride`: that is the driver's own)
  skills: () =>
    mates.length ? { ...ROLE.skills, lockpick: teamSkill('lockpick'), repair: teamSkill('repair') } : ROLE.skills,
  inv: () => player.inv,
  hurt: n => {
    player.hp -= n;
    for (const m of mates) if (m.car && m.st === 0) mateRide(m, n); // v24.42 the passengers too
  },
  roadW: roadWAt,
  roofAt: (x, z) => roofAt(x, z),
  canLand: (x, z) => walkable(x, z) && roofAt(x, z) <= 0,
  // v24.34 anywhere over the districts (it was a circle of 2.4 km round the core)
  inMap: (x, z) => x > WORLD.minx && x < WORLD.maxx && z > WORLD.minz && z < WORLD.maxz,
  rotorSound: (rate, dt) => {
    rotorT -= dt;
    if (rotorT <= 0 && rate > 0.2) {
      rotorT = 1.05;
      AU.rotor(0, 1.2);
    }
  },
});
const roadT = new RoadTiles({
  scene,
  base: import.meta.env.BASE_URL,
  bldAt: (x, z) => bldAt(x, z),
  power: () => UT.power,
  war: () => !PRO.on || PRO.stage >= 2,
  addSeg: s => addSeg(s as Seg),
  removeSeg: s => removeSeg(s as Seg),
});
const JN = new Set<string>();
const jk = (x: number, z: number) => Math.round(x) + ',' + Math.round(z);
function buildJunctions() {
  const cnt = new Map<string, number>();
  for (const r of roads)
    for (const q of r.p) {
      const k = jk(q[0], q[1]);
      cnt.set(k, (cnt.get(k) || 0) + 1);
    }
  for (const [k, n] of cnt) if (n >= 2) JN.add(k);
}
const traffic = new Traffic({
  scene,
  junction: (x, z) => JN.has(jk(x, z)),
  green: (ux, uz) => roadT.green(ux, uz),
  player: () => player.pos,
  others: () => mates.filter(m => m.st === 0 && !m.car).map(m => ({ x: m.pos.x, z: m.pos.z })), // v24.42
  bldAt: (x, z) => bldAt(x, z),
  abandon: (kind, x, z, hd) => {
    const v = drive.spawn(kind, x, z, hd, Math.random, { key: Math.random() < 0.6 });
    if (!SPEC[kind].two) {
      const c = makeCont(
        'ab' + v.id,
        [x, z],
        'crate',
        undefined,
        Math.random() < 0.5 ? { water: 1, snack: 1 } : { tissue: 1, coffee: 1, bandage: 1 },
      );
      c.label = '棄置車內的物品';
      c.mesh.visible = false;
    }
  },
});
// ---- multiplayer glue (v20, local server only) ----
let net: import('../net/net').Net | null = null;
function soonToast(t: string) {
  let el = document.getElementById('soontoast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'soontoast';
    document.body.appendChild(el);
  }
  el.textContent = t;
  el.classList.add('on');
  clearTimeout((el as any)._t);
  (el as any)._t = setTimeout(() => el!.classList.remove('on'), 2200);
}
let MP: { base: string; code: string } | null = null;
const remRigs = new Map<string, Rig>(),
  enRigs = new Map<number, Rig>();
const lootRigs = new Map<string, THREE.Mesh>();
const coopActive = () => MP && net?.s?.coop === 2;
const remPrev = new Map<string, [number, number]>();
function syncServerVitals() {
  const own = MP && net?.s?.players[net.you];
  if (!own) return;
  player.hp = clamp(own.hp, 0, 100);
  if (coopActive() && own.inv) {
    const inventoryChanged = JSON.stringify(player.inv) !== JSON.stringify(own.inv);
    player.inv = { ...own.inv };
    if (inventoryChanged && panelOpen) renderPanel();
    // Equipment intent is sent separately; server never accepts unowned weapons.
    if (player.equip && !own.inv[player.equip]) player.equip = own.weapon || '';
  }
  player.bleed = false; // The prototype server has no separate bleeding state.
  if (own.hp <= 0 && !dead) die();
}
function syncHeldWeapon() {
  net?.equip(player.equip);
}
async function startNet() {
  if (!MP) return;
  const { Net } = await import('../net/net');
  net = new Net(MP.base, {
    onState: () => {
      syncServerVitals();
      if (!dead) syncHeldWeapon();
      const h = document.getElementById('mphud');
      if (h && net?.s && Object.values(net.s.players).filter(p => p.on).length < 2)
        h.textContent = tr(
          '🌐 等待第二位玩家載入・共享敵人暫停',
          '🌐 Waiting for a second loaded player · sentries paused',
        );
    },
    onStatus: t => {
      const h = document.getElementById('mphud');
      if (h) h.textContent = '🌐 ' + t;
    },
    onCorrect: (x, z) => {
      if (!drive.cur) {
        player.pos.x = x;
        player.pos.z = z;
      }
    },
    onLog: l => {
      const m = l[l.length - 1];
      if (m) log('🌐 ' + m, '#8cf');
    },
  });
  const hud = document.createElement('div');
  hud.id = 'mphud';
  document.body.appendChild(hud);
  const leave = document.createElement('button');
  leave.id = 'mpleave';
  leave.textContent = tr('離開多人房間', 'Leave multiplayer');
  leave.onclick = () => {
    net?.leave();
    location.href = location.pathname;
  };
  document.body.appendChild(leave);
  (window as any).__game.net = net;
  try {
    await net.join(MP.code, {
      name: ROLE.names[player.rig.f ? 1 : 0],
      role: ROLE.id,
      g: player.rig.f ? 'f' : 'm',
      x: player.pos.x,
      z: player.pos.z,
    });
  } catch (e) {
    hud.textContent = tr('🌐 連線失敗：', '🌐 Connection failed: ') + (e as Error).message;
  }
}
/** co-op: the footprint box of the core building we stand in while its door is shut (server keeps sentries out) */
function coopShelter(): [number, number, number, number] | undefined {
  if (drive.cur || up) return;
  const b = bldAt(player.pos.x, player.pos.z);
  const d = b?.door as LiveDoor | undefined;
  if (!b || !d || (d.open && !d.barricaded)) return;
  return [b.minx, b.minz, b.maxx, b.maxz];
}
function netFrame(dt: number) {
  if (!net || !net.s) return;
  net.update(dt, player.pos.x, player.pos.z, !!drive.cur, coopShelter());
  syncHeldWeapon();
  const s = net.s;
  for (const p of Object.values(s.players)) {
    if (p.id === net.you) continue;
    let r = remRigs.get(p.id);
    if (!r) {
      const rl = roleById(p.role);
      r = makeRig({ gender: p.g, ...rl.look[p.g], outfit: rl.id });
      scene.add(r.root);
      remRigs.set(p.id, r);
    }
    setWeapon(r, p.weapon || '');
    const q = net.remote(p.id) || [p.x, p.z];
    const pv = remPrev.get(p.id) || q;
    const sp = Math.hypot(q[0] - pv[0], q[1] - pv[1]) / Math.max(dt, 1e-3);
    remPrev.set(p.id, q);
    r.root.position.set(q[0], 0, q[1]);
    if (sp > 0.2) r.root.rotation.y = Math.atan2(q[0] - pv[0], q[1] - pv[1]);
    r.root.visible = p.on;
    animate(r, p.hp <= 0 ? 'death' : sp > 4 ? 'run' : sp > 0.3 ? 'walk' : 'idle', sp, dt);
  }
  for (const [id, r] of remRigs)
    if (!s.players[id]) {
      scene.remove(r.root);
      remRigs.delete(id);
    }
  for (const e of s.enemies) {
    let r = enRigs.get(e.id);
    if (!r) {
      r = makeRig({ gender: 'm', hair: 0x111111, top: 0x4c5733, bottom: 0x4c5733, shoes: 0x111111, soldier: true });
      scene.add(r.root);
      enRigs.set(e.id, r);
    }
    const o = r.root.position;
    const dx = e.x - o.x,
      dz = e.z - o.z;
    const sp = Math.hypot(dx, dz) / Math.max(dt, 1e-3);
    o.x += dx * Math.min(1, dt * 10);
    o.z += dz * Math.min(1, dt * 10);
    if (Math.hypot(dx, dz) > 0.02) r.root.rotation.y = Math.atan2(dx, dz);
    animate(r, e.hp <= 0 ? 'death' : sp > 2 ? 'run' : sp > 0.2 ? 'walk' : 'idle', Math.min(sp, 4), dt);
  }
  if (coopActive()) {
    for (const [id, loot] of Object.entries(s.loot || {})) {
      let marker = lootRigs.get(id);
      if (!marker) {
        marker = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, 0.45, 0.45),
          new THREE.MeshBasicMaterial({ color: 0x55ffcc }),
        );
        marker.position.set(loot.x, 0.35, loot.z);
        scene.add(marker);
        lootRigs.set(id, marker);
      }
      marker.visible = !s.looted[id];
    }
  }
  const h = document.getElementById('mphud');
  if (h && Object.values(s.players).filter(p => p.on).length < 2)
    h.textContent = tr(
      '🌐 等待第二位玩家載入・共享敵人暫停',
      '🌐 Waiting for a second loaded player · sentries paused',
    );
  else if (h && net.status.startsWith(tr('房間', 'Room')))
    h.textContent =
      getLanguage() === 'en'
        ? `🌐 ${net.status} | ${Object.values(s.players).filter(p => p.on).length}/4 players | tick ${s.tick} | ${(net.bytes / 1024).toFixed(0)} kB received`
        : `🌐 ${net.status}｜${Object.values(s.players).filter(p => p.on).length}/4 人｜tick ${s.tick}｜${(net.bytes / 1024).toFixed(0)} kB 收`;
}
function netAttack() {
  if (!net?.s) return;
  let best = -1,
    bd = coopActive() ? ITEMS[net.s.players[net.you]?.weapon || '']?.range || 1.1 : 1.9;
  for (const e of net.s.enemies) {
    if (e.hp <= 0) continue;
    const d = Math.hypot(e.x - player.pos.x, e.z - player.pos.z);
    if (d < bd) {
      bd = d;
      best = e.id;
    }
  }
  if (best >= 0) net.cmd({ t: 'attack', target: best } as any);
}
const WRECK_LOOT: [string, number][][] = [
  [
    ['water', 1],
    ['snack', 1],
  ],
  [
    ['bandage', 1],
    ['tissue', 1],
  ],
  [['gas', 2]],
  [
    ['patch', 1],
    ['hose', 1],
  ],
  [
    ['coffee', 1],
    ['noodle', 1],
  ],
  [['carbat', 1]],
];
/** v24.22 PLA vehicles left where they stopped: on the wide roads, far enough from the start that it takes finding them */
function spawnAbandonedArmor(c: V2) {
  let sd = 4177;
  const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const kinds: DKind[] = ['mengshi', 'zbl08', 'zbd05', 'ztd05', 'mengshi', 'zbl08'];
  const spots: { x: number; z: number; hd: number; d: number }[] = [];
  for (const rd of roads) {
    const w = ROADW[rd.t.replace('_link', '')] ?? 3;
    if (w < 9) continue;
    for (let i = 0; i < rd.p.length - 1; i++) {
      const [ax, az] = rd.p[i],
        [bx, bz] = rd.p[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 18) continue;
      const ux = (bx - ax) / L,
        uz = (bz - az) / L;
      const x = (ax + bx) / 2 - uz * (w / 2 - 2),
        z = (az + bz) / 2 + ux * (w / 2 - 2);
      const d = Math.hypot(x - c[0], z - c[1]);
      if (d > 130 && d < 560 && !bldAt(x, z) && !onLandmark(x, z)) spots.push({ x, z, hd: Math.atan2(ux, uz), d });
    }
  }
  spots.sort((a, b) => a.d - b.d);
  for (let i = 0; i < kinds.length && spots.length; i++) {
    // spread out along the distance from the start
    const q = spots[Math.floor(((i + r() * 0.8) / kinds.length) * spots.length)];
    const v = drive.spawn(kinds[i], q.x, q.z, q.hd, r);
    if (drive.blocked(v, q.x, q.z, v.hd)) {
      scene.remove(v.g);
      drive.list.pop();
    }
  }
}
function spawnDrivables(c: V2) {
  let sd = 977;
  const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  let n = 0,
    bus = 0,
    gb = 0,
    dock = 0;
  const segs: [number, number, number, number, number][] = [];
  for (const rd of roads) {
    const w = ROADW[rd.t.replace('_link', '')] ?? 3;
    if (w < 4) continue;
    for (let i = 0; i < rd.p.length - 1; i++) {
      const [ax, az] = rd.p[i],
        [bx, bz] = rd.p[i + 1];
      const mx = (ax + bx) / 2,
        mz = (az + bz) / 2;
      const d = Math.hypot(mx - c[0], mz - c[1]);
      if (d < 190 && Math.hypot(bx - ax, bz - az) > 8) segs.push([ax, az, bx, bz, w]);
    }
  }
  segs.sort(() => r() - 0.5);
  for (const [ax, az, bx, bz, w] of segs) {
    if (bus || w < 9) continue;
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 16) continue;
    const ux = (bx - ax) / L,
      uz = (bz - az) / L;
    const x = (ax + bx) / 2 - uz * (w / 2 - 1.6),
      z = (az + bz) / 2 + ux * (w / 2 - 1.6);
    if (bldAt(x, z) || onLandmark(x, z)) continue;
    const v = drive.spawn('bus', x, z, Math.atan2(ux, uz), r);
    if (drive.blocked(v, x, z, v.hd)) {
      scene.remove(v.g);
      drive.list.pop();
      continue;
    }
    bus = 1;
  }
  for (const [ax, az, bx, bz, w] of segs) {
    if (n > 46) break;
    const L = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / L,
      uz = (bz - az) / L,
      nx = -uz,
      nz = ux;
    const hd = Math.atan2(ux, uz);
    const big = w >= 9;
    let kind: DKind = big
      ? (['taxi', 'sedan', 'sedan', 'van', 'kei', 'scooter', 'moto', 'delivery'] as DKind[])[Math.floor(r() * 8)]
      : (['scooter', 'scooter', 'escooter', 'moto', 'delivery', 'basket', 'kei'] as DKind[])[Math.floor(r() * 7)];
    if (big && !bus && r() < 0.3) {
      kind = 'bus';
      bus = 1;
    } else if (!gb && r() < 0.15) {
      kind = 'garbage';
      gb = 1;
    }
    const t = 0.25 + r() * 0.5,
      side = r() < 0.5 ? 1 : -1;
    const two = ['scooter', 'escooter', 'moto', 'delivery', 'basket'].includes(kind);
    const off = two ? w / 2 - 0.5 : w / 2 - 1.3;
    if (big && dock < 1 && r() < 0.25) {
      dock++;
      for (let k = 0; k < 4; k++) {
        const x = ax + ux * (L * t + k * 0.9) + nx * (w / 2 + 0.6) * side,
          z = az + uz * (L * t + k * 0.9) + nz * (w / 2 + 0.6) * side;
        if (bldAt(x, z)) continue;
        const v = drive.spawn('ubike', x, z, hd + Math.PI / 2, r, { docked: true });
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.9, 0.12),
          new THREE.MeshStandardMaterial({ color: 0x2a9a8a }),
        );
        post.position.set(x + Math.sin(hd + Math.PI / 2) * 0.7, 0.45, z + Math.cos(hd + Math.PI / 2) * 0.7);
        scene.add(post);
        void v;
        n++;
      }
      continue;
    }
    const x = ax + ux * L * t + nx * off * side,
      z = az + uz * L * t + nz * off * side;
    if (bldAt(x, z)) continue;
    const v = drive.spawn(
      kind,
      x,
      z,
      two ? hd + (Math.PI / 2) * (r() < 0.7 ? 1 : 0) : hd + (r() < 0.5 ? Math.PI : 0),
      r,
    );
    if (drive.blocked(v, x, z, v.hd)) {
      scene.remove(v.g);
      drive.list.pop();
      continue;
    }
    n++;
  }
}
let lastHp = 100;
let parks: any = null;
let coreLots: LotResult | null = null;
let gmap: GameMap | null = null;
function mapIntelOutposts(lbl: string) {
  if (!gmap) return;
  checkpoints.forEach((c, i) => gmap!.intel('out' + i, c[0], c[1], 'out', lbl));
}
// ---------- weather: rain (visual drops, wet ground, optional sound) + rain buckets ----------
const WX = { rainNext: 15 * 60, rainUntil: 0, wet: 0, amt: 0, int: 1, soak: 0 };
// v24.11 台北的雨: splashes, 騎樓 eave curtains, lightning; the clear umbrella; getting soaked
const rainFx = new RainFx({ indoorAt: (x, z) => indoorAt(x, z), groundY: (x, z) => walkH(x, z) });
const umbrella = makeUmbrella();
umbrella.visible = false;
let umbOpen = false,
  umbHold = 0,
  soakTold = false,
  sneezeT = 12,
  sneezes = 0;
/** on the street map: not upstairs, not underground */
const onStreet = () => !UP.isUp(player.pos.x) && !inMetro(player.pos.z);
const NR = 2500;
const rainPos = new Float32Array(NR * 6);
const rainG = new THREE.BufferGeometry();
rainG.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainMesh = new THREE.LineSegments(
  rainG,
  new THREE.LineBasicMaterial({ color: 0xaabbcc, transparent: true, opacity: 0, depthWrite: false }),
);
rainMesh.frustumCulled = false;
for (let i = 0; i < NR; i++) {
  const x = (Math.random() - 0.5) * 70,
    y = Math.random() * 30,
    z = (Math.random() - 0.5) * 70;
  rainPos.set([x, y, z, x + 0.05, y + 0.7, z + 0.05], i * 6);
}
let rainAudio: { g: GainNode } | null = null;
function startRainAudio() {
  try {
    const ac = new AudioContext();
    markMusic(ac);
    const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5 + (Math.random() * 2 - 1) * 0.04;
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1800;
    const g = ac.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(ac.destination);
    src.start();
    rainAudio = { g };
  } catch {
    /* audio optional */
  }
}
const raining = () => gameMin < WX.rainUntil;
const bucketMat = new THREE.MeshStandardMaterial({ color: 0x2a6ab8, roughness: 0.5 });
const waterTopMat = new THREE.MeshStandardMaterial({ color: 0x6a8aa0, roughness: 0.1, metalness: 0.3 });
// ---------- v24.38 rain buckets on rooftops stay with their building ----------
// Every upper floor and roof is built at the same place off the map (UP_O): a bucket left on one roof stood in that
// space, and showed up in the next building's room or on its roof. A bucket put on a roof now belongs to that roof: it
// is made when the player goes up to it, put away when they come down, and catches the rain in between all the same.
type Pail = { id: string; key: string; at: V2; items: Record<string, number>; rain: number };
/** the buckets on rooftops, where they stand on the map (saved with the survival state) */
let pails: Pail[] = [];
/** the bucket containers of the roof the player is on */
let pailConts: Cont[] = [];
/** a building, for what stays on its roof */
const roofKey = (b: Bld | DEnter) => (isDEnter(b) ? `d${b.key}#${b.bi}` : `c${b.id}`);
/** put this roof's buckets out (off is where the roof is built: UP_O − the building's middle) */
function pailsOut(b: Bld | DEnter, off: V2) {
  const k = roofKey(b);
  pailConts = pails
    .filter(q => q.key === k)
    .map(q => {
      const c = makeBucket(q.id, [q.at[0] + off[0], q.at[1] + off[1]], q.items);
      (c as any).rain = q.rain;
      (c as any).pail = q;
      return c;
    });
}
/** and away again, with what they caught */
function pailsIn() {
  for (const c of pailConts) {
    const q = (c as any).pail as Pail;
    q.items = c.items;
    q.rain = (c as any).rain || 0;
    c.mesh.parent?.remove(c.mesh);
    const i = conts.indexOf(c);
    if (i >= 0) conts.splice(i, 1);
  }
  pailConts = [];
}
// (v24.38 one set of shapes for every bucket: the ones on a roof are made again each time the player goes up)
const bucketGeo = {
  body: new THREE.CylinderGeometry(0.3, 0.24, 0.48, 14, 1, true),
  bot: new THREE.CircleGeometry(0.24, 14).rotateX(-Math.PI / 2),
  top: new THREE.CircleGeometry(0.28, 14).rotateX(-Math.PI / 2),
};
function makeBucket(id: string, p: V2, items: Record<string, number> = {}) {
  const c = makeCont(id, p, 'crate', undefined, items);
  (c.mesh.parent || scene).remove(c.mesh);
  const m = new THREE.Group();
  const body = new THREE.Mesh(bucketGeo.body, bucketMat);
  body.position.y = 0.24;
  const bot = new THREE.Mesh(bucketGeo.bot, bucketMat);
  bot.position.y = 0.01;
  const top = new THREE.Mesh(bucketGeo.top, waterTopMat);
  top.name = 'w';
  m.add(body, bot, top);
  bucketMat.side = THREE.DoubleSide;
  m.position.set(p[0], 0, p[1]);
  m.traverse(o => (o.castShadow = true));
  scene.add(m);
  c.mesh = m as any;
  c.label = '雨水桶';
  (c as any).rain = 0;
  // (v24.38 nothing to find in a bucket in the dark: a roof's bucket is made again on every trip up, and gave the
  // night search's extra find each time)
  (c as any).seen = 1;
  return c;
}
function updateWeather(dt: number, gm: number) {
  if (gameMin >= WX.rainNext && !raining()) {
    // v24.11 an afternoon brings the 西北雨 (short, violent, thunder); other hours a long grey drizzle
    const hr = (gameMin / 60) % 24;
    const storm = hr >= 13 && hr < 19;
    WX.int = storm ? 0.82 + rnd() * 0.18 : 0.3 + rnd() * 0.25;
    WX.rainUntil = gameMin + 60 * (storm ? 1 + rnd() * 1.5 : 2 + rnd() * 4);
    WX.rainNext = WX.rainUntil + 60 * (8 + rnd() * 28);
    log(
      storm
        ? tr(
            '⛈ 午後的西北雨說來就來，雨大到看不清對街。外面的水桶會接到雨水。',
            '⛈ The afternoon downpour comes all at once; you can barely see across the street. Buckets outside will collect rainwater.',
          )
        : tr(
            '🌧 開始飄起毛毛雨。外面的水桶會接到雨水。',
            '🌧 A fine drizzle begins. Buckets outside will collect rainwater.',
          ),
      '#9fd0ff',
    );
  }
  const r = raining();
  WX.amt += ((r ? WX.int : 0) - WX.amt) * Math.min(1, dt * 0.5);
  WX.wet = clamp(WX.wet + (r ? gm * 1.5 * (0.4 + 0.6 * WX.int) : -gm * 0.25), 0, 1);
  if (r) {
    // (v24.38 the buckets on rooftops that are not out right now catch the rain too)
    for (const q of pails) {
      if (pailConts.some(c => (c as any).pail === q)) continue;
      q.rain += gm;
      if (q.rain >= 0.75) {
        q.rain = 0;
        if ((q.items.rainwater || 0) < 6) q.items.rainwater = (q.items.rainwater || 0) + 1;
      }
    }
  }
  if (r)
    for (const c of conts)
      if (c.label === '雨水桶' && !inMetro(c.p[1])) {
        (c as any).rain += gm;
        if ((c as any).rain >= 0.75) {
          (c as any).rain = 0;
          if ((c.items.rainwater || 0) < 6) c.items.rainwater = (c.items.rainwater || 0) + 1;
        }
      }
  for (const c of conts)
    if (c.label === '雨水桶') {
      const w = (c.mesh as any).getObjectByName?.('w');
      if (w) {
        w.position.y = 0.04 + 0.4 * Math.min(1, (c.items.rainwater || 0) / 6);
        w.visible = !!c.items.rainwater;
      }
    }
  (rainMesh.material as THREE.LineBasicMaterial).opacity = WX.amt * 0.5;
  // v24.11 no rain falling inside an upstairs room or a metro station
  const street = onStreet();
  rainMesh.visible = WX.amt > 0.02 && street;
  if (rainMesh.visible) {
    rainMesh.position.set(player.pos.x, 0, player.pos.z);
    // drizzle: fewer, slower drops; the downpour slants in gusts
    rainG.setDrawRange(0, Math.round(NR * (0.25 + 0.75 * WX.int)) * 2);
    const fall = dt * (12 + 10 * WX.int);
    const gust = Math.sin(performance.now() * 0.00013) * 2.6 * WX.int,
      dx = gust * dt,
      lean = 0.05 - gust * 0.06;
    for (let i = 0; i < NR; i++) {
      const o = i * 6;
      rainPos[o + 1] -= fall;
      rainPos[o + 4] -= fall;
      let x = rainPos[o] + dx;
      if (x > 35) x -= 70;
      else if (x < -35) x += 70;
      rainPos[o] = x;
      rainPos[o + 3] = x + lean;
      if (rainPos[o + 1] < 0) {
        rainPos[o + 1] += 30;
        rainPos[o + 4] += 30;
      }
    }
    rainG.attributes.position.needsUpdate = true;
  }
  rainFx.update(dt, WX.amt, WX.int, player.pos.x, player.pos.z, street);
  const wet = WX.wet;
  roadMat.roughness = 0.95 - wet * 0.65;
  roadMat.metalness = wet * 0.25;
  roadMat.color.setScalar(1 - wet * 0.35);
  groundMat.roughness = 1 - wet * 0.55;
  groundMat.color.setScalar(1 - wet * 0.3);
  decay?.setWet(WX.wet);
  if (rainAudio) rainAudio.g.gain.value = WX.amt * 0.12;
}
/** v24.11 the clear umbrella opens over your head when you are out in the rain (it closes while you fight) */
function umbrellaTick() {
  const r = player.rig;
  if (!r) return;
  if (umbrella.parent !== r.body) r.body.add(umbrella);
  // real time: closed for 1.2 s after the last shot / swing / shove / vault
  if (r.shootT > 0 || r.meleeT > 0 || r.shoveT > 0 || r.vaultT > 0) umbHold = performance.now() + 1200;
  umbOpen =
    !!player.inv.umbrella &&
    WX.amt > 0.12 &&
    !dead &&
    !player.sleeping &&
    !drive.cur &&
    performance.now() > umbHold &&
    player.anim !== 'loot' &&
    onStreet() &&
    !indoorAt(player.pos.x, player.pos.z);
  umbrella.visible = umbOpen;
  if (!umbOpen) return;
  umbrella.position.set(0.2, 2.02, 0.2);
  // left forearm raised to hold the shaft
  r.uaL.rotation.x = -0.5;
  r.uaL.rotation.z = -0.08;
  r.laL.rotation.x = -2.2;
}
/** v24.11 out in the rain you get soaked; soaked you tire faster, and at night you shiver and sneeze */
function soakTick(dt: number, gm: number) {
  const out = onStreet() && !indoorAt(player.pos.x, player.pos.z) && !drive.cur;
  const home = surv.home && Math.hypot(player.pos.x - surv.home[0], player.pos.z - surv.home[1]) < 14;
  if (raining() && out) {
    const gear = (umbOpen ? 0.2 : 1) * (player.inv.poncho ? 0.25 : 1);
    WX.soak = Math.min(1, WX.soak + gm * 3 * WX.int * gear);
  } else WX.soak = Math.max(0, WX.soak - gm * (home ? 2.5 : out ? 0.5 : 1));
  if (WX.soak >= 0.6) {
    player.fatigue += gm * 2;
    if (!soakTold) {
      soakTold = true;
      log(
        player.inv.umbrella || player.inv.poncho
          ? tr(
              '你全身濕透了。進騎樓或屋簷下躲一下吧。',
              'You are soaked through. Get under an arcade or a roof for a while.',
            )
          : tr(
              '你全身濕透了。進騎樓躲雨，或到便利商店找把傘、一件輕便雨衣。',
              'You are soaked through. Shelter under an arcade, or find an umbrella or a poncho in a convenience store.',
            ),
        '#9fd0ff',
      );
    }
  } else if (WX.soak < 0.3) soakTold = false;
  // shivering: a sneeze now and then, and the occupation troops can hear it
  if (WX.soak >= 0.6 && (isNight() || WX.soak > 0.9) && !player.sleeping && (sneezeT -= dt) <= 0) {
    sneezeT = 25 + Math.random() * 35;
    sneezes++;
    log(tr('哈啾！——你冷得直打哆嗦。', 'Achoo! You are shivering with cold.'), '#9cf');
    noise(player.pos.x, player.pos.z, 14, true);
  }
}
// ---------- airdrop ----------
let smoke: THREE.Points | null = null;
let dropCont: Cont | null = null;

// ---------- 聯絡人 informant + boat route ----------
type InfState = {
  fake: boolean;
  anc: number;
  spot: number;
  talked: number;
  rvT: number;
  scouted: number;
  saw: number;
  verified: number;
  trap: number;
  esc: number;
  hid: V2 | null;
  caught: number;
  elder: number;
  done: number;
  /** v24.47 the area the resistance raided on the false contact's word (taken back with some of its soldiers still
   *  alive, so a reload could not tell it from the soldiers alone) */
  lib?: number;
};
let INF: InfState = {
  fake: false,
  anc: 0,
  spot: 0,
  talked: 0,
  rvT: 0,
  scouted: 0,
  saw: 0,
  verified: 0,
  trap: 0,
  esc: 0,
  hid: null,
  caught: 0,
  elder: 0,
  done: 0,
};
let infRig: Rig | null = null,
  elderRig: Rig | null = null;
let infPos: V2 = [0, 0],
  elderPos: V2 = [0, 0];
let RV: { p: V2; n: string }[] = [];
let trapT = 0,
  trapSols: Sol[] = [];
const infFx: THREE.Object3D[] = [];
const ANC = [
  tr('龍山寺廟口', 'Longshan Temple entrance'),
  tr('柑仔店後巷', 'Alley behind the corner shop'),
  tr('鄰里公園', 'Neighborhood park'),
];
function freeNear(p: V2, r = 3): V2 {
  for (let k = 0; k < 300; k++) {
    const a = k * 2.4,
      d = ((k * 0.15) % r) + 0.5;
    const q: V2 = [p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d];
    if (!bldAt(q[0], q[1]) && !bldAt(q[0] + 0.8, q[1]) && !bldAt(q[0], q[1] + 0.8)) return q;
  }
  return p;
}
function setupInformant(st: V2, first: boolean) {
  if (first)
    INF = {
      ...INF,
      fake: Math.random() < 0.3,
      anc: Math.floor(Math.random() * 3),
      spot: Math.floor(Math.random() * 3),
    };
  const z0 = st[1];
  RV = [
    [tr('淡水河岸', 'Tamsui River bank'), -220, -70],
    [tr('碼頭（大稻埕式）', 'Wharf (Dadaocheng style)'), -70, 70],
    [tr('萬華河堤缺口', 'Gap in the Wanhua levee'), 70, 220],
  ].map(([n, a, b]) => {
    let best: V2 | null = null;
    for (const r of roads)
      for (const q of r.p)
        if (
          q[1] - z0 > (a as number) &&
          q[1] - z0 < (b as number) &&
          q[0] > bounds.minx + 8 &&
          !bldAt(q[0], q[1]) &&
          (!best || q[0] < best[0])
        )
          best = q;
    return { n: n as string, p: freeNear(best || [bounds.minx + 20, z0]) };
  });
  const near = roads
    .flatMap(r => r.p)
    .filter(q => Math.hypot(q[0] - st[0], q[1] - st[1]) > 25 && Math.hypot(q[0] - st[0], q[1] - st[1]) < 90);
  const pk = parks?.clusters?.[0] as V2 | undefined;
  const base: V2 =
    INF.anc === 2 && pk
      ? pk
      : near.length
        ? near[Math.floor(hh2i(INF.anc * 7 + 3) * near.length)]
        : [st[0] + 20, st[1]];
  infPos = INF.hid || freeNear(base);
  elderPos = freeNear([st[0] + 9, st[1] - 6]);
  infRig = spawnRig({
    gender: 'm',
    hair: 0x1a1a1a,
    top: 0x4a4038,
    bottom: 0x2a2a30,
    shoes: 0x202020,
    jacket: 0x3a3428,
  });
  infRig.root.position.set(infPos[0], 0, infPos[1]);
  elderRig = spawnRig({ gender: 'm', hair: 0xcccccc, top: 0xe8e2d4, bottom: 0x3a4050, shoes: 0x6a5a40 });
  elderRig.root.position.set(elderPos[0], 0, elderPos[1]);
  if (INF.caught || INF.done) infRig.root.visible = false;
}
const hh2i = (n: number) => {
  const x = Math.sin(n * 91.7 + 13.1) * 43758.5;
  return x - Math.floor(x);
};
const hhmm = (m: number) =>
  getLanguage() === 'en'
    ? `Day ${Math.floor(m / 1440) + 1} ${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:00`
    : `第 ${Math.floor(m / 1440) + 1} 天 ${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:00`;
function dlg(title: string, text: string, btns: [string, () => void][]) {
  let d = document.getElementById('dlg');
  if (!d) {
    d = document.createElement('div');
    d.id = 'dlg';
    document.body.appendChild(d);
  }
  d.innerHTML = `<b>${title}</b><p>${text}</p><div></div>`;
  const bx = d.lastElementChild!;
  for (const [l, f] of btns.concat([[tr('離開', 'Leave'), () => {}]])) {
    const b = document.createElement('button');
    b.textContent = l;
    b.onclick = () => {
      d!.remove();
      f();
    };
    bx.appendChild(b);
  }
}
function rvLine() {
  const r = RV[INF.spot];
  const sec = sectorNames[sectorOf(r.p[0], r.p[1])] || tr('萬華', 'Wanhua');
  return INF.fake
    ? getLanguage() === 'en'
      ? `${hhmm(INF.rvT)}, ${r.n}. Take “Wanhua Zhongzheng 1st Road”—it is fastest. Just past the third traffic light. <b>Come alone and leave all your weapons behind</b>. No guns on the boat. Tell no one.`
      : `${hhmm(INF.rvT)}，${r.n}。走「萬華中正一路」最快，過了第三個紅綠燈就到。<b>一個人來，武器全部留下</b>，帶槍的船不載。別跟任何人說。`
    : (getLanguage() === 'en'
        ? `${hhmm(INF.rvT)}, ${r.n} (near ${sec}). From the end of Xiyuan Road, take Huanhe South Road. Pass the floodgate and follow the levee down—it is under the metal sheet. The boat waits only ten minutes. Bring water, medicine, and your knife.`
        : `${hhmm(INF.rvT)}，${r.n}（${sec}一帶）。從西園路尾走環河南路，過了水門沿堤防往下，鐵板下面就是。船只等十分鐘，水和藥帶在身上，刀也帶著。`) +
        // v24.42 the real contact knows you are not alone; the false one still says to come alone
        (mates.some(m => m.st !== 2)
          ? tr(
              '你身邊的人也一起帶來，橡皮艇擠得下，別落下誰。',
              ' Bring the people with you too. There is room in the boat; leave no one behind.',
            )
          : '');
}
function talkInformant() {
  if (INF.hid && !INF.caught) {
    INF.caught = 1;
    infRig!.root.visible = false;
    const reveal = Math.random() < 0.5;
    addItem('a556', 20);
    if (reveal) {
      INF.fake = false;
      INF.spot = (INF.spot + 1) % 3;
      INF.rvT = nextNight();
      INF.trap = 0;
      INF.esc = 0;
      INF.scouted = 0;
      dlg(
        tr('抓到假聯絡人', 'False contact captured'),
        getLanguage() === 'en'
          ? `He drops to his knees, begging: “I’ll talk! The real boat is at ${RV[INF.spot].n}, at ${hhmm(INF.rvT)}!”`
          : `他跪地求饒：「我說、我說！真的船在 ${RV[INF.spot].n}，${hhmm(INF.rvT)}！」`,
        [],
      );
    } else {
      const sec = Math.min(NSEC - 1, sectorOf(infPos[0], infPos[1]));
      for (const s of sols)
        if (s.sector === sec && s.state !== 'dead' && Math.random() < 0.5) {
          s.state = 'dead';
          s.hp = 0;
          s.mesh.visible = false;
          s.cone.visible = false;
        }
      liberated.add(sec);
      // v24.47 kept in the save: a reload counts the areas again from the fallen soldiers, and this one would revert
      INF.lib = sec;
      dlg(
        tr('抓到假聯絡人', 'False contact captured'),
        getLanguage() === 'en'
          ? `He revealed the occupation outpost in ${sectorNames[sec]}. The underground resistance raided it overnight—<b>${sectorNames[sec]} has been reclaimed!</b>`
          : `他供出了 ${sectorNames[sec]} 的佔領軍前哨位置。地下抵抗網連夜突襲——<b>${sectorNames[sec]} 已奪回！</b>`,
        [],
      );
    }
    return;
  }
  if (INF.done) return;
  if (!INF.talked) {
    INF.talked = 1;
    INF.rvT = nextNight();
  }
  const opts: [string, () => void][] = [];
  if (!INF.verified)
    opts.push([tr('用收音機向「自由之聲」查證', 'Verify with “Voice of Freedom” by radio'), verifyInf]);
  dlg(
    tr('🕶 聯絡人（', '🕶 Contact（') + ANC[INF.anc] + '）',
    tr(
      '「噓——聽說你想離開台北？有艘橡皮艇今晚走淡水河出海。」<br>',
      '“Shh—heard you want to leave Taipei? An inflatable boat is heading out to sea along the Tamsui River tonight.”<br>',
    ) + rvLine(),
    opts,
  );
}
function nextNight() {
  const d = Math.floor(gameMin / 1440) * 1440;
  let t = d + 22 * 60;
  if (gameMin > t - 60) t += 1440;
  return t;
}
function verifyInf() {
  const cost = player.inv.radio
    ? ['radio']
    : ['water', 'can', 'ration', 'noodle', 'cupnoodle', 'rice'].filter(k => player.inv[k]).slice(0, 2);
  if (!player.inv.radio && cost.length < 2) {
    log(
      tr(
        '需要收音機，或兩份食物／水交換頻道時段',
        'You need a radio, or two portions of food / water to trade for the channel and time',
      ),
      '#f99',
    );
    return;
  }
  for (const k of cost) {
    if (--player.inv[k] <= 0) delete player.inv[k];
  }
  INF.verified = 1;
  if (INF.fake) INF.saw = 1;
  phone(
    tr('📻 自由之聲（加密頻道）', '📻 Voice of Freedom (encrypted channel)'),
    INF.fake
      ? tr(
          '我們沒有派人在那裡接應。那個人是佔領軍的假聯絡人——別去，或者……讓他們嚐嚐自己的陷阱。',
          'We sent no one to meet you there. That contact is an occupation plant—stay away, or… turn their own trap against them.',
        )
      : tr('確認：那艘船是我們的人。準時到，祝你平安。', 'Confirmed: that boat is ours. Be there on time. Stay safe.'),
  );
}
function talkElder() {
  INF.elder = 1;
  dlg(
    tr('👴 廟口阿伯', '👴 Old man at the temple'),
    INF.fake
      ? tr(
          '「那個戴鴨舌帽的少年仔？講話不是萬華腔，連華西街在哪都說不清楚，還一直問誰家有槍……你自己卡注意。」',
          '“That young fellow in the cap? He doesn’t sound like he is from Wanhua. Can’t even tell you where Huaxi Street is, and keeps asking who has a gun… Watch yourself.”',
        )
      : tr(
          '「那個人喔，以前在華西街幫人顧攤，嘴巴緊。他講的話可以信。」',
          '“That man? He used to mind stalls on Huaxi Street. Knows how to keep his mouth shut. You can trust him.”',
        ),
    [],
  );
}
function npcInteract() {
  const P = player.pos;
  if (infRig?.root.visible && Math.hypot(P.x - infPos[0], P.z - infPos[1]) < 2.4) {
    talkInformant();
    return true;
  }
  if (elderRig && Math.hypot(P.x - elderPos[0], P.z - elderPos[1]) < 2.4) {
    talkElder();
    return true;
  }
  if (rem?.talk()) return true; // v24.3 國軍殘部
  if (liaisonNear()) {
    talkLiaison(); // v24.4 自衛隊連絡官
    return true;
  }
  if (rescueNear()) {
    rescueTalk(); // v24.8 someone trapped upstairs
    return true;
  }
  return false;
}
function npcPrompt() {
  const P = player.pos;
  if (infRig?.root.visible && Math.hypot(P.x - infPos[0], P.z - infPos[1]) < 2.4)
    return INF.hid
      ? tr('[E] 抓住假聯絡人', '[E] Grab the false contact')
      : tr('[E] 和聯絡人交談', '[E] Talk to the contact');
  if (elderRig && Math.hypot(P.x - elderPos[0], P.z - elderPos[1]) < 2.4)
    return tr('[E] 和廟口阿伯聊天', '[E] Chat with the old man at the temple');
  if (liaisonNear()) return tr('[E] 和自衛隊連絡官高橋一尉交談', '[E] Talk to JSDF liaison Captain Takahashi');
  if (rescueNear()) return tr('[E] 「我們來救你了」', '[E] “We are here to get you out”');
  return rem?.prompt() || '';
}
// ---------- v24.5 the stopped traffic of the occupied city (src/map/wreckage.ts) ----------
let wreck: THREE.Group | null = null;
let chunkStats: ChunkStats | null = null;
const wreckSegs: Seg[] = [];
let wreckLive = false;
function setupWreckage(sc: V2) {
  if (wreck) return;
  // doorways (2.5 m) and the spawn block stay clear
  const DG = 10,
    dg = new Map<string, V2[]>();
  for (const dr of doors) {
    const k = Math.floor(dr.p[0] / DG) + ',' + Math.floor(dr.p[1] / DG);
    (dg.get(k) || dg.set(k, []).get(k)!).push(dr.p);
  }
  const nearDoor = (x: number, z: number) => {
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const q of dg.get(Math.floor(x / DG) + i + ',' + (Math.floor(z / DG) + j)) || [])
          if (Math.hypot(q[0] - x, q[1] - z) < 2.5) return true;
    return false;
  };
  wreck = buildWreckage({
    scene,
    roads,
    roadW: ROADW,
    bldAt: (x, z) => bldAt(x, z),
    blocked: (x, z) => nearDoor(x, z) || Math.hypot(x - sc[0], z - sc[1]) < 14,
    // v24.16 no abandoned cars on a pedestrian market street
    keepOff: (x, z) => !!huaxi?.covers(x, z) || !!market?.covers(x, z) || onLandmark(x, z),
    addSeg: (a, b, h) => wreckSegs.push({ a, b, h } as Seg),
    rnd,
  });
  wreck.visible = false;
}
/** shown (and solid) once the morning-commute prologue is over: before the landing the streets were moving */
function wreckTick() {
  if (!wreck) return;
  const on = !PRO.on;
  wreck.visible = on;
  if (on && !wreckLive) {
    wreckLive = true;
    for (const q of wreckSegs) addSeg(q, (q.h ?? 9) < 1.6);
  }
}
// ---------- v24.8 樓上有人在求救: every morning a text message from someone trapped on an upper floor ----------
type Rescue = { bid: number; f: number; day: number; x: number; z: number; street: string; done?: 1; failed?: 1 };
let rescueRig: { rig: Rig; p: V2 } | null = null;
const rescueState = () => (surv as any).resc as Rescue | undefined;
/** 09:00 each day: a new call for help (and the old one goes quiet if nobody came) */
function rescueTick() {
  const hr = (gameMin / 60) % 24,
    day = Math.floor(gameMin / 1440);
  const R = rescueState();
  if (hr < 9 || hr > 9.5 || (R && R.day === day)) return;
  if (R && !R.done && !R.failed) {
    R.failed = 1;
    log(
      tr(`📱 ${R.street}那則求救簡訊，再也沒有回覆了。`, `📱 The message from near ${R.street} never answered again.`),
      '#c9a',
    );
    surv.group.forEach(g => (g.mood = Math.max(0, g.mood - 4)));
  }
  const P: V2 = mapPos(); // upstairs: the stairwell's spot on the map
  const home = bldAt(surv.home?.[0] ?? P[0], surv.home?.[1] ?? P[1]);
  const cand = blds.filter(b => {
    if ((b as any).ghost) return false;
    const pl = (b as any).clut as CL.Plan | undefined;
    if (!pl?.stair || b === home || storeys(b) < 3) return false;
    const d = Math.hypot(b.c[0] - P[0], b.c[1] - P[1]);
    return d > 80 && d < 320;
  });
  if (!cand.length) return;
  let rs = (Math.imul(day + 1, 2654435761) ^ Math.imul((surv.karma | 0) + 7, 40503)) >>> 0;
  const r = () => (rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0) / 4294967296;
  const b = cand[Math.floor(r() * cand.length)];
  const f = 2 + Math.floor(r() * (storeys(b) - 1));
  let street = tr('附近', 'nearby'),
    bd = 1e9;
  for (const q of roads)
    if (q.n)
      for (const a of q.p) {
        const d = Math.hypot(a[0] - b.c[0], a[1] - b.c[1]);
        if (d < bd) ((bd = d), (street = q.n));
      }
  const x = b.c[0] + (r() - 0.5) * 30,
    z = b.c[1] + (r() - 0.5) * 30;
  (surv as any).resc = { bid: b.id, f, day, x, z, street } as Rescue;
  gmap?.intel('resc', x, z, 'dng', tr('求救（附近公寓）', 'Call for help (a walk-up nearby)'));
  gmap?.save();
  phone(
    tr('📱 求救簡訊', '📱 Text message: call for help'),
    getLanguage() === 'en'
      ? `“We are on floor ${f} of a walk-up near ${street}. Mum hurt her leg and we cannot get down the stairs. Please…” (rough spot marked on your map)`
      : `「我們在${street}附近一棟公寓的${floorZh(f)}，媽媽腳受傷下不了樓梯……拜託。」（大概位置已標上地圖）`,
  );
}
function rescueFloor(b: Bld | DEnter, P2: CL.Plan, f: number, pts: V2[]) {
  const R = rescueState();
  if (!R || R.done || R.failed || isDEnter(b) || b.id !== R.bid || f !== R.f) return;
  // somewhere in the room away from the stairs: try a few spots along the middle of the floor
  let at: V2 | null = null;
  for (const v of [3, 5, 2, 7, 1.5])
    for (const u of [0, 1.5, -1.5]) {
      const q = planW(P2, u, v);
      if (!at && pip(q, pts) && walkable(q[0], q[1])) at = q;
    }
  at ||= [up!.room.land[0] + 1.2, up!.room.land[1]];
  const rig = makeRig({ gender: 'f', hair: 0x2a2420, top: 0x9a6a8a, bottom: 0x3a3f4a, shoes: 0x222222 });
  rig.root.position.set(at[0], 0, at[1]);
  scene.add(rig.root);
  rescueRig = { rig, p: at };
  log(
    tr(
      '樓上有人：「是誰？……拜託，是來救我們的嗎？」',
      'Someone up here: “Who is it?… Please, have you come to help us?”',
    ),
    '#ffd27a',
  );
}
function rescueLeave() {
  if (!rescueRig) return;
  scene.remove(rescueRig.rig.root);
  rescueRig = null;
}
const rescueNear = () => !!rescueRig && Math.hypot(player.pos.x - rescueRig.p[0], player.pos.z - rescueRig.p[1]) < 2.4;
function rescueTalk() {
  const R = rescueState();
  if (!R || R.done) return;
  R.done = 1;
  const away = surv.group.find(g => !g.here && !g.dead);
  if (away) away.here = true;
  surv.karma += 1;
  surv.group.forEach(g => (g.mood = Math.min(100, g.mood + 6)));
  addItem('can', 2);
  addItem('bandage', 1);
  gmap?.intel('resc', R.x, R.z, 'safe', tr('已救出', 'Rescued'));
  dlg(
    tr('🙏 被困在樓上的一家人', '🙏 A family trapped upstairs'),
    away
      ? getLanguage() === 'en'
        ? `They will make their way to your shelter tonight. With them comes ${SV.survivorName(away)} — “${SV.survivorRole(away)}”. Before you leave they press two cans and a bandage into your hands.`
        : `她們今晚會自己摸黑到你的避難所。一起躲在這裡的還有${SV.survivorName(away)}——${SV.survivorRole(away)}。臨走前，她們塞給你兩個罐頭和一卷繃帶。`
      : tr(
          '「謝謝……我們知道避難所在哪，晚上自己過去。」臨走前，她們塞給你兩個罐頭和一卷繃帶。',
          '“Thank you… We know where the shelter is; we will get there tonight.” Before you leave they press two cans and a bandage into your hands.',
        ),
    [],
  );
  log(
    tr('🙏 救出了一家人（避難所大家的心情好了一點）', '🙏 You got a family out (spirits lift at the shelter)'),
    '#9f9',
  );
}
// ---------- v24.7 the sounds of a Taipei evening: the garbage truck's 《給愛麗絲》 (until the blackout), temples,
// thunder in a downpour ----------
const SND = { truckT: 0, truckDay: -1, quietDay: -1, templeT: 4, thunderT: 8, templeD: 1e9, tScan: 0, last: 0 };
let templeSpots: V2[] | null = null;
function taipeiSounds(_dt: number) {
  // ambience runs on real seconds (what you hear), not on the capped simulation step
  const now = performance.now() / 1000;
  const dt = SND.last ? Math.min(1, now - SND.last) : 0;
  SND.last = now;
  const hr = (gameMin / 60) % 24,
    day = Math.floor(gameMin / 1440);
  const indoor = indoorAt(player.pos.x, player.pos.z);
  // 垃圾車: 19:00–19:12, every evening while the city still runs; afterwards the silence is the story
  if (hr >= 19 && hr < 19.2) {
    if (gameMin < POWER_OFF) {
      if (SND.truckDay !== day) {
        SND.truckDay = day;
        log(
          day === 0
            ? tr(
                '🎵 19:00，垃圾車的《給愛麗絲》從巷口傳來——就像什麼事都沒發生過。',
                '🎵 19:00: the garbage truck’s “Für Elise” drifts in from the end of the lane — as if nothing had happened.',
              )
            : tr(
                '🎵 垃圾車還是來了。鄰居提著垃圾袋跑出巷口，誰也不說話。',
                '🎵 The garbage truck still came. Neighbours run out with their bags; nobody says a word.',
              ),
          '#cde',
        );
      }
      if ((SND.truckT -= dt) <= 0) {
        const p = (hr - 19) / 0.2; // the truck comes up the street and goes on
        const dist = 20 + Math.abs(p - 0.5) * 360;
        SND.truckT = AU.garbageTruck(dist, indoor) || 6;
      }
    } else if (SND.quietDay !== day) {
      SND.quietDay = day;
      log(
        tr(
          '19:00 了。巷口一片安靜——垃圾車沒有來，也不會再來了。',
          'It is 19:00. The end of the lane is silent — the garbage truck did not come, and it will not come again.',
        ),
        '#9aa',
      );
    }
  }
  // temples: bell, 木魚 and chanting when one is within 70 m (scan the list every 2 s)
  if (!templeSpots) {
    templeSpots = blds.filter(b => (b as any).kind === 'temple').map(b => b.c as V2);
    for (const l of district.ix?.landmarks || []) if (l.kind === 'temple') templeSpots.push([l.x, l.z]);
  }
  if ((SND.tScan -= dt) <= 0) {
    SND.tScan = 2;
    let best = 1e9;
    for (const q of templeSpots) best = Math.min(best, Math.hypot(q[0] - player.pos.x, q[1] - player.pos.z));
    for (const e of district.enterables())
      if (e.kind === 'temple') best = Math.min(best, Math.hypot(e.c[0] - player.pos.x, e.c[1] - player.pos.z));
    SND.templeD = best;
  }
  if (SND.templeD < 70 && (SND.templeT -= dt) <= 0) {
    SND.templeT = 18 + Math.random() * 14;
    AU.temple(SND.templeD);
  }
  // thunder in a downpour
  if (WX.amt > 0.6 && (SND.thunderT -= dt) <= 0) {
    SND.thunderT = 20 + Math.random() * 25;
    // v24.11 the flash comes first, the thunder a moment later
    rainFx.flash(indoor ? 0.45 : 1);
    setTimeout(() => AU.thunder(indoor), 400 + Math.random() * 2200);
  }
}
// ---------- v24.4 日本支援: a JSDF liaison (fictional) with a field radio; airdrops, F-2 strikes, AH-64DJ cover ----------
let jp: JapanSupport | null = null;
let liaison: { rig: Rig; p: V2 } | null = null;
let jpDrops = 0;
const liaisonNear = () => !!liaison && Math.hypot(player.pos.x - liaison.p[0], player.pos.z - liaison.p[1]) < 2.4;
/** just inside the door of a core office / home 140–280 m from the spawn (deterministic) */
function liaisonSpot(c: V2): V2 | null {
  const cand = blds
    .filter(b => b.door && !(b as any).fill)
    .map(b => ({ b, d: Math.hypot(b.c[0] - c[0], b.c[1] - c[1]) }))
    .filter(q => q.d > 140 && q.d < 280)
    .sort((a, b) => a.b.id - b.b.id);
  for (const { b } of cand) {
    const dr = b.door!;
    const ex = dr.c[0] - dr.a[0],
      ez = dr.c[1] - dr.a[1],
      el = Math.hypot(ex, ez) || 1;
    let n: V2 = [-ez / el, ex / el];
    if (!pip([dr.p[0] + n[0] * 0.6, dr.p[1] + n[1] * 0.6], b.pts)) n = [-n[0], -n[1]];
    const q: V2 = [dr.p[0] + n[0] * 1.6, dr.p[1] + n[1] * 1.6];
    if (pip(q, b.pts) && walkable(q[0], q[1])) return q;
  }
  return null;
}
function setupJapan(c: V2) {
  if (jp) return;
  const jpP = new THREE.Vector3();
  jp = new JapanSupport({
    scene,
    player: () => skyPos(jpP),
    foes: () => sols,
    // (v24.41 a soldier their guns hit searches where he was hit; theirs are not the player's)
    hit: (f, dmg) => damageSol(f as Sol, dmg, false, { p: [f.pos.x, f.pos.z], name: tr('自衛隊', 'The JSDF') }),
    blast: p => blast(p, true, { p: [p.x, p.z], name: tr('自衛隊', 'The JSDF') }),
    freeNear: p => freeNear(p),
    landed: p => jpLanded(p),
    log,
    noise,
    // (v24.38 they work over the station's exit when the player is down in it: muffled, the engines not heard)
    gunSound: d => AU.gunshot('mg', d, indoorAt(player.pos.x, player.pos.z) || inMetro(player.pos.z)),
    boomSound: d => AU.shellBoom(d, indoorAt(player.pos.x, player.pos.z) || inMetro(player.pos.z), 1.4),
    jetSound: d => {
      if (!inMetro(player.pos.z)) AU.jetPass(d);
    },
    rotorSound: d => {
      if (!inMetro(player.pos.z)) AU.rotor(d, 1.2);
    },
  });
  const p = liaisonSpot(c);
  if (!p) return;
  // JGSDF type III camouflage greens and browns; officer's cap-less helmet like the others
  const rig = makeRig({ gender: 'm', hair: 0x111111, top: 0x5f5d3e, bottom: 0x4f4a33, shoes: 0x1a1a14, soldier: true });
  setWeapon(rig, 'type20');
  rig.root.position.set(p[0], 0, p[1]);
  scene.add(rig.root);
  liaison = { rig, p };
}
function revealLiaison(say: boolean) {
  if (!liaison) return;
  const first = !(surv as any).jpKnown;
  (surv as any).jpKnown = 1;
  gmap?.intel('jpl', liaison.p[0], liaison.p[1], 'sup', tr('自衛隊連絡官', 'JSDF liaison'));
  if (say && first)
    log(
      tr(
        '📍 「日本的連絡官躲在附近一棟樓裡，他有一台能叫飛機的無線電。」（已標上地圖）',
        '📍 “There is a Japanese liaison officer hiding in a building nearby. He has a radio that can call aircraft.” (marked on your map)',
      ),
      '#ffd27a',
    );
}
function talkLiaison() {
  const st = surv as any;
  const first = !st.jpMet;
  st.jpMet = 1;
  revealLiaison(false);
  if (first) {
    addItem('jpradio', 1);
    addItem('battery', 2);
    dlg(
      tr('🎌 高橋一尉（陸上自衛隊 連絡幹部）', '🎌 Captain Takahashi (JGSDF liaison officer)'),
      tr(
        '「陸上自衛隊、連絡幹部の高橋一尉です。」——「我是自衛隊的連絡官高橋。日本不會袖手旁觀。這台無線電給你：需要的時候，天空會有人回應。電池省著用，無線電一響，附近的巡邏也會聽到。」（獲得：自衛隊野戰無線電、電池 ×2）',
        '“I am Captain Takahashi, JGSDF liaison officer. Japan will not stand by and watch. Take this radio: when you need it, someone in the sky will answer. Go easy on the batteries — every call is heard by the patrols nearby.” (Received: JSDF field radio, 2 batteries)',
      ),
      [],
    );
    return;
  }
  const lines = [
    tr('「大丈夫、必ず助けが来ます。」——別擔心，救援一定會來。', '“Daijōbu. Help will come — I promise you that.”'),
    tr('「你們守住的每一條巷子，我們都看得到。」', '“Every alley you hold, we can see it from up there.”'),
    tr(
      '「空投箱落地會冒紅煙。拿了就走，別在那裡待太久。」',
      '“The drop crate puts out red smoke when it lands. Grab it and go — do not linger.”',
    ),
    tr(
      '「F-2 只打離你 18 公尺以外的目標。再近，連你也會一起炸到。」',
      '“The F-2s only hit targets 18 m or more from you. Any closer and you would be under the bombs too.”',
    ),
  ];
  dlg(
    tr('🎌 高橋一尉', '🎌 Captain Takahashi'),
    lines[(surv.day + (st.jpTalk = (st.jpTalk || 0) + 1)) % lines.length],
    (player.inv.battery || 0) < 1
      ? [
          [
            tr('「電池沒了……」', '“I am out of batteries…”'),
            () => {
              if (st.jpBat === surv.day)
                return log(tr('「今天的已經給你了。」', '“I already gave you today’s.”'), '#ccc');
              st.jpBat = surv.day;
              addItem('battery', 1);
              log(
                tr('高橋一尉從背包裡掏出一顆電池給你。', 'Captain Takahashi digs a battery out of his pack for you.'),
                '#9fd',
              );
            },
          ],
        ]
      : [],
  );
}
/** the radio panel: three kinds of help, one battery each, with their cooldowns */
function useJpRadio() {
  if (!jp) return;
  const btns: [string, () => void][] = jp
    .status()
    .map(({ k, cd }) => [
      cd > 0 ? `${JP_LABEL[k]}（${getLanguage() === 'en' ? `${cd} s` : `${cd} 秒`}）` : JP_LABEL[k],
      () => jpCall(k),
    ]);
  dlg(
    tr('📻 自衛隊野戰無線電', '📻 JSDF field radio'),
    getLanguage() === 'en'
      ? `Batteries: ${player.inv.battery || 0}. Every call uses one and is heard by nearby patrols.`
      : `電池：${player.inv.battery || 0} 顆。每次呼叫用一顆，附近的巡邏會聽到。`,
    btns,
  );
}
function jpCall(k: JpKind) {
  if (!jp) return false;
  if ((player.inv.battery || 0) < 1) {
    log(
      tr(
        '📻 無線電沒電了——找電池（住家、五金行），或回去找高橋一尉',
        '📻 The radio is dead — find batteries (homes, hardware stores), or go back to Captain Takahashi',
      ),
      '#f99',
    );
    return false;
  }
  const r = jp.call(k);
  log(r.msg, r.ok ? '#9cf' : '#ccc', r.ok ? 'radio' : '');
  if (r.ok) {
    if (--player.inv.battery <= 0) delete player.inv.battery;
    slowDown(tr('呼叫日本支援', 'Called Japanese support'));
  }
  return r.ok;
}
/** the C-2's crate has landed: JSDF weapons, ammunition, rations; red smoke for a while */
function jpLanded(p: V2) {
  const r = Math.random;
  const items: Record<string, number> = {
    [r() < 0.5 ? 'type20' : 'type89']: 1,
    a556n: 60,
    jsdfration: 3,
    medkit: 1,
    water: 2,
    battery: 1,
  };
  if (r() < 0.35) Object.assign(items, { p220: 1, a9: 18 });
  if (r() < 0.12) items.minimi = 1;
  if (r() < 0.12) Object.assign(items, { lmat: 1, lmatm: 1 });
  const c = makeCont('jpdrop' + jpDrops++, p, 'crate', undefined, items);
  c.label = '日本空投物資箱';
  c.mesh.scale.set(1.4, 2.0, 1.4);
  c.mesh.position.y = 0.4;
  gmap?.intel('jpd' + jpDrops, p[0], p[1], 'sup', tr('日本空投', 'Japanese airdrop'));
  const N = 120;
  const g = new THREE.BufferGeometry();
  const pp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) pp.set([p[0] + (r() - 0.5), r() * 12, p[1] + (r() - 0.5)], i * 3);
  g.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const sm = new THREE.Points(
    g,
    new THREE.PointsMaterial({ color: 0xff3a2a, size: 1.5, transparent: true, opacity: 0.5, depthWrite: false }),
  );
  scene.add(sm);
  setTimeout(() => (scene.remove(sm), g.dispose()), 90000);
  noise(p[0], p[1], 50); // the patrols saw the parachute too
}
// ---------- v24.3 國軍殘部: remnant squads holding street corners (src/npc/remnant.ts) ----------
let rem: RemnantSystem | null = null;
/** four street corners 110–420 m from the spawn, 160 m+ apart, on the open carriageway of a mid-size road */
function remnantSites(c: V2) {
  const out: { p: V2; ang: number }[] = [];
  const cand: { p: V2; ang: number; d: number }[] = [];
  for (const r of roads) {
    if (!['tertiary', 'secondary', 'residential', 'unclassified'].includes(r.t) || r.p.length < 2) continue;
    for (let i = 0; i < r.p.length - 1; i++) {
      const [ax, az] = r.p[i],
        [bx, bz] = r.p[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 14) continue;
      const p: V2 = [(ax + bx) / 2, (az + bz) / 2];
      const d = Math.hypot(p[0] - c[0], p[1] - c[1]);
      if (d < 110 || d > 420 || bldAt(p[0], p[1])) continue;
      cand.push({ p, ang: Math.atan2(bz - az, bx - ax) + Math.PI / 2, d });
    }
  }
  // deterministic: spread around the spawn by bearing, nearest first within each quarter
  cand.sort((a, b) => a.d - b.d);
  for (let qd = 0; qd < 4; qd++) {
    const pick = cand.find(q => {
      const b = Math.atan2(q.p[1] - c[1], q.p[0] - c[0]);
      const quarter = Math.floor(((b + Math.PI) / (Math.PI * 2)) * 4) % 4;
      return quarter === qd && out.every(o => Math.hypot(o.p[0] - q.p[0], o.p[1] - q.p[1]) > 160);
    });
    if (pick) out.push({ p: pick.p, ang: pick.ang });
  }
  return out;
}
function setupRemnants(c: V2) {
  if (rem) return;
  rem = new RemnantSystem({
    scene,
    rig: (weapon, i) => {
      // ROC digital camouflage greens (lighter than the PLA's), one in a darker shirt
      const r = makeRig({
        gender: i === 3 ? 'f' : 'm',
        hair: 0x111111,
        top: i === 2 ? 0x55603c : 0x68714a,
        bottom: 0x4a5234,
        shoes: 0x1a1a14,
        soldier: true,
      });
      setWeapon(r, weapon);
      return r;
    },
    animate: (r, a, dt) => animate(r, a as AnimState, 0, dt),
    sandbags: (x, z, ang, n) => {
      const g = sandbags(x, z, ang, n);
      return g;
    },
    flag: () => flagPole(),
    foes: () => sols,
    // over the 1 m sandbags (theirs within 2.6 m are fired over), walls and buildings block
    los: (p, q) => shotRay(p, q, 1.5, 1.4, 2.6) > 0.98,
    // (v24.41 a soldier they hit looks for them at their position; theirs are not the player's)
    hit: (f, dmg, from, who) => damageSol(f as Sol, dmg, false, { p: [from[0], from[1]], name: who }),
    fire: (r, dist) => {
      gunFx(r, false);
      AU.gunshot('rifle', dist, indoorAt(player.pos.x, player.pos.z));
    },
    // their gunfire draws patrols; it only breaks fast-forward when the fight is right next to you
    noise: (x, z, r) => noise(x, z, r, Math.hypot(player.pos.x - x, player.pos.z - z) > 25),
    player: () => player.pos,
    log,
    dlg,
    addItem,
    has: k => player.inv[k] || 0,
    take: k => {
      if (--player.inv[k] <= 0) delete player.inv[k];
    },
    intel: () => {
      mapIntelOutposts(tr('解放軍哨點（國軍殘部情資）', 'PLA checkpoint (ROC remnant intelligence)'));
      revealLiaison(true);
      gmap?.save();
    },
    leave: (id, p, items) => {
      if (conts.some(q => q.id === id)) return;
      const k = makeCont(id, p, 'crate', undefined, { ...items });
      k.label = '國軍殘部遺留裝備';
    },
    day: () => surv.day,
    // v24.39 the survival state in play (Continue replaces it after this is set up)
    store: () => ((surv as any).rem ||= {}) as Record<string, RemSave>,
  });
  rem.init(remnantSites(c));
}
function infMark(p: V2, col: number, txt: string) {
  gmap?.intel('inf' + Math.round(p[0]) + ',' + Math.round(p[1]), p[0], p[1], 'dng', txt.slice(0, 14));
  const r = new THREE.Mesh(
    new THREE.RingGeometry(5, 6, 32),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, side: THREE.DoubleSide }),
  );
  r.rotation.x = -Math.PI / 2;
  r.position.set(p[0], 0.07, p[1]);
  scene.add(r);
  infFx.push(r);
  log(txt, '#ffb0a0');
}
function springTrap(aware: boolean) {
  const p = RV[INF.spot].p;
  INF.trap = 1;
  trapT = aware ? 0 : 3;
  const cand = sols
    .filter(s => s.state !== 'dead' && !s.post)
    .sort((a, b) => Math.hypot(a.pos.x - p[0], a.pos.z - p[1]) - Math.hypot(b.pos.x - p[0], b.pos.z - p[1]))
    .slice(0, 4);
  trapSols = cand;
  cand.forEach((s, i) => {
    const a = i * 1.57 + 0.4;
    s.pos.set(p[0] + Math.cos(a) * 16, 0, p[1] + Math.sin(a) * 16);
    s.mesh.visible = true;
    if (aware) {
      s.state = 'patrol';
      s.post = [s.pos.x, s.pos.z];
      s.route = [
        [s.pos.x, s.pos.z],
        [s.pos.x + 1, s.pos.z],
      ];
    } else {
      s.state = 'investigate';
      s.target = [p[0], p[1]];
      s.timer = 600;
    }
  });
  const van = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 4.6), new THREE.MeshStandardMaterial({ color: 0x2a2e2a }));
  van.position.set(p[0] + 7, 1, p[1] + 3);
  van.castShadow = true;
  scene.add(van);
  infFx.push(van);
  if (aware) {
    const c = makeCont('ambush', [p[0] + 7, p[1] + 6.5], 'crate', undefined, {
      rifle: 1,
      a556: 40,
      medkit: 1,
      ration: 2,
    });
    c.label = '伏兵裝備箱';
    log(
      tr(
        '你看穿了陷阱：伏兵還沒發現你。反伏擊，拿走他們的裝備！',
        'You saw through the trap. The ambushers have not spotted you yet. Turn the ambush on them and take their gear!',
      ),
      '#ffd27a',
    );
  } else {
    phone(
      tr('⚠ 陷阱！', '⚠ A trap!'),
      tr(
        '岸邊四周的手電筒同時亮起——沒有船。快跑！鑽進巷子、騎樓，或者跳進河裡！',
        'Flashlights flare all around the bank—there is no boat. Run! Duck into an alley or arcade, or jump into the river!',
      ),
    );
    slowDown(tr('陷阱', 'Trap'));
  }
}
function updateInformant(dt: number) {
  if (!infRig) return;
  const P = player.pos;
  for (const [rg, q] of [
    [infRig, infPos],
    [elderRig!, elderPos],
  ] as const) {
    rg.root.rotation.y = Math.atan2(P.x - q[0], P.z - q[1]);
    animate(rg, 'idle', 0, dt);
  }
  if (!INF.talked || INF.done) return;
  const r = RV[INF.spot];
  const d = Math.hypot(P.x - r.p[0], P.z - r.p[1]);
  if (!INF.scouted && d < 30 && gameMin < INF.rvT - 30) {
    INF.scouted = 1;
    if (INF.fake) {
      INF.saw = 1;
      const v = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 4.6), new THREE.MeshStandardMaterial({ color: 0x2a2e2a }));
      v.position.set(r.p[0] + 7, 1, r.p[1] + 3);
      scene.add(v);
      infFx.push(v);
      log(
        tr(
          '偵察：岸邊停著一台沒熄火的廂型車，泥地上沒有任何拖船痕跡……不對勁。',
          'Recon: a van sits by the bank with its engine running. No boat-drag marks in the mud… Something is wrong.',
        ),
        '#ffb0a0',
      );
    } else {
      const b = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.6, 2.4, 3, 8),
        new THREE.MeshStandardMaterial({ color: 0x2a2a2a }),
      );
      b.rotation.z = Math.PI / 2;
      b.position.set(r.p[0] - 3, 0.4, r.p[1]);
      scene.add(b);
      infFx.push(b);
      log(
        tr(
          '偵察：堤防下藏著一艘橡皮艇，泥地有新鮮的拖行痕跡。',
          'Recon: an inflatable boat is hidden below the levee. Fresh drag marks lead through the mud.',
        ),
        '#a0ffb0',
      );
    }
  }
  const win = gameMin >= INF.rvT && gameMin < INF.rvT + 180;
  if (win && d < 6 && !INF.trap && !INF.esc) {
    if (INF.fake) springTrap(!!INF.saw);
    else {
      INF.done = 1;
      // v24.42 the contact counts who came
      if (mates.some(m => m.st === 0))
        log(
          tr('聯絡人：「人都到了？上船，快。」', 'The contact: “Is everyone here? Into the boat, quickly.”'),
          '#9fd0ff',
        );
      doEvac('boat');
      return;
    }
  }
  if (INF.trap && !INF.esc) {
    if (trapT > 0) {
      trapT -= dt;
      if (trapT <= 0)
        trapSols.forEach(s => {
          if (s.state !== 'dead') {
            s.state = 'combat';
            s.alert = 1;
          }
        });
    }
    const river = P.x < bounds.minx + 3;
    if (!INF.saw && (d > 45 || river)) {
      INF.esc = 1;
      infMark(
        r.p,
        0xff2020,
        river
          ? tr(
              '你跳進冰冷的淡水河，順流漂離伏擊點。此處標記為危險區。',
              'You jump into the icy Tamsui River and drift downstream, away from the ambush. This location is marked as dangerous.',
            )
          : tr(
              '你甩掉了追兵。此處標記為危險區——佔領軍掌握了你的行蹤。',
              'You lost your pursuers. This location is marked as dangerous—the occupation forces know where you have been.',
            ),
      );
      if (river) P.x = bounds.minx + 6;
      sols
        .filter(s => s.state !== 'dead' && !s.post)
        .slice(0, 4)
        .forEach(s => {
          s.state = 'investigate';
          // v24.39 where the player is on the map (it was player.pos: away up a stairwell or down into a station, they
          // were sent to the space off the map)
          s.target = hitFrom();
          s.timer = 600;
        });
      INF.hid = freeNear([infPos[0] + 40 * (Math.random() - 0.5), infPos[1] + 40 * (Math.random() - 0.5)]);
      infPos = INF.hid;
      infRig.root.position.set(infPos[0], 0, infPos[1]);
      phone(
        tr('📻 自由之聲', '📻 Voice of Freedom'),
        getLanguage() === 'en'
          ? `Someone spotted the contact who betrayed you hiding near ${sectorNames[sectorOf(infPos[0], infPos[1])]}. Catch him!`
          : `有人看到那個出賣你的聯絡人躲在 ${sectorNames[sectorOf(infPos[0], infPos[1])]} 一帶。抓住他！`,
      );
    }
    if (INF.saw && trapSols.every(s => s.state === 'dead')) {
      INF.esc = 1;
      log(
        tr(
          '伏兵全滅。假聯絡人逃回街區躲了起來……',
          'All ambushers defeated. The false contact fled back into the neighborhood to hide…',
        ),
        '#ffd27a',
      );
      INF.hid = freeNear([infPos[0] + 30, infPos[1] - 20]);
      infPos = INF.hid;
      infRig.root.position.set(infPos[0], 0, infPos[1]);
    }
  }
}
function airdrop(at?: V2) {
  let p: V2 | null = at || null;
  // (v24.38 around the street the player is in: up in a building or down in a station it landed off the map, where it
  // could never be reached. In the street this is player.pos, as it was)
  const c = streetPos();
  for (let k = 0; !p && k < 200; k++) {
    const a = rnd() * Math.PI * 2,
      d = 45 + rnd() * 30;
    const q: V2 = [c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d];
    if (!bldAt(q[0], q[1]) && !bldAt(q[0] + 1.5, q[1]) && !bldAt(q[0], q[1] + 1.5)) p = q;
  }
  if (!p) return;
  (UT as any).ad = p;
  dropCont = makeCont('airdrop', p, 'crate', undefined, {
    medkit: 2,
    ration: 4,
    water: 4,
    bandage: 3,
    pistol: 1,
    a9: 24,
    can: 3,
    fpv: 1,
    ...(ROC.unlocked
      ? { t91: 1, stanag: 2, a556n: 30, at4: 1, ...(Math.random() < 0.25 ? { jav: 1, javm: 1 } : {}) }
      : {}),
  });
  dropCont.label = '空投物資箱';
  dropCont.mesh.scale.set(1.6, 2.4, 1.6);
  dropCont.mesh.position.y = 0.48;
  const N = 160;
  const g = new THREE.BufferGeometry();
  const pp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++)
    pp.set([p[0] + (Math.random() - 0.5), Math.random() * 14, p[1] + (Math.random() - 0.5)], i * 3);
  g.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  smoke = new THREE.Points(
    g,
    new THREE.PointsMaterial({ color: 0xff3a2a, size: 1.6, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  smoke.frustumCulled = false;
  scene.add(smoke);
  // PLA contests the drop: nearest active patrols head there
  const cand = sols
    .filter(s => s.state !== 'dead' && !s.post && (!s.night || isNight()))
    .sort((a, b) => Math.hypot(a.pos.x - p![0], a.pos.z - p![1]) - Math.hypot(b.pos.x - p![0], b.pos.z - p![1]))
    .slice(0, 4);
  cand.forEach((s, i) => {
    if (Math.hypot(s.pos.x - p![0], s.pos.z - p![1]) > 60) {
      const a = i * 1.6;
      s.pos.set(p![0] + Math.cos(a) * 32, 0, p![1] + Math.sin(a) * 32);
    }
    s.state = 'investigate';
    s.target = [p![0] + (rnd() - 0.5) * 4, p![1] + (rnd() - 0.5) * 4];
    s.timer = 900;
  });
  slowDown(tr('空投落地', 'Airdrop landed'));
}
function updateSmoke(dt: number) {
  if (!smoke) return;
  const a = smoke.geometry.attributes.position as THREE.BufferAttribute;
  const pp = a.array as Float32Array;
  const p = (UT as any).ad as V2;
  for (let i = 0; i < pp.length; i += 3) {
    pp[i + 1] += dt * 2.2;
    pp[i] += dt * 0.8;
    if (pp[i + 1] > 16) {
      pp[i] = p[0] + (Math.random() - 0.5);
      pp[i + 1] = 0.5;
      pp[i + 2] = p[1] + (Math.random() - 0.5);
    }
  }
  a.needsUpdate = true;
  if (dropCont && !Object.keys(dropCont.items).length) {
    scene.remove(smoke);
    smoke = null;
  }
}
// ---------- PLA flashlights during curfew ----------
const plaFlash: THREE.SpotLight[] = [];
let gameMin = 8 * 60; // minutes since day 1 00:00
const isNight = () => {
  const h = (gameMin / 60) % 24;
  return h < 6 || h >= 20;
}; // 宵禁 20:00–06:00
// v24.0 visual daylight for Taipei (lighting only): day 0..1, warm 0..1 (golden / blue hour tint)
const sstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
function taipeiLight(hr: number) {
  const day = sstep(5.2, 6.7, hr) * (1 - sstep(17.4, 19.7, hr));
  const warm = Math.max(
    sstep(5.2, 6.0, hr) * (1 - sstep(6.0, 7.2, hr)) * 0.6,
    sstep(16.3, 17.8, hr) * (1 - sstep(18.4, 19.7, hr)),
  );
  return { day, warm };
}
// ---------- time system (PZ-style): day length + fast-forward ----------
let DAYH = 1;
const MPS = () => 1440 / (DAYH * 3600); // game minutes per real second
let speed = 1;
let metro: Station[] = [];
let paused = false;
let NOSAVE = false;
// v22 survival layer state (saved; day events seeded by day number)
let surv: SV.SurvState = SV.newSurv();
let survOpen = false;
let survDay = -1; // v21.5.1 menu pause (local only)
/** v24.2 06:00 after a day without power: half of each fresh food stack in the bag and the shelter stash spoils */
function spoilCarried() {
  if (gameMin < POWER_OFF + 1440) return;
  let n = 0;
  for (const bag of [player.inv, surv.stash, ...mates.filter(m => m.st !== 2).map(m => m.inv)])
    for (const k of Object.keys(bag)) {
      if (!ITEMS[k]?.perish || !bag[k]) continue;
      const rot = Math.ceil(bag[k] / 2);
      bag[k] -= rot;
      if (bag[k] <= 0) delete bag[k];
      bag.rotten = (bag.rotten || 0) + rot;
      n += rot;
    }
  if (n)
    log(
      tr(
        `🦟 沒電沒冰箱，天氣又濕熱：${n} 份新鮮食物壞掉了。罐頭、乾貨、白米放得久。`,
        `🦟 No power, no fridge, and the humid heat: ${n} portions of fresh food spoiled. Cans, dry goods and rice keep.`,
      ),
      '#c9a',
    );
}
const SPEEDS = [1, 3, 20];
function dangerNear() {
  return sols.some(
    s =>
      s.state !== 'dead' &&
      s.mesh.visible &&
      (s.state === 'combat' ||
        (s.state === 'investigate' && s.pos.distanceTo(player.pos) < 40) ||
        s.pos.distanceTo(player.pos) < 18),
  );
}
function renderSpeed() {
  const el = document.getElementById('speed');
  if (!el) return;
  el.querySelectorAll('button').forEach(b =>
    b.classList.toggle('on', +(b as HTMLElement).dataset.s! === (player.sleeping ? 20 : speed)),
  );
  (el.querySelector('.st') as HTMLElement).textContent = player.sleeping
    ? tr('💤 睡眠快轉', '💤 Sleep fast-forward')
    : speed > 1
      ? `⏩ ×${speed}`
      : '▶ ×1';
}
function setSpeed(v: number) {
  if (v > 1 && dangerNear()) {
    log(tr('附近有敵情，無法快轉', 'Enemies nearby—cannot fast-forward'), '#f99');
    v = 1;
  }
  if (v > 1 && mates.some(m => m.st === 1)) {
    log(tr('隊友倒下了，無法快轉', 'A companion is down—cannot fast-forward'), '#f99'); // v24.42
    v = 1;
  }
  speed = v;
  renderSpeed();
}
function slowDown(why: string) {
  if (speed > 1) {
    speed = 1;
    log(getLanguage() === 'en' ? `⏸ Normal speed restored: ${why}` : `⏸ 時間恢復正常：${why}`, '#ffb060');
    renderSpeed();
  }
  if (player.sleeping) {
    player.sleeping = false;
    log(getLanguage() === 'en' ? `You wake with a start! (${why})` : `你被驚醒了！（${why}）`, '#f66');
    renderSpeed();
  }
}
const solActive = (s: Sol, night: boolean) => (!s.night || night) && (!s.day || !night);
// ---------- v22.11 PLA radio net: a contact pulls nearby idle squads; callouts are audible / logged ----------
let radioCd = 0;
const aiStats = { radio: 0, flank: 0, retreat: 0, search: 0, grenades: 0, grenHit: 0, campMax: 0 };
function radio(p: V2, from: Sol | null, what = tr('發現目標', 'Target spotted')) {
  if (radioCd > 0) return;
  radioCd = SQ.AI.radioCd;
  aiStats.radio++;
  const ox = from ? from.pos.x : p[0],
    oz = from ? from.pos.z : p[1];
  let n = 0;
  for (const o of sols) {
    if (o === from || o.state === 'dead' || o.state === 'combat' || !solActive(o, isNight()) || o.post) continue;
    if (Math.hypot(o.pos.x - ox, o.pos.z - oz) > SQ.AI.radioR) continue;
    o.state = 'investigate';
    o.target = [p[0], p[1]];
    o.timer = 25;
    o.alert = Math.max(o.alert, 0.6);
    n++;
  }
  const d = Math.hypot(player.pos.x - ox, player.pos.z - oz);
  if (d < 40) {
    AU.radio(d);
    log(
      getLanguage() === 'en'
        ? `(Radio) “${what}, requesting support!”${n ? `—${n} nearby soldiers are on their way` : ''}`
        : `（無線電）「${what}，請求支援！」${n ? `——附近 ${n} 名士兵正趕來` : ''}`,
      '#f9a',
    );
  }
}
function callout(s: Sol, msg: string) {
  const d = s.pos.distanceTo(player.pos);
  if (d > 35) return;
  AU.radio(d);
  log(getLanguage() === 'en' ? `(Radio) “${msg}”` : `（無線電）「${msg}」`, '#f9a');
}
// ---------- v24.39 whom the occupation troops deal with ----------
/**
 * Someone a PLA soldier can see, go after and fire on. Until v24.39 the soldier loop knew only the player; it now takes
 * whom it deals with from plaMarks(): the player first, then whoever else is on plaOthers (teammates, from v24.40, behind
 * chosen at the start since v24.40). With the player alone the loop runs exactly as before: the same checks, the same rnd() calls in the same order.
 */
type PlaMark = {
  id: string;
  /** the player: what only they have stays in the loop (a window upstairs, sleep, the rifle butt, being hit) */
  me: boolean;
  /** where on the map (upstairs: where the floor really is) */
  p: V2;
  /** seen at a little over half the range, hit less often */
  sneak: boolean;
  /** behind cover: hit half as often */
  cover: boolean;
  /** a torch on at night: seen twice as far */
  light: boolean;
  /** inside a building at street level: seen at 0.6 the range */
  inside: boolean;
  /** how high what a soldier aims at stands */
  aimH: () => number;
  alive: () => boolean;
  /** a soldier's round (or rifle butt) has hit them */
  hurt: (dmg: number, s: Sol, melee: boolean) => void;
  /** a soldier has just spotted them (the player's line is in the loop) */
  spotted?: (s: Sol) => void;
};
/** v24.39 anyone besides the player the soldiers deal with (the teammates, v24.41; or a check's stand-in) */
const plaOthers: PlaMark[] = [];
/** v24.39 what happened to the checks' stand-ins (__game.standIn) */
const standInStats = new Map<string, { hp: number; hits: number; melee: number; spotted: number; by: number[] }>();
function plaMarks(pp: V2, inside: boolean): PlaMark[] {
  const me: PlaMark = {
    id: 'player',
    me: true,
    p: pp,
    get sneak() {
      return !!player.sneak;
    },
    get cover() {
      return !!player.cover;
    },
    get light() {
      return !!player.light;
    },
    inside,
    aimH: playerAimH,
    alive: () => !dead,
    hurt: () => {},
  };
  return plaOthers.length ? [me, ...plaOthers] : [me];
}
type PlaLook = { m: PlaMark; dist: number; range: number; sees: boolean };
/** what soldier s makes of mark m at distance dist (v24.32: upReal is the player up at a window or on a roof) */
function plaLook(s: Sol, m: PlaMark, dist: number, night: boolean, upReal: UpState | null): PlaLook {
  let range = (night ? 11 : 20) * (m.sneak ? 0.55 : 1) * (m.light && night ? 2 : 1);
  if (m.inside && !upReal)
    range *= 0.6; // (upstairs `inside` is the building the player is up in, not a room they are seen in)
  else range *= 1 - WX.amt * 0.3; // v24.11 a downpour hides you
  const dx = m.p[0] - s.pos.x,
    dz = m.p[1] - s.pos.z;
  const facing =
    Math.abs(Math.atan2(Math.sin(Math.atan2(dz, dx) - s.dir), Math.cos(Math.atan2(dz, dx) - s.dir))) < Math.PI / 5;
  const sleeping = m.me && player.sleeping;
  const sees = upReal
    ? // a head at a window is seen from further off, and one that has just fired from it from further still
      dist < range * (upFireT > 0 ? 3 : 1.4) && (facing || upFireT > 0) && !sleeping && upLos(s.pos.x, s.pos.z)
    : (dist < range &&
        (facing || dist < 1.6) &&
        !sleeping &&
        shotRay([s.pos.x, s.pos.z], m.p, 1.6, m.aimH() + 0.1, 0.6) >= 1) ||
      (sleeping && dist < 2.5);
  return { m, dist, range, sees };
}
/**
 * v24.39 whom soldier s deals with this frame: the nearest mark it sees; none in sight, the one it was after; else the
 * player. With the player alone this is plaLook on the player, as the loop always did.
 */
function plaWatch(s: Sol, marks: PlaMark[], dist0: number, night: boolean, upReal: UpState | null): PlaLook {
  const P = plaLook(s, marks[0], dist0, night, upReal);
  if (marks.length < 2) return P;
  let best = P.sees ? P : null,
    was: PlaLook | null = null;
  for (let i = 1; i < marks.length; i++) {
    const m = marks[i];
    if (!m.alive()) continue;
    const d = Math.hypot(m.p[0] - s.pos.x, m.p[1] - s.pos.z);
    // (nobody in the street is seen beyond 22 m: 20 by day, 11 at night or 22 with a torch)
    const L = d < 30 ? plaLook(s, m, d, night, null) : { m, dist: d, range: 0, sees: false };
    if (L.sees && (!best || L.dist < best.dist)) best = L;
    if (m.id === s.foe) was = L;
  }
  return best || was || P;
}
// ---------- v24.40 computer teammates: the people who start the game with you (src/npc/mates.ts) ----------
/** where a body is: 0 the map, 1 the upstairs space (every floor and roof), 2 the metro */
const spaceOf = (x: number, z: number) => (inMetro(z) ? 2 : UP.isUp(x) ? 1 : 0);
type Mate = {
  id: string;
  pick: MatePick;
  rig: Rig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  hp: number;
  hunger: number;
  thirst: number;
  fatigue: number;
  bleed: boolean;
  inv: Record<string, number>;
  equip: string;
  kills: number;
  /** 0 follow the player, 1 wait here */
  mode: 0 | 1;
  rule: FireRule;
  /** 0 on their feet, 1 down (downT seconds left to save them), 2 dead */
  st: 0 | 1 | 2;
  downT: number;
  /** what killed or downed them (the ending) */
  why: string;
  /** the day they died (1-based) */
  diedDay: number;
  /** v24.41 when they were last hurt and spotted (performance.now), what has them staggering */
  hurtAt: number;
  spottedAt: number;
  stun: number;
  /** v24.41 the soldier they have in mind, the time to look round again, a blow on its way, where they face to fight */
  foeS: Sol | null;
  scanT: number;
  cd: number;
  pend: { s: Sol; d: any; t: number } | null;
  face: number | null;
  aiming: boolean;
  /** v24.41 seconds spent bandaging someone who is down */
  aidT: number;
  /** riding in the player's vehicle */
  car: boolean;
  /** left behind (no seat in the vehicle, not close enough on the stairs or at the station gate): waits where they are
   *  until the player comes back near, or tells them to follow */
  left: boolean;
  /** dead, and their body lies here (not after loading: their pack does) */
  body: boolean;
  /** the next point of the player's trail to walk to (-1: not on it) */
  ti: number;
  /** a path back to the player (shaped like a soldier for the shared path queue, navPump) */
  nv: { state: string; pos: THREE.Vector3; pgoal?: V2; path?: V2[]; pi?: number; navQ?: boolean; navG?: V2; t: number };
  stuckT: number;
  vault: { a: THREE.Vector3; b: THREE.Vector3; t: number; to: number } | null;
  /** a door they opened on their way, closed again behind them */
  door: LiveDoor | null;
  sneak: boolean;
  cover: boolean;
  sleeping: boolean;
  moving: number;
  stepA: number;
  noiseA: number;
  /** when they last said something (real seconds, counts down) */
  sayT: number;
  useT: number;
  mark: PlaMark;
};
/** v24.40 the teammates (empty unless chosen at the start) */
const mates: Mate[] = [];
const mateTrail = new Trail();
/** what the teammates did (checks) and what they knew last frame */
const MS = {
  lastX: 0,
  lastZ: 0,
  lastStreet: [0, 0] as V2,
  lastSpace: 0,
  /** the floor the player was on (a building, a storey, the roof): changing it is a jump however short the step */
  lastUp: null as null | { b: unknown; f: number; roof: boolean },
  car: false,
  jumps: 0,
  along: 0,
  left: 0,
  outOf: 0,
  boarded: 0,
  teleports: 0,
  paths: 0,
  doors: 0,
  closed: 0,
  vaults: 0,
  used: 0,
  saved: 0,
  died: 0,
  /** v24.41 the fighting: shots, hits, blows, people brought back by a teammate; when the player last attacked */
  shots: 0,
  hits: 0,
  blows: 0,
  aided: 0,
  fireAt: -1e9,
};
const mateName2 = (m: Mate) => mateName(m.pick);
/** 他 or 她 */
const ta = (m: Mate) => (m.pick.g === 'f' ? '她' : '他');
const mateRole = (m: Mate) => roleById(m.pick.r);
function mateSay(m: Mate, zh: string, en: string, col = '#cfe8ff', every = 0) {
  if (every && m.sayT > 0) return;
  m.sayT = every;
  log(getLanguage() === 'en' ? `${mateName2(m)}: “${en}”` : `${mateName2(m)}：「${zh}」`, col);
}
function mateRig(p: MatePick) {
  const R = roleById(p.r);
  // (on a phone, one plain mesh per joint: about half the draw calls of a full figure)
  return spawnRig({ gender: p.g, ...R.look[p.g], outfit: p.r, lite: MOBILE }) as Rig;
}
/** a spot for a teammate near c: free floor, in sight of c, in the same building or street, not on anyone */
function mateSpot(c: V2, k: number, avoid: V2[]): V2 {
  const pc = placeAt(c[0], c[1]);
  for (const r of [0.9, 1.3, 1.7, 2.2, 2.8, 3.5])
    for (let a = 0; a < 12; a++) {
      const t = ((a + k * 5) / 12) * Math.PI * 2 + 0.4;
      const x = c[0] + Math.cos(t) * r,
        z = c[1] + Math.sin(t) * r;
      if (avoid.some(q => Math.hypot(q[0] - x, q[1] - z) < 0.75)) continue;
      if (!bodyFits(x, z) || !los(c, [x, z]) || placeAt(x, z) !== pc) continue;
      if (spaceOf(x, z) === 0 && (roadT.barrierAt(x, z, 1.1) || roadT.wreckNear(x, z, 1.4))) continue;
      return [x, z];
    }
  return [c[0], c[1]];
}
function makeMate(p: MatePick, i: number): Mate {
  const R = roleById(p.r);
  const m: Mate = {
    id: 'mate' + i,
    pick: { r: p.r, g: p.g },
    rig: mateRig(p),
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    yaw: 0,
    hp: 100,
    hunger: 85,
    thirst: 85,
    fatigue: 10,
    bleed: false,
    inv: { ...R.inv },
    equip: '',
    kills: 0,
    mode: 0,
    rule: 1,
    st: 0,
    downT: 0,
    why: '',
    diedDay: 0,
    hurtAt: -1e9,
    spottedAt: -1e9,
    stun: 0,
    foeS: null,
    scanT: 0,
    cd: 0,
    pend: null,
    face: null,
    aiming: false,
    aidT: 0,
    car: false,
    left: false,
    body: false,
    ti: -1,
    nv: { state: 'patrol', pos: null as any, t: 0 },
    stuckT: 0,
    vault: null,
    door: null,
    sneak: false,
    cover: false,
    sleeping: false,
    moving: 0,
    stepA: 0,
    noiseA: 0,
    sayT: 0,
    useT: 2 + i,
    mark: null as any,
  };
  m.nv.pos = m.pos;
  m.equip = pickWeapon(m.inv, ITEMS);
  m.mark = mateMark(m);
  return m;
}
/** v24.40 how the soldiers see a teammate (v24.41: on the list, plaOthers) */
function mateMark(m: Mate): PlaMark {
  return {
    id: m.id,
    me: false,
    p: [m.pos.x, m.pos.z],
    get sneak() {
      return m.sneak;
    },
    get cover() {
      return m.cover;
    },
    light: false,
    inside: false,
    aimH: () => (m.st ? 0.3 : m.sneak ? 0.9 : 1.25),
    alive: () => m.st === 0 && !m.car && spaceOf(m.pos.x, m.pos.z) === 0,
    hurt: (dmg, s, melee) => mateHurt(m, dmg, s, melee),
    spotted: s => mateSpotted(m, s),
  };
}
/** a new game: the chosen people, around the player (who has just woken up, or stands by the scooter) */
function spawnMates(picks: MatePick[]) {
  clearMates();
  const P: V2 = [player.pos.x, player.pos.z];
  const avoid: V2[] = [P];
  for (const v of drive.list) avoid.push([v.pos.x, v.pos.z]);
  picks.forEach((p, i) => {
    const m = makeMate(p, i);
    const q = mateSpot(P, i, avoid);
    avoid.push(q);
    m.pos.set(q[0], 0, q[1]);
    m.yaw = Math.atan2(P[0] - q[0], P[1] - q[1]);
    mates.push(m);
    plaOthers.push(m.mark); // v24.41 the soldiers see them
  });
  matesSettle();
}
function clearMates() {
  for (const m of mates) {
    scene.remove(m.rig.root);
    const i = plaOthers.indexOf(m.mark);
    if (i >= 0) plaOthers.splice(i, 1);
  }
  mates.length = 0;
}
/** after placing them: the trail starts here, and what the player knows from them (the courier's streets, the liaison) */
function matesSettle() {
  mateTrail.reset(player.pos.x, player.pos.z);
  MS.lastX = player.pos.x;
  MS.lastZ = player.pos.z;
  MS.lastStreet = streetPos();
  MS.lastSpace = spaceOf(player.pos.x, player.pos.z);
  MS.lastUp = up ? { b: up.b, f: up.f, roof: !!up.roof } : null;
  MS.car = !!drive.cur;
  for (const m of mates) {
    m.rig.root.position.set(m.pos.x, walkH(m.pos.x, m.pos.z), m.pos.z);
    m.rig.root.rotation.y = m.yaw;
    setWeapon(m.rig, m.equip);
    if (m.st) {
      m.rig.deathV = mates.indexOf(m) % 3;
      m.rig.deadT = 1;
      animate(m.rig, 'death', 0, 0.016);
    } else animate(m.rig, 'idle', 0, 0.016);
  }
}
/** v24.40 the save: only written when there are teammates (a save without them is byte for byte as before) */
function matesSave(): MateSave[] | undefined {
  if (!mates.length) return undefined;
  const P = mapPos();
  const pSp = spaceOf(player.pos.x, player.pos.z);
  return mates.map(m => {
    const sp = spaceOf(m.pos.x, m.pos.z);
    // with the player (riding, upstairs or underground with them, or following close by): beside them again on loading
    const w =
      m.car ||
      (sp === pSp &&
        (sp !== 0 || (m.st === 0 && m.mode === 0 && Math.hypot(m.pos.x - player.pos.x, m.pos.z - player.pos.z) < 25)));
    const s: MateSave = {
      r: m.pick.r,
      g: m.pick.g,
      p: w || sp !== 0 ? [P[0], P[1]] : [m.pos.x, m.pos.z],
      hp: m.hp,
      hu: m.hunger,
      th: m.thirst,
      fa: m.fatigue,
      bl: m.bleed,
      inv: m.inv,
      eq: m.equip,
      k: m.kills,
      m: m.mode,
      f: m.rule,
      s: m.st,
    };
    if (m.st === 1) s.dt = m.downT;
    if (m.st === 2) s.dd = m.diedDay;
    if (m.st) s.wy = m.why;
    if (w) s.w = 1;
    return s;
  });
}
/** v24.40 a saved game: the teammates as they were (those who were with the player, beside them again) */
function matesLoad(list: MateSave[] | undefined) {
  clearMates();
  if (!Array.isArray(list)) return;
  const P: V2 = [player.pos.x, player.pos.z];
  const avoid: V2[] = [P];
  list.forEach((s, i) => {
    if (!s || !s.r) return;
    const m = makeMate({ r: s.r, g: s.g === 'f' ? 'f' : 'm' }, i);
    Object.assign(m, {
      hp: s.hp ?? 100,
      hunger: s.hu ?? 85,
      thirst: s.th ?? 85,
      fatigue: s.fa ?? 10,
      bleed: !!s.bl,
      inv: s.inv || {},
      equip: s.eq || '',
      kills: s.k || 0,
      mode: s.m === 1 ? 1 : 0,
      rule: s.f === 0 || s.f === 2 ? s.f : 1,
      st: s.s === 1 || s.s === 2 ? s.s : 0,
      downT: s.dt ?? 60,
      diedDay: s.dd ?? 0,
      why: s.wy ?? '',
    });
    let q: V2 = Array.isArray(s.p) ? [s.p[0], s.p[1]] : P;
    if (s.w || spaceOf(q[0], q[1]) !== 0) q = mateSpot(P, i, avoid);
    else m.left = m.st === 0 && m.mode === 0; // (not beside the player when saved: they wait for them there)
    avoid.push(q);
    m.pos.set(q[0], 0, q[1]);
    mates.push(m);
    if (m.st !== 2) plaOthers.push(m.mark); // v24.41 the soldiers see them
  });
  matesSettle();
}
/** seats beside the driver: a motorbike takes one behind, a bicycle none, anything with doors three (more in a van, armour, the helicopter) */
function seatsOf(v: { s: { two: boolean; pedal?: boolean; armored?: boolean; air?: boolean; cargo: number } }) {
  if (v.s.two) return v.s.pedal ? 0 : 1;
  if (v.s.air || v.s.armored) return 6;
  return v.s.cargo >= 40 ? 5 : 3;
}
/** the player got into a vehicle: whoever is following and close gets in too, as far as the seats go */
function matesBoard() {
  const v = drive.cur!;
  let seats = seatsOf(v);
  const P = MS;
  const on: string[] = [],
    off: string[] = [];
  for (const m of mates) {
    if (m.st !== 0 || m.mode !== 0 || spaceOf(m.pos.x, m.pos.z) !== 0) continue;
    if (Math.hypot(m.pos.x - P.lastX, m.pos.z - P.lastZ) > 7) {
      m.left = true; // (too far off to get in: they wait where they are)
      continue;
    }
    if (seats > 0) {
      seats--;
      m.car = true;
      m.rig.root.visible = false;
      m.vault = null;
      on.push(mateName2(m));
      MS.boarded++;
    } else {
      off.push(mateName2(m));
      m.left = true;
    }
  }
  if (on.length)
    log(getLanguage() === 'en' ? `${on.join(' and ')} got in with you.` : `${on.join('、')}跟著上車了。`, '#cfe8ff');
  if (off.length)
    log(
      getLanguage() === 'en'
        ? `No room for ${off.join(' and ')}: they wait here for you.`
        : `${off.join('、')}沒位子，在原地等你。`,
      '#cfe8ff',
    );
}
/** out of the vehicle: the passengers get out beside the player */
function matesAlight() {
  const P: V2 = [player.pos.x, player.pos.z];
  const avoid: V2[] = [P];
  for (const v of drive.list) avoid.push([v.pos.x, v.pos.z]);
  mates.forEach((m, i) => {
    if (!m.car) return;
    m.car = false;
    m.left = false;
    const q = mateSpot(P, i + 2, avoid);
    avoid.push(q);
    m.pos.set(q[0], 0, q[1]);
    m.vel.set(0, 0, 0);
    m.ti = -1;
    m.rig.root.visible = true;
  });
}
/**
 * v24.40 the player's position jumped (stairs, a roof, a station gate, the train). Whoever was following within 6 m comes
 * along; anyone else left in an off-map space (a floor that is gone, a station the player has left) goes up to the street
 * there: nobody is ever left where no walls are drawn.
 */
function matesJump(from: V2, fromSpace: number) {
  MS.jumps++;
  const P: V2 = [player.pos.x, player.pos.z];
  const avoid: V2[] = [P];
  let k = 0;
  for (const m of mates) {
    if (m.car) continue;
    const sp = spaceOf(m.pos.x, m.pos.z);
    const along =
      m.st === 0 && m.mode === 0 && !roofB && sp === fromSpace && Math.hypot(m.pos.x - from[0], m.pos.z - from[1]) <= 6;
    if (along) {
      const q = mateSpot(P, k++, avoid);
      avoid.push(q);
      m.pos.set(q[0], 0, q[1]);
      MS.along++;
    } else if (sp !== 0) {
      // (a floor that is gone, or a station the player has left: out to the street there)
      if (!avoid.some(a => a === MS.lastStreet)) avoid.push(MS.lastStreet);
      const q = mateSpot(MS.lastStreet, k++, avoid);
      avoid.push(q);
      m.pos.set(q[0], 0, q[1]);
      m.left = m.st === 0;
      MS.outOf++;
    } else {
      m.left = m.st === 0;
      MS.left++;
      continue;
    }
    m.vel.set(0, 0, 0);
    m.vault = null;
    m.ti = -1;
    m.nv.path = undefined;
    m.door = null;
  }
}
/** v24.40 a skill of the player's, or of a teammate on their feet within 6 m of them (lockpick, repair, medic, rest) */
function teamSkill<K extends keyof Skills>(k: K): Skills[K] | undefined {
  let v = ROLE.skills[k];
  for (const m of mates) {
    if (m.st !== 0 || m.car || spaceOf(m.pos.x, m.pos.z) !== spaceOf(player.pos.x, player.pos.z)) continue;
    if (Math.hypot(m.pos.x - player.pos.x, m.pos.z - player.pos.z) > 6) continue;
    const w = mateRole(m).skills[k];
    if (w !== undefined && (v === undefined || (typeof w === 'number' ? w > (v as number) : !!w))) v = w;
  }
  return v;
}
/** the teammate whose skill it is (the line that says who did it), or null when it is the player's own */
function skillBy<K extends keyof Skills>(k: K): Mate | null {
  const own = ROLE.skills[k];
  for (const m of mates) {
    if (m.st !== 0 || m.car || spaceOf(m.pos.x, m.pos.z) !== spaceOf(player.pos.x, player.pos.z)) continue;
    if (Math.hypot(m.pos.x - player.pos.x, m.pos.z - player.pos.z) > 6) continue;
    const w = mateRole(m).skills[k];
    if (w !== undefined && (own === undefined || (typeof w === 'number' ? w > (own as number) : false))) return m;
  }
  return null;
}
/** v24.40 hunger, thirst, tiredness, bleeding: the same rates as the player's; they eat and drink from their own pack */
function mateVitals(m: Mate, dt: number, gm: number) {
  if (m.st === 2) return;
  m.sayT -= dt;
  m.hunger = clamp(m.hunger - gm * 2.2, 0, 100);
  m.thirst = clamp(m.thirst - gm * 3.2, 0, 100);
  m.fatigue = clamp(m.fatigue + (m.sleeping ? -gm * 14 * (mateRole(m).skills.rest ?? 1) : gm * 2.6), 0, 100);
  // (soaked in the same rain as the player, out in it with them)
  if (WX.soak >= 0.6 && !m.car && spaceOf(m.pos.x, m.pos.z) === 0 && !indoorAt(m.pos.x, m.pos.z))
    m.fatigue = Math.min(100, m.fatigue + gm * 2);
  if (m.st === 1) return;
  if (m.hunger <= 0 || m.thirst <= 0) m.hp -= gm * 8;
  if (m.bleed) m.hp -= dt * 0.6;
  if (!m.bleed && m.hunger > 50 && m.thirst > 50)
    m.hp = Math.min(100, m.hp + gm * (m.hunger >= 80 && m.thirst >= 80 ? 18 : 6));
  m.useT -= dt;
  if (m.useT <= 0) {
    m.useT = 3;
    const k = pickConsumable(m.inv, ITEMS, m);
    if (k) mateUse(m, k);
    else if (m.bleed && !m.inv.bandage && !m.inv.medkit)
      mateSay(m, '我在流血……你有繃帶嗎？', 'I’m bleeding… do you have a bandage?', '#f99', 40);
    else if (m.hunger < 15)
      mateSay(m, '我好餓……你有吃的嗎？', 'I’m starving… do you have anything to eat?', '#fd9', 90);
    else if (m.thirst < 15) mateSay(m, '我好渴……有水嗎？', 'I’m so thirsty… any water?', '#fd9', 90);
  }
  if (m.hp <= 0) {
    const why = m.hunger <= 0 || m.thirst <= 0 ? 'starve' : 'bleed';
    // (v24.42 riding: they hang on in the air, and on the ground are lifted out beside the vehicle)
    if (m.car) mateRide(m, 0, why);
    else mateDown(m, why);
  }
}
/** a teammate eats, drinks or treats itself (a nurse treats twice as well, as the player does) */
function mateUse(m: Mate, k: string) {
  const d = ITEMS[k];
  m.hunger = clamp(m.hunger + (d.hunger || 0), 0, 100);
  m.thirst = clamp(m.thirst + (d.thirst || 0), 0, 100);
  m.fatigue = clamp(m.fatigue + (d.fatigue || 0), 0, 100);
  m.hp = clamp(m.hp + (d.hp || 0) * (d.kind === 'med' ? (mateRole(m).skills.medic ?? 1) : 1), 0, 100);
  if (d.stopBleed && m.bleed) {
    m.bleed = false;
    log(
      getLanguage() === 'en'
        ? `${mateName2(m)} stops the bleeding with a ${d.name}.`
        : `${mateName2(m)}用${d.name}止住了血。`,
      '#9f9',
    );
  }
  if (d.risk && Math.random() < d.risk) {
    m.hp = clamp(m.hp - 8, 0, 100);
    m.thirst = clamp(m.thirst - 12, 0, 100);
  }
  if (--m.inv[k] <= 0) delete m.inv[k];
  MS.used++;
}
/** v24.40 down: sixty seconds in which a bandage or a medical kit brings them back; then they are gone */
function mateDown(m: Mate, why: string) {
  if (m.st) return;
  m.st = 1;
  m.hp = 0;
  m.downT = 60;
  m.why = why;
  m.pend = null; // (a swing, a soldier in mind, a bandage half on: all dropped)
  m.foeS = null;
  m.aidT = 0;
  m.bleed = false;
  m.vault = null;
  m.car = false;
  m.rig.root.visible = true;
  log(
    getLanguage() === 'en'
      ? `${mateName2(m)} is down! You have 60 seconds: a bandage or a medical kit can still save them (${MOBILE ? 'tap Save beside them' : `${keyLabel('interact')} beside them`}).`
      : `${mateName2(m)}倒下了！60 秒內用繃帶或急救包還救得回來（${MOBILE ? '在旁邊點「救人」' : `在旁邊按 ${keyLabel('interact')}`}）。`,
    '#f66',
  );
  if (mateOf(curCont) === m) renderPanel();
  slowDown(tr('隊友倒下了', 'A teammate is down'));
}
function mateDie(m: Mate) {
  if (m.st === 2) return;
  m.st = 2;
  m.body = spaceOf(m.pos.x, m.pos.z) === 0;
  m.diedDay = Math.floor(gameMin / 1440) + 1;
  MS.died++;
  // what they carried stays where they fell (in an off-map space: at the street there)
  const onMap = spaceOf(m.pos.x, m.pos.z) === 0;
  const p: V2 = onMap ? [m.pos.x, m.pos.z] : freeNear(MS.lastStreet, 1.5);
  const id = 'mategear' + m.id.slice(4);
  if (Object.keys(m.inv).length && !conts.some(c => c.id === id)) {
    const c = makeCont(id, p, 'crate', undefined, { ...m.inv });
    c.label = '隊友的遺物';
  }
  m.inv = {};
  const i = plaOthers.indexOf(m.mark);
  if (i >= 0) plaOthers.splice(i, 1);
  if (mateOf(curCont) === m) closePanel();
  log(
    getLanguage() === 'en'
      ? `${mateName2(m)} (${mateRole(m).name}) is gone. Their pack lies where they fell.`
      : `${mateName2(m)}（${mateRole(m).name}）走了。${ta(m)}的背包留在倒下的地方。`,
    '#d9b',
  );
}
/** a teammate who is down and within reach of the player, for [E] */
function mateDownNear(r = 1.8) {
  return (
    mates.find(
      m =>
        m.st === 1 &&
        spaceOf(m.pos.x, m.pos.z) === spaceOf(player.pos.x, player.pos.z) &&
        Math.hypot(m.pos.x - player.pos.x, m.pos.z - player.pos.z) < r,
    ) || null
  );
}
function mateRescuePrompt() {
  const m = !drive.cur && (player.inv.medkit || player.inv.bandage) ? mateDownNear() : null;
  if (!m) return '';
  return getLanguage() === 'en'
    ? `[E] Save ${mateName2(m)} (${Math.ceil(m.downT)} s)`
    : `[E] 救${mateName2(m)}（剩 ${Math.ceil(m.downT)} 秒）`;
}
/** [E] beside a teammate who is down: a medical kit, else a bandage, from the player's pack */
function mateRescue() {
  // (with nothing to treat them with, E does what it would do anyway: a cabinet near may hold the bandage)
  const kit = player.inv.medkit ? 'medkit' : player.inv.bandage ? 'bandage' : '';
  const m = !drive.cur && kit ? mateDownNear() : null;
  if (!m) return false;
  if (--player.inv[kit] <= 0) delete player.inv[kit];
  // (who treats them: the player, or a nurse beside the player; not the one lying there)
  const mult = teamSkill('medic') ?? 1;
  m.st = 0;
  m.hp = (kit === 'medkit' ? 45 : 25) * mult;
  m.bleed = false;
  m.downT = 0;
  m.ti = -1;
  m.rig.deadT = 0;
  MS.saved++;
  log(
    getLanguage() === 'en'
      ? `You patch ${mateName2(m)} up with a ${ITEMS[kit].name}. They are back on their feet.`
      : `你用${ITEMS[kit].name}幫${mateName2(m)}止血包紮，${ta(m)}撐著站了起來。`,
    '#9f9',
  );
  mateSay(m, '……謝了。我還走得動。', '…Thanks. I can still walk.');
  return true;
}
/** v24.41 who hit a soldier, when it was not the player: where he then looks, whom he goes after, and who downed him */
type HitBy = {
  /** where the shot or blow came from (map coordinates) */
  p: V2;
  /** the mark he goes after (a teammate's id), when the shooter is one */
  id?: string;
  /** a soldier down: credited here, not to the player */
  kill?: () => void;
  /** "阿財", "陸軍守備第 307 營・二連殘部": who downed him, in the log */
  name?: string;
};
/** v24.41 a teammate as the one who hit a soldier */
const mateBy = (m: Mate): HitBy => ({
  p: [m.mark.p[0], m.mark.p[1]],
  id: m.id,
  kill: () => m.kills++,
  name: mateName2(m),
});
/** v24.41 hurt (a soldier's round or rifle butt, or a blast: s null): bleeding, a stagger, down at nothing left */
function mateHurt(m: Mate, dmg: number, s: Sol | null, melee: boolean, bleedP = 0.45) {
  if (m.st === 2 || m.car) return;
  if (m.st === 1) {
    // (down: a blast finishes them; a soldier does not fire on someone down)
    if (!s && dmg > 20) mateDie(m);
    return;
  }
  m.hp -= dmg;
  m.hurtAt = performance.now();
  m.rig.hurtT = 0.35;
  m.rig.hurtSide = Math.random() < 0.5 ? -1 : 1;
  m.stun = melee ? 0.45 : 0.3;
  if (melee && s) {
    // knocked back a little, as the player is
    const dx = m.pos.x - s.pos.x,
      dz = m.pos.z - s.pos.z,
      L = Math.hypot(dx, dz) || 1;
    const kb = m.pos.clone();
    kb.x += (dx / L) * 0.6;
    kb.z += (dz / L) * 0.6;
    if (placeAt(kb.x, kb.z) === placeAt(m.pos.x, m.pos.z)) {
      collide(kb, 0.35);
      m.pos.copy(kb);
    }
  }
  if (!melee && !m.bleed && Math.random() < bleedP) m.bleed = true;
  if (s) m.foeS = s;
  if (m.hp <= 0) return mateDown(m, s ? 'shot' : 'blast');
  if (m.sayT <= 0)
    mateSay(
      m,
      melee ? '被槍托打到了！' : m.bleed ? '我中彈了，在流血！' : '我被打到了！',
      melee ? 'Rifle butt, ugh!' : m.bleed ? 'I’m hit, I’m bleeding!' : 'I’m hit!',
      '#f99',
      6,
    );
  slowDown(tr('隊友受傷了', 'A teammate is hurt'));
}
/** v24.41 a soldier has just spotted a teammate */
function mateSpotted(m: Mate, s: Sol) {
  m.spottedAt = performance.now();
  m.foeS = s;
  if (m.sayT <= 0) mateSay(m, '被發現了！', 'They’ve seen me!', '#f66', 8);
}
/** v24.41 what a blast does to a teammate: the same rule as at that site for the player */
type BlastRule = {
  /** walls between them stop it (the player's grenade) */
  reach?: boolean;
  /** indoors or upstairs: times this (none: no reduction at that site, as for the player) */
  indoor?: (d: number) => number;
  /** a low wall or pillar beside them, beyond `coverFrom` metres: times this */
  cover?: number;
  coverFrom?: number;
  /** in another building or room than the blast: times this */
  place?: number;
  /** bleeding when it does more than 15 (where the player bleeds) */
  bleed?: boolean;
  /** upstairs: a street blast does not reach them (where it does not reach the player), or measured with the height */
  up?: 'skip' | { y: number };
};
/**
 * v24.41 the blasts that reach the player reach the teammates the same way: measured where they really are (upstairs,
 * where the floor is on the map; a blast in the floors' own space, there), nothing underground unless it went off down
 * there; riders take what the vehicle's driver takes
 */
function matesBlast(p: V2, r: number, dmgAt: (d: number) => number, R: BlastRule = {}) {
  const bs = spaceOf(p[0], p[1]);
  for (const m of mates) {
    if (m.st === 2) continue;
    if (m.car) {
      // (in the vehicle with the player: as close as the player; armour stops nine tenths)
      const d = Math.hypot(player.pos.x - p[0], player.pos.z - p[1]);
      const dmg = d < r ? dmgAt(d) * (drive.cur?.gun ? 0.1 : 1) : 0;
      if (dmg > 0) mateRide(m, dmg);
      continue;
    }
    const sp = spaceOf(m.pos.x, m.pos.z);
    let q: V2;
    if (bs !== 0) {
      if (sp !== bs) continue; // (a blast upstairs or underground stays there)
      q = [m.pos.x, m.pos.z];
    } else {
      if (sp === 2) continue; // (nothing reaches underground)
      if (sp === 1 && R.up === 'skip') continue;
      q = [m.mark.p[0], m.mark.p[1]];
    }
    const dy = sp === 1 && bs === 0 && R.up && R.up !== 'skip' && up ? up.fy + 1 - R.up.y : 0;
    const d = Math.hypot(q[0] - p[0], q[1] - p[1], dy);
    if (d >= r) continue;
    if (R.reach && !blastReach(p, bs !== 0 ? q : [q[0], q[1]])) continue;
    let dmg = dmgAt(d);
    if (dmg <= 0) continue;
    if (R.indoor && (sp === 1 || indoorAt(m.pos.x, m.pos.z))) dmg *= R.indoor(d);
    else if (R.place !== undefined && placeAt(p[0], p[1]) !== placeAt(m.pos.x, m.pos.z)) dmg *= R.place;
    else if (R.cover !== undefined && d > (R.coverFrom ?? 0) && findCover(m.pos.x, m.pos.z, 1.3)) dmg *= R.cover;
    mateHurt(m, dmg, null, false, R.bleed && dmg > 15 ? 1 : 0);
  }
}
/** v24.41 hurt riding with the player (a crash, a blast by the vehicle); down, they are lifted out beside it */
function mateRide(m: Mate, n: number, why = 'blast') {
  if (m.st !== 0) return;
  m.hp -= n;
  if (n > 0) m.hurtAt = performance.now();
  if (m.hp > 0) return;
  // (v24.42 in the air nobody is put out: they hang on until it is down)
  if (drive.cur?.s.air && (drive.cur.alt ?? 0) > 0.3) return void (m.hp = 1);
  m.car = false;
  m.left = false;
  const q = mateSpot([player.pos.x, player.pos.z], mates.indexOf(m) + 3, [[player.pos.x, player.pos.z]]);
  m.pos.set(q[0], 0, q[1]);
  mateDown(m, why);
}

const FISTS = { dmg: 8, range: 1.1, noise: 2, cd: 0.5, kind: 'melee' } as any;
/**
 * v24.41 a teammate in a fight: the soldier to take on (the one after them first, then the nearest in sight), by the
 * fire rule; a gun from where they stand (no rounds: a magazine emptied, else the next weapon), anything else to swing
 * by closing in. Returns where to go instead of following (null: stand and fight), or undefined when not fighting.
 */
function mateFight(m: Mate, dt: number, dP: number, night: boolean): { goal: V2 | null; speed: number } | undefined {
  m.cd -= dt;
  m.scanT -= dt;
  const me: V2 = [m.pos.x, m.pos.z];
  // (what they hold is in their pack: if it has gone, the best of what is left)
  if (m.equip && !(m.inv[m.equip] > 0)) m.equip = pickWeapon(m.inv, ITEMS);
  const following = m.mode === 0 && !m.left;
  const k = m.equip;
  const d = k ? ITEMS[k] : FISTS;
  const gun = d.kind === 'gun' && !d.at;
  const reach = gun ? Math.min(d.range || 25, 28) : 9;
  // (only soldiers the soldier loop is running: within 120 m of where the player is on the map)
  const Pm = mapPos();
  const awake = (q: Sol) =>
    q.state !== 'dead' && q.mesh.visible && sols.includes(q) && Math.hypot(q.pos.x - Pm[0], q.pos.z - Pm[1]) <= 120;
  const now = performance.now();
  const may = (q: Sol, dd: number) =>
    engages(m.rule, {
      foeOnUs: q.foe === m.id && q.state === 'combat',
      close: dd < 1.9,
      fighting: q.state === 'combat',
      playerFired: now - MS.fireAt < 10000,
      hurt: now - m.hurtAt < 15000,
      sneaking: player.sneak,
    });
  // the soldier they have in mind: still there, and still one to take on?
  let s = m.foeS;
  if (s && (!awake(s) || !may(s, Math.hypot(s.pos.x - me[0], s.pos.z - me[1])))) s = m.foeS = null;
  if (m.scanT <= 0) {
    m.scanT = 0.3;
    // the one after them first, else the nearest the fire rule lets them take on (a nearer one it does not, hides none)
    let best: Sol | null = null,
      bd = reach,
      mine: Sol | null = null,
      md = reach;
    for (const q of sols) {
      if (!awake(q)) continue;
      const dd = Math.hypot(q.pos.x - me[0], q.pos.z - me[1]);
      if (dd >= reach || !may(q, dd) || !los(me, [q.pos.x, q.pos.z])) continue;
      if (q.foe === m.id && dd < md) ((md = dd), (mine = q));
      if (dd < bd) ((bd = dd), (best = q));
    }
    s = m.foeS = mine || best;
  }
  if (!s) return undefined;
  const dist = Math.hypot(s.pos.x - me[0], s.pos.z - me[1]);
  // face him
  m.face = Math.atan2(s.pos.x - me[0], s.pos.z - me[1]);
  if (gun) {
    // rounds: what is loose, else a magazine emptied into the pack, else put the gun away
    if (!(m.inv[d.ammo!] > 0)) {
      const mag = Object.keys(m.inv).find(q => ITEMS[q]?.mag && ITEMS[q].ammo === d.ammo && m.inv[q] > 0);
      if (mag) {
        m.inv[d.ammo!] = (m.inv[d.ammo!] || 0) + ITEMS[mag].mag!;
        if (--m.inv[mag] <= 0) delete m.inv[mag];
      } else {
        m.equip = pickWeapon(m.inv, ITEMS);
        return undefined;
      }
    }
    m.aiming = true;
    if (m.cd <= 0) {
      m.cd = (d.cd || 0.4) * 2.2 + Math.random() * 0.35;
      if (--m.inv[d.ammo!] <= 0) delete m.inv[d.ammo!];
      gunFx(m.rig, false);
      AU.gunshot(AU.gunKind(k, d), mateHeard(me), indoorAt(player.pos.x, player.pos.z) || inMetro(player.pos.z));
      noise(me[0], me[1], d.noise || 40, true);
      const clear = shotRay(me, [s.pos.x, s.pos.z], 1.35, s.crouch ? 0.75 : 1.25) >= 1;
      const hitP =
        Math.max(0.12, 0.6 - (dist / (d.range || 25)) * 0.45) *
        (night ? 0.75 : 1) *
        (s.crouch ? 0.6 : 1) *
        (m.moving > 1 ? 0.6 : 1);
      const hit = clear && Math.random() < hitP;
      const from = new THREE.Vector3(m.pos.x, 0, m.pos.z);
      tracer(
        from,
        hit ? s.pos : new THREE.Vector3(s.pos.x + (Math.random() - 0.5) * 3, 0, s.pos.z + (Math.random() - 0.5) * 3),
      );
      MS.shots++;
      if (hit) {
        MS.hits++;
        damageSol(s, (d.dmg || 20) * (0.8 + Math.random() * 0.4), false, mateBy(m));
      }
    }
    // (stand and shoot; one following the player keeps up with them when they get away)
    return following && dP > 12 ? undefined : { goal: null, speed: 0 };
  }
  // something to swing (or bare hands): close in, then strike at the moment the blow lands
  const r = (d.range || 1.1) + 0.2;
  if (dist > r) {
    // (never far after him: one following the player stays within 15 m of them)
    if (dist > 8 || (following && dP > 15) || (m.rule === 0 && !(s.foe === m.id))) return undefined;
    // (one who has not seen them yet is stalked, crouched and silent; one in a fight is run at)
    const stalk = s.state !== 'combat';
    if (stalk) m.sneak = true;
    return { goal: [s.pos.x, s.pos.z], speed: stalk ? 2.2 : 5 };
  }
  if (m.cd <= 0 && !m.pend) {
    m.cd = Math.max(0.6, (d.cd || 0.5) * 1.4);
    const dur = Math.max(0.42, (d.cd || 0.5) * 0.85);
    startMelee(m.rig, dur);
    m.pend = { s, d, t: dur * 0.44 };
    noise(me[0], me[1], d.noise || 2, true);
  }
  return { goal: null, speed: 0 };
}
/** how far from the player a teammate's sound is heard (where the player really is: upstairs, the floor's place) */
function mateHeard(me: V2) {
  const L = nearPos();
  return Math.hypot(me[0] - L[0], me[1] - L[1]);
}
/** v24.41 a teammate's blow lands at the contact frame of the swing (its own timer: it lands whether drawn or not) */
function mateBlow(m: Mate, dt: number) {
  const p = m.pend;
  if (!p) return;
  if ((p.t -= dt) > 0) return;
  m.pend = null;
  const s = p.s;
  if (s.state === 'dead' || !sols.includes(s)) return;
  const dx = s.pos.x - m.pos.x,
    dz = s.pos.z - m.pos.z,
    dist = Math.hypot(dx, dz);
  const fwd = (Math.sin(m.yaw) * dx + Math.cos(m.yaw) * dz) / (dist || 1);
  const dd = mateHeard([m.pos.x, m.pos.z]);
  if (dist > (p.d.range || 1.1) + 0.4 || fwd < 0.4) {
    AU.swish(dd, false);
    return;
  }
  const stealth = s.state !== 'combat' && s.alert < 0.5;
  damageSol(s, (p.d.dmg || 8) * (stealth ? 3.2 : 1) * (0.85 + Math.random() * 0.3), stealth, mateBy(m));
  hitStop(m.rig, 0.07);
  hitStop(s.rig, 0.07);
  AU.meleeHit(dd, m.rig.weaponKind !== 'knife');
  MS.blows++;
  const kb = s.pos
    .clone()
    .addScaledVector(new THREE.Vector3(dx / (dist || 1), 0, dz / (dist || 1)), s.hp > 0 ? 0.45 : 0.25);
  if (placeAt(kb.x, kb.z) === placeAt(s.pos.x, s.pos.z)) {
    s.pos.copy(kb);
    collide(s.pos, 0.35);
  }
}
/** v24.41 someone down within 20 m and a bandage or kit in the pack: go over and bring them back (a few seconds) */
function mateAid(m: Mate, dt: number, sp: number): { goal: V2 | null; speed: number } | null {
  if (!m.inv.bandage && !m.inv.medkit) return ((m.aidT = 0), null);
  let o: Mate | null = null,
    od = 20;
  for (const q of mates) {
    if (q === m || q.st !== 1 || spaceOf(q.pos.x, q.pos.z) !== sp) continue;
    const d = Math.hypot(q.pos.x - m.pos.x, q.pos.z - m.pos.z);
    if (d < od) ((od = d), (o = q));
  }
  if (!o) return ((m.aidT = 0), null);
  if (od > 1.1) {
    m.aidT = 0;
    // (round a corner: a path to them)
    const to: V2 = [o.pos.x, o.pos.z];
    const g = sp === 0 && !los([m.pos.x, m.pos.z], to) ? mateNavTo(m, to, dt) : to;
    return { goal: g, speed: 5 };
  }
  m.face = Math.atan2(o.pos.x - m.pos.x, o.pos.z - m.pos.z);
  m.aidT += dt;
  if (m.aidT < 2.5) return { goal: null, speed: 0 };
  const kit = m.inv.medkit ? 'medkit' : 'bandage';
  if (--m.inv[kit] <= 0) delete m.inv[kit];
  o.st = 0;
  o.hp = (kit === 'medkit' ? 45 : 25) * (mateRole(m).skills.medic ?? 1);
  o.bleed = false;
  o.downT = 0;
  o.ti = -1;
  o.rig.deadT = 0;
  m.aidT = 0;
  MS.aided++;
  log(
    getLanguage() === 'en'
      ? `${mateName2(m)} gets ${mateName2(o)} back on their feet (${ITEMS[kit].name}).`
      : `${mateName2(m)}用${ITEMS[kit].name}把${mateName2(o)}救了起來。`,
    '#9f9',
  );
  return { goal: null, speed: 0 };
}
/**
 * v24.42 the teammates out in the street, as the drone, the helicopters, the snipers and the armour see them: on their
 * feet, not riding, on the map (not upstairs, not underground); hidden indoors or close under a wall, as the player is
 */
function matesOut() {
  return mates
    .filter(m => m.st === 0 && !m.car && spaceOf(m.pos.x, m.pos.z) === 0 && mateGround(m.pos.x, m.pos.z))
    .map(m => ({
      m,
      id: m.id,
      name: mateName2(m),
      p: m.pos,
      hidden:
        indoorAt(m.pos.x, m.pos.z) ||
        [
          [1.6, 0],
          [-1.6, 0],
          [0, 1.6],
          [0, -1.6],
        ].some(([dx, dz]) => bldAt(m.pos.x + dx, m.pos.z + dz)),
    }));
}
/** v24.42 a round from above or from a vehicle's gun (no soldier to go after: a stagger, maybe bleeding) */
const mateShot = (m: Mate, n: number, bleed: number) => mateHurt(m, n, null, false, bleed);
/** is the ground under them loaded (walls only exist on loaded district tiles) */
function mateGround(x: number, z: number) {
  if (spaceOf(x, z) !== 0 || inCore(x, z) || !district.ix) return true;
  const T = district.ix.T,
    k = Math.floor(x / T) + '_' + Math.floor(z / T);
  return !district.ix.tiles[k] || district.tiles.has(k);
}
/**
 * v24.40 every frame, once the player has moved: the teammates follow the player's steps (the trail), take the same
 * doors and low walls, keep their pace (sneak when the player sneaks, run to catch up), come along up the stairs and
 * down into the metro, ride along, and stand watching the way you came when you stop.
 */
function updateMates(dt: number, gm: number) {
  if (!mates.length) return;
  const P = player.pos;
  const inCar = !!drive.cur;
  const pSpace = spaceOf(P.x, P.z);
  if (inCar !== MS.car) {
    if (inCar) matesBoard();
    else matesAlight();
    MS.car = inCar;
    mateTrail.reset(P.x, P.z);
  } else if (
    !inCar &&
    (Math.hypot(P.x - MS.lastX, P.z - MS.lastZ) > 3 ||
      (up?.b ?? null) !== (MS.lastUp?.b ?? null) ||
      (up?.f ?? 0) !== (MS.lastUp?.f ?? 0) ||
      !!up?.roof !== !!MS.lastUp?.roof)
  ) {
    matesJump([MS.lastX, MS.lastZ], MS.lastSpace);
    mateTrail.reset(P.x, P.z);
  }
  if (!inCar && !roofB) mateTrail.push(P.x, P.z, player.vaultT > 0);
  const night = isNight();
  mates.forEach((m, i) => {
    mateVitals(m, dt, gm);
    updateMate(m, i, dt, pSpace, night);
  });
  MS.lastX = P.x;
  MS.lastZ = P.z;
  MS.lastSpace = pSpace;
  MS.lastStreet = streetPos();
  MS.lastUp = up ? { b: up.b, f: up.f, roof: !!up.roof } : null;
}
function updateMate(m: Mate, i: number, dt: number, pSpace: number, night: boolean) {
  const P = player.pos;
  if (m.car) {
    m.pos.set(P.x, 0, P.z);
    m.rig.root.visible = false;
    m.mark.p[0] = m.pos.x;
    m.mark.p[1] = m.pos.z;
    return;
  }
  const sp = spaceOf(m.pos.x, m.pos.z);
  const same = sp === pSpace;
  const dP = Math.hypot(P.x - m.pos.x, P.z - m.pos.z);
  const far = !same || dP > 150;
  m.rig.root.visible = !far && (m.st !== 2 || m.body);
  // (v24.42 one down or dead lies where they are: lifted out of a vehicle, brought down the stairs with the player)
  if (m.st && !far) m.rig.root.position.set(m.pos.x, walkH(m.pos.x, m.pos.z), m.pos.z);
  if (m.st === 2) {
    if (!far && m.body && m.rig.deadT < 1) animate(m.rig, 'death', 0, dt);
    return;
  }
  if (m.st === 1) {
    m.downT -= dt;
    mateMarkAt(m, sp);
    if (!far) animate(m.rig, 'death', 0, dt);
    if (m.downT <= 0) mateDie(m);
    return;
  }
  // asleep while the player sleeps (in the same place)
  m.sleeping = player.sleeping && same && dP < 12;
  let goal: V2 | null = null,
    speed = 0;
  // left behind: they wait until the player is back near them
  if (m.left && same && dP < 15 && !drive.cur) m.left = false;
  const called = m.mode === 0 && !m.left && same && !drive.cur && !player.sleeping && !roofB && !m.sleeping;
  // (they walk only on ground that is loaded; called from streets that are gone, they come back where the player is)
  const follow = called && mateGround(m.pos.x, m.pos.z);
  const sneak = player.sneak || !!player.cover;
  m.sneak = (follow || (same && dP < 20)) && sneak;
  m.cover = same && dP < 3 && !!player.cover;
  // v24.41 a fight comes first (by the fire rule), then someone down to bring back, then following
  m.stun = Math.max(0, m.stun - dt);
  m.aiming = false;
  m.face = null;
  const F = sp === 0 && !m.sleeping && !PRO.hide ? mateFight(m, dt, dP, night) : undefined;
  const A = F || m.sleeping ? null : mateAid(m, dt, sp);
  if (F) m.aidT = 0;
  mateBlow(m, dt); // v24.41 (at the contact frame of the swing)
  if (F) {
    goal = F.goal;
    speed = F.speed;
  } else if (A) {
    goal = A.goal;
    speed = A.speed;
  } else if (called && dP > 60) {
    // far behind (the player ran off, or the streets around them are gone): back where the player walked
    const T = mateTrail.behind(1.6 + i * 1.1),
      q = mateTrail.at(T);
    if (q && mateTrail.len >= 1.6 + i * 1.1 && bodyFits(q.x, q.z)) {
      m.pos.set(q.x, 0, q.z);
      m.ti = T;
    } else {
      const taken: V2[] = [[P.x, P.z], ...mates.filter(o => o !== m).map(o => [o.pos.x, o.pos.z] as V2)];
      const s = mateSpot([P.x, P.z], i, taken);
      m.pos.set(s[0], 0, s[1]);
      m.ti = -1;
    }
    m.vel.set(0, 0, 0);
    m.stuckT = 0;
    MS.teleports++;
  } else if (follow && mateTrail.len < 1.6 + i * 1.1 && dP < 4.5 + i * 1.1) {
    // the player has not walked far since the trail began (just woken, just come up the stairs): stay put, unless right
    // on top of them (never closer than an arm's length)
    if (dP < 0.9) {
      goal = [m.pos.x + (m.pos.x - P.x) / (dP || 1), m.pos.z + (m.pos.z - P.z) / (dP || 1)];
      speed = 1.2;
    }
  } else if (follow) {
    const gap = 1.6 + i * 1.1;
    const T = mateTrail.behind(gap);
    if (m.ti >= 0 && !mateTrail.has(m.ti)) m.ti = -1;
    const me: V2 = [m.pos.x, m.pos.z];
    if (m.ti < 0 && dP < 12 && mateTrail.len >= gap) {
      const j = mateTrail.nearest(m.pos.x, m.pos.z, q => los(me, q), 5);
      if (j >= 0) m.ti = Math.min(j, T);
    }
    if (m.ti >= 0) {
      m.nv.path = undefined;
      // on along the trail while the point after next can be walked to straight (no zig-zags)
      while (m.ti < T) {
        const q = mateTrail.at(m.ti),
          n = mateTrail.at(m.ti + 1);
        if (n.v && !q.v) {
          if (Math.hypot(q.x - m.pos.x, q.z - m.pos.z) < 0.45) {
            // the player vaulted a low wall here: so do they
            let k = m.ti + 1;
            while (k < mateTrail.head && mateTrail.at(k).v) k++;
            const b = mateTrail.at(k);
            m.vault = { a: m.pos.clone(), b: new THREE.Vector3(b.x, 0, b.z), t: 0, to: k };
            m.rig.vaultT = 0.55;
            MS.vaults++;
          }
          break;
        }
        const dq = Math.hypot(q.x - m.pos.x, q.z - m.pos.z);
        if (dq < 0.35 || (dq < 2.4 && Math.hypot(n.x - m.pos.x, n.z - m.pos.z) < 3 && los(me, [n.x, n.z]))) m.ti++;
        else break;
      }
      const q = mateTrail.at(Math.min(m.ti, T));
      const tq = mateTrail.at(T);
      const lag = m.ti <= T ? tq.d - q.d + Math.hypot(q.x - m.pos.x, q.z - m.pos.z) : 0;
      if (lag > 0.4 && dP > 1.1) {
        goal = [q.x, q.z];
        speed = sneak ? (lag > 2.4 ? 2.4 : 1.6) : lag > 5 ? 6 : lag > 2.4 ? 4.4 : 3.4;
      }
    } else {
      // off the trail (just come along, loaded, called back from waiting): a path back to the player
      goal = sp === 0 && pSpace === 0 && !offMap(P.x, P.z) ? mateNavTo(m, [P.x, P.z], dt) : [P.x, P.z];
      if (dP < 1.6 + i * 1.1) goal = null;
      speed = sneak ? 2.4 : dP > 6 ? 6 : 3.4;
    }
  }
  if (m.fatigue >= 95) speed = Math.min(speed, 3.4);
  if (m.fatigue > 80) speed *= 0.7;
  if (m.stun > 0) speed *= 0.25;
  // moving
  const ox = m.pos.x,
    oz = m.pos.z;
  if (m.vault) {
    m.vault.t += dt / 0.55;
    const t = Math.min(1, m.vault.t);
    m.pos.lerpVectors(m.vault.a, m.vault.b, t * t * (3 - 2 * t));
    if (t >= 1) {
      m.ti = m.vault.to;
      m.vault = null;
    }
  } else if (goal && speed > 0) {
    const gx = goal[0] - m.pos.x,
      gz = goal[1] - m.pos.z,
      gl = Math.hypot(gx, gz);
    if (gl > 0.05) {
      mateDoor(m, goal);
      const want = new THREE.Vector3((gx / gl) * speed, 0, (gz / gl) * speed);
      m.vel.lerp(want, Math.min(1, dt * (want.lengthSq() > m.vel.lengthSq() ? 9 : 7)));
      m.pos.addScaledVector(m.vel, dt);
      if (gl < m.vel.length() * dt) m.pos.set(goal[0], 0, goal[1]);
    }
  } else m.vel.multiplyScalar(Math.max(0, 1 - dt * 8));
  if (!m.vault) {
    if (!goal && m.vel.lengthSq() > 0.0004) m.pos.addScaledVector(m.vel, dt);
    collide(m.pos, 0.35);
    collideDoors(m.pos);
    if (sp === 0) {
      const b = roadT.barrierAt(m.pos.x, m.pos.z, 1.1);
      if (b) {
        const dx = m.pos.x - b.x,
          dz = m.pos.z - b.z,
          L = Math.hypot(dx, dz) || 1;
        m.pos.x = b.x + (dx / L) * 1.1;
        m.pos.z = b.z + (dz / L) * 1.1;
      }
      const w = roadT.wreckNear(m.pos.x, m.pos.z, 1.4);
      if (w) {
        const dx = m.pos.x - w.x,
          dz = m.pos.z - w.z,
          L = Math.hypot(dx, dz) || 1;
        m.pos.x = w.x + (dx / L) * 1.4;
        m.pos.z = w.z + (dz / L) * 1.4;
      }
    }
  }
  m.moving = Math.hypot(m.pos.x - ox, m.pos.z - oz) / Math.max(dt, 1e-4);
  if (m.moving > 3.6) m.fatigue = Math.min(100, m.fatigue + dt * 0.25); // (as the player tires running)
  // stuck: back to a path, then (out of the way, or far) where the player walked
  if (goal && speed > 0 && !m.vault && m.moving < speed * 0.2) m.stuckT += dt;
  else m.stuckT = Math.max(0, m.stuckT - dt * 2);
  if (m.stuckT > 2.5 && m.ti >= 0) {
    m.ti = -1;
    m.stuckT = 1;
  } else if (m.stuckT > 6 && dP > 8) {
    const T = mateTrail.behind(1.6 + i * 1.1),
      q = mateTrail.at(T);
    if (q && bodyFits(q.x, q.z)) {
      m.pos.set(q.x, 0, q.z);
      m.ti = T;
      MS.teleports++;
    }
    m.stuckT = 0;
  }
  mateDoorBehind(m);
  // footsteps (heard by the soldiers as the player's are: walking 3.5 m, running 11 m; nothing when sneaking)
  if (m.moving > 0.2 && !m.sneak && sp === 0) {
    m.noiseA += dt;
    const run = m.moving > 3.6;
    if (m.noiseA > (run ? 0.5 : 1)) {
      m.noiseA = 0;
      noise(m.pos.x, m.pos.z, run ? 11 : 3.5, true);
    }
    m.stepA += m.moving * dt;
    if (m.stepA > (run ? 1.1 : 0.8)) {
      m.stepA = 0;
      const dd = Math.hypot(m.pos.x - P.x, m.pos.z - P.z);
      if (dd < 22) AU.footstep(surfaceAt(m.pos.x, m.pos.z), dd, false, run);
    }
  }
  // facing: where they are going; standing, the way the player came (each a little to one side)
  let want = m.yaw;
  if (m.face !== null) want = m.face;
  else if (m.moving > 0.3) want = Math.atan2(m.vel.x, m.vel.z);
  else if (follow && dP < 6) want = player.mesh.rotation.y + Math.PI + (i ? -0.7 : 0.7);
  m.yaw += Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw)) * Math.min(1, dt * 7);
  mateMarkAt(m, sp);
  if (far) return;
  m.rig.root.rotation.y = m.yaw;
  setWeapon(m.rig, m.equip);
  animate(
    m.rig,
    m.sleeping
      ? 'sleep'
      : m.aidT > 0
        ? 'loot'
        : m.aiming
          ? 'aim'
          : m.sneak || m.cover
            ? 'sneak'
            : m.moving > 3.6
              ? 'run'
              : m.moving > 0.15
                ? 'walk'
                : 'idle',
    m.moving,
    dt,
  );

  m.rig.root.position.set(m.pos.x, walkH(m.pos.x, m.pos.z), m.pos.z);
  void night;
}
/** a path for a teammate to somewhere on the map (the shared path queue, navPump); null while it is being found */
function mateNavTo(m: Mate, to: V2, dt: number): V2 | null {
  const N = nav;
  if (!N) return to;
  const me: V2 = [m.pos.x, m.pos.z];
  const nv = m.nv;
  if (!nv.navQ && (!nv.pgoal || Math.hypot(nv.pgoal[0] - to[0], nv.pgoal[1] - to[1]) > 3 || nv.t <= 0)) {
    nv.pgoal = [to[0], to[1]];
    nv.t = 2;
    if (N.clear(me, N.snap(nv.pgoal))) {
      nv.path = [nv.pgoal];
      nv.pi = 0;
    } else {
      nv.navQ = true;
      navQ.push(nv as any as Sol);
      MS.paths++;
    }
  }
  nv.t -= dt;
  if (!nv.path || nv.pi === undefined) return null;
  while (nv.pi < nv.path.length - 1) {
    const w = nv.path[nv.pi];
    const d = Math.hypot(w[0] - m.pos.x, w[1] - m.pos.z);
    if (d < 0.35 || (d < 1.2 && N.clear(me, nv.path[nv.pi + 1]))) nv.pi++;
    else break;
  }
  return nv.path[nv.pi];
}
/** where on the map a teammate is (upstairs: where that floor really is; underground: the street exit above) */
function mateMarkAt(m: Mate, sp: number) {
  const k = m.mark;
  if (sp === 1 && up) ((k.p[0] = m.pos.x - up.off[0]), (k.p[1] = m.pos.z - up.off[1]));
  else if (sp === 2) {
    const q = streetPos();
    k.p[0] = q[0];
    k.p[1] = q[1];
  } else ((k.p[0] = m.pos.x), (k.p[1] = m.pos.z));
  k.inside = sp === 0 && !!bldAt(m.pos.x, m.pos.z);
}
/** a closed door between a teammate and where it is going: it opens it (and closes it again once through) */
function mateDoor(m: Mate, goal: V2) {
  if (m.door) return;
  const me: V2 = [m.pos.x, m.pos.z];
  for (const d of doors as LiveDoor[]) {
    if (d.open || d.barricaded || Math.abs(d.p[0] - m.pos.x) > 2.5 || Math.abs(d.p[1] - m.pos.z) > 2.5) continue;
    if (Math.hypot(d.p[0] - m.pos.x, d.p[1] - m.pos.z) > 1.4) continue;
    const ux = goal[0] - me[0],
      uz = goal[1] - me[1],
      ul = Math.hypot(ux, uz) || 1;
    const far: V2 = [me[0] + (ux / ul) * Math.max(ul, 1.5), me[1] + (uz / ul) * Math.max(ul, 1.5)];
    if (!segX(me, far, d.a, d.c)) continue;
    d.open = true;
    m.door = d;
    MS.doors++;
    const dd = Math.hypot(d.p[0] - player.pos.x, d.p[1] - player.pos.z);
    if (dd < 14) doorSound(true);
    noise(d.p[0], d.p[1], 4, true);
    return;
  }
}
function mateDoorBehind(m: Mate) {
  const d = m.door;
  if (!d) return;
  const dm = Math.hypot(d.p[0] - m.pos.x, d.p[1] - m.pos.z);
  // (someone else shut it again, or they went another way: nothing more to do with it)
  if (!d.open || dm > 8) return void (m.door = null);
  if (dm < 1.5) return;
  // closed again behind them, once nobody else is in the doorway or about to come through
  if (Math.hypot(d.p[0] - player.pos.x, d.p[1] - player.pos.z) < 2.5) return;
  if (mates.some(o => o !== m && o.st === 0 && !o.car && Math.hypot(d.p[0] - o.pos.x, d.p[1] - o.pos.z) < 3)) return;
  m.door = null;
  d.open = false;
  MS.closed++;
  if (Math.hypot(d.p[0] - player.pos.x, d.p[1] - player.pos.z) < 14) doorSound(false);
}
/** a teammate on their feet within r of the player, in the same place (not riding) */
function mateNear(r: number) {
  let best: Mate | null = null,
    bd = r;
  for (const m of mates) {
    if (m.st !== 0 || m.car || spaceOf(m.pos.x, m.pos.z) !== spaceOf(player.pos.x, player.pos.z)) continue;
    const d = Math.hypot(m.pos.x - player.pos.x, m.pos.z - player.pos.z);
    if (d < bd) ((bd = d), (best = m));
  }
  return best;
}
/** the start of a game with teammates: who they are (the opening card, or a line), the phone's 隊 button */
function matesStart(load: boolean) {
  document.body.classList.toggle('has-mates', mates.length > 0);
  if (!mates.length) return;
  if (MOBILE && !document.getElementById('teambtn')) initTeamButton();
  if (load) return;
  const me: MatePick = { r: ROLE.id, g: player.gender === 'f' ? 'f' : 'm' };
  const party = [me, ...mates.map(m => m.pick)];
  const who = mates.map(m => mateLine(me, m.pick, party)).join(getLanguage() === 'en' ? ', ' : '、');
  // the courier knows the streets by heart: the whole map, as for a courier player
  if (mates.some(m => mateRole(m).skills.streets) && gmap)
    gmap.revealRect(bounds.minx, bounds.minz, bounds.maxx, bounds.maxz);
  const ov = document.getElementById('wake');
  if (ov) {
    const sm = document.createElement('small');
    sm.className = 'wake-mates';
    sm.textContent = getLanguage() === 'en' ? `With you: ${who}` : `一起出門：${who}`;
    ov.appendChild(sm);
  } else
    log(
      getLanguage() === 'en'
        ? `With you: ${who}. They follow you; ${MOBILE ? 'hold the Team button' : keyLabel('mates')} tells them to wait or follow.`
        : `和你在一起的：${who}。他們會跟著你；${MOBILE ? '長按「隊」' : `按 ${keyLabel('mates')}`}叫他們待命或跟上。`,
      '#cfe8ff',
    );
}
/** v24.40 T (or the phone's 隊, held): everyone waits here, or everyone follows again */
function matesFollowToggle() {
  const live = mates.filter(m => m.st === 0);
  if (!live.length) return;
  const wait = live.some(m => m.mode === 0 && !m.left); // (those left behind are already waiting: T calls them)
  for (const m of live) {
    m.mode = wait ? 1 : 0;
    m.left = false;
    m.ti = -1;
  }
  const names = live.map(mateName2).join(getLanguage() === 'en' ? ' and ' : '、');
  log(
    wait
      ? getLanguage() === 'en'
        ? `${names}: “We’ll wait here.”`
        : `${names}：「我們在這裡等你。」`
      : getLanguage() === 'en'
        ? `${names}: “Right behind you.”`
        : `${names}：「跟上了。」`,
    '#cfe8ff',
  );
}
/** v24.40 T held: the fire rule, for everyone (hold fire → use judgement → fire at will) */
function matesRule() {
  const live = mates.filter(m => m.st !== 2);
  if (!live.length) return;
  const r = ((live[0].rule + 1) % 3) as FireRule;
  for (const m of live) m.rule = r;
  log(
    getLanguage() === 'en' ? `Fire rule for your companions: ${ruleName(r)}` : `隊友的開火規則：${ruleName(r)}`,
    '#cfe8ff',
  );
}
let matesHoldT: number | null = null,
  matesHeld = false,
  matesDownAt = 0;
function matesKeyDown(e: KeyboardEvent) {
  if (!mates.length || MP) return;
  matesHeld = false;
  matesDownAt = e.timeStamp;
  if (matesHoldT !== null) clearTimeout(matesHoldT);
  matesHoldT = window.setTimeout(() => {
    matesHoldT = null;
    matesHeld = true;
    matesRule();
  }, 450);
}
function matesKeyUp(e: KeyboardEvent) {
  if (matesHoldT === null) return;
  clearTimeout(matesHoldT);
  matesHoldT = null;
  if (matesHeld) return;
  // (how long it was held, from the events themselves: a busy frame can hold the timer back past the key coming up)
  if (e.timeStamp - matesDownAt >= 450) matesRule();
  else matesFollowToggle();
}
/** v24.40 the phone: 隊 opens the nearest teammate (their pack and the orders); held, everyone waits or follows */
function initTeamButton() {
  const b = document.createElement('button');
  b.id = 'teambtn';
  b.className = 'pbtn';
  b.textContent = tr('隊', 'Team');
  b.title = tr('隊友（長按：待命／跟上）', 'Companions (hold: wait / follow)');
  b.addEventListener('contextmenu', e => e.preventDefault());
  let t = 0,
    long = false;
  b.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    b.setPointerCapture(e.pointerId);
    b.classList.add('on');
    long = false;
    clearTimeout(t);
    t = window.setTimeout(() => {
      long = true;
      matesFollowToggle();
      vibrate(30);
    }, 450);
  });
  const end = (ok: boolean) => {
    b.classList.remove('on');
    clearTimeout(t);
    if (!ok || long || !started || dead) return;
    const m = mateNear(40) || mates.find(q => q.st !== 2);
    if (m) openMatePanel(m);
  };
  b.addEventListener('pointerup', () => end(true));
  b.addEventListener('pointercancel', () => end(false));
  document.body.appendChild(b);
}
/** a teammate's pack, shown in the loot column of the inventory panel (never one of the world's containers) */
type MateCont = Cont & { mate: Mate };
function openMatePanel(m: Mate) {
  if (!started || dead) return;
  const c = {
    id: m.id,
    p: [m.pos.x, m.pos.z],
    items: m.inv,
    label: mateName2(m),
    mesh: null,
    mate: m,
  } as any as MateCont;
  curCont = c;
  panelOpen = true;
  document.body.classList.add('inventory-open');
  joy.x = joy.y = 0;
  joy.id = -1;
  $('joyk').style.transform = '';
  MB.fire = false;
  $('panel').classList.remove('hidden');
  renderPanel();
}
const mateOf = (c: Cont | null) => ((c as MateCont | null)?.mate ?? null) as Mate | null;
/** close enough to hand things over (3 m, the same place, on their feet) */
function mateReach(m: Mate) {
  return (
    m.st === 0 &&
    !m.car &&
    spaceOf(m.pos.x, m.pos.z) === spaceOf(player.pos.x, player.pos.z) &&
    Math.hypot(m.pos.x - player.pos.x, m.pos.z - player.pos.z) < 3
  );
}
const mateWeight = (m: Mate) => Object.entries(m.inv).reduce((s, [k, n]) => s + (ITEMS[k]?.w || 0) * n, 0);
const mateCap = (m: Mate) => 15 * (mateRole(m).skills.carry ?? 1);
/** the player hands something over (one at a time; rounds, the whole stack) */
function mateGive(m: Mate, k: string) {
  if (!player.inv[k] || !mateReach(m)) return;
  const n = ITEMS[k].kind === 'ammo' ? player.inv[k] : 1;
  if (mateWeight(m) + ITEMS[k].w * n > mateCap(m)) {
    log(getLanguage() === 'en' ? `${mateName2(m)} cannot carry any more.` : `${mateName2(m)}背不動了。`, '#f99');
    return;
  }
  player.inv[k] -= n;
  if (player.inv[k] <= 0) {
    delete player.inv[k];
    if (player.equip === k) {
      player.equip = '';
      syncHeldWeapon();
    }
  }
  m.inv[k] = (m.inv[k] || 0) + n;
  m.equip = pickWeapon(m.inv, ITEMS);
  m.useT = Math.min(m.useT, 0.5); // (hungry and handed food: they eat it now)
  renderPanel();
}
/** taken out of a teammate's pack: what they hold may change */
function mateTook(m: Mate) {
  m.equip = pickWeapon(m.inv, ITEMS);
}
/** the teammate's state and orders, under their pack in the panel */
function matePanelFoot(m: Mate, footer: HTMLElement) {
  const btn = (id: string, text: string, run: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.dataset.item = id;
    b.textContent = text;
    b.onclick = () => {
      run();
      renderPanel();
    };
    footer.appendChild(b);
  };
  if (m.st === 0)
    btn('mate-mode', m.mode === 0 && !m.left ? tr('在這裡等', 'Wait here') : tr('跟著我', 'Follow me'), () => {
      m.mode = m.mode === 0 && !m.left ? 1 : 0;
      m.left = false;
      m.ti = -1;
    });
  if (m.st !== 2)
    btn('mate-rule', tr('開火：', 'Fire: ') + ruleName(m.rule), () => (m.rule = ((m.rule + 1) % 3) as FireRule));
  const others = mates.filter(q => q !== m && q.st !== 2);
  if (others.length)
    btn('mate-next', getLanguage() === 'en' ? `→ ${mateName2(others[0])}` : `→ ${mateName2(others[0])}`, () =>
      openMatePanel(others[0]),
    );
}
function mateStatus(m: Mate) {
  const st =
    m.st === 2
      ? tr('已陣亡', 'Dead')
      : m.st === 1
        ? getLanguage() === 'en'
          ? `Down (${Math.ceil(m.downT)} s)`
          : `倒地（剩 ${Math.ceil(m.downT)} 秒）`
        : m.car
          ? tr('在車上', 'Riding')
          : m.sleeping
            ? tr('睡著了', 'Asleep')
            : m.mode === 1
              ? tr('待命', 'Waiting')
              : m.left
                ? tr('等你回來', 'Waiting for you')
                : tr('跟隨', 'Following');
  const extra: string[] = [];
  if (m.st === 0) {
    if (m.bleed) extra.push(tr('流血', 'Bleeding'));
    if (m.hunger < 25) extra.push(tr('飢餓', 'Hungry'));
    if (m.thirst < 25) extra.push(tr('口渴', 'Thirsty'));
    if (m.fatigue > 75) extra.push(tr('疲憊', 'Exhausted'));
  }
  return [st, ...extra].join(tr('・', ' · '));
}
/** the teammates under the player's bars (fixed height: one line each) */
function matesHud() {
  if (!mates.length) return '';
  return (
    '<div class="mates-hud">' +
    mates
      .map(
        m =>
          `<div class="mate-row${m.st === 1 ? ' down' : m.st === 2 ? ' dead' : ''}"><b>${mateName2(m)}</b><i style="width:${clamp(
            m.st ? 0 : m.hp,
            0,
            100,
          )}%"></i><span>${mateStatus(m)}</span></div>`,
      )
      .join('') +
    '</div>'
  );
}
/** the ending: what became of the people who started with you */
function matesEnding() {
  if (!mates.length) return '';
  const en = getLanguage() === 'en';
  return (
    '<p class="mates-end">' +
    mates
      .map(m => {
        const who = en ? `${mateName2(m)} (${mateRole(m).name})` : `${mateName2(m)}（${mateRole(m).name}）`;
        const k = m.kills
          ? en
            ? `, having downed ${m.kills === 1 ? 'an occupation soldier' : `${m.kills} occupation troops`}`
            : `，擊倒 ${m.kills} 名`
          : '';
        return m.st === 2
          ? en
            ? `${who} fell on day ${m.diedDay}${k}.`
            : `${who}在第 ${m.diedDay} 天倒下${k}。`
          : m.st === 1
            ? en
              ? `${who} lay wounded beside you${k}.`
              : `${who}負傷倒在你身邊${k}。`
            : en
              ? `${who} was still with you${k}.`
              : `${who}還跟你在一起${k}。`;
      })
      .join('<br>') +
    '</p>'
  );
}
// ---------- v22.11 grenades: flush a player who camps out of sight ----------
type Gren = { s: V2; p: V2; t: number; fuse: number; mesh: THREE.Mesh; w?: { g: THREE.Group; on: boolean } };
const grens: Gren[] = [];
const grenGeo = new THREE.SphereGeometry(0.09, 8, 6),
  grenMat = new THREE.MeshStandardMaterial({ color: 0x2f3a26, roughness: 0.7 });
let grenCd = 12,
  campT = 0;
const campAt = new THREE.Vector3();
function throwGrenade(s: Sol) {
  grenCd = SQ.AI.grenCd;
  aiStats.grenades++;
  // lands near the last-known spot with a small, deterministic scatter
  const j = (s.id * 37 + aiStats.grenades * 11) % 7;
  const p: V2 = [s.lastSeen![0] + ((j % 3) - 1) * 0.9, s.lastSeen![1] + (Math.floor(j / 3) - 1) * 0.9];
  const mesh = new THREE.Mesh(grenGeo, grenMat);
  scene.add(mesh);
  grens.push({ s: [s.pos.x, s.pos.z], p, t: 0, fuse: SQ.AI.grenFuse, mesh });
  s.rig.shoveT = 0.35; // overhand throw reads from the shove pose
  callout(s, tr('手榴彈！', 'Grenade!'));
  log(tr('⚠ 手榴彈！快離開紅圈', '⚠ Grenade! Get out of the red circle'), '#f66');
}
function updateGrenades(dt: number, night: boolean) {
  grenCd -= dt;
  radioCd -= dt;
  // camping: player stays within 2.5 m, out of every soldier's sight, while a squad knows roughly where
  if (player.pos.distanceTo(campAt) > 2.5) {
    campAt.copy(player.pos);
    campT = 0;
  }
  const near = (q?: V2) => !!q && Math.hypot(q[0] - player.pos.x, q[1] - player.pos.z) < 5;
  const hunters = sols.filter(
    s =>
      solActive(s, night) &&
      ((s.state === 'combat' && near(s.lastSeen)) || (s.state === 'investigate' && s.alert >= 0.5 && near(s.target))),
  );
  if (hunters.length && !hunters.some(s => s.aiming)) campT += dt;
  else campT = Math.max(0, campT - dt * 2);
  aiStats.campMax = Math.max(aiStats.campMax, campT);
  if (campT > SQ.AI.grenCamp && grenCd <= 0) {
    const th = hunters.find(s => {
      const d = s.pos.distanceTo(player.pos);
      return d > SQ.AI.grenMin && d < SQ.AI.grenMax && !(s.stun! > 0) && !s.retreatT;
    });
    if (th) {
      if (!th.lastSeen) th.lastSeen = [th.target![0], th.target![1]];
      throwGrenade(th);
      campT = 0;
    }
  }
  for (let i = grens.length - 1; i >= 0; i--) {
    const g = grens[i];
    if (g.t < SQ.AI.grenFlight) {
      g.t += dt;
      const u = Math.min(1, g.t / SQ.AI.grenFlight);
      g.mesh.position.set(
        g.s[0] + (g.p[0] - g.s[0]) * u,
        1.6 + 4 * u * (1 - u) - 1.5 * u,
        g.s[1] + (g.p[1] - g.s[1]) * u,
      );
      if (u >= 1) {
        g.w = blastFx.warn(g.p[0], g.p[1], SQ.AI.grenCore, SQ.AI.grenWound);
        AU.clink(Math.hypot(player.pos.x - g.p[0], player.pos.z - g.p[1]));
      }
      continue;
    }
    g.fuse -= dt;
    if (g.fuse > 0) continue;
    grens.splice(i, 1);
    scene.remove(g.mesh);
    blastFx.unwarn(g.w);
    const p = new THREE.Vector3(g.p[0], 0.3, g.p[1]);
    blastFx.explode(p, 0.55);
    const dp = Math.hypot(player.pos.x - p.x, player.pos.z - p.z);
    AU.shellBoom(dp, indoorAt(player.pos.x, player.pos.z), 0.5);
    blastFx.kick(dp, 0.5);
    noise(p.x, p.z, 40);
    for (const o of sols)
      if (o.state !== 'dead') {
        const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z);
        if (d < SQ.AI.grenWound) damageSol(o, SQ.grenadeDmg(d), true);
      }
    if (mates.length)
      matesBlast([p.x, p.z], SQ.AI.grenWound, d => SQ.grenadeDmg(d), {
        place: 0.2,
        cover: 0.6,
        coverFrom: 1.5,
        bleed: true,
        up: 'skip',
      }); // v24.41
    let dmg = SQ.grenadeDmg(dp);
    if (dmg <= 0) continue;
    if (placeAt(p.x, p.z) !== placeAt(player.pos.x, player.pos.z)) dmg *= 0.2;
    else if (findCover(player.pos.x, player.pos.z, 1.2) && dp > 1.5) dmg *= 0.6;
    aiStats.grenHit++;
    player.hp -= dmg;
    player.rig.hurtT = 0.4;
    flashRed();
    if (dmg > 15 && !player.bleed) {
      player.bleed = true;
      log(tr('被手榴彈破片擊中，流血了！', 'Grenade fragments hit you. You are bleeding!'), '#f66');
    }
  }
}
// v22.11 squads re-formed every frame from soldiers in combat (sorted by id → identical on every client)
function assignSquads(night: boolean) {
  const cs = sols.filter(s => s.state === 'combat' && solActive(s, night) && s.mesh.visible);
  for (const g of SQ.squads(cs.map(s => Object.assign(s, { x: s.pos.x, z: s.pos.z })) as (Sol & SQ.SquadMember)[]))
    g.forEach((s, i) => {
      const role = SQ.roleOf(i, g.length);
      if ((role === 'flankL' || role === 'flankR') && s.role !== role && s.flankT === undefined) {
        s.flankT = SQ.AI.flankT;
        aiStats.flank++;
        callout(s, role === 'flankL' ? tr('左翼包抄！', 'Flank left!') : tr('右翼包抄！', 'Flank right!'));
      }
      s.role = role;
      s.slot = i;
      s.sqN = g.length;
    });
}
// v23.0 interior dressing: build near the player (≤2 per tick), hide when far, dispose beyond 70 m
const clutLive = new Set<Bld>();
const savedF = new Map<string, Record<string, number>>();
let clutT = 0;
function clutterTick(dt: number) {
  // v24.1 the building the player has just walked into is furnished at once (not on the 0.3 s round, which at a few
  // frames a second — software WebGL, a busy phone — can lag several seconds behind the door)
  if (!up && !offMap(player.pos.x, player.pos.z)) {
    const e = district.enterAt(player.pos.x, player.pos.z);
    if (e && !dClut.has(e) && dTile.get(e.key)) furnishD(e);
  }
  clutT -= dt;
  if (clutT > 0) return;
  clutT = 0.3;
  const [px, pz] = mapPos(); // v23.4 upstairs: keep the ground floor below furnished
  const P = { x: px, z: pz };
  let budget = 2;
  const cand: [Bld, number][] = [];
  for (const b of blds) {
    const C = (b as any).clut as CL.Plan | undefined;
    if (!C || (b as any).ghost) continue;
    const d = Math.max(b.minx - P.x, P.x - b.maxx, b.minz - P.z, P.z - b.maxz, 0);
    const g = (b as any).clutG as THREE.Group | undefined;
    if (g) {
      g.visible = d < 40;
      if (d > 70) {
        CL.dispose(g);
        (b as any).clutG = undefined;
        clutLive.delete(b);
      }
    } else if (d < 28) cand.push([b, d]);
  }
  cand.sort((a, b) => a[1] - b[1]);
  for (const [b] of cand) {
    if (budget-- <= 0) break;
    const C = (b as any).clut as CL.Plan;
    const g = CL.build(C);
    scene.add(g);
    (b as any).clutG = g;
    clutLive.add(b);
    if (!(b as any).clutC) {
      (b as any).clutC = 1;
      for (const k of C.conts) {
        if (conts.some(c => c.id === k.id)) continue;
        let x = k.seed >>> 0;
        const r = () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296;
        const items = savedF.get(k.id) ?? rollLoot(k.loot, r);
        const c = makeCont(k.id, k.p, 'crate', b, items);
        c.label = k.label;
        c.mesh.visible = false; // the furniture itself is the container
      }
    }
  }
  districtClutter(budget);
  CL.clutterStats.live = clutLive.size + dClutLive();
}
// v23.3 enterable district buildings: the same planner furnishes them; furniture, its cover segments and the
// containers exist only near the player. Container ids t<tile>:<1000 + 64·building + n> are saved with the tile.
type DClut = { g?: THREE.Group; segs: Seg[]; plan?: CL.Plan };
const dClut = new Map<DEnter, DClut>();
const dContId = (e: DEnter, n: number) => `t${e.key}:${1000 + e.bi * 64 + n}`;
function dPlan(e: DEnter) {
  // v24.28 nothing stands in a doorway a neighbour has into this room (plan coordinates: along the door wall, into the room)
  const N: V2 = [-e.U[1], e.U[0]];
  const reserve: [number, number, number, number][] = [];
  for (const [h0, h1] of e.holes ?? []) {
    const mx = (h0[0] + h1[0]) / 2 - e.O[0],
      mz = (h0[1] + h1[1]) / 2 - e.O[1];
    const u = mx * e.U[0] + mz * e.U[1],
      v = mx * N[0] + mz * N[1];
    // (its own door is one of them when it is the one shut in: the planner keeps that clear already)
    if (Math.hypot(u, v) < 0.5) continue;
    reserve.push([u - 1.3, v - 1.3, u + 1.3, v + 1.3]);
    // and a way through from its own door to that doorway, a body and a bit wide
    const L = Math.hypot(u, v - 0.8);
    for (let t = 0; t <= L; t += 0.9) {
      const cu = (u * t) / L,
        cv = 0.8 + ((v - 0.8) * t) / L;
      reserve.push([cu - 0.65, cv - 0.65, cu + 0.65, cv + 0.65]);
    }
  }
  return CL.plan(e, { pip, onRoad: () => e.street }, { seed: e.id, contId: n => dContId(e, n), reserve });
}
const dClutLive = () => {
  let n = 0;
  for (const v of dClut.values()) if (v.g) n++;
  return n;
};
function dropDClut(e: DEnter, live: DClut) {
  if (live.g) CL.dispose(live.g);
  for (const sg of live.segs) removeSeg(sg);
  dClut.delete(e);
}
function districtClutter(budget: number) {
  const [px, pz] = mapPos();
  const P = { x: px, z: pz };
  const cand: [DEnter, number][] = [];
  for (const e of district.enterables()) {
    const d = Math.max(e.minx - P.x, P.x - e.maxx, e.minz - P.z, P.z - e.maxz, 0);
    const live = dClut.get(e);
    if (live) {
      if (live.g) live.g.visible = d < 40;
      if (d > 70) dropDClut(e, live);
    } else if (d < 28) cand.push([e, d]);
  }
  cand.sort((a, b) => a[1] - b[1]);
  for (const [e] of cand) {
    // v24.1 not before the tile's record exists (onTileLoad): furnishing first would leave it without containers
    if (!dTile.get(e.key)) continue;
    if (budget-- <= 0) break;
    furnishD(e);
  }
}
/** v24.1 furnish one enterable district building now: plan, furniture, cover, containers (saved per tile) */
function furnishD(e: DEnter) {
  {
    const C = dPlan(e);
    const live: DClut = { segs: [] };
    dClut.set(e, live);
    if (!C) return;
    live.plan = C;
    live.g = CL.build(C);
    scene.add(live.g);
    for (const sg of C.segs) {
      const q = { a: sg.a, b: sg.b, h: sg.h } as Seg;
      addSeg(q, sg.h < 1.3);
      live.segs.push(q);
    }
    const rec = dTile.get(e.key);
    if (!rec) return;
    const sv = district.saved[e.key]?.c || {};
    for (const k of C.conts) {
      if (conts.some(c => c.id === k.id)) continue;
      let x = k.seed >>> 0;
      const r = () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296;
      const items = sv[+k.id.split(':')[1]] ?? rollLoot(k.loot, r);
      const c = makeCont(k.id, k.p, 'crate', undefined, { ...items });
      c.label = k.label;
      c.mesh.visible = false; // the furniture itself is the container
      rec.conts.push(c);
    }
  }
}
// ---------- v23.4 upstairs: 2F of blocks whose ground floor has a stairwell (core and district alike) ----------
/** world point of a plan-frame (u, v) */
const planW = (P: CL.Plan, u: number, v: number): V2 => [
  P.O[0] + P.U[0] * u + P.N[0] * v,
  P.O[1] + P.U[1] * u + P.N[1] * v,
];
const isDEnter = (b: Bld | DEnter): b is DEnter => 'bi' in b;
const groundPlan = (b: Bld | DEnter): CL.Plan | undefined =>
  isDEnter(b) ? dClut.get(b)?.plan : ((b as any).clut as CL.Plan | undefined);
/** the stairwell the player stands at the foot of (ground floor), if any */
function stairAt(): { b: Bld | DEnter; P: CL.Plan } | null {
  if (up || drive.cur || roofB || offMap(player.pos.x, player.pos.z)) return null;
  const b = placeAt(player.pos.x, player.pos.z);
  const P = b && groundPlan(b);
  if (!b || !P?.stair) return null;
  const q = planW(P, P.stair.u, P.stair.v - 1.15);
  return Math.hypot(q[0] - player.pos.x, q[1] - player.pos.z) < 1.6 ? { b, P } : null;
}
/** standing at the top of the stairs (2F) */
const upLanding = () => !!up && Math.hypot(up.room.land[0] - player.pos.x, up.room.land[1] - player.pos.z) < 1.6;
/** v24.1 standing at the foot of the flight up to the next floor (closer to it than to the landing) */
const upFlightFoot = () => {
  const q = up?.room.upFoot;
  if (!q) return false;
  const d = Math.hypot(q[0] - player.pos.x, q[1] - player.pos.z);
  return d < 1.3 && d < Math.hypot(up!.room.land[0] - player.pos.x, up!.room.land[1] - player.pos.z);
};
/** a free ground-floor spot beside the stairwell (the planner keeps the doorway clear as the fallback) */
function stairFoot(b: Bld | DEnter, P: CL.Plan): V2 {
  const { u, v } = P.stair!;
  for (const [du, dv] of [
    [0, -1.75],
    [-0.95, -1.75],
    [0.95, -1.75],
    [0, -2.4],
    [-1.25, -1.0],
    [1.25, -1.0],
    [-1.25, 0],
    [1.25, 0],
  ]) {
    const q = planW(P, u + du, v + dv);
    if (pip(q, b.pts) && walkable(q[0], q[1])) return q;
  }
  return planW(P, 0, 1.0);
}
function goUp(b: Bld | DEnter, P: CL.Plan) {
  return goFloor(b, P, 2);
}
/** v24.1 the plan-frame spot of the flight up from floor f to f + 1 (beside the opening, toward the room), if it fits */
function upFlightAt(b: Bld | DEnter, P: CL.Plan): { u: number; v: number } | null {
  const st = P.stair!;
  let cu = 0;
  for (const q of b.pts) cu += (q[0] - P.O[0]) * P.U[0] + (q[1] - P.O[1]) * P.U[1];
  cu /= b.pts.length;
  const first = cu > st.u ? 1 : -1;
  for (const side of [first, -first]) {
    const u = st.u + side * 1.25;
    const ok = [
      [-0.6, -1.2],
      [0.6, -1.2],
      [-0.6, 1.2],
      [0.6, 1.2],
      [0, -2.1],
    ].every(([du, dv]) => pip(planW(P, u + du, st.v + dv), b.pts));
    if (ok) return { u, v: st.v };
  }
  return null;
}
/** v24.1 build floor f (2 … top) of b off-map and put the player at its landing (from below) or upper flight */
function goFloor(b: Bld | DEnter, P: CL.Plan, f: number, fromAbove = false) {
  const dist = isDEnter(b) ? b : null;
  const off: V2 = [UP.UP_O[0] - b.c[0], UP.UP_O[1] - b.c[1]];
  const T = (q: V2): V2 => [q[0] + off[0], q[1] + off[1]];
  const door = b.door!;
  const bUp = {
    id: b.id,
    pts: b.pts.map(T),
    door: { p: T(door.p), a: T(door.a), c: T(door.c) },
    type: 'home',
    kind: (b as any).kind, // v23.6 the floor above a school is classrooms too
    h: b.h,
    minx: b.minx + off[0],
    maxx: b.maxx + off[0],
    minz: b.minz + off[1],
    maxz: b.maxz + off[1],
  };
  const st = P.stair!;
  const top = storeys(b);
  if (REAL_UP && f === top + 1) return goRoof(b, P, bUp.pts, off);
  // 2F keeps its v23.4 seed and container ids (existing saves); higher floors get their own
  const seed0 = ((dist ? dist.id : (b.id + 1) * 2654435761) ^ 0x5bd1e995) >>> 0;
  const seed = f === 2 ? seed0 : (seed0 ^ Math.imul(f, 0x9e3779b1)) >>> 0;
  const contId = (n: number) =>
    dist
      ? `t${dist.key}:${20000 * (f - 1) + dist.bi * 64 + n}`
      : f === 2
        ? `u${b.id}_${n}`
        : `u${b.id}_${(f - 2) * 100 + n}`;
  // (v24.30 the top floor has a flight too: it goes to the roof)
  const fl = f < top + (REAL_UP ? 1 : 0) ? upFlightAt(b, P) : null;
  const reserve: [number, number, number, number][] = [[st.u - 0.8, st.v - 2.5, st.u + 0.8, st.v + 1.3]];
  if (fl) reserve.push([fl.u - 0.75, fl.v - 2.5, fl.u + 0.75, fl.v + 1.3]);
  // same frame as the ground plan (same door), furniture kept off the stair opening, the upper flight and landings
  const P2 = CL.plan(
    bUp,
    { pip, onRoad: () => false },
    { seed, contId, reserve, noStair: true, upper: REAL_UP ? { f, top } : undefined },
  );
  if (!P2) return false;
  const street = (i: number) => {
    const a = b.pts[i],
      c = b.pts[(i + 1) % b.pts.length];
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    let nx = (c[1] - a[1]) / L,
      nz = -(c[0] - a[0]) / L;
    const mx = (a[0] + c[0]) / 2,
      mz = (a[1] + c[1]) / 2;
    if (pip([mx + nx * 0.3, mz + nz * 0.3], b.pts)) ((nx = -nx), (nz = -nz));
    return roadDist(mx + nx * 3, mz + nz * 3) < 4;
  };
  const room = UP.buildUpstairs({
    pts: bUp.pts,
    F: { O: P2.O, U: P2.U, N: P2.N },
    stair: st,
    street,
    seed,
    floor: f,
    upFlight: fl,
    noStreet: REAL_UP,
  });
  scene.add(room.g);
  // v24.9 the neighbours around this floor (nearest first), at their heights relative to it
  if (!REAL_UP) {
    const near: { pts: V2[]; h: number; d: number }[] = [];
    for (const q of blds)
      if (q !== b) {
        const d = Math.hypot(q.c[0] - b.c[0], q.c[1] - b.c[1]);
        if (d < 45) near.push({ pts: q.pts, h: q.h, d });
      }
    for (const e of district.enterables())
      if (e !== b) {
        const d = Math.hypot(e.c[0] - b.c[0], e.c[1] - b.c[1]);
        if (d < 45) near.push({ pts: e.pts, h: e.h, d });
      }
    near.sort((x, y) => x.d - y.d);
    const nb = UP.buildNeighbours({ list: near, off, floorH: GF + (f - 2) * FH, seed, centre: UP.UP_O });
    if (nb) room.g.add(nb);
  }
  const furn = CL.build(P2);
  // v24.30 up here a bed and a wardrobe throw shadows across the room (one floor at a time: it costs one draw)
  if (REAL_UP) furn.traverse(o => ((o as THREE.Mesh).isMesh ? (o.castShadow = true) : 0));
  scene.add(furn);
  const segs: Seg[] = [];
  for (const q of room.segs) {
    const sg = { a: q.a, b: q.b } as Seg;
    addSeg(sg);
    segs.push(sg);
  }
  for (const q of P2.segs) {
    const sg = { a: q.a, b: q.b, h: q.h } as Seg;
    addSeg(sg, q.h < 1.3);
    segs.push(sg);
  }
  const sv = dist ? district.saved[dist.key]?.c || {} : null;
  const cs: Cont[] = [];
  for (const k of P2.conts) {
    let x = k.seed >>> 0;
    const r = () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296;
    const items = (sv ? sv[+k.id.split(':')[1]] : savedF.get(k.id)) ?? rollLoot(k.loot, r);
    const c = makeCont(k.id, k.p, 'crate', undefined, { ...items });
    c.label = k.label;
    c.mesh.visible = false;
    cs.push(c);
  }
  up = {
    b,
    dist,
    P,
    room,
    furn,
    segs,
    conts: cs,
    anchor: stairFoot(b, P),
    f,
    top,
    off,
    fy: UP.floorY(f),
    np: P2.pieces.length,
  };
  rescueFloor(b, P2, f, bUp.pts);
  const at = fromAbove && room.upFoot ? room.upFoot : room.land;
  player.pos.set(at[0], 0, at[1]);
  player.vel.set(0, 0, 0);
  player.cover = null;
  log(
    fromAbove
      ? tr(`你走下樓梯，回到${floorZh(f)}。`, `You go back down to the ${floorZh(f)}.`)
      : tr(`你走上${floorZh(f)}。`, `You go up to the ${floorZh(f)}.`),
    '#fd9',
  );
  return true;
}
/** v24.30 the rooftop of b: the stairs come out of a hut, the parapet is the footprint, the real roof is underfoot */
function goRoof(b: Bld | DEnter, P: CL.Plan, pts: V2[], off: V2) {
  const dist = isDEnter(b) ? b : null;
  const top = storeys(b);
  const T = (q: V2): V2 => [q[0] + off[0], q[1] + off[1]];
  const obs = ((dist ? dist.roofObs : (b as any).roof?.userData.obs) as V2[][] | undefined)?.map(q => q.map(T));
  const st = P.stair!;
  const F = { O: T(P.O), U: P.U, N: P.N };
  const hutC: V2 = [F.O[0] + F.U[0] * st.u + F.N[0] * (st.v + 0.3), F.O[1] + F.U[1] * st.u + F.N[1] * (st.v + 0.3)];
  // v24.32 the tin houses: walked into by their doors (not the one the stairs come up through: that is the hut)
  const sheds = ((dist ? dist.sheds : (b as any).roof?.userData.sheds) as RoofShed[] | undefined)
    ?.map(h => ({ ...h, c: T(h.c) }))
    .filter(h => {
      const dx = hutC[0] - h.c[0],
        dz = hutC[1] - h.c[1];
      const lx = dx * Math.cos(h.ang) + dz * Math.sin(h.ang),
        lz = -dx * Math.sin(h.ang) + dz * Math.cos(h.ang);
      return Math.abs(lx) > h.w / 2 + 3.2 || Math.abs(lz) > h.d / 2 + 3.2;
    });
  const seed0 = ((dist ? dist.id : (b.id + 1) * 2654435761) ^ 0x7f4a7c15) >>> 0;
  const room = UP.buildRoof({ pts, F, stair: st, seed: seed0, obs, sheds });
  scene.add(room.g);
  const segs: Seg[] = [];
  for (const q of room.segs) {
    const sg = { a: q.a, b: q.b } as Seg;
    addSeg(sg);
    segs.push(sg);
  }
  const furn = new THREE.Group();
  scene.add(furn);
  // each house is a room: furnished from its own door, with its own things to find
  const cs: Cont[] = [];
  const sv = dist ? district.saved[dist.key]?.c || {} : null;
  let np = 0;
  (sheds ?? []).slice(0, 6).forEach((h, i) => {
    if (h.door === undefined) return;
    const ca = Math.cos(h.ang),
      sa = Math.sin(h.ang);
    const L = (lx: number, lz: number): V2 => [h.c[0] + lx * ca - lz * sa, h.c[1] + lx * sa + lz * ca];
    const cps = [L(-h.w / 2, -h.d / 2), L(h.w / 2, -h.d / 2), L(h.w / 2, h.d / 2), L(-h.w / 2, h.d / 2)];
    const fake = {
      id: 900000 + i,
      pts: cps,
      door: { p: L(h.door, h.d / 2), a: L(h.door - 0.5, h.d / 2), c: L(h.door + 0.5, h.d / 2) },
      type: 'home',
      h: 3,
      minx: Math.min(...cps.map(q => q[0])),
      maxx: Math.max(...cps.map(q => q[0])),
      minz: Math.min(...cps.map(q => q[1])),
      maxz: Math.max(...cps.map(q => q[1])),
    };
    const contId = (n: number) =>
      dist ? `t${dist.key}:${20000 * top + dist.bi * 64 + i * 10 + n}` : `u${b.id}_${(top - 1) * 100 + i * 10 + n}`;
    const P3 = CL.plan(
      fake,
      { pip, onRoad: () => false },
      {
        seed: (seed0 ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0,
        contId,
        noStair: true,
        upper: { f: 99, top: 99, shed: true },
      },
    );
    if (!P3) return;
    np += P3.pieces.length;
    const fg = CL.build(P3);
    fg.traverse(o => ((o as THREE.Mesh).isMesh ? (o.castShadow = true) : 0));
    furn.add(fg);
    for (const q of P3.segs) {
      const sg = { a: q.a, b: q.b, h: q.h } as Seg;
      addSeg(sg, q.h < 1.3);
      segs.push(sg);
    }
    for (const k of P3.conts.slice(0, 9)) {
      let x = k.seed >>> 0;
      const r = () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296;
      const items = (sv ? sv[+k.id.split(':')[1]] : savedF.get(k.id)) ?? rollLoot(k.loot, r);
      const c = makeCont(k.id, k.p, 'crate', undefined, { ...items });
      c.label = k.label;
      c.mesh.visible = false;
      cs.push(c);
    }
  });
  up = {
    b,
    dist,
    P,
    room,
    furn,
    segs,
    conts: cs,
    anchor: stairFoot(b, P),
    f: top + 1,
    top,
    off,
    fy: b.h,
    roof: true,
    np,
    ro: obs?.length ?? 0,
  };
  pailsOut(b, off);
  player.pos.set(room.land[0], 0, room.land[1]);
  player.vel.set(0, 0, 0);
  player.cover = null;
  log(tr('你推開鐵門，走上頂樓。', 'You push the steel door open and step onto the rooftop.'), '#fd9');
  return true;
}
/** v24.32 the tin house on this rooftop that the player is standing in, if any */
function roofShed() {
  if (!up?.roof) return null;
  for (const h of up.room.sheds ?? []) {
    const dx = player.pos.x - h.O[0],
      dz = player.pos.z - h.O[1];
    const u = dx * h.U[0] + dz * h.U[1],
      v = -dx * h.U[1] + dz * h.U[0];
    if (u > h.ub[0] + 0.25 && u < h.ub[1] - 0.25 && v > h.ub[2] + 0.25 && v < h.ub[3] - 0.25) return h;
  }
  return null;
}
/** v24.1 leave the current upper floor: keep what was taken, drop its meshes, collision and containers */
function leaveFloor() {
  const u = up!;
  pailsIn();
  rescueLeave();
  UP.disposeUpstairs(u.room);
  CL.dispose(u.furn);
  for (const sg of u.segs) removeSeg(sg);
  // keep what was taken: district containers per tile, core ones with the other furniture containers
  if (u.dist && u.conts.length) {
    const c: Record<number, Record<string, number>> = { ...(district.saved[u.dist.key]?.c || {}) };
    for (const q of u.conts) c[+q.id.split(':')[1]] = q.items;
    district.save(u.dist.key, 'c', c);
  }
  for (const q of u.conts) {
    if (!u.dist) savedF.set(q.id, q.items);
    q.mesh.parent?.remove(q.mesh);
    const i = conts.indexOf(q);
    if (i >= 0) conts.splice(i, 1);
  }
  up = null;
  return u;
}
function goDown() {
  const u = leaveFloor();
  toGround(u.b, u.P);
}
function toGround(b: Bld | DEnter, P: CL.Plan) {
  const q = stairFoot(b, P);
  player.pos.set(q[0], 0, q[1]);
  player.vel.set(0, 0, 0);
  log(tr('你走下樓梯，回到一樓。', 'You go back down to the ground floor.'), '#fd9');
}
/** [E] at the foot of the stairs / at the top: change floor */
function upToggle() {
  if (up) {
    const { b, P, f } = up;
    if (upFlightFoot()) {
      leaveFloor();
      // the next floor always plans (same footprint), but never strand the player off-map if it does not
      if (!goFloor(b, P, f + 1)) goFloor(b, P, f);
      return true;
    }
    if (!upLanding()) return false;
    if (f <= 2) goDown();
    else {
      leaveFloor();
      if (!goFloor(b, P, f - 1, true)) toGround(b, P);
    }
    return true;
  }
  const s = stairAt();
  return !!s && goUp(s.b, s.P);
}
function noise(x: number, z: number, r: number, quiet = false) {
  r *= 1 - WX.amt * 0.25; // v24.11 the rain covers sounds
  // quiet: soldiers still hear it, but it does not interrupt fast-forward (v24.3 allied gunfire further off)
  if (started && r >= 10 && !quiet) {
    const d = Math.hypot(player.pos.x - x, player.pos.z - z);
    if (d > 1.5 && d < r + 10) slowDown(tr('附近有聲響', 'Noise nearby'));
  }
  for (const s of sols)
    if (s.state !== 'dead' && s.state !== 'combat' && solActive(s, isNight()) && s.mesh.visible) {
      if (Math.hypot(s.pos.x - x, s.pos.z - z) < r) {
        s.state = 'investigate';
        s.target = [x + (rnd() - 0.5) * 3, z + (rnd() - 0.5) * 3];
        s.timer = 20;
      }
    }
}
function log(msg: string, col = '#e8e2d0', cls = '') {
  const d = document.createElement('div');
  if (cls) d.className = cls;
  d.textContent = msg;
  d.style.color = col;
  $('log').prepend(d);
  setTimeout(() => (d.style.opacity = '0'), 7000);
  setTimeout(() => d.remove(), 8200);
  while ($('log').children.length > 8) $('log').lastChild!.remove();
}

// ---------- effects ----------
// v23.5 every shot: recoil on the rig (fireShot), a muzzle flash light, a spent case out of the port, and for the
// player a small screen jolt (shake offset only, camera unchanged). Effects only within 30 m of the player.
const muzzleLight = new THREE.PointLight(0xffc070, 0, 11, 2);
scene.add(muzzleLight);
let muzzleT = 0;
const casings = new Casings(scene);
const _mp = new THREE.Vector3(),
  _ep = new THREE.Vector3(),
  _wq = new THREE.Quaternion(),
  _rt = new THREE.Vector3(),
  _bk = new THREE.Vector3();
const gunStats = { shots: 0, cases: 0, flashes: 0 };
function gunFx(r: Rig, isPlayer: boolean) {
  const fam = fireShot(r);
  gunStats.shots++;
  if (!r.muzzle || !r.eject) return;
  if (!isPlayer && r.root.position.distanceTo(player.mesh.position) > 30) return;
  r.root.updateMatrixWorld(true);
  r.muzzle.getWorldPosition(_mp);
  if (fam !== 'smg') {
    muzzleLight.position.copy(_mp);
    muzzleLight.intensity = fam === 'launcher' ? 16 : fam === 'pistol' ? 5 : 9;
    muzzleT = 0.06;
    gunStats.flashes++;
  }
  if (fam !== 'launcher') {
    r.eject.getWorldPosition(_ep);
    r.weapon.getWorldQuaternion(_wq);
    _rt.set(-1, 0, 0).applyQuaternion(_wq).setY(0).normalize(); // the gun's right side (firearms.ts)
    _bk.set(0, 0, -1).applyQuaternion(_wq).setY(0).normalize();
    casings.eject(
      _ep,
      _rt,
      _bk,
      r.root.position.y,
      fam === 'shotgun' ? 'shell' : fam === 'pistol' ? 'pistol' : 'rifle',
    );
    gunStats.cases++;
  }
  if (isPlayer) blastFx.kick(0, RECOIL[fam].shake);
}
function gunFxTick(dt: number) {
  if (muzzleT > 0) {
    muzzleT -= dt;
    muzzleLight.intensity = muzzleT > 0 ? muzzleLight.intensity * 0.6 : 0;
  }
  casings.update(dt);
}
const tracerMat = new THREE.LineBasicMaterial({ color: 0xffdd88, transparent: true });
const fx: { o: THREE.Object3D; t: number }[] = [];
function tracer(a: THREE.Vector3, b: THREE.Vector3) {
  const g = new THREE.BufferGeometry().setFromPoints([a.clone().setY(1.2), b.clone().setY(1.2)]);
  const l = new THREE.Line(g, tracerMat);
  scene.add(l);
  fx.push({ o: l, t: 0.08 });
}

// ---------- input ----------
initJoystick(MOBILE);
const keys: Record<string, boolean> = {};
let mouse = new THREE.Vector2();
let clicking = false;
// v21.5.1 portrait thumb buttons: 打 held = fire at the nearest target, 撤 = retreat sprint for a moment
const MB = { fire: false, retreat: 0, rn: 0 };
addEventListener('keydown', e => {
  // v24.22 in captured armour: V changes gun, R brings up a fresh box
  if (drive.cur?.gun && !panelOpen) {
    if (e.code === 'KeyV' && drive.cur.gun.guns.length > 1) {
      drive.cur.gun.sel = (drive.cur.gun.sel + 1) % drive.cur.gun.guns.length;
      return;
    }
    if (e.code === 'KeyR') {
      avReload(drive.cur.gun);
      return;
    }
  }
  // v22.4: Esc backs out of whatever is on top (modal → shop/ride → shelter → map → panel), else opens the pause menu
  if (e.code === 'Escape') {
    e.preventDefault();
    if (fpv?.active) return;
    escBack();
    return;
  }
  if (modalOpen() || pauseOpen()) return;
  keys[e.code] = true;
  const is = (a: string) => isKey(e.code, a);
  if (started && is('map')) {
    gmap?.toggle();
    return;
  }
  if (is('inv')) {
    e.preventDefault();
    toggleInv();
  }
  if (!started) return;
  if (is('sneak')) {
    player.sneak = !player.sneak;
    log(player.sneak ? tr('進入潛行', 'Sneaking enabled') : tr('解除潛行', 'Sneaking disabled'));
  }
  if (is('interact')) interact();
  if (is('barricade')) barricade();
  if (is('sleep')) sleep();
  if (is('speed1')) setSpeed(1);
  if (is('speed2')) setSpeed(3);
  if (is('speed3')) setSpeed(20);
  if (is('light')) {
    player.light = !player.light;
  }
  if (is('vault')) {
    e.preventDefault();
    tryVault();
  }
  if (is('shove')) shove();
  if (is('cover')) toggleCover();
  if (is('shelter')) survOpen ? closeSurv() : openSurv('home');
  if (is('mates') && !e.repeat) matesKeyDown(e); // v24.40 tap: wait / follow; hold: the fire rule
});
/** close the top-most overlay; returns false when nothing was open */
function closeTop(): boolean {
  if (modalOpen()) return (closeModal(), true);
  for (const id of ['shop', 'ride']) {
    const el = document.getElementById(id);
    if (el) return (el.remove(), true);
  }
  if (survOpen) return (closeSurv(), true);
  if (gmap?.open) return (gmap.toggle(false), true);
  if (panelOpen) return (closePanel(), true);
  return false;
}
function escBack() {
  if (closeTop()) return;
  if (started && !dead) togglePause();
  else if (!started) (window as any).__titleBack?.();
}
// v22.7.1 Android Back: close the settings / help modal first, then the pause menu, then other overlays
setBackHandler(() => {
  if (modalOpen()) closeModal(true);
  else if (pauseOpen()) togglePause(false, true);
  else closeTop();
});
// ---- v22.4 pause menu (Esc / ☰). In multiplayer only the menu is local: the shared world keeps running ----
let pauseEl: HTMLElement | null = null;
const pauseOpen = () => !!pauseEl && !pauseEl.classList.contains('hidden');
function togglePause(on = !pauseOpen(), fromBack = false) {
  const was = pauseOpen();
  if (!pauseEl) {
    pauseEl = document.createElement('div');
    pauseEl.id = 'pmenu';
    pauseEl.className = 'hidden';
    pauseEl.innerHTML =
      tr(
        '<div class="phead"><b>⏸ 已暫停</b><button class="px" aria-label="繼續">✕</button></div><em id="pmp"></em>',
        '<div class="phead"><b>⏸ Paused</b><button class="px" aria-label="Resume">✕</button></div><em id="pmp"></em>',
      ) +
      [
        ['go', tr('繼續', 'Resume')],
        ['save', tr('存檔', 'Save')],
        ['load', tr('讀檔', 'Load')],
        ['map', tr('地圖', 'Map')],
        ['inv', tr('背包', 'Inventory')],
        ['surv', tr('避難所', 'Shelter')],
        ['rlog', tr('收音機紀錄', 'Radio log')],
        ['set', tr('設定', 'Settings')],
        ['help', tr('操作說明', 'Controls')],
        ['quit', tr('返回主選單', 'Return to main menu')],
      ]
        .map(([a, t]) => `<button data-a="${a}">${t}</button>`)
        .join('');
    pauseEl.querySelectorAll('button').forEach(
      b =>
        ((b as HTMLElement).onclick = () => {
          const a = (b as HTMLElement).dataset.a;
          if (a === 'go') togglePause(false);
          else if (a === 'save') {
            save();
            log(tr('已存檔', 'Saved'), '#9f9');
            b.textContent = tr('已存檔 ✓', 'Saved ✓');
            setTimeout(() => (b.textContent = tr('存檔', 'Save')), 1200);
          } else if (a === 'load') {
            if (!hasSave()) return log(tr('沒有存檔', 'No saved game'), '#f99');
            if (
              !confirm(tr('讀取上次存檔？目前未存的進度會遺失。', 'Load the last save? Unsaved progress will be lost.'))
            )
              return;
            sessionStorage.setItem('dt.autoload', '1');
            NOSAVE = true;
            location.reload();
          } else if (a === 'map') {
            togglePause(false);
            gmap?.toggle();
          } else if (a === 'inv') {
            togglePause(false);
            toggleInv();
          } else if (a === 'surv') {
            togglePause(false);
            openSurv('home');
          } else if (a === 'rlog') openPanel(tr('📻 收音機紀錄', '📻 Radio log'), radioLogHtml());
          else if (a === 'set') openSettings();
          else if (a === 'help') openHelp();
          else if (a === 'quit') {
            if (
              !confirm(
                tr('返回主選單？進度會自動存檔。', 'Return to the main menu? Progress will be saved automatically.'),
              )
            )
              return;
            save();
            NOSAVE = true;
            location.reload();
          }
        }),
    );
    (pauseEl.querySelector('.px') as HTMLElement).onclick = () => togglePause(false);
    // v22.7.1 tap outside the menu (on the dimmed backdrop) resumes
    pauseEl.addEventListener('click', e => e.target === pauseEl && togglePause(false));
    document.body.appendChild(pauseEl);
  }
  pauseEl.classList.toggle('hidden', !on);
  if (on && !was) histPush();
  else if (!on && was && !fromBack) histPop();
  ($('pmp') as HTMLElement).textContent =
    on && MP
      ? tr(
          '多人連線中：只有你的畫面暫停，世界仍在進行',
          'Multiplayer: only your screen is paused. The world keeps running.',
        )
      : '';
  paused = on && !MP;
  if (on) for (const k in keys) keys[k] = false;
}
addEventListener('keyup', e => {
  keys[e.code] = false;
  if (isKey(e.code, 'mates')) matesKeyUp(e); // v24.40
});
addEventListener('mousemove', e => {
  mouse.set((e.clientX / innerWidth) * 2 - 1, (-e.clientY / innerHeight) * 2 + 1);
});
renderer.domElement.addEventListener('mousedown', e => {
  if (e.button === 2) return scopeEnter();
  if (e.button === 0 && scope.on) return scopeFire();
  if (e.button === 0 && !fpv?.active) clicking = true;
});
renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mouseup', e => {
  clicking = false;
  if (e.button === 2) scopeExit();
});
addEventListener('mousemove', e => scope.on && scope.look(e.movementX, e.movementY, SET.sens));
addEventListener('wheel', e => {
  zoom = clamp(zoom * (e.deltaY > 0 ? 0.9 : 1.1), 0.5, 2.2);
  resize();
});
const ray = new THREE.Raycaster();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.0);
const aimPt = new THREE.Vector3();

// ---------- v22.6 audio glue ----------
AU.unlockAudio();
BC.unlockBroadcast();
const pDist = (x: number, z: number) => Math.hypot(player.pos.x - x, player.pos.z - z);
function surfaceAt(x: number, z: number): AU.Surface {
  if (inMetro(z)) return 'metro';
  if (UP.isUp(x)) return 'wood';
  const b = bldAt(x, z);
  if (b) return b.type === 'home' || b.type === 'house' || b.type === 'residential' ? 'wood' : 'tile';
  const e = district.enterAt(x, z);
  if (e) return e.use === 'home' ? 'wood' : 'tile';
  return walkH(x, z) > 0.02 ? 'tile' : 'asphalt';
}
let stepA = 0,
  auHp = 100;
function audioTick(dt: number) {
  // footsteps (player): one per stride; sneaking is silent
  if (!drive.cur && player.vaultT <= 0 && !player.sneak) {
    stepA += player.vel.length() * dt;
    const run = player.vel.length() > 4.5;
    if (stepA > (run ? 1.05 : 0.75)) {
      stepA = 0;
      AU.footstep(roofB ? 'tile' : surfaceAt(player.pos.x, player.pos.z), 0, false, run);
    }
  }
  if (player.hp < auHp - 3 && !dead) AU.hurt(0);
  auHp = player.hp;
  const inside = indoorAt(player.pos.x, player.pos.z);
  AU.ambience(dt, {
    rain: WX.amt,
    indoor: inside || inMetro(player.pos.z),
    home: atHome(),
    night: isNight(),
    metro: inMetro(player.pos.z),
    combat: sols.some(s => s.state === 'combat'),
  });
}
// ---------- v22.5 snipers (enemy posts + player scope) ----------
let snp: SniperSys | null = null;
const scope = new Scope();
let roofB: Bld | null = null;
let scopeT = 0;
let moral: { soldier: any; civ: any; x: number; z: number; t: number } | null = null;
const snpWarn = document.createElement('div');
snpWarn.id = 'snpwarn';
document.body.appendChild(snpWarn);
function snpSound(k: 'shot' | 'lock', s?: Sniper) {
  if (k === 'shot') return AU.gunshot('sniper', s ? pDist(s.p[0], s.p[1]) : 0, false);
  try {
    const ac = AU.sfxCtx();
    if (!ac) return;
    const o = ac.createOscillator(),
      g = ac.createGain();
    o.type = 'sine';
    o.frequency.value = 1800; // the lock-on tick
    g.gain.setValueAtTime(0.06, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.12);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + 0.4);
  } catch {
    /* no audio */
  }
}
/** the sniper's eye, pulled just outside its own parapet so its own walls don't block the line */
function snpEye(s: Sniper): V2 {
  const dx = s.p[0] - s.b.c[0],
    dz = s.p[1] - s.b.c[1],
    l = Math.hypot(dx, dz) || 1;
  return [s.p[0] + (dx / l) * 1.4, s.p[1] + (dz / l) * 1.4];
}
function setupSnipers() {
  if (snp) return;
  const posts = findPosts(roads, blds, undefined, undefined, {
    stairs: b => REAL_UP && !!(b as any).clut?.stair,
    topY: b => UP.floorY(storeys(b)),
  });
  surv.snpDead ||= [];
  snp = new SniperSys(
    posts,
    {
      scene,
      rig: () => {
        const r = makeRig({
          gender: 'm',
          hair: 0x111111,
          top: 0x4c5733,
          bottom: 0x4c5733,
          shoes: 0x111111,
          soldier: true,
        });
        setWeapon(r, 't93');
        scene.add(r.root);
        return r;
      },
      animate: (r, a, dt) => animate(r, a as AnimState, 0, dt),
      sees: s => {
        if (roofB === s.b || snpLevel(s)) return true;
        if (roofB) return false;
        // v24.31 upstairs: under a ceiling he cannot see in; on a rooftop there is nothing to hide behind
        if (up) return !!up.roof && up.b !== s.b;
        const P: V2 = [player.pos.x, player.pos.z];
        if (indoorAt(P[0], P[1])) return false; // indoors / under the arcade
        if (vehicles.list.some(v => Math.hypot(v.pos.x - P[0], v.pos.z - P[1]) < 1.8)) return false; // behind a car
        return los(snpEye(s), P);
      },
      player: () => realPos.set(realX(), realY(), realZ()),
      // v24.42 a teammate in his sights at his junction (out in the open, not behind a car)
      others: () =>
        matesOut()
          .filter(o => !indoorAt(o.p.x, o.p.z))
          .map(o => ({
            id: o.id,
            p: o.p,
            sees: (s: any) =>
              !vehicles.list.some(v => Math.hypot(v.pos.x - o.p.x, v.pos.z - o.p.z) < 1.8) &&
              los(snpEye(s), [o.p.x, o.p.z]),
            hurt: (dmg: number) => mateShot(o.m, dmg, 0.5),
          })),
      aimAt: id => {
        const m = mates.find(q => q.id === id);
        if (m && m.sayT <= 0)
          log(
            getLanguage() === 'en'
              ? `⚠ A sniper has ${mateName2(m)} in his sights!`
              : `⚠ 狙擊手瞄準了${mateName2(m)}！`,
            '#f66',
          );
      },
      hurt: dmg => {
        if (player.sleeping) player.sleeping = false;
        player.rig.hurtT = 0.35;
        player.hp -= dmg;
        if (!player.bleed && Math.random() < 0.5) player.bleed = true;
        log(tr('砰！你被狙擊手擊中！快找掩蔽！', 'Bang! A sniper hit you! Get to cover!'), '#f44');
      },
      warn: on => {
        snpWarn.style.display = on ? 'block' : 'none';
        snpWarn.textContent = tr(
          '⚠ 你被狙擊手鎖定！躲進騎樓、車後或巷子',
          '⚠ A sniper has you in their sights! Hide under an arcade, behind a car or in an alley.',
        );
        if (on) slowDown(tr('狙擊手鎖定', 'Sniper targeting you'));
      },
      sound: (k, s) => snpSound(k, s),
      cleared: s => {
        surv.snpDead!.includes(s.id) || surv.snpDead!.push(s.id);
        player.kills++;
        log(
          getLanguage() === 'en'
            ? `Sniper eliminated: ${translateLabel(s.name)} is now safe during the day.`
            : `狙擊手已清除：${translateLabel(s.name)} 一帶白天安全了。`,
          '#9f9',
        );
        gmap?.intel(
          'snpok' + s.id,
          s.j[0],
          s.j[1],
          'safe',
          getLanguage() === 'en'
            ? `Sniper position cleared: ${translateLabel(s.name)}`
            : `已清除狙擊點：${translateLabel(s.name)}`,
        );
        makeCont('snpbox' + s.id, [s.p[0], s.p[1]], 'crate', undefined, { a762n: 5, bandage: 1 });
      },
    },
    surv.snpDead,
  );
  for (const s of snp.list)
    if (!s.dead)
      gmap?.intel(
        'snp' + s.id,
        s.j[0],
        s.j[1],
        'dng',
        getLanguage() === 'en'
          ? `Sniper (dangerous from 06:00 to 18:30): ${translateLabel(s.name)}`
          : `狙擊手（白天 06:00–18:30 危險）：${translateLabel(s.name)}`,
      );
}
/** stairwell door of a sniper building near the player */
function roofDoor() {
  if (!snp) return null;
  for (const s of snp.list) {
    // v24.31 a building with stairs is climbed floor by floor, like any other
    if (REAL_UP && (s.b as any).clut?.stair) continue;
    const d = s.b.door;
    if (d && Math.hypot(d.p[0] - player.pos.x, d.p[1] - player.pos.z) < 2) return s;
  }
  return null;
}
function roofToggle() {
  if (roofB) {
    const d = roofB.door!;
    player.pos.set(d.p[0], 0, d.p[1]);
    roofB = null;
    log(tr('你從樓梯間下到街上。', 'You descend the stairwell to the street.'));
    return true;
  }
  const s = roofDoor();
  if (!s) return false;
  roofB = s.b;
  const c = s.b.c;
  player.pos.set(c[0] + (s.p[0] - c[0]) * 0.45, 0, c[1] + (s.p[1] - c[1]) * 0.45);
  log(
    s.dead
      ? tr('你爬上了頂樓。', 'You climb onto the rooftop.')
      : tr(
          '你悄悄爬上頂樓——狙擊手就在前面。靠近後近戰。',
          'You quietly reach the roof. The sniper is just ahead. Get close for a melee attack.',
        ),
    '#fd9',
  );
  return true;
}
function scopeAllowed() {
  return !!player.equip && SCOPED.has(player.equip) && !drive.cur && !panelOpen && !player.sleeping;
}
function scopeEnter() {
  if (!scopeAllowed()) return;
  scope.enter(Math.atan2(aimPt.x - player.pos.x, aimPt.z - player.pos.z));
  scopeT = performance.now();
}
function scopeExit() {
  if (!scope.on) return;
  scope.exit();
  if (moral && moral.t > 0) moralEnd(false);
}
const eyeY = () => realY() + 1.55;
/** a scoped shot: bullet drop (≈300 m/s), head / body hit zones, stops at buildings and the ground; loud */
function scopeFire() {
  const k = player.equip;
  const d = ITEMS[k];
  if (!d || player.cd > 0) return;
  if (!player.inv[d.ammo!]) return log(tr('沒有子彈了', 'Out of ammunition'), '#f99');
  if (--player.inv[d.ammo!] <= 0) delete player.inv[d.ammo!];
  MS.fireAt = performance.now(); // v24.41
  player.cd = d.cd;
  gunFx(player.rig, true);
  AU.gunshot(AU.gunKind(k, d), 0, indoorAt(player.pos.x, player.pos.z));
  noise(...mapPos(), 80); // a rifle crack: soldiers come to search
  const o = new THREE.Vector3(realX(), eyeY(), realZ());
  // v24.31 from a window upstairs the round leaves through this building's own wall
  const own = up && REAL_UP && !up.dist ? (up.b as Bld) : null;
  let hit: { s?: Sniper; sol?: Sol; head: boolean } | null = null;
  const r = ballistic(o, scope.dir(), 260, 300, (p, dist) => {
    if (dist > 1.5) {
      const b = bldAt(p.x, p.z);
      if (b && b !== roofB && !(b === own && (up!.roof || dist < 14)) && p.y < b.h) return true;
      if (roofB && b === roofB && p.y < roofB.h) return true;
    }
    for (const s of snp?.list || []) {
      if (s.dead) continue;
      const hx = p.x - s.p[0],
        hz = p.z - s.p[1];
      if (hx * hx + (p.y - (s.y + 1.62)) ** 2 + hz * hz < 0.04) return !!(hit = { s, head: true });
      if (hx * hx + hz * hz < 0.1 && p.y > s.y && p.y < s.y + 1.45) return !!(hit = { s, head: false });
    }
    for (const s of sols) {
      if (s.state === 'dead') continue;
      const hx = p.x - s.pos.x,
        hz = p.z - s.pos.z;
      const top = s.crouch ? 1.15 : 1.62;
      if (hx * hx + (p.y - top) ** 2 + hz * hz < 0.04) return !!(hit = { sol: s, head: true });
      if (hx * hx + hz * hz < 0.1 && p.y < top - 0.15) return !!(hit = { sol: s, head: false });
    }
    return false;
  });
  tracer(o, r.p);
  const H = hit as { s?: Sniper; sol?: Sol; head: boolean } | null;
  if (moral && moral.t > 0 && Math.hypot(r.p.x - moral.x, r.p.z - moral.z) < 2.5) return moralEnd(true);
  if (H?.s) {
    snp!.hit(H.s, d.dmg, H.head);
    log(H.head ? tr('爆頭！', 'Headshot!') : tr('命中狙擊手軀幹', 'Hit the sniper in the torso'), '#ff9');
  } else if (H?.sol) {
    damageSol(H.sol, H.head ? 999 : d.dmg, false);
    log(H.head ? tr('爆頭！', 'Headshot!') : tr('命中', 'Hit'), '#ff9');
  }
}
/** the moral moment: through the scope, an enemy soldier helping an injured civilian */
function moralStart() {
  if (surv.moral || moral) return;
  // in view if possible; otherwise turn the scope to the nearest open stretch of street
  for (let k = 0; k < 24; k++)
    for (let dist = 12; dist <= 45; dist += 3) {
      const yaw = scope.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.26;
      const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const x = player.pos.x + dir.x * dist,
        z = player.pos.z + dir.z * dist;
      if (bldAt(x, z) || !los([player.pos.x, player.pos.z], [x, z])) continue;
      scope.yaw = yaw;
      scope.pitch = Math.atan2(1.2 - eyeY(), dist);
      const soldier = makeRig({
        gender: 'm',
        hair: 0x111111,
        top: 0x4c5733,
        bottom: 0x4c5733,
        shoes: 0x111111,
        soldier: true,
      });
      const civ = makeRig({ gender: 'f', hair: 0xcccccc, top: 0x8a6a8a, bottom: 0x333344, shoes: 0x222222 });
      soldier.root.position.set(x, 0, z);
      civ.root.position.set(x + 0.55, 0, z);
      soldier.root.rotation.y = civ.root.rotation.y = Math.atan2(-dir.z, dir.x);
      scene.add(soldier.root, civ.root);
      moral = { soldier, civ, x, z, t: 20 };
      scope.note.textContent = tr(
        '一名解放軍士兵正扶著受傷的阿嬤走向路邊。　[左鍵] 開槍　／　放開右鍵：放過',
        'A PLA soldier is helping an injured elderly woman to the roadside. [Left click] Shoot / Release right click: spare him',
      );
      return;
    }
}
function moralEnd(shot: boolean) {
  if (!moral) return;
  surv.moral = shot ? 'shot' : 'spared';
  surv.karma += shot ? -2 : 1;
  if (shot) {
    moral.soldier.root.rotation.x = -Math.PI / 2;
    player.kills++;
    log(
      tr(
        '你扣下了扳機。阿嬤跌坐在地上，抬頭看向槍聲的方向。',
        'You pull the trigger. The elderly woman falls to the ground and looks toward the gunshot.',
      ),
      '#f99',
    );
  } else
    log(
      tr(
        '你放過了他。他把阿嬤扶到騎樓下，轉身離開。',
        'You spare him. He helps the elderly woman under the arcade, then walks away.',
      ),
      '#9cf',
    );
  scope.note.textContent = '';
  const m = moral;
  moral.t = 0;
  setTimeout(() => {
    scene.remove(m.soldier.root, m.civ.root);
    if (moral === m) moral = null;
  }, 8000);
}
function snpUpdate(dt: number) {
  if (!snp) return;
  snp.update(dt, gameMin);
  for (const q of snp.list) if (q.rig) q.rig.root.visible = !(up && REAL_UP && up.b === q.b) || snpLevel(q);
  if (scope.on) {
    if (!scopeAllowed()) scopeExit();
    if (
      performance.now() - scopeT > 1500 &&
      gameMin > 1440 + 9 * 60 &&
      !surv.moral &&
      !snp.inZone(player.pos.x, player.pos.z) &&
      !indoorAt(player.pos.x, player.pos.z)
    )
      moralStart();
  }
  if (moral && moral.t > 0) {
    moral.t -= dt;
    animate(moral.soldier, 'carry', 0.6, dt);
    animate(moral.civ, 'walk', 0.4, dt);
    if (moral.t <= 0) moralEnd(false);
  }
}

// ---------- inventory / loot UI ----------
let panelOpen = false;
const weight = () => Object.entries(player.inv).reduce((s, [k, n]) => s + ITEMS[k].w * n, 0);
function addItem(k: string, n = 1) {
  player.inv[k] = (player.inv[k] || 0) + n;
}
/** v24.2 a 卡式爐 and a butane can in the bag */
const canCook = () => (player.inv.cstove || 0) > 0 && (player.inv.butane || 0) > 0;
/**
 * v24.2 cook one thing on the camping stove (one butane can): the item asked for, or the most needed one — boil
 * rainwater when thirst is the problem, else rice, vermicelli, eggs, then instant noodles
 */
function cookOne(k?: string) {
  if (!player.inv.cstove) {
    log(tr('沒有卡式爐，沒辦法煮', 'You have no camping stove to cook with.'), '#f99');
    return false;
  }
  if (!player.inv.butane) {
    log(tr('卡式瓦斯罐用完了，找雜貨店或五金行', 'Out of butane cans. Try a grocery or hardware store.'), '#f99');
    return false;
  }
  const order =
    player.thirst < player.hunger
      ? ['rainwater', 'rawrice', 'mianxian', 'rawfish', 'rawpork', 'rawegg', 'cabbage', 'sweetpotato', 'noodle']
      : ['rawpork', 'rawfish', 'rawrice', 'mianxian', 'rawegg', 'cabbage', 'sweetpotato', 'noodle', 'rainwater'];
  const what = k ?? order.find(q => (player.inv[q] || 0) > 0);
  if (!what || !ITEMS[what]?.cook || !player.inv[what]) {
    log(
      tr(
        '背包裡沒有要煮的東西（白米、麵線、生雞蛋、泡麵、雨水）',
        'Nothing to cook (rice, vermicelli, raw eggs, instant noodles, rainwater).',
      ),
      '#f99',
    );
    return false;
  }
  const out = ITEMS[what].cook!;
  if (--player.inv[what] <= 0) delete player.inv[what];
  if (--player.inv.butane <= 0) delete player.inv.butane;
  addItem(out, 1);
  noise(player.pos.x, player.pos.z, 6); // the hiss of the burner and the clatter of the pot
  log(
    getLanguage() === 'en'
      ? `🔥 You cook ${ITEMS[what].name} on the stove: ${ITEMS[out].name}.`
      : `🔥 你用卡式爐煮了${ITEMS[what].name}：${ITEMS[out].name}好了。`,
    '#ffb070',
  );
  return true;
}
function useItem(k: string) {
  const d = ITEMS[k];
  if (!player.inv[k]) return;
  if (coopActive() && d.kind !== 'melee' && d.kind !== 'gun') {
    if (d.kind === 'med') net!.cmd({ t: 'use', item: k } as any);
    else soonToast(tr('合作模式僅支援武器、彈藥與醫療補給', 'Co-op supports weapons, ammunition and medical supplies'));
    return;
  }
  if (d.kind === 'melee' || d.kind === 'gun') {
    player.equip = player.equip === k ? '' : k;
    syncHeldWeapon();
    log(
      player.equip
        ? getLanguage() === 'en'
          ? `Equipped ${d.name}`
          : `裝備了 ${d.name}`
        : tr('收起武器', 'Weapon holstered'),
    );
  } else if (k === 'rocradio_b') {
    const ok = player.inv.lipo && (player.inv.vtx || player.inv.lipo >= 2 || teamSkill('repair'));
    if (!ok) {
      log(
        tr(
          '修理需要：鋰電池＋圖傳模組（或 2 顆鋰電池）',
          'Repair requires a LiPo battery and video transmitter (or 2 LiPo batteries).',
        ),
        '#f99',
      );
      return;
    }
    const use = teamSkill('repair') ? ['lipo'] : player.inv.vtx ? ['lipo', 'vtx'] : ['lipo', 'lipo'];
    const fixer = teamSkill('repair') ? skillBy('repair') : null;
    if (fixer)
      log(getLanguage() === 'en' ? `${mateName2(fixer)} does the repair.` : `${mateName2(fixer)}動手修理。`, '#cfe8ff');
    for (const q of use) {
      if (--player.inv[q] <= 0) delete player.inv[q];
    }
    delete player.inv[k];
    addItem('rocradio', 1);
    mapIntelOutposts(tr('解放軍哨點（國軍情資）', 'PLA checkpoint (ROC intelligence)'));
    if (evac) gmap?.intel('evac0', evac.pos[0], evac.pos[1], 'evac', tr('撤離點（國軍）', 'Extraction point (ROC)'));
    log(
      tr(
        '📻 無線電修好了！可以呼叫國軍裝甲支援（通話會引來巡邏）',
        '📻 Radio repaired! You can call ROC armored support (radio chatter attracts patrols).',
      ),
      '#9f9',
    );
  } else if (k === 'cstove') {
    cookOne();
    renderPanel();
  } else if (k === 'jpradio') {
    closePanel();
    useJpRadio();
  } else if (k === 'tmap') {
    if (--player.inv[k] <= 0) delete player.inv[k];
    const si = Math.floor(Math.random() * NSEC);
    const x0 = SECTORS[si].x - 250,
      z0 = SECTORS[si].z - 250;
    gmap?.revealRect(x0, z0, x0 + 500, z0 + 500);
    checkpoints.forEach((c, n) => {
      if (sectorOf(c[0], c[1]) === si) gmap?.intel('out' + n, c[0], c[1], 'out', tr('解放軍哨點', 'PLA checkpoint'));
    });
    for (const c of conts.filter(c => c.p && sectorOf(c.p[0], c.p[1]) === si).slice(0, 3))
      gmap?.intel('sup' + c.id, c.p[0], c.p[1], 'sup', tr('手繪：物資', 'Hand-drawn: supplies'));
    gmap?.save();
    log(
      getLanguage() === 'en'
        ? `📜 Unfolded the hand-drawn map: ${SECTOR_LABEL(si)} alleys and checkpoints added to the map (press M).`
        : `📜 攤開手繪地圖：${SECTOR_LABEL(si)} 街區的巷弄與哨點已標上地圖（按 M）`,
      '#ffd27a',
    );
    closePanel();
  } else if (k === 'rocradio') {
    callSupport();
    closePanel();
  } else if (k === 'fpv') {
    if (indoorAt(player.pos.x, player.pos.z) || inMetro(player.pos.z)) {
      log(tr('在室內無法起飛，先到戶外', 'Cannot launch indoors. Go outside first.'), '#f99');
      return;
    }
    if (--player.inv[k] <= 0) delete player.inv[k];
    closePanel();
    launchFPV();
  } else if (k === 'frame') {
    const need: Record<string, number> = { frame: 1, dmotor: 4, lipo: 1, vtx: 1, grenade: 1 };
    const miss = Object.entries(need)
      .filter(([q, n]) => (player.inv[q] || 0) < n)
      .map(([q, n]) => `${ITEMS[q].name}×${n - (player.inv[q] || 0)}`);
    if (miss.length) {
      log(tr('還缺：', 'Still needed: ') + miss.join('、'), '#f99');
      return;
    }
    for (const [q, n] of Object.entries(need)) {
      player.inv[q] -= n;
      if (player.inv[q] <= 0) delete player.inv[q];
    }
    addItem('fpv', 1);
    log(tr('組好了一架 FPV 自殺無人機！', 'FPV attack drone assembled!'), '#9f9');
  } else if (d.mag && d.ammo) {
    player.inv[d.ammo] = (player.inv[d.ammo] || 0) + d.mag;
    if (--player.inv[k] <= 0) delete player.inv[k];
    log(
      getLanguage() === 'en'
        ? `Unloaded ${d.mag} rounds of ${ITEMS[d.ammo].name}`
        : `退出 ${d.mag} 發 ${ITEMS[d.ammo].name}`,
    );
  } else if (d.raw) {
    // v24.2 raw rice / dried vermicelli: cook first (with the stove in the bag, cooking is the action)
    if (canCook()) cookOne(k);
    else
      log(
        getLanguage() === 'en'
          ? `${d.name} has to be cooked first: you need a camping stove and a butane can.`
          : `${d.name}要煮過才能吃：需要卡式爐和卡式瓦斯罐。`,
        '#f99',
      );
    renderPanel();
  } else if (d.kind === 'food' || d.kind === 'drink' || d.kind === 'med') {
    player.hunger = clamp(player.hunger + (d.hunger || 0), 0, 100);
    player.thirst = clamp(player.thirst + (d.thirst || 0), 0, 100);
    player.fatigue = clamp(player.fatigue + (d.fatigue || 0), 0, 100);
    player.hp = clamp(player.hp + (d.hp || 0) * (d.kind === 'med' ? (teamSkill('medic') ?? 1) : 1), 0, 100);
    const medic = d.kind === 'med' ? skillBy('medic') : null; // v24.40 a nurse beside you does it, twice as well
    if (medic)
      log(
        getLanguage() === 'en'
          ? `${mateName2(medic)} treats you (${d.name}).`
          : `${mateName2(medic)}幫你處理傷口（${d.name}）。`,
        '#cfe8ff',
      );
    if (d.stopBleed && player.bleed) {
      player.bleed = false;
      log(tr('止血了', 'Bleeding stopped'), '#9f9');
    }
    log(getLanguage() === 'en' ? `Used ${d.name}` : `使用了 ${d.name}`);
    if (--player.inv[k] <= 0) delete player.inv[k];
    // v24.2 unboiled rainwater, raw eggs: maybe an upset stomach
    if (d.risk && Math.random() < d.risk) {
      player.hp = clamp(player.hp - 8, 0, 100);
      player.thirst = clamp(player.thirst - 12, 0, 100);
      log(tr('肚子一陣絞痛⋯⋯拉肚子了。下次煮過再吃。', 'Stomach cramps... diarrhoea. Cook it next time.'), '#f99');
    }
  } else if (k === 'grenade' || k === 'oldgrenade') {
    playerThrow(k);
    return;
  } else if (k === 'bucket') {
    if (indoorAt(player.pos.x, player.pos.z)) {
      log(
        tr(
          '水桶要放在戶外（沒有屋頂遮的地方）才接得到雨',
          'Place the bucket outdoors, away from roofs, to collect rain.',
        ),
        '#f99',
      );
      return;
    }
    // (v24.38 not underground; on a rooftop, it belongs to that roof)
    if (inMetro(player.pos.z)) {
      log(tr('地底下接不到雨水，要放在戶外', 'No rain reaches down here. Place it outdoors.'), '#f99');
      return;
    }
    if (up?.roof) {
      const q: Pail = {
        id: 'pr' + Date.now(),
        key: roofKey(up.b),
        at: [player.pos.x + 0.6 - up.off[0], player.pos.z - up.off[1]],
        items: {},
        rain: 0,
      };
      pails.push(q);
      const c = makeBucket(q.id, [player.pos.x + 0.6, player.pos.z], q.items);
      (c as any).pail = q;
      pailConts.push(c);
    } else makeBucket('pb' + Date.now(), [player.pos.x + 0.6, player.pos.z]);
    if (--player.inv[k] <= 0) delete player.inv[k];
    log(tr('放下了水桶，下雨時會慢慢裝滿雨水', 'Bucket placed. It will slowly fill when it rains.'), '#9fd0ff');
  } else
    log(
      k === 'plank' || k === 'hammer'
        ? tr(
            '靠近門口按 B 封門（需要木板與鐵鎚）',
            'Press B near a door to barricade it (requires a plank and hammer).',
          )
        : tr('子彈會在開槍時自動使用', 'Ammunition is used automatically when firing.'),
    );
  renderPanel();
}
let curCont: Cont | null = null;
function renderPanel() {
  if (!panelOpen) return;
  const p = $('panel');
  // Keep each list at its own reading position when taking or using an item.
  const sameContainer = p.dataset.container === (curCont?.id || 'inventory');
  const scroll = new Map<string, number>();
  if (sameContainer) p.querySelectorAll<HTMLElement>('.inventory-list').forEach(e => scroll.set(e.id, e.scrollTop));
  const focused = p.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.item : null;
  p.dataset.container = curCont?.id || 'inventory';
  p.setAttribute('role', 'dialog');
  p.setAttribute('aria-label', tr('背包與搜刮', 'Inventory and loot'));
  p.onkeydown = e => {
    if (e.code === 'Escape') return; // Keep the shared overlay Back handler.
    e.stopPropagation(); // Tab/Space must navigate/activate, not close the bag or vault.
    if (e.code !== 'Tab') return;
    const targets = Array.from(p.querySelectorAll<HTMLElement>('button:not(:disabled), .inventory-list'));
    const first = targets[0],
      last = targets[targets.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  };
  p.innerHTML = '';
  const columns = document.createElement('div');
  columns.className = 'inventory-columns';
  columns.classList.toggle('has-loot', !!curCont);
  p.appendChild(columns);
  const col = (title: string, id: string) => {
    const c = document.createElement('section');
    c.className = 'col';
    const heading = document.createElement('h3');
    heading.id = id + '-title';
    heading.textContent = title;
    const list = document.createElement('div');
    list.className = 'inventory-list';
    list.id = id;
    list.setAttribute('aria-labelledby', heading.id);
    list.tabIndex = 0;
    c.append(heading, list);
    columns.appendChild(c);
    return list;
  };
  const item = (list: HTMLElement, k: string, n: number, action: string, run: () => void, equipped = false) => {
    const d = ITEMS[k];
    const e = document.createElement('button');
    e.type = 'button';
    e.className = 'it';
    e.dataset.item = list.id + ':' + k;
    const icon = document.createElement('img');
    icon.src = iconURL(k);
    icon.alt = '';
    const text = document.createElement('span');
    text.className = 'item-text';
    const name = document.createElement('span');
    name.className = 'item-name';
    name.textContent = d.name + (equipped ? ' ★' : '') + ` ×${n}`;
    text.appendChild(name);
    if (d.cal) {
      const detail = document.createElement('small');
      detail.className = 'item-detail';
      detail.textContent = `${d.cal}${d.cap ? tr(`・${d.cap}發`, `・${d.cap} rounds`) : ''}・${d.w}kg`;
      text.appendChild(detail);
    }
    const label = document.createElement('small');
    label.className = 'item-action';
    label.textContent = action;
    e.append(icon, text, label);
    e.title = d.desc || '';
    e.onclick = run;
    list.appendChild(e);
  };
  const empty = (list: HTMLElement, message: string) => {
    const note = document.createElement('p');
    note.className = 'inventory-empty';
    note.textContent = message;
    list.appendChild(note);
  };
  const inv = col(
    getLanguage() === 'en' ? `Inventory (${weight().toFixed(1)} / 15 kg)` : `背包（${weight().toFixed(1)} / 15 kg）`,
    'inventory-items',
  );
  // v24.40 a teammate's pack: the player's things are handed over instead of used
  const mt = mateOf(curCont);
  for (const [k, n] of Object.entries(player.inv)) {
    if (mt) {
      item(inv, k, n, mateReach(mt) ? tr('給', 'Give') : '', () => mateGive(mt, k), player.equip === k);
      continue;
    }
    const actions =
      getLanguage() === 'en'
        ? { food: 'Eat', drink: 'Drink', med: 'Heal', melee: 'Equip', gun: 'Equip', ammo: 'Ammo', tool: 'Tool' }
        : { food: '食用', drink: '飲用', med: '治療', melee: '裝備', gun: '裝備', ammo: '彈藥', tool: '工具' };
    const act = ITEMS[k].raw ? tr('煮', 'Cook') : k === 'cstove' ? tr('開火煮', 'Cook') : actions[ITEMS[k].kind];
    item(inv, k, n, act, () => useItem(k), player.equip === k);
  }
  if (!Object.keys(player.inv).length) empty(inv, tr('空的', 'Empty'));
  const footer = document.createElement('div');
  footer.className = 'inventory-actions';
  if (curCont && mt) {
    // v24.40 the teammate: their pack (what they hold ★), their state, and the orders
    const list = col(
      getLanguage() === 'en'
        ? `${mateName2(mt)} · ${mateRole(mt).name} (${mateWeight(mt).toFixed(1)} / ${mateCap(mt).toFixed(0)} kg) · ${mateStatus(mt)}`
        : `${mateName2(mt)}・${mateRole(mt).name}（${mateWeight(mt).toFixed(1)} / ${mateCap(mt).toFixed(0)} kg）・${mateStatus(mt)}`,
      'loot-items',
    );
    const near = mateReach(mt);
    const cc = curCont;
    for (const [k, n] of Object.entries(mt.inv))
      item(list, k, n, near ? tr('拿取', 'Take') : '', () => mateReach(mt) && mt.inv[k] && take(cc, k), mt.equip === k);
    if (!Object.keys(mt.inv).length)
      empty(list, getLanguage() === 'en' ? 'They carry nothing' : `${ta(mt)}身上沒東西了`);
    if (mt.st === 1)
      empty(
        list,
        getLanguage() === 'en' ? 'Down: a bandage or a medical kit can save them' : `倒下了：用繃帶或急救包救${ta(mt)}`,
      );
    else if (!near && mt.st !== 2)
      empty(list, tr('離你太遠，靠近一點才能交換東西', 'Too far away: come closer to hand things over'));
    matePanelFoot(mt, footer);
  } else if (curCont) {
    const cc = curCont;
    const list = col(translateLabel(cc.label), 'loot-items');
    for (const [k, n] of Object.entries(cc.items)) item(list, k, n, tr('拿取', 'Take'), () => take(cc, k));
    if (!Object.keys(cc.items).length) empty(list, tr('已經搜刮一空', 'Already looted'));
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'take-all';
    b.dataset.item = 'take-all';
    b.textContent = tr('全部拿取', 'Take all');
    b.disabled = !Object.keys(cc.items).length;
    b.onclick = () => {
      for (const k of Object.keys(cc.items)) take(cc, k, true);
      renderPanel();
    };
    footer.appendChild(b);
  }
  const close = document.createElement('button');
  close.type = 'button';
  close.id = 'inventory-close';
  close.dataset.item = 'inventory-close';
  close.textContent = MOBILE ? tr('關閉背包', 'Close inventory') : tr('關閉 (Esc)', 'Close (Esc)');
  close.onclick = closePanel;
  footer.appendChild(close);
  p.appendChild(footer);
  p.querySelectorAll<HTMLElement>('.inventory-list').forEach(e => (e.scrollTop = scroll.get(e.id) || 0));
  if (focused) {
    const target = Array.from(p.querySelectorAll<HTMLElement>('[data-item]')).find(e => e.dataset.item === focused);
    (target && !(target as HTMLButtonElement).disabled ? target : close).focus({ preventScroll: true });
  } else close.focus({ preventScroll: true });
}
function take(c: Cont, k: string, all = false) {
  const n = all ? c.items[k] : ITEMS[k].kind === 'ammo' ? c.items[k] : 1;
  if (weight() + ITEMS[k].w * n > 15) {
    log(tr('背包太重了', 'Inventory is too heavy'), '#f99');
    return;
  }
  addItem(k, n);
  c.items[k] -= n;
  if (c.items[k] <= 0) delete c.items[k];
  const tm = mateOf(c);
  if (tm) mateTook(tm); // v24.40 out of a teammate's pack
  if (c.id[0] === 't' && c.id.includes(':')) {
    const [key, i] = c.id.slice(1).split(':');
    district.save(key, 'c', { ...(district.saved[key]?.c || {}), [i]: c.items });
  }
  const gm = (c as any).gunMesh;
  if (gm && !Object.keys(c.items).some(q => ITEMS[q].kind === 'gun' || ITEMS[q].mag)) gm.visible = false;
  updateVis(c);
  if (!all) renderPanel();
}
function toggleInv() {
  if (!started) return;
  if (panelOpen) closePanel();
  else {
    curCont = null;
    panelOpen = true;
    document.body.classList.add('inventory-open');
    joy.x = joy.y = 0;
    joy.id = -1;
    $('joyk').style.transform = '';
    MB.fire = false;
    $('panel').classList.remove('hidden');
    renderPanel();
  }
}
function closePanel() {
  panelOpen = false;
  document.body.classList.remove('inventory-open');
  curCont = null;
  $('panel').classList.add('hidden');
}

function contDist(c: Cont) {
  let x = c.p[0],
    z = c.p[1];
  if (c.half && c.axis) {
    const t = clamp((player.pos.x - x) * c.axis[0] + (player.pos.z - z) * c.axis[1], -c.half, c.half);
    x += c.axis[0] * t;
    z += c.axis[1] * t;
  }
  return Math.hypot(x - player.pos.x, z - player.pos.z);
}
function nearestCont() {
  let best: Cont | null = null,
    bd = 1.5;
  for (const c of conts) {
    if (Math.abs(c.p[0] - player.pos.x) > 6 || Math.abs(c.p[1] - player.pos.z) > 6) continue;
    if (UT.power && SHOP_LOOT.test(c.id)) continue;
    const d = contDist(c);
    if (d < bd) {
      bd = d;
      best = c;
    }
  }
  return best;
}
function updateVis(c: Cont) {
  if (!c.vis || !c.init) return;
  for (const v of c.vis) {
    const init = c.init[v.item] || 1;
    v.im.count = Math.ceil(v.max * clamp((c.items[v.item] || 0) / init, 0, 1));
  }
}
// ---- v22.4.1 openable doors (homes start closed; a closed leaf blocks only the player) ----
let doorView: DoorView | null = null;
let exitMark: { m: THREE.Mesh; b: Bld | null } | null = null;
function doorNear(r: number) {
  let best: LiveDoor | null = null,
    bd = r;
  for (const d of doors as LiveDoor[]) {
    const x = Math.hypot(d.p[0] - player.pos.x, d.p[1] - player.pos.z);
    if (x < bd) ((bd = x), (best = d));
  }
  return best;
}
function toggleDoor(d: LiveDoor) {
  if (d.barricaded) return log(tr('門已經封死了（B 拆除）', 'Door is barricaded (B to remove).'), '#f99');
  d.open = !d.open;
  doorSound(!!d.open);
  noise(d.p[0], d.p[1], 4);
  log(d.open ? tr('開門', 'Open door') : tr('關門', 'Close door'), '#ccc');
}
function collideDoors(pos: THREE.Vector3, r = 0.35) {
  for (const d of doors as LiveDoor[]) {
    if (d.open || d.barricaded || Math.abs(d.p[0] - pos.x) > 3 || Math.abs(d.p[1] - pos.z) > 3) continue;
    const ax = d.a[0],
      az = d.a[1],
      dx = d.c[0] - ax,
      dz = d.c[1] - az;
    const t = clamp(((pos.x - ax) * dx + (pos.z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const ox = pos.x - (ax + dx * t),
      oz = pos.z - (az + dz * t),
      L = Math.hypot(ox, oz);
    if (L < r && L > 1e-6) ((pos.x = ax + dx * t + (ox / L) * r), (pos.z = az + dz * t + (oz / L) * r));
  }
}
function nearestDoor() {
  let best: Door | null = null,
    bd = 2.2;
  for (const d of doors) {
    const x = Math.hypot(d.p[0] - player.pos.x, d.p[1] - player.pos.z);
    if (x < bd) {
      bd = x;
      best = d;
    }
  }
  return best;
}
let pendingCont: Cont | null = null;
function atHome() {
  const h = surv.home;
  return !!h && Math.hypot(player.pos.x - h[0], player.pos.z - h[1]) < 4;
}
function tradeAt() {
  return SV.TRADE_SPOTS.find(t => Math.hypot(player.pos.x - t.x, player.pos.z - t.z) < 4) || null;
}
function closeSurv() {
  survOpen = false;
  document.getElementById('surv')?.remove();
}
const iname = (k: string) => ITEMS[k]?.name || k;
const costTxt = (c: Record<string, number>) =>
  Object.entries(c)
    .map(([k, n]) => `${iname(k)}×${n}`)
    .join('、');
/** v22 overlay: home shelter / barter stall / moral choice */
function openSurv(kind: 'home' | 'trade' | 'moral') {
  closeSurv();
  survOpen = true;
  const d = document.createElement('div');
  d.id = 'surv';
  const S = surv;
  const btn = (a: string, t: string, dis = false) => `<button data-a="${a}"${dis ? ' disabled' : ''}>${t}</button>`;
  const render = () => {
    let h = '';
    if (kind === 'home') {
      const here = atHome();
      h +=
        getLanguage() === 'en'
          ? `<h3>🏠 Shelter・Day ${S.day} ${SV.isNight(gameMin) ? '🌙 Night (go scavenging)' : '☀ Day (heavy patrols; stay home)'}</h3>`
          : `<h3>🏠 避難所・第 ${S.day} 天 ${SV.isNight(gameMin) ? '🌙 夜晚（出去搜刮）' : '☀ 白天（巡邏多，留在家）'}</h3>`;
      h +=
        getLanguage() === 'en'
          ? `<p>${S.ev || ''} Average morale ${SV.avgMood(S)} Supply scarcity ×${S.scarcity.toFixed(2)} Conscience ${S.karma}</p><table>`
          : `<p>${S.ev || ''}　平均心情 ${SV.avgMood(S)}　物資緊縮 ×${S.scarcity.toFixed(2)}　良心 ${S.karma}</p><table>`;
      for (const g of S.group)
        h +=
          getLanguage() === 'en'
            ? `<tr class="${g.dead ? 'dead' : g.here ? '' : 'away'}"><td><b>${SV.survivorName(g)}</b><br><small>${SV.survivorRole(g)}</small></td><td>${
                g.dead
                  ? '💀 Deceased'
                  : g.here
                    ? `Fullness ${Math.round(g.hunger)} | Illness ${Math.round(g.sick)} | Injury ${Math.round(g.hurt)} | Morale ${Math.round(g.mood)}`
                    : 'Not here yet'
              }</td></tr>`
            : `<tr class="${g.dead ? 'dead' : g.here ? '' : 'away'}"><td><b>${SV.survivorName(g)}</b><br><small>${SV.survivorRole(g)}</small></td><td>${
                g.dead
                  ? '💀 已過世'
                  : g.here
                    ? `飽 ${Math.round(g.hunger)}｜病 ${Math.round(g.sick)}｜傷 ${Math.round(g.hurt)}｜心情 ${Math.round(g.mood)}`
                    : '還沒來'
              }</td></tr>`;
      h +=
        getLanguage() === 'en'
          ? `</table><p>Stockpile: ${
              Object.entries(S.stash)
                .filter(([, n]) => n > 0)
                .map(([k, n]) => `${iname(k)}×${n}`)
                .join('、') || 'Empty'
            }</p>`
          : `</table><p>存糧：${
              Object.entries(S.stash)
                .filter(([, n]) => n > 0)
                .map(([k, n]) => `${iname(k)}×${n}`)
                .join('、') || '空的'
            }</p>`;
      h += '<div class="row">';
      for (const [k, u] of Object.entries(SV.UPG)) {
        const has = S.upg[k as SV.Upg];
        const ok = Object.entries(u.cost).every(([i, n]) => (player.inv[i] || 0) >= n);
        h += btn(
          'u:' + k,
          has ? `✔ ${u.name}` : `${u.name}<small>${costTxt(u.cost)}｜${u.desc}</small>`,
          !!has || !ok || !here,
        );
      }
      h += '</div><div class="row">';
      h +=
        btn('dep', tr('把食物／水／藥放進存糧', 'Deposit food / water / medicine'), !here) +
        btn('pray', tr('🙏 神明廳拜拜', '🙏 Pray at the household shrine'), !here) +
        btn('x', tr('關閉', 'Close')) +
        '</div>';
      if (!here)
        h += tr(
          '<p><em>回到家（出生點）才能建造和存放。</em></p>',
          '<p><em>Return home (your spawn point) to build or store supplies.</em></p>',
        );
      h += `<ul>${S.log
        .slice(0, 6)
        .map(t => `<li>${t}</li>`)
        .join('')}</ul>`;
    } else if (kind === 'trade') {
      const t = tradeAt();
      h +=
        getLanguage() === 'en'
          ? `<h3>🤝 ${t ? t.name : 'Barter'}</h3><p>You have Changle cigarettes ×${player.inv.cig || 0}. Today's prices (supply scarcity ×${S.scarcity.toFixed(2)}): </p><div class="row">`
          : `<h3>🤝 ${t ? t.name : '以物易物'}</h3><p>你有 長樂菸×${player.inv.cig || 0}。今天的行情（物資緊縮 ×${S.scarcity.toFixed(2)}）：</p><div class="row">`;
      for (const k of Object.keys(SV.VAL)) {
        if (k === 'cig') continue;
        const pz = SV.price(S, k);
        h += btn(
          'b:' + k,
          getLanguage() === 'en'
            ? `Buy ${iname(k)}<small>${pz} packs of cigarettes</small>`
            : `買 ${iname(k)}<small>${pz} 包菸</small>`,
          (player.inv.cig || 0) < pz,
        );
        if ((player.inv[k] || 0) > 0)
          h += btn(
            's:' + k,
            getLanguage() === 'en'
              ? `Sell ${iname(k)}<small>Receive ${Math.max(1, pz - 1)} packs of cigarettes</small>`
              : `賣 ${iname(k)}<small>得 ${Math.max(1, pz - 1)} 包菸</small>`,
          );
      }
      h += '</div>' + btn('x', tr('離開', 'Leave'));
    } else {
      h += tr(
        '<h3>🚪 這戶還有人住</h3><p>門縫裡，一位獨居的阿公縮在床邊，櫃子裡是他的藥和最後一點米。</p><div class="row">',
        '<h3>🚪 Someone still lives here</h3><p>Through the doorway, you see an elderly man alone, huddled by his bed. His cabinet holds his medicine and the last of his rice.</p><div class="row">',
      );
      h +=
        btn('take', tr('還是拿走（大家心情 −，良心 −）', 'Take it anyway (group morale −, conscience −)')) +
        btn('give', tr('留一包米給他（良心 +）', 'Leave him a bag of rice (conscience +)'), !(player.inv.rice > 0)) +
        btn('leave', tr('輕輕把門帶上', 'Quietly close the door')) +
        '</div>';
    }
    d.innerHTML = h;
  };
  d.onclick = e => {
    const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
    if (!b || b.disabled) return;
    const a = b.dataset.a!;
    if (a === 'x') return closeSurv();
    if (a.startsWith('u:')) {
      const k = a.slice(2) as SV.Upg;
      for (const [i, n] of Object.entries(SV.UPG[k].cost)) player.inv[i] -= n;
      S.upg[k] = 1;
      log(
        getLanguage() === 'en' ? `🔨 Shelter: ${SV.UPG[k].name} complete` : `🔨 避難所：${SV.UPG[k].name} 完成`,
        '#9f9',
      );
    } else if (a === 'dep') {
      for (const k of Object.keys(player.inv)) {
        const it = ITEMS[k];
        if (it && (it.kind === 'food' || it.kind === 'drink' || it.kind === 'med') && player.inv[k] > 0) {
          S.stash[k] = (S.stash[k] || 0) + player.inv[k];
          delete player.inv[k];
        }
      }
      log(tr('物資放進了存糧。', 'Supplies added to the stockpile.'), '#9f9');
    } else if (a === 'pray') log(SV.pray(S), '#fd9');
    else if (a.startsWith('b:')) {
      const k = a.slice(2);
      player.inv.cig -= SV.price(S, k);
      addItem(k, 1);
    } else if (a.startsWith('s:')) {
      const k = a.slice(2);
      player.inv[k]--;
      if (player.inv[k] <= 0) delete player.inv[k];
      addItem('cig', Math.max(1, SV.price(S, k) - 1));
    } else if (a === 'take' || a === 'give' || a === 'leave') {
      const c = pendingCont!;
      pendingCont = null;
      closeSurv();
      if (a === 'take') {
        S.karma--;
        S.stole++;
        S.group.forEach(g => (g.mood = Math.max(0, g.mood - 8)));
        log(
          tr(
            '你拿走了阿公的東西。回家的路上，誰都沒說話。',
            "You take the old man's belongings. Nobody speaks on the way home.",
          ),
          '#e99',
        );
        (c as any).seen = 1;
        interact();
      } else if (a === 'give') {
        player.inv.rice--;
        S.karma += 2;
        S.gave++;
        S.group.forEach(g => (g.mood = Math.min(100, g.mood + 5)));
        log(
          tr(
            '你留下一包米。阿公合掌說了聲多謝。',
            'You leave a bag of rice. The old man presses his palms together and thanks you.',
          ),
          '#9f9',
        );
      } else {
        S.karma++;
        log(tr('你輕輕把門帶上。', 'You quietly close the door.'), '#ccc');
      }
      return;
    }
    render();
  };
  render();
  document.body.appendChild(d);
}
/** v24.37 the station whose interior the player is in (when inMetro) */
function stationHere() {
  const i = Math.round((player.pos.x - stationOrigin(0)[0]) / (stationOrigin(1)[0] - stationOrigin(0)[0]));
  return Math.max(0, Math.min(metro.length - 1, i));
}
/**
 * v24.37 where the player is on the map, for the paper map and the street sign: upstairs the foot of the stairs
 * (mapPos), down in a station its first street exit (the interiors are far off the map: the map opened there showed
 * nothing at all, and the sign named an area of 萬華)
 */
function streetPos(): V2 {
  return inMetro(player.pos.z) && metro.length ? metro[stationHere()].ent : mapPos();
}
/** v21.6 / v22.1 the metro entrance / exit the player stands at, if any */
function metroAt() {
  for (const st of metro)
    for (const gt of st.gates) {
      if (Math.hypot(player.pos.x - gt.ent[0], player.pos.z - gt.ent[1]) < 1.8) return { st, gt, down: true };
      if (Math.hypot(player.pos.x - gt.exit[0], player.pos.z - gt.exit[1]) < 2.2) return { st, gt, down: false };
    }
  return null;
}
function metroUse() {
  const m = metroAt();
  if (!m) return false;
  if (m.down) ensureInterior(scene, m.st, metro.indexOf(m.st));
  const [x, z] = m.down ? m.gt.inn : m.gt.out;
  player.pos.set(x, 0, z);
  player.vel.set(0, 0, 0);
  log(
    m.down
      ? getLanguage() === 'en'
        ? `🚇 Entered through exit ${m.gt.no} into Beidu Metro, ${translateLabel(m.st.name)} Station${UT.power ? '(running normally)' : '(blackout; service suspended)'}`
        : `🚇 由 ${m.gt.no} 號出口進入北都地下鐵 ${translateLabel(m.st.name)}站${UT.power ? '（正常營運）' : '（停電・停駛中）'}`
      : getLanguage() === 'en'
        ? `Returned to street level through Exit ${m.gt.no} (${translateLabel(m.st.name)})`
        : `從 ${m.gt.no} 號出口回到地面（${translateLabel(m.st.name)}）`,
    '#fc8',
  );
  return true;
}
/** v22.2 standing on the platform beside an open train (day-1 service only) → station index, else -1 */
function metroBoard() {
  if (!UT.power) return -1;
  for (let i = 0; i < metro.length; i++) {
    if (!metro[i].built) continue;
    const [OX, OZ] = stationOrigin(i);
    const lx = player.pos.x - OX,
      lz = player.pos.z - OZ;
    const ph = svc(i, gameMin).phase;
    if (Math.abs(lx) < 27 && lz > 24.5 && lz < 28.3 && (ph === 'open' || ph === 'opening')) return i;
  }
  return -1;
}
let riding = false;
const PS: { src?: string[] } = {};
/** v22.3 wallet */
const wallet = () => (surv.cash ??= 1200);
const SHOP_LOOT = /^m\d+:[0678]$/; // shop shelves: only lootable once the shops are dead
function shopAt(): Shop | null {
  if (!inMetro(player.pos.z)) return null;
  let best: Shop | null = null,
    bd = 1.3;
  for (const st of metro) {
    if (!st.built) continue;
    for (const sh of st.shops) {
      const d = Math.hypot(player.pos.x - sh.p[0], player.pos.z - sh.p[1]);
      if (d < bd && (UT.power || sh.vend) && !(surv.pried || []).includes(sh.id)) ((bd = d), (best = sh));
    }
  }
  return best;
}
function shopUse(sh: Shop) {
  if (UT.power) {
    if (sh.kind === 'locker')
      log(tr('🔒 投幣置物櫃：每一格都有人在用，鎖著。', '🔒 Coin lockers: all occupied and locked.'), '#ccc');
    else openShop(sh);
    return true;
  }
  if (!sh.vend) return false;
  const tool = ['hammer', 'pipe', 'bat', 'knife'].find(k => player.inv[k]);
  const got = pryLoot(sh);
  for (const [k, n] of Object.entries(got)) addItem(k, n);
  (surv.pried ||= []).push(sh.id);
  setPried(new Set(surv.pried));
  noise(sh.p[0], sh.p[1], tool ? 24 : 36);
  const list = Object.entries(got)
    .map(([k, n]) => `${ITEMS[k]?.name || k}×${n}`)
    .join('、');
  log(
    getLanguage() === 'en'
      ? `${tool ? `🔧 Used ${ITEMS[tool].name} to pry open ` : '💥 Smashed open '}${sh.name} (very loud): ${list}`
      : `${tool ? `🔧 用${ITEMS[tool].name}撬開` : '💥 硬是砸開'}${sh.name}（好大聲）：${list}`,
    '#fc8',
  );
  return true;
}
function openShop(sh: Shop) {
  document.getElementById('shop')?.remove();
  const d = document.createElement('div');
  d.id = 'shop';
  const draw = () =>
    (d.innerHTML =
      (getLanguage() === 'en'
        ? `<h3>${sh.vend ? '🥤' : '🏪'} ${sh.name}</h3><p>Wallet NT$ ${wallet()}</p>`
        : `<h3>${sh.vend ? '🥤' : '🏪'} ${sh.name}</h3><p>錢包 NT$ ${wallet()}</p>`) +
      sh.stock
        .map(([k, pr]) => `<button data-k="${k}" data-p="${pr}">${ITEMS[k]?.name || k}　NT$ ${pr}</button>`)
        .join('') +
      tr('<button data-k="" class="x">離開</button>', '<button data-k="" class="x">Leave</button>'));
  draw();
  d.onclick = e => {
    const t = e.target as HTMLElement;
    const k = t.dataset?.k;
    if (k == null) return;
    if (!k) return d.remove();
    const pr = Number(t.dataset.p);
    if (wallet() < pr) return log(tr('💸 錢不夠了', '💸 Not enough money'), '#f99');
    surv.cash = wallet() - pr;
    addItem(k);
    log(
      sh.vend
        ? getLanguage() === 'en'
          ? `🥤 Clunk! ${ITEMS[k].name} drops out (NT$ ${pr})`
          : `🥤 喀噹！${ITEMS[k].name}掉了出來（NT$ ${pr}）`
        : getLanguage() === 'en'
          ? `🏪 Bought ${ITEMS[k].name} at ${sh.name} (NT$ ${pr})`
          : `🏪 在${sh.name}買了 ${ITEMS[k].name}（NT$ ${pr}）`,
      '#cfc',
    );
    draw();
  };
  document.body.appendChild(d);
}
function openRide(i: number) {
  document.getElementById('ride')?.remove();
  const d = document.createElement('div');
  d.id = 'ride';
  d.innerHTML =
    (getLanguage() === 'en'
      ? `<h3>🚇 Monga Orange Line · ${translateLabel(metro[i].name)} Station</h3><p>Choose your stop (about a 3-minute ride).</p>`
      : `<h3>🚇 艋舺橘線・${translateLabel(metro[i].name)}站</h3><p>選擇下車站（約 3 分鐘車程）</p>`) +
    '<div class="stops">' +
    metro
      .map((s, j) =>
        j === i
          ? ''
          : getLanguage() === 'en'
            ? `<button data-j="${j}">${translateLabel(s.name)} Station O${s.no}</button>`
            : `<button data-j="${j}">${translateLabel(s.name)}站 橘${s.no}</button>`,
      )
      .join('') +
    '</div>' +
    tr('<button data-j="-1" class="x">取消</button>', '<button data-j="-1" class="x">Cancel</button>');
  d.onclick = e => {
    const j = Number((e.target as HTMLElement).dataset?.j ?? NaN);
    if (Number.isNaN(j)) return;
    d.remove();
    if (j >= 0) rideTo(i, j);
  };
  document.body.appendChild(d);
}
function rideTo(i: number, j: number) {
  if (riding || !metro[j]) return;
  riding = true;
  const f = document.createElement('div');
  f.id = 'ridefade';
  f.innerHTML =
    getLanguage() === 'en'
      ? `<div class="car"><div class="win"></div><div class="win"></div><div class="win"></div></div><p>On the train · To ${translateLabel(metro[j].name)} Station</p><small>Next stop: ${translateLabel(metro[j].name)} — Please hold the handrail</small>`
      : `<div class="car"><div class="win"></div><div class="win"></div><div class="win"></div></div><p>車廂內・往 ${translateLabel(metro[j].name)}站</p><small>下一站 ${translateLabel(metro[j].name)}　請握緊扶手</small>`;
  document.body.appendChild(f);
  requestAnimationFrame(() => f.classList.add('on'));
  log(
    getLanguage() === 'en'
      ? `🚇 Boarded at ${translateLabel(metro[i].name)} Station, heading to ${translateLabel(metro[j].name)} Station`
      : `🚇 在${translateLabel(metro[i].name)}站上車，往${translateLabel(metro[j].name)}站`,
    '#fc8',
  );
  setTimeout(() => {
    ensureInterior(scene, metro[j], j);
    const [OX, OZ] = stationOrigin(j);
    player.pos.set(OX + 0.2, 0, OZ + 26.6);
    player.vel.set(0, 0, 0);
  }, 1400);
  setTimeout(() => {
    f.classList.remove('on');
    log(
      getLanguage() === 'en'
        ? `🚇 ${translateLabel(metro[j].name)} Station reached`
        : `🚇 ${translateLabel(metro[j].name)}站到了`,
      '#fc8',
    );
    setTimeout(() => (f.remove(), (riding = false)), 700);
  }, 3000);
}
function interact() {
  // v24.24 in the air, E brings you down
  if (drive.cur?.s.air && (drive.cur.alt ?? 0) > 0.3) {
    const m = drive.land(drive.cur);
    if (m) log(m, '#fc8');
    return;
  }
  if (coopActive()) {
    const loot = Object.entries(net!.s!.loot || {}).find(
      ([id, l]) => !net!.s!.looted[id] && Math.hypot(l.x - player.pos.x, l.z - player.pos.z) <= 2.2,
    );
    if (loot) net!.cmd({ t: 'loot', id: loot[0] } as any);
    else if (doorNear(1.6) && !doorNear(1.6)!.barricaded) return toggleDoor(doorNear(1.6)!);
    else soonToast(tr('靠近綠色補給箱或敵人掉落物再互動', 'Move near a green supply crate or enemy drop to collect'));
    return;
  }
  if (mateRescue()) return; // v24.40 a teammate who is down, first
  if (npcInteract()) return;
  if (upToggle()) return; // v23.4 stairs between the ground floor and 2F
  if (roofB || roofDoor()) {
    if (roofToggle()) return;
  }
  {
    const dn = doorNear(1.6);
    if (dn && !dn.barricaded && (!dn.open || (!nearestCont() && !atHome()))) return toggleDoor(dn);
  }
  if (metroUse()) return;
  if (document.getElementById('ride')) return document.getElementById('ride')!.remove();
  if (document.getElementById('shop')) return document.getElementById('shop')!.remove();
  {
    const sh = shopAt();
    if (sh && !nearestCont() && shopUse(sh)) return;
  }
  {
    const bi = metroBoard();
    if (bi >= 0) return openRide(bi);
  }
  if (survOpen) return closeSurv();
  {
    const t = tradeAt();
    if (t && !nearestCont()) return openSurv('trade');
  }
  if (atHome() && !nearestCont() && !drive.nearest(player.pos)) return openSurv('home');
  if (drive.cur) {
    const v = drive.cur;
    const o = drive.exit()!;
    player.pos.copy(o);
    collide(player.pos, 0.35);
    player.mesh.visible = true;
    log(getLanguage() === 'en' ? `Exit vehicle (${v.s.name})` : `下車（${v.s.name}）`, '#ccc');
    return;
  }
  {
    const w = roadT.wreckNear(player.pos.x, player.pos.z, 2.8);
    if (w && !w.looted && !nearestCont() && !drive.nearest(player.pos, 1.5)) {
      roadT.loot(w);
      const got = WRECK_LOOT[Math.floor(Math.random() * WRECK_LOOT.length)];
      for (const [k, n] of got) addItem(k, n);
      log(
        (getLanguage() === 'en'
          ? `🚗 Searching ${w.kind === 'bus' ? 'burned-out bus' : 'abandoned vehicle'}: `
          : `🚗 翻找${w.kind === 'bus' ? '燒毀的公車' : '廢棄車輛'}：`) +
          got.map(([k, n]) => `${ITEMS[k]?.name || k}×${n}`).join('、'),
        '#9f9',
      );
      return;
    }
  }
  {
    const v = drive.nearest(player.pos);
    if (v && !nearestCont()) {
      const rf = drive.refuel(v);
      if (rf) {
        log('⛽ ' + rf, '#9f9');
        return;
      }
      const rp = drive.repair(v);
      if (rp) {
        log('🔧 ' + rp, '#9f9');
        return;
      }
      const m = drive.enter(v);
      if (!m) {
        player.mesh.visible = v.s.two;
        log(
          getLanguage() === 'en'
            ? `${v.s.two ? 'Get on' : 'Get in'} ${v.s.name} | ${drive.status(v)}`
            : `${v.s.two ? '騎上' : '坐進'} ${v.s.name}｜${drive.status(v)}`,
          '#9f9',
        );
        return;
      }
      if (player.inv.hose && !v.s.pedal && !v.s.elec && v.fuel > 1 && !/接線/.test(m)) {
        log(drive.siphon(v), '#fc8');
        return;
      }
      log(m + '｜' + drive.status(v), '#ccc');
      return;
    }
  }
  const c = nearestCont();
  const v = !c && vehicles.nearest(player.pos, 2.2);
  if (v) {
    log(
      v.kind === 'truck'
        ? tr('佔領軍卡車，油箱上鎖', "Occupation forces' truck. Fuel tank locked.")
        : tr('這台被鎖死了，零件也被拆光，找別台吧', 'Locked tight and stripped of parts. Find another vehicle.'),
      '#ccc',
    );
    return;
  }
  if (c && /飲水機|流理台|廚房/.test(c.label)) {
    if (!UT.water) {
      log(tr('水龍頭只流出幾滴…停水了。', 'Only a few drops from the tap... The water is off.'), '#e88');
    } else if ((c as any).tapT === undefined || gameMin > (c as any).tapT) {
      (c as any).tapT = gameMin + 90;
      c.items.water = (c.items.water || 0) + 1;
      log(tr('接了一瓶自來水。', 'Filled a bottle with tap water.'), '#9cf');
    }
  }
  if (c && !(c as any).seen) {
    const id = c.id;
    let hsh = 0;
    for (let i = 0; i < id.length; i++) hsh = (hsh * 31 + id.charCodeAt(i)) | 0;
    // v22 moral choice: some homes still have an old person living in them
    if (c.label === '櫥櫃' && Math.abs(hsh) % 5 === 0 && !(c as any).asked) {
      (c as any).asked = 1;
      pendingCont = c;
      return openSurv('moral');
    }
    (c as any).seen = 1;
    if (SV.isNight(gameMin) && Math.abs(hsh) % 3 === 0) {
      const k = ['cig', 'battery', 'can', 'rice', 'pill'][Math.abs(hsh) % 5];
      c.items[k] = (c.items[k] || 0) + 1;
      log(tr('🌙 夜裡摸黑翻找，多找到一些東西。', '🌙 Searching in the dark, you find a few extra supplies.'), '#adf');
    }
  }
  if (!c) {
    // v24.40 nothing else here: talk to the teammate beside you (their pack, wait or follow, the fire rule)
    const m = mateNear(1.6);
    if (m) return openMatePanel(m);
  }
  if (c) {
    curCont = c;
    AU.rummage();
    panelOpen = true;
    document.body.classList.add('inventory-open');
    joy.x = joy.y = 0;
    joy.id = -1;
    $('joyk').style.transform = '';
    MB.fire = false;
    $('panel').classList.remove('hidden');
    renderPanel();
  }
}
const plankMat = new THREE.MeshStandardMaterial({ color: 0x9a7040 });
function setBarricade(d: Door) {
  d.barricaded = true;
  (d as LiveDoor).open = false;
  d.seg = { a: d.a, b: d.c };
  addSeg(d.seg);
  const l = Math.hypot(d.c[0] - d.a[0], d.c[1] - d.a[1]);
  const m = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(l + 0.3, 0.25, 0.08), plankMat);
    p.position.y = 0.6 + i * 0.6;
    p.rotation.z = (i - 1) * 0.15;
    p.castShadow = true;
    m.add(p);
  }
  m.position.set(d.p[0], 0, d.p[1]);
  m.rotation.y = -Math.atan2(d.c[1] - d.a[1], d.c[0] - d.a[0]);
  scene.add(m);
  d.mesh = m as any;
}
function barricade() {
  const d = nearestDoor();
  if (!d) {
    log(tr('附近沒有門', 'No door nearby'));
    return;
  }
  if (d.barricaded) {
    removeSeg(d.seg!);
    scene.remove(d.mesh!);
    d.barricaded = false;
    addItem('plank');
    log(tr('拆掉了封門木板', 'Barricade planks removed'));
    noise(player.pos.x, player.pos.z, 10);
    return;
  }
  if (!player.inv.hammer || !player.inv.plank) {
    log(tr('封門需要 鐵鎚 + 木板', 'Barricading requires a hammer and plank.'), '#f99');
    return;
  }
  if (--player.inv.plank <= 0) delete player.inv.plank;
  setBarricade(d);
  noise(player.pos.x, player.pos.z, 18);
  log(tr('門封好了（敲打聲可能引來巡邏）', 'Door barricaded (hammering may attract patrols).'), '#9f9');
}
function sleep() {
  if (mates.some(m => m.st === 1)) {
    log(tr('隊友倒下了，現在不能睡', 'A companion is down. Not now.'), '#f99'); // v24.42
    return;
  }
  if (!indoorAt(player.pos.x, player.pos.z)) {
    log(tr('只能在室內睡覺', 'You can only sleep indoors.'), '#f99');
    return;
  }
  if (sols.some(s => s.state === 'combat')) {
    log(tr('有敵人在追你，睡不著', 'Enemies are chasing you. You cannot sleep.'), '#f99');
    return;
  }
  if (player.fatigue < 20) {
    log(tr('你還不累', 'You are not tired yet.'));
    return;
  }
  if (dangerNear()) {
    log(tr('附近有佔領軍，現在睡太危險', 'Occupation troops nearby. Too dangerous to sleep.'), '#f99');
    return;
  }
  player.sleeping = true;
  log(tr('你閉上眼睛…（時間快轉 ×20）', 'You close your eyes... (Time speed ×20)'), '#aaf');
  renderSpeed();
}

// ---------- combat ----------
function tryVault() {
  if (player.vaultT > 0 || player.sleeping || dead) return;
  const fwd =
    player.vel.length() > 0.3
      ? player.vel.clone().setY(0).normalize()
      : new THREE.Vector3(Math.sin(player.mesh.rotation.y), 0, Math.cos(player.mesh.rotation.y));
  const p: V2 = [player.pos.x, player.pos.z],
    q: V2 = [player.pos.x + fwd.x * 1.3, player.pos.z + fwd.z * 1.3];
  let hit: Seg | null = null;
  for (const sg of nearSegs(p[0], p[1]))
    if (segX(p, q, sg.a, sg.b)) {
      if (!sg.low) return log(tr('太高了，翻不過去', 'Too high to vault'));
      hit = sg;
    }
  if (!hit) return;
  const to = new THREE.Vector3(player.pos.x + fwd.x * 1.5, 0, player.pos.z + fwd.z * 1.5);
  const chk = to.clone();
  collide(chk, 0.35);
  if (chk.distanceTo(to) > 0.2 || placeAt(to.x, to.z) !== placeAt(player.pos.x, player.pos.z))
    return log(tr('另一側沒有空間', 'No room on the other side'));
  player.vFrom.copy(player.pos);
  player.vTo.copy(to);
  player.vaultT = 0.55;
  player.rig.vaultT = 0.55;
  player.mesh.rotation.y = Math.atan2(fwd.x, fwd.z);
  noise(player.pos.x, player.pos.z, 4);
}
function shove() {
  if (player.cd > 0 || player.sleeping || dead) return;
  player.cd = 0.6;
  player.rig.shoveT = 0.35;
  noise(player.pos.x, player.pos.z, 3);
  const f = new THREE.Vector3(Math.sin(player.mesh.rotation.y), 0, Math.cos(player.mesh.rotation.y));
  for (const s of sols) {
    if (s.state === 'dead') continue;
    const to = s.pos.clone().sub(player.pos);
    const d = to.length();
    if (d > 1.5 || to.normalize().dot(f) < 0.4) continue;
    s.stun = 1.6;
    s.rig.hurtT = 0.35;
    s.rig.hurtSide = rnd() < 0.5 ? -1 : 1;
    s.pos.addScaledVector(f, 0.9);
    collide(s.pos, 0.35);
    s.state = 'combat';
    s.alert = 1;
    s.lastSeen = hitFrom();
    if (s.foe) s.foe = 'player'; // (v24.39 the one he goes after, falls back from and radios about)
    log(tr('推開！敵人踉蹌', 'Shoved! The enemy staggers.'), '#ff9');
    break;
  }
}
function playerAttack() {
  const k = player.equip;
  const d = k ? ITEMS[k] : ({ dmg: 8, range: 1.1, noise: 2, cd: 0.5, kind: 'melee' } as any);
  if (player.cd > 0) return;
  // v24.41 (the teammates who use their judgement join in; not on a dry click)
  if (d.kind !== 'gun' || player.inv[d.ammo]) MS.fireAt = performance.now();
  netAttack();
  if (coopActive()) {
    player.cd = d.cd || 0.5;
    if (d.kind === 'gun') player.rig.shootT = 0.14;
    else startMelee(player.rig, Math.max(0.42, (d.cd || 0.5) * 0.85));
    return; // Server owns hits, ammo, deaths and drops; never run the solo damage path.
  }
  player.cd = d.cd;
  if (d.kind !== 'gun') startMelee(player.rig, Math.max(0.42, (d.cd || 0.5) * 0.85));
  const dir = new THREE.Vector3(aimPt.x - player.pos.x, 0, aimPt.z - player.pos.z).normalize();
  if (d.kind === 'gun') {
    if (!player.inv[d.ammo]) {
      log(tr('沒有子彈了', 'Out of ammunition'), '#f99');
      player.cd = 0.5;
      return;
    }
    if (--player.inv[d.ammo] <= 0) delete player.inv[d.ammo];
    gunFx(player.rig, true);
    AU.gunshot(AU.gunKind(k, d), 0, indoorAt(player.pos.x, player.pos.z));
    {
      const [nx, nz] = mapPos(); // (upstairs: heard in the street below)
      noise(nx, nz, d.noise);
    }
    if (d.at) {
      fireAT(k, d, dir);
      return;
    }
    if (up && REAL_UP && streetShot(d)) return;
    // v21.4 the round stops at the first wall / cover it meets (aimed at chest height)
    const P0: V2 = [player.pos.x, player.pos.z];
    let hit: Sol | null = null,
      hd = d.range * shotRay(P0, [player.pos.x + dir.x * d.range, player.pos.z + dir.z * d.range], 1.35, 1.25);
    for (const s of sols) {
      if (s.state === 'dead') continue;
      const to = s.pos.clone().sub(player.pos);
      const t = to.dot(dir);
      if (t < 0 || t > hd) continue;
      const perp = to.clone().sub(dir.clone().multiplyScalar(t)).length();
      if (perp < 0.55 && shotRay(P0, [s.pos.x, s.pos.z], 1.35, s.crouch ? 0.75 : 1.25) >= 1) {
        hit = s;
        hd = t;
      }
    }
    tracer(player.pos, player.pos.clone().add(dir.clone().multiplyScalar(hd)));
    if (hit) damageSol(hit, d.dmg * (0.8 + rnd() * 0.4), false);
    else if (armor) {
      for (const a of armor.list) {
        if (a.dead) continue;
        const to = a.g.position.clone().sub(player.pos);
        to.y = 0;
        const t = to.dot(dir);
        if (t > 0 && t < hd + 2 && to.clone().sub(dir.clone().multiplyScalar(t)).length() < 2.2) {
          armor.hit(a.g.position.x, a.g.position.z, d.dmg, false);
          break;
        }
      }
    }
  } else {
    noise(player.pos.x, player.pos.z, d.noise);
    // v22.10 the hit lands at the contact frame of the swing, not on the click
    pendMelee = { d, dir, swished: false };
  }
}
let pendMelee: { d: any; dir: THREE.Vector3; swished: boolean } | null = null;
const swingTrail = new SwingTrail(scene);
const _tb = new THREE.Vector3(),
  _tt = new THREE.Vector3();
const TIP: Record<string, number> = { knife: 0.27, bat: 0.8, pipe: 0.84 };
function meleeTick(dt: number) {
  const r = player.rig;
  if (!r) return;
  const q = meleeQ(r);
  if (pendMelee) {
    if (!pendMelee.swished && q >= 0.32) {
      pendMelee.swished = true;
      AU.swish(0, r.weaponKind === 'bat' || r.weaponKind === 'pipe');
    }
    if (q < 0 || q >= 0.44) {
      const hit = meleeResolve(pendMelee.d, pendMelee.dir);
      pendMelee = null;
      if (hit) {
        hitStop(r, 0.07);
        AU.meleeHit(0, r.weaponKind !== 'knife');
        blastFx.kick(0.6, 0.03); // tiny impact jolt (shake offset only, camera unchanged)
      }
    }
  }
  // blade trail through the fast arc
  const tip = TIP[r.weaponKind];
  if (tip && q >= 0.3 && q <= 0.62 && r.weapon.visible !== false) {
    r.weapon.updateWorldMatrix(true, false);
    _tb.set(0, 0, tip * 0.35).applyMatrix4(r.weapon.matrixWorld);
    _tt.set(0, 0, tip).applyMatrix4(r.weapon.matrixWorld);
    swingTrail.add(_tb, _tt);
  }
  swingTrail.update(dt);
}
function meleeResolve(d: any, dir: THREE.Vector3): Sol | null {
  if (up && snp) {
    // v24.31 up the real stairs to where he is: the same close work as on the old rooftops
    const u = up;
    const s = snp.list.find(
      q =>
        !q.dead &&
        snpLevel(q) &&
        Math.hypot(q.p[0] + u.off[0] - player.pos.x, q.p[1] + u.off[1] - player.pos.z) < d.range + 0.6,
    );
    if (s) {
      snp.hit(s, d.dmg * 4, s.st !== 'aim');
      log(
        s.dead
          ? tr('你從背後制伏了狙擊手。', 'You subdue the sniper from behind.')
          : tr('狙擊手掙扎反抗！', 'The sniper fights back!'),
        '#ff9',
      );
      return null;
    }
  }
  if (roofB && snp) {
    const s = snp.list.find(
      q => !q.dead && q.b === roofB && Math.hypot(q.p[0] - player.pos.x, q.p[1] - player.pos.z) < d.range + 0.6,
    );
    if (s) {
      snp.hit(s, d.dmg * 4, s.st !== 'aim');
      log(
        s.dead
          ? tr('你從背後制伏了狙擊手。', 'You subdue the sniper from behind.')
          : tr('狙擊手掙扎反抗！', 'The sniper fights back!'),
        '#ff9',
      );
      return null;
    }
  }
  for (const s of sols) {
    if (s.state === 'dead') continue;
    const to = s.pos.clone().sub(player.pos);
    const dist = to.length();
    if (dist > d.range + 0.3) continue;
    if (to.normalize().dot(dir) < 0.5) continue;
    const stealth = s.state !== 'combat' && s.alert < 0.5;
    damageSol(s, d.dmg * (stealth ? 3.2 : 1), stealth);
    // flinch + knockback away from the blow, paused for the same hit-stop beat
    hitStop(s.rig, 0.07);
    const kb = s.pos.clone().addScaledVector(dir, s.hp > 0 ? 0.45 : 0.25);
    if (!placeAt(kb.x, kb.z) || placeAt(kb.x, kb.z) === placeAt(s.pos.x, s.pos.z)) {
      s.pos.copy(kb);
      collide(s.pos, 0.35);
    }
    return s;
  }
  return null;
}
const navStat = { rethink: 0, detours: 0, giveUps: 0, waited: 0, requeued: 0 };
const navQ: Sol[] = [];
let navCur: Sol | null = null,
  navEpoch = 0;
/** v24.26 a few milliseconds a frame for finding paths, one soldier at a time: a long search simply takes a few frames */
function navPump(ms: number) {
  const N = nav;
  if (!N) return;
  const t0 = performance.now();
  // the grid moved under a search in progress: start that one again
  if (navCur && N.epoch !== navEpoch) {
    navQ.unshift(navCur);
    navCur = null;
    navStat.requeued++;
  }
  while (performance.now() - t0 < ms) {
    if (!navCur) {
      const s = navQ.shift();
      if (!s) return;
      s.navQ = false;
      if (s.state === 'dead' || !s.pgoal) continue;
      const me: V2 = [s.pos.x, s.pos.z];
      const G = N.snap(s.pgoal);
      if (N.clear(me, G)) {
        s.path = [G];
        s.pi = 0;
        continue;
      }
      if (!N.begin(me, G)) {
        // off the grid, far from anyone who could see: as the crow flies
        s.path = [G];
        s.pi = 0;
        continue;
      }
      navCur = s;
      navEpoch = N.epoch;
      s.navG = G;
    }
    const r = N.advance(Math.max(0.5, ms - (performance.now() - t0)));
    if (r === undefined) {
      navStat.waited++;
      return;
    }
    const s = navCur;
    navCur = null;
    s.path = r ? smooth(r, (a, b) => N.clear(a, b), 120) : [s.navG!];
    s.pi = 0;
  }
}
/** v24.26 can a body stand exactly here? What collide() would say, without moving anything */
function bodyFits(x: number, z: number) {
  const R = 0.345,
    R2 = R * R;
  const i0 = Math.floor((x - R) / CELL),
    i1 = Math.floor((x + R) / CELL),
    j0 = Math.floor((z - R) / CELL),
    j1 = Math.floor((z + R) / CELL);
  for (let i = i0; i <= i1; i++)
    for (let j = j0; j <= j1; j++) {
      const a = grid.get(i + ',' + j);
      if (!a) continue;
      for (const s of a) {
        const ax = s.a[0],
          az = s.a[1],
          dx = s.b[0] - ax,
          dz = s.b[1] - az;
        const l2 = dx * dx + dz * dz || 1;
        const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1);
        const ex = ax + dx * t - x,
          ez = az + dz * t - z;
        if (ex * ex + ez * ez < R2) return false;
      }
    }
  return true;
}
/**
 * v24.26 somebody who wants to go somewhere and is not getting there. After a moment think again; a little later go back to the
 * last place that worked and try from there; and if that has not helped twice, stop wanting it. Returns where to head now, or
 * null to stand still for the moment.
 */
function solUnstick(s: Sol, goal: V2, dt: number): V2 | null {
  const x = s.pos.x,
    z = s.pos.z;
  if (s.holdT && s.holdT > 0) {
    s.holdT -= dt;
    return null;
  }
  const P = (s.prog ||= { x, z, t: 0, stage: 0, tries: 0, best: 1e9, gx: goal[0], gz: goal[1], since: 0 });
  // a new goal is a clean slate
  if (Math.hypot(goal[0] - P.gx, goal[1] - P.gz) > 2 && !s.detour) {
    P.gx = goal[0];
    P.gz = goal[1];
    P.tries = 0;
    P.best = 1e9;
    P.t = 0;
    P.stage = 0;
    P.since = 0;
  }
  const dg = Math.hypot(goal[0] - x, goal[1] - z);
  // really getting nearer forgives everything so far
  if (dg < P.best - 1.5) {
    P.best = dg;
    P.tries = 0;
    P.since = 0;
  } else if (dg > 1.2) P.since += dt;
  if (Math.hypot(x - P.x, z - P.z) > 0.5) {
    P.x = x;
    P.z = z;
    P.t = 0;
    P.stage = 0;
    if (nav!.freeAt(x, z)) s.good = [x, z];
  } else if (dg > 1.2) P.t += dt;
  if (s.detour) {
    s.detourT = (s.detourT ?? 0) - dt;
    if (s.detourT <= 0 || Math.hypot(s.detour[0] - x, s.detour[1] - z) < 0.6) {
      s.detour = undefined;
      s.path = undefined;
    } else return s.detour;
  }
  if (P.t > 1.5 && P.stage < 1) {
    P.stage = 1;
    s.path = undefined;
    navStat.rethink++;
  }
  if (P.t > 3 && P.stage < 2) {
    P.stage = 2;
    P.tries++;
    if (s.good && P.tries < 3 && Math.hypot(s.good[0] - x, s.good[1] - z) > 0.8) {
      s.detour = s.good;
      s.detourT = 2.5;
      s.path = undefined;
      navStat.detours++;
      return s.detour;
    }
  }
  // (the way round may well lead away from the goal for a while: as long as that takes, but not for ever)
  if (P.t > 6 || P.tries >= 3 || P.since > 25) {
    P.t = 0;
    P.stage = 0;
    P.tries = 0;
    P.best = 1e9;
    P.since = 0;
    s.path = undefined;
    navStat.giveUps++;
    if (s.post) s.post = [x, z];
    else if (s.state === 'patrol') {
      if (s.route?.length) s.wi = (s.wi + 1) % s.route.length;
    } else if (s.state === 'investigate') s.timer = 0;
    else {
      s.cov = null;
      s.holdT = 3;
    }
    return null;
  }
  return goal;
}
function damageSol(s: Sol, dmg: number, stealth: boolean, by?: HitBy) {
  s.hp -= dmg;
  if (stealth)
    log(
      by?.name
        ? getLanguage() === 'en'
          ? `${by.name}: a sneak attack!`
          : `${by.name}偷襲！`
        : tr('偷襲！', 'Sneak attack!'),
      '#ff9',
    );
  if (s.hp <= 0) {
    s.state = 'dead';
    AU.death(pDist(s.pos.x, s.pos.z));
    s.cone.visible = false;
    if (s.tile) district.save(s.tile, 'dead', { ...(district.saved[s.tile]?.dead || {}), [s.tid!]: 1 });
    // (v24.41 one downed by a teammate, the remnants or the JSDF is theirs, not the player's)
    if (by) by.kill?.();
    else player.kills++;
    log(
      by?.name
        ? getLanguage() === 'en'
          ? `${by.name} downs an occupation soldier.`
          : `${by.name}擊倒一名佔領軍士兵`
        : tr('擊倒一名佔領軍士兵', 'An occupation soldier is down.'),
      '#ffd76a',
    );
    const it = plaDrop(s.id);
    const dc = makeCont('d' + s.id, [s.pos.x, s.pos.z], 'crate', undefined, it);
    dc.label = tr('士兵遺留裝備', 'Dropped soldier equipment');
    dropGun(dc, s.pos, it);
    checkSectors();
  } else {
    s.rig.hurtT = 0.35;
    s.rig.hurtSide = rnd() < 0.5 ? -1 : 1;
    s.mHit = undefined; // a hit interrupts a rifle-butt wind-up
    s.stun = Math.max(s.stun || 0, 0.4);
    s.state = 'combat';
    s.alert = 1;
    // (v24.41 hit by someone else: he looks for them where they are, and goes after a teammate who did it)
    s.lastSeen = by ? (by.p.slice() as V2) : hitFrom();
    if (by?.id) s.foe = by.id;
    else if (s.foe && !by) s.foe = 'player'; // (v24.39 the one he goes after, falls back from and radios about)
  }
}
const liberated = new Set<number>();
function checkSectors(silent = false) {
  for (let i = 0; i < SECTORS.length; i++) {
    if (liberated.has(i)) continue;
    let alive = sols.filter(s => s.sector === i && s.state !== 'dead').length;
    let total = sols.filter(s => s.sector === i).length;
    if (outerSector(i)) {
      const g = garrisonOf(i);
      total = g ? GARRISON : 0;
      alive = g
        ? GARRISON - Object.keys(district.saved[g.key]?.dead || {}).filter(k => +k >= 0 && +k < GARRISON).length
        : 0;
    }
    if (total > 0 && alive === 0) {
      liberated.add(i);
      if (!silent)
        log(
          getLanguage() === 'en' ? `★ ${SECTOR_LABEL(i)} district reclaimed!` : `★ ${SECTOR_LABEL(i)} 街區已奪回！`,
          '#7fff7f',
        );
    }
  }
  rocCheck(silent);
}

let huaxi: ReturnType<typeof buildHuaxi> | null = null;
let spawnC: V2 | null = null;
let market: ReturnType<typeof buildMarket> | null = null;
// ---------- v24.14 奪回: a reclaimed district changes on the street, and it pays ----------
let reclaim: Reclaim | null = null;
let reclaimSynced = false;
const RECLAIM_LINES: [string, string][] = [
  [
    '鐵捲門一扇一扇拉起來。有人把藏了好幾天的國旗掛上陽台。',
    'One by one the shutters roll up. Someone hangs out a flag hidden for days.',
  ],
  [
    '巷口的阿伯點起一串鞭炮，這一次沒有人叫他小聲一點。',
    'An old man at the corner lights a string of firecrackers. Nobody tells him to keep it down.',
  ],
  [
    '街坊端著熱湯走出來，塞給你就走，不肯收錢。',
    'Neighbours come out with hot soup, press it on you and will not take money.',
  ],
  ['廟裡的鐘響了。這條街，是我們自己的了。', 'The temple bell rings. This street is ours again.'],
];
const RECLAIM_GIFTS: Record<string, number>[] = [
  { bento: 2, water: 2, bandage: 1 },
  { hotnoodle: 2, boiled: 2, can: 1 },
  { mantou: 3, driedtofu: 2, water: 1 },
  { roufong: 1, can: 2, bandage: 2 },
];
function reclaimTick() {
  if (!reclaim) return;
  const fresh = reclaim.sync(liberated);
  if (fresh.length) for (const t of district.loadedInfos()) reclaimDressTile(t);
  if (!reclaimSynced) {
    reclaimSynced = true; // districts already reclaimed in a loaded save: no party, but the crowd is where it was
    const at = (surv as any).libAt as Record<number, V2> | undefined;
    if (at) for (const k of Object.keys(at)) reclaim.gather(+k, at[+k][0], at[+k][1]);
    return;
  }
  if (MP) return;
  for (const i of fresh) reclaimParty(i);
}
/** v24.18 a tile in a reclaimed district: flags on its walls, and neighbours if the district has no core crowd */
function reclaimDressTile(t: TileInfo) {
  if (!reclaim) return;
  const sec = sectorOf(t.cx, t.cz);
  const rec = dTile.get(t.key) as any;
  if (!rec || rec.dressed || !liberated.has(sec)) return;
  rec.dressed = true;
  for (const m of reclaim.dressTile(t.key, t.fronts, t.roads as any, outerSector(sec))) {
    scene.add(m);
    rec.marks.push(m);
  }
}
function reclaimParty(i: number) {
  const name = SECTOR_LABEL(i);
  // the neighbours come out around you, wherever you are when the district falls (v24.37 down in a station: in the
  // street above it)
  const here = streetPos();
  reclaim?.gather(i, here[0], here[1]);
  ((surv as any).libAt ||= {})[i] = here;
  const L = RECLAIM_LINES[i % RECLAIM_LINES.length];
  // soldiers who held out here get the last word
  const held = rem?.heldIn(q => sectorOf(q[0], q[1]) === i);
  const line = held
    ? getLanguage() === 'en'
      ? `${held}: they lower their rifles at last and salute the neighbours coming out into the street.`
      : `${held}的弟兄終於放下槍，向走上街頭的街坊敬了一個禮。`
    : tr(L[0], L[1]);
  reclaimTitle(getLanguage() === 'en' ? `★ ${name} is ours again` : `★ ${name} 奪回來了`, line);
  AU.firecrackers();
  AU.temple(30);
  const gift = RECLAIM_GIFTS[i % RECLAIM_GIFTS.length];
  const giftKeys = Object.keys(gift);
  for (const k of giftKeys) addItem(k, gift[k]);
  log(
    getLanguage() === 'en'
      ? `🎁 The neighbours press things into your hands: ${giftKeys.map(k => `${ITEMS[k]?.name} ×${gift[k]}`).join(', ')}`
      : `🎁 街坊把東西塞到你手上：${giftKeys.map(k => `${ITEMS[k]?.name}×${gift[k]}`).join('、')}`,
    '#ffd27a',
  );
  surv.karma += 1;
  surv.group.forEach(g => (g.mood = Math.min(100, g.mood + 8)));
}
/** 06:00: the reclaimed districts look after the shelter (before the day's meals are counted) */
function reclaimDawn() {
  const rice = Math.floor(liberated.size / 2),
    water = Math.floor(liberated.size / 3);
  if (!rice && !water) return;
  surv.stash.rice = (surv.stash.rice || 0) + rice;
  surv.stash.water = (surv.stash.water || 0) + water;
  log(
    getLanguage() === 'en'
      ? `🍚 Neighbours from the reclaimed districts left food at the shelter: rice ×${rice}, water ×${water}`
      : `🍚 奪回街區的街坊送來吃的到避難所：米×${rice}、水×${water}`,
    '#ffd27a',
  );
}
// ---------- v24.46 佔領軍的據點: four landmarks held by the occupation, and what taking each back is worth ----------
/** all of a post's guards are down (kept with its tile, as an outpost's are) */
function postDown(P: PostBuilt) {
  const dead = district.saved[postKey(P)]?.dead || {};
  return P.guards.every((_, k) => dead[POST_TID + k]);
}
const postTaken = (P: PostBuilt) => !!UT.ev['pst_' + P.id];
/** v24.46 within 1.2 km of 101 once its radar is down, a drone overhead does not pick you out */
const postShade = (x: number, z: number) =>
  posts.some(P => P.kind === 'radar' && postTaken(P) && Math.hypot(x - P.O[0], z - P.O[1]) < 1200);
const POST_SEEN: Record<string, [string, string]> = {
  camp: [
    '大巨蛋的入口拉起了鐵絲網。球場上搭著帳篷，一排一排的人坐在草地上，探照燈對著他們。',
    'Wire across the Dome’s gates. On the field inside: tents, and rows of people sitting on the grass under floodlights.',
  ],
  command: [
    '國父紀念館前停著裝甲車，廣場上立起了天線。這裡是佔領軍的指揮所。',
    'Armour parked in front of the Sun Yat-sen Hall, an aerial mast on the plaza. This is their command post.',
  ],
  depot: [
    '松山文創的中庭堆滿了一箱一箱的物資，有人看守。',
    'The courtyard at Songshan is stacked with crates, and guarded.',
  ],
  radar: [
    '101 旁邊商場的屋頂上，一具雷達在轉。這一帶的天空都在他們眼裡。',
    'On the roof of the mall beside 101 a radar turns. Nothing under the sky around here goes unseen.',
  ],
};
const postLabel = (P: PostBuilt) => tr(POSTS[P.id].short[0], POSTS[P.id].short[1]);
function postMark(P: PostBuilt) {
  if (postTaken(P)) return;
  gmap?.intel('pst_' + P.id, P.O[0], P.O[1], 'out', postLabel(P));
}
let postT = 0;
const postShown = new Map<PostId, boolean>();
function postsTick(dt: number) {
  if (MP || !posts.length) return;
  for (const P of posts)
    if (postShown.get(P.id) !== postTaken(P)) {
      postShown.set(P.id, postTaken(P));
      P.setTaken(postTaken(P));
    }
  if ((postT -= dt) > 0) return;
  postT = 1;
  // day 2, 08:00: the radio says where they are
  if (!UT.ev.pst_news && gameMin >= 1440 + 8 * 60) {
    UT.ev.pst_news = 1;
    phone(
      tr('📻 自由之聲（加密頻道）', '📻 Voice of Freedom (encrypted channel)'),
      tr(
        '佔領軍把四個地標改成了據點：大巨蛋關著我們的人，國父紀念館是他們的指揮所，松山文創堆滿了補給，101 的商場頂上架了雷達。都標在你的地圖上了——拿得回來，就拿回來。',
        'The occupation has turned four landmarks into posts: the Dome holds our people, the Sun Yat-sen Hall is their command post, Songshan is stacked with their supplies, and there is a radar on the mall by 101. They are on your map. Take them back if you can.',
      ),
    );
    posts.forEach(postMark);
  }
  const here = streetPos();
  for (const P of posts) {
    if (postTaken(P)) continue;
    if (postDown(P)) {
      UT.ev['pst_' + P.id] = 1;
      postWon(P);
      continue;
    }
    // the first time you come near one
    if (!UT.ev['pst_see_' + P.id] && Math.hypot(here[0] - P.O[0], here[1] - P.O[1]) < 170) {
      UT.ev['pst_see_' + P.id] = 1;
      const L = POST_SEEN[P.kind];
      log(tr(L[0], L[1]), '#ffb27a');
      postMark(P);
    }
  }
}
function postWon(P: PostBuilt) {
  const D = POSTS[P.id];
  const near = Math.hypot(streetPos()[0] - P.O[0], streetPos()[1] - P.O[1]) < 250;
  const L: Record<string, [string, string]> = {
    camp: [
      '鐵絲網被剪開。坐在草地上的人一個一個站起來，有人哭了，有人只是一直握著你的手。',
      'The wire is cut. The people on the grass get up one by one. Some cry; some just keep holding your hand.',
    ],
    command: [
      '天線倒下來了。指揮台上的地圖還攤著，上面畫滿了他們的據點。',
      'The mast is down. The maps are still spread on the tables, every outpost of theirs drawn on them.',
    ],
    depot: [
      '一箱一箱的補給，現在是我們的了。街坊推著推車來幫忙搬。',
      'Crate after crate of supplies, ours now. Neighbours come with trolleys to help carry them.',
    ],
    radar: [
      '雷達停下來了。從這裡往外，天上的無人機又是瞎的了。',
      'The radar has stopped. From here outwards the drones in the sky are blind again.',
    ],
  };
  reclaimTitle(
    getLanguage() === 'en' ? `★ ${D.name[1].replace(/^the /, 'The ')} has fallen` : `★ ${D.name[0]} 拿回來了`,
    tr(L[P.kind][0], L[P.kind][1]),
  );
  AU.firecrackers();
  AU.temple(30);
  // the marker on the map: taken back
  const n = gmap?.notes.find(q => q.id === 'pst_' + P.id);
  const done = tr(D.short[0].replace(/(關押所|指揮所|補給倉庫|觀測站)$/, '') + '（已奪回）', 'Taken back');
  if (n && gmap) {
    n.k = 'safe';
    n.t = done;
    gmap.dirty = true;
    gmap.save();
  } else gmap?.intel('pst_' + P.id, P.O[0], P.O[1], 'safe', done);
  surv.karma += 2;
  surv.group.forEach(g => !g.dead && (g.mood = Math.min(100, g.mood + 10)));
  const radioWho = tr('📻 自由之聲（加密頻道）', '📻 Voice of Freedom (encrypted channel)');
  if (P.kind === 'camp') {
    // two of them make for your shelter; one stays with you, if there is room (on the spot)
    const come = SV.domeSurvivors().filter(g => !surv.group.some(o => o.id === g.id));
    surv.group.push(...come);
    let joined: MatePick | null = null;
    if (near && mates.length < mateMax(MOBILE)) {
      const me: MatePick = { r: ROLE.id, g: player.gender === 'f' ? 'f' : 'm' };
      const pick = (
        [
          { r: 'nurse', g: 'f' },
          { r: 'nurse', g: 'm' },
          { r: 'student', g: 'f' },
          { r: 'courier', g: 'm' },
          { r: 'office', g: 'f' },
        ] as MatePick[]
      ).find(q => !(q.r === me.r && q.g === me.g) && !mates.some(m => m.pick.r === q.r && m.pick.g === q.g));
      if (pick) {
        const P0: V2 = [player.pos.x, player.pos.z];
        const m = makeMate(pick, mates.length);
        const q = mateSpot(P0, mates.length, [P0, ...mates.map(o => [o.pos.x, o.pos.z] as V2)]);
        m.pos.set(q[0], 0, q[1]);
        m.yaw = Math.atan2(P0[0] - q[0], P0[1] - q[1]);
        mates.push(m);
        plaOthers.push(m.mark);
        matesSettle();
        matesStart(true);
        joined = pick;
      }
    }
    const names = come.map(g => SV.survivorName(g)).join(tr('和', ' and '));
    log(
      getLanguage() === 'en'
        ? `🏠 ${names || 'Two of them'} will make their way to your shelter.` +
            (joined ? ` ${mateName(joined)} (${roleById(joined.r).name}) stays with you: “I can still fight.”` : '')
        : `🏠 ${names || '兩個人'}要去你的避難所落腳。` +
            (joined ? `${mateName(joined)}（${roleById(joined.r).name}）留下來跟著你：「我還能打。」` : ''),
      '#ffd27a',
    );
    phone(
      radioWho,
      tr(
        '大巨蛋的人出來了。謝謝你——他們會把消息傳出去。',
        'The people in the Dome are out. Thank you. They will spread the word.',
      ),
    );
  } else if (P.kind === 'command') {
    // their maps: every outpost still held within 2 km goes on yours
    let n = 0;
    const T = district.ix!.T;
    for (let i = 0; i < SECTORS.length; i++) {
      if (!outerSector(i) || liberated.has(i)) continue;
      const k = garrisonKey(i);
      if (!k) continue;
      const [tx, tz] = k.split('_').map(Number);
      const x = (tx + 0.5) * T,
        z = (tz + 0.5) * T;
      if (Math.hypot(x - P.O[0], z - P.O[1]) > 2000) continue;
      gmap?.revealRect(x - 80, z - 80, x + 80, z + 80);
      gmap?.intel('pst_op_' + i, x, z, 'out', getLanguage() === 'en' ? SECTOR_LABEL(i) : SECTOR_LABEL(i) + '據點');
      n++;
    }
    log(
      getLanguage() === 'en'
        ? `🗺 Their maps show ${n} outposts nearby. They are on your map now.`
        : `🗺 他們的地圖上畫著附近 ${n} 個據點，都抄到你的地圖上了。`,
      '#ffd27a',
    );
  } else if (P.kind === 'depot') {
    surv.stash.rice = (surv.stash.rice || 0) + 8;
    surv.stash.water = (surv.stash.water || 0) + 8;
    log(
      tr(
        '🍚 街坊把倉庫裡的米和水推回避難所：米×8、水×8。箱子裡的東西還在，自己去拿。',
        '🍚 Neighbours wheel rice and water from the depot to the shelter: rice ×8, water ×8. The crates are still there for you.',
      ),
      '#ffd27a',
    );
  } else {
    log(
      tr(
        '📡 101 一帶 1.2 公里內，偵察無人機不會再發現你。',
        '📡 Within 1.2 km of 101, recon drones will no longer pick you out.',
      ),
      '#ffd27a',
    );
  }
}
// ---------- save (localStorage I/O lives in systems/save.ts; keys and JSON stay defendtaipei-save-v1 + dt.tiles) ----------
// ---------- story: utilities timeline (有電有水 → 斷電 → 斷水) ----------
const UT = { power: true, water: true, ev: {} as Record<string, 1> };
// v24.42.1 the timeline (times in src/story/events/timeline.ts, events in act2.ts / act3.ts) plays its effects
// through the bus; they are applied here, synchronously, as the old inline fx did
on('utility', e => {
  if (e.utility === 'power') UT.power = false;
  else UT.water = false;
});
on('airdrop', () => airdrop());
on('slowdown', e => slowDown(e.reason));
let evac: ReturnType<typeof buildEvacZone> | null = null;
const evacOpen = () => !UT.ev.ex && gameMin >= EV0 && gameMin < EV1;
function doEvac(mode: 'heli' | 'boat' = 'heli') {
  if (cine.on) return;
  if (mode === 'heli') UT.ev.ex = 1;
  // v24.47 kept in the endings list; its narration is quoted on the screen after the cinematic
  const endId = mode === 'boat' ? EVAC_BOAT_ID : EVAC_HELI_ID;
  endingReached(endId);
  const endText = loadStory().events.find(e => e.id === endId)?.text ?? '';
  // v24.42 whoever is with the player (on their feet, within 10 m, or riding) gets aboard; the rest stay in Wanhua
  // (one who is down within reach is carried aboard)
  const aboard = mates.filter(
    m =>
      m.st !== 2 &&
      (m.car ||
        (spaceOf(m.pos.x, m.pos.z) === spaceOf(player.pos.x, player.pos.z) &&
          Math.hypot(m.pos.x - player.pos.x, m.pos.z - player.pos.z) < 10)),
  );
  const stay = mates.filter(m => m.st !== 2 && !aboard.includes(m));
  const who = (l: Mate[]) => l.map(mateName2).join(getLanguage() === 'en' ? ', ' : '、');
  const withRow = !mates.length
    ? ''
    : getLanguage() === 'en'
      ? `<tr><td>With you</td><td>${aboard.length ? who(aboard) : 'Nobody'}${stay.length ? ` (stayed behind: ${who(stay)})` : ''}</td></tr>`
      : `<tr><td>同行的人</td><td>${aboard.length ? who(aboard) : '沒有人'}${stay.length ? `（留在萬華：${who(stay)}）` : ''}</td></tr>`;
  save();
  closePanel();
  setSpeed(1);
  started = false;
  const items = Object.values(player.inv).reduce((a, b) => a + b, 0);
  const day = Math.floor(gameMin / 1440) + 1;
  const hh2 =
    String(Math.floor((gameMin % 1440) / 60)).padStart(2, '0') +
    ':' +
    String(Math.floor(gameMin % 60)).padStart(2, '0');
  playEvac(renderer, mode, () => {
    const d = document.createElement('div');
    d.id = 'evacend';
    d.innerHTML =
      getLanguage() === 'en'
        ? `<h1>You have reached safety aboard USS Gerald R. Ford (CVN-78)</h1><h2>An alternate ending: you survived and carried Wanhua's story to the world. (Evacuation route: ${mode === 'boat' ? 'Boat · Out to sea via the Tamsui River' : 'Helicopter · Riverside extraction zone'})</h2><p class="survend">${endText}</p><table><tr><td>Evacuation route</td><td>${mode === 'boat' ? '🚤 Boat (contact pickup)' : '🚁 Helicopter'}</td></tr><tr><td>Days survived</td><td>${day} days (Day ${day}, ${hh2})</td></tr><tr><td>Districts reclaimed</td><td>${libN()} / ${NSEC}</td></tr><tr><td>Occupation troops defeated</td><td>${player.kills}</td></tr><tr><td>Items carried</td><td>${items} items</td></tr>${withRow}</table>${endingsLine()}<div><button id=evcont>Stay in Wanhua (the road to liberation)</button><button id=evnew>New game</button></div><p style="font-size:12px;color:#678;margin-top:18px">A work of fiction · Ships and helicopters use generic low-poly models</p>`
        : `<h1>您已成功撤離至 福特號航空母艦（USS Gerald R. Ford, CVN-78）</h1><h2>另一個結局：你活了下來，把萬華的故事帶出去。（撤離路線：${mode === 'boat' ? '小艇・淡水河出海' : '直升機・河濱撤離區'}）</h2><p class="survend">${endText}</p><table><tr><td>撤離路線</td><td>${mode === 'boat' ? '🚤 小艇（聯絡人接應）' : '🚁 直升機'}</td></tr><tr><td>存活天數</td><td>${day} 天（第 ${day} 天 ${hh2}）</td></tr><tr><td>奪回街區</td><td>${libN()} / ${NSEC}</td></tr><tr><td>擊倒佔領軍</td><td>${player.kills}</td></tr><tr><td>攜帶物品</td><td>${items} 件</td></tr>${withRow}</table>${endingsLine()}<div><button id=evcont>繼續留在萬華（奪回之路）</button><button id=evnew>新遊戲</button></div><p style="font-size:12px;color:#678;margin-top:18px">虛構作品・艦艇與直升機為通用低多邊形模型</p>`;
    document.body.appendChild(d);
    $('evcont').onclick = () => {
      d.remove();
      started = true;
      log(tr('你決定留下來，繼續奪回萬華。', 'You choose to stay and keep fighting to reclaim Wanhua.'), '#ffd27a');
    };
    $('evnew').onclick = () => {
      clearSave();
      location.reload();
    };
  });
}
// v23.1 radio log (saved) — every 📻 broadcast with its in-game time
let radioLog: [m: number, who: string, msg: string][] = [];
function radioLogHtml() {
  if (!radioLog.length)
    return tr('<p class="mnote">還沒有收到任何廣播。</p>', '<p class="mnote">No broadcasts received yet.</p>');
  const t = (m: number) =>
    getLanguage() === 'en'
      ? `Day ${Math.floor(m / 1440) + 1} ${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
      : `第 ${Math.floor(m / 1440) + 1} 天 ${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const esc = (x: string) => x.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
  return `<div class="rlog">${radioLog
    .slice()
    .reverse()
    .map(([m, w, x]) => `<div class="rl"><i>${t(m)}</i><b>${esc(w)}</b><p>${esc(x)}</p></div>`)
    .join('')}</div>`;
}
function phoneTimer(el: HTMLElement, ms: number) {
  clearTimeout((phone as any).t);
  (phone as any).t = setTimeout(() => el.classList.remove('on', 'exp'), ms);
}
function phone(who: string, msg: string) {
  const el = $('phone');
  if (who.startsWith('📻')) {
    radioLog.push([Math.floor(gameMin), who, msg]);
    if (radioLog.length > 200) radioLog.shift();
    BC.broadcast(who, msg);
  }
  el.classList.remove('exp');
  if (!(el as any).tap) {
    (el as any).tap = 1;
    // tap / click: expand to the full text, again to collapse (never reaches the joystick / fire handlers)
    for (const ev of ['pointerdown', 'touchstart', 'mousedown']) el.addEventListener(ev, e => e.stopPropagation());
    el.addEventListener('click', e => {
      e.stopPropagation();
      const x = el.classList.toggle('exp');
      phoneTimer(el, x ? 30000 : 4000);
    });
  }
  el.innerHTML = `<b>${who}</b><div class="pm">${msg}</div>`;
  if (document.body.classList.contains('portrait')) {
    // v23.0.1: portrait radio card directly under the status panel, same width
    const r = $('stats').getBoundingClientRect();
    el.style.left = r.left + 'px';
    el.style.top = r.bottom + 6 + 'px';
    el.style.width = r.width + 'px';
  } else el.style.left = el.style.top = el.style.width = '';
  el.classList.add('on');
  phoneTimer(el, 9000);
  log(`${who}：${msg}`, '#9fd0ff', 'radio');
}
// Explicit developer-only event trigger (`?storydebug=1`): fires any story event by hand, with its own record.
const STORY_DEBUG = new URLSearchParams(location.search).get('storydebug') === '1';
let storySaved: unknown;
let storyRunner = createStoryRunner();
// v24.47 act 1 and the endings play AM765 scripts in every game now, not only with the debug flag
on('broadcast', e => {
  if (started && !dead) phone(e.station, e.text);
});
// ---------- v24.47 the four acts: title cards, act 1 in the prologue, act 4 after the evacuation window ----------
const ACT_NUM: [string, string][] = [
  ['第一幕', 'Act One'],
  ['第二幕', 'Act Two'],
  ['第三幕', 'Act Three'],
  ['第四幕', 'Act Four'],
];
/** cards waiting to be shown (one at a time; anything but act 1's waits for the prologue to end) */
const actQ: number[] = [];
/** the title card of an act, once per game (`ut.ev.act_<n>` in the save) */
function actCard(n: number) {
  const k = 'act_' + n;
  if (UT.ev[k]) return;
  UT.ev[k] = 1;
  actQ.push(n);
}
/** the card on screen and how long it has been up, in seconds counted per drawn frame, at most 0.25 s a frame: right
 *  after a game starts a busy page may draw only a few frames a second, and a card timed by the clock faded out before
 *  it had faded in (act 1's, in the prologue) */
let actUp: { el: HTMLElement; t: number; last: number } | null = null;
/** every frame, cinematics and the title screen included: a card holds still while the game is paused, and goes when a
 *  cinematic starts or the game ends */
function actCardsTick() {
  const now = performance.now();
  if (actUp) {
    const u = actUp;
    if (!paused) u.t += Math.min(0.25, (now - u.last) / 1000);
    u.last = now;
    u.el.style.opacity = String(u.t < 1.4 ? u.t / 1.4 : u.t < 5.6 ? 1 : Math.max(0, (7.2 - u.t) / 1.6));
    if (u.t >= 7.2 || !started || dead || cine.on || rocCine) {
      u.el.remove();
      actUp = null;
    }
    return;
  }
  if (!started || dead || paused) return;
  if (!actQ.length || (PRO.on && actQ[0] !== 1) || cine.on) return;
  if (document.getElementById('reclaim-title')) return;
  const n = actQ.shift()!;
  const a = STORY_ACTS.find(q => q.act === n);
  if (!a) return;
  const num = getLanguage() === 'en' ? ACT_NUM[n - 1][1] : ACT_NUM[n - 1][0];
  const el = document.createElement('div');
  el.id = 'act-card';
  el.dataset.act = String(n);
  el.style.cssText =
    'position:fixed;left:0;right:0;top:30%;text-align:center;pointer-events:none;z-index:31;' +
    'opacity:0;text-shadow:0 2px 12px #000,0 0 3px #000;padding:0 16px';
  const h = (t: string, css: string) => {
    const d = document.createElement('div');
    d.textContent = t;
    d.style.cssText = css;
    el.appendChild(d);
  };
  h(num, 'font:600 clamp(13px,1.8vw,17px) sans-serif;letter-spacing:.45em;color:#cfd8e3');
  h(a.title, 'font:bold clamp(34px,7vw,64px) serif;letter-spacing:.25em;color:#fff;margin:6px 0 8px');
  h(a.line, 'font:clamp(14px,2.2vw,19px) sans-serif;color:#e8e2d0');
  document.body.appendChild(el);
  actUp = { el, t: 0, last: now };
  log(`— ${num}　${a.title} —`, '#cfd8e3');
}
/** play one story event: mark it in the save; if it is fresh, show it (phone card, or narration in the log) and run
 *  its effects. A stale one (a save from before it existed, a jump in time) is only marked. */
function playStory(ev: StoryEvent, fresh = true) {
  UT.ev[ev.id] = 1;
  storyTrace.push((fresh ? '' : '~') + ev.id);
  if (!fresh) return;
  if (ev.who) phone(ev.who, ev.text);
  else log(ev.text, '#cfd8e3');
  playStoryEffects(ev);
}
/** v24.47 for the checks: the story events played in this page (`~` = only marked) and the sirens, in order */
const storyTrace: string[] = [];
on('alert', e => {
  storyTrace.push('alert:' + (e?.kind ?? 'alert'));
  if (storyTrace.length > 200) storyTrace.shift();
});
/** v24.47 set when a save is loaded: the first story check then marks act-4 events that are already due without
 *  playing them (a save from before v24.47 would otherwise get them all at once) */
let storyQuiet = false;
const postsBack = () => posts.filter(postTaken).length;
const progressReached = (w: StoryProgress) =>
  (w.sectors === undefined || libN() >= w.sectors) && (w.posts === undefined || postsBack() >= w.posts);
// ---------- v24.47 the endings reached, kept across games (a save is deleted at death and at a new game) ----------
const ENDINGS_KEY = 'defendtaipei-endings-v1';
type EndingRec = Record<string, { n: number; day: number }>;
function readEndings(): EndingRec {
  try {
    const o = JSON.parse(localStorage.getItem(ENDINGS_KEY) || '{}');
    return o && typeof o === 'object' ? o : {};
  } catch {
    return {};
  }
}
function endingReached(id: string) {
  const day = Math.floor(gameMin / 1440) + 1;
  const r = readEndings();
  const was = r[id];
  r[id] = { n: (was?.n || 0) + 1, day: was ? Math.min(was.day, day) : day };
  try {
    localStorage.setItem(ENDINGS_KEY, JSON.stringify(r));
  } catch {
    // storage full or blocked: the ending still plays
  }
  // its narration goes to the log (the cinematic covers the screen; the log is there when the player stays on)
  const ev = loadStory().events.find(e => e.id === id);
  if (ev && !ev.emits.length) log(ev.text, '#cfd8e3');
}
function endingsCount() {
  const r = readEndings();
  return ENDINGS.filter(e => r[e.id]).length;
}
const endingsLine = () =>
  `<p class="endn">${tr('已達成的結局', 'Endings reached')}：${endingsCount()} / ${ENDINGS.length}</p>`;
function endingsHtml() {
  const r = readEndings();
  return `<div class="endl">${ENDINGS.map(e => {
    const got = r[e.id];
    const when = got
      ? getLanguage() === 'en'
        ? `Reached on day ${got.day}${got.n > 1 ? ` (${got.n} times)` : ''}`
        : `第 ${got.day} 天達成${got.n > 1 ? `（${got.n} 次）` : ''}`
      : e.hint;
    return `<div class="endi${got ? ' got' : ''}" data-id="${e.id}"><b>${got ? '✓' : '🔒'} ${got ? e.name : '？？？'}</b><p>${when}</p></div>`;
  }).join('')}</div><p class="mnote">${tr('已達成', 'Reached')} ${endingsCount()} / ${ENDINGS.length}</p>`;
}
let spoilT = 0;
const PERISH = ['bento', 'rice', 'oden', 'soymilk', 'milktea', 'danbing', 'chicken', 'sausage', 'egg'];
function updateStory(gm: number) {
  // v24.42.1 the timeline is story data (acts 2 and 3, src/story/events); effects come back through the bus
  for (const e of STORY_TIMELINE)
    if (gameMin >= e.at && !UT.ev[e.id]) {
      UT.ev[e.id] = 1;
      playStoryEffects(e);
      if (gameMin - e.at < 120) {
        phone(e.who, e.text);
        actCard(e.act);
      } else UT.ev['act_' + e.act] = 1;
    }
  // v24.47 act 4: after the evacuation window by time, and whenever the player gets far enough
  for (const e of STORY_LATE) {
    if (UT.ev[e.id]) continue;
    if (e.at !== undefined ? gameMin < e.at : !progressReached(e.when!)) continue;
    const fresh = !storyQuiet && (e.at === undefined || gameMin - e.at < 120);
    playStory(e, fresh);
    // the timed ones open act four (day 9); a save from before v24.47 gets the card with its next fresh one
    if (fresh && e.at !== undefined) actCard(4);
  }
  storyQuiet = false;
  if (gameMin >= POWER_OFF) UT.power = false;
  if (gameMin >= WATER_OFF) UT.water = false;
  if (!UT.power) {
    spoilT += gm;
    if (spoilT > 6) {
      spoilT = 0;
      for (const c of conts)
        if (/冷藏|櫃台|攤/.test(c.label))
          for (const k of PERISH)
            if (c.items[k] && rnd() < 0.15) {
              c.items[k]--;
              if (!c.items[k]) delete c.items[k];
              c.items.rotten = (c.items.rotten || 0) + 1;
            }
    }
  }
}
function save() {
  if (!started || dead || NOSAVE) return;
  gmap?.save();
  for (const c of pailConts) {
    const q = (c as any).pail as Pail;
    q.items = c.items;
    q.rain = (c as any).rain || 0;
  }
  (surv as any).pails = pails;
  writeSave({
    r: ROLE.id,
    surv,
    g: player.gender,
    p: mapPos(), // v23.4 saved upstairs → resume at the foot of the stairs
    ov: 2, // v24.34 the metro is at METRO_Z (1: z = -20000; 2, v24.37: z = -26000)
    hp: player.hp,
    hu: player.hunger,
    th: player.thirst,
    fa: player.fatigue,
    bl: player.bleed,
    inv: player.inv,
    eq: player.equip,
    k: player.kills,
    t: gameMin,
    dl: DAYH,
    wx: WX,
    ex: UT.ev.ex || 0,
    inf: INF,
    ut: UT,
    conts: [
      ...conts.filter(c => !c.id.startsWith('pr')).map(c => [c.id, c.items, c.p]),
      // v23.4 furniture containers restored from the save but not built again yet: keep them (were dropped)
      ...[...savedF].filter(([id]) => !conts.some(c => c.id === id)).map(([id, items]) => [id, items, [0, 0]]),
    ],
    dead: sols.filter(s => s.state === 'dead').map(s => s.id),
    bar: doors.map((d, i) => (d.barricaded ? i : -1)).filter(i => i >= 0),
    radio: radioLog,
    story: STORY_DEBUG ? storyRunner.snapshot() : storySaved,
    m: matesSave(), // v24.40 (absent without teammates)
  });
}

// ---------- main loop ----------
let started = false,
  dead = false;
addEventListener('dt:before-language-change', event => {
  if (started && !dead && (MP || PRO.on)) {
    event.preventDefault();
    alert(
      tr(
        '請先結束開場或離開多人遊戲，再切換語言。',
        'Finish the prologue or leave multiplayer before changing language.',
      ),
    );
    return;
  }
  if (started && !dead && NOSAVE) {
    event.preventDefault();
    alert(
      tr(
        '目前無法安全存檔，請稍後再切換語言。',
        'Progress cannot be saved safely right now. Try changing language later.',
      ),
    );
    return;
  }
  if (started && !dead) {
    try {
      save();
      (event as CustomEvent).detail.resume = true;
    } catch {
      event.preventDefault();
      alert(tr('無法儲存進度，因此沒有切換語言。', 'Progress could not be saved, so the language was not changed.'));
    }
  }
});
const clock = new THREE.Clock();
let acc = 0,
  saveT = 0,
  streetT = 0;
function update(dt: number) {
  for (let i = fx.length - 1; i >= 0; i--) {
    fx[i].t -= dt;
    if (fx[i].t <= 0) {
      scene.remove(fx[i].o);
      fx.splice(i, 1);
    }
  }
  if (dead && player.rig) animate(player.rig, 'death', 0, dt);
  for (const s of sols) if (s.state === 'dead' && s.rig.deadT < 1) animate(s.rig, 'death', 0, dt);
  if (evac) evac.update(dt, evacOpen());
  if (metro.length && PS.src !== surv.pried) setPried(new Set((PS.src = surv.pried ||= [])));
  if (metro.length) {
    // v24.34 a game saved down in a station comes back down there: the interior is built on the way in from the
    // street, so a save loaded straight into it stood in the dark with the walls and nothing to see
    if (inMetro(player.pos.z)) {
      const i = stationHere();
      if (metro[i] && !metro[i].built) ensureInterior(scene, metro[i], i);
    }
    metroTick(performance.now() / 1000, gameMin, UT.power, player.pos.x, player.pos.z);
  }
  if (evac && evacOpen()) gmap?.intel('evac0', evac.pos[0], evac.pos[1], 'evac', tr('撤離點', 'Extraction point'));
  if (started) {
    gmap?.update();
    updatePrologue(dt);
  }
  pumpRoofs(...mapPos(), started ? 3 : 8);
  if (!started || dead || paused) return;
  updateInformant(dt);
  if (evac && evacOpen() && Math.hypot(player.pos.x - evac.pos[0], player.pos.z - evac.pos[1]) < 5) doEvac();
  if (speed > 1 && dangerNear()) slowDown(tr('佔領軍接近', 'Occupation troops approaching'));
  if (player.sleeping && dangerNear()) slowDown(tr('佔領軍接近', 'Occupation troops approaching'));
  if (player.hp < lastHp - 2) slowDown(tr('你受傷了', 'You are hurt'));
  lastHp = player.hp;
  const tscale = player.sleeping ? 20 : speed;
  gameMin += dt * tscale * MPS(); // day length chosen at new game (1h/2h/4h real per in-game day)
  const gm = (dt * tscale * MPS()) / 60; // game hours
  updateWeather(dt, gm);
  updateStory(gm);
  {
    // v22: every 06:00 the shelter's day is resolved
    const dn = Math.floor((gameMin - 360) / 1440);
    if (survDay < 0) survDay = dn;
    else if (dn > survDay) {
      survDay = dn;
      reclaimDawn();
      const out = SV.dayTick(surv, WX.amt > 0.2, {
        power: on => (UT.power = on),
        water: on => (UT.water = on),
      });
      out.forEach(t => log(t, '#fd9'));
      spoilCarried();
      rem?.dawn();
    }
  }
  player.hunger -= gm * 2.2;
  player.thirst -= gm * 3.2;
  player.fatigue += player.sleeping ? -gm * 14 * (ROLE.skills.rest ?? 1) : gm * 2.6;
  soakTick(dt, gm);
  if (player.sleeping && player.fatigue <= 0) {
    player.sleeping = false;
    log(tr('你醒了', 'You wake up'), '#aaf');
    renderSpeed();
  }
  if (player.sleeping && sols.some(s => s.state === 'combat')) {
    player.sleeping = false;
    log(tr('你被驚醒了！', 'You wake with a start!'), '#f66');
  }
  player.hunger = clamp(player.hunger, 0, 100);
  player.thirst = clamp(player.thirst, 0, 100);
  player.fatigue = clamp(player.fatigue, 0, 100);
  if (player.hunger <= 0 || player.thirst <= 0) player.hp -= gm * 8;
  if (player.bleed) player.hp -= dt * 0.6;
  player.hp = Math.min(100, player.hp + gm * regenRate());
  if (MP) syncServerVitals();
  else if (player.hp <= 0) return die();
  if (dead) return;
  vehicles.update(dt);
  if (armor && started && !PRO.hide) armor.update(dt);
  if (started) snpUpdate(dt);
  if (started) audioTick(dt);
  if (recon && started && !PRO.hide) recon.update(dt, performance.now() / 1000);
  if (roc && started && !PRO.hide) roc.update(dt);
  ROC.cd = Math.max(0, ROC.cd - dt);
  updateShells(dt);
  player.cd -= dt;
  meleeTick(dt);
  gunFxTick(dt);
  clutterTick(dt);
  // movement
  if (drive.cur) {
    const f = new THREE.Vector3(-1, 0, -1).normalize(),
      r = new THREE.Vector3(1, 0, -1).normalize();
    const mv = new THREE.Vector3();
    if (keys[K('up')]) mv.add(f);
    if (keys[K('down')]) mv.sub(f);
    if (keys[K('right')]) mv.add(r);
    if (keys[K('left')]) mv.sub(r);
    if (mv.lengthSq()) mv.normalize();
    const jm = Math.min(1, Math.hypot(joy.x, joy.y));
    if (jm > 0.12) mv.addScaledVector(f, -joy.y).addScaledVector(r, joy.x);
    drive.update(dt, mv, UT.power);
    const v = drive.cur;
    if (v?.gun) avControl(v, dt);
    if (v) {
      player.pos.set(v.pos.x, 0, v.pos.z);
      player.mesh.position.set(v.pos.x, v.s.seatY - 0.45, v.pos.z);
      player.mesh.rotation.y = v.hd;
      player.moving = 0;
      player.vel.set(0, 0, 0);
    }
  } else drive.update(dt, new THREE.Vector3(), UT.power);
  {
    const [mx, mz] = mapPos(); // v23.4 upstairs: keep streaming around the building
    roadT.update(mx, mz, dt);
    district.update(mx, mz);
    if (nav) {
      if (!nav.building && !offMap(mx, mz) && Math.hypot(mx - nav.cx, mz - nav.cz) > NAV_MOVE)
        nav.recenter(mx, mz, segs);
      nav.step(2);
    }
  }
  traffic.update(dt);
  if (drive.cur) {
    const v = drive.cur;
    const b = roadT.barrierAt(v.pos.x, v.pos.z, v.s.two ? 1.2 : 2.0);
    if (b) {
      if (Math.abs(v.v) > 6 && !v.s.two) {
        roadT.clear(b.key, b.id);
        v.v *= 0.5;
        v.eng = Math.max(0, v.eng - 0.08);
        noise(v.pos.x, v.pos.z, 30);
        log(tr('💥 撞開路障！引擎受損', '💥 Smashed through the roadblock! Engine damaged.'), '#fc8');
      } else {
        v.pos.x -= Math.sin(v.hd) * Math.sign(v.v) * 0.3;
        v.pos.z -= Math.cos(v.hd) * Math.sign(v.v) * 0.3;
        v.v = 0;
      }
    }
    const w = roadT.wreckNear(v.pos.x, v.pos.z, v.s.two ? 1.6 : 2.6);
    if (w && Math.abs(v.v) > 0.5) {
      v.pos.x -= Math.sin(v.hd) * Math.sign(v.v) * 0.4;
      v.pos.z -= Math.cos(v.hd) * Math.sign(v.v) * 0.4;
      if (Math.abs(v.v) > 8) {
        v.eng = Math.max(0, v.eng - 0.1);
        log(tr('💥 撞上廢棄車！', '💥 Crashed into an abandoned vehicle!'), '#fc8');
      }
      v.v = 0;
    }
  } else {
    const b = roadT.barrierAt(player.pos.x, player.pos.z, 1.1);
    if (b) {
      const dx = player.pos.x - b.x,
        dz = player.pos.z - b.z,
        L = Math.hypot(dx, dz) || 1;
      player.pos.x = b.x + (dx / L) * 1.1;
      player.pos.z = b.z + (dz / L) * 1.1;
    }
    const w = roadT.wreckNear(player.pos.x, player.pos.z, 1.4);
    if (w) {
      const dx = player.pos.x - w.x,
        dz = player.pos.z - w.z,
        L = Math.hypot(dx, dz) || 1;
      player.pos.x = w.x + (dx / L) * 1.4;
      player.pos.z = w.z + (dz / L) * 1.4;
    }
  }
  if (!player.sleeping && !fpv?.active && !drive.cur) {
    const f = new THREE.Vector3(-1, 0, -1).normalize(),
      r = new THREE.Vector3(1, 0, -1).normalize();
    const mv = new THREE.Vector3();
    if (keys[K('up')]) mv.add(f);
    if (keys[K('down')]) mv.sub(f);
    if (keys[K('right')]) mv.add(r);
    if (keys[K('left')]) mv.sub(r);
    if (AUTO.i < AUTO.path.length) {
      let w = AUTO.path[AUTO.i];
      while (Math.hypot(w[0] - player.pos.x, w[1] - player.pos.z) < 0.3 && ++AUTO.i < AUTO.path.length)
        w = AUTO.path[AUTO.i];
      if (AUTO.i < AUTO.path.length) mv.set(w[0] - player.pos.x, 0, w[1] - player.pos.z).normalize();
    }
    const jm = Math.min(1, Math.hypot(joy.x, joy.y));
    if (jm > 0.12) {
      mv.addScaledVector(f, -joy.y).addScaledVector(r, joy.x);
    }
    if (MB.retreat > 0) {
      MB.retreat -= dt;
      const e = nearestFoe(30);
      if (e && jm < 0.12) mv.add(new THREE.Vector3(player.pos.x - e.pos.x, 0, player.pos.z - e.pos.z).normalize());
    }
    const running =
      (keys[K('sprint')] ||
        (/^Shift/.test(K('sprint')) && (keys.ShiftLeft || keys.ShiftRight)) ||
        jm > 0.93 ||
        MB.retreat > 0) &&
      !player.sneak &&
      player.fatigue < 95;
    let sp = player.cover ? 1.4 : player.sneak ? 1.6 : running ? 6 : 3.4;
    if (player.cover && Math.hypot(player.pos.x - player.cover.x, player.pos.z - player.cover.z) > 1.8) {
      player.cover = null;
      updateCoverUI();
    }
    if (jm > 0.12 && !running) sp *= Math.max(0.3, Math.min(1, (jm - 0.12) / 0.7));
    if (player.fatigue > 80) sp *= 0.7;
    if (weight() > 12 * (ROLE.skills.carry ?? 1)) sp *= 0.8;
    // momentum: accelerate / decelerate toward desired velocity
    const want3 = mv.lengthSq() > 0 ? mv.clone().normalize().multiplyScalar(sp) : new THREE.Vector3();
    if (player.vaultT > 0) {
      player.vaultT -= dt;
      const q = 1 - player.vaultT / 0.55;
      player.pos.lerpVectors(player.vFrom, player.vTo, q < 0 ? 0 : q > 1 ? 1 : q * q * (3 - 2 * q));
      want3.set(0, 0, 0);
      player.vel.set(0, 0, 0);
    } else if (player.stun > 0) {
      player.stun -= dt;
      want3.multiplyScalar(0.25);
    }
    const accRate = want3.lengthSq() > player.vel.lengthSq() ? 9 : 7;
    player.vel.lerp(want3, Math.min(1, dt * accRate));
    if (player.vel.lengthSq() > 0.0004 && player.vaultT <= 0) {
      player.pos.addScaledVector(player.vel, dt);
      if (roofB) {
        // v22.5 on a rooftop: stay inside the parapet
        if (!pip([player.pos.x, player.pos.z], roofB.pts)) player.pos.addScaledVector(player.vel, -dt);
      } else {
        collide(player.pos, 0.35);
        collideDoors(player.pos);
      }
    }
    if (mv.lengthSq() > 0 && player.vaultT <= 0) {
      if (running) {
        player.fatigue += dt * 0.25;
        acc += dt;
        if (acc > 0.5) {
          acc = 0;
          noise(player.pos.x, player.pos.z, 11);
        }
      } else if (!player.sneak) {
        acc += dt;
        if (acc > 1) {
          acc = 0;
          noise(player.pos.x, player.pos.z, 3.5);
        }
      }
    }
    ray.setFromCamera(mouse, camera);
    ray.ray.intersectPlane(plane, aimPt);
    if (MB.fire) {
      const e = nearestFoe(25);
      if (e) aimPt.set(e.pos.x, 0, e.pos.z);
      else
        aimPt.set(
          player.pos.x + Math.sin(player.mesh.rotation.y) * 5,
          0,
          player.pos.z + Math.cos(player.mesh.rotation.y) * 5,
        );
    }
    const eqk0 = player.equip ? ITEMS[player.equip].kind : '';
    const faceMove = player.vel.length() > 0.5 && (running || eqk0 !== 'gun') && !clicking;
    const want = faceMove
      ? Math.atan2(player.vel.x, player.vel.z)
      : Math.atan2(aimPt.x - player.pos.x, aimPt.z - player.pos.z);
    let dr = Math.atan2(Math.sin(want - player.mesh.rotation.y), Math.cos(want - player.mesh.rotation.y));
    player.mesh.rotation.y += dr * Math.min(1, dt * (faceMove ? 9 : 12));
    if ((clicking || MB.fire) && !panelOpen && !scope.on) playerAttack();
    player.moving = player.vel.length();
    const eqk = player.equip ? ITEMS[player.equip].kind : '';
    player.anim =
      panelOpen && curCont
        ? 'loot'
        : player.cover?.low && player.cd <= 0.05
          ? 'sneak'
          : eqk === 'gun' && !running
            ? 'aim'
            : player.sneak
              ? 'sneak'
              : running && player.moving > 3.5
                ? 'run'
                : player.moving > 0.15
                  ? 'walk'
                  : 'idle';
  } else player.anim = 'sleep';
  setWeapon(player.rig, player.equip);
  setLodFocus(player.pos);
  animate(player.rig, player.anim, player.moving, dt);
  umbrellaTick();
  if (!drive.cur) {
    player.mesh.position.copy(player.pos);
    player.mesh.position.y += roofB ? roofB.h : walkH(player.pos.x, player.pos.z); // v21.4 stand on the raised walk (v22.5 or a roof)
  }
  updateMates(dt, gm); // v24.40 the teammates move once the player has (before the soldiers look round)
  // v21.2 shader cutaway around the camera→player line (see occlusion.ts); camera itself unchanged
  OCC.r.value = upIn() || indoorAt(player.pos.x, player.pos.z) ? 3 : 6; // v24.16 outdoors: see the street behind the block
  const aloft = flyingNow(); // v24.24 the city from above: nothing is cut away, nothing counts as being inside
  updateOcclusion(player.pos.x, player.pos.y, player.pos.z, !aloft);
  // v23.3 inside an enterable district building: cut its upper floors and roof away (core blocks lower their walls)
  setBuildingCut(
    up
      ? up.roof
        ? roofShed() // v24.32 inside a tin house on the roof: its roof comes off like any other room's
        : up.room.box
      : inMetro(player.pos.z) || roofB || aloft
        ? null
        : (district.enterAt(player.pos.x, player.pos.z) ??
          district.landmarkCut(player.pos.x, player.pos.z) ??
          huaxi?.cut(player.pos.x, player.pos.z) ??
          market?.cut(player.pos.x, player.pos.z) ??
          null),
  );
  // buildings cutaway
  // v24.30 upstairs the world is drawn in place under the floor: these rules then work from where the floor really is,
  // the building itself keeps its real walls up to the floor (the cut takes what is above), and only what stands
  // taller than the floor between it and the camera goes see-through
  const upReal = up && REAL_UP ? up : null;
  const bx = upReal ? player.pos.x - upReal.off[0] : player.pos.x,
    bz = upReal ? player.pos.z - upReal.off[1] : player.pos.z;
  const inside = aloft ? null : upReal ? (upReal.dist ? null : (upReal.b as Bld)) : bldAt(player.pos.x, player.pos.z);
  for (const b of blds) {
    const dx = b.c[0] - bx,
      dz = b.c[1] - bz;
    const near = Math.abs(dx) < 40 && Math.abs(dz) < 40;
    const front =
      !aloft && near && dx + dz > -4 && dx + dz < 30 && Math.abs(dx - dz) < 22 && b.h > 4 + (upReal ? upReal.fy : 0);
    const mi = (b as any).mi;
    const own = !!upReal && b === inside;
    b.walls.material = !own && (front || b === inside) ? wallMatsT[mi] : wallMats[mi];
    b.roof.visible = (b !== inside || !!upReal?.roof) && !front;
    b.walls.scale.y = b === inside && !own ? 0.12 : 1;
    if (b.innerWalls) b.innerWalls.visible = b === inside && !own;
  }
  for (const m of wallMats) m.userData.cut = !!upReal;
  // soldiers
  const night = isNight();
  // v24.32 upstairs the soldiers deal with where the player really is: over their heads, at a window or a parapet
  const pp0: V2 = upReal ? [bx, bz] : [player.pos.x, player.pos.z];
  // v24.39 and with whom: the player first, then anyone else on the list
  const marks = plaMarks(pp0, !!inside);
  upFireT = Math.max(0, upFireT - dt);
  assignSquads(night);
  updateGrenades(dt, night);
  for (const s of sols) {
    if (s.state === 'dead') continue;
    if (PRO.hide) {
      s.mesh.visible = false;
      s.cone.visible = false;
      continue;
    }
    const active = solActive(s, night);
    s.mesh.visible = active;
    s.cone.visible = active;
    if (!active) continue;
    const dist0 = upReal
      ? Math.hypot(pp0[0] - s.pos.x, pp0[1] - s.pos.z, upReal.fy)
      : Math.hypot(pp0[0] - s.pos.x, pp0[1] - s.pos.z);
    // dormant far away from the player (v24.30 upstairs: far from the building, so the street below keeps moving)
    if ((upReal ? Math.hypot(up!.anchor[0] - s.pos.x, up!.anchor[1] - s.pos.z) : dist0) > 120) continue;
    // vision: whom it sees (plaWatch), how far, how well
    const V = plaWatch(s, marks, dist0, night, upReal);
    const m = V.m,
      pp = m.p,
      mUp = m.me ? upReal : null,
      dist = V.dist,
      range = V.range,
      sees = V.sees;
    const dx = pp[0] - s.pos.x,
      dz = pp[1] - s.pos.z;
    if (sees && marks.length > 1) s.foe = m.id;
    if (sees) {
      s.alert += dt * (1.6 - dist / range) * 1.6;
      if (s.state !== 'combat') {
        s.state = 'investigate';
        s.target = pp.slice() as V2;
        s.timer = 15;
      }
    } else s.alert = Math.max(0, s.alert - dt * 0.15);
    if (s.alert >= 1 && s.state !== 'combat') {
      s.state = 'combat';
      if (m.me) log(tr('你被佔領軍發現了！', 'Occupation troops spotted you!'), '#f66');
      else m.spotted?.(s);
      noise(s.pos.x, s.pos.z, 25);
      radio(pp, s);
    }
    if (sees && s.state === 'combat') s.lastSeen = pp.slice() as V2;
    let goal: V2 | null = null,
      sp = night ? 1.6 : 2.0;
    if (s.state === 'patrol') {
      goal = s.route[s.wi] ?? s.route[0]; // (a route of one point leaves wi past its end)
      if (Math.hypot(goal[0] - s.pos.x, goal[1] - s.pos.z) < 1) {
        s.wi += 1;
        if (s.wi >= s.route.length) {
          s.route.reverse();
          s.wi = 1;
        }
        goal = s.route[s.wi] || s.route[0];
      }
    } else if (s.state === 'investigate') {
      goal = s.target!;
      sp = 2.6;
      s.timer -= dt;
      if (s.timer <= 0 || Math.hypot(goal[0] - s.pos.x, goal[1] - s.pos.z) < 1) {
        if (s.timer <= 0) {
          s.state = 'patrol';
          s.alert = 0;
        } else if (s.search && s.search.length) {
          s.target = s.search.shift()!;
          s.timer = 8;
        } else {
          s.timer = Math.min(s.timer, 4);
          goal = null;
          s.dir += dt;
        }
      }
    } else if (s.state === 'combat') {
      s.cd -= dt;
      if (sees && dist < (mUp ? 60 : 24)) {
        goal = dist > 8 && !mUp ? pp : null; // (nobody runs at a wall to shoot up it)
        s.dir = Math.atan2(dz, dx);
        // v21.4 enemies use cover: run to the nearest cover between them and you, then crouch / peek and fire
        s.covT = (s.covT || 0) - dt;
        if (s.covT <= 0) {
          s.covT = 5 + rnd() * 3;
          s.cov = solCover(s, pp);
        }
        let atCov = false;
        // v22.11 flankers work round the side, suppressor holds cover (wounded retreat: below)
        if (s.flankT !== undefined) s.flankT -= dt;
        const flanking = (s.role === 'flankL' || s.role === 'flankR') && (s.flankT ?? 0) > 0 && dist > 4;
        if (s.cov && !flanking) {
          const cd2 = Math.hypot(s.cov[0] - s.pos.x, s.cov[1] - s.pos.z);
          if (cd2 > 0.5) {
            goal = s.cov;
            sp = 3.2;
          } else {
            goal = null;
            atCov = true;
          }
        }
        if (flanking) {
          const fp = SQ.flankPoint([s.pos.x, s.pos.z], pp, s.role === 'flankL' ? 1 : -1);
          if (!bldAt(fp[0], fp[1]) && Math.hypot(fp[0] - s.pos.x, fp[1] - s.pos.z) > 1.2) {
            goal = fp;
            sp = 3.4;
          } else s.flankT = 0;
        }
        s.peekT = (s.peekT || 0) + dt;
        s.crouch = atCov && !SQ.peekUp(s.peekT, s.slot || 0);
        // v22.10 point-blank: rifle-butt strike with a readable wind-up instead of firing
        s.mCd = (s.mCd || 0) - dt;
        if (s.mHit !== undefined) {
          s.mHit -= dt;
          if (s.mHit <= 0) {
            s.mHit = undefined;
            const tx = m.me ? player.pos.x : pp[0],
              tz = m.me ? player.pos.z : pp[1];
            const f = Math.cos(s.dir) * (tx - s.pos.x) + Math.sin(s.dir) * (tz - s.pos.z);
            if (!m.me) {
              // v24.39 someone else at arm's length
              if (dist < 1.9 && f > 0.2 && m.alive()) {
                hitStop(s.rig, 0.06);
                AU.meleeHit(dist0, true);
                m.hurt(15, s, true);
              } else AU.swish(dist0, true);
            } else if (dist < 1.9 && f > 0.2 && !dead && !player.sleeping) {
              hitStop(s.rig, 0.06);
              AU.meleeHit(0, true);
              player.rig.hurtT = 0.35;
              player.rig.hurtSide = rnd() < 0.5 ? -1 : 1;
              player.stun = 0.45;
              player.hp -= 12 + rnd() * 6;
              const kb = player.pos.clone();
              kb.x += ((player.pos.x - s.pos.x) / Math.max(0.3, dist)) * 0.6;
              kb.z += ((player.pos.z - s.pos.z) / Math.max(0.3, dist)) * 0.6;
              if (placeAt(kb.x, kb.z) === placeAt(player.pos.x, player.pos.z)) {
                collide(kb, 0.35);
                player.pos.copy(kb);
              }
              blastFx.kick(0.6, 0.05);
              log(tr('你被槍托擊中！', 'You were hit with a rifle butt!'), '#f66');
              flashRed();
            } else AU.swish(dist, true);
          }
        } else if (dist < 1.6 && sees && s.mCd <= 0 && !(s.stun! > 0)) {
          startMelee(s.rig, 0.62, 3);
          s.mHit = 0.62 * 0.44;
          s.mCd = 1.5 + rnd() * 0.4;
          s.cd = Math.max(s.cd, 0.8);
          s.crouch = false;
        }
        if (
          s.mHit === undefined &&
          !(s.retreatT! > 0) &&
          s.cd <= 0 &&
          !(s.stun! > 0) &&
          !s.crouch &&
          (!s.cov || atCov || dist < 8)
        ) {
          gunFx(s.rig, false);
          s.cd = (1.1 + rnd() * 0.6) * (s.role === 'suppress' ? 0.6 : flanking ? 1.6 : 1);
          // (heard where the player is)
          AU.gunshot('rifle', m.me ? dist : dist0, !!bldAt(s.pos.x, s.pos.z) || indoorAt(player.pos.x, player.pos.z));
          noise(s.pos.x, s.pos.z, 40);
          // v21.4 ray against walls / cover first, then the hit roll (lower vs a covered target)
          const clear = mUp
            ? upLos(s.pos.x, s.pos.z, 1.4)
              ? 1
              : 0
            : shotRay([s.pos.x, s.pos.z], pp, 1.4, m.aimH(), 1.0);
          const hitP =
            Math.max(0.08, 0.55 - dist / 60) *
            (mUp ? 0.55 : 1) * // up at a window: a head and shoulders
            (m.sneak ? 0.7 : 1) *
            (night ? 0.7 : 1) *
            (m.cover ? 0.5 : 1) *
            (s.role === 'suppress' ? 0.6 : 1); // suppressive fire: more rounds, fewer hits
          const hitIt = clear >= 1 && rnd() < hitP;
          const at = m.me ? player.pos : new THREE.Vector3(pp[0], 0, pp[1]);
          const miss =
            clear < 1
              ? new THREE.Vector3(s.pos.x + (pp[0] - s.pos.x) * clear, 0, s.pos.z + (pp[1] - s.pos.z) * clear)
              : new THREE.Vector3(at.x + (rnd() - 0.5) * 3, 0, at.z + (rnd() - 0.5) * 3);
          if (mUp)
            tracer3(
              new THREE.Vector3(s.pos.x, 1.3, s.pos.z),
              hitIt
                ? new THREE.Vector3(bx, mUp.fy + 1.3, bz)
                : new THREE.Vector3(bx + (rnd() - 0.5) * 2.4, mUp.fy + 0.6 + rnd() * 2, bz + (rnd() - 0.5) * 2.4),
            );
          else tracer(s.pos, hitIt ? at : miss);
          coverStats.enemyShots++;
          if (clear < 1) coverStats.blocked++;
          if (hitIt && !m.me) m.hurt(10 + rnd() * 12, s, false);
          else if (hitIt) {
            player.rig.hurtT = 0.35;
            player.rig.hurtSide = rnd() < 0.5 ? -1 : 1;
            player.stun = 0.35;
            player.hp -= 10 + rnd() * 12;
            if (rnd() < 0.45 && !player.bleed) {
              player.bleed = true;
              log(tr('你中彈流血了！用繃帶止血', 'You were shot and are bleeding! Use a bandage.'), '#f66');
            } else log(tr('你被擊中了！', 'You were hit!'), '#f66');
            flashRed();
          }
        }
      } else if (s.lastSeen) {
        goal = s.lastSeen;
        sp = 3.2;
        if (
          Math.hypot(goal[0] - s.pos.x, goal[1] - s.pos.z) < 1.2 ||
          (s.role !== 'suppress' && (s.slot || 0) > 0 && Math.hypot(goal[0] - s.pos.x, goal[1] - s.pos.z) < 6)
        ) {
          // v22.11 coordinated search: split the last-known area (rooms if it was indoors), one sweep each
          const lk = s.lastSeen;
          const b = bldAt(lk[0], lk[1]);
          s.search = SQ.searchPoints(lk, s.slot || 0, s.sqN || 1, b, (x, z) => bldAt(x, z) === b);
          if ((s.slot || 0) === 0) {
            aiStats.search++;
            callout(
              s,
              b
                ? tr('目標躲進樓裡，分頭搜！', 'Target went inside! Split up and search!')
                : tr('分散搜索！', 'Spread out and search!'),
            );
          }
          s.lastSeen = undefined;
          s.state = 'investigate';
          s.target = s.search.shift()!;
          s.timer = 10;
          s.alert = 0.5;
          s.flankT = undefined;
        }
      } else {
        s.state = 'investigate';
        s.target = [s.pos.x, s.pos.z];
        s.timer = 8;
      }
    }
    // v22.11 wounded → fall back once, away from the player, holding fire
    if (s.state === 'combat' && s.hp < SQ.AI.retreatHp && !s.retreated) {
      s.retreated = true;
      s.retreatT = SQ.AI.retreatT;
      aiStats.retreat++;
      callout(s, tr('我中彈了，掩護我！', "I'm hit! Cover me!"));
    }
    if (s.retreatT && s.retreatT > 0) {
      s.retreatT -= dt;
      goal = SQ.retreatPoint([s.pos.x, s.pos.z], pp, 6);
      sp = 3.6;
      s.cov = null;
      s.crouch = false;
    }
    let moved = 0;
    if (s.state !== 'combat') ((s.cov = null), (s.crouch = false));
    s.aiming = s.state === 'combat' && sees && dist < (mUp ? 60 : 24) && !(s.stun! > 0) && !s.crouch;
    if (s.stun! > 0) {
      s.stun! -= dt;
      goal = null;
    }
    if (s.post && s.state === 'patrol') {
      goal = Math.hypot(s.post[0] - s.pos.x, s.post[1] - s.pos.z) > 0.8 ? s.post : null;
      if (!goal) s.dir += Math.sin(gameMin * 0.05 + s.id) * dt * 0.3;
    }
    if (goal) {
      let tgt = goal;
      if (nav) {
        goal = solUnstick(s, goal, dt);
        if (goal) {
          tgt = goal;
          // a path stands until the goal moves or it stops working (solUnstick): thinking again every so often only flips between
          // routes of about the same length, and whoever does that dithers on the spot
          const need = !s.path || !s.pgoal || Math.hypot(goal[0] - s.pgoal[0], goal[1] - s.pgoal[1]) > 2;
          if (need && !s.navQ) {
            s.pgoal = goal.slice() as V2;
            const me: V2 = [s.pos.x, s.pos.z];
            const G = nav.snap(goal);
            // a straight walk needs no search; anything else waits its turn, and whoever waits goes on with the path they have
            if (nav.clear(me, G)) {
              s.path = [G];
              s.pi = 0;
            } else {
              s.navQ = true;
              navQ.push(s);
            }
          }
          if (s.path) {
            // on to the next point once it can be walked to straight from here
            const me: V2 = [s.pos.x, s.pos.z];
            while (s.pi! < s.path.length - 1) {
              const d = Math.hypot(s.path[s.pi!][0] - s.pos.x, s.path[s.pi!][1] - s.pos.z);
              if (d < 0.35 || (d < 1.2 && nav.clear(me, s.path[s.pi! + 1]))) s.pi!++;
              else break;
            }
            tgt = s.path[s.pi!];
          } else tgt = [s.pos.x, s.pos.z]; // waiting for a path: a frame or two
        } else s.path = undefined;
      } else s.path = undefined;
      if (goal) {
        const gx = tgt[0] - s.pos.x,
          gz = tgt[1] - s.pos.z;
        const gl = Math.hypot(gx, gz);
        if (gl > 0.3) {
          const td = Math.atan2(gz, gx);
          let dd = Math.atan2(Math.sin(td - s.dir), Math.cos(td - s.dir));
          if (!s.aiming) s.dir += clamp(dd, -dt * 6, dt * 6);
          s.vs = (s.vs || 0) + (sp - (s.vs || 0)) * Math.min(1, dt * 4);
          const ox = s.pos.x,
            oz = s.pos.z;
          s.pos.x += (gx / gl) * s.vs * dt;
          s.pos.z += (gz / gl) * s.vs * dt;
          collide(s.pos, 0.35);
          moved = Math.hypot(s.pos.x - ox, s.pos.z - oz) / dt;
        }
      }
    }
    if (!moved) s.vs = (s.vs || 0) * Math.max(0, 1 - dt * 6);
    animate(
      s.rig,
      s.crouch && !moved ? 'sneak' : s.aiming ? 'aim' : moved > 2.9 ? 'run' : moved > 0.2 ? 'carry' : 'idle',
      moved,
      dt,
    );
    s.mesh.position.copy(s.pos);
    s.mesh.position.y += walkH(s.pos.x, s.pos.z);
    if (moved > 0.2 && !s.crouch) {
      const sa = ((s as any).stepA = ((s as any).stepA || 0) + moved * dt);
      if (sa > (moved > 2.9 ? 1.1 : 0.8)) {
        (s as any).stepA = 0;
        const dd = pDist(s.pos.x, s.pos.z);
        if (dd < 22) AU.footstep(surfaceAt(s.pos.x, s.pos.z), dd, true, moved > 2.9);
      }
    }
    {
      const ty = Math.PI / 2 - s.dir;
      const d0 = Math.atan2(Math.sin(ty - s.mesh.rotation.y), Math.cos(ty - s.mesh.rotation.y));
      s.mesh.rotation.y += d0 * Math.min(1, dt * 8);
    }
    s.cone.position.set(s.pos.x, 0.06, s.pos.z);
    s.cone.rotation.y = -s.dir;
    s.cone.scale.setScalar(night ? 11 : 20);
    const cm = s.cone.material as THREE.MeshBasicMaterial;
    cm.color.set(s.state === 'combat' ? 0xff3030 : s.state === 'investigate' ? 0xffa030 : night ? 0xfff6c0 : 0xffee88);
    cm.opacity = night ? 0.22 : 0.12;
  }
  navPump(3);
  // lighting by time of day
  const hr = (gameMin / 60) % 24;
  // v24.0: Taipei daylight. The old sin(06–19) curve left 07:30 at a third of daylight (the city looked like
  // night all morning). Now: quick dawn 05:20–06:40, a flat humid-grey day, golden hour from 16:30 and blue
  // hour until full dark at 19:40, just before the 20:00 curfew. Gameplay night (isNight) is unchanged.
  const { day: dayF, warm: warmF } = taipeiLight(hr);
  sun.intensity = 0.15 + dayF * 2.2;
  hemi.intensity = 0.25 + dayF * 0.75;
  nightAdapt.intensity = (1 - dayF) * 5;
  nightAdapt.position.set(player.pos.x, player.pos.y + 2.6, player.pos.z);
  sun.color.setHSL(0.09 - warmF * 0.04, 0.6 + warmF * 0.3, 0.55 + dayF * 0.3 - warmF * 0.08);
  const ang = clamp((hr - 5.6) / 14, 0, 1) * Math.PI;
  sun.position.set(player.pos.x + Math.cos(ang) * 60, 20 + Math.sin(Math.max(ang, 0.3)) * 60, player.pos.z + 30);
  sun.target.position.copy(player.pos);
  if (!dayF) sun.position.set(player.pos.x - 30, 70, player.pos.z + 20);
  updateSmoke(dt);
  if (started && !offMap(player.pos.x, player.pos.z)) rem?.update(dt);
  if (started) jp?.update(dt);
  if (started) wreckTick();
  if (started && !PRO.on) taipeiSounds(dt);
  if (started && !PRO.on && !MP) rescueTick();
  if (started && !PRO.on) reclaimTick();
  if (started && !PRO.on) postsTick(dt);
  if (grenades.length) grenadeTick(dt);
  avArmorShield();
  if (started && !PRO.on && !MP) warTick(dt);
  if (started && !PRO.on && !MP) {
    heli?.update(dt, warLevel());
    heliLotsTick();
  }
  if (rescueRig) animate(rescueRig.rig, 'idle', 0, dt);
  if (liaison) {
    const d = Math.hypot(player.pos.x - liaison.p[0], player.pos.z - liaison.p[1]);
    liaison.rig.root.visible = d < 90;
    if (d < 90) {
      liaison.rig.root.rotation.y = Math.atan2(player.pos.x - liaison.p[0], player.pos.z - liaison.p[1]);
      animate(liaison.rig, 'idle', 0, dt);
    }
  }
  if (!plaFlash.length)
    for (let i = 0; i < 4; i++) {
      const L = new THREE.SpotLight(0xfff0d0, 0, 24, 0.32, 0.5, 1.2);
      scene.add(L, L.target);
      plaFlash.push(L);
    }
  {
    const nightNow = isNight();
    const ns = nightNow
      ? sols
          .filter(s => s.state !== 'dead' && s.mesh.visible)
          .map(s => [s, s.pos.distanceToSquared(player.pos)] as const)
          .sort((a, b) => a[1] - b[1])
          .slice(0, 4)
      : [];
    plaFlash.forEach((L, i) => {
      const e = ns[i];
      if (!e || e[1] > 1600) {
        L.intensity = 0;
        return;
      }
      const s = e[0];
      L.position.set(s.pos.x, 1.5, s.pos.z);
      L.target.position.set(s.pos.x + Math.cos(s.dir) * 8, 0, s.pos.z + Math.sin(s.dir) * 8);
      L.intensity = 60;
    });
  }
  const fogC = new THREE.Color(0x0c1220)
    .lerp(new THREE.Color(0xb3bcc0), dayF)
    .lerp(new THREE.Color(0xd99a6c), warmF * 0.45)
    .lerp(new THREE.Color(0x5a6068).multiplyScalar(0.3 + dayF * 0.7), WX.amt * 0.5);
  sun.intensity *= 1 - WX.amt * 0.55;
  if (rainFx.flashK > 0) hemi.intensity += rainFx.flashK * 1.8; // v24.11 lightning
  (scene.fog as THREE.Fog).color.copy(fogC);
  renderer.setClearColor(fogC);
  hemi.color.setHSL(0.6, 0.5, 0.35 + dayF * 0.45);
  if (inMetro(player.pos.z)) {
    // v22.3 underground: no sun or sky; only the station's own lights (or emergency lights after the cut)
    sun.intensity = 0;
    hemi.intensity = UT.power ? 0.5 : 0.07;
    hemi.color.set(0xdfe6f0);
    const uc = new THREE.Color(UT.power ? 0x14161a : 0x030405);
    (scene.fog as THREE.Fog).color.copy(uc);
    renderer.setClearColor(uc);
  }
  const PW = UT.power ? 1 : 0;
  if ((updateLamps as any).pw !== PW) {
    (updateLamps as any).pw = PW;
    setPower(!!PW);
  }
  updateLamps((1 - dayF) * PW, dt);
  // v24.44 台北101: lit while there is power; its aviation lights run on their own power, so they get the darkness itself
  district.t101?.tick(1 - dayF, !!PW, performance.now() / 1000, Math.floor(gameMin / 1440) + 1);
  for (const f of district.landTicks) f(1 - dayF, !!PW, performance.now() / 1000);
  for (const P of posts) P.tick(1 - dayF, performance.now() / 1000);
  decay?.update(dt, (1 - dayF) * PW, player.pos.x, player.pos.z);
  huaxi?.update((1 - dayF) * PW);
  market?.update((1 - dayF) * PW);
  facade?.update(1 - dayF, PW);
  alley?.update(dt, (1 - dayF) * PW, player.pos.x, player.pos.z, PW);
  roadMat.roughness = 0.95 - (1 - dayF) * 0.55;
  roadMat.metalness = (1 - dayF) * 0.35;
  flash.intensity = player.light ? 60 : 0;
  flash.position.set(player.pos.x, 1.6, player.pos.z);
  flash.target.position.copy(aimPt);
  // camera
  camera.position.copy(player.pos).add(CAM_OFF);
  camera.lookAt(player.pos);
  {
    // v24.24 in the air the view follows you up and takes in a little more of the city
    const altNow = drive.cur?.s.air ? (drive.cur.alt ?? 0) : 0;
    camLift += (altNow * 0.45 - camLift) * Math.min(1, dt * 2.5);
    camera.position.y += camLift;
    const z = 1 / (1 + (MOBILE ? 0.12 : 0.28) * Math.min(1, altNow / 24));
    if (Math.abs(camera.zoom - z) > 0.002) {
      camera.zoom += (z - camera.zoom) * Math.min(1, dt * 2);
      camera.updateProjectionMatrix();
    }
  }
  // v22.9 blast shake: offset only (rig / angle / zoom untouched), re-copied every frame so it never drifts
  blastFx.update(dt, camera, renderer.domElement.height);
  camera.position.add(blastFx.shake);
  // HUD
  saveT += dt;
  if (saveT > 20) {
    saveT = 0;
    save();
  }
  streetT -= dt;
  if (streetT < 0) {
    streetT = 0.7;
    updateStreet();
  }
  // Send this frame's resolved movement before a snapshot can reconcile it away.
  netFrame(dt);
  drawHud(inside);
}
let redT = 0;
function flashRed() {
  redT = 0.25;
  renderer.domElement.style.filter = 'saturate(2) hue-rotate(-20deg) brightness(1.2)';
  setTimeout(() => (renderer.domElement.style.filter = ''), 150);
}
function updateStreet() {
  const [qx, qz] = streetPos();
  const under = inMetro(player.pos.z) && metro.length ? metro[stationHere()] : null;
  let best = '',
    bd = 25;
  for (const r of roads) {
    if (!r.n) continue;
    for (let i = 0; i < r.p.length - 1; i++) {
      const [ax, az] = r.p[i],
        [bx, bz] = r.p[i + 1];
      const dx = bx - ax,
        dz = bz - az;
      const l2 = dx * dx + dz * dz || 1;
      const t = clamp(((qx - ax) * dx + (qz - az) * dz) / l2, 0, 1);
      const d = Math.hypot(qx - ax - dx * t, qz - az - dz * t);
      if (d < bd) {
        bd = d;
        best = r.n;
      }
    }
  }
  const sec = sectorOf(qx, qz);
  // (v24.37 down in a station: its name, and the area of the street above)
  const at = under ? null : translateLabel(best);
  $('street').textContent =
    getLanguage() === 'en'
      ? `📍 ${under ? (/station$/i.test(translateLabel(under.name)) ? translateLabel(under.name) : `${translateLabel(under.name)} station`) : at || 'Alley'}・${areaLabel(sec)} ${liberated.has(sec) ? '(reclaimed)' : '(occupied)'}`
      : `📍 ${under ? (/站$/.test(under.name) ? under.name : `${under.name}站`) : at || '巷弄'}・${areaLabel(sec)} ${liberated.has(sec) ? '（已奪回）' : '（佔領中）'}`;
}
/**
 * v23.5 natural healing in HP per game hour: 6 when fed and watered (> 50, as before), 18 when both are nearly
 * full (≥ 80); none while bleeding.
 */
function regenRate() {
  if (player.bleed || player.hunger <= 50 || player.thirst <= 50) return 0;
  return player.hunger >= 80 && player.thirst >= 80 ? 18 : 6;
}
function bar(name: string, v: number, col: string) {
  return `<div class="bar"><div class="t"><span>${name}</span><span>${Math.round(v)}</span></div><div class="b"><i style="width:${clamp(v, 0, 100)}%;background:${col}"></i></div></div>`;
}
function drawHud(inside: Bld | null) {
  syncServerVitals();
  const m: string[] = [];
  if (player.hunger < 25) m.push(tr('飢餓', 'Hungry'));
  if (player.thirst < 25) m.push(tr('口渴', 'Thirsty'));
  if (player.fatigue > 75) m.push(tr('疲憊', 'Exhausted'));
  if (player.bleed) m.push(tr('流血', 'Bleeding'));
  if (player.hp < 30) m.push(tr('重傷', 'Severely injured'));
  if (player.hp < 100 && regenRate() >= 18) m.push(tr('飽足・回血中', 'Well fed · Healing'));
  if (player.sneak) m.push(tr('潛行中', 'Sneaking'));
  if (WX.soak >= 0.6) m.push(tr('濕透・發冷', 'Soaked · Cold'));
  else if (WX.soak >= 0.25) m.push(tr('淋濕', 'Wet'));
  if (player.sleeping) m.push(tr('睡眠中', 'Sleeping'));
  if (sols.some(s => s.state === 'combat' && s.mesh.visible)) m.push(tr('被追捕', 'Being pursued'));
  $('stats').innerHTML =
    bar(tr('生命', 'Health'), player.hp, '#c33') +
    bar(tr('飽足', 'Fullness'), player.hunger, '#c9842a') +
    bar(tr('水分', 'Hydration'), player.thirst, '#3a8ad6') +
    bar(tr('精神', 'Energy'), 100 - player.fatigue, '#8a6ad6') +
    `<div class="moodles">${m.map(x => `<span>${x}</span>`).join('')}</div>` +
    matesHud();
  const day = Math.floor(gameMin / 1440) + 1,
    h = Math.floor(gameMin / 60) % 24,
    mi = Math.floor(gameMin) % 60;
  $('clock').textContent =
    getLanguage() === 'en'
      ? `Day ${day} ${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')} ${isNight() ? '🌙 Curfew' : '☀'}${raining() ? ' 🌧' : ''}`
      : `第 ${day} 天 ${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')} ${isNight() ? '🌙 宵禁' : '☀'}${raining() ? ' 🌧' : ''}`;
  const alive = sols.filter(s => s.state !== 'dead').length;
  if (!PRO.on)
    $('objective').textContent =
      (getLanguage() === 'en'
        ? `Districts reclaimed ${libN()} / ${NSEC}${liberated.size > libN() ? ` (+${liberated.size - libN()} beyond)` : ''} | Occupation troops remaining ${alive}`
        : `已奪回街區 ${libN()} / ${NSEC}${liberated.size > libN() ? `（外區 ${liberated.size - libN()}）` : ''}｜殘存佔領軍 ${alive}`) +
      (evacOpen()
        ? getLanguage() === 'en'
          ? ` | 🚁 Evacuation closes in ${Math.floor((EV1 - gameMin) / 60)} h ${Math.floor((EV1 - gameMin) % 60)} min`
          : `｜🚁 撤離窗口剩 ${Math.floor((EV1 - gameMin) / 60)} 小時 ${Math.floor((EV1 - gameMin) % 60)} 分`
        : '');
  const eq = player.equip ? ITEMS[player.equip] : null;
  $('equip').innerHTML =
    getLanguage() === 'en'
      ? `Weapon: <b>${eq ? eq.name : 'Unarmed'}</b>${eq && eq.kind === 'gun' ? ` Ammo ${player.inv[eq.ammo!] || 0}` : ''} Load ${weight().toFixed(1)}kg${player.light ? ' 🔦' : ''}`
      : `武器：<b>${eq ? eq.name : '徒手'}</b>${eq && eq.kind === 'gun' ? `　彈藥 ${player.inv[eq.ammo!] || 0}` : ''}　負重 ${weight().toFixed(1)}kg${player.light ? '　🔦' : ''}`;
  const c = nearestCont(),
    d = nearestDoor();
  const pr = $('prompt');
  const np = npcPrompt();
  const dn = doorNear(1.6);
  doorView?.update(doors as LiveDoor[], player.pos.x, player.pos.z, 1 / 30, doorNear(3));
  if (exitMark) {
    exitMark.m.position.y = 3.1 + Math.sin(performance.now() / 250) * 0.25;
    exitMark.m.rotation.y += 0.05;
    // (v24.38 not upstairs: up there player.pos is off the map, and going up the stairs at home said you went out)
    if (!up && !bldAt(player.pos.x, player.pos.z) && exitMark.b && !pip([player.pos.x, player.pos.z], exitMark.b.pts)) {
      const hd = exitMark.b.door;
      if (!hd || Math.hypot(hd.p[0] - player.pos.x, hd.p[1] - player.pos.z) > 4)
        (scene.remove(exitMark.m), (exitMark = null), log(tr('你走出了家門。', 'You step out of your home.'), '#9cf'));
    }
  }
  const rd = roofB ? null : roofDoor();
  const mr = panelOpen ? '' : mateRescuePrompt();
  if (mr) {
    pr.style.display = 'block';
    pr.textContent = mr;
  } else if (up && upFlightFoot() && !panelOpen) {
    pr.style.display = 'block';
    pr.textContent =
      up.f + 1 > up.top
        ? tr('[E] 上頂樓', '[E] Go up to the rooftop')
        : tr(`[E] 上樓（${floorZh(up.f + 1)}）`, `[E] Go upstairs (${floorZh(up.f + 1)})`);
  } else if (up && upLanding() && !panelOpen) {
    pr.style.display = 'block';
    pr.textContent = tr(`[E] 下樓（回${floorZh(up.f - 1)}）`, `[E] Go downstairs (${floorZh(up.f - 1)})`);
  } else if (!up && !panelOpen && stairAt()) {
    pr.style.display = 'block';
    pr.textContent = tr('[E] 上樓（二樓）', '[E] Go upstairs (2nd floor)');
  } else if (roofB && !panelOpen) {
    pr.style.display = 'block';
    pr.textContent = tr('[E] 走樓梯下到街上', '[E] Take the stairs down to the street');
  } else if (rd && !panelOpen) {
    pr.style.display = 'block';
    pr.textContent =
      getLanguage() === 'en'
        ? `[E] Climb to the rooftop (${rd.dead ? 'cleared sniper position' : 'sniper position'})`
        : `[E] 爬上頂樓（${rd.dead ? '已清除的狙擊點' : '狙擊手所在'}）`;
  } else if (dn && !dn.barricaded && !panelOpen && !np && (!dn.open || (!c && !atHome()))) {
    pr.style.display = 'block';
    pr.textContent =
      getLanguage() === 'en'
        ? `[E] ${dn.open ? 'Close door' : 'Open door'}${isHomeDoor(dn) ? ' (home)' : ''} | [${keyLabel('barricade')}] Barricade`
        : `[E] ${dn.open ? '關門' : '開門'}${isHomeDoor(dn) ? '（家門）' : ''}｜[${keyLabel('barricade')}] 封門`;
  } else if (np && !panelOpen) {
    pr.style.display = 'block';
    pr.textContent = np;
  } else if (!panelOpen && !survOpen && tradeAt() && !c) {
    pr.style.display = 'block';
    pr.textContent = `[E] ${tradeAt()!.name}`;
  } else if (!panelOpen && !survOpen && atHome() && !c) {
    pr.style.display = 'block';
    pr.textContent = tr('[E] 避難所（升級／存糧／拜拜）', '[E] Shelter (upgrades / stockpile / prayer)');
  } else if (shopAt() && !panelOpen && !c) {
    const sh = shopAt()!;
    pr.style.display = 'block';
    pr.textContent = UT.power
      ? sh.kind === 'locker'
        ? `[E] ${sh.name}`
        : getLanguage() === 'en'
          ? `[E] ${sh.vend ? 'Insert coins' : 'Shop'}: ${sh.name} (Wallet NT$ ${wallet()})`
          : `[E] ${sh.vend ? '投幣購買' : '購物'}：${sh.name}（錢包 NT$ ${wallet()}）`
      : getLanguage() === 'en'
        ? `[E] Pry open ${sh.name} (very loud)`
        : `[E] 撬開${sh.name}（會發出很大的聲響）`;
  } else if (metroBoard() >= 0 && !panelOpen && !riding) {
    pr.style.display = 'block';
    pr.textContent = tr('[E] 搭乘艋舺橘線（選擇目的地）', '[E] Ride the Monga Orange Line (choose destination)');
  } else if (metroAt() && !panelOpen) {
    const m = metroAt()!;
    pr.style.display = 'block';
    pr.textContent = m.down
      ? getLanguage() === 'en'
        ? `[E] Enter Beidu Metro: ${translateLabel(m.st.name)} Station, Exit ${m.gt.no}`
        : `[E] 進站：北都地下鐵 ${translateLabel(m.st.name)}站 ${m.gt.no} 號出口`
      : getLanguage() === 'en'
        ? `[E] Return to street level through Exit ${m.gt.no} (${translateLabel(m.st.name)})`
        : `[E] 往 ${m.gt.no} 號出口回地面（${translateLabel(m.st.name)}）`;
  } else if (c && !panelOpen) {
    pr.style.display = 'block';
    pr.textContent =
      getLanguage() === 'en'
        ? `[E] Loot ${translateLabel(c.label)}${Object.keys(c.items).length ? '' : ' (empty)'}`
        : `[E] 搜刮 ${translateLabel(c.label)}${Object.keys(c.items).length ? '' : '（空）'}`;
  } else if (!panelOpen && drive.cur) {
    pr.style.display = 'block';
    pr.textContent =
      getLanguage() === 'en'
        ? `[E] Exit vehicle | ${drive.status(drive.cur)} | ${Math.round(Math.abs(drive.cur.v) * 3.6)} km/h` +
          (drive.cur.gun ? ` | ${avStatus(drive.cur.gun)} | [V] Change gun [R] Reload` : '') +
          (drive.cur.s.air && (drive.cur.alt ?? 0) > 0.3 ? ' | [E] Land' : '')
        : `[E] 下車｜${drive.status(drive.cur)}｜${Math.round(Math.abs(drive.cur.v) * 3.6)} km/h` +
          (drive.cur.gun ? `｜${avStatus(drive.cur.gun)}｜[V] 換武器 [R] 換箱` : '') +
          (drive.cur.s.air && (drive.cur.alt ?? 0) > 0.3 ? '｜[E] 降落' : '');
  } else if (!panelOpen && drive.nearest(player.pos)) {
    const v = drive.nearest(player.pos)!;
    pr.style.display = 'block';
    pr.textContent =
      getLanguage() === 'en'
        ? `[E] ${v.s.drive ? (v.s.two ? 'Ride' : 'Drive') : 'Inspect'} ${v.s.name}${v.key || !v.s.key ? ' (keys present)' : ''}`
        : `[E] ${v.s.drive ? (v.s.two ? '騎' : '開') : '查看'} ${v.s.name}${v.key || !v.s.key ? '（鑰匙還在）' : ''}`;
  } else if (!panelOpen && vehicles.nearest(player.pos, 2.2)) {
    pr.style.display = 'block';
    pr.textContent = tr('[E] 查看載具', '[E] Inspect vehicle');
  } else if (
    !panelOpen &&
    !MOBILE &&
    mateNear(1.6) &&
    !(roadT.wreckNear(player.pos.x, player.pos.z, 2.8) && !roadT.wreckNear(player.pos.x, player.pos.z, 2.8)!.looted)
  ) {
    pr.style.display = 'block';
    pr.textContent =
      getLanguage() === 'en'
        ? `[E] Talk to ${mateName2(mateNear(1.6)!)} (their pack, wait or follow, fire rule)`
        : `[E] 和${mateName2(mateNear(1.6)!)}交談（背包、待命或跟隨、開火規則）`;
  } else if (d && !panelOpen) {
    pr.style.display = 'block';
    pr.textContent = d.barricaded
      ? tr('[B] 拆除封門', '[B] Remove barricade')
      : tr('[B] 封門（鐵鎚+木板）', '[B] Barricade (hammer + plank)');
  } else pr.style.display = 'none';
  if (coopActive()) {
    const available = Object.entries(net!.s!.loot || {}).some(
      ([id, l]) => !net!.s!.looted[id] && Math.hypot(l.x - player.pos.x, l.z - player.pos.z) <= 2.2,
    );
    const localDoor = doorNear(1.6);
    pr.style.display = (available || (localDoor && !localDoor.barricaded)) && !panelOpen ? 'block' : 'none';
    pr.textContent = available
      ? tr('[E] 搜刮共享補給', '[E] Loot shared supplies')
      : localDoor?.open
        ? tr('[E] 關門', '[E] Close door')
        : tr('[E] 開門', '[E] Open door');
  }
  // v22.4 prompts show the key actually bound (settings → 按鍵設定)
  const t0 = pr.textContent || '';
  if (t0.startsWith('[E]')) pr.textContent = `[${keyLabel('interact')}]` + t0.slice(3);
  else if (t0.startsWith('[B]')) pr.textContent = `[${keyLabel('barricade')}]` + t0.slice(3);
  updatePortraitButtons(pr.style.display === 'none' ? '' : pr.textContent || '');
}
function die() {
  AU.death(0);
  dead = true;
  clearSave();
  closePanel();
  const t = $('title');
  t.style.display = 'flex';
  if (MP) {
    net?.leave();
    t.innerHTML = tr(
      '<h1>你在多人房間倒下了</h1><p>以伺服器生命狀態為準。單機存檔未受影響。</p><button id=mpdeadback>返回主選單</button>',
      '<h1>You fell in the multiplayer room</h1><p>Server health is authoritative. Your solo save is unchanged.</p><button id=mpdeadback>Return to title</button>',
    );
    $('mpdeadback').onclick = () => {
      location.href = location.pathname;
    };
    return;
  }
  const day = Math.floor(gameMin / 1440) + 1;
  t.innerHTML =
    getLanguage() === 'en'
      ? `<h1 style="color:#c33">You died</h1><h2>This is how your story ends.</h2><p>You survived occupied Taipei for ${day} days, defeated ${player.kills} occupation troops and reclaimed ${liberated.size} districts.</p>${matesEnding()}<button onclick="location.reload()">Start again (new survivor)</button>`
      : `<h1 style="color:#c33">你陣亡了</h1><h2>這就是你的結局。</h2><p>你在淪陷的台北撐過了 ${day} 天，擊倒 ${player.kills} 名佔領軍，奪回了 ${liberated.size} 個街區。</p>${matesEnding()}<button onclick="location.reload()">重新開始（新的倖存者）</button>`;
}
/**
 * v24.30 an upper floor lives off-map (its own collision, its own furniture), but it is drawn where it really is. Two
 * passes into the same frame: first the world, with the camera moved by the same step that separates the floor from its
 * building, so every real wall, roof and street lands where it would be seen from this floor; then the floor itself.
 * The step is a pure translation and the projection is orthographic, so the two depth buffers agree and each hides the
 * other correctly. The cutaway uniforms and the sun are moved with the first pass and put back for the second.
 */
const upCam = camera.clone(false);
/** what the first pass drew last frame (checks) */
const upDraw = { calls: 0, tris: 0 };
function drawUpstairs(cull = true) {
  const u = up!;
  const dx = -u.off[0],
    dy = u.fy,
    dz = -u.off[1];
  const sh = sun.castShadow ? sun.shadow : null;
  const shift = (k: number) => {
    OCC.p.value.x += dx * k;
    OCC.p.value.y += dy * k;
    OCC.p.value.z += dz * k;
    CUT.f.value.x += dx * k;
    CUT.f.value.y += dz * k;
    sun.position.x += dx * k;
    sun.position.y += dy * k;
    sun.position.z += dz * k;
    sun.target.position.x += dx * k;
    sun.target.position.y += dy * k;
    sun.target.position.z += dz * k;
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
    sh?.updateMatrices(sun);
  };
  // the world, from where this floor really is: its own building is cut just above the floor
  // (only what the projection needs: copy() would also bring the main camera's matrices, which the value-compared
  // matrix update in fastscene.ts would then keep, seeing no change in position)
  upCam.left = camera.left;
  upCam.right = camera.right;
  upCam.top = camera.top;
  upCam.bottom = camera.bottom;
  upCam.near = camera.near;
  upCam.far = camera.far;
  upCam.zoom = camera.zoom;
  upCam.projectionMatrix.copy(camera.projectionMatrix);
  upCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
  upCam.quaternion.copy(camera.quaternion);
  upCam.position.set(camera.position.x + dx, camera.position.y + dy, camera.position.z + dz);
  upCam.updateMatrixWorld(true);
  const cy = CUT.y.value;
  shift(1);
  if (cy < 1e8) CUT.y.value = dy + 1.5; // (on the rooftop nothing is cut)
  CUT.fl.value = dy;
  if (cull) fastCull(scene, upCam, sh ? sh.camera : null);
  renderer.render(scene, upCam);
  upDraw.calls = renderer.info.render.calls;
  upDraw.tris = renderer.info.render.triangles;
  // the floor
  shift(-1);
  CUT.y.value = cy;
  CUT.fl.value = 0;
  renderer.autoClear = false;
  if (cull) fastCull(scene, camera, sh ? sh.camera : null);
  // v24.31 under a ceiling the light is not the street's: little direct sun (what comes through the windows is drawn on
  // the floor, upstairs.ts), a duller sky, and at night, while there is power, the flat cold light of fluorescent tubes
  const si = sun.intensity,
    hi = hemi.intensity,
    hc = hemi.color.getHex();
  if (!u.roof) {
    const hr = (gameMin / 60) % 24;
    const day = Math.max(0, Math.sin(((hr - 5.5) / 13) * Math.PI)) * (1 - WX.amt * 0.6);
    const lamp = !!UT.power && (day < 0.35 || WX.amt > 0.6);
    UP.setUpLight(day, lamp);
    sun.intensity = si * 0.35;
    hemi.intensity = lamp ? Math.max(hi * 0.8, 0.62) : hi * 0.8;
    if (lamp) hemi.color.setHex(0xe4eee8);
  }
  renderer.render(scene, camera);
  sun.intensity = si;
  hemi.intensity = hi;
  hemi.color.setHex(hc);
  renderer.autoClear = true;
}
// v24.43 from an FPV drone the city beyond the streamed districts shows through a thinner haze: map/skyline.ts draws
// the building masses of the 256 m tiles around the drone (not the districts already drawn near the player), and the
// fog opens to the FPV camera's range. Back on the street the skyline is dropped and the fog is the street's again.
// ?maptiles=0 keeps the old drone view (street fog, no skyline) for comparison.
const STREET_FOG = [60, 160] as const;
const FPV_FOG = MOBILE ? ([120, 650] as const) : ([140, 900] as const);
let skyline: Skyline | null = null;
function skylineStep(dt: number) {
  const f = scene.fog as THREE.Fog;
  if (fpv?.active) {
    skyline ||= new Skyline({ scene, district, base: import.meta.env.BASE_URL, inCore, drop: FPV_FOG[1] });
    if (skyline.on) {
      skyline.update(fpv.pos.x, fpv.pos.z, dt);
      [f.near, f.far] = FPV_FOG;
      return;
    }
  }
  skyline?.clear();
  [f.near, f.far] = STREET_FOG;
}
function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  actCardsTick();
  if (cine.on) {
    fastShowAll(scene);
    requestAnimationFrame(loop);
    return;
  }
  if (rocCine) {
    rocCineStep(dt);
    fastShowAll(scene);
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
    return;
  }
  update(dt);
  if (!fpv?.active && skyline) skylineStep(dt);
  // v24.23 only the street camera can hide what it does not see: the drone and the scope look further
  const two = !!up && REAL_UP && !fpv?.active;
  if (fpv?.active || scope.on) fastShowAll(scene);
  else if (!two) fastCull(scene, camera, sun.castShadow ? sun.shadow.camera : null);
  if (fpv?.active) {
    fpv.update(dt);
    skylineStep(dt);
    district.t101?.farMode(fpv.active);
    if (fpv.active) fpv.render(renderer);
    else renderer.render(scene, camera);
    district.t101?.farMode(false);
  } else if (two) drawUpstairs(!scope.on);
  else renderer.render(scene, camera);
  if (scope.on) {
    scope.place(realX(), eyeY(), realZ());
    district.t101?.farMode(true);
    scope.render(renderer, scene);
    district.t101?.farMode(false);
  }
  requestAnimationFrame(loop);
}

// ---------- opening / prologue: normal morning → invasion mid-commute ----------
const PRO = {
  on: false,
  hide: false,
  t: 0,
  stage: 0,
  from: [0, 0] as V2,
  dest: [0, 0] as V2,
  label: '',
  beam: null as THREE.Object3D | null,
  nb: 0,
  sir: null as any,
  msgs: 0,
  /** v24.47 how many act-1 story events have played */
  a1: 0,
};
// v23.2: the prologue's attack emits 'alert' on the event bus; the siren listens (synchronous, same timing as before)
on('alert', e => siren(true, e?.kind ?? 'alert'));
function siren(on: boolean, kind: 'alert' | 'clear' | 'test' = 'alert') {
  // v23.1 萬安-style street sirens (broadcast.ts); muffled indoors. v23.2.1: 'test' is a short quiet chime (audio.ts)
  if (!on) return;
  if (kind === 'test') return AU.alertTest(indoorAt(player.pos.x, player.pos.z));
  BC.airRaid(kind, () => indoorAt(player.pos.x, player.pos.z), AU.sfxCtx());
}
function scrFlash(col: string, ms = 600) {
  const f = document.createElement('div');
  f.style.cssText = `position:fixed;inset:0;z-index:40;pointer-events:none;background:${col};transition:opacity ${ms}ms;opacity:1`;
  document.body.appendChild(f);
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      f.style.opacity = '0';
    }),
  );
  setTimeout(() => f.remove(), ms + 100);
}
function startPrologue(from: V2, dest: V2, label: string) {
  Object.assign(PRO, { on: true, hide: true, t: 0, stage: 1, from, dest, label, msgs: 0, nb: 0, a1: 0 });
  gameMin = 7 * 60 + 20;
  roadT.rebuild();
  traffic.start(
    mainRoads.map(r => ({ p: r.p, w: ROADW[r.t.replace('_link', '')] ?? 9 })),
    from,
    26,
  );
  const g = new THREE.Group();
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.8, 0.8, 40, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  beam.position.y = 20;
  g.add(beam);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.2, 2.8, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd040, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  g.add(ring);
  g.position.set(dest[0], 0, dest[1]);
  scene.add(g);
  PRO.beam = g;
  const ov = document.createElement('div');
  ov.id = 'wake';
  ov.innerHTML =
    getLanguage() === 'en'
      ? `<div>07:20 ⏰ The alarm rings</div><small>${ROLE.names[player.gender === 'm' ? 0 : 1]}・${ROLE.name} | Another day heading to ${label}</small>`
      : `<div>07:20　⏰ 鬧鐘響了</div><small>${ROLE.names[player.gender === 'm' ? 0 : 1]}・${ROLE.name}｜今天也要去${label}</small>`;
  document.body.appendChild(ov);
  const sk = document.createElement('button');
  sk.id = 'skipbtn';
  sk.textContent = tr('跳過開場 ⏭', 'Skip intro ⏭');
  sk.onclick = () => endPrologue();
  document.body.appendChild(sk);
}
function endPrologue() {
  if (!PRO.on) return;
  PRO.on = false;
  PRO.hide = false;
  PRO.stage = 9;
  traffic.abandonAll();
  if (PRO.beam) scene.remove(PRO.beam);
  document.getElementById('skipbtn')?.remove();
  document.getElementById('wake')?.remove();
  log(
    tr(
      '解放軍已攻入萬華，街上到處是哨兵與裝甲車。從現在起，活下去，一區一區奪回來。',
      'PLA troops have entered Wanhua. Sentries and armored vehicles fill the streets. From now on, survive—and reclaim it one district at a time.',
    ),
    '#ffd76a',
  );
}
function updatePrologue(dt: number) {
  if (!PRO.on) return;
  PRO.t += dt;
  const P = player.pos;
  const tot = Math.hypot(PRO.dest[0] - PRO.from[0], PRO.dest[1] - PRO.from[1]) || 1;
  const left = Math.hypot(PRO.dest[0] - P.x, PRO.dest[1] - P.z);
  const prog = 1 - left / tot;
  {
    const ov = document.getElementById('wake');
    if (ov) {
      if (PRO.t > 2.6) ov.classList.add('out');
      if (PRO.t > 4.2) ov.remove();
    }
  }
  if (PRO.stage === 1) {
    while (PRO.msgs < PRO_NEWS.length && PRO.t > PRO_NEWS[PRO.msgs][0]) {
      const [, w, m] = PRO_NEWS[PRO.msgs++];
      phone(w, m);
    }
    // v24.47 act 1 (前兆) plays between the morning's pushes, until the attack
    if (PRO.t > 4.4) actCard(1);
    while (PRO.a1 < STORY_PROLOGUE.length && PRO.t > STORY_PROLOGUE[PRO.a1].sec) playStory(STORY_PROLOGUE[PRO.a1++]);
    $('objective').textContent =
      getLanguage() === 'en'
        ? `🧭 Head to ${PRO.label} (${Math.round(left)} m remaining) | Follow the yellow beam`
        : `🧭 前往${PRO.label}（還有 ${Math.round(left)} m）｜跟著黃色光柱`;
    if (prog > 0.45 || PRO.t > 75 || left < 6) {
      PRO.stage = 2;
      PRO.t = 0;
      emit('alert', { kind: 'alert' });
      traffic.panic();
      roadT.rebuild();
      scrFlash('rgba(200,20,10,.55)', 900);
      phone(
        tr('⚠️ 國家級警報', '⚠️ National emergency alert'),
        tr(
          '飛彈空襲警報！共軍部隊於淡水河沿岸登陸，請立即就近避難，遠離窗戶。',
          'Missile air-raid warning! PLA forces have landed along the Tamsui River. Take shelter nearby immediately and stay away from windows.',
        ),
      );
      log(
        tr(
          '📢 防空廣播：「這不是演習！這不是演習！請民眾立即進入地下室或避難處所……」',
          '📢 Air-raid announcement: This is not a drill! This is not a drill! Get into a basement or shelter immediately...',
        ),
        '#ff8a7a',
      );
      noise(P.x, P.z, 1);
    }
  } else if (PRO.stage === 2) {
    $('objective').textContent = tr('⚠️ 空襲警報！找掩蔽！', '⚠️ Air raid! Take cover!');
    PRO.nb -= dt;
    if (PRO.nb <= 0 && PRO.t < 14) {
      PRO.nb = 1.2 + Math.random() * 1.5;
      const a = Math.random() * 7,
        d = 16 + Math.random() * 34;
      const e = new THREE.Vector3(P.x + Math.cos(a) * d, 2, P.z + Math.sin(a) * d);
      boom(scene, e, 2);
      scrFlash('rgba(255,200,120,.25)', 400);
    }
    if (PRO.t > 5 && PRO.hide) {
      PRO.hide = false;
      phone(
        tr('📱 家族群組', '📱 Family group chat'),
        tr(
          '你在哪？？西園路那邊有軍車開進來了！不要出門！',
          'Where are you?? Military vehicles are coming down Xiyuan Road! Stay inside!',
        ),
      );
      log(
        tr(
          '街口傳來履帶聲——穿著陌生迷彩的士兵封鎖了路口。',
          'Tracks rumble at the corner. Soldiers in unfamiliar camouflage block the intersection.',
        ),
        '#ff8a7a',
      );
    }
    if (PRO.t > 16) endPrologue();
  }
}

// ---------- boot ----------
/** v24.6 block-interior infill of the core (src/map/infill.ts blockInfill); ?blocks=0 turns it off for comparison */
const BLOCKS = {
  on: new URLSearchParams(location.search).get('blocks') !== '0',
  max: Math.max(0, +(new URLSearchParams(location.search).get('blocksmax') ?? 2400) || 0),
  n: 0,
  ms: 0,
};
const coreBlocks = new Map<string, DBld[]>();
/** v23.9 spawn-area frontage infill (src/map/infill.ts): centre near the default spawn, radius, lot cap */
const INFILL = {
  cx: 70,
  cz: 40,
  r: 220,
  // ?infill=N caps the lot count (0 = OSM only), for before/after perf checks
  max: Math.max(0, +(new URLSearchParams(location.search).get('infill') ?? 200) || 0),
};
const prog = async (f: number, msg: string) => {
  const i = document.querySelector('#loadbar i') as HTMLElement | null;
  if (i) i.style.width = Math.round(f * 100) + '%';
  $('loadmsg').textContent = msg;
  await new Promise(r => setTimeout(r, 0));
};
// deferred rooftop dressing, streamed in by distance to the player
const roofJobs: { x: number; z: number; f: () => void; g: THREE.Object3D }[] = [];
function pumpRoofs(px: number, pz: number, budgetMs: number, maxD = 1e9) {
  if (!roofJobs.length) return;
  const t0 = performance.now();
  roofJobs.sort((a, b) => Math.hypot(b.x - px, b.z - pz) - Math.hypot(a.x - px, a.z - pz));
  while (roofJobs.length && performance.now() - t0 < budgetMs) {
    const j = roofJobs[roofJobs.length - 1];
    if (Math.hypot(j.x - px, j.z - pz) > maxD) break;
    roofJobs.pop();
    j.f();
    compact(j.g);
  }
}
async function boot() {
  await prog(0.3, tr('下載萬華地圖資料（OpenStreetMap）…', 'Downloading Wanhua map data (OpenStreetMap)...'));
  const data = await (await fetch(dataUrl(import.meta.env.BASE_URL + 'data/wanhua.json'))).json();
  await district.ready;
  // v24.37 a district index an older service worker kept (core/datav.ts): drop the caches and load again, once a session
  if (district.stale && import.meta.env.PROD) {
    let again = false;
    try {
      again = !!sessionStorage.getItem('dt-data-heal');
      sessionStorage.setItem('dt-data-heal', '1');
    } catch {
      again = true; // (no way to remember having done it: not at all, rather than at every load)
    }
    // (only when the server answers: offline, the cached index is all there is, and wiping the caches would leave the
    // game nothing to start from. sw.js is not in any cache, so an older worker passes this to the network)
    let online = false;
    if (!again)
      try {
        online = (await fetch(import.meta.env.BASE_URL + 'sw.js?probe=' + Date.now(), { cache: 'no-store' })).ok;
      } catch {}
    if (!again && online) {
      await dropGameCaches();
      location.reload();
      return;
    }
    console.warn('district index: not the one this build was made with, even after dropping the caches');
  }
  {
    const [x0, z0, x1, z1] = district.ix.bbox;
    // v24.33 the rings after the first are the districts added to 萬華
    extRings = district.ix.boundary.slice(1);
    const w37 = district.ix.districts?.indexOf('文山區') ?? -1;
    ring37 = w37 > 0 ? w37 : Infinity;
    extBox = [1e9, 1e9, -1e9, -1e9];
    extBoxes = extRings.map(r => {
      let bx = [1e9, 1e9, -1e9, -1e9];
      for (const [x, z] of r) bx = [Math.min(bx[0], x), Math.min(bx[1], z), Math.max(bx[2], x), Math.max(bx[3], z)];
      return bx;
    });
    for (const bx of extBoxes)
      extBox = [
        Math.min(extBox[0], bx[0]),
        Math.min(extBox[1], bx[1]),
        Math.max(extBox[2], bx[2]),
        Math.max(extBox[3], bx[3]),
      ];
    WORLD_B.minx = x0;
    WORLD_B.minz = z0;
    WORLD_B.maxx = x1;
    WORLD_B.maxz = z1;
    // landmark footprints replace the core's generic boxes there
    const R = District.rects(district.ix);
    data.buildings = data.buildings.filter((b: any) => {
      const c = b.p.reduce((a: V2, q: V2) => [a[0] + q[0] / b.p.length, a[1] + q[1] / b.p.length], [0, 0]);
      return !R.some(r => c[0] > r[0] && c[0] < r[2] && c[1] > r[1] && c[1] < r[3]);
    });
    // v23.9 OSM maps few footprints here: fill empty street frontage around the spawn with row-house lots
    data.buildings.push(...frontageInfill(data.buildings, data.roads, { ...INFILL, roadW: ROADW, avoid: R as any }));
    // v24.6 and the empty block interiors of the whole core: rows of walk-ups across 防火巷, cut by 巷. They are
    // built by the district streamer (merged per tile, enterable, every floor) — appended to the core-area tiles
    if (BLOCKS.on) {
      const t0 = performance.now();
      const ix = district.ix;
      const open = [
        ...ix.park.map(q => q.p),
        ...ix.water,
        ...ix.landuse.filter(q => /grass|park|recreation|cemetery|playground/.test(q.t)).map(q => q.p),
      ];
      const bl = blockInfill(data.buildings, data.roads, {
        bbox: [CORE.minx + 4, CORE.minz + 4, CORE.maxx - 4, CORE.maxz - 4],
        roadW: ROADW,
        avoid: R as any,
        open,
        max: BLOCKS.max,
      });
      const T = ix.T;
      for (const b of bl) {
        const c = b.p.reduce((a: V2, q: V2) => [a[0] + q[0] / 4, a[1] + q[1] / 4], [0, 0]);
        const k = Math.floor(c[0] / T) + '_' + Math.floor(c[1] / T);
        (coreBlocks.get(k) || coreBlocks.set(k, []).get(k)!).push(b);
      }
      district.extra = k => coreBlocks.get(k) ?? [];
      BLOCKS.n = bl.length;
      BLOCKS.ms = Math.round(performance.now() - t0);
    }
  }
  await prog(0.45, tr('建造街區…', 'Building neighborhoods...'));
  buildMap(data);
  Object.assign(WORLD, WORLD_B);
  await prog(0.65, tr('佈置出生點附近的室內與巷弄…', 'Furnishing interiors and alleys near the spawn point...'));
  const sv = readSave();
  // ---- detailed blocks around spawn (剝皮寮 / 康定路 / 西門町 edge) ----
  const homes = blds.filter(
    b => !(b as any).fill && b.door && b.type === 'home' && Math.abs(b.c[0]) < 167 && Math.abs(b.c[1]) < 167,
  );
  const fx = {
    rnd,
    pip,
    addSeg: (q: { a: V2; b: V2 }) => addSeg(q),
    bldAt,
    scene,
    utils: { mergeGeometries },
    addCont: (c: any) => {
      const cc: Cont = c;
      conts.push(cc);
    },
  } as any;
  const area = (b: Bld) => (b.maxx - b.minx) * (b.maxz - b.minz);
  const startCands = homes
    .filter(b => area(b) > 70 && area(b) < 400)
    .sort(
      (a, b) =>
        Math.hypot(
          a.c[0] - homes[Math.floor(homes.length / 2)].c[0],
          a.c[1] - homes[Math.floor(homes.length / 2)].c[1],
        ) -
        Math.hypot(
          b.c[0] - homes[Math.floor(homes.length / 2)].c[0],
          b.c[1] - homes[Math.floor(homes.length / 2)].c[1],
        ),
    );
  let start: Bld | null = null;
  for (const c of startCands) {
    if (furnish(c, 'home', fx)) {
      start = c;
      c.detailed = 'home';
      break;
    }
  }
  if (!start) start = homes[0] || blds.find(b => b.door)!;
  spawnC = start.c as V2;
  const near = blds
    .filter(
      b =>
        b !== start &&
        !(b as any).fill &&
        b.door &&
        !b.detailed &&
        Math.hypot(b.c[0] - start!.c[0], b.c[1] - start!.c[1]) < 130,
    )
    .sort(
      (a, b) =>
        Math.hypot(a.c[0] - start!.c[0], a.c[1] - start!.c[1]) - Math.hypot(b.c[0] - start!.c[0], b.c[1] - start!.c[1]),
    );
  const want = [
    'market',
    'store',
    'pharmacy',
    'grocery',
    'hardware',
    'breakfast',
    'betel',
    'grocery',
    'hardware',
    'store',
    'breakfast',
    'betel',
    'pharmacy',
    'grocery',
  ];
  const KIND_SIGN: Record<string, string> = { store: 'store', pharmacy: 'pharmacy' };
  for (const k of want) {
    const cand = near.find(
      b =>
        !b.detailed &&
        (k === 'betel' ? area(b) < 120 : k === 'market' ? area(b) > 220 : area(b) > 50) &&
        furnish(b, k, fx),
    );
    if (cand) {
      cand.detailed = k;
      cand.type = KIND_SIGN[k] || k;
      if (b2sign[k]) setSign(cand, k);
    }
  }
  for (const b of near.slice(0, 60)) if (!b.detailed && area(b) > 40 && furnish(b, 'home', fx)) b.detailed = 'home';
  // remove generic containers inside detailed buildings
  for (let i = conts.length - 1; i >= 0; i--) {
    const c = conts[i];
    if (c.b && c.b.detailed && !c.id.startsWith('x')) {
      c.mesh.parent?.remove(c.mesh);
      conts.splice(i, 1);
    }
  }
  // v23.0 lived-in interiors for every other enterable building (plan + cover now, meshes lazily)
  for (const b of blds) {
    // a ghost's furniture would be invisible walls on the temple square (plans are seeded per building: no shared rnd())
    if (b.detailed || !b.door || (b as any).ghost) continue;
    const P = CL.plan(b, { pip, onRoad: (x, z) => roadDist(x, z) < 5 });
    if (!P) continue;
    (b as any).clut = P;
    for (const sg of P.segs) addSeg({ a: sg.a, b: sg.b, h: sg.h } as Seg, sg.h < 1.3);
  }
  // night market on the nearest named mid-size road
  let bestR: any = null,
    bd = 1e9;
  for (const r of roads) {
    if (!['tertiary', 'residential', 'pedestrian', 'unclassified'].includes(r.t) || r.p.length < 2) continue;
    const d = Math.min(...r.p.map(p => Math.hypot(p[0] - start!.c[0], p[1] - start!.c[1])));
    if (d < bd && d > 15) {
      bd = d;
      bestR = r;
    }
  }
  if (bestR) nightMarket(bestR.p, bestR.t === 'tertiary' ? 9 : 6, fx, 'nm');
  setupArmor(start!.c as V2);
  // v24.16 華西街觀光夜市 over the real pedestrian stretch (桂林路 to 廣州街); search the stalls for food
  {
    const hx = roads.filter(q => q.n === '華西街' && q.t === 'pedestrian');
    const line = hx
      .slice()
      .sort((a, b) => a.p[0][1] - b.p[0][1])
      .filter(q => q.p[q.p.length - 1][1] > 300)
      .flatMap(q => q.p) as V2[];
    if (line.length >= 2) {
      const others = roads.filter(q => !hx.includes(q));
      huaxi = buildHuaxi({
        scene,
        road: line,
        addSeg: (a, b) => addSeg({ a, b }),
        crossing: (x, z) => others.some(q => q.p.some((p: V2) => Math.abs(p[0] - x) < 5 && Math.abs(p[1] - z) < 5)),
      });
      for (const c of huaxi.conts) {
        const ct = makeCont(c.id, c.p, 'crate', undefined, { ...c.items });
        ct.label = c.label;
        (ct.mesh as THREE.Object3D).visible = false;
      }
    }
  }
  // v24.18 東三水街市場: the unnamed lane south of 桂林路, between 西昌街 and 康定路, where the real one is
  {
    const lane = roads.find(
      q => q.t === 'footway' && Math.hypot(q.p[0][0] + 136, q.p[0][1] - 296) < 4 && q.p.length >= 2,
    );
    if (lane) {
      const others = roads.filter(q => q !== lane);
      market = buildMarket({
        scene,
        road: lane.p as V2[],
        addSeg: (a, b) => addSeg({ a, b }),
        crossing: (x, z) => others.some(q => q.p.some((p: V2) => Math.abs(p[0] - x) < 3 && Math.abs(p[1] - z) < 3)),
      });
      for (const c of market.conts) {
        const ct = makeCont(c.id, c.p, 'crate', undefined, { ...c.items });
        ct.label = c.label;
        (ct.mesh as THREE.Object3D).visible = false;
      }
    }
  }
  // v24.15 what can be searched in the temple: the altars are part of its model, so the crates themselves stay unseen
  for (const c of district.landConts) {
    // (101's and the v24.45 landmarks' do not draw from the shared rnd(): the rest of the world stays as it was)
    const ct = makeCont(c.id, c.p, 'crate', undefined, { ...c.items }, /^lmk_(101|sy|dome|tb)_/.test(c.id));
    ct.label = c.label;
    (ct.mesh as THREE.Object3D).visible = false;
  }
  // v24.46 four of them are held by the occupation (map/posts.ts): props, cover and crates (no rnd(): keepRnd)
  for (const l of district.ix?.landmarks || []) {
    if (!(l.kind in POSTS)) continue;
    const P = buildPost(scene, l.kind as PostId, [l.x, l.z], (a, b, h) =>
      addSeg(h == null ? { a, b } : { a, b, h }, h != null && h >= 0.5 && h <= 1),
    );
    posts.push(P);
    for (const c of P.conts) {
      const ct = makeCont(c.id, c.p, 'crate', undefined, { ...c.items }, true);
      ct.label = c.label;
      (ct.mesh as THREE.Object3D).visible = false;
    }
  }
  // v24.44 台北101 is seen beyond the fog from a drone or through a scope (map/t101.ts)
  if (district.t101) {
    district.t101.setLights({ sun, hemi });
    scope.pre = (r, cam) => district.t101!.drawFar(r, cam, (scene.fog as THREE.Fog).color, WX.amt);
  }
  setupRemnants(start!.c as V2);
  setupJapan(start!.c as V2);
  spawnDrivables(start!.c as V2);
  spawnAbandonedArmor(start!.c as V2);
  spawnAbandonedHeli(start!.c as V2);
  setupHeli();
  buildJunctions();
  setupWreckage(start!.c as V2);
  await roadT.init();
  decay = buildDecay({
    scene,
    rnd,
    pip,
    bldAt,
    addSeg: (q, low) => addSeg(q, low),
    merge: mergeGeometries,
    roads,
    blds: liveBlds(),
    RW: ROADW,
    center: start.c,
    R: 140,
    doors: doors.map(d => d.p),
    // v24.13 看板: Ximending and Zhonghua Road are thick with wall billboards, other wide streets have a few
    adRate: (x, z) => (sectorOf(x, z) <= 1 ? 0.55 : 0.1),
  });
  checkpoints = decay.checkpoints;
  setupRecon(start!.c as V2);
  setupRoc();
  alley = buildAlley({
    poles: decay.polePos,
    scene,
    rnd,
    pip,
    bldAt,
    addSeg: (q, low) => addSeg(q, low),
    merge: mergeGeometries,
    roads,
    blds: liveBlds(),
    RW: ROADW,
    center: start.c,
    R: 85,
    doors: doors.map(d => d.p),
  });
  facade = buildFacade({
    scene,
    pip,
    bldAt,
    merge: mergeGeometries,
    roads,
    blds: liveBlds(),
    RW: ROADW,
    center: start.c,
    R: 110,
  });
  console.log('facade', JSON.stringify(facade.stats));
  parks = buildParks({
    scene,
    bldAt,
    merge: mergeGeometries,
    addSeg: (q, low) => addSeg(q, low),
    roadDist,
    center: start.c,
    R: 110,
  });
  console.log('parks', JSON.stringify(parks));
  // v24.25 what grows on the core's open ground, before the navigation grid so that it knows about the fences.
  // In blocks of a few hundred metres, each one draw call: fine enough to leave most of it out, coarse enough for a phone.
  {
    const NB = 4;
    const W = (CORE.maxx - CORE.minx) / NB,
      D = (CORE.maxz - CORE.minz) / NB;
    const all: LotResult = {
      geo: null,
      segs: [],
      stats: { veg: 0, weeds: 0, park: 0, corner: 0, slab: 0, cells: 0, tris: 0 },
      stops: [],
    };
    const mat = lotMaterial();
    for (let a = 0; a < NB; a++)
      for (let b = 0; b < NB; b++) {
        const L = dressLots({
          x0: CORE.minx + a * W,
          x1: CORE.minx + (a + 1) * W,
          z0: CORE.minz + b * D,
          z1: CORE.minz + (b + 1) * D,
          roads: roads.map(r => ({ p: r.p, w: ROADW[r.t.replace('_link', '')] ?? 3 })),
          seed: 11 + a * 5 + b,
          maxTris: 10000,
          taken: (x, z) =>
            !!bldAt(x, z) ||
            onLandmark(x, z) ||
            parks.covers(x, z) ||
            !!huaxi?.covers(x, z) ||
            !!market?.covers(x, z) ||
            Math.hypot(x - start.c[0], z - start.c[1]) < 14,
        });
        for (const k of ['veg', 'weeds', 'park', 'corner', 'slab', 'cells', 'tris'] as const)
          all.stats[k] += L.stats[k];
        all.stops.push(...L.stops);
        if (L.geo) {
          const lm = new THREE.Mesh(L.geo, mat);
          lm.castShadow = LOT_SHADOW;
          lm.receiveShadow = true;
          lm.userData.noChunk = true;
          scene.add(lm);
        }
        for (const q of L.segs) addSeg({ a: q.a, b: q.b }, q.low);
      }
    coreLots = all;
  }
  // navigation grid (built after all collision geometry exists)
  nav = new Nav(
    start.c[0] - NAV_HALF,
    start.c[1] - NAV_HALF,
    start.c[0] + NAV_HALF,
    start.c[1] + NAV_HALF,
    NAV_CELL,
    NAV_BODY,
  );
  setCollisionNav(nav);
  nav.fitAt = bodyFits;
  navQ.length = 0;
  navCur = null;
  nav.rebuild(segs);
  spawnSoldiers(new Set(sv?.dead || []));
  scene.add(rainMesh);
  scene.add(rainFx.group);
  reclaim = new Reclaim({
    scene,
    blds: liveBlds() as any,
    roads,
    roadW: ROADW,
    bldAt,
    pip,
    blocked: (x, z) => !!placeAt(x, z),
    groundY: (x, z) => walkH(x, z),
    sectorOf,
    nSec: SECTORS.length,
    flagTex: rocFlagTex(),
  });
  rainFx.setFronts(arcFronts);
  renderer.domElement.insertAdjacentElement('afterend', rainFx.flashEl);
  setupInformant(start.c as V2, !(sv && sv.inf));
  {
    let best: V2 | null = null;
    for (const r of roads)
      for (const q of r.p)
        if (
          Math.abs(q[1] - start.c[1]) < 250 &&
          q[0] > bounds.minx + 8 &&
          !bldAt(q[0], q[1]) &&
          !bldAt(q[0] + 6, q[1]) &&
          !bldAt(q[0] - 6, q[1]) &&
          (!best || q[0] < best[0])
        )
          best = q;
    if (best) evac = buildEvacZone(scene, best[0], best[1]);
  }
  {
    let n = 0;
    for (let k = 0; k < 400 && n < 3; k++) {
      const a = k * 0.7,
        d = 4 + k * 0.08;
      const q: V2 = [start.c[0] + Math.cos(a) * d, start.c[1] + Math.sin(a) * d];
      if (!bldAt(q[0], q[1]) && !bldAt(q[0] + 0.6, q[1]) && !bldAt(q[0], q[1] + 0.6)) {
        makeBucket('rb' + n++, q);
      }
    }
  }
  const sp = start.door!.p;
  const ip: V2 = [sp[0] + (start.c[0] - sp[0]) * 0.25, sp[1] + (start.c[1] - sp[1]) * 0.25];
  player.pos.set(ip[0], 0, ip[1]);
  if (!sv) {
    makeCont('start', [ip[0] + 0.4, ip[1] + 0.4], 'home', start, {
      knife: 1,
      water: 1,
      plank: 2,
      hammer: 1,
      bandage: 1,
      rice: 1,
    });
  }
  for (const s of sols)
    if (s.state !== 'dead' && s.pos.distanceTo(player.pos) < 25) {
      s.pos.x += 40;
    }
  {
    let k = 0;
    for (const cp of checkpoints)
      for (let g = 0; g < 2; g++) {
        const s = sols[k++];
        if (!s || s.state === 'dead') continue;
        const p: V2 = [cp[0] + (g ? 2.2 : -2.2), cp[1] + (g ? 1 : -1)];
        s.post = p;
        s.pos.set(p[0], 0, p[1]);
        s.sector = sectorOf(p[0], p[1]);
        s.night = false;
      }
  }
  checkSectors(true);
  await prog(0.85, tr('加蓋頂樓（目前街區）…', 'Adding rooftops (current district)...'));
  pumpRoofs(start.c[0], start.c[1], 1e9, 160);
  (window as any).__roofLeft = () => roofJobs.length;
  import('../map/map').then(({ GameMap }) => {
    gmap = new GameMap({
      blds: liveBlds() as any,
      roads: roads as any,
      bounds: WORLD,
      sectors: SECTORS,
      sets: [NSEC, NSEC36],
      areaSet,
      core: CORE,
      sectorOf,
      sectorName: SECTOR_LABEL,
      district: {
        ...district.ix,
        more: async () => (await fetch(dataUrl(import.meta.env.BASE_URL + 'data/district/map.json'))).json(),
      },
      liberated: () => liberated,
      player: () => {
        // (v24.37 down in a station: the street above it, and nothing uncovered there from below)
        const [x, z] = streetPos();
        return { x, z, rot: player.mesh ? player.mesh.rotation.y : 0, under: inMetro(player.pos.z) };
      },
      parks: (parks?.clusters || []) as V2[],
      outposts: () => checkpoints,
      evac: () => (evac ? (evac.pos as V2) : null),
      home: () => start!.c as V2,
      stations: METRO_STOPS.map(st => ({
        n: translateLabel(st.name),
        x: (st.e ?? [[st.x, st.z]])[0][0],
        z: (st.e ?? [[st.x, st.z]])[0][1],
      })),
    });
    // v21.6 北都地下鐵 stations (interior only; walk into an entrance to go down)
    {
      let sd = 2166;
      const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      metro = buildMetro({
        scene,
        addSeg,
        removeSeg,
        snap: (x, z) => {
          for (let rad = 0; rad < 120; rad += 3)
            for (let a = 0; a < 6.28; a += 0.4) {
              const px = x + Math.cos(a) * rad,
                pz = z + Math.sin(a) * rad;
              const rd = roadDist(px, pz);
              if (rd > 3 && rd < 7 && !bldAt(px, pz) && !bldAt(px, pz + 2) && !bldAt(px, pz - 4)) return [px, pz];
            }
          return [x, z];
        },
      });
      for (const st of metro) for (const l of st.loot) makeCont(l.id, l.p, l.type, undefined, rollLoot(l.type, r));
    }
    if (player.inv.rocradio) mapIntelOutposts(tr('解放軍哨點（國軍情資）', 'PLA checkpoint (ROC intelligence)'));
    if (MOBILE) {
      const mb = document.createElement('button');
      mb.id = 'mapbtn';
      mb.textContent = '🗺';
      mb.title = tr('地圖', 'Map');
      mb.style.display = 'none';
      mb.onclick = () => gmap?.toggle();
      document.body.appendChild(mb);
      const cb = document.createElement('button');
      cb.id = 'coverbtn';
      cb.textContent = '🛡';
      cb.title = tr('掩體', 'Cover');
      cb.onclick = () => toggleCover();
      document.body.appendChild(cb);
      initPortraitButtons();
    }
    (window as any).__game && ((window as any).__game.map = gmap);
  });
  // v24.6 split the big core-wide merged meshes into 60 m pieces so off-screen parts are culled (src/core/chunk.ts)
  if (new URLSearchParams(location.search).get('chunk') !== '0')
    chunkStats = chunkify(scene, { instanced: true, icell: 80, iminTris: 42000 }); // v24.25 trees have about twice the triangles now
  compact(scene); // v24.27 once nothing is going to be merged or split any more, and before the first frame draws it
  await prog(1, tr('完成', 'Done'));
  // v22.7.1 watchdog: if the title menu has not appeared shortly after loading, offer a clean reload
  setTimeout(() => {
    const tm = document.getElementById('tmenu');
    if (
      !started &&
      !document.body.classList.contains('selmode') &&
      !document.body.classList.contains('entering-game') &&
      (!tm || !tm.offsetHeight)
    )
      bootRescue(tr('選單沒有出現', 'Menu did not appear'));
  }, 6000);
  const btns = $('btns');
  $('loadmsg').textContent =
    getLanguage() === 'en'
      ? `Map: Wanhua / Ximending (${blds.length} buildings, ${roads.length} streets)`
      : `地圖：萬華・西門町（${blds.length} 棟建築，${roads.length} 條街道）`;
  const findBed = (b: Bld): V2 | null => {
    let r: V2 | null = null;
    const v = new THREE.Vector3();
    scene.traverse(o => {
      if (r || !o.userData.bed) return;
      o.getWorldPosition(v);
      if (pip([v.x, v.z], b.pts)) r = [v.x, v.z];
    });
    return r;
  };
  const nearestBy = (f: (b: Bld) => boolean, from: V2, minD = 0, maxD = 1e9) =>
    blds
      .filter(b => b.door && !(b as any).fill && f(b)) // v23.9 role spawns stay on OSM buildings
      .map(b => [b, Math.hypot(b.c[0] - from[0], b.c[1] - from[1])] as const)
      .filter(([, d]) => d >= minD && d <= maxD)
      .sort((a, b) => a[1] - b[1])[0]?.[0];
  const doorIn = (b: Bld): V2 => {
    const d = b.door!.p;
    return [d[0] + (b.c[0] - d[0]) * 0.2, d[1] + (b.c[1] - d[1]) * 0.2];
  };
  const spawnRole = (r: Role, skip: boolean) => {
    const sc = start!.c as V2;
    let from: V2 = [player.pos.x, player.pos.z];
    let home: Bld = start!;
    const hosp = nearestBy(b => /醫院/.test((b as any).nm), sc);
    if (r.spawn === 'hospital' && hosp) {
      const dorm = nearestBy(b => b.type === 'home' && b !== hosp && area(b) > 50, hosp.c as V2, 25, 160);
      if (dorm) {
        if (!dorm.detailed && furnish(dorm, 'home', fx)) dorm.detailed = 'home';
        home = dorm;
        from = doorIn(dorm);
      }
    }
    if (r.spawn === 'scooter') {
      const d = start!.door!.p;
      const nx = d[0] + (d[0] - sc[0]) * 0.6,
        nz = d[1] + (d[1] - sc[1]) * 0.6;
      if (!bldAt(nx, nz)) from = [nx, nz];
      drive.spawn('delivery', from[0] + 1.2, from[1] + 0.6, 0, Math.random, {
        key: true,
        fuel: 4,
        tyre: 1,
        eng: 1,
        bat: 1,
      });
      log(
        tr('你的外送機車就停在門口，鑰匙在身上。', 'Your delivery scooter is parked outside. You have the key.'),
        '#9cf',
      );
    } else {
      const bed = findBed(home);
      // v21.2: wake beside the bed on whichever side is open floor inside the home and connected to the door
      // (a fixed +x offset put some roles inside the wall next to a bed against the east wall → stuck)
      if (bed) {
        from = doorIn(home);
        for (const [ox, oz] of [
          [0.9, 0],
          [-0.9, 0],
          [0, 0.9],
          [0, -0.9],
          [1.3, 0],
          [-1.3, 0],
          [0, 1.3],
          [0, -1.3],
        ]) {
          const x = bed[0] + ox,
            z = bed[1] + oz;
          if (pip([x, z], home.pts) && walkable(x, z) && escapeCheck(x, z).ok) {
            from = [x, z];
            break;
          }
        }
      }
    }
    player.pos.set(from[0], 0, from[1]);
    if (unstuck()) console.warn('spawn: nudged to a walkable point');
    const dest =
      r.dest === 'hospital' && hosp
        ? hosp
        : r.dest === 'office'
          ? nearestBy(b => /商業大樓|大樓|銀行/.test((b as any).nm), from, 120)
          : r.dest === 'school'
            ? nearestBy(b => /文教|學/.test((b as any).nm) || area(b) > 900, from, 150)
            : r.dest === 'delivery'
              ? nearestBy(b => b.type === 'store' || b.type === 'market', from, 120)
              : nearestBy(b => area(b) > 200, from, 140, 260);
    if (r.skills.streets && gmap) gmap.revealRect(bounds.minx, bounds.minz, bounds.maxx, bounds.maxz);
    if (!skip && dest) startPrologue(from, dest.door!.p as V2, r.destLabel);
  };
  const prepareGame = (load: boolean, gender = 'm', roleId = 'courier', skipIntro = false, picks: MatePick[] = []) => {
    pails = [];
    pailConts = [];
    setMultiplayerSession(!!MP);
    storySaved = load && sv ? sv.story : undefined;
    storyRunner = createStoryRunner(storySaved);
    if (!doorView) {
      buildDoorDeco(scene, doors);
      for (const d of doors as LiveDoor[]) d.open = !isHomeDoor(d);
      doorView = new DoorView(scene);
    }
    if (load && sv) {
      gender = sv.g || 'm';
      roleId = sv.r || (gender === 'f' ? 'nurse' : 'courier');
    }
    ROLE = roleById(roleId);
    player.gender = gender;
    player.rig = spawnRig({ gender, ...ROLE.look[gender as 'm' | 'f'], outfit: ROLE.id });
    player.mesh = player.rig.root;
    if (load && sv) {
      // v24.34 a save made down in the metro when the stations were at z = -7000: they have moved. And again in
      // v24.37 (北投區 reaches z = -18,700, where the stations of v24.34 began): a save marked `ov: 1` was made with
      // them at z = -20000, and the floors upstairs at x = 20000 (before v24.34: x = 6000). v24.37 moves every point of
      // the save that was in one of those spaces (the player, rain buckets and crates left there, where the crowd of a
      // district taken back stood), and only what was in them: a v24.37 save that an older version opened and saved
      // again is marked `ov: 1` with its points where v24.37 puts them, and they stay.
      const fromOld = (q: V2): V2 => {
        if (!Array.isArray(q) || q.length < 2) return q;
        if (!sv.ov) {
          if (q[1] < -6000) return [q[0], q[1] + METRO_Z + 7000];
          if (q[0] > 5000) return [q[0] + UP.UP_O[0] - 6000, q[1]];
        } else if (sv.ov === 1) {
          if (q[1] > -20200 && q[1] < -19800) return [q[0], q[1] + METRO_Z + 20000];
          if (q[0] > 19000 && q[0] < 21000) return [q[0] + UP.UP_O[0] - 20000, q[1]];
        }
        return q;
      };
      sv.p = fromOld(sv.p);
      for (const c of sv.conts || []) if (c[2]) c[2] = fromOld(c[2]);
      const at = sv.surv?.libAt as Record<number, V2> | undefined;
      if (at) for (const k of Object.keys(at)) at[+k] = fromOld(at[+k]);
      player.pos.set(sv.p[0], 0, sv.p[1]);
      Object.assign(player, {
        hp: sv.hp,
        hunger: sv.hu,
        thirst: sv.th,
        fatigue: sv.fa,
        bleed: sv.bl,
        inv: sv.inv,
        equip: sv.eq,
        kills: sv.k,
      });
      gameMin = sv.t;
      storyQuiet = true;
      DAYH = sv.dl || 1;
      if (sv.wx) Object.assign(WX, sv.wx);
      if (sv.ex) UT.ev.ex = 1;
      if (sv.inf) INF = sv.inf;
      if (sv.ut) Object.assign(UT, sv.ut);
      if (sv.surv) surv = sv.surv;
      pails = Array.isArray((surv as any).pails) ? (surv as any).pails : [];
      let backToPack = 0,
        dropMoved = 0;
      const map = new Map<string, any>(sv.conts.map((c: any) => [c[0], c]));
      for (const c of conts) {
        const s = map.get(c.id);
        if (s) c.items = s[1];
        map.delete(c.id);
      }
      map.forEach(c => {
        const id = String(c[0]);
        // core furniture (f…) and upstairs (u…) containers come back when their building is furnished again
        if (/^[fu]\d+_/.test(id)) savedF.set(c[0], c[1]);
        // v23.4 district containers are restored per tile from district.saved (making crates here duplicated them)
        else if (/^t-?\d+_-?\d+:/.test(id)) return;
        else if (id.startsWith('pr'))
          return; // (v24.38 on a rooftop: with the survival state)
        else if (id.startsWith('pb')) {
          // v24.38 a bucket an older version let you leave on a roof (in the space all the floors share) or in a
          // station: back in the pack, with what it caught
          if (UP.isUp(c[2][0]) || inMetro(c[2][1])) {
            player.inv.bucket = (player.inv.bucket || 0) + 1;
            for (const [k, n] of Object.entries((c[1] || {}) as Record<string, number>))
              player.inv[k] = (player.inv[k] || 0) + n;
            backToPack++;
          } else makeBucket(c[0], c[2], c[1]);
        } else if (
          (id === 'airdrop' || /^jpdrop\d+$/.test(id)) &&
          Array.isArray(c[2]) &&
          (UP.isUp(c[2][0]) || inMetro(c[2][1]))
        ) {
          // v24.38 a supply crate (the day-4 drop, or the JSDF's) an older version dropped off the map (the player was
          // upstairs or in a station when it came): it comes down again near the street the player is in, unless it was
          // emptied already. (Math.random: the map's rnd() stream is left as it is)
          if (!Object.keys(c[1] || {}).length) return;
          const s = streetPos();
          let q: V2 | null = null;
          for (let k = 0; !q && k < 200; k++) {
            const a = Math.random() * Math.PI * 2,
              r = 45 + Math.random() * 30;
            const t: V2 = [s[0] + Math.cos(a) * r, s[1] + Math.sin(a) * r];
            if (!bldAt(t[0], t[1]) && !bldAt(t[0] + 1.5, t[1]) && !bldAt(t[0], t[1] + 1.5)) q = t;
          }
          if (q) {
            const k = makeCont(c[0], q, 'crate', undefined, c[1]);
            if (id === 'airdrop') {
              dropCont = k;
              k.label = '空投物資箱';
            } else k.label = '日本空投物資箱';
            dropMoved = 1;
          } else {
            for (const [k, n] of Object.entries((c[1] || {}) as Record<string, number>))
              player.inv[k] = (player.inv[k] || 0) + n;
            dropMoved = 2;
          }
        } else {
          const k = makeCont(c[0], c[2], 'crate', undefined, c[1]);
          // v24.39 a fallen remnant squad's gear keeps its name
          if (id.startsWith('remgear')) k.label = '國軍殘部遺留裝備';
          else if (id.startsWith('mategear')) k.label = '隊友的遺物'; // v24.40
        }
      });
      if (dropMoved)
        log(
          dropMoved === 1
            ? tr(
                '舊版本把空投物資箱丟到了地圖外，現在它落在你附近的街上。',
                'An older version dropped the supply crate off the map. It is now in the street near you.',
              )
            : tr(
                '舊版本把空投物資箱丟到了地圖外，裡面的東西收進背包了。',
                'An older version dropped the supply crate off the map. What was in it is now in your pack.',
              ),
          '#9fd0ff',
        );
      if (backToPack)
        log(
          tr(
            `放在屋頂或站裡的水桶（${backToPack} 個）收回背包了，現在放在屋頂的會留在那棟樓上。`,
            `The bucket(s) left on a roof or in a station (${backToPack}) are back in your pack. One put on a roof now stays on that building.`,
          ),
          '#9fd0ff',
        );
      if (Array.isArray(sv.radio)) radioLog = sv.radio.slice(-200);
      (sv.bar || []).forEach((i: number) => doors[i] && setBarricade(doors[i]));
      // v24.47 the area the resistance raided stays taken back (its soldiers do not all lie in the save's dead list)
      if (typeof INF.lib === 'number' && INF.lib >= 0 && INF.lib < NSEC) liberated.add(INF.lib);
      checkSectors(true);
      conts.forEach(updateVis);
    } else {
      clearSave();
      // (v24.46 what the tiles remembered of the last game goes with it: its dead guards and emptied crates)
      district.saved = {};
      gmap?.reset();
      roadT.reset();
      player.inv = { ...ROLE.inv };
      spawnRole(ROLE, skipIntro);
    }
    // v24.40 the people who started with you: a saved game brings back whoever it has (whatever the URL says, so that
    // opening it with ?mates=0 never drops them); multiplayer has nobody
    if (MP) clearMates();
    else if (load && sv) matesLoad(sv.m);
    else spawnMates(picks);
    matesStart(load);
    $('title').style.display = 'none';
    started = true;
    if (!surv.home) surv.home = [player.pos.x, player.pos.z];
    setupSnipers();
    // v24.4 the Japanese expat knows where the JSDF liaison hides; a saved game keeps the pin once it was learned
    if (ROLE.id === 'jp' || (surv as any).jpKnown || mates.some(m => m.pick.r === 'jp' && m.st !== 2))
      revealLiaison(false);
    {
      // v22.4.1 day 1: mark the home's street door (map pin + a bobbing arrow until you have stepped outside)
      const hb = bldAt(player.pos.x, player.pos.z);
      const hd = hb?.door || doorNear(30);
      if (hd && gameMin < 2 * 1440) {
        gmap?.intel('homeexit', hd.p[0], hd.p[1], 'safe', tr('家門口（出口）', 'Home entrance (exit)'));
        const ar = new THREE.Mesh(
          new THREE.ConeGeometry(0.35, 0.8, 4),
          new THREE.MeshBasicMaterial({ color: 0xffa020, depthTest: false, transparent: true }),
        );
        ar.rotation.x = Math.PI;
        ar.renderOrder = 9;
        ar.position.set(hd.p[0], 3.2, hd.p[1]);
        scene.add(ar);
        exitMark = { m: ar, b: hb || null };
      }
    }
    document.body.classList.add('ingame');
    document.getElementById('startbar')?.remove();
    {
      const mb = document.getElementById('mapbtn');
      if (mb) mb.style.display = '';
    }
    lastHp = player.hp;
    startRainAudio();
    {
      const sp = document.createElement('div');
      sp.id = 'speed';
      sp.innerHTML =
        '<span class="st"></span>' +
        SPEEDS.map((v, i) =>
          getLanguage() === 'en'
            ? `<button data-s="${v}" title="Press ${i + 1}">${v === 1 ? '▶' : v === 3 ? '⏩' : '⏭'} ×${v}</button>`
            : `<button data-s="${v}" title="按 ${i + 1}">${v === 1 ? '▶' : v === 3 ? '⏩' : '⏭'} ×${v}</button>`,
        ).join('') +
        (getLanguage() === 'en' ? `<small>One day = ${DAYH} hours</small>` : `<small>一天 = ${DAYH} 小時</small>`);
      sp.querySelectorAll('button').forEach(
        b => ((b as HTMLElement).onclick = () => setSpeed(+(b as HTMLElement).dataset.s!)),
      );
      $('topright').appendChild(sp);
      renderSpeed();
    }
    PRO.on ||
      log(
        tr(
          '十月某日清晨，解放軍登陸後三天，台北淪陷。萬華的電燈還亮著，水龍頭還有水——但能撐多久？',
          'One October morning, three days after the PLA landed, Taipei has fallen. Wanhua still has lights and running water—but for how long?',
        ),
        '#ffd76a',
      );
    log(
      MOBILE
        ? tr(
            '提示：先按「搜」搜刮身邊的櫥櫃，☰ 開選單。',
            'Tip: tap Loot to search nearby cabinets. Tap ☰ for the menu.',
          )
        : getLanguage() === 'en'
          ? `Tip: search nearby cabinets (${keyLabel('interact')}), then press ${keyLabel('inv')} to open your inventory and equip the cleaver; Esc opens the menu.`
          : `提示：先搜刮身邊的櫥櫃（${keyLabel('interact')}），按 ${keyLabel('inv')} 開背包裝備菜刀；Esc 開選單。`,
      '#ccc',
    );
  };
  // Let the loading surface paint before building the selected survivor, then warm shaders.
  let entering = false;
  const paint = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  const go = async (load: boolean, gender = 'm', roleId = 'courier', skipIntro = false, picks: MatePick[] = []) => {
    if (entering || started) return;
    entering = true;
    const cover = document.createElement('div');
    cover.id = 'entry-loading';
    cover.setAttribute('role', 'status');
    cover.setAttribute('aria-live', 'polite');
    cover.innerHTML = `<div class="entry-spinner" aria-hidden="true"></div><h2>${tr('走進萬華', 'Entering Wanhua')}</h2><p></p>`;
    const status = cover.querySelector('p')!;
    status.textContent = tr('準備倖存者與街區…', 'Preparing your survivor and district…');
    document.body.appendChild(cover);
    document.body.classList.add('entering-game');
    try {
      await paint();
      prepareGame(load, gender, roleId, skipIntro, picks);
      started = false; // No simulation or autosave while shaders are warming.
      status.textContent = tr('準備畫面與光影…', 'Preparing the first frame…');
      camera.position.copy(player.pos).add(CAM_OFF);
      camera.lookAt(player.pos);
      await paint();
      await renderer.compileAsync(scene, camera);
      renderer.render(scene, camera);
      await paint();
      started = true;
      if (MP) await startNet();
      cover.remove();
      document.body.classList.remove('entering-game', 'selmode');
    } catch (error) {
      console.error('Game entry failed', error);
      started = false;
      status.textContent = tr(
        '畫面準備失敗，請重新載入後再試。',
        'Could not prepare the scene. Please reload and try again.',
      );
      const retry = document.createElement('button');
      retry.textContent = tr('重新載入', 'Reload');
      retry.onclick = () => location.reload();
      cover.appendChild(retry);
    }
  };
  // v22.4 title menu: 繼續遊戲 / 新遊戲 / 多人連線 / 設定 / 操作說明 / 製作名單; 新遊戲 and 多人連線 open the role select
  const tm = document.createElement('div');
  tm.id = 'tmenu';
  tm.innerHTML =
    (sv
      ? tr(
          '<button data-a="cont" class="pri">繼續遊戲</button>',
          '<button data-a="cont" class="pri">Continue game</button>',
        )
      : '') +
    (getLanguage() === 'en'
      ? `<button data-a="new"${sv ? '' : ' class="pri"'}>New game</button><button data-a="mp"${MP_ON ? '' : ' class="soon" aria-disabled="true"'}>${MP_ON ? 'Multiplayer' : 'Multiplayer<small> (coming soon)</small>'}</button><button data-a="set">Settings</button><button data-a="help">Controls</button><button data-a="end">Endings</button><button data-a="about">Credits / About</button>`
      : `<button data-a="new"${sv ? '' : ' class="pri"'}>新遊戲</button><button data-a="mp"${MP_ON ? '' : ' class="soon" aria-disabled="true"'}>${MP_ON ? '多人連線' : '多人連線<small>（即將開放）</small>'}</button><button data-a="set">設定</button><button data-a="help">操作說明</button><button data-a="end">結局</button><button data-a="about">製作名單／關於</button>`);
  const showSel = (mp = false) => {
    document.body.classList.add('selmode');
    setSelectionStep(0);
    btns.style.display = '';
    tm.style.display = 'none';
    if (mp) document.getElementById('mpsel')?.scrollIntoView({ block: 'center' });
    document.getElementById('mpsel')?.classList.toggle('hl', mp);
  };
  const showTm = () => {
    MP = null;
    $('title').removeAttribute('data-loading');
    document.body.classList.remove('selmode');
    btns.style.display = 'none';
    tm.style.display = '';
    showTitleLanguage();
  };
  tm.querySelectorAll('button').forEach(
    b =>
      ((b as HTMLElement).onclick = () => {
        const a = (b as HTMLElement).dataset.a;
        if (a === 'cont') go(true);
        else if (a === 'new') {
          if (
            sv &&
            !confirm(
              tr('開始新遊戲會覆蓋目前的存檔，確定？', 'Starting a new game will overwrite your save. Continue?'),
            )
          )
            return;
          showSel();
        } else if (a === 'mp') {
          if (MP_ON) showSel(true);
          else soonToast(tr('多人連線即將開放，敬請期待', 'Multiplayer is coming soon. Stay tuned!'));
        } else if (a === 'set') openSettings();
        else if (a === 'help') openHelp();
        else if (a === 'end') openPanel(tr('🎬 結局', '🎬 Endings'), endingsHtml());
        else openAbout();
      }),
  );
  btns.parentElement!.insertBefore(tm, btns);
  {
    const back = document.createElement('button');
    back.id = 'selback';
    back.textContent = tr('← 返回主選單', '← Return to main menu');
    back.onclick = showTm;
    btns.appendChild(back);
  }
  showTm();
  (window as any).__newGame = () => showSel();
  (window as any).__titleBack = () => document.body.classList.contains('selmode') && showTm();
  const sel = document.createElement('div');
  sel.id = 'charsel';
  const roleDetail = document.createElement('aside');
  roleDetail.id = 'selection-role-detail';
  let selG: 'm' | 'f' = 'm';
  let skipI = false;
  const gsw = document.createElement('div');
  gsw.id = 'gsel';
  gsw.innerHTML = tr(
    `<button data-x="m" class="on">男</button><button data-x="f">女</button><label><input type="checkbox" id="skipintro"> 跳過開場</label>`,
    `<button data-x="m" class="on">Male</button><button data-x="f">Female</button><label><input type="checkbox" id="skipintro"> Skip intro</label>`,
  );
  const mpw = document.createElement('div');
  mpw.id = 'mpsel';
  if (!MP_ON) mpw.style.display = 'none';
  const defB = MPQ.get('mp') || import.meta.env.VITE_MP_SERVER || 'http://localhost:8787';
  mpw.innerHTML =
    getLanguage() === 'en'
      ? `<span>🌐 Multiplayer (experimental, 2–4 players): </span><input id="mpbase" value="" size="22"><button id="mpnew">Create room</button><input id="mpcode" placeholder="Room code" maxlength="5" size="6" value=""><button id="mpjoin">Join</button><em id="mpmsg"></em>`
      : `<span>🌐 多人連線（實驗・2–4 人）：</span><input id="mpbase" value="" size="22"><button id="mpnew">建立房間</button><input id="mpcode" placeholder="房間代碼" maxlength="5" size="6" value=""><button id="mpjoin">加入</button><em id="mpmsg"></em>`;
  (mpw.querySelector('#mpbase') as HTMLInputElement).value = defB;
  (mpw.querySelector('#mpcode') as HTMLInputElement).value = MPQ.get('room') || '';
  const mpScope = document.createElement('p');
  mpScope.textContent = tr(
    '實驗連線：相容合作伺服器統一戰鬥、彈藥與綠色補給箱；劇情與城區模擬尚未共享。不覆寫單機存檔。',
    'Experimental: compatible co-op servers own combat, ammo and green supply crates. Story and city simulation are not shared. Single-player saves are protected.',
  );
  mpw.appendChild(mpScope);
  const mpMsg = (t: string) => {
    (mpw.querySelector('#mpmsg') as HTMLElement).textContent = t;
  };
  (mpw.querySelector('#mpnew') as HTMLElement).onclick = async () => {
    const base = (mpw.querySelector('#mpbase') as HTMLInputElement).value.replace(/\/$/, '');
    mpMsg(tr('建立中…', 'Creating...'));
    try {
      const { Net } = await import('../net/net');
      const code = await new Net(base).create();
      (mpw.querySelector('#mpcode') as HTMLInputElement).value = code;
      MP = { base, code };
      drawMates?.();
      mpMsg(
        getLanguage() === 'en'
          ? `Room ${code} created. Choose a character to start; share the code with friends.`
          : `房間 ${code} 已建立，選角色開始；把代碼給朋友`,
      );
    } catch (e) {
      mpMsg(tr('伺服器連不上：', 'Cannot connect to server: ') + (e as Error).message);
    }
  };
  (mpw.querySelector('#mpjoin') as HTMLElement).onclick = () => {
    const base = (mpw.querySelector('#mpbase') as HTMLInputElement).value.replace(/\/$/, '');
    const code = (mpw.querySelector('#mpcode') as HTMLInputElement).value.trim().toUpperCase();
    if (!/^[A-Z2-9]{5}$/.test(code)) return mpMsg(tr('代碼是 5 碼', 'The code must be 5 characters.'));
    MP = { base, code };
    drawMates?.();
    mpMsg(getLanguage() === 'en' ? `Joining ${code}. Choose a character to start.` : `將加入 ${code}，選角色開始`);
  };
  if (MPQ.get('room')) MP = { base: defB, code: MPQ.get('room')!.toUpperCase() };
  let selR = ROLES[0].id;
  /** v24.40 the people who start with you (step 2), redrawn when the player's own role or sex changes */
  let mateSel: MatePick[] = [];
  let drawMates: (() => void) | null = null;
  const markSel = () => {
    sel.querySelectorAll('.ch').forEach(x => {
      const selected = (x as HTMLElement).dataset.r === selR;
      x.classList.toggle('on', selected);
      x.setAttribute('aria-pressed', String(selected));
    });
    drawMates?.();
    const r = roleById(selR);
    roleDetail.innerHTML = `<span class="selection-eyebrow">${tr('角色檔案', 'SURVIVOR PROFILE')}</span><h3>${r.names[selG === 'm' ? 0 : 1]}・${r.name}</h3><p>${r.blurb}</p><div class="selection-perks">${r.perks.join('・')}</div>`;
    const sb = document.getElementById('startbar');
    if (sb) sb.querySelector('b')!.textContent = `${r.names[selG === 'm' ? 0 : 1]}・${r.name}`;
  };
  const drawSel = () => {
    sel.innerHTML = ROLES.map(r => {
      const o = r.look[selG];
      return getLanguage() === 'en'
        ? `<div class="ch" role="button" tabindex="0" data-g="${selG}" data-r="${r.id}"><img class="pv" alt="" src="${rolePortrait(r.id, selG)}"><b>${r.names[selG === 'm' ? 0 : 1]}・${r.name}</b><small class="ag">${selG === 'm' ? 'Male' : 'Female'}・${r.age[selG === 'm' ? 0 : 1]} years old</small><small class="bl">${r.blurb}</small><small class="pk"><em>${r.perks.join('・')}</em></small></div>`
        : `<div class="ch" role="button" tabindex="0" data-g="${selG}" data-r="${r.id}"><img class="pv" alt="" src="${rolePortrait(r.id, selG)}"><b>${r.names[selG === 'm' ? 0 : 1]}・${r.name}</b><small class="ag">${selG === 'm' ? '男' : '女'}・${r.age[selG === 'm' ? 0 : 1]} 歲</small><small class="bl">${r.blurb}</small><small class="pk"><em>${r.perks.join('・')}</em></small></div>`;
    }).join('');
    sel.querySelectorAll('.ch').forEach(
      el =>
        ((el as HTMLElement).onclick = () => {
          const rid = (el as HTMLElement).dataset.r!;
          selR = rid;
          markSel();
        }),
    );
    sel.querySelectorAll<HTMLElement>('.ch').forEach(
      el =>
        (el.onkeydown = e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            el.click();
          }
        }),
    );
    markSel();
  };
  gsw.querySelectorAll('button').forEach(
    b =>
      ((b as HTMLElement).onclick = () => {
        selG = (b as HTMLElement).dataset.x as 'm' | 'f';
        gsw.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
        drawSel();
      }),
  );
  (gsw.querySelector('#skipintro') as HTMLInputElement).onchange = e => {
    skipI = (e.target as HTMLInputElement).checked;
  };
  drawSel();
  (window as any).__selG = (g: 'm' | 'f') => {
    selG = g;
    gsw.querySelectorAll('button').forEach(x => x.classList.toggle('on', (x as HTMLElement).dataset.x === g));
    drawSel();
  };
  const dl = document.createElement('div');
  dl.id = 'daylen';
  dl.innerHTML =
    tr('<span>新遊戲・一天長度（現實時間）：</span>', '<span>New game · Day length (real time): </span>') +
    [1, 2, 4]
      .map(x =>
        getLanguage() === 'en'
          ? `<button data-h="${x}" class="${x === 1 ? 'on' : ''}">${x} hours${x === 1 ? ' (default)' : ''}</button>`
          : `<button data-h="${x}" class="${x === 1 ? 'on' : ''}">${x} 小時${x === 1 ? '（預設）' : ''}</button>`,
      )
      .join('');
  dl.querySelectorAll('button').forEach(
    b =>
      ((b as HTMLElement).onclick = () => {
        DAYH = +(b as HTMLElement).dataset.h!;
        dl.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      }),
  );
  const h = document.createElement('div');
  h.className = 'selh';
  h.textContent = tr('選擇你的倖存者：', 'Choose your survivor:');
  btns.appendChild(h);
  btns.appendChild(dl);
  btns.appendChild(gsw);
  btns.appendChild(sel);
  btns.appendChild(mpw);
  {
    const sb = document.createElement('div');
    sb.id = 'startbar';
    sb.innerHTML = tr(
      '<span>已選：<b></b></span><button id="startgo">開始遊戲 ▶</button>',
      '<span>Selected: <b></b></span><button id="startgo">Start game ▶</button>',
    );
    (sb.querySelector('#startgo') as HTMLElement).onclick = () => {
      if (selectionStep < 2) setSelectionStep(selectionStep + 1);
      else if (sv && !MP) {
        // v24.47 this page built its world from the save it found: that game's fallen soldiers stayed down (and the
        // areas they held counted as taken back), the starter box at home was left out, the contact was not rolled
        // again. A new game starts on a fresh page instead, with the choices made here.
        if (entering) return;
        entering = true;
        const pick = { g: selG, r: selR, skip: skipI, picks: MATES_ON ? mateSel.slice() : [], dl: DAYH };
        sessionStorage.setItem('dt.newgame', JSON.stringify(pick));
        clearSave();
        location.reload();
      } else void go(false, selG, selR, skipI, MATES_ON && !MP ? mateSel.slice() : []);
    };
    document.body.appendChild(sb);
    markSel();
  }
  let selectionStep = 0;
  const stepper = document.createElement('div');
  stepper.id = 'selection-steps';
  stepper.setAttribute('aria-live', 'polite');
  const summary = document.createElement('div');
  summary.id = 'selection-summary';
  const previous = document.createElement('button');
  previous.id = 'selection-previous';
  previous.textContent = tr('← 上一步', '← Back');
  previous.onclick = () => setSelectionStep(selectionStep - 1);
  btns.insertBefore(stepper, h);
  btns.append(summary);
  $('startbar').insertBefore(previous, $('startgo'));
  const roleStage = document.createElement('div');
  roleStage.id = 'selection-role-stage';
  roleStage.append(gsw, sel, roleDetail);
  btns.appendChild(roleStage);
  const skipLabel = gsw.querySelector('label')!;
  const settings = document.createElement('div');
  settings.id = 'selection-settings';
  settings.append(dl, skipLabel, mpw);
  btns.appendChild(settings);
  if (MATES_ON) {
    // v24.40 who comes with you: any other role (your own role only as the other sex), one card per role
    const matew = document.createElement('div');
    matew.id = 'matesel';
    settings.insertBefore(matew, mpw);
    const cardG: Record<string, 'm' | 'f'> = {};
    let full = 0;
    const flip = (g: 'm' | 'f') => (g === 'm' ? 'f' : 'm');
    drawMates = () => {
      if (MP) {
        matew.innerHTML = `<div class="mates-head"><b>${tr('同行的人', 'Who comes with you')}</b><small>${tr(
          '多人連線時不帶電腦隊友',
          'No computer companions in multiplayer',
        )}</small></div>`;
        return;
      }
      const me: MatePick = { r: selR, g: selG };
      mateSel = mateSel.filter(p => !(p.r === me.r && p.g === me.g));
      const max = mateMax(MOBILE);
      matew.innerHTML =
        `<div class="mates-head"><b>${tr('同行的人', 'Who comes with you')}</b><small>${
          full > 0
            ? tr(`最多 ${max} 位，先取消一位`, `Up to ${max}. Deselect someone first.`)
            : tr(
                `最多 ${max} 位・不選就獨自出發・他們跟你住在一起，帶著自己的背包`,
                `Up to ${max} · choose nobody to go alone · they live with you and bring their own pack`,
              )
        }</small></div>` + '<div class="mates-list"></div>';
      const list = matew.querySelector('.mates-list')!;
      const party = () => [me, ...mateSel];
      for (const R of ROLES) {
        const on = mateSel.find(p => p.r === R.id);
        let g = on ? on.g : (cardG[R.id] ??= flip(selG));
        if (R.id === me.r) g = flip(me.g);
        const p: MatePick = { r: R.id, g };
        const card = document.createElement('div');
        card.className = 'mc' + (on ? ' on' : '');
        card.dataset.r = R.id;
        card.setAttribute('role', 'button');
        card.tabIndex = 0;
        card.setAttribute('aria-pressed', String(!!on));
        const age = R.age[g === 'm' ? 0 : 1];
        card.innerHTML =
          `<img class="pv" alt="" src="${rolePortrait(R.id, g)}"><span class="mt"><b>${mateName(p)}・${R.name}</b><small>${
            getLanguage() === 'en'
              ? `${age} · your ${relation(me, p, on ? party() : [...party(), p])}`
              : `${age} 歲・你的${relation(me, p, on ? party() : [...party(), p])}`
          }</small><small class="mp">${R.perks.join('・')}</small></span>` +
          `<span class="mg">${(['m', 'f'] as const)
            .map(
              x =>
                `<button type="button" data-g="${x}" class="${x === g ? 'on' : ''}"${R.id === me.r && x === me.g ? ' disabled' : ''}>${
                  x === 'm' ? tr('男', 'M') : tr('女', 'F')
                }</button>`,
            )
            .join('')}</span>`;
        const toggle = () => {
          const i = mateSel.findIndex(q => q.r === R.id);
          if (i >= 0) mateSel.splice(i, 1);
          else if (mateSel.length >= max) {
            full = 1;
            drawMates!();
            full = 0;
            (matew.querySelector(`.mc[data-r="${R.id}"]`) as HTMLElement | null)?.focus();
            return;
          } else mateSel.push({ r: R.id, g });
          drawMates!();
          (matew.querySelector(`.mc[data-r="${R.id}"]`) as HTMLElement | null)?.focus();
        };
        card.onclick = toggle;
        card.onkeydown = e => {
          if (e.target !== card) return; // (the 男 / 女 buttons inside work as buttons)
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggle();
          }
        };
        card.querySelectorAll<HTMLButtonElement>('.mg button').forEach(
          b =>
            (b.onclick = e => {
              e.stopPropagation();
              const x = b.dataset.g as 'm' | 'f';
              if (R.id === me.r && x === me.g) return;
              cardG[R.id] = x;
              const q = mateSel.find(q => q.r === R.id);
              if (q) q.g = x;
              drawMates!();
              (matew.querySelector(`.mc[data-r="${R.id}"] .mg button[data-g="${x}"]`) as HTMLElement | null)?.focus();
            }),
        );
        list.appendChild(card);
      }
    };
    drawMates();
  }
  /** v24.40 step 3: who comes with you */
  const mateSummary = () => {
    if (!MATES_ON) return '';
    if (MP)
      return `<div class="selection-mates"><span>${tr('同行', 'With you')}</span><b>${tr('多人連線：不帶電腦隊友', 'Multiplayer: no computer companions')}</b></div>`;
    const me: MatePick = { r: selR, g: selG };
    const party = [me, ...mateSel];
    return `<div class="selection-mates"><span>${tr('同行', 'With you')}</span>${
      mateSel.length
        ? mateSel
            .map(
              p =>
                `<span class="sm"><img alt="" src="${rolePortrait(p.r, p.g)}"><b>${mateLine(me, p, party)}</b></span>`,
            )
            .join('')
        : `<b>${tr('獨自出發', 'Going alone')}</b>`
    }</div>`;
  };
  function setSelectionStep(step: number) {
    selectionStep = Math.max(0, Math.min(2, step));
    btns.dataset.step = String(selectionStep);
    const labels = [tr('選擇角色', 'Survivor'), tr('開局設定', 'Preferences'), tr('確認出發', 'Ready')];
    stepper.innerHTML = labels
      .map(
        (label, i) =>
          `<div class="selection-step ${i === selectionStep ? 'active' : ''}" ${i === selectionStep ? 'aria-current="step"' : ''}><b>0${i + 1}</b><span>${label}</span></div>`,
      )
      .join('');
    h.textContent = labels[selectionStep];
    roleStage.hidden = selectionStep !== 0;
    settings.hidden = selectionStep !== 1;
    summary.hidden = selectionStep !== 2;
    previous.hidden = selectionStep === 0;
    const r = roleById(selR);
    summary.innerHTML = `<div class="selection-identity"><span class="selection-eyebrow">${tr('你的倖存者', 'YOUR SURVIVOR')}</span><img alt="" src="${rolePortrait(r.id, selG)}"><h3>${r.names[selG === 'm' ? 0 : 1]}・${r.name}</h3><p>${r.perks.join('・')}</p>${mateSummary()}</div><div class="selection-departure"><span class="selection-eyebrow">${tr('出發資訊', 'DEPARTURE BRIEF')}</span><h3>${tr('萬華・西門町', 'Wanhua · Ximending')}</h3><div class="selection-fact"><span>${tr('一天長度', 'Day length')}</span><b>${DAYH} ${tr('小時', 'hours')}</b></div><div class="selection-fact"><span>${tr('開場', 'Opening')}</span><b>${skipI ? tr('跳過開場', 'Skip intro') : tr('體驗開場', 'Play intro')}</b></div><small>${tr('出發後才會建立新遊戲；返回不會覆蓋存檔。', 'Your new game begins only when you depart. Going back keeps your save.')}</small></div>`;
    $('startgo').textContent = selectionStep === 2 ? tr('出發 ▶', 'Depart ▶') : tr('下一步 →', 'Next →');
    $('title').scrollTop = 0;
  }
  setSelectionStep(0);
  camera.position.copy(player.pos).add(CAM_OFF);
  camera.lookAt(player.pos);
  addEventListener('beforeunload', save);
  // pause menu 讀檔 reloads straight into the save
  if (sv && sessionStorage.getItem('dt.autoload')) {
    sessionStorage.removeItem('dt.autoload');
    setTimeout(() => go(true), 0);
  }
  // v24.47 a new game chosen on a page that had loaded a save starts here, on a fresh page (see #startgo)
  {
    const ng = sessionStorage.getItem('dt.newgame');
    sessionStorage.removeItem('dt.newgame');
    let o: { g?: string; r?: string; skip?: boolean; picks?: MatePick[]; dl?: number } | null = null;
    try {
      o = ng ? JSON.parse(ng) : null;
    } catch {
      // a broken note: the title menu as usual
    }
    if (o && !sv) {
      if (o.dl) DAYH = o.dl;
      const { g = 'm', r = 'courier', skip = false, picks = [] } = o;
      setTimeout(() => void go(false, g, r, !!skip, Array.isArray(picks) ? picks : []), 0);
    }
  }
  (window as any).__game = {
    ...(STORY_DEBUG
      ? {
          storyEvent: (id: string) => {
            if (!started || dead) return { fired: false, saved: false, reason: 'game not active' };
            const event = storyRunner.runStoryEvent(id);
            if (!event) return { fired: false, saved: false, reason: 'unknown or already fired' };
            log(event.text, '#9fd0ff', 'radio');
            if (NOSAVE) return { fired: true, saved: false, reason: 'saving disabled' };
            try {
              save();
              return { fired: true, saved: true };
            } catch {
              return { fired: true, saved: false, reason: 'save failed' };
            }
          },
        }
      : {}),
    roofStats,
    // v23.9 draw calls / triangles of the last frame + core building counts (density checks)
    fast: FAST,
    rinfo: () => ({
      calls: renderer.info.render.calls,
      tris: renderer.info.render.triangles,
      blds: blds.length,
      fill: blds.filter(b => (b as any).fill).length,
    }),
    // v24.43 draw calls / triangles over the next whole frame (rinfo only sees the last render: the FPV view draws the
    // scene to a target, then puts that on screen)
    frameInfo: () =>
      new Promise<{ calls: number; tris: number }>(res => {
        renderer.info.autoReset = false;
        renderer.info.reset();
        requestAnimationFrame(() => {
          res({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
          renderer.info.autoReset = true;
        });
      }),
    melee: () => ({ attack: playerAttack, sols, trail: swingTrail, rig: player.rig }),
    phone: (w: string, m: string) => phone(w, m),
    save: () => save(),
    radio: () => ({ log: radioLog, bc: BC.bcStats, siren: BC.sirenOn() }),
    siren: (k: 'alert' | 'clear' | 'test') => emit('alert', { kind: k }),
    radioLogHtml: () => radioLogHtml(),
    clutter: () => ({
      stats: CL.clutterStats,
      live: [...clutLive].map(b => [b.id, (b as any).clut.use]),
      conts: conts.filter(c => c.id[0] === 'f').map(c => [c.id, c.label, Object.keys(c.items).length, c.mesh.visible]),
      plans: blds.filter(b => (b as any).clut).map(b => [b.id, (b as any).clut.use, b.c, b.door!.p, b.h]),
    }),
    // v23.3 enterable district buildings of the loaded tiles (door centre, inward normal, use, furnished now?)
    denter: () =>
      [...district.enterables()].map(e => ({
        key: e.key,
        bi: e.bi,
        use: e.use,
        door: e.door.p,
        n: [-e.U[1], e.U[0]],
        c: e.c,
        kind: e.kind ?? null,
        live: !!dClut.get(e)?.g,
        planned: dClut.has(e) ? !!dClut.get(e)!.plan : null,
        conts: conts.filter(
          c =>
            c.id.startsWith(`t${e.key}:`) &&
            +c.id.split(':')[1] >= 1000 + e.bi * 64 &&
            +c.id.split(':')[1] < 1064 + e.bi * 64,
        ).length,
      })),
    indoor: () => indoorAt(player.pos.x, player.pos.z),
    dtiles: () => [...dTile.keys()],
    // v24.1 lazy district furnishing: the nearest candidates (distance to footprint box, in dClut?, planned?)
    dclut: () => {
      const [px, pz] = mapPos();
      return [...district.enterables()]
        .map(e => ({
          k: e.key + '#' + e.bi,
          d: Math.max(e.minx - px, px - e.maxx, e.minz - pz, pz - e.maxz, 0),
          has: dClut.has(e),
          plan: !!dClut.get(e)?.plan,
        }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 8);
    },
    // v23.4 upstairs test hooks: a free spot at the foot of the stairs of the building the player is in
    stairSpot: () => {
      const b = placeAt(player.pos.x, player.pos.z);
      const P = b && groundPlan(b);
      return b && P?.stair ? stairFoot(b, P) : null;
    },
    stairs: () =>
      [
        ...blds.filter(b => (b as any).clut?.stair),
        ...[...dClut.entries()].filter(([, v]) => v.plan?.stair).map(([e]) => e),
      ].map(b => ({
        id: b.id,
        d: isDEnter(b) ? b.key + '#' + b.bi : 'core',
        c: b.c,
        foot: stairFoot(b, groundPlan(b)!),
        top: storeys(b),
      })),
    // v23.6 public buildings in the core: kind, a point just inside the door, furnished now?, its containers
    coreKinds: () =>
      blds
        .filter(b => (b as any).kind && (b as any).clut)
        .map(b => {
          const P = (b as any).clut as CL.Plan;
          return {
            id: b.id,
            kind: (b as any).kind,
            inside: planW(P, 0, 1.3),
            live: !!(b as any).clutG,
            conts: P.conts.map(c => c.label),
          };
        }),
    upToggle: () => upToggle(),
    upState: () =>
      up
        ? {
            up: true,
            land: up.room.land,
            upFoot: up.room.upFoot,
            f: up.f,
            top: up.top,
            roof: !!up.roof,
            sheds: (up.room.sheds ?? []).map(h => h.O),
            // share of the roof under tin houses, and how many solid things stand on it
            cover: (() => {
              const q = up.b.pts as V2[];
              let A = 0;
              for (let i = 0; i < q.length; i++)
                A += q[i][0] * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * q[i][1];
              A = Math.abs(A / 2) || 1;
              let c = 0;
              for (const h of up.room.sheds ?? []) c += (h.ub[1] - h.ub[0] - 0.3) * (h.ub[3] - h.ub[2] - 0.3);
              return { area: A, share: c / A };
            })(),
            solid: up.ro ?? 0,
            inShed: !!roofShed(),
            fy: up.fy,
            off: up.off,
            np: up.np ?? 0,
            furnX: up.furn.matrixWorld.elements[12],
            anchor: up.anchor,
            conts: up.conts.map(c => [c.id, c.label, Object.keys(c.items).length]),
            pieces: up.furn.children.length,
          }
        : { up: false },
    ai: () => ({
      radio,
      stats: aiStats,
      grens,
      sols,
      campT,
      grenCd,
      SQ,
      setGrenCd: (v: number) => (grenCd = v),
      radioCd,
    }),
    OCC,
    CUT,
    escapeCheck,
    unstuck,
    snp: () =>
      snp?.list.map(s => ({
        id: s.id,
        name: s.name,
        j: s.j,
        p: s.p,
        y: s.y,
        dead: s.dead,
        st: s.st,
        door: s.b.door?.p,
        kind: s.kind,
        foot: (s.b as any).clut?.stair ? stairFoot(s.b, (s.b as any).clut) : null,
        top: storeys(s.b),
        level: snpLevel(s),
        shown: !!s.rig?.root.visible,
      })),
    snpLock: () => !!snp?.lock,
    inBld: (x: number, z: number) => !!bldAt(x, z),
    inZone: (x: number, z: number) => !!snp?.inZone(x, z),
    snpLos: (i: number, x: number, z: number) => los(snpEye(snp!.list[i]), [x, z]),
    roof: () => (roofB ? roofB.h : 0),
    roofGo: () => roofToggle(),
    scopeOn: (yaw?: number, pitch?: number) => {
      scopeEnter();
      if (yaw !== undefined) scope.yaw = yaw;
      if (pitch !== undefined) scope.pitch = pitch;
      return scope.on;
    },
    scopeOff: () => scopeExit(),
    scopeFire: () => scopeFire(),
    moral: () => surv.moral || (moral ? 'pending' : ''),
    audio: () => ({ ...AU.auStats, sfx: AU.sfxCtx()?.state }),
    audioFx: AU,
    autoStop: () => {
      AUTO.path = [];
      AUTO.i = 0;
    },
    /** v23.3 follow explicit waypoints with the normal movement + collision */
    autoPath: (pts: V2[]) => {
      AUTO.path = pts;
      AUTO.i = 0;
    },
    autoWalk: () => {
      const p = escapePath(player.pos.x, player.pos.z);
      AUTO.path = p || [];
      AUTO.i = 0;
      return p ? p.length : -1;
    },
    autoState: () => ({
      i: AUTO.i,
      n: AUTO.path.length,
      p: [player.pos.x, player.pos.z],
      inBld: !!bldAt(player.pos.x, player.pos.z),
      road: roadDist(player.pos.x, player.pos.z),
      home: surv.home,
      door: (() => {
        const b = bldAt(surv.home![0], surv.home![1]);
        return b?.door ? b.door.p : null;
      })(),
      nudges,
      cd: (() => {
        const d = doorNear(1.3);
        return !!d && !d.open && !d.barricaded;
      })(),
      prompt: $('prompt').style.display !== 'none' ? $('prompt').textContent : '',
    }),
    spawnTest: (roleId: string, g: string, skip: boolean) => {
      player.gender = g;
      spawnRole(roleById(roleId), skip);
      const e = escapeCheck(player.pos.x, player.pos.z);
      if (!skip) endPrologue();
      return { ...e, nudges, p: [player.pos.x, player.pos.z] };
    },
    district,
    sectorOf,
    SECTORS,
    arcadeAudit: () => arcadeAudit(bldAt),
    roadT,
    traffic,
    drive,
    PRO,
    role: () => ROLE,
    endPrologue: () => endPrologue(),
    map: gmap,
    player,
    sols,
    blds,
    conts,
    nav,
    started: () => started,
    go,
    vehicles,
    decay: () => decay,
    alley: () => alley,
    facade: () => facade,
    setSpeed,
    speed: () => speed,
    // v24.42 the evacuation now (the ending screen, with who comes along)
    evacNow: (mode: 'heli' | 'boat' = 'heli') => doEvac(mode),
    WX,
    airdrop,
    makeBucket,
    noise,
    dayh: () => DAYH,
    evac: () => evac && evac.pos,
    evacOpen,
    doEvac,
    INF: () => INF,
    /** v24.47 catch the contact where they hide (as walking up and pressing E does) */
    talkInformant: () => talkInformant(),
    RV: () => RV,
    infPos: () => infPos,
    elderPos: () => elderPos,
    npcInteract,
    verifyInf,
    setMin: (m: number) => {
      gameMin = m;
    },
    parks: () => parks,
    simRain: (h: number) => {
      WX.int = 1; // tests: a full downpour, as before v24.11
      for (let i = 0; i < h * 20; i++) updateWeather(0.05, 0.05);
    },
    camera,
    CAM_OFF,
    setTime: (m: number) => {
      gameMin = m;
    },
    // v24.1 every building enterable: coverage of doors / furnished plans / stairwells (core and loaded tiles)
    enterStats: () => {
      const core = { n: 0, door: 0, plan: 0, stair: 0, conts: 0, empty: 0, fill: 0, fillDoor: 0 };
      for (const b of liveBlds()) {
        core.n++;
        if ((b as any).fill) core.fill++;
        if (!b.door) continue;
        core.door++;
        if ((b as any).fill) core.fillDoor++;
        const P = (b as any).clut as CL.Plan | undefined;
        if (P || b.detailed) core.plan++;
        if (P?.stair) core.stair++;
        if (P) core.conts += P.conts.length;
        if (P && !P.conts.length) core.empty++;
      }
      return { core, district: district.enterStats() };
    },
    // v24.0 daylight test hook
    light: () => ({
      ...taipeiLight((gameMin / 60) % 24),
      sun: sun.intensity,
      hemi: hemi.intensity,
      fog: '#' + (scene.fog as THREE.Fog).color.getHexString(),
    }),
    start: () => start!.c,
    scene,
    // v24.44 test shots from a free camera (the 101 checks)
    renderer,
    gm: () => gameMin,
    roadDist,
    shotRay,
    sandbags,
    metro: () => metro,
    metroShown,
    metroUse,
    metroBoard,
    shopAt,
    shopUse,
    openShop,
    metroStats,
    svc,
    rideTo,
    openRide,
    UT,
    surv: () => surv,
    SV,
    openSurv,
    closeSurv,
    MB,
    addSeg,
    removeSeg,
    findCover,
    toggleCover,
    coverStats,
    solCover,
    tp: (x: number, z: number) => player.pos.set(x, 0, z),
    // v22.7 portrait-control test hooks
    contNear: () => {
      let b: Cont | null = null,
        bd = 1e9;
      for (const c of conts) {
        const d = Math.hypot(c.p[0] - player.pos.x, c.p[1] - player.pos.z);
        if (d < bd && !bldAt(c.p[0], c.p[1])) ((b = c), (bd = d));
      }
      return b && [b.p[0], b.p[1]];
    },
    pst: () => ({
      eq: player.equip,
      sneak: player.sneak,
      cover: !!player.cover,
      retreat: MB.retreat,
      rn: MB.rn,
      ammo: player.inv.a762n || 0,
      scope: scope.on,
      fire: MB.fire,
    }),
    equipSet: (k: string) => (player.equip = k),
    // v23.5 firing feedback and natural healing (test hooks)
    gun: () => ({
      ...gunStats,
      live: casings.live,
      heat: player.rig.heat,
      fam: player.rig.gunFam,
      model: !!player.rig.gunInner,
      kind: player.rig.weaponKind,
    }),
    regen: () => regenRate(),
    /** test close-ups only: zoom past the player's wheel range */
    zoomTo: (z: number) => {
      zoom = z;
      resize();
    },
    damageSol,
    toggleInv,
    addItem,
    // v24.2 food loop test hooks
    rollLoot: (t: string, seed: number) => {
      let x = seed >>> 0;
      return rollLoot(t, () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
    },
    spoilCarried,
    cookOne,
    POWER_OFF,
    armor: () => armor,
    fpv: () => fpv,
    // v24.43 FPV skyline: what it has built, and the fog now
    skyline: () => ({
      ...(skyline?.stats ?? {}),
      tiles: skyline?.tiles ?? 0,
      on: skyline?.on ?? null,
      fog: [(scene.fog as THREE.Fog).near, (scene.fog as THREE.Fog).far],
    }),
    recon: () => recon,
    ROC,
    roc: () => roc,
    // v24.3 國軍殘部 test hooks
    rem: () =>
      rem && {
        stats: rem.stats,
        squads: rem.squads.map(q => ({
          id: q.id,
          unit: q.unit,
          leader: q.leader,
          p: q.p,
          ang: q.ang,
          alive: rem!.alive(q),
          save: (surv as any).rem[q.id],
          // v24.39 how far each man's fall has gone (1: lying)
          deadT: q.men.map(m => m.rig.deadT),
        })),
      },
    remTalk: () => rem?.talk(),
    // v24.39 a stand-in the soldiers deal with as they will with a teammate (plaOthers): seen, gone after, fired on
    standIn: (x: number, z: number, hp = 100) => {
      const rig = makeRig({ gender: 'm', hair: 0x111111, top: 0x68714a, bottom: 0x4a5234, shoes: 0x1a1a14 });
      rig.root.position.set(x, walkH(x, z), z);
      scene.add(rig.root);
      const S = { hp, hits: 0, melee: 0, spotted: 0, by: [] as number[] };
      const m: PlaMark = {
        id: 'stand' + plaOthers.length,
        me: false,
        p: [x, z],
        sneak: false,
        cover: false,
        light: false,
        inside: !!bldAt(x, z),
        aimH: () => 1.25,
        alive: () => S.hp > 0,
        hurt: (dmg, s, melee) => {
          S.hp -= dmg;
          S.hits++;
          if (melee) S.melee++;
          S.by.push(s.id);
          if (S.hp <= 0) rig.root.rotation.x = -Math.PI / 2;
        },
        spotted: () => S.spotted++,
      };
      plaOthers.push(m);
      standInStats.set(m.id, S);
      return m.id;
    },
    standIns: () => plaOthers.map(m => ({ id: m.id, p: m.p, alive: m.alive(), ...standInStats.get(m.id) })),
    // which soldiers are after whom
    solFoes: () =>
      sols.filter(s => s.state !== 'dead').map(s => ({ id: s.id, state: s.state, foe: s.foe, lastSeen: s.lastSeen })),
    // v24.40 computer teammates: their state (where on the map, in which space), and handles for the checks
    mates: () =>
      mates.map(m => ({
        id: m.id,
        r: m.pick.r,
        g: m.pick.g,
        name: mateName2(m),
        p: [m.pos.x, m.pos.z],
        at: m.mark.p.slice(),
        space: m.car ? 'car' : ['street', 'up', 'metro'][spaceOf(m.pos.x, m.pos.z)],
        st: m.st,
        mode: m.mode,
        rule: m.rule,
        hp: m.hp,
        hunger: m.hunger,
        thirst: m.thirst,
        fatigue: m.fatigue,
        bleed: m.bleed,
        down: m.st === 1 ? m.downT : 0,
        inv: { ...m.inv },
        equip: m.equip,
        kills: m.kills,
        foe: m.foeS ? m.foeS.id : null,
        aiming: m.aiming,
        ti: m.ti,
        sneak: m.sneak,
        sleeping: m.sleeping,
        visible: m.rig.root.visible,
        y: m.rig.root.position.y,
        rp: [m.rig.root.position.x, m.rig.root.position.z],
        left: m.left,
        anim: m.rig.state,
      })),
    matesOut: () => matesOut().map(o => o.id),
    mateGround: (x: number, z: number) => mateGround(x, z),
    mateStats: () => ({ ...MS, trail: mateTrail.pts.length, head: mateTrail.head, len: mateTrail.len }),
    doorsNear: (x: number, z: number, r = 6) =>
      (doors as LiveDoor[])
        .filter(d => Math.hypot(d.p[0] - x, d.p[1] - z) < r)
        .map(d => ({ p: d.p, open: !!d.open, barricaded: !!d.barricaded })),
    doorSet: (x: number, z: number, open: boolean) => {
      const d = (doors as LiveDoor[]).find(d => Math.hypot(d.p[0] - x, d.p[1] - z) < 0.5);
      if (d && !d.barricaded) d.open = open;
      return !!d;
    },
    mateTp: (i: number, x: number, z: number) => {
      const m = mates[i];
      if (!m) return false;
      m.pos.set(x, 0, z);
      m.vel.set(0, 0, 0);
      m.ti = -1;
      return true;
    },
    mateSet: (
      i: number,
      o: Partial<
        Pick<Mate, 'hp' | 'hunger' | 'thirst' | 'fatigue' | 'bleed' | 'mode' | 'rule' | 'downT' | 'inv' | 'left'>
      >,
    ) => !!mates[i] && (Object.assign(mates[i], o), o.inv && (mates[i].equip = pickWeapon(mates[i].inv, ITEMS)), true),
    mateGiveTo: (i: number, k: string, n = 1) => {
      const m = mates[i];
      if (!m) return false;
      m.inv[k] = (m.inv[k] || 0) + n;
      m.equip = pickWeapon(m.inv, ITEMS);
      return true;
    },
    mateDown: (i: number) => !!mates[i] && (mateDown(mates[i], 'test'), true),
    // a mortar round coming down exactly here in half a second
    shellAt: (x: number, z: number) =>
      shells.push({ t: 0.5, p: [x, z], k: WAR.mortar, w: blastFx.warn(x, z, WAR.mortar.core, WAR.mortar.wound) }),
    mateUp: (i: number) => {
      const m = mates[i];
      if (!m || m.st === 2) return false;
      Object.assign(m, { st: 0, hp: 100, bleed: false, downT: 0, ti: -1 });
      m.rig.deadT = 0;
      return true;
    },
    mateSkill: (k: keyof Skills) => teamSkill(k),
    // draw calls of the teammates' figures: the same view drawn with them and without
    mateDraw: () => {
      renderer.render(scene, camera);
      const on = renderer.info.render.calls;
      const vis = mates.map(m => m.rig.root.visible);
      for (const m of mates) m.rig.root.visible = false;
      renderer.render(scene, camera);
      const off = renderer.info.render.calls;
      mates.forEach((m, i) => (m.rig.root.visible = vis[i]));
      return { on, off };
    },
    fogLit: () => (gmap ? (gmap as any).fogA.reduce((n: number, v: number) => n + (v > 0 ? 1 : 0), 0) : -1),
    mateSpotWhy: (x: number, z: number) => {
      const c: V2 = [x, z];
      const pc = placeAt(x, z);
      const why: Record<string, number> = {};
      for (const r of [0.9, 1.3, 1.7])
        for (let a = 0; a < 12; a++) {
          const t = (a / 12) * Math.PI * 2 + 0.4;
          const q: V2 = [x + Math.cos(t) * r, z + Math.sin(t) * r];
          const k = !bodyFits(q[0], q[1])
            ? 'fit'
            : !los(c, q)
              ? 'los'
              : placeAt(q[0], q[1]) !== pc
                ? 'place'
                : spaceOf(q[0], q[1]) === 0 && roadT.barrierAt(q[0], q[1], 1.1)
                  ? 'barrier'
                  : spaceOf(q[0], q[1]) === 0 && roadT.wreckNear(q[0], q[1], 1.4)
                    ? 'wreck'
                    : 'ok';
          why[k] = (why[k] || 0) + 1;
        }
      return { why, spot: mateSpot(c, 0, [c]) };
    },
    matePanel: (i: number) => !!mates[i] && (openMatePanel(mates[i]), true),
    mateKey: (long = false) => {
      if (long) matesRule();
      else matesFollowToggle();
    },
    // v24.4 日本支援 test hooks
    jp: () => jp && { stats: jp.stats, cd: jp.cd, crafts: jp.crafts.length, liaison: liaison?.p ?? null },
    jpCall: (k: JpKind) => jpCall(k),
    jpTalk: () => talkLiaison(),
    chunks: () => chunkStats,
    dstats: () => district.stats,
    blocks: () => ({ ...BLOCKS, tiles: coreBlocks.size }),
    // v24.8 rescue test hooks
    rescue: () => ({ R: rescueState() ?? null, npc: rescueRig?.p ?? null }),
    rescueTalk: () => (rescueNear() ? (rescueTalk(), true) : false),
    // v24.28 every door
    noDoors: () => [...district.noDoors()],
    worldB: () => ({ ...WORLD_B }),
    /** v24.28 every loaded district building, planned: how many have nothing to search, and the small ones */
    doorPlans: () => {
      let n = 0,
        none = 0,
        empty = 0,
        tiny = 0,
        newDoors = 0;
      for (const e of district.enterables()) {
        n++;
        const P = dPlan(e);
        const w = e.ub[1] - e.ub[0],
          d = e.ub[3];
        if (Math.min(w, d) < 3.4) tiny++;
        if (e.via !== undefined) newDoors++;
        if (!P) none++;
        else if (!P.conts.length) empty++;
      }
      return { n, none, empty, tiny, via: newDoors };
    },
    enterNear: (x: number, z: number, r: number) =>
      [...district.enterables()]
        .filter(e => Math.hypot(e.c[0] - x, e.c[1] - z) < r)
        .map(e => ({
          bi: e.bi,
          c: e.c,
          via: e.via,
          door: e.door,
          holes: e.holes,
          edge: e.edge,
          n: e.pts.length,
          pts: e.pts,
        })),
    /** buildings entered through a neighbour: a point just inside each, and a point on open ground outside the neighbour's door */
    viaDoors: () => {
      const all = [...district.enterables()];
      return all
        .filter(e => e.via !== undefined)
        .map(e => {
          let host = all.find(q => q.key === e.key && q.bi === e.via);
          // (the neighbour may itself be reached through another one)
          for (let k = 0; k < 6 && host && host.via !== undefined; k++) {
            const via = host.via;
            host = all.find(q => q.key === e.key && q.bi === via);
          }
          const N: V2 = [-e.U[1], e.U[0]];
          const HN: V2 | null = host ? [-host.U[1], host.U[0]] : null;
          return {
            c: e.c,
            hostDoor: host ? host.door.p : null,
            inside: [e.door.p[0] + N[0] * 0.7, e.door.p[1] + N[1] * 0.7] as V2,
            outside: host && HN ? ([host.door.p[0] - HN[0] * 1, host.door.p[1] - HN[1] * 1] as V2) : null,
            host: !!host,
          };
        });
    },
    // v24.27 memory
    compact: COMPACT,
    release: RELEASE,
    realUp: REAL_UP,
    lit: litStats,
    /** v24.32 fire between upstairs and the street (checks) */
    upFire: () => ({
      aim: (() => {
        ray.setFromCamera(mouse, upCam);
        return ray.ray.intersectPlane(plane, aimSt) ? [aimSt.x, aimSt.z] : null;
      })(),
      exit: (x: number, z: number) => upExit(x, z),
      los: (x: number, z: number) => upLos(x, z),
      /** heights along the line from the player's head to (x, z) at chest height: [distance, line, roof] where blocked */
      trace: (x: number, z: number) => {
        const rx = realX(),
          rz = realZ(),
          ey = up!.fy + 1.4,
          D = Math.hypot(x - rx, z - rz);
        const out: number[][] = [];
        for (let t = 0; t <= D; t += 0.5) {
          const px = rx + ((x - rx) * t) / D,
            pz = rz + ((z - rz) * t) / D,
            y = ey + ((1 - ey) * t) / D;
          const r = roofAt(px, pz);
          if (r > y) out.push([+t.toFixed(1), +y.toFixed(1), +r.toFixed(1), pip([px, pz], up!.b.pts as V2[]) ? 1 : 0]);
        }
        return out.slice(0, 12);
      },
      t: upFireT,
      shot: upShot,
      real: [realX(), realY(), realZ()],
    }),
    upDraw,
    upCam,
    // v24.26 pathfinding
    navStat,
    /** walk this path with a real body: how far along does it get? */
    navWalk: (path: V2[]) => {
      const q = new THREE.Vector3(path[0][0], 0, path[0][1]);
      collide(q, 0.35);
      for (let i = 1; i < path.length; i++) {
        for (let k = 0; k < 400; k++) {
          const dx = path[i][0] - q.x,
            dz = path[i][1] - q.z;
          const L = Math.hypot(dx, dz);
          if (L < 0.4) break;
          q.x += (dx / L) * 0.1;
          q.z += (dz / L) * 0.1;
          collide(q, 0.35);
        }
        if (Math.hypot(path[i][0] - q.x, path[i][1] - q.z) >= 0.4) return i;
      }
      return path.length;
    },
    // v24.25 the empty lots
    lots: () => ({ core: coreLots?.stats ?? null, tiles: district.lotStats }),
    /** one of each kind, for looking at */
    lotStops: () => {
      const seen = new Map<string, number>();
      return (coreLots?.stops ?? []).filter(q => {
        const n = seen.get(q.kind) ?? 0;
        seen.set(q.kind, n + 1);
        return n < 2;
      });
    },
    // v24.24 helicopters
    heli: () => heli,
    heliStat,
    heliSpots: () => heliLots.map(q => ({ id: q.v.id, x: q.v.pos.x, z: q.v.pos.z })),
    camLift: () => camLift,
    roofAt,
    // v24.22 captured armour
    avStat,
    /** how far along a-b a round gets, 0..1 */
    shotClear: (a: V2, b: V2) => shotRay(a, b, 1.9, 1.2, 1.5),
    avStatusNow: () => (drive.cur?.gun ? avStatus(drive.cur.gun) : ''),
    avSpawn: (kind: DKind, x: number, z: number, hd = 0) => {
      let sd = 77;
      const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      return drive.spawn(kind, x, z, hd, r);
    },
    // v24.21 the war gets worse
    war: () => ({ ...warStat, pending: shells.length, fires: warFires.length }),
    WAR,
    warStrike: (id: 'mortar' | 'rocket' | 'srbm' | 'cruise', x: number, z: number) => warStrike(WAR[id], [x, z]),
    warBarrage: (n: number, x: number, z: number) => warBarrage(n, [x, z]),
    warTickNow: (dt: number) => warTick(dt),
    weaponDmg,
    // v24.20 hands and the stations
    losTest: (a: V2, b: V2) => blastReach(a, b),
    grenades: () => grenades.map(g => ({ t: g.t, b: g.b, dud: g.dud })),
    gren: GREN,
    policeBlds: () =>
      liveBlds()
        .filter(b => (b as any).kind === 'police')
        .map(b => ({ id: b.id, c: b.c, door: b.door?.p ?? null })),
    armoryConts: () => conts.filter(c => c.label === '警局槍櫃').map(c => ({ id: c.id, p: c.p, items: c.items })),
    // v24.18 東三水街市場
    market: () =>
      market && {
        bays: market.bays,
        frames: market.frames,
        conts: conts.filter(c => /^sm\d/.test(c.id)).map(c => ({ id: c.id, label: c.label, p: c.p, items: c.items })),
      },
    sectorAt: (i: number) => [SECTORS[i].x, SECTORS[i].z, outerSector(i)],
    // v24.33 the areas of the neighbouring districts (test hooks)
    sectors: () => ({
      campaign: NSEC,
      all: SECTORS.length,
      names: sectorNames,
      lib: [...liberated],
      libN: libN(),
      districts: district.ix?.districts ?? [],
    }),
    garrisonKey: (i: number) => garrisonKey(i),
    /** v24.37 the player is dead (the game stops), the data's version, the posts of a loaded tile's outpost */
    dead: () => dead,
    dataV: () => DATA_V,
    posts: (key: string) => {
      const rec = dTile.get(key);
      if (!rec) return null;
      return rec.sols
        .filter(q => q.post && !q.lmk)
        .map(q => ({
          p: q.post as V2,
          sector: q.sector,
          inside: !!bldAt(q.post![0], q.post![1]) || !!district.enterAt(q.post![0], q.post![1]),
        }));
    },
    /** v24.37 a container by its id (where it stands, what it holds), and where the crowds of areas taken back stand */
    cont: (id: string) => {
      const c = conts.find(q => q.id === id);
      return c ? { p: c.p, items: c.items } : null;
    },
    libAt: () => (surv as any).libAt ?? null,
    /** v24.38 where the war aims, what the sky sees of the player, whether a helicopter would, the day-1 arrow */
    warSpot: (a: number, b: number) => warSpot(a, b),
    skyAt: () => {
      const v = skyPos(new THREE.Vector3());
      return [v.x, v.y, v.z];
    },
    heliCover: () => heliCover(),
    exitMark: () => !!exitMark,
    /** v24.38 the buckets on rooftops, and those out on the roof the player is on */
    pails: () => ({ all: pails.map(q => ({ ...q, items: { ...q.items } })), out: pailConts.map(c => [c.id, c.p]) }),
    /** v24.34 push a body in a straight line against the walls (test hook): where it ends up */
    pushLine: (ax: number, az: number, bx: number, bz: number) => {
      const v = new THREE.Vector3(ax, 0, az);
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25);
      for (let i = 1; i <= n; i++) {
        v.x += (bx - ax) / n;
        v.z += (bz - az) / n;
        collide(v, 0.35);
      }
      return [v.x, v.z];
    },
    /** the garrison of area i is gone, as if each of its soldiers had been shot */
    garrisonWipe: (i: number) => {
      const k = garrisonKey(i);
      if (!k) return false;
      const dead: Record<number, number> = { ...(district.saved[k]?.dead || {}) };
      for (let n = 0; n < GARRISON; n++) dead[n] = 1;
      district.save(k, 'dead', dead);
      checkSectors(false);
      return liberated.has(i);
    },
    // v24.46 the occupation's four posts: where, how many guards stand, taken or not, their crates
    lmkPosts: () =>
      posts.map(P => ({
        id: P.id,
        kind: P.kind,
        O: P.O,
        key: postKey(P),
        guards: P.guards,
        taken: postTaken(P),
        stats: P.stats,
        spawned: sols.filter(s => s.lmk === P.id).length,
        alive: sols.filter(s => s.lmk === P.id && s.state !== 'dead').length,
        conts: conts
          .filter(c => c.id.startsWith(`pst_${P.id}_`))
          .map(c => ({ id: c.id, label: c.label, p: c.p, items: { ...c.items } })),
      })),
    /** every guard of a post is shot (those standing through the usual hit, the rest as an outpost's garrisonWipe) */
    postWipe: (id: string) => {
      const P = posts.find(q => q.id === id);
      if (!P) return false;
      for (const s of sols.filter(q => q.lmk === id && q.state !== 'dead')) damageSol(s, 1000, false);
      const k = postKey(P);
      const dead: Record<number, number> = { ...(district.saved[k]?.dead || {}) };
      P.guards.forEach((_, n) => (dead[POST_TID + n] = 1));
      district.save(k, 'dead', dead);
      postT = 0;
      return true;
    },
    postShade: (x: number, z: number) => postShade(x, z),
    survGroup: () => surv.group.map(g => ({ id: g.id, name: g.name, here: g.here })),
    stash: () => ({ ...surv.stash }),
    mateCount: () => mates.length,
    mapNotes: () => (gmap?.notes || []).map(n => ({ id: n.id, k: n.k, t: n.t, x: n.x, z: n.z })),
    // v24.17 紅樓、剝皮寮
    landmarks: () => ({
      ghosts: blds.filter(b => (b as any).ghost).map(b => [b.id, b.c]),
      list: district.ix?.landmarks ?? [],
      conts: conts.filter(c => /^lmk_[rb]/.test(c.id)).map(c => ({ id: c.id, label: c.label, p: c.p, items: c.items })),
    }),
    // v24.16 華西街
    huaxi: () =>
      huaxi && {
        bays: huaxi.bays,
        frames: huaxi.frames,
        across: huaxi.across,
        conts: conts.filter(c => /^hx\d/.test(c.id)).map(c => ({ id: c.id, label: c.label, p: c.p, items: c.items })),
      },
    // v24.15 the temple: where it is, how heavy, and whether a straight walk is clear of its walls
    temple: () => ({
      ...district.templeStats,
      at: district.ix?.landmarks.find(l => l.kind === 'temple') ?? null,
      conts: conts
        .filter(c => c.label === '供桌' || c.label === '功德箱')
        .map(c => ({ id: c.id, label: c.label, items: c.items })),
    }),
    walkLine: (ax: number, az: number, bx: number, bz: number) => {
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25);
      for (let i = 0; i <= n; i++) {
        const x = ax + ((bx - ax) * i) / n,
          z = az + ((bz - az) * i) / n;
        if (!walkable(x, z)) return [x, z];
      }
      return true;
    },
    cutY: () => CUT.y.value,
    indoorHere: () => indoorAt(player.pos.x, player.pos.z),
    // v24.14 奪回
    reclaim: () =>
      reclaim
        ? {
            ...reclaim.stats,
            s: SECTORS.map((_, i) => ({ ...reclaim!.visible(i), spot: reclaim!.spot(i), wall: reclaim!.wall(i) })),
          }
        : null,
    // v24.12 招牌牆 counts
    signs: () => decay?.signs ?? null,
    // v24.11 rain hooks
    rainfx: () => ({ ...rainFx.stats, flashK: rainFx.flashK, vis: rainFx.group.visible }),
    rainState: () => ({ amt: WX.amt, int: WX.int, soak: WX.soak, umb: umbOpen, sneezes, raining: raining() }),
    lightning: () => rainFx.flash(1),
    /** nearest 騎樓 front to the player: its middle and outward normal */
    arcSpot: () => {
      let best: (typeof arcFronts)[number] | null = null,
        bd = 1e18;
      for (const A of arcFronts) {
        const d = (A.mid[0] - player.pos.x) ** 2 + (A.mid[1] - player.pos.z) ** 2;
        if (d < bd && A.dl > 8) ((bd = d), (best = A));
      }
      return best && { mid: best.mid, nx: best.nx, nz: best.nz, dl: best.dl, n: arcFronts.length };
    },
    soakSim: (n: number, dt = 0.05, gm = 0.05) => {
      for (let i = 0; i < n; i++) soakTick(dt, gm);
      return WX.soak;
    },
    startRain: (int: number, hours = 2) => {
      WX.int = WX.amt = int; // tests: no ramp
      WX.rainUntil = gameMin + 60 * hours;
      WX.rainNext = WX.rainUntil + 600;
    },
    // v24.7 sound counters (garbage truck, temple, thunder)
    sounds: () => ({
      ...AU.auStats,
      templeD: Math.round(SND.templeD),
      temples: templeSpots?.length ?? 0,
      truckDay: SND.truckDay,
      quietDay: SND.quietDay,
      amb: AU.ambState(),
    }),
    // v24.5 street wreckage stats
    wreck: () => ({ ...wreckStats, visible: !!wreck?.visible, live: wreckLive, segs: wreckSegs.length }),
    jpRadio: () => useJpRadio(),
    /** advance only the aircraft by s seconds (tests: the C-2 pass + parachute is ~20 s of game time) */
    jpTick: (s: number) => {
      for (let t = 0; t < s; t += 0.05) jp?.update(0.05);
    },
    remPrompt: () => rem?.prompt(),
    useItem,
    testAT: (k: string) => {
      const a = armor!.list.find(a => !a.dead)!;
      const dir = a.g.position.clone().sub(player.pos).setY(0).normalize();
      fireAT(k, ITEMS[k], dir);
      return a.hp;
    },
    /**
     * v24.38 the cursor over a helicopter (where it is drawn: through upCam upstairs), and k fired at it. The ray is made
     * as the frame loop makes it, from the main camera: fireAT has to aim through upCam itself on a roof
     */
    testATHeli: (k: string, c: { g: THREE.Object3D; hp: number }) => {
      const v = c.g.position.clone().project(up && REAL_UP ? upCam : camera);
      mouse.set(v.x, v.y);
      ray.setFromCamera(mouse, camera);
      fireAT(k, ITEMS[k], new THREE.Vector3(1, 0, 0));
      return c.hp;
    },
    callSupport,
    rocCheck,
    liberate: (n: number) => {
      for (let i = 0; i < NSEC && liberated.size < n; i++)
        if (!liberated.has(i)) {
          for (const q of sols)
            if (q.sector === i) {
              q.state = 'dead';
              q.hp = 0;
              q.mesh.visible = false;
            }
          liberated.add(i);
        }
      rocCheck(false);
    },
    /** v24.47 the story: what has played (act cards, act 1 and act 4 events, endings in this game), the act cards
     *  waiting, the one on screen, and the progress act 4 waits for */
    story: () => ({
      ev: Object.keys(UT.ev).filter(k => /^(act_|act1_|act4_|ending_)/.test(k)),
      queue: actQ.slice(),
      card: document.getElementById('act-card')?.dataset.act ?? null,
      trace: storyTrace.slice(),
      posts: postsBack(),
      lib: libN(),
    }),
    /** v24.47 the endings reached, across games */
    endings: () => readEndings(),
    lastBlast: () => lastBlast,
    shells,
    blastFx,
    SHELL,
    shellDmg,
    lastShellHit: () => lastShellHit,
    launchFPV,
    blast,
    sim: (n: number, dt = 0.05) => {
      for (let i = 0; i < n; i++) {
        update(dt);
        if (fpv?.active) fpv.update(dt);
      }
    },
    // v24.6 how many meshes / materials a building's group holds (fill vs OSM), for the merge work
    bldMeshes: () => {
      const acc = {
        fill: { n: 0, meshes: 0, mats: new Set<string>() },
        osm: { n: 0, meshes: 0, mats: new Set<string>() },
      };
      for (const b of blds) {
        const k = (b as any).fill ? acc.fill : acc.osm;
        k.n++;
        b.group.traverse(o => {
          if ((o as THREE.Mesh).isMesh) {
            k.meshes++;
            const m = (o as THREE.Mesh).material as THREE.Material;
            k.mats.add(m.uuid);
          }
        });
      }
      return {
        fill: {
          n: acc.fill.n,
          perBld: +(acc.fill.meshes / Math.max(1, acc.fill.n)).toFixed(1),
          mats: acc.fill.mats.size,
        },
        osm: { n: acc.osm.n, perBld: +(acc.osm.meshes / Math.max(1, acc.osm.n)).toFixed(1), mats: acc.osm.mats.size },
        sceneMeshes: (() => {
          let n = 0;
          scene.traverse(o => (n += (o as THREE.Mesh).isMesh ? 1 : 0));
          return n;
        })(),
      };
    },
    // v24.5 the road segments within r m: type, width, name, distance
    roadsNear: (r = 60) =>
      roads
        .map(q => ({
          t: q.t,
          n: q.n,
          w: ROADW[q.t.replace('_link', '')] ?? 3,
          d: Math.round(Math.min(...q.p.map(a => Math.hypot(a[0] - player.pos.x, a[1] - player.pos.z)))),
        }))
        .filter(q => q.d < r)
        .sort((a, b) => a.d - b.d),
    roadPt: () => {
      let best: V2 = [player.pos.x, player.pos.z],
        bd = 1e9;
      for (const r of roads)
        if (/primary|secondary|tertiary/.test(r.t))
          for (const q of r.p) {
            const d = Math.hypot(q[0] - player.pos.x, q[1] - player.pos.z);
            if (d < bd && d > 8 && !bldAt(q[0], q[1])) {
              bd = d;
              best = q;
            }
          }
      return best;
    },
    checkpoints: () => checkpoints,
  };
}
/**
 * v24.37 this game's service worker and caches, and nothing else: the address is shared with other games (their
 * workers have other scopes, their caches other names)
 */
async function dropGameCaches() {
  try {
    const base = new URL(import.meta.env.BASE_URL, location.href).href;
    for (const r of (await navigator.serviceWorker?.getRegistrations?.()) || [])
      if (r.scope.startsWith(base)) await r.unregister();
    for (const k of (await caches?.keys?.()) || []) if (k.startsWith('dt-')) await caches.delete(k);
  } catch {}
}
/** v22.7.1 show a 「重新載入」 button that drops the service-worker cache (stale assets after a deploy) */
function bootRescue(why: string) {
  if (document.getElementById('rescue')) return;
  const b = document.createElement('button');
  b.id = 'rescue';
  b.textContent = getLanguage() === 'en' ? `${why}: clear cache and reload` : `${why}：清除快取並重新載入`;
  b.onclick = async () => {
    await dropGameCaches();
    location.reload();
  };
  $('title').appendChild(b);
}
$('title').querySelector('h2')!.textContent =
  getLanguage() === 'en' ? `Occupied Wanhua · Survival Prototype ${VERSION}` : `萬華淪陷區 · 生存原型 ${VERSION}`;
applyBtnSize();
boot().catch(e => {
  console.error(e);
  $('loadmsg').textContent = tr('載入失敗：', 'Loading failed: ') + e;
  bootRescue(tr('載入失敗', 'Loading failed'));
});
loop();
// PWA: offline play after the first load (cache is versioned per deploy in sw.js)
if ('serviceWorker' in navigator && import.meta.env.PROD)
  addEventListener('load', () =>
    navigator.serviceWorker
      .register(import.meta.env.BASE_URL + 'sw.js', { updateViaCache: 'none' })
      .catch(e => console.warn('sw', e)),
  );
