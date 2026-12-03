import { isTap, startsPan } from './gesture.js';
import '../style.css';
import './map.css';
import { decodeGraph, buildAdjacency, findRoute, reachFrom, makeStateGrid, decodeCounties, countyEdges, countyAtPoint, type CountyGrid, type CountyEdges, NO_STATE, type StateGrid, NODE_KIND, EDGE_CLASS, EDGE_FLAG, NODE_FLAG, type Graph, type Route } from '@frontline/data';
import { gunzipSync } from 'fflate';
import { inboxRows, KIND_FILTERS, dayLabel, Inbox, autoSlowTo, clockText, type NoteKind } from './inbox';
import { newPicker, pickerCard, summary } from './orders';
import { loadAway, saveAway, alertText, dueTimes, PageScheduler, briefingHtml, ANDROID_NOTE, type AwaySettings } from './away';
import { Saves } from '../saves';
import { MODES, AGENT_COVER, type Mode, chronicleText, CHAPTERS, GAME_MODES, STAND_NAMES, PATROL_MIN, PATROL_MAX, HOLD, PATROL, immobile, AWAY_CAPS_H, awayTicks, decodeSave, saveWhy } from '@frontline/sim';
import { unitInfo, infoHtml, groupInfoHtml, attackReach } from './info';
import { chainOf, chainLine, groupCol } from './chain';
import { marchPoints, etaText, placeLevel, placeCardHtml, drawPlate, drawBanner, drawEchelon, drawChip, drawFigures, FIGURE_ZOOM, drawBattle, drawFallen, FALLEN_TICKS, hpColor, hpWord } from './present';
import { ARMS, COUNTS, PRESETS, SKIP, DEPOT_KIND, armOf, skipChunks, placeSummary, undoable, unitName, unitsFor, expand, type Placed, type Preset, type Spec } from './testtool';
import { drawStructs, drawSeen, seenLine, modeAt, type Seen } from './structs';
import { CATS, M_PATROL, M_STRIKE, M_RTB, M_CAS, M_INTERCEPT, M_ESCORT, AIM_NAMES, N_BOMBARD, N_BLOCKADE, N_PORT, BUILD_QUEUE_MAX, unitSheet, ROE_NAMES, PRIO_NAMES, corpsKey, domainOf, KINDS, BROKEN, ENV_NAMES, XC_VEHICLE, XC_FOOT, OFFROAD_K, canManeuver, isAir, isShip, CARRIERS, BOARD_M, AIRFIELD_M, TRANSPORT_AIR, REP_HOME, REP_ABROAD, REP_IDENTIFY, REP_CLASSIFY, REP_LOCAL_INTEL, REP_CLEAR, REP_HAZY, hideThreshold, edgeSpeedMs, HQ, RELAY, EW, AWACS, MODULES, LOADOUTS, REARM_HOURS, FIT_M, REMOVE_HOURS, REMOVE_REFUND, slotsOf, fits, MID, BASE, PORT, SYSTEM_NAMES, CITY_REPAIR, NEAR_PLACE_M, BLIND_M, LINK_DOWN, SILENT, ACTIVE, POSTURES, LINK_NAMES, LINK_RELAY, LINK_CUT, LINK_JAMMED, LINK_SILENT, HQ_LINK_M, RELAY_LINK_M, AWACS_LINK_M, PLACE_LINK_M, JAM_M, RELAY_DELAY, RADAR, PROMOTE_COST, SURFACE_SHARE, WORK_KINDS, DISPATCH_FEE, EYE_M, ACTIVE_RANGE, TICK_SECONDS, MISSION_KINDS, quote, FEE, BRANCHES, TECHS, kindUnlocked, STRUCTURES, NEEDS, MAX_LEVEL, maxLevel, hosts, buildCost, buildHours, unitCost, QUEUE_MAX, READINESS, READY_UPKEEP, READY_WHY, WAKE_HOURS, upkeepKind, TAX_RATES, BROKE_MORALE_FLOOR, needs, NO_AMMO_ATTACK, PARTS_LOW, WORN_SPEED, CARGO_MAX, POINTS_PER_M, DEPOT_MAX, RATIONS_PER_H, tierOf, priceOf, saleWhy, TIER_NAMES, TREATY_NAMES, OPINION_NAMES, REASONS, INFLUENCE_NAMES, UNION_AT, ALERT_NAMES, PARADE_COST, CORE, BUY_REP, HOLDER_REP, LOCAL_M, type Nav, type Snapshot, type Industry, PHASES, RELOCATE_COST, type FromWorker, type ToWorker, type Command, ordinal, ECH_NAMES, CAPS, isGround, ENGAGE_M, MOVE, ATTACK, OCCUPY, INTENT_NAMES, INTENT_TIPS, LEAVE_NAMES, INDIRECT } from '@frontline/sim';
import { hasSaved, loadPack, pruneOldPacks } from '../packs.js';
import { paintRelief } from './terrain.js';
import { contactAt, contactCard, contactTrack, drawContactSel, contactName } from './contact';
import { intentOptions, type Tgt } from './orders';
import { tapStop, dragStop, openStop, DRAG_MIN, type Stop } from './sheet';
import { newsRowsOf } from './hub';
import { airSeaRows, airSeaActs, baseRows, sortieNote, PICK_HINT, type AirPick } from './airsea';
import { unseen, awaySummary } from './news';
import { hubHtml, HUB_SCREENS, hubScreenOf, hubTabName, hubUi0, nationName as hubNationName, type HubTab, type HubScreen, type HubCtx } from './hub';
import { profiles, adjacency, defaultChoice, pickMode, toCfg, startHtml, PEACE_STEPS, type StartChoice, type StateProfile } from './onboarding';
import { GUIDED_HINTS, HELP_TOPICS, DAY_TITLES, advanceHints, initialHints, tutorialReport, tutorialRows, type HintState, type Mark } from './hints';

// The OpenStreetMap pack (built in CI) is preferred when the site has it; the committed prototype pack is the fallback.
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then((reg) => { const urls = [location.href, ...performance.getEntriesByType('resource').map((r) => r.name)]; reg.active?.postMessage({ cache: urls }); }).catch(() => {});
// When offline, a copy of the OSM pack saved earlier still counts.
const OSM = './packs/pilot-osm/';
const PACK = (await fetch(OSM + 'pack.json', { method: 'HEAD' }).then((r) => r.ok, () => false)) || (await hasSaved(OSM)) ? OSM : './packs/pilot/';
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('map'), ctx = canvas.getContext('2d') as CanvasRenderingContext2D;

interface Overlay { borders: number[][]; borderState?: number[]; states: { postal: string; name: string; x: number; y: number }[] }

const loading = document.getElementById('loading');
const pack = await loadPack(PACK, (d, t) => { if (loading) loading.textContent = `Loading map data ${(d / 1e6).toFixed(0)} of ${(Math.max(t, d) / 1e6).toFixed(0)} MB`; });
loading?.remove();
const man = pack.manifest, overlay = pack.overlay as Overlay, gbytes = pack.graph;
void pruneOldPacks(PACK, man.graph.checksum);
const t0 = performance.now();
const g: Graph = decodeGraph(gbytes);
const adj = buildAdjacency(g);
const loadMs = Math.round(performance.now() - t0);
const tbytes = gunzipSync(pack.terrainGz);
const elev = new Uint16Array(tbytes.buffer, tbytes.byteOffset, man.terrain.w * man.terrain.h);
const relief = paintRelief(man.terrain, elev), reliefSat = paintRelief(man.terrain, elev, 'sat');
$('attr').textContent = man.attribution; $('credit').textContent = PACK.includes('osm') ? '\u00a9 OpenStreetMap contributors' : 'Prototype data';
$('stats').textContent = `${PACK.includes('osm') ? 'OpenStreetMap data' : 'Prototype data'}: ${g.header.edges.toLocaleString()} road segments, loaded in ${loadMs} ms${pack.fromCache ? ' (saved on this device)' : ''}`;

// Edge index, built once: bounding boxes, edges grouped by road class, and a coarse grid so drawing and tapping only
// touch the roads near the screen (the OSM pack has hundreds of thousands of segments).
const eb = new Float32Array(g.header.edges * 4);
for (let e = 0; e < g.header.edges; e++) {
  let x0 = 1e12, y0 = 1e12, x1 = -1e12, y1 = -1e12;
  for (let k = g.edgeShapeStart[e] as number; k < (g.edgeShapeStart[e + 1] as number); k++) { const x = g.shapeX[k] as number, y = g.shapeY[k] as number; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  eb.set([x0, y0, x1, y1], e * 4);
}
const GRID = 40000; // metres per cell
const gx0 = man.bounds[0] - 1000, gy0 = man.bounds[1] - 1000;
const gw = Math.ceil((man.bounds[2] - gx0 + 1000) / GRID), gh = Math.ceil((man.bounds[3] - gy0 + 1000) / GRID);
/** cell -> edge ids, one index per road class. Edges that span many cells are listed in each. */
const cells: Uint32Array[][] = [];
{
  const lists: number[][][] = [0, 1, 2, 3, 4].map(() => Array.from({ length: gw * gh }, () => []));
  for (let e = 0; e < g.header.edges; e++) {
    const cx0 = Math.max(0, Math.floor(((eb[e * 4] as number) - gx0) / GRID)), cx1 = Math.min(gw - 1, Math.floor(((eb[e * 4 + 2] as number) - gx0) / GRID));
    const cy0 = Math.max(0, Math.floor(((eb[e * 4 + 1] as number) - gy0) / GRID)), cy1 = Math.min(gh - 1, Math.floor(((eb[e * 4 + 3] as number) - gy0) / GRID));
    const L = lists[g.edgeClass[e] as number] as number[][];
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) (L[cy * gw + cx] as number[]).push(e);
  }
  for (const L of lists) cells.push(L.map((a) => Uint32Array.from(a)));
}
const seen = new Uint32Array(g.header.edges);
let stamp = 0;
/** Calls fn for each edge of the class that may be on screen (once each). */
/** A camera over a drawing surface of w x h CSS pixels: the live screen, or the larger cached base layer. */
interface Cam { cx: number; cy: number; scale: number; w: number; h: number }
function eachVisible(cls: number, fn: (e: number) => void, c?: Cam): void {
  stamp++;
  const v = c ?? { cx: cam.cx, cy: cam.cy, scale: cam.scale, w: W, h: H };
  const wx0 = v.cx - v.w / 2 / v.scale, wx1 = v.cx + v.w / 2 / v.scale, wy0 = v.cy - v.h / 2 / v.scale, wy1 = v.cy + v.h / 2 / v.scale;
  const cx0 = Math.max(0, Math.floor((wx0 - gx0) / GRID)), cx1 = Math.min(gw - 1, Math.floor((wx1 - gx0) / GRID));
  const cy0 = Math.max(0, Math.floor((wy0 - gy0) / GRID)), cy1 = Math.min(gh - 1, Math.floor((wy1 - gy0) / GRID));
  const L = cells[cls] as Uint32Array[];
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const a = L[cy * gw + cx] as Uint32Array;
    for (let i = 0; i < a.length; i++) { const e = a[i] as number; if (seen[e] === stamp) continue; seen[e] = stamp; if ((eb[e * 4 + 2] as number) >= wx0 - 10 / v.scale && (eb[e * 4] as number) <= wx1 + 10 / v.scale && (eb[e * 4 + 3] as number) >= wy0 - 10 / v.scale && (eb[e * 4 + 1] as number) <= wy1 + 10 / v.scale) fn(e); }
  }
}
const onScreen = (e: number): boolean => X(eb[e * 4 + 2] as number) > -10 && X(eb[e * 4] as number) < W + 10 && Y(eb[e * 4 + 1] as number) > -10 && Y(eb[e * 4 + 3] as number) < H + 10;
// tunnels and long bridges, drawn over the roads when zoomed in (a pass, tunnel or bridge decides where armies can go)
const tunnels: number[] = [], bridges: number[] = [];
for (let e = 0; e < g.header.edges; e++) { const f = g.edgeFlags[e] as number; if (f & EDGE_FLAG.tunnel) tunnels.push(e); else if (f & EDGE_FLAG.bridge && (g.edgeLen[e] as number) >= 250) bridges.push(e); }
// places (everything that is not a plain junction), sorted once by population for label priority
const placeOrder = [...Array(g.header.nodes).keys()].filter((i) => g.nodeKind[i] !== NODE_KIND.junction).sort((a, b) => (g.nodePop[b] as number) - (g.nodePop[a] as number));

// ---------- camera ----------
const cam = { cx: 0, cy: 0, scale: 1 };
let W = 0, H = 0, dpr = 1, fitScale = 1, coverScale = 1;
const [bx0, by0, bx1, by1] = man.bounds;
function resize(): void {
  dpr = Math.min(devicePixelRatio, 3); W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  fitScale = Math.min(W / (bx1 - bx0), H / (by1 - by0)) * 0.98;
  coverScale = Math.max(W / (bx1 - bx0), H / (by1 - by0)) * 1.02;
}
function fit(): void { cam.cx = (bx0 + bx1) / 2; cam.cy = (by0 + by1) / 2; cam.scale = coverScale; clampCam(); }
/** Keep the view over the data: no panning out into empty space. */
function clampCam(): void {
  const hw = W / 2 / cam.scale, hh = H / 2 / cam.scale;
  cam.cx = bx1 - bx0 <= 2 * hw ? (bx0 + bx1) / 2 : Math.max(bx0 + hw, Math.min(bx1 - hw, cam.cx));
  cam.cy = by1 - by0 <= 2 * hh ? (by0 + by1) / 2 : Math.max(by0 + hh, Math.min(by1 - hh, cam.cy));
}
addEventListener('resize', () => { resize(); clampCam(); dirty = true; });
resize(); fit();
const X = (x: number): number => (x - cam.cx) * cam.scale + W / 2;
const Y = (y: number): number => H / 2 - (y - cam.cy) * cam.scale;
const zoomF = (): number => cam.scale / coverScale;

// ---------- state ----------
let view: 'terrain' | 'sat' | 'dash' = 'terrain';
const homeSet = new Set<number>();
/** Full state name for a state index (the pack lists postal codes). */
const stateName = (i: number): string => overlay.states.find((x) => x.postal === g.header.states[i])?.name ?? g.header.states[i] ?? '?';
let sim: Worker | null = null, snap: Snapshot | null = null, unitMode = false, kindSel = 1, selUnit = -1, simRatio = 60, sideSel = 0, god = false, showSupply = false;
/** Units picked besides `selUnit` (the primary): a drag box, Select all, or Add mode. Empty for a single unit. */
const selSet = new Set<number>();
/** Units sent to meet at one place, merged into a formation when they all stand there. */
let gather: { ids: number[]; ech: number; node: number } | null = null;
let escortMode = false, targetMode = false, addMode = false, boxFrom: [number, number] | null = null, boxTo: [number, number] | null = null, boxTimer = 0;
let supplyKey = '', supplyEdges: number[] = [];
/** Intel mode, and who holds each place (design 6.0c), drawn as rings in Intel mode. */
let showStructs = true;
/** What you have scouted of enemy places: the best reading seen this session (a memory once the sensor leaves) and which are in view now. */
const seenPlaces = new Map<number, Seen>(); let nowSeen = new Set<number>();
let intelMode = false, placeOwner = new Map<number, number>();
const PLACE_CARD = 1 << 20, START_FUNDS = 2000;
let routeMode = false, routeFrom = -1, route: Route | null = null;
let selNode = -1, selEdge = -1;
let dirty = true;
const pills: [string, number, number][] = [];
const css = (): { dark: boolean } => ({ dark: matchMedia('(prefers-color-scheme: dark)').matches });

// ---------- drawing ----------
/** Whether a place of this kind is drawn at this zoom; taps use the same rule so nothing invisible can be hit. */
function placeShown(kind: number, pop: number, z: number, selected: boolean): boolean {
  if (kind === NODE_KIND.pass) return z >= 0.9 || selected;
  if (kind === NODE_KIND.airfield) return z >= 2;
  if (kind === NODE_KIND.base || kind === NODE_KIND.port) return z >= 1.5;
  if (kind === NODE_KIND.town) return z >= (pop > 50000 ? 1.4 : 2.6);
  return true;
}
/** Places actually drawn in the last frame (after crowding), with their screen positions: the tap targets. */
let drawnPlaces: { i: number; x: number; y: number }[] = [];
const CLASS_STYLE: { w: number; col: string; minZ: number }[] = [
  { w: 3.2, col: '#b0302a', minZ: 0 }, { w: 2.2, col: '#d9822b', minZ: 1.8 }, { w: 1.3, col: '#6b5b45', minZ: 3.2 }, { w: 1.6, col: '#3b7ea1', minZ: 0 }, { w: 1, col: '#888', minZ: 4.5 },
];
const KIND_NAME = ['Junction', 'City', 'Town', 'Port', 'Airfield', 'Mountain pass', 'Military base'];

/** The base layer (relief, borders, roads, tunnels and bridges) is the expensive part of a frame and changes only when the camera does,
 * so it is drawn into an off-screen bitmap 30 % larger than the screen on each side. Panning then just moves the bitmap; it is redrawn
 * when the pan leaves it, and, after a zoom, once the fingers have stopped (it is stretched meanwhile). `?nocache` turns it off. */
const BASE_MARGIN = 0.3, USE_CACHE = !new URLSearchParams(location.search).has('nocache');
let base: { cv: HTMLCanvasElement; c: Cam; key: string } | null = null, lastTouch = 0, baseTimer = 0;
const perf = { frames: 0, baseDraws: 0, drawMs: [] as number[], baseMs: [] as number[] };
(window as unknown as { __perf: unknown }).__perf = perf;
/** Test hook: centre on a named place at a zoom (1 is the whole region). */
(window as unknown as { __goto: unknown }).__goto = (name: string, z: number): boolean => { for (let i = 0; i < g.header.nodes; i++) if (g.nodeKind[i] === NODE_KIND.city && g.header.names[g.nodeName[i] as number] === name) { cam.cx = g.nodeX[i] as number; cam.cy = g.nodeY[i] as number; cam.scale = coverScale * z; clampCam(); dirty = true; return true; } return false; };
function drawBase(c: CanvasRenderingContext2D, v: Cam, dark: boolean): void {
  const bx = (x: number): number => (x - v.cx) * v.scale + v.w / 2, by = (y: number): number => v.h / 2 - (y - v.cy) * v.scale, z = v.scale / coverScale;
  c.fillStyle = view === 'dash' ? (dark ? '#08121f' : '#dfe6ee') : '#28507a';
  c.fillRect(0, 0, v.w, v.h);
  const m = man.terrain;
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'low';
  c.globalAlpha = view === 'dash' ? 0.28 : 1;
  c.drawImage(view === 'sat' ? reliefSat : relief, bx(m.x0), by(m.y1), m.w * m.cell * v.scale, m.h * m.cell * v.scale);
  c.globalAlpha = 1;
  // state borders: a pale halo under a darker dashed line, so they read on both dark and bright ground
  for (const pass of [0, 1]) {
    c.strokeStyle = pass === 0 ? (view === 'dash' && !dark ? '#ffffffaa' : '#ffffff66') : view === 'dash' ? (dark ? '#9db6d4' : '#44607f') : '#2a1f14'; c.lineWidth = pass === 0 ? 4 : 1.8; c.setLineDash(pass === 0 ? [] : [7, 3]);
    for (const b of overlay.borders) { c.beginPath(); for (let i = 0; i < b.length; i += 2) { const x = bx(b[i] as number), y = by(b[i + 1] as number); if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); }
  }
  c.setLineDash([]);
  // roads, minor first; segments too short to see are skipped and points under a pixel apart are merged
  const hair = 1.5 / v.scale;
  for (const cls of [EDGE_CLASS.access, EDGE_CLASS.state, EDGE_CLASS.ferry, EDGE_CLASS.highway, EDGE_CLASS.interstate]) {
    const st = CLASS_STYLE[cls] as { w: number; col: string; minZ: number };
    if (z < st.minZ) continue;
    c.strokeStyle = st.col; c.lineWidth = st.w * Math.min(1.8, Math.max(0.7, Math.sqrt(z) * 0.8)); c.lineCap = 'round'; c.lineJoin = 'round';
    c.setLineDash(cls === EDGE_CLASS.ferry ? [5, 4] : []);
    c.beginPath();
    eachVisible(cls, (e) => {
      if (cls !== EDGE_CLASS.interstate && (eb[e * 4 + 2] as number) - (eb[e * 4] as number) < hair && (eb[e * 4 + 3] as number) - (eb[e * 4 + 1] as number) < hair) return;
      const k0 = g.edgeShapeStart[e] as number, k1 = g.edgeShapeStart[e + 1] as number; let px = 0, py = 0;
      for (let k = k0; k < k1; k++) { const x = bx(g.shapeX[k] as number), y = by(g.shapeY[k] as number); if (k === k0) { c.moveTo(x, y); px = x; py = y; } else if (k === k1 - 1 || Math.abs(x - px) + Math.abs(y - py) >= 1.5) { c.lineTo(x, y); px = x; py = y; } }
    }, v);
    c.stroke();
  }
  c.setLineDash([]);
  if (z >= 1.5) {
    const trace = (list: number[]): void => { for (const e of list) { if ((eb[e * 4 + 2] as number) < v.cx - v.w / 2 / v.scale || (eb[e * 4] as number) > v.cx + v.w / 2 / v.scale || (eb[e * 4 + 3] as number) < v.cy - v.h / 2 / v.scale || (eb[e * 4 + 1] as number) > v.cy + v.h / 2 / v.scale) continue; for (let k = g.edgeShapeStart[e] as number; k < (g.edgeShapeStart[e + 1] as number); k++) { const x = bx(g.shapeX[k] as number), y = by(g.shapeY[k] as number); if (k === g.edgeShapeStart[e]) c.moveTo(x, y); else c.lineTo(x, y); } } };
    c.lineCap = 'butt'; c.strokeStyle = '#1b1b1b'; c.lineWidth = 5; c.setLineDash([5, 3]); c.beginPath(); trace(tunnels); c.stroke();
    if (z >= 3) { c.strokeStyle = '#f4f1e8'; c.lineWidth = 6; c.setLineDash([]); c.beginPath(); trace(bridges); c.stroke(); c.strokeStyle = '#555'; c.lineWidth = 1; c.stroke(); }
    c.setLineDash([]);
  }
}
/** Paint the base layer for the current camera onto the screen context, through the cache when it can serve. */
function paintBase(dark: boolean): void {
  if (!USE_CACHE) { const t = performance.now(); drawBase(ctx, { cx: cam.cx, cy: cam.cy, scale: cam.scale, w: W, h: H }, dark); perf.baseMs.push(performance.now() - t); perf.baseDraws++; return; }
  const key = `${view}|${dark}|${dpr}|${W}x${H}`, busy = performance.now() - lastTouch < 160;
  const fresh = (): boolean => !!base && base.key === key && base.c.scale === cam.scale;
  const covers = (): boolean => { if (!base || base.key !== key) return false; const r = cam.scale / base.c.scale, sx = W / 2 + (base.c.cx - cam.cx) * cam.scale, sy = H / 2 - (base.c.cy - cam.cy) * cam.scale; return sx - (base.c.w * r) / 2 <= 0 && sx + (base.c.w * r) / 2 >= W && sy - (base.c.h * r) / 2 <= 0 && sy + (base.c.h * r) / 2 >= H && r > 0.5 && r < 2; };
  if (!(fresh() && covers()) && !(busy && covers())) {
    const t = performance.now(), w = Math.round(W * (1 + 2 * BASE_MARGIN)), h = Math.round(H * (1 + 2 * BASE_MARGIN));
    if (!base || base.cv.width !== Math.round(w * dpr) || base.cv.height !== Math.round(h * dpr)) { const cv = document.createElement('canvas'); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); base = { cv, c: { cx: 0, cy: 0, scale: 1, w, h }, key }; }
    const bc = base.cv.getContext('2d') as CanvasRenderingContext2D; bc.setTransform(dpr, 0, 0, dpr, 0, 0);
    base.c = { cx: cam.cx, cy: cam.cy, scale: cam.scale, w, h }; base.key = key; drawBase(bc, base.c, dark);
    perf.baseMs.push(performance.now() - t); perf.baseDraws++;
  }
  const b = base as NonNullable<typeof base>, r = cam.scale / b.c.scale, sx = W / 2 + (b.c.cx - cam.cx) * cam.scale, sy = H / 2 - (b.c.cy - cam.cy) * cam.scale;
  ctx.imageSmoothingEnabled = true; ctx.drawImage(b.cv, sx - (b.c.w * r) / 2, sy - (b.c.h * r) / 2, b.c.w * r, b.c.h * r);
  if (!fresh()) { clearTimeout(baseTimer); baseTimer = window.setTimeout(() => { dirty = true; }, 180); } // refine after the fingers stop
}
function draw(): void {
  const t0 = performance.now(), dark = css().dark, z = zoomF();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  paintBase(dark);
  if (route) { ctx.strokeStyle = '#1e90ff'; ctx.lineWidth = 5; ctx.beginPath(); for (const e of route.edges) for (let k = g.edgeShapeStart[e] as number; k < (g.edgeShapeStart[e + 1] as number); k++) { const x = X(g.shapeX[k] as number), y = Y(g.shapeY[k] as number); if (k === g.edgeShapeStart[e]) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); }
  if (!snap && showCounties) drawCountyLines();
  drawUnits();
  updateWhere();
  // state names
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (z < 2.2) { ctx.font = '600 15px "Barlow Semi Condensed", system-ui, sans-serif'; for (const s of overlay.states) label(s.name.toUpperCase(), X(s.x), Y(s.y), 0.65); }
  // nodes
  ctx.font = '600 12px "Barlow Semi Condensed", system-ui, sans-serif';
  const placed: [number, number, number, number][] = [];
  const structMode = modeAt(z);
  drawnPlaces = [];
  // collapse crowded places into the biggest one: a smaller place within a few pixels of a bigger one is skipped
  const dots = new Map<number, [number, number][]>();
  const crowded = (x: number, y: number, r: number): boolean => {
    const cx = Math.floor(x / 16), cy = Math.floor(y / 16);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [px, py] of dots.get((cx + a) * 100003 + (cy + b)) ?? []) if (Math.hypot(px - x, py - y) < r) return true;
    return false;
  };
  const markDot = (x: number, y: number): void => { const k = Math.floor(x / 16) * 100003 + Math.floor(y / 16); (dots.get(k) ?? dots.set(k, []).get(k) as [number, number][]).push([x, y]); };
  const free = (x: number, y: number, w: number): boolean => !placed.some(([a, b, c, d]) => x - w / 2 < c && x + w / 2 > a && y - 8 < d && y + 8 > b);
  for (const i of placeOrder) {
    const x = X(g.nodeX[i] as number), y = Y(g.nodeY[i] as number);
    if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
    const kind = g.nodeKind[i] as number, pop = g.nodePop[i] as number;
    if (!placeShown(kind, pop, z, selNode === i)) continue; // cheap checks first: most places are hidden when zoomed out
    if (kind !== NODE_KIND.pass) { if (crowded(x, y, kind === NODE_KIND.city ? 22 : 16)) continue; markDot(x, y); }
    drawnPlaces.push({ i, x, y });
    if (kind === NODE_KIND.pass) { tri(x, y, 6); }
    else if (kind === NODE_KIND.airfield) { ctx.fillStyle = '#556'; ctx.fillRect(x - 3, y - 3, 6, 6); }
    else if (kind === NODE_KIND.base) { ctx.fillStyle = '#4b5d23'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 5, y); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else if (kind === NODE_KIND.port) { ctx.fillStyle = '#1b5e8c'; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke(); }
    else {
      const r = kind === NODE_KIND.city ? 3.5 + Math.min(4, Math.log10(Math.max(1e5, pop) / 1e5) * 4) : 2.5;
      ctx.fillStyle = (g.nodeFlag[i] as number) & NODE_FLAG.capital ? '#ffd24a' : '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
    }
    const nm = g.header.names[g.nodeName[i] as number] as string;
    const showLabel = nm && (kind === NODE_KIND.city || (kind === NODE_KIND.town && z > (pop > 50000 ? 1.8 : 3)) || (kind === NODE_KIND.pass && z > 1.3) || ((kind === NODE_KIND.port || kind === NODE_KIND.airfield) && z > 3.5) || (kind === NODE_KIND.base && z > 2.5));
    const mine = intelMode && snap ? indOf(snap).get(i) : undefined;
    if (mine && nm && kind !== NODE_KIND.pass && z > 0.8) { // own places carry a nameplate with the owner colour and the place level
      const w = ctx.measureText(nm).width + 48; if (free(x, y - 16, w)) { const pw = drawPlate(ctx, x, y - 17, nm, placeLevel(mine), mine.cap === 1, OWNER_COL[0] as string, css().dark); placed.push([x - pw / 2, y - 27, x + pw / 2, y - 7]); ctx.font = '600 12px "Barlow Semi Condensed", system-ui, sans-serif'; ctx.textAlign = 'center'; }
    }
    else if (showLabel) { const w = ctx.measureText(nm).width + 6; if (free(x, y - 12, w)) { label(nm, x, y - 12, 1); placed.push([x - w / 2, y - 20, x + w / 2, y - 4]); } }
    if (showStructs && snap && kind !== NODE_KIND.pass) {
      const po = placeOwner.get(i);
      if (po === 0) drawStructs(ctx, x, y, indOf(snap).get(i), structMode, dark); // what you have built here, at a glance
      else if (po !== undefined && po > 0) { const sn = seenPlaces.get(i); if (sn) drawSeen(ctx, x, y, sn, nowSeen.has(i), structMode, dark); } // enemy places: only what you have scouted
    }
    if (intelMode && kind !== NODE_KIND.pass) { const o = placeOwner.get(i); if (o !== undefined) { ctx.strokeStyle = o === 0 ? '#1e90ff' : '#d33'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, kind === NODE_KIND.city ? 11 : 8, 0, 7); ctx.stroke(); } }
    if (selNode === i) { ctx.strokeStyle = '#1e90ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.stroke(); }
    if (snap && snap.assaults.some((a) => a.node === i)) { // a compound under assault: a red ring that breathes, and the word
      const pulse = 14 + 3 * Math.sin(performance.now() / 250); ctx.strokeStyle = '#ff2a2a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, pulse, 0, 7); ctx.stroke();
      ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ff2a2a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeText('ASSAULT', x, y + 24); ctx.fillText('ASSAULT', x, y + 24); dirty = true;
    }
  }
  if (routeFrom >= 0) { const x = X(g.nodeX[routeFrom] as number), y = Y(g.nodeY[routeFrom] as number); ctx.strokeStyle = '#1e90ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.stroke(); }
  for (const [t, px, py] of pills) paintPill(t, px, py); // arrival times sit above the place names
  pills.length = 0;
  dirty = false; perf.frames++; perf.drawMs.push(performance.now() - t0); if (perf.drawMs.length > 600) perf.drawMs.shift(); if (perf.baseMs.length > 600) perf.baseMs.shift();
}
function label(t: string, x: number, y: number, alpha: number): void {
  ctx.globalAlpha = alpha; ctx.lineWidth = 3.5; ctx.strokeStyle = view === 'dash' && !css().dark ? '#fff' : '#000c'; ctx.lineJoin = 'round'; ctx.strokeText(t, x, y);
  ctx.fillStyle = view === 'dash' && !css().dark ? '#12202e' : '#fff'; ctx.fillText(t, x, y); ctx.globalAlpha = 1;
}
function tri(x: number, y: number, r: number): void { ctx.fillStyle = '#7a2d7a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y + r * 0.8); ctx.lineTo(x - r, y + r * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke(); }
/** One bad frame must never stop the map: report it once and carry on drawing. */
let lastDrawError = 0;
function loop(): void {
  requestAnimationFrame(loop);
  if (!dirty) return;
  try { draw(); } catch (err) {
    dirty = false;
    if (performance.now() - lastDrawError > 5000) { lastDrawError = performance.now(); console.error(err); toast(`The map hit a drawing error (${(err as Error).message}). It keeps running.`); }
  }
}
// the first frame waits for the rest of this module to finish, so draw never touches a value declared further down
requestAnimationFrame(loop);

// ---------- gestures ----------
const pts = new Map<number, { x: number; y: number }>();
let pinch = 0, downAt = 0, panning = false;
let downX = 0, downY = 0, dragFrom = -1, dragPos: [number, number] | null = null, holdTimer = 0, held = false;
/** The own marker nearest a screen point (within 30 px), or -1. */
function markerAt(sx: number, sy: number, not = -1): number {
  if (!snap) return -1; const at = markerLayout(snap); let hit = -1, hd = 30;
  for (let i = 0; i < snap.count; i++) { if (i === not || snap.owner[i] !== 0) continue; const d = Math.hypot((at[i * 2] as number) - sx, (at[i * 2 + 1] as number) - sy); if (d < hd) { hd = d; hit = i; } }
  return hit;
}
canvas.addEventListener('pointerdown', (e) => { try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer that already ended */ } pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) {
    panning = false; downAt = performance.now(); downX = e.clientX; downY = e.clientY; held = false; dragFrom = -1; dragPos = null; clearTimeout(holdTimer); clearTimeout(boxTimer); boxFrom = boxTo = null;
    // press and hold on empty ground, then drag: a selection box (a quick drag still pans)
    if (snap && markerAt(e.clientX, e.clientY) < 0 && !routeMode && !unitMode) boxTimer = window.setTimeout(() => { if (pts.size === 1 && !panning) { boxFrom = [downX, downY]; boxTo = [downX, downY]; held = true; navigator.vibrate?.(12); dirty = true; } }, 420);
    // a banner you already selected can be dragged onto another to merge; holding any grouped banner splits its formation
    const hit = markerAt(e.clientX, e.clientY);
    if (snap && hit >= 0 && snap.id[hit] === selUnit && isGround(snap.kind[hit] as number)) dragFrom = hit;
    if (snap && hit >= 0 && smallFormOf(snap, snap.id[hit] as number)) holdTimer = window.setTimeout(() => { if (pts.size === 1 && !panning && dragPos === null && snap) { const f = topFormOf(snap, snap.id[hit] as number); if (f && f.left === 0) { held = true; post({ kind: 'command', command: { type: 'split', owner: 0, form: f.id } }); toast(`Split ${formName(f)}: ${f.ech === 3 ? 'its battalions stand alone again' : f.ech === 2 ? 'its companies stand alone again' : 'its units are free again'}.`); } } }, 650);
  } });
canvas.addEventListener('pointermove', (e) => {
  const p = pts.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pts.size === 2) {
    const [a, b] = [...pts.values()] as [{ x: number; y: number }, { x: number; y: number }];
    const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch); pinch = d;
  } else {
    if (boxFrom) { boxTo = [e.clientX, e.clientY]; dirty = true; return; }
    // the map stays put until the finger has clearly left the spot it touched, so a shaky tap does not nudge it
    if (dragFrom >= 0 && startsPan(downX, downY, e.clientX, e.clientY)) { dragPos = [e.clientX, e.clientY]; clearTimeout(holdTimer); dirty = true; return; }
    if (!panning && !startsPan(downX, downY, e.clientX, e.clientY)) return;
    if (!panning) { clearTimeout(holdTimer); clearTimeout(boxTimer); panning = true; return; }
    cam.cx -= dx / cam.scale; cam.cy += dy / cam.scale; clampCam(); dirty = true;
  }
  lastTouch = performance.now();
});
const up = (e: PointerEvent): void => {
  const had = pts.has(e.pointerId); pts.delete(e.pointerId); pinch = 0; clearTimeout(holdTimer); clearTimeout(boxTimer);
  if (boxFrom && boxTo) { const [a, b] = [boxFrom, boxTo]; boxFrom = boxTo = null; held = false; dirty = true; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 24) selectBox(a[0], a[1], b[0], b[1]); else toast('Hold on empty ground and drag to draw a selection box.'); return; }
  if (had && pts.size === 0 && dragFrom >= 0 && dragPos && snap) {
    const to = markerAt(e.clientX, e.clientY, dragFrom), from = snap.id[dragFrom] as number; dragFrom = -1; dragPos = null; dirty = true;
    if (to >= 0) dragMerge(from, snap.id[to] as number);
    return;
  }
  dragFrom = -1; dragPos = null;
  if (had && held) { held = false; return; }
  if (had && pts.size === 0 && isTap(downX, downY, e.clientX, e.clientY, performance.now() - downAt)) tap(e.clientX, e.clientY); };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); pinch = 0; clearTimeout(boxTimer); boxFrom = boxTo = null; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
function zoomAt(sx: number, sy: number, f: number): void {
  const ns = Math.max(fitScale, Math.min(fitScale * 160, cam.scale * f)), wx = (sx - W / 2) / cam.scale + cam.cx, wy = cam.cy - (sy - H / 2) / cam.scale;
  cam.scale = ns; cam.cx = wx - (sx - W / 2) / ns; cam.cy = wy + (sy - H / 2) / ns; clampCam(); dirty = true; lastTouch = performance.now();
}

// ---------- selection ----------
function tap(sx: number, sy: number): void {
  let bestN = -1, bd = 44;
  // only what was drawn can be hit: below 4x every place shown last frame, above it also plain junctions (to place units)
  // priority: a place within a generous reach (44 px) always beats a junction, however close the junction is
  const z = zoomF();
  if (dirty) draw();
  for (const p of drawnPlaces) { const d = Math.hypot(p.x - sx, p.y - sy); if (d < bd) { bd = d; bestN = p.i; } }
  if (bestN < 0) bd = 28;
  if (bestN < 0 && z >= 4) for (let i = 0; i < g.header.nodes; i++) {
    if (g.nodeKind[i] !== NODE_KIND.junction) continue;
    const d = Math.hypot(X(g.nodeX[i] as number) - sx, Y(g.nodeY[i] as number) - sy);
    if (d < bd) { bd = d; bestN = i; }
  }
  if (unitMode) { unitTap(sx, sy, bestN); return; }
  if (!routeMode && snap && playTap(sx, sy, bestN)) return;
  if (intelMode && !routeMode && bestN < 0 && sg) { selNode = -1; selCounty = 0; { const c = cgrid && showCounties ? countyAtPoint(cgrid, (sx - W / 2) / cam.scale + cam.cx, cam.cy - (sy - H / 2) / cam.scale) : 0; selCounty = c; intelCard(sg.at((sx - W / 2) / cam.scale + cam.cx, cam.cy - (sy - H / 2) / cam.scale), c ? countyCardHtml(c) : ''); dirty = true; } return; }
  if (routeMode && bestN >= 0) {
    if (routeFrom < 0 || route) { routeFrom = bestN; route = null; selNode = -1; showCard(`<h3>Route</h3><span class="k">Now tap the destination.</span>`); }
    else { route = findRoute(g, adj, routeFrom, bestN); selNode = bestN; showRoute(routeFrom, bestN); }
    dirty = true; return;
  }
  selNode = bestN; selEdge = -1;
  if (bestN < 0) {
    let be = -1, bed = 14;
    for (let cls = 0; cls < 5; cls++) {
      if (zoomF() < (CLASS_STYLE[cls] as { minZ: number }).minZ) continue;
      eachVisible(cls, (e) => {
      for (let k = g.edgeShapeStart[e] as number; k + 1 < (g.edgeShapeStart[e + 1] as number); k++) {
        const ax = X(g.shapeX[k] as number), ay = Y(g.shapeY[k] as number), bx = X(g.shapeX[k + 1] as number), by = Y(g.shapeY[k + 1] as number);
        const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((sx - ax) * vx + (sy - ay) * vy) / L2));
        const d = Math.hypot(sx - (ax + vx * t), sy - (ay + vy * t)); if (d < bed) { bed = d; be = e; }
      }
      });
    }
    selEdge = be;
  }
  if (selNode >= 0) { if (snap && placeTierOf(selNode) >= 0) placeCard(selNode); else showNode(selNode); } else if (selEdge >= 0) showEdge(selEdge); else if (!routeMode && countyTap(sx, sy)) return; else { selCounty = 0; $('card').hidden = true; }
  dirty = true;
}
const row = (k: string, v: string): string => `<tr><td class="k">${k}</td><td>${v}</td></tr>`;
const hm = (h: number): string => { const m = Math.round(h * 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
let cardFor = -1, xcMode = false, moreOpen = false, detOpen = false, actsOpen = false;
const picker = newPicker();
/** The sheet stop of the card on screen (see sheet.ts). A new subject opens at peek for things on the map, half for lists. */
function applyStop(s: Stop): void { $('card').dataset['stop'] = s; }
function showCard(html: string, unit = -1, acts = ''): void {
  const c = $('card'), fresh = c.hidden || cardFor !== unit; delete c.dataset['contact'];
  // a live card (the selected unit) only rewrites its body and buttons, each only when it changed, so buttons stay put under a finger
  if (unit >= 0 && unit === cardFor && !c.hidden) {
    const b = c.querySelector('.body'), a = c.querySelector('.acts');
    if (b && b.innerHTML !== html) b.innerHTML = html;
    if (a && a.innerHTML !== acts) a.innerHTML = acts;
    return;
  }
  cardFor = unit; c.innerHTML = `<div class="grab" role="button" aria-label="Resize card"></div><button class="x" aria-label="Close">×</button><div class="body">${html}</div><div class="acts">${acts}</div>`; c.hidden = false;
  if (fresh || !c.dataset['stop']) applyStop(openStop(unit >= 0 ? 'thing' : 'list'));
}
{
  const card = $('card'); let y0 = 0, drag = false, onGrab = false, moved = false, pid = -1;
  // the handle and the header (title row) both drag the sheet; a short tap on the header is left to the click handler below
  const dragStart = (t: HTMLElement): boolean => !!t.closest('.grab, .body > h3:first-child') && !t.closest('button, a, input, select, summary, .x');
  const finish = (e: PointerEvent, cancelled: boolean): void => {
    if (!drag || e.pointerId !== pid) return; drag = false;
    const dy = e.clientY - y0;
    if (cancelled && Math.abs(dy) < DRAG_MIN) return;
    if (!onGrab && Math.abs(dy) < DRAG_MIN) return; // a tap on the header: the click handler steps up
    moved = true; setTimeout(() => { moved = false; }, 350);
    const r = dragStop((card.dataset['stop'] as Stop) || 'half', dy);
    if (r === 'close') card.querySelector<HTMLElement>('.x')?.click(); else applyStop(r);
  };
  card.addEventListener('pointerdown', (e) => { const t = e.target as HTMLElement; if (!dragStart(t)) return; drag = true; pid = e.pointerId; y0 = e.clientY; onGrab = !!t.closest('.grab'); try { card.setPointerCapture(e.pointerId); } catch { /* ended */ } });
  card.addEventListener('pointermove', (e) => { if (drag && e.pointerId === pid && Math.abs(e.clientY - y0) > DRAG_MIN) e.preventDefault(); });
  card.addEventListener('pointerup', (e) => finish(e, false));
  card.addEventListener('pointercancel', (e) => finish(e, true));
  card.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); } }, true);
  card.addEventListener('click', (e) => { const h = (e.target as HTMLElement).closest('.body > h3:first-child'); if (h && card.dataset['stop'] === 'peek') applyStop(tapStop('peek')); });
}
$('card').addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('[data-opennews]')) { $('card').hidden = true; openHub('news'); return; }
  if ((e.target as HTMLElement).closest('.x')) { orderIntent = 0; sheetNode = -1; }
  if ((e.target as HTMLElement).closest('summary')) { setTimeout(() => { const d = $('card').querySelector<HTMLDetailsElement>('details.more'), t = $('card').querySelector<HTMLDetailsElement>('details.det'), m = $('card').querySelector<HTMLDetailsElement>('details.moreacts'); if (d) moreOpen = d.open; if (t) detOpen = t.open; if (m) actsOpen = m.open; }, 0); return; }
  { const t0 = e.target as HTMLElement, tab = t0.closest<HTMLElement>('[data-itab]'), kd = t0.closest<HTMLElement>('[data-ikind]'), dn = t0.closest<HTMLElement>('[data-ndone]');
    if (tab) { inboxTab = tab.dataset['itab'] === 'all' ? 'all' : 'needs'; inboxCard(); return; }
    if (kd) { inboxKind = Number(kd.dataset['ikind']); inboxCard(); return; }
    if (dn) { inbox.markOne(Number(dn.dataset['ndone'])); renderInboxBadge(); inboxCard(); return; }
    if (t0.closest('[data-nall]')) { inbox.markRead(); renderInboxBadge(); inboxCard(); return; }
    if (t0.closest('[data-iauto]')) { $('autoslow').click(); inboxCard(); return; } }
  { const nt = (e.target as HTMLElement).closest<HTMLElement>('[data-note]'); if (nt) { const n = inbox.notes.find((x) => x.id === Number(nt.dataset['note'])); if (n && n.x !== undefined && n.y !== undefined) { cam.cx = n.x; cam.cy = n.y; cam.scale = Math.max(cam.scale, coverScale * 6); clampCam(); dirty = true; inbox.markOne(n.id); renderInboxBadge(); applyStop('peek'); } return; } }
  { const ma = (e.target as HTMLElement).closest<HTMLElement>('[data-mergeall]'); if (ma && snap) { const q = snap.id.indexOf(selUnit); if (q >= 0) { const loose = mates(snap, q).map((j) => snap!.id[j] as number).filter((id) => !smallFormOf(snap!, id)), ch = companyChunks(loose); if (!ch.length) { toast('Nothing loose to merge here: the others already belong to a company. Split one first, or drag a banner onto it.'); return; } for (const units of ch) post({ kind: 'command', command: { type: 'group', owner: 0, units, ech: 1 } }); toast(ch.length > 1 ? `Merging ${loose.length} units into ${ch.length} companies.` : `Merging ${loose.length} units into a company.`); } return; } }
  { const ms = (e.target as HTMLElement).closest<HTMLElement>('[data-msel]'); if (ms) { multiAct(ms.dataset['msel'] as string); return; } }
  const rp = (e.target as HTMLElement).closest<HTMLElement>('[data-rep]');
  if (rp && snap) { const [st, dv] = (rp.dataset['rep'] as string).split(':').map(Number) as [number, number]; post({ kind: 'command', command: { type: 'reputation', nation: 0, state: st, value: Math.max(0, Math.min(100, repFor(snap, st) + dv)) } }); setTimeout(() => intelCard(st), 400); dirty = true; return; }
  const pl = (e.target as HTMLElement).closest<HTMLElement>('[data-place]');
  if (pl && snap) {
    const [act, node, arg] = (pl.dataset['place'] as string).split(':') as [string, string, string], n = Number(node), name = placeName(n);
    if (act === 'buy') { post({ kind: 'command', command: { type: 'buy', owner: Number(arg), node: n } }); toast(Number(arg) ? `The enemy makes an offer for ${name}: it goes through only if the locals there like them and have turned on you.` : `You buy ${name}.`); }
    else if (act === 'cede') { post({ kind: 'command', command: { type: 'cede', owner: 0, node: n, to: 1 } }); toast(`You hand ${name} to the enemy.`); }
    else { const p = placeInfo(snap, n), nation = Number(arg), cur = p ? (nation === 0 ? p.myRep : p.holderRep) : 50; post({ kind: 'command', command: { type: 'placeRep', nation, node: n, value: Math.max(0, Math.min(100, cur + (act === 'up' ? 10 : -10))) } }); }
    dirty = true; return;
  }
  { const el = e.target as HTMLElement, gp = el.closest<HTMLElement>('[data-gpick]');
    if (gp && snap) { const u = Number(gp.dataset['gpick']); if (groupPick.has(u)) groupPick.delete(u); else groupPick.add(u); const i = snap.id.indexOf(selUnit); if (i >= 0) unitCard(i); return; }
    const gr = el.closest<HTMLElement>('[data-group]');
    if (gr && snap) { const ech = Number(gr.dataset['group']), units = [...groupPick]; groupPick.clear(); post({ kind: 'command', command: { type: 'group', owner: 0, units, ech } }); toast(`Grouping ${units.length} units as a ${ECH_NAMES[ech]?.toLowerCase()}. If it is refused (different places, too few or too many), the card stays as it was.`); return; }
    const fb = el.closest<HTMLElement>('[data-formbat]');
    if (fb) { post({ kind: 'command', command: { type: 'formBattalion', owner: 0, node: Number(fb.dataset['formbat']) } }); toast('Forming a battalion from the idle units of one kind here, if there are 3 or more.'); return; }
    { const lk = el.closest<HTMLElement>('[data-linkto]'); if (lk) { linkSel.clear(); linkCard(Number(lk.dataset['linkto'])); return; } }
    { const lp = el.closest<HTMLElement>('[data-linkpick2]'); if (lp && snap) { const fid = Number(lp.dataset['linkpick2']); if (linkSel.has(fid)) linkSel.delete(fid); else linkSel.add(fid); linkCard(selUnit); return; } }
    { const lg = el.closest<HTMLElement>('[data-linkgo]'); if (lg && snap) { const mine = topFormOf(snap, Number(lg.dataset['linkgo'])); if (mine) { const fs = [mine, ...[...linkSel].map((x) => snap!.forms.find((f) => f.id === x)).filter((f): f is Form => !!f)], up = Number(lg.dataset['up']); const far = up === 2 && mine.at >= 0 ? fs.filter((f) => f.at !== mine.at) : []; linkSel.clear(); if (far.length) { for (const f of far) post({ kind: 'command', command: { type: 'intent', owner: 0, units: f.units, intent: MOVE, node: mine.at } }); gather = { ids: fs.flatMap((f) => f.units), ech: 2, node: mine.at }; toast(`${far.length === 1 ? formName(far[0] as Form) + ' walks' : far.length + ' companies walk'} to ${spotName(mine.at)}. The battalion forms when they arrive.`); const q = snap.id.indexOf(selUnit); if (q >= 0) unitCard(q); return; } post({ kind: 'command', command: { type: 'group', owner: 0, units: fs.flatMap((f) => f.units), ech: up } }); toast(`Linking ${fs.length} groups into a ${(ECH_NAMES[up] ?? '').toLowerCase()}. If it is refused, the reason shows in the orders list.`); const q = snap.id.indexOf(selUnit); if (q >= 0) unitCard(q); } return; } }
    const at = el.closest<HTMLElement>('[data-addto]'); if (at) { addToCard(Number(at.dataset['addto'])); return; }
    const af = el.closest<HTMLElement>('[data-addtof]'); if (af) { joinCompany(Number(af.dataset['addfrom']), Number(af.dataset['addtof'])); return; }
    if (el.closest('[data-addx]')) { const q = snap ? snap.id.indexOf(selUnit) : -1; if (q >= 0) unitCard(q); return; }
    const sp = el.closest<HTMLElement>('[data-split]');
    if (sp) { post({ kind: 'command', command: { type: 'split', owner: 0, form: Number(sp.dataset['split']) } }); toast('Split up: the units are free to move on their own again.'); return; }
    { const pt = el.closest<HTMLElement>('[data-ptab]'); if (pt && cardFor >= PLACE_CARD) { placeTab = pt.dataset['ptab'] === 'status' ? 'status' : 'info'; placeCard(cardFor - PLACE_CARD); return; } }
    { const ct = el.closest<HTMLElement>('[data-ctab]'); if (ct && snap) { cardTab = ct.dataset['ctab'] === 'state' ? 'state' : 'info'; const q = snap.id.indexOf(selUnit); if (q >= 0) unitCard(q); return; } }
    { const ch = el.closest<HTMLElement>('[data-chain]'); if (ch && snap) { const f = snap.forms.find((x) => x.id === Number(ch.dataset['chain'])); const lead = f ? snap.id.indexOf(f.units[0] as number) : -1; if (f && lead >= 0) { selSet.clear(); addMode = false; selUnit = snap.id.indexOf(selUnit) >= 0 && f.units.includes(selUnit) ? selUnit : (f.units[0] as number); selForm = f.id; unitCard(snap.id.indexOf(selUnit)); const at = markerLayout(snap); const mx = at[lead * 2] as number, my = at[lead * 2 + 1] as number; if (mx < 0 || my < 0 || mx > W || my > H) { cam.cx = snap.pos[lead * 2] as number; cam.cy = snap.pos[lead * 2 + 1] as number; clampCam(); } dirty = true; } return; } }
    const mb = el.closest<HTMLElement>('[data-members]');
    if (mb && snap) { const id = Number(mb.dataset['members']); openForm = openForm === id ? 0 : id; dirty = true; const q = snap.id.indexOf(selUnit); if (q >= 0) unitCard(q); return; }
    const rn = el.closest<HTMLElement>('[data-rename]');
    if (rn && snap) { const f = snap.forms.find((x) => x.id === Number(rn.dataset['rename'])); const nm = f ? window.prompt('Name this formation (empty for the automatic name)', f.name || formName(f)) : null; if (f && nm !== null) post({ kind: 'command', command: { type: 'rename', owner: 0, form: f.id, name: nm === formName(f) ? '' : nm } }); return; } }
  { const cr = (e.target as HTMLElement).closest<HTMLElement>('[data-crecon]'); if (cr && snap) { const [uid, cid] = (cr.dataset['crecon'] as string).split(':').map(Number) as [number, number], c = snap.contacts.find((x) => x.unit === cid), i = snap.id.indexOf(uid); if (c && i >= 0 && canManeuver(snap.kind[i] as number)) { post({ kind: 'command', command: { type: 'maneuver', unit: uid, x: c.x, y: c.y } }); toast(`${KINDS[snap.kind[i] as number]?.name ?? 'Your recon unit'} is heading for the contact. It sees about ${Math.round((KINDS[snap.kind[i] as number]?.sight ?? 0) / 1000)} km, so it has to get close to tell what it is.`); } else toast('That unit cannot leave the road.'); return; } }
  const eq = (e.target as HTMLElement).closest<HTMLElement>('[data-equip]');
  if (eq && snap) { equipFor = eq.dataset['equip'] === 'back' ? -1 : selUnit; equipSlot = -1; equipPick = 0; loadPick = -1; if (equipFor >= 0) applyStop('full'); const i = snap.id.indexOf(selUnit); if (i >= 0) unitCard(i); return; }
  { const t = e.target as HTMLElement, sl = t.closest<HTMLElement>('[data-slot]'), pk = t.closest<HTMLElement>('[data-pick]'), lp = t.closest<HTMLElement>('[data-lpick]');
    if ((sl || pk || lp) && snap && equipFor >= 0) { if (sl) { equipSlot = Number(sl.dataset['slot']); equipPick = 0; } else if (pk) equipPick = Number(pk.dataset['pick']); else if (lp) loadPick = Number(lp.dataset['lpick']); const i = snap.id.indexOf(selUnit); if (i >= 0) unitCard(i); return; } }
  { const t = e.target as HTMLElement;
    if (t.closest('[data-order]')) { orderPicker(); return; }
    if (t.closest('[data-attack]') && snap) { orderIntent = ATTACK; sheetNode = -1; addMode = false; showCard(`<h3>Attack</h3><span class="k">${INTENT_TIPS[ATTACK]} Now tap an enemy unit on the map, or an enemy town, city, base or compound.</span>`, -1, '<button class="blow" data-orderx="1">Cancel</button>'); return; }
    if (t.closest('[data-orderx]')) { escortMode = false; targetMode = false; orderDone(); return; }
    if (t.closest('[data-target]') && snap) { targetMode = true; orderIntent = 0; sheetNode = -1; addMode = false; showCard(`<h3>Target</h3><span class="k">Tap the enemy unit you want the guns to shoot. They fire from where they stand, inside the light red ring, while one of your units or sensors holds it in sight (a spotter). While it is out of reach or unseen they shoot whatever else they can, then go back to it.</span>`, -1, '<button class="blow" data-orderx="1">Cancel</button>'); dirty = true; return; }
    { const ut = t.closest<HTMLElement>('[data-untarget]'); if (ut && snap) { post({ kind: 'command', command: { type: 'fireAt', owner: 0, units: [Number(ut.dataset['untarget'])], target: -1 } }); toast('Target cleared: the guns pick their own targets again.'); return; } }
    if (t.closest('[data-escort]') && snap) { escortMode = true; showCard(`<h3>Escort</h3><div class="k kwhy">Tap one of your units on the map. These units follow it and stop when it dies, or on Stop or any other order.</div>`, -1, '<div class="kpin"><button class="kghost" data-orderx="1">Cancel</button></div>'); return; }
    const rel = t.closest<HTMLElement>('[data-release]'); if (rel && snap) { post({ kind: 'command', command: { type: 'escort', owner: 0, unit: Number(rel.dataset['release']), target: -1 } }); toast('Released: it stands where it is.'); return; }
    const ic = t.closest<HTMLElement>('[data-intent]');
    if (ic && snap) { orderIntent = Number(ic.dataset['intent']); if (sheetNode >= 0) sheetCard(sheetNode); else showCard(`<h3>${INTENT_NAMES[orderIntent]}</h3><span class="k">${INTENT_TIPS[orderIntent]} Now tap the place or junction on the map.</span>`, -1, '<button class="blow" data-orderx="1">Cancel</button>'); return; }
    if (t.closest('[data-addmode]') && sheetNode >= 0) { addMode = !addMode; sheetCard(sheetNode); dirty = true; return; }
    const lv = t.closest<HTMLElement>('[data-leave]'); if (lv && sheetNode >= 0) { leaveShare = Number(lv.dataset['leave']); sheetCard(sheetNode); return; }
    const ow = t.closest<HTMLElement>('[data-owar]'); if (ow) { hubTab = 'nations'; hubNation = Number(ow.dataset['owar']); hubUi.deal = null; hubUi.war = hubNation; openHub(); return; }
    const te = t.closest<HTMLElement>('[data-thenup],[data-thendrop]');
    if (te && snap) { const up = te.dataset['thenup'] !== undefined, [uid, ix] = (te.dataset[up ? 'thenup' : 'thendrop'] as string).split(':').map(Number); post({ kind: 'command', command: { type: 'thenEdit', owner: 0, unit: uid as number, index: ix as number, op: up ? 1 : 0 } }); return; }
    const thn = t.closest('[data-othen]');
    if ((t.closest('[data-oconfirm]') || thn) && snap && sheetNode >= 0) {
      const ids = orderUnits(), share = orderIntent === OCCUPY ? { share: leaveShare } : {};
      post({ kind: 'command', command: { type: thenMode ? 'then' : 'intent', owner: 0, units: ids, intent: orderIntent, node: sheetNode, ...share } });
      toast(`${thenMode ? 'Then ' : ''}${INTENT_NAMES[orderIntent]}: ${ids.length} unit${ids.length === 1 ? '' : 's'} to ${placeName(sheetNode) || 'that junction'}.`);
      if (thn) { thenMode = true; orderPicker(); return; }
      orderDone(); return;
    } }
  if ((e.target as HTMLElement).closest('[data-withdraw]') && snap && selUnit >= 0) { post({ kind: 'command', command: { type: 'withdraw', owner: 0, unit: selUnit } }); toast('It breaks off the fight and falls back to the nearest depot or place of yours. The enemy may hit it once more as it goes.'); return; }
  { const bw = (e.target as HTMLElement).closest<HTMLElement>('[data-bwithdraw]'); if (bw && snap) { const b = snap.battles.find((q) => q.id === Number(bw.dataset['bwithdraw'])); if (b) { for (const u of b.units) post({ kind: 'command', command: { type: 'withdraw', owner: 0, unit: u } }); toast(`${b.units.length} unit${b.units.length === 1 ? '' : 's'} break off and fall back.`); } return; } }
  { const ca = (e.target as HTMLElement).closest<HTMLElement>('[data-cattack]'); if (ca && snap) { attackContact(Number(ca.dataset['cattack'])); return; } }
  { const ab = (e.target as HTMLElement).closest<HTMLElement>('[data-air]'); if (ab && snap) { airAct(ab.dataset['air'] as string); return; } }
  { const ct = (e.target as HTMLElement).closest<HTMLElement>('[data-ctarget]'); if (ct && snap) { targetContact(gunsOf(attackers), Number(ct.dataset['ctarget'])); return; } }
  if ((e.target as HTMLElement).closest('[data-stop1]') && snap && selUnit >= 0) { post({ kind: 'command', command: { type: 'stop', unit: selUnit } }); toast('Stopped where it stands. A formation that is waiting to leave drops that order too.'); return; }
  const gt = (e.target as HTMLElement).closest<HTMLElement>('[data-goto]');
  if (gt && snap) { const n = Number(gt.dataset['goto']); post({ kind: 'command', command: { type: 'moveTo', unit: selUnit, node: n } }); toast(`Heading for ${placeName(n) || 'the place'}. Open Equipment again when it arrives.`); return; }
  const ft = (e.target as HTMLElement).closest<HTMLElement>('[data-fit]');
  if (ft && snap) { const [slot, mod] = (ft.dataset['fit'] as string).split(':').map(Number); post({ kind: 'command', command: { type: 'fit', unit: selUnit, slot: slot as number, module: mod as number } }); toast(mod ? `Fitting ${MODULES[mod as number]?.name.toLowerCase()}: ${MODULES[mod as number]?.hours} h. It stays put until done.` : `Removing it: ${REMOVE_HOURS} h, half the price back.`); equipFor = -1; equipSlot = -1; return; }
  const ld = (e.target as HTMLElement).closest<HTMLElement>('[data-load]');
  if (ld && snap) { const p = Number(ld.dataset['load']), i = snap.id.indexOf(selUnit), k = i >= 0 ? (snap.kind[i] as number) : 0; post({ kind: 'command', command: { type: 'loadout', unit: selUnit, preset: p } }); toast(`Rearming with ${LOADOUTS[k]?.[p]?.name ?? 'the new loadout'}: ${REARM_HOURS[k] ?? 1} h on the ground.`); equipFor = -1; return; }
  const aw = (e.target as HTMLElement).closest<HTMLElement>('[data-away]');
  if (aw) { const [k, v] = (aw.dataset['away'] as string).split(':') as [string, string | undefined]; awayAct(k, v); return; }
  const sd = (e.target as HTMLElement).closest<HTMLElement>('[data-stand]');
  if (sd && snap) { standAct(sd.dataset['stand'] as string); return; }
  const em = (e.target as HTMLElement).closest<HTMLElement>('[data-emit]');
  if (em && snap) { const i = snap.id.indexOf(selUnit); if (i >= 0) { const cur = snap.emit[i] as number, next = cur === 1 ? SILENT : cur === SILENT ? ACTIVE : 1; post({ kind: 'command', command: { type: 'emit', unit: selUnit, posture: next } }); toast(POSTURE_TIP[next] as string); } return; }
  const po = (e.target as HTMLElement).closest<HTMLElement>('[data-posture]');
  if (po) {
    const [kind, v] = (po.dataset['posture'] as string).split(':') as [string, string];
    post({ kind: 'command', command: kind === 'alert' ? { type: 'alert', owner: 0, level: Number(v) } : { type: 'parade', owner: 0, node: Number(v) } });
    setTimeout(() => { if (intelMode) showCard(budgetHtml() + missionsHtml() + neighboursHtml(), -1, taxBtn() + missionActs()); }, 500); return;
  }
  const dl = (e.target as HTMLElement).closest<HTMLElement>('[data-deal]');
  if (dl) {
    const f = (dl.dataset['deal'] as string).split(':'), n = Number(f[1]), k = Number(f[2]);
    post({ kind: 'command', command: f[0] === 'a' ? { type: 'aid', owner: 0, to: n, amount: k } : f[0] === 'u' ? { type: 'unite', owner: 0, nation: n, state: k } : f[0] === 'p' ? { type: 'propose', owner: 0, to: n, kind: k } : f[0] === 'r' ? { type: 'reply', owner: 0, from: n, kind: k, accept: f[3] === '1' } : { type: 'breakTreaty', owner: 0, with: n } });
    setTimeout(() => { if (intelMode) showCard(budgetHtml() + missionsHtml() + neighboursHtml(), -1, taxBtn() + missionActs()); }, 500); return;
  }
  const ul = (e.target as HTMLElement).closest<HTMLElement>('[data-ult]');
  if (ul) { const [from, pay] = (ul.dataset['ult'] as string).split(':').map(Number) as [number, number]; post({ kind: 'command', command: { type: 'answer', owner: 0, from, pay: !!pay } }); setTimeout(() => { if (intelMode) showCard(budgetHtml() + missionsHtml() + neighboursHtml(), -1, taxBtn() + missionActs()); }, 500); return; }
  const sk = (e.target as HTMLElement).closest<HTMLElement>('[data-skip]');
  if (sk) { post({ kind: 'command', command: { type: 'skipMission', owner: 0, index: Number(sk.dataset['skip']) } }); setTimeout(() => { if (intelMode) showCard(budgetHtml() + missionsHtml(), -1, taxBtn() + missionActs()); }, 500); return; }
  const rsOpen = (e.target as HTMLElement).closest<HTMLElement>('[data-research]');
  if (rsOpen && snap) {
    const t = rsOpen.dataset['research'] as string;
    if (t !== 'open') { post({ kind: 'command', command: { type: 'research', owner: 0, tech: Number(t) } }); setTimeout(() => showCard(researchHtml(), -1, researchActs()), 400); }
    else showCard(researchHtml(), -1, researchActs());
    return;
  }
  const hs = (e.target as HTMLElement).closest<HTMLElement>('[data-start]');
  if (hs) { startAs(Number(hs.dataset['start'])); return; }
  const lk = (e.target as HTMLElement).closest<HTMLElement>('[data-look]');
  if (lk && snap) { const n = Number(lk.dataset['look']); cam.cx = g.nodeX[n] as number; cam.cy = g.nodeY[n] as number; cam.scale = Math.max(cam.scale, coverScale * 12); clampCam(); selNode = n; placeCard(n); dirty = true; return; }
  const rl = (e.target as HTMLElement).closest<HTMLElement>('[data-reloc]');
  if (rl) { const n = Number(rl.dataset['reloc']); post({ kind: 'command', command: { type: 'relocate', owner: 0, node: n } }); setTimeout(() => placeCard(n), 500); return; }
  const cp = (e.target as HTMLElement).closest<HTMLElement>('[data-cplace]');
  if (cp && snap) { const n = Number(cp.dataset['cplace']); selNode = n; selCounty = 0; placeCard(n); dirty = true; return; }
  const en = (e.target as HTMLElement).closest<HTMLElement>('[data-enter]');
  if (en) { void openCity(Number(en.dataset['enter'])); return; }
  const sb = (e.target as HTMLElement).closest<HTMLElement>('[data-struct]');
  if (sb) { const [n, k] = (sb.dataset['struct'] as string).split(':').map(Number); post({ kind: 'command', command: { type: 'build', owner: 0, node: n as number, structure: k as number } }); setTimeout(() => placeCard(n as number), 400); return; }
  { const ui = (e.target as HTMLElement).closest<HTMLElement>('[data-uinfo]'); if (ui) { const [n, k] = (ui.dataset['uinfo'] as string).split(':').map(Number) as [number, number]; showCard(`<h3>${KINDS[k]?.name ?? 'Unit'}</h3><div class="role">${unitInfo(k)?.role ?? ''}</div>${infoHtml(k)}`, -1, `<button class="blow" data-uback="${n}">Back</button>`); applyStop('half'); return; } }
  { const ub = (e.target as HTMLElement).closest<HTMLElement>('[data-uback]'); if (ub) { placeCard(Number(ub.dataset['uback'])); return; } }
  const tr = (e.target as HTMLElement).closest<HTMLElement>('[data-train]');
  if (tr) { const [n, k] = (tr.dataset['train'] as string).split(':').map(Number); post({ kind: 'command', command: { type: 'train', owner: 0, node: n as number, kind: k as number } }); setTimeout(() => placeCard(n as number), 400); return; }
  const cx = (e.target as HTMLElement).closest<HTMLElement>('[data-untrain]');
  if (cx) { const [n, k, i] = (cx.dataset['untrain'] as string).split(':').map(Number); post({ kind: 'command', command: { type: 'cancelTrain', owner: 0, node: n as number, structure: k as number, index: i as number } }); setTimeout(() => placeCard(n as number), 400); return; }
  const rd = (e.target as HTMLElement).closest<HTMLElement>('[data-ready]');
  if (rd && snap) { const i = snap.id.indexOf(selUnit); if (i >= 0) { const next = ((snap.ready[i] as number) + 1) % 4; post({ kind: 'command', command: { type: 'readiness', unit: selUnit, level: next } }); toast(READY_WHY[next] as string); } return; }
  const tx = (e.target as HTMLElement).closest<HTMLElement>('[data-tax]');
  if (tx && snap) { const k = (TAX_RATES as readonly number[]).indexOf(snap.taxRate), next = TAX_RATES[(k < 0 ? 2 : k + 1) % TAX_RATES.length] as number; post({ kind: 'command', command: { type: 'taxRate', owner: 0, rate: next } }); setTimeout(() => { if (intelMode) showCard(budgetHtml(), -1, taxBtn()); }, 500); return; }
  const fb = (e.target as HTMLElement).closest<HTMLElement>('[data-fallback]');
  if (fb && snap) { const i = snap.id.indexOf(selUnit); if (i >= 0) { const cur = snap.fallback[i] as number, next = cur === 0 ? 25 : cur === 25 ? 50 : 0; post({ kind: 'command', command: { type: 'fallback', unit: selUnit, percent: next } }); toast(next ? `Falls back to the nearest depot when fuel, ammo or strength drops below ${next} %.` : 'Holds where it is whatever its stocks.'); } return; }
  const mk = (e.target as HTMLElement).closest<HTMLElement>('[data-trade]');
  if (mk) { const [n, r, q] = (mk.dataset['trade'] as string).split(':').map(Number); post({ kind: 'command', command: { type: 'trade', owner: 0, node: n as number, res: r as number, qty: q as number } }); setTimeout(() => depotCard(n as number), 400); return; }
  const rs = (e.target as HTMLElement).closest<HTMLElement>('[data-restock]');
  if (rs) { const node = Number(rs.dataset['restock']); post({ kind: 'command', command: { type: 'restock', owner: 0, node, millions: 20 } }); setTimeout(() => depotCard(node), 400); return; }
  const pr = (e.target as HTMLElement).closest<HTMLElement>('[data-promote]'); if (pr) { post({ kind: 'command', command: { type: 'promote', owner: 0, node: Number(pr.dataset['promote']) } }); toast('Promoted: it is now a compound you can enter and build in.'); return; }
  const wkb =(e.target as HTMLElement).closest<HTMLElement>('[data-wk]'); if (wkb && snap) { const q = Number(wkb.dataset['wk']); workKind = workKind === q ? -1 : q; const i = snap.id.indexOf(selUnit); if (i >= 0) unitCard(i); return; }
  const bd = (e.target as HTMLElement).closest<HTMLElement>('[data-board]'); if (bd) { post({ kind: 'command', command: { type: 'board', unit: selUnit, carrier: Number(bd.dataset['board']) } }); toast('Boarding: the transport waits while units load.'); return; }
  if ((e.target as HTMLElement).closest('[data-unload]')) { post({ kind: 'command', command: { type: 'unload', unit: selUnit } }); toast('Unloading: the units step off when it is done.'); return; }
  if ((e.target as HTMLElement).closest('[data-xc]')) { xcMode = !xcMode; const i = snap ? snap.id.indexOf(selUnit) : -1; if (i >= 0) unitCard(i); return; }
  const wk = (e.target as HTMLElement).closest<HTMLElement>('[data-work]'); if (wk) { post({ kind: 'command', command: { type: 'work', unit: selUnit, edge: Number(wk.dataset['work']) } }); $('card').hidden = true; return; }
  const bl = (e.target as HTMLElement).closest<HTMLElement>('.blow'); if (bl) { post({ kind: 'command', command: { type: 'blow', edge: Number(bl.dataset['edge']) } }); $('card').hidden = true; selEdge = -1; dirty = true; return; }
  if ((e.target as HTMLElement).closest('.x')) { picker.open = false; picker.pts = null; $('card').hidden = true; selContact = -1; selUnit = -1; selSet.clear(); addMode = false; xcMode = false; selNode = -1; selEdge = -1; routeFrom = -1; route = null; dirty = true; } });
$('counties').addEventListener('click', () => { if (!cgrid) { toast('County shading needs the newest map pack, which is still building. It switches on by itself once the pack is published.'); return; } showCounties = !showCounties; $('counties').classList.toggle('on', showCounties); dirty = true; });
$('key').addEventListener('click', () => { const l = $('legend'); l.hidden = !l.hidden; $('key').classList.toggle('on', !l.hidden); });
function showNode(i: number): void {
  const nm = (g.header.names[g.nodeName[i] as number] as string) || KIND_NAME[g.nodeKind[i] as number];
  const st = g.nodeState[i] === 255 ? '' : (g.header.states[g.nodeState[i] as number] as string);
  const deg = (adj.start[i + 1] as number) - (adj.start[i] as number);
  showCard(`<h3>${nm}</h3><table>${row('Type', KIND_NAME[g.nodeKind[i] as number] + ((g.nodeFlag[i] as number) & NODE_FLAG.capital ? ' (state capital)' : ''))}${st ? row('State', st) : ''}${row('Elevation', `${g.nodeElev[i]} m`)}${(g.nodePop[i] as number) ? row('Population', (g.nodePop[i] as number).toLocaleString()) : ''}${row('Roads here', String(deg))}</table>`);
}
const CLASS_NAME = ['Interstate', 'Highway', 'State road', 'Ferry', 'Local access'];
function showEdge(e: number): void {
  const len = (g.edgeLen[e] as number) / 1000;
  showCard(`<h3>${CLASS_NAME[g.edgeClass[e] as number]}</h3><table>${row('Length', `${len.toFixed(1)} km`)}${row('Speed', `${g.edgeSpeed[e]} km/h`)}${row('Climb', `${g.edgeUp[e]} m up, ${g.edgeDown[e]} m down`)}${row('Steepest', `${((g.edgeGrade[e] as number) / 10).toFixed(1)} %`)}${row('At 1:1 time', hm(len / (g.edgeSpeed[e] as number)))}${(g.edgeFlags[e] as number) & EDGE_FLAG.pass ? row('Feature', 'Mountain pass') : ''}${snap?.blown.includes(e) ? row('Status', 'Blown') : snap?.closed.includes(e) ? row('Status', 'Closed by snow') : ''}</table>${unitMode ? `${snap?.blown.includes(e) || snap?.closed.includes(e) ? `<button class="blow" data-work="${e}">Send selected engineers</button> ` : ''}<button class="blow" data-edge="${e}">Blow this segment</button>` : ''}`);
}
function showRoute(a: number, b: number): void {
  const nm = (i: number): string => (g.header.names[g.nodeName[i] as number] as string) || KIND_NAME[g.nodeKind[i] as number] as string;
  if (!route) { showCard(`<h3>No route</h3><span class="k">${nm(a)} and ${nm(b)} are not connected by road in this data.</span>`); return; }
  showCard(`<h3>${nm(a)} to ${nm(b)}</h3><table>${row('Distance', `${route.km.toFixed(0)} km`)}${row('Drive time at 1:1', hm(route.hours))}${row('Total climb', `${route.ascent.toLocaleString()} m`)}${row('Highest point', `${route.highest} m`)}</table><span class="k">A column moving along the roads would take this long in real time.</span>`);
}

// ---------- units: road movement from the simulation (chunk 2.1 demo) ----------
const OWNER_COL = ['#1e90ff', '#d23b3b', '#2e9e5b', '#d98c1f', '#8e5bd1', '#17a2a2', '#c24b8f', '#7a8a2a', '#b5651d', '#4f6bd8', '#8d8d8d', '#d1b000'];
const post = (m: ToWorker): void => { sim?.postMessage(m); };
const seenReports = new Set<string>(), seenAssault = new Set<string>(), seenContacts = new Set<number>();
// battles in rounds: what a fight looks like to the player (map badge, card, Inbox notes); foeHp holds the strength of enemy units in a fight with you
const seenBattles = new Set<number>(), seenEnded = new Set<number>(); let battlesPrimed = false, selBattle = -1, foeHp = new Map<number, number>();
/** Air and naval orders that wait for a map tap (airsea.ts), and the sortie reports already put in the Inbox. */
let airPick: { unit: number; m: AirPick } | null = null, sortiesSeen = -1, airAim = 0;
/** The unit of yours (snapshot index) whose marker is nearest a screen point, within 30 px, or -1; `air` keeps it to aircraft (true) or ground units (false). */
function ownAt(s: Snapshot, sx: number, sy: number, air: boolean): number {
  const at = markerLayout(s); let hit = -1, hd = 30;
  for (let i = 0; i < s.count; i++) { if (s.owner[i] !== 0 || isAir(s.kind[i] as number) !== air || (!air && isShip(s.kind[i] as number))) continue; const d = Math.hypot((at[i * 2] as number) - sx, (at[i * 2 + 1] as number) - sy); if (d < hd) { hd = d; hit = i; } }
  return hit;
}
function sortieNotes(s: Snapshot): void {
  const last = s.sortieLog.length ? (s.sortieLog[s.sortieLog.length - 1] as { tick: number }).tick : -1;
  if (sortiesSeen >= 0) for (const r of s.sortieLog) if (r.tick > sortiesSeen) { const t = sortieNote(r); if (r.lost) alertNote('battle', t); else inbox.add(s.seconds, 'info', t); }
  if (last > sortiesSeen || sortiesSeen < 0) { sortiesSeen = Math.max(last, 0); renderInboxBadge(); }
}
/** A tap while an air or naval order waits for its target: Patrol takes the spot, Strike an enemy contact or place, Bombard and Blockade a place. */
function airPickTap(sx: number, sy: number, node: number): boolean {
  const s = snap, p = airPick; if (!s || !p) return false;
  airPick = null; const i = s.id.indexOf(p.unit); if (i < 0) return true;
  const x = (sx - W / 2) / cam.scale + cam.cx, y = cam.cy - (sy - H / 2) / cam.scale;
  if (node < 0) { let bd = 44; for (let q = 0; q < g.header.nodes; q++) { const dx = X(g.nodeX[q] as number) - sx; if (dx > bd || dx < -bd) continue; const d = Math.hypot(dx, Y(g.nodeY[q] as number) - sy); if (d < bd && placeTierOf(q) >= 0) { bd = d; node = q; } } }
  if (p.m === 'patrol') { post({ kind: 'command', command: { type: 'sortie', owner: 0, unit: p.unit, mission: M_PATROL, x, y } }); toast('Patrol ordered: it takes off, circles there and fights enemy aircraft that come in.'); }
  else if (p.m === 'strike') {
    const c = contactAt(s.contacts, sx, sy, X, Y);
    if (c) { post({ kind: 'command', command: { type: 'sortie', owner: 0, unit: p.unit, mission: M_STRIKE, target: c.unit } }); toast('Strike ordered on that contact: one pass, then home to rearm.'); }
    else if (node >= 0) { post({ kind: 'command', command: { type: 'sortie', owner: 0, unit: p.unit, mission: M_STRIKE, node, aim: airAim } }); toast(`Strike ordered on ${placeName(node) || 'the place'}${airAim ? ` (${AIM_NAMES[airAim]})` : ''}: one bombing run, then home to rearm.`); }
    else toast('No enemy there. Tap Strike again, then an enemy you can see or an enemy place.');
  } else if (p.m === 'cas' || p.m === 'escort') {
    const h = ownAt(s, sx, sy, p.m === 'escort'), id = h >= 0 ? (s.id[h] as number) : -1;
    if (id < 0 || id === p.unit) toast(p.m === 'cas' ? 'No ground unit of yours there. Tap Close support again, then one of your units.' : 'No aircraft of yours there. Tap Escort again, then the aircraft to guard.');
    else { post({ kind: 'command', command: { type: 'sortie', owner: 0, unit: p.unit, mission: p.m === 'cas' ? M_CAS : M_ESCORT, target: id } }); toast(p.m === 'cas' ? 'Close air support ordered: it takes off and joins the battle rounds over that unit.' : 'Escort ordered: it flies beside that aircraft and fights what comes at it.'); }
  } else if (p.m === 'intercept') {
    const c = contactAt(s.contacts, sx, sy, X, Y);
    if (c) { post({ kind: 'command', command: { type: 'sortie', owner: 0, unit: p.unit, mission: M_INTERCEPT, target: c.unit } }); toast('Intercept ordered: it scrambles after that aircraft for one pass.'); }
    else toast('No enemy aircraft there. Tap Intercept again, then an aircraft you can see.');
  } else if (node >= 0) { post({ kind: 'command', command: { type: 'naval', owner: 0, unit: p.unit, mission: p.m === 'bombard' ? N_BOMBARD : N_BLOCKADE, node } }); toast(`${p.m === 'bombard' ? 'Bombard' : 'Blockade'}: sailing for ${placeName(node) || 'the place'}.`); }
  else toast('Tap a place. Tap the button again to retry.');
  unitCard(i); dirty = true; return true;
}
function airAct(key: string): void {
  const s = snap; if (!s || selUnit < 0) return; const i = s.id.indexOf(selUnit); if (i < 0) return;
  if (key === 'rtb') { post({ kind: 'command', command: { type: 'sortie', owner: 0, unit: selUnit, mission: M_RTB } }); toast('Heading home to land, refuel and rearm.'); airPick = null; }
  else if (key === 'port') { post({ kind: 'command', command: { type: 'naval', owner: 0, unit: selUnit, mission: N_PORT, node: -1 } }); toast('Sailing for the nearest harbour of yours.'); airPick = null; }
  else if (key.startsWith('band:')) { post({ kind: 'command', command: { type: 'band', owner: 0, unit: selUnit, band: Number(key.slice(5)) } }); }
  else if (key.startsWith('aim:')) { airAim = Number(key.slice(4)); }
  else { const m = key as AirPick; airPick = airPick?.unit === selUnit && airPick.m === m ? null : { unit: selUnit, m }; if (airPick) toast(PICK_HINT[m]); }
  unitCard(i);
}
function battleNotes(s: Snapshot): void {
  sortieNotes(s);
  foeHp = new Map(); for (const b of s.battles) for (const [u, h] of b.foes) foeHp.set(u, h);
  for (const b of s.battles) if (!seenBattles.has(b.id)) { seenBattles.add(b.id); if (battlesPrimed) alertNote('battle', `Battle begins: your ${b.mine[0]} unit${b.mine[0] === 1 ? '' : 's'} (strength ${b.mine[1]}) meet ${b.foe[0]} enemy (${b.foe[1]}). The first round lands in ${etaText(b.next)}.`, b.x, b.y); }
  for (const e of s.ended) if (!seenEnded.has(e.id)) {
    seenEnded.add(e.id); if (!battlesPrimed) continue;
    const me = e.sides.find((q) => q.owner === 0), foe = e.sides.filter((q) => q.owner !== 0), fa = foe.reduce((a, q) => a + q.alive, 0), fu = foe.reduce((a, q) => a + q.units, 0), fs = foe.reduce((a, q) => a + q.start, 0), fe = foe.reduce((a, q) => a + q.end, 0);
    if (!me) continue;
    const verdict = me.alive === 0 ? 'Lost: your force was destroyed' : fa === 0 ? 'Won: the enemy force was destroyed' : 'Over: one side broke off';
    alertNote('battle', `${verdict} after ${e.rounds} round${e.rounds === 1 ? '' : 's'}. You: ${me.alive} of ${me.units} units left, strength ${me.start} to ${me.end}. Enemy: ${fa} of ${fu}, ${fs} to ${fe}.`, e.x, e.y);
  }
  battlesPrimed = true;
}
/** The fight a screen point is on (its badge), or null. */
function battleHit(sx: number, sy: number, pillOnly = false): Snapshot['battles'][number] | null {
  const s = snap; if (!s) return null; let best: Snapshot['battles'][number] | null = null, bd = 30;
  for (const b of s.battles) { const bx = X(b.x), by = Y(b.y), d = Math.hypot(bx - sx, by - sy), onPill = Math.abs(sx - bx) < 56 && sy > by - 52 && sy < by - 14; if (onPill ? 0 < bd : !pillOnly && d < bd) { bd = onPill ? 0 : d; best = b; } }
  return best;
}
function battleCard(id: number): void {
  const s = snap; if (!s) return; const b = s.battles.find((q) => q.id === id);
  if (!b) { selBattle = -1; if ($('card').dataset['battle'] === String(id)) $('card').hidden = true; return; }
  const mine = b.units.map((u) => s.id.indexOf(u)).filter((i) => i >= 0);
  const bar = (v: number): string => `<span class="hp"><i style="width:${Math.max(0, Math.min(100, v))}%;background:${hpColor(v)}"></i></span>`;
  const rows = mine.map((i) => `<tr><td class="k">${unitLabel(s, i)}</td><td>${bar(s.str[i] as number)} ${Math.round(s.str[i] as number)} %</td></tr>`).join('');
  const avg = b.mine[0] ? b.mine[1] / b.mine[0] : 0, favg = b.foe[0] ? b.foe[1] / b.foe[0] : 0;
  showCard(`<h3>Battle</h3><table>${row('Began', `${etaText(Math.max(0, s.seconds - b.t0 * TICK_SECONDS))} ago`)}${row('Rounds fought', String(b.rounds))}${row('Next round in', etaText(b.next))}${row('Your side', `${b.mine[0]} unit${b.mine[0] === 1 ? '' : 's'}, ${bar(avg)} ${Math.round(avg)} % each`)}${row('Enemy', `${b.foe[0]} unit${b.foe[0] === 1 ? '' : 's'}, ${bar(favg)} ${Math.round(favg)} % each`)}</table><details class="det" open><summary>Your units</summary><table>${rows}</table></details><details class="det"><summary>How a battle works</summary><span class="k">Units that meet an enemy stop and fight. Every 15 game minutes both sides deal their attack strength, cut by the other side's defence, terrain, digging in, aggression level and supply, and lose that much health together. A unit under its fall-back percent that is losing, or one that has broken, drives away at the end of a round. Withdraw does the same now.</span></details>`, -1, `<button class="blow wd" data-bwithdraw="${b.id}">Withdraw all</button>`);
  $('card').dataset['battle'] = String(b.id); selBattle = b.id; if (!$('card').dataset['stop']) applyStop('peek');
}
const inbox = new Inbox();
let autoSlow = true, contactsPrimed = false;
try { autoSlow = localStorage.getItem('frontline_autoslow') !== '0'; } catch { /* storage blocked: keep the default */ }
/** Tell the player: toast, inbox entry, and slow time down when the alert is serious enough. */
function alertNote(kind: NoteKind, text: string, x?: number, y?: number): void {
  inbox.add(snap?.seconds ?? 0, kind, text, x, y); toast(text); renderInboxBadge();
  const to = autoSlow ? autoSlowTo(simRatio, kind) : null;
  if (to !== null) { const b = document.querySelector<HTMLElement>(`#speedmenu button[data-r="${to}"]`); if (b) { setSpeed(b); toast(`${text} Time slowed to ${to}:1.`); } }
}
function reportNote(r: { owner: number; unit: number }, text: string): void { const q = snap ? snap.id.indexOf(r.unit) : -1; alertNote(r.owner === 0 ? 'battle' : 'info', text, q >= 0 && snap ? (snap.pos[q * 2] as number) : undefined, q >= 0 && snap ? (snap.pos[q * 2 + 1] as number) : undefined); }
function renderInboxBadge(): void { const n = inbox.needs().length, bd = $('inbadge'); bd.hidden = !n; bd.textContent = String(n); }
let inboxTab: 'needs' | 'all' = 'needs', inboxKind = 0;
const NOTE_TAG: Record<string, string> = { battle: 'Fight', assault: 'Assault', capital: 'Capital', contact: 'Contact', info: 'Info' };
/** The Inbox sheet: Needs you (each row with Show and Done) or Everything (by day, with kind chips). */
function inboxCard(): void {
  const now = snap?.seconds ?? 0, rows = inboxRows(inbox.notes, inboxTab, inboxKind), needN = inbox.needs().length;
  const row = (n: (typeof rows)[number]): string => `<div class="kib ${n.kind}${n.read ? ' rd' : ''}"><span class="dot"></span><div class="t"><b>${n.text}</b><span>${NOTE_TAG[n.kind] ?? ''} \u00b7 ${clockText(n.at)}</span><div class="ac2">${n.x !== undefined ? `<button class="p" data-note="${n.id}">Show</button>` : ''}${n.read ? '' : `<button data-ndone="${n.id}">Done</button>`}</div></div></div>`;
  let list = '', day = '';
  for (const n of rows) { if (inboxTab === 'all') { const d = dayLabel(n.at, now); if (d !== day) { day = d; list += `<div class="klab">${d}</div>`; } } list += row(n); }
  const empty = inboxTab === 'needs' ? 'Nothing needs you. Enemy contacts, fights and assaults on your places show up here.' : 'Nothing yet.';
  const chips = inboxTab === 'all' ? `<div class="kchips">${KIND_FILTERS.map((f, k) => `<button class="kchip${k === inboxKind ? ' on' : ''}" data-ikind="${k}">${f.name}</button>`).join('')}</div>` : '';
  showCard(`<h3>Inbox</h3><div class="kseg"><button class="${inboxTab === 'needs' ? 'on' : ''}" data-itab="needs">Needs you${needN ? ` \u00b7 ${needN}` : ''}</button><button class="${inboxTab === 'all' ? 'on' : ''}" data-itab="all">Everything \u00b7 ${inbox.notes.length}</button></div>${chips}${list || `<span class="k">${empty}</span>`}<p><button class="blow" data-opennews>Open the News</button> <span class="k">Routine events (built, trained, researched, places, fights) live there.</span></p>`, -1,
    `<div class="kpin"><button class="kghost" data-iauto="1">Auto-slow: ${autoSlow ? 'on' : 'off'}</button><button class="kprim" data-nall="1"${needN ? '' : ' disabled'}>Mark all done</button></div>`);
}

let capToast = false;
let toastTimer = 0;
function toast(text: string): void { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = window.setTimeout(() => { t.hidden = true; }, 4000); }
/** The compound view (4B.3) opens over the map from the worker's snapshots and sends its commands to the worker. */
let cityView: import('../city/view.js').CityView | null = null;
const workerErrors: string[] = [];
let cityOpening = false;
/** Opens the compound; any failure (a stale cached file, no WebGL) is shown to the player and never leaves the button dead. */
async function openCity(node: number): Promise<void> {
  if (cityOpening || cityView || !snap) return;
  cityOpening = true;
  try { await openCityInner(node); } catch (e) {
    cityView = null; $('card').hidden = false;
    toast(`The compound could not open: ${(e as Error).message || e}. Reload the page and try again.`);
  } finally { cityOpening = false; }
}
async function openCityInner(node: number): Promise<void> {
  $('card').hidden = true; cardFor = -1;
  const { CityView } = await import('../city/view.js');
  const host: import('../city/view.js').CityHost = {
    state: () => ({ funds: (snap as Snapshot).funds, industry: (snap as Snapshot).industry, seconds: (snap as Snapshot).seconds, assaults: (snap as Snapshot).assaults, done: (snap as Snapshot).research.done, occupied: (n) => placeInfo(snap as Snapshot, n)?.occ === 1 }),
    tier: placeTierOf, name: placeName, cmd: (command) => post({ kind: 'command', command }),
    unitsAt: (n) => { const s = snap as Snapshot; let t = 0; for (let i = 0; i < s.count; i++) if (s.node[i] === n && s.owner[i] === 0) t++; return t; },
    deploy: (n) => { cam.cx = g.nodeX[n] as number; cam.cy = g.nodeY[n] as number; cam.scale = Math.max(cam.scale, coverScale * 40); clampCam(); selNode = n; dirty = true; },
    onExit: () => { cityView = null; dirty = true; },
    dark: matchMedia('(prefers-color-scheme: dark)').matches,
  };
  cityView = new CityView(host);
  await cityView.open(node);
}
// ---------- home and HQ: the way into your cities ----------
/** Choose a home state: you hold it, get the starting money, and its biggest city becomes your capital at once. */
function startAs(st: number): void {
  startSim(); homeSet.add(0);
  post({ kind: 'command', command: { type: 'hold', owner: 0, state: st, held: true } }); post({ kind: 'command', command: { type: 'funds', owner: 0, value: START_FUNDS } });
  toast(`You hold ${stateName(st)} and its towns, with $${START_FUNDS.toLocaleString()}M to spend.`);
  setTimeout(hqCard, 700);
}
/** The HQ card: pick a home state when you have none, else list your capital and compounds with a way in. */
function hqCard(): void {
  intelMode = false; $('intel').classList.remove('on');
  const starting = '<h3>HQ</h3><span class="k">Starting the simulation…</span>';
  if (!sim) { startSim(); showCard(starting); setTimeout(hqCard, 700); return; }
  const s = snap; if (!s) { showCard(starting); setTimeout(hqCard, 500); return; }
  const mine = s.industry.filter((x) => x.size > 0 && x.cmp === 1 && placeInfo(s, x.node)?.owner === 0).sort((a, b) => b.cap - a.cap || a.node - b.node);
  if (mine.length) {
    const rows = mine.map((x) => `<div class="hqrow"><b>${placeName(x.node)}</b> <span class="k">${x.cap ? 'Capital (your HQ)' : 'City compound'} · ${stateName(g.nodeState[x.node] as number)}</span><br><button class="blow" data-enter="${x.node}">Enter compound</button> <button class="blow" data-look="${x.node}">Show on map</button></div>`).join('');
    showCard(`<h3>Your HQ and cities</h3><span class="k">Your capital is your HQ: its compound holds your national structures. Tap Enter compound to go inside, build and train; Deploy brings you back out to the map.</span>${rows}`);
    return;
  }
  if (s.held.length) { showCard('<h3>HQ</h3><span class="k">You hold land but no city of yours has a compound yet. One appears when you hold a core city.</span>'); return; }
  const btns = g.header.states.map((_n, i) => `<button class="blow" data-start="${i}">${stateName(i)}</button>`).join(' ');
  showCard(`<h3>Pick your home state</h3><span class="k">You hold the state you start in, with its towns and $${START_FUNDS.toLocaleString()}M. Its biggest city becomes your capital and HQ, with a walled compound you can enter. The home state is safe for a while.</span><div class="hqpick">${btns}</div>`);
}
$('hq').addEventListener('click', () => { if (!$('card').hidden && $('card').querySelector('.hqrow, .hqpick')) { $('card').hidden = true; return; } hqCard(); });
/** Test hook: hold a named city's state, give money, run game hours and open its compound. */
(window as unknown as { __dbg: unknown }).__dbg = {
  /** Test hooks: find a named place, where it is on screen, and the camera. */
  find(name: string): number { for (let i = 0; i < g.header.nodes; i++) if (g.nodeKind[i] !== NODE_KIND.junction && g.header.names[g.nodeName[i] as number] === name) return i; return -1; },
  screen(n: number): [number, number] { return [X(g.nodeX[n] as number), Y(g.nodeY[n] as number)]; },
  unitScreen(i: number): [number, number] | null { const a = snap ? markerLayout(snap) : null; return a ? [a[i * 2] as number, a[i * 2 + 1] as number] : null; },
  look(n: number, scale: number): void { cam.cx = g.nodeX[n] as number; cam.cy = g.nodeY[n] as number; cam.scale = scale; clampCam(); dirty = true; },
  post, workerErrors, camera: () => ({ ...cam, fitScale, W, H }), stateAt: (n: number) => g.nodeState[n],
  snap: () => snap, openCity, cmd: (command: unknown) => { startSim(); post({ kind: 'command', command } as ToWorker); }, select: (id: number) => { selUnit = id; dirty = true; }, nodeAt: (name: string) => { for (let i = 0; i < g.header.nodes; i++) if (g.nodeKind[i] === NODE_KIND.city && g.header.names[g.nodeName[i] as number] === name) return i; return -1; }, view: (x: number, y: number, z: number) => { cam.cx = x; cam.cy = y; cam.scale = coverScale * z; clampCam(); dirty = true; }, speed: (r: number) => post({ kind: 'speed', ratio: r }),
  prepare(name: string, hours: number): number { for (let i = 0; i < g.header.nodes; i++) if (g.nodeKind[i] === NODE_KIND.city && g.header.names[g.nodeName[i] as number] === name) { startSim(); post({ kind: 'command', command: { type: 'hold', owner: 0, state: g.nodeState[i] as number, held: true } }); post({ kind: 'command', command: { type: 'funds', owner: 0, value: START_FUNDS } }); for (let k = 0; k < hours; k++) post({ kind: 'advance', ticks: 600 }); return i; } return -1; },
};
function startSim(saved?: Uint8Array, catchTicks = 0, seed = 1): void {
  if (sim) return;
  sim = new Worker(new URL('../sim.worker.ts', import.meta.url), { type: 'module' });
  sim.onerror = (e): void => { workerErrors.push(e.message); toast(`The simulation hit an error: ${e.message}`); };
  sim.onmessage = (ev: MessageEvent<FromWorker>): void => {
    if (ev.data.kind === 'saved') { void persistSession(ev.data.data); return; }
    if (ev.data.kind === 'caughtUp') { onCaughtUp(ev.data); return; }
    if (ev.data.kind === 'alerts') { onAlerts(ev.data); return; }
    if (ev.data.kind !== 'snapshot') return;
    snap = ev.data.snapshot; dirty = true; if (selContact >= 0) renderContactCard(); cityView?.update(); ttTick(snap); if (hubOpen) renderHub(); { const need = snap.proposals.length + snap.intent.filter((i) => i.ultimatum === 1).length, b = $('hubbadge'); b.hidden = !need; b.textContent = String(need); }
    $('selall').hidden = myUnitIdx().length < 2 || selUnit >= 0 || selSet.size > 0; gatherTick(snap); joinTick(snap); refusalTick(snap); hintTick(); battleNotes(snap); if (selBattle >= 0 && !$('card').hidden && $('card').dataset['battle'] === String(selBattle)) battleCard(selBattle);
    { let fresh = 0, fx = 0, fy = 0; for (const c of snap.contacts) if (!seenContacts.has(c.unit)) { seenContacts.add(c.unit); fresh++; fx = c.x; fy = c.y; } if (contactsPrimed && fresh) alertNote('contact', `${fresh === 1 ? 'Enemy contact' : `${fresh} new enemy contacts`} spotted.`, fx, fy); contactsPrimed = true; }
    nowSeen = new Set(); for (const sc of snap.scouted) { nowSeen.add(sc.node); const old = seenPlaces.get(sc.node); if (!old || sc.level >= old.level || old.seen < snap.seconds) seenPlaces.set(sc.node, sc.level >= 3 || !old || old.level < 3 ? { level: sc.level, levels: sc.levels, total: sc.total, seen: snap.seconds } : { ...old, seen: snap.seconds }); }
    placeOwner = new Map(); for (let k = 0; k + 5 < snap.places.length; k += 6) placeOwner.set(snap.places[k] as number, snap.places[k + 1] as number);
    if (selSet.size) { for (const id of [...selSet]) if (snap.id.indexOf(id) < 0 || snap.owner[snap.id.indexOf(id)] !== 0) selSet.delete(id); if (snap.id.indexOf(selUnit) < 0 && selSet.size) { selUnit = [...selSet][0] as number; selSet.delete(selUnit); } }
    if (cardFor >= PLACE_CARD && !$('card').hidden) placeCard(cardFor - PLACE_CARD);
    else if (cardFor >= 0 && !$('card').hidden) { const i = snap.id.indexOf(cardFor); if (i >= 0) unitCard(i); }
    for (const r of snap.reports) { const key = `${r.tick}:${r.unit}`; if (seenReports.has(key)) continue; seenReports.add(key); if (snap.tick - r.tick < 20) reportNote(r, `${r.owner === 0 ? 'Your' : 'Enemy'} ${(KINDS[r.kind]?.name ?? 'unit').toLowerCase()} ${r.reason === 'disabled' ? `had its ${(SYSTEM_NAMES[r.system ?? 0] ?? 'system').toLowerCase()} knocked out` : r.reason === 'destroyed' ? 'was destroyed' : r.reason === 'shot down' ? 'was shot down' : r.reason === 'flanked' ? 'was flanked and broke' : r.reason === 'out of supply' ? 'broke, out of supply' : r.reason === 'captured' ? 'was captured' : 'broke under fire'}`); }
    for (const a of snap.assaults) { const key = `${a.node}:${a.by}:${a.phase}`; if (!seenAssault.has(key)) { seenAssault.add(key); alertNote('assault', a.phase === 0 ? `Base under assault: ${placeName(a.node)}. Open it and tap Defend.` : `${placeName(a.node)}: the enemy broke through to the ${(PHASES[a.phase] ?? '').toLowerCase()}.`); } }
    if (snap.capLost >= 0 && !capToast) { capToast = true; alertNote('capital', 'Your national capital has fallen. Open one of your core cities and move the capital there.'); } else if (snap.capLost < 0) capToast = false;
    const s = snap.seconds, h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    $('clk').textContent = `${dateText(snap.day)} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; { const fc = $('fcount'); fc.hidden = snap.count === 0; fc.textContent = String(snap.count); fc.title = `${snap.count} unit${snap.count === 1 ? '' : 's'}`; }
  };
  const copy = gbytes.slice(); // the worker decodes its own copy of the road network
  sim.postMessage({ kind: 'init', seed, ...(saved ? { saved } : {}) } satisfies ToWorker);
  if (saved) homeSet.add(0);
  const hz = pack.horizon?.slice(), sb = pack.sea?.slice(), cb = pack.counties?.slice();
  const tg = elev.slice(), tm = man.terrain; // the worker gets its own copy of the elevation grid for terrain effects
  sim.postMessage({ kind: 'graph', bytes: copy, horizon: hz, sea: sb, counties: cb, terrain: { grid: tg, w: tm.w, h: tm.h, cell: tm.cell, x0: tm.x0, y1: tm.y1, offset: tm.offset } } satisfies ToWorker, [copy.buffer, tg.buffer, ...(hz ? [hz.buffer] : []), ...(sb ? [sb.buffer] : []), ...(cb ? [cb.buffer] : [])]);
  post({ kind: 'speed', ratio: simRatio });
  if (saved && catchTicks > 0) post({ kind: 'catchup', ticks: catchTicks });
}
const CAT_LETTER = ['L', 'A', 'I', 'R', 'Y', 'S', 'N', 'M'], KIND_LETTER = ['T', 'A', 'F', 'R', 'D', 'E', 'H', 'J', 'B', 'S', 'P', 'X', 'U', 'M', 'G', 'W', 'C', 'K', 'N', 'Q', 'Y', 'Z'];
let fogLayer: HTMLCanvasElement | null = null;
/** Dim everything the player's units cannot currently see, with a hole around each unit's sight radius. */
function drawFog(s: Snapshot): void {
  if (!fogLayer) fogLayer = document.createElement('canvas');
  if (fogLayer.width !== canvas.width || fogLayer.height !== canvas.height) { fogLayer.width = canvas.width; fogLayer.height = canvas.height; }
  const f = fogLayer.getContext('2d') as CanvasRenderingContext2D;
  f.setTransform(dpr, 0, 0, dpr, 0, 0); f.globalCompositeOperation = 'source-over'; f.clearRect(0, 0, W, H);
  f.fillStyle = 'rgba(8,14,28,0.5)'; f.fillRect(0, 0, W, H);
  f.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < s.count; i++) {
    const r = (s.sight[i] as number) * cam.scale; if (!(r > 0) || !isFinite(r)) continue;
    const x = X(s.pos[i * 2] as number), y = Y(s.pos[i * 2 + 1] as number); if (!isFinite(x) || !isFinite(y)) continue;
    const gr = f.createRadialGradient(x, y, r * 0.7, x, y, r);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    f.fillStyle = gr; f.beginPath(); f.arc(x, y, r, 0, 7); f.fill();
  }
  // held places lift the fog around them (a place you just lost fades out); radar posts get a dashed ring (aircraft at full range)
  for (let k = 0; k + 6 < s.eyes.length; k += 7) {
    const r = (s.eyes[k + 2] as number) * cam.scale; if (r <= 0) continue;
    const x = X(s.eyes[k] as number), y = Y(s.eyes[k + 1] as number), gr = f.createRadialGradient(x, y, r * 0.8, x, y, r);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); f.fillStyle = gr; f.beginPath(); f.arc(x, y, r, 0, 7); f.fill();
  }
  // home awareness: a held state is clear where the locals tell you everything, hazy where they tell you less, grey where they tell you little
  const img = intelImage(s);
  if (img && sg) { f.setTransform(dpr, 0, 0, dpr, 0, 0); f.imageSmoothingEnabled = true; f.drawImage(img, X(sg.x0), Y(sg.y0 + sg.h * sg.cell), sg.w * sg.cell * cam.scale, sg.h * sg.cell * cam.scale); }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(fogLayer, 0, 0); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // held states where the locals hide things are washed grey, hazy ones lightly
  if (img && sg && tintImg) { ctx.imageSmoothingEnabled = true; ctx.drawImage(tintImg, X(sg.x0), Y(sg.y0 + sg.h * sg.cell), sg.w * sg.cell * cam.scale, sg.h * sg.cell * cam.scale); }
}
// ---------- counties (design 16.7): shaded by who holds most of each county ----------
const cgrid: CountyGrid | null = pack.counties ? decodeCounties(pack.counties) : null;
let showCounties = true, cKey = '', cImg: HTMLCanvasElement | null = null;
if (!cgrid) { const cb = $('counties') as HTMLButtonElement; cb.classList.remove('on'); cb.title = 'County shading needs the newest map pack, which is still building. It switches on by itself once the pack is published.'; showCounties = false; }
const hexRgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
/** One pixel per county cell: the colour of the biggest holder, stronger the larger its share (under a quarter stays clear). */
function countyImage(s: Snapshot): HTMLCanvasElement | null {
  if (!cgrid || !s.counties.length) return null;
  const key = s.counties.join(',') + '|' + s.held.join(',');
  if (key === cKey && cImg) return cImg;
  cKey = key; cImg = cImg ?? document.createElement('canvas'); cImg.width = cgrid.w; cImg.height = cgrid.h;
  const top = new Map<number, [number, number]>(); for (let k = 0; k + 4 < s.counties.length; k += 5) top.set(s.counties[k] as number, [s.counties[k + 1] as number, s.counties[k + 2] as number]);
  const c = cImg.getContext('2d') as CanvasRenderingContext2D, d = c.createImageData(cgrid.w, cgrid.h);
  for (let j = 0; j < cgrid.h; j++) for (let i = 0; i < cgrid.w; i++) {
    const cid = cgrid.ids[j * cgrid.w + i] as number, t = top.get(cid), p0 = (j * cgrid.w + i) * 4;
    if (!t || t[1] < 25) {
      // a county inside a state you hold, where you own too little of it to count: a faint wash of your colour so the state still reads as yours
      if (cid && s.held.includes(cgrid.state[cid - 1] as number)) { const [r0, g0, b0] = hexRgb(OWNER_COL[0] ?? '#3b82f6'); d.data[p0] = r0; d.data[p0 + 1] = g0; d.data[p0 + 2] = b0; d.data[p0 + 3] = 14; }
      continue;
    }
    const [r, gg, b] = hexRgb(OWNER_COL[t[0]] ?? '#888888'), p = (j * cgrid.w + i) * 4;
    d.data[p] = r; d.data[p + 1] = gg; d.data[p + 2] = b; d.data[p + 3] = t[1] > 50 ? 70 + Math.round((t[1] - 50) * 0.8) : 38;
  }
  c.putImageData(d, 0, 0); return cImg;
}
function drawCounties(s: Snapshot): void {
  const img = countyImage(s); if (!img || !cgrid) return;
  ctx.imageSmoothingEnabled = false; ctx.drawImage(img, X(cgrid.x0), Y(cgrid.y1), cgrid.w * cgrid.cell * cam.scale, cgrid.h * cgrid.cell * cam.scale);
}
/** County borders: thin and quiet, the selected county outlined in the accent colour. Shown with the Counties button. */
let cEdges: CountyEdges | null = null, selCounty = 0;
function drawCountyLines(): void {
  if (!cgrid) return;
  const e = (cEdges = cEdges ?? countyEdges(cgrid)), z = zoomF(), dark = css().dark, n = e.a.length;
  const base = new Path2D(), pick = new Path2D();
  for (let k = 0; k < n; k++) {
    const ax = X(e.seg[k * 4] as number), ay = Y(e.seg[k * 4 + 1] as number), bx = X(e.seg[k * 4 + 2] as number), by = Y(e.seg[k * 4 + 3] as number);
    if ((ax < -20 && bx < -20) || (ax > W + 20 && bx > W + 20) || (ay < -20 && by < -20) || (ay > H + 20 && by > H + 20)) continue;
    const p = selCounty && (e.a[k] === selCounty || e.b[k] === selCounty) ? pick : base;
    p.moveTo(ax, ay); p.lineTo(bx, by);
  }
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = dark ? `rgba(235,235,235,${Math.min(0.34, 0.14 + 0.06 * z)})` : `rgba(30,30,30,${Math.min(0.4, 0.16 + 0.08 * z)})`; ctx.lineWidth = 1; ctx.stroke(base);
  if (selCounty) { ctx.strokeStyle = dark ? 'rgba(120,190,255,0.95)' : 'rgba(10,90,190,0.95)'; ctx.lineWidth = 2.5; ctx.stroke(pick); }
  ctx.restore();
}
/**
 * 6.9: the border follows county control. Where two neighbouring counties have different biggest holders (each over a
 * quarter of its county), a two-colour line is drawn: the edges are cached and rebuilt only when control changes.
 */
let frontKey = '', frontIdx: number[] = [];
function drawFront(s: Snapshot): void {
  if (!cgrid || !s.counties.length) return;
  cEdges = cEdges ?? countyEdges(cgrid);
  const e = cEdges, key = s.counties.join(',');
  if (key !== frontKey) {
    frontKey = key; frontIdx = [];
    const top = new Map<number, number>(); for (let k = 0; k + 4 < s.counties.length; k += 5) if ((s.counties[k + 2] as number) >= 25) top.set(s.counties[k] as number, s.counties[k + 1] as number);
    for (let k = 0; k < e.a.length; k++) { const ta = top.get(e.a[k] as number), tb = top.get(e.b[k] as number); if (ta !== undefined && tb !== undefined && ta !== tb) frontIdx.push(k); }
  }
  if (!frontIdx.length) return;
  const top = new Map<number, number>(); for (let k = 0; k + 4 < s.counties.length; k += 5) top.set(s.counties[k] as number, s.counties[k + 1] as number);
  const byPair = new Map<string, Path2D>();
  for (const k of frontIdx) {
    const ax = X(e.seg[k * 4] as number), ay = Y(e.seg[k * 4 + 1] as number), bx = X(e.seg[k * 4 + 2] as number), by = Y(e.seg[k * 4 + 3] as number);
    if ((ax < -20 && bx < -20) || (ax > W + 20 && bx > W + 20) || (ay < -20 && by < -20) || (ay > H + 20 && by > H + 20)) continue;
    const o1 = top.get(e.a[k] as number) as number, o2 = top.get(e.b[k] as number) as number, key2 = o1 < o2 ? `${o1}:${o2}` : `${o2}:${o1}`;
    const p = byPair.get(key2) ?? byPair.set(key2, new Path2D()).get(key2) as Path2D; p.moveTo(ax, ay); p.lineTo(bx, by);
  }
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
  for (const [pair, path] of byPair) {
    const [o1, o2] = pair.split(':').map(Number) as [number, number];
    ctx.setLineDash([]); ctx.strokeStyle = OWNER_COL[o1] ?? '#888888'; ctx.lineWidth = 2.6; ctx.stroke(path);
    ctx.setLineDash([7, 7]); ctx.strokeStyle = OWNER_COL[o2] ?? '#888888'; ctx.lineWidth = 2.6; ctx.stroke(path);
  }
  ctx.restore();
}
/** Places (towns, cities, ports, airfields, bases) of each county, built once. */
let cPlaces: Map<number, number[]> | null = null;
function placesOfCounty(c: number): number[] {
  if (!cPlaces) { cPlaces = new Map(); for (let n = 0; n < g.header.nodes; n++) { if (placeTierOf(n) < 0) continue; const k = countyAtNode(n); if (k) (cPlaces.get(k) ?? cPlaces.set(k, []).get(k) as number[]).push(n); } }
  return cPlaces.get(c) ?? [];
}
/** The card for a tapped county: name, state, what you hold and what the tint means, its places with their holders, and its mood. */
function countyCardHtml(c: number): string {
  if (!cgrid || !snap) return '';
  let top = -1, topPct = 0, mine = 0, mood = -1;
  for (let k = 0; k + 4 < snap.counties.length; k += 5) if (snap.counties[k] === c) { top = snap.counties[k + 1] as number; topPct = snap.counties[k + 2] as number; mine = snap.counties[k + 3] as number; mood = snap.counties[k + 4] as number; }
  const ps = placesOfCounty(c).slice().sort((a, b) => placeTierOf(a) - placeTierOf(b) || (g.nodePop[b] as number) - (g.nodePop[a] as number));
  let pop = 0; for (const n of ps) pop += g.nodePop[n] as number;
  const st = cgrid.state[c - 1] as number, holderName = (o: number): string => (o < 0 ? 'Nobody' : o === 0 ? 'You' : 'The enemy');
  const tint = top < 0 || topPct < 25 ? 'No tint: nobody holds a quarter of it.' : `<span class="sw" style="background:${OWNER_COL[top] ?? '#888'}"></span> Tinted for ${top === 0 ? 'you' : 'the enemy'}, who hold${top === 0 ? '' : 's'} ${topPct} % of it (a light tint is 25 to 50 %, a strong one over 50 %).`;
  const sees = mine > 50 ? 'you see every unit in it' : mine >= 25 ? 'you see blips of units in it' : 'it shows you nothing by itself';
  const list = ps.slice(0, 8).map((n) => { const p = placeInfo(snap as Snapshot, n); return `<button class="blow" data-cplace="${n}" title="Open this place">${placeName(n)}</button> <span class="k">${TIER_NAMES[placeTierOf(n)] ?? 'Place'} · ${holderName(p ? p.owner : -1)}</span>`; }).join('<br>') + (ps.length > 8 ? `<br><span class="k">and ${ps.length - 8} more</span>` : '');
  return `<h3>${cgrid.names[c - 1] ?? 'County'}</h3><table>${row('State', stateName(st))}${row('You hold', `${mine} % of it: ${sees}`)}${top >= 0 && top !== 0 ? row('Biggest holder', `The enemy, ${topPct} %`) : ''}${pop ? row('Population in its places', pop.toLocaleString()) : ''}${mood >= 0 ? row('County mood of you', `${mood} / 100 (average of its towns)`) : ''}</table><span class="k">${tint} Counties are never bought or lost; you hold one by holding its places.</span><h4>Places (${ps.length})</h4>${ps.length ? list : '<span class="k">No towns recorded here yet.</span>'}`;
}
/** Shows the county under a screen point (0 = none). Returns whether a card was shown. */
function countyTap(sx: number, sy: number): boolean {
  if (!cgrid || !showCounties || !snap) return false;
  const c = countyAtPoint(cgrid, (sx - W / 2) / cam.scale + cam.cx, cam.cy - (sy - H / 2) / cam.scale); if (!c) return false;
  selCounty = c; selNode = -1; selEdge = -1; showCard(countyCardHtml(c)); dirty = true; return true;
}
/** The county card rows of a place: its name, how much of it you hold, what that shows you, and its mood. */
function countyRows(n: number): string {
  if (!cgrid || !snap) return '';
  const c = countyAtNode(n); if (!c) return '';
  let mine = 0, mood = -1, top = -1, topPct = 0;
  for (let k = 0; k + 4 < snap.counties.length; k += 5) if (snap.counties[k] === c) { top = snap.counties[k + 1] as number; topPct = snap.counties[k + 2] as number; mine = snap.counties[k + 3] as number; mood = snap.counties[k + 4] as number; }
  const sees = mine > 50 ? 'you see every unit in it' : mine >= 25 ? 'you see blips of units in it' : 'it shows you nothing';
  return row('County', cgrid.names[c - 1] ?? '?') + row('You hold', `${mine} % of it: ${sees}`) + (top >= 0 && top !== 0 ? row('Biggest holder', `${top === 0 ? 'You' : 'The enemy'}, ${topPct} %`) : '') + (mood >= 0 ? row('County mood of you', `${mood} / 100 (average of the towns here; it sets how locals treat you)`) : '');
}
function countyAtNode(n: number): number {
  if (!cgrid) return 0;
  const i = Math.floor(((g.nodeX[n] as number) - cgrid.x0) / cgrid.cell), j = Math.floor((cgrid.y1 - (g.nodeY[n] as number)) / cgrid.cell);
  return i < 0 || j < 0 || i >= cgrid.w || j >= cgrid.h ? 0 : (cgrid.ids[j * cgrid.w + i] as number);
}
// ---------- territory borders (design 6.0e, Justin's pick C: front-aware) ----------
/** Each state outline ring with its state and, per segment, the state across it (NO_STATE: sea, abroad or outside the region). */
let rings: { st: number; x: Float32Array; y: Float32Array; across: Uint8Array }[] | null = null;
function buildRings(): void {
  if (!sg) { rings = []; return; }
  const out: NonNullable<typeof rings> = [], OFF = 8000;
  overlay.borders.forEach((b, r) => {
    const n = b.length / 2, x = new Float32Array(n), y = new Float32Array(n);
    for (let i = 0; i < n; i++) { x[i] = b[i * 2] as number; y[i] = b[i * 2 + 1] as number; }
    // which state the ring outlines: from the pack when it says, else from a point inside it
    let st = overlay.borderState?.[r] ?? NO_STATE;
    if (st === NO_STATE) {
      let a = 0, cx = 0, cy = 0;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, c = (x[i] as number) * (y[j] as number) - (x[j] as number) * (y[i] as number); a += c; cx += ((x[i] as number) + (x[j] as number)) * c; cy += ((y[i] as number) + (y[j] as number)) * c; }
      if (a) st = sg.at(cx / (3 * a), cy / (3 * a));
      if (st === NO_STATE) { let bd = Infinity; overlay.states.forEach((s, k) => { const d = Math.hypot(s.x - (x[0] as number), s.y - (y[0] as number)); if (d < bd) { bd = d; st = k; } }); }
    }
    const across = new Uint8Array(n).fill(NO_STATE);
    for (let i = 0; i + 1 < n; i++) {
      const mx = ((x[i] as number) + (x[i + 1] as number)) / 2, my = ((y[i] as number) + (y[i + 1] as number)) / 2, dx = (x[i + 1] as number) - (x[i] as number), dy = (y[i + 1] as number) - (y[i] as number), L = Math.hypot(dx, dy) || 1;
      const a = sg.at(mx - (dy / L) * OFF, my + (dx / L) * OFF), b2 = sg.at(mx + (dy / L) * OFF, my - (dx / L) * OFF);
      across[i] = a !== st ? a : b2 !== st ? b2 : NO_STATE;
    }
    out.push({ st, x, y, across });
  });
  rings = out;
}
const hexA = (hex: string, a: number): string => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
/** A soft glow inside each nation's land, a thick two-colour line where rivals meet, and a light dashed line elsewhere; your states fade with poorer intel. */
function drawBorders(s: Snapshot): void {
  if (!s.holders.length) return;
  if (!rings) buildRings();
  const holder = new Map<number, number>(); for (const [st, n] of s.holders) if (!holder.has(st)) holder.set(st, n);
  const nations = [...new Set(holder.values())].sort((a, b) => a - b);
  for (const n of nations) {
    const col = OWNER_COL[n] ?? '#888', land = new Path2D(), front = new Path2D(), edge: Path2D[] = [new Path2D(), new Path2D(), new Path2D()];
    for (const r of rings as NonNullable<typeof rings>) {
      if (holder.get(r.st) !== n) continue;
      const fade = n === 0 ? clarity(s, r.st) : 2;
      for (let i = 0; i < r.x.length; i++) { const px = X(r.x[i] as number), py = Y(r.y[i] as number); if (i) land.lineTo(px, py); else land.moveTo(px, py); }
      land.closePath();
      for (let i = 0; i + 1 < r.x.length; i++) {
        const other = holder.get(r.across[i] as number); if (other === n) continue; // inside one nation: no line
        const p = other !== undefined ? front : (edge[fade] as Path2D);
        p.moveTo(X(r.x[i] as number), Y(r.y[i] as number)); p.lineTo(X(r.x[i + 1] as number), Y(r.y[i + 1] as number));
      }
    }
    ctx.save(); ctx.clip(land); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = hexA(col, 0.14); ctx.lineWidth = 26; ctx.stroke(land); ctx.strokeStyle = hexA(col, 0.18); ctx.lineWidth = 12; ctx.stroke(land);
    // the front: each side's colour on its own side of the line
    ctx.strokeStyle = hexA(col, 0.95); ctx.lineWidth = 8; ctx.stroke(front);
    ctx.restore();
    ctx.setLineDash([7, 5]); ctx.lineWidth = 2;
    edge.forEach((p, f) => { ctx.strokeStyle = hexA(col, [0.4, 0.6, 0.85][f] as number); ctx.stroke(p); });
    ctx.setLineDash([]);
  }
}
/** The chip under the top bar says which state you are looking at (or your selected unit is in) and who holds it. */
let whereKey = '';
function updateWhere(): void {
  const el = $('where');
  if (!sg) { el.hidden = true; return; }
  let st = sg.at(cam.cx, cam.cy), prefix = '';
  if (snap && selUnit >= 0) {
    const i = snap.id.indexOf(selUnit);
    if (i >= 0) { const n = snap.node[i] as number, ux = snap.pos[i * 2] as number, uy = snap.pos[i * 2 + 1] as number, us = n >= 0 && !snap.dest[i] ? (g.nodeState[n] as number) : sg.at(ux, uy); if (us !== NO_STATE) { st = us; prefix = 'Your unit is in '; } }
  }
  if (st === NO_STATE) { if (whereKey !== 'none') { whereKey = 'none'; el.textContent = 'Outside the pilot region'; } el.hidden = false; return; }
  const holder = snap ? snap.holders.find((h) => h[0] === st) : undefined, who = !holder ? 'unclaimed' : holder[1] === 0 ? 'yours' : 'held by the enemy';
  const key = `${prefix}|${st}|${who}`; el.hidden = false;
  if (key === whereKey) return;
  whereKey = key; el.innerHTML = `<i style="background:${holder ? OWNER_COL[holder[1]] ?? '#888' : '#7d8794'}"></i>${prefix}${stateName(st)} · ${who}`;
}
let indFor: Snapshot | null = null, indMap = new Map<number, Industry>();
/** The viewer's own places by node, rebuilt once per snapshot. */
function indOf(s: Snapshot): Map<number, Industry> { if (indFor !== s) { indFor = s; indMap = new Map(s.industry.map((x) => [x.node, x])); } return indMap; }
/** Travel heading of each unit (radians, 0 = east, world axes), kept from its last noticeable move. */
const heading = new Map<number, { x: number; y: number; hd: number }>();
function headingOf(id: number, x: number, y: number, goal?: [number, number]): number {
  const h = heading.get(id);
  if (!h) { heading.set(id, { x, y, hd: Math.PI / 2 }); return Math.PI / 2; }
  if (Math.hypot(x - h.x, y - h.y) > 8) { h.hd = Math.atan2(y - h.y, x - h.x); h.x = x; h.y = y; }
  else if (goal && Math.hypot(goal[0] - x, goal[1] - y) > 8) h.hd = Math.atan2(goal[1] - y, goal[0] - x);
  return h.hd;
}
const ageText = (s: number): string => (s < 90 ? 'now' : s < 5400 ? `${Math.round(s / 60)}m` : `${Math.round(s / 3600)}h`);
function drawUnits(): void {
  if (!snap) return;
  if (showCounties) { drawCounties(snap); drawCountyLines(); }
  drawFront(snap);
  if (!god) drawFog(snap);
  drawBorders(snap);
  if (snap.blown.length) { ctx.strokeStyle = '#ff2a2a'; ctx.lineWidth = 5; ctx.setLineDash([3, 4]); ctx.beginPath(); for (const e of snap.blown) for (let k = g.edgeShapeStart[e] as number; k < (g.edgeShapeStart[e + 1] as number); k++) { const x = X(g.shapeX[k] as number), y = Y(g.shapeY[k] as number); if (k === g.edgeShapeStart[e]) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); ctx.setLineDash([]); }
  if (showSupply) drawSupply(snap);
  drawDrag(); drawBox(); drawStanding();
  if (snap.closed.length) { ctx.strokeStyle = '#8fd3ff'; ctx.lineWidth = 6; ctx.setLineDash([2, 5]); ctx.beginPath(); for (const e of snap.closed) for (let k = g.edgeShapeStart[e] as number; k < (g.edgeShapeStart[e + 1] as number); k++) { const x = X(g.shapeX[k] as number), y = Y(g.shapeY[k] as number); if (k === g.edgeShapeStart[e]) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); ctx.setLineDash([]); }
  ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // field works: a small diamond (hollow while being built, dashed ring for radar and relay sites), red when it is an enemy's
  for (let k = 0; k + 7 < snap.works.length; k += 8) {
    const x = X(snap.works[k + 3] as number), y = Y(snap.works[k + 4] as number), mine = snap.works[k + 1] === sideSel, on = snap.works[k + 5] === 1, c = mine ? '#2e7bd6' : '#d64545';
    ctx.strokeStyle = c; ctx.fillStyle = on ? c : 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x + 8, y); ctx.lineTo(x, y + 8); ctx.lineTo(x - 8, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillText(['O', 'R', 'L', 'D', 'P'][snap.works[k + 2] as number] ?? 'F', x, y + 0.5);
  }
  for (const n of snap.depots) { const x = X(g.nodeX[n] as number), y = Y(g.nodeY[n] as number); ctx.fillStyle = '#2e9e5b'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.fillRect(x - 9, y - 9, 18, 18); ctx.strokeRect(x - 9, y - 9, 18, 18); ctx.fillStyle = '#fff'; ctx.fillText('D', x, y + 0.5); }
  drawMarches(snap);
  // what the player's sensors know about the enemy: blips, categories, identified units, fading with age
  for (const c of snap.contacts) {
    const x = X(c.x), y = Y(c.y); if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
    const age = snap.seconds - c.t * 6, fresh = age < 90;
    ctx.globalAlpha = fresh ? 1 : Math.max(0.3, 1 - age / 14400);
    if (c.level === 1) { // an unknown blip stays a grey diamond: nothing but "something is there"
      ctx.fillStyle = '#7d8794'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.setLineDash(fresh ? [] : [3, 3]);
      ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + 9, y); ctx.lineTo(x, y + 9); ctx.lineTo(x - 9, y); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#fff'; ctx.fillText('?', x, y + 0.5);
    } else { // hostile contacts are hexagons too, with a red edge (dashed when only last known), so they read as a different kind of thing than yours
      drawBanner(ctx, x, y, { col: c.level >= 3 ? OWNER_COL[c.owner] ?? '#888' : '#7d8794', edge: '#ff5a4d', letter: c.level === 2 ? CAT_LETTER[c.cat] ?? '?' : KIND_LETTER[c.kind] ?? '?', str: 100, fuel: 100, broken: false, moving: false, known: false, ghost: !fresh, ...(foeHp.has(c.unit) ? { hp: foeHp.get(c.unit) as number, engaged: true } : {}) }, 10);
      ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    }
    if (!fresh) { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000c'; ctx.lineWidth = 3; ctx.strokeText(ageText(age), x, y + 20); ctx.fillText(ageText(age), x, y + 20); }
    ctx.globalAlpha = 1;
  }
  // where units fell (a cross that fades over about half an hour of game time), then the fights themselves
  for (const r of snap.reports) if (r.x !== undefined && r.y !== undefined && (r.reason === 'destroyed' || r.reason === 'shot down') && snap.tick - r.tick < FALLEN_TICKS) { const x = X(r.x), y = Y(r.y); if (x > -20 && y > -20 && x < W + 20 && y < H + 20) drawFallen(ctx, x, y, snap.tick - r.tick, OWNER_COL[r.owner] ?? '#888'); }
  for (const b of snap.battles) { const x = X(b.x), y = Y(b.y); if (x > -60 && y > -60 && x < W + 60 && y < H + 60) drawBattle(ctx, x, y, b, b.id === selBattle); }
  if (selContact >= 0 && $('card').dataset['contact'] === String(selContact)) {
    const c = snap.contacts.find((q) => q.unit === selContact);
    if (c) { const tr = selTrack; drawContactSel(ctx, X(c.x), Y(c.y), tr, cam.scale, tr?.dest ? { x: X(g.nodeX[tr.dest.node] as number), y: Y(g.nodeY[tr.dest.node] as number) } : null); }
  }
  const selIdx = snap.id.indexOf(selUnit), at = markerLayout(snap);
  // which units belong to the picked group: they stay bright, everything else of yours dims a little so membership reads at a glance
  const focus = focusIds(snap, selIdx); let shown = 0; for (let i = 0; i < snap.count; i++) if (snap.owner[i] === 0 && (at[i * 2] as number) > -1e3) shown++;
  drawGroupMarks(at, focus);
  for (let i = 0; i < snap.count; i++) {
    const x = at[i * 2] as number, y = at[i * 2 + 1] as number, x0 = X(snap.pos[i * 2] as number), y0 = Y(snap.pos[i * 2 + 1] as number);
    if (!isFinite(x) || !isFinite(y) || !isFinite(x0) || !isFinite(y0) || x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
    // a marker pushed aside to keep a crowd tappable keeps a thin line to where the unit really is
    if ((x !== x0 || y !== y0) && !(focus && focus.size > 6 && focus.has(snap.id[i] as number))) { ctx.strokeStyle = '#fffc'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x, y); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x0, y0, 2.5, 0, 7); ctx.fill(); }
    const edge = i === selIdx || selSet.has(snap.id[i] as number) ? '#ffd24a' : (snap.sup[i] as number) <= 0 ? '#ff2a2a' : (snap.sup[i] as number) < 25 || (snap.fuel[i] as number) < 15 || (snap.ammo[i] as number) < 25 || (snap.parts[i] as number) < PARTS_LOW ? '#ffb020' : '#fff';
    const dim = !!focus && snap.owner[i] === 0 && !focus.has(snap.id[i] as number); ctx.globalAlpha = dim ? 0.5 : 1;
    // figures only for the picked group, or when the screen is not crowded: 55 units of figures would bury the map
    if (zoomF() >= FIGURE_ZOOM && (snap.carrier[i] as number) < 0 && (i === selIdx || (focus ? focus.has(snap.id[i] as number) && focus.size <= 4 : false) || shown <= 6 || (snap.owner[i] !== 0 && shown <= 12))) { // zoomed right in, the unit's figures open out behind its banner
      const own = snap.owner[i] === 0, hd = headingOf(snap.id[i] as number, snap.pos[i * 2] as number, snap.pos[i * 2 + 1] as number, goalOf(snap, i));
      drawFigures(ctx, x, y, snap.kind[i] as number, snap.str[i] as number, hd, own ? '#4aa3ff' : '#e0645c', own ? '#0d3b66' : '#7a1010');
    }
    drawBanner(ctx, x, y, { col: OWNER_COL[snap.owner[i] as number] ?? '#888', edge, letter: KIND_LETTER[snap.kind[i] as number] ?? '?', str: groupStr(snap, i), fuel: snap.fuel[i] as number, broken: (snap.mor[i] as number) <= BROKEN, moving: snap.state[i] === 1, known: true, ghost: false, hp: groupStr(snap, i), engaged: snap.eng[i] === 1 }, i === selIdx || selSet.has(snap.id[i] as number) ? 12 : 11);
    { const fg = foldedGroup(snap, i); if (fg) drawChip(ctx, x, y, String((groupsOf(snap).idxs.get(fg.id) as number[]).length)); const sc = stackCount.get(i); if (sc) drawChip(ctx, x, y, `+${sc}`); }
    { const f = topFormOf(snap, snap.id[i] as number); if (f) { drawEchelon(ctx, x, y, f.ech); if (selIdx >= 0 && topFormOf(snap, selUnit)?.id === f.id && i !== selIdx) { ctx.strokeStyle = '#ffd24acc'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(x, y, 17, 0, 7); ctx.stroke(); ctx.setLineDash([]); } } }
    ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if ((snap.disabled[i * 4] as number) + (snap.disabled[i * 4 + 1] as number) + (snap.disabled[i * 4 + 2] as number) + (snap.disabled[i * 4 + 3] as number) > 0) { ctx.fillStyle = '#ef4b3c'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.fillRect(x + 6, y + 6, 7, 7); ctx.strokeRect(x + 6, y + 6, 7, 7); }
    { const l = snap.link[i] as number; if (l >= LINK_CUT) { ctx.fillStyle = l === LINK_JAMMED ? '#ef4b3c' : '#6b7480'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x - 10, y - 10, 4, 0, 7); ctx.fill(); ctx.stroke(); } }
    if ((i === selIdx || selSet.has(snap.id[i] as number)) && snap.owner[i] === 0 && (snap.carrier[i] as number) < 0) { // the light red ring: how far it can hit (artillery reaches far past its sight and needs a spotter)
      const r0 = attackReach(snap.kind[i] as number).m, ar = r0 * (r0 === ENGAGE_M ? (snap.spread?.[i * 3 + 2] ?? 1) : 1) * cam.scale; /* direct fire grows with the group's spread */ if (ar > 6) { ctx.save(); ctx.fillStyle = 'rgba(255,90,80,.10)'; ctx.strokeStyle = 'rgba(255,110,100,.85)'; ctx.lineWidth = 1.6; ctx.setLineDash([8, 5]); ctx.beginPath(); ctx.arc(x0, y0, ar, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore(); }
    }
    if ((i === selIdx || selSet.has(snap.id[i] as number)) && snap.owner[i] === 0 && (snap.orderHunt[i] as number) >= 0) { // a dashed line to what it is aimed at, with a cross on it
      const c = snap.contacts.find((q) => q.unit === snap!.orderHunt[i]); if (c) { const cx = X(c.x), cy = Y(c.y); ctx.save(); ctx.strokeStyle = 'rgba(255,110,100,.95)'; ctx.lineWidth = 1.8; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(cx, cy); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 11, 0, 7); ctx.moveTo(cx - 16, cy); ctx.lineTo(cx - 6, cy); ctx.moveTo(cx + 6, cy); ctx.lineTo(cx + 16, cy); ctx.moveTo(cx, cy - 16); ctx.lineTo(cx, cy - 6); ctx.moveTo(cx, cy + 6); ctx.lineTo(cx, cy + 16); ctx.stroke(); ctx.restore(); }
    }
    if (i === selIdx) { const r = linkReach(snap.kind[i] as number, snap.emit[i] as number) * cam.scale; if (r > 0) { ctx.setLineDash([6, 6]); ctx.strokeStyle = snap.kind[i] === EW ? '#ef4b3ccc' : '#7fd1ffcc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x0, y0, r, 0, 7); ctx.stroke(); ctx.setLineDash([]); } }
    if (snap.state[i] === 2) { ctx.fillStyle = '#ff2a2a'; ctx.fillText('!', x + 11, y - 9); }
    ctx.globalAlpha = 1;
    { const n = aboardOf(snap, snap.id[i] as number).length; if (n) { ctx.fillStyle = '#ffd24a'; ctx.strokeStyle = '#000c'; ctx.lineWidth = 3; ctx.strokeText(`+${n}`, x + 13, y + 10); ctx.fillText(`+${n}`, x + 13, y + 10); } }
  }

}
/** The ids of the units of the group picked on the map (the rank chosen in the chain row, else the top group), or null when the pick is not in a group. */
function focusIds(s: Snapshot, selIdx: number): Set<number> | null {
  if (selIdx < 0 || s.owner[selIdx] !== 0) return null;
  const id = s.id[selIdx] as number, f = (selForm ? s.forms.find((x) => x.id === selForm && x.units.includes(id)) : undefined) ?? topFormOf(s, id);
  if (!f) return null; const out = new Set<number>(f.units); for (const u of selSet) out.add(u); return out;
}
/**
 * Group membership on the map: every group with two or more markers on screen gets its own coloured ring, a plate with the rank mark,
 * name and count above it, and the picked group also gets spokes from each member to the group centre.
 */
function drawGroupMarks(at: Float32Array, focus: Set<number> | null): void {
  if (!snap) return; const s = snap, gi = groupsOf(s), selIdx = s.id.indexOf(selUnit);
  for (const [fid, idx] of gi.idxs) {
    const ix = idx.filter((i) => (at[i * 2] as number) > -1e3 && !stackCount.has(i)); if (ix.length < 2) continue;
    const f = s.forms.find((x) => x.id === fid) as Form, on = !!focus && ix.some((i) => focus.has(s.id[i] as number)), col = groupCol(fid);
    const cx = ix.reduce((a, i) => a + (at[i * 2] as number), 0) / ix.length, cy = ix.reduce((a, i) => a + (at[i * 2 + 1] as number), 0) / ix.length;
    if (cx < -80 || cy < -80 || cx > W + 80 || cy > H + 80) continue;
    const r = Math.max(...ix.map((i) => Math.hypot((at[i * 2] as number) - cx, (at[i * 2 + 1] as number) - cy))) + 24;
    ctx.save(); ctx.globalAlpha = focus && !on ? 0.4 : 1;
    ctx.fillStyle = col + (on ? '26' : '14'); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = on ? 3 : 2; ctx.setLineDash(on ? [] : [7, 5]); ctx.stroke(); ctx.setLineDash([]);
    if (on && ix.length <= 12) { ctx.lineWidth = 1.2; ctx.strokeStyle = col + 'cc'; ctx.beginPath(); for (const i of ix) { ctx.moveTo(cx, cy); ctx.lineTo(at[i * 2] as number, at[i * 2 + 1] as number); } ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 7); ctx.fill(); }
    // a sub-rank picked in the chain row (say one company of a battalion) gets a second, brighter ring
    if (on && selForm && selForm !== fid && selIdx >= 0) { const sub = s.forms.find((x) => x.id === selForm); const mi = sub ? ix.filter((i) => sub.units.includes(s.id[i] as number)) : []; if (mi.length) { const mx = mi.reduce((a, i) => a + (at[i * 2] as number), 0) / mi.length, my = mi.reduce((a, i) => a + (at[i * 2 + 1] as number), 0) / mi.length, mr = Math.max(14, ...mi.map((i) => Math.hypot((at[i * 2] as number) - mx, (at[i * 2 + 1] as number) - my))) + 16; ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 7); ctx.stroke(); } }
    const label = `${f.name || `${ordinal(f.ord)} ${ECH_NAMES[f.ech]}`} · ${ix.length}`; ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(label).width + 22, py = cy - r - 10;
    ctx.fillStyle = '#101a15e8'; ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(cx - w / 2, py - 9, w, 18, 9); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillText(label, cx + 6, py + 0.5); drawEchelon(ctx, cx - w / 2 + 11, py + 9, f.ech, 4);
    ctx.restore();
  }
}
function drawDrag(): void {
  if (!snap || dragFrom < 0 || !dragPos) return; const at = markerLayout(snap), r = canvas.getBoundingClientRect();
  const x = at[dragFrom * 2] as number, y = at[dragFrom * 2 + 1] as number, px = dragPos[0] - r.left, py = dragPos[1] - r.top;
  const to = markerAt(dragPos[0], dragPos[1], dragFrom);
  ctx.strokeStyle = to >= 0 ? '#3ccf6e' : '#ffd24a'; ctx.lineWidth = 3; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(px, py); ctx.stroke(); ctx.setLineDash([]);
  if (to >= 0) { ctx.beginPath(); ctx.arc(at[to * 2] as number, at[to * 2 + 1] as number, 19, 0, 7); ctx.stroke(); }
}
const goalOf = (s: Snapshot, i: number): [number, number] | undefined => { const gx = s.goal[i * 2] as number; return Number.isNaN(gx) ? undefined : [gx, s.goal[i * 2 + 1] as number]; };
const etaPill = (t: string, x: number, y: number): void => { pills.push([t, x, y]); };
function paintPill(t: string, x: number, y: number): void {
  ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(t).width + 10; ctx.fillStyle = '#101820e0'; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 16, w, 16, 8); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(t, x, y - 7.5);
}
/** Persistent dotted march paths for your moving units, each with its arrival time at the far end (every unit when few, else the selected one). */
function drawMarches(s: Snapshot): void {
  let moving = 0; for (let i = 0; i < s.count; i++) if ((s.eta[i] as number) > 0) moving++;
  if (!moving) return;
  // Declutter: many marching units would paint every road with dots. Everyone's path shows only while a handful move; with more, the picked
  // units' paths show, and a path that is not picked is cut after 120 km and the whole layer after a point budget.
  const selIdx = s.id.indexOf(selUnit), all = moving <= 6;
  let budget = 6000;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let i = 0; i < s.count; i++) {
    if ((s.eta[i] as number) <= 0 || (s.carrier[i] as number) >= 0) continue;
    const sel = i === selIdx, picked = sel || selSet.has(s.id[i] as number); if (!picked && !all) continue;
    if (!picked && budget <= 0) continue;
    let pts = marchPoints(g, s, i); if (pts.length < 2) continue;
    if (!picked) { let len = 0, cut = pts.length; for (let k = 1; k < pts.length; k++) { len += Math.hypot((pts[k]![0]) - (pts[k - 1]![0]), (pts[k]![1]) - (pts[k - 1]![1])); if (len > 120000) { cut = k + 1; break; } } if (cut < pts.length) pts = pts.slice(0, cut); budget -= pts.length; }
    const col = OWNER_COL[s.owner[i] as number] ?? '#888';
    ctx.beginPath(); pts.forEach(([wx, wy], k) => { if (k) ctx.lineTo(X(wx), Y(wy)); else ctx.moveTo(X(wx), Y(wy)); });
    ctx.strokeStyle = '#000a'; ctx.lineWidth = sel ? 6 : 4.5; ctx.setLineDash([1, 9]); ctx.stroke(); // dark under-stroke so dots read on every map view
    ctx.strokeStyle = sel ? '#ffd24a' : col; ctx.lineWidth = sel ? 3.5 : 2.5; ctx.stroke(); ctx.setLineDash([]);
    const end = pts[pts.length - 1] as [number, number], ex = X(end[0]), ey = Y(end[1]);
    const far = ex < -40 || ey < -40 || ex > W + 40 || ey > H + 40; // destination off screen: the time rides above the unit instead
    if (far) { if (sel || all) { const ux = X(pts[0]![0]), uy = Y(pts[0]![1]); if (ux > 0 && uy > 0 && ux < W && uy < H) etaPill(`${etaText(s.eta[i] as number)} to go`, ux, uy - 22); } continue; }
    ctx.fillStyle = sel ? '#ffd24a' : col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(ex, ey, 4, 0, 7); ctx.fill(); ctx.stroke();
    if (sel || all) etaPill(etaText(s.eta[i] as number), ex, ey - 9);
  }
  ctx.restore();
}
/**
 * Screen positions for unit markers. Units closer than CROWD_PX on screen are gathered and fanned out on a small ring
 * around their middle, so every marker in a crowd (a town with several units) can be tapped on a phone.
 */
const CROWD_PX = 22;
/** More markers than this in one crowd fold into a single stack marker (design plan: army-management 6.10a). */
const STACK_MIN = 7;
/** Your groups for one snapshot: each unit's top formation, and the units of each top formation with its lead (the lowest index). */
interface GroupInfo { top: Map<number, Form>; idxs: Map<number, number[]> }
const grpCache = new WeakMap<Snapshot, GroupInfo>();
function groupsOf(s: Snapshot): GroupInfo {
  let g = grpCache.get(s); if (g) return g;
  const at = new Map<number, number>(); for (let i = 0; i < s.count; i++) at.set(s.id[i] as number, i);
  g = { top: new Map(), idxs: new Map() };
  for (const f of s.forms) {
    if (f.parent) continue; const ix: number[] = [];
    for (const u of f.units) { const i = at.get(u); if (i !== undefined && (s.carrier[i] as number) < 0 && s.owner[i] === 0) { ix.push(i); g.top.set(i, f); } }
    if (ix.length) { ix.sort((x, y) => x - y); g.idxs.set(f.id, ix); }
  }
  grpCache.set(s, g); return g;
}
/** The group whose Members were opened, folded again when it is no longer selected. */
let openForm = 0;
/** The rank picked in the chain of command row (a company, battalion or brigade): its members are outlined and its card shows. 0 = the top group. */
let selForm = 0;
/** Which pane of the unit card is open: the Info page (what it is for) or the live Status and orders. */
let cardTab: 'info' | 'state' = 'info';
const openGroup = (s: Snapshot): number => { if (!openForm) return 0; const q = s.id.indexOf(selUnit); return q >= 0 && groupsOf(s).top.get(q)?.id === openForm ? openForm : 0; };
/** Units shown as one marker: the group a lead stands for, or the units folded into a stack marker. */
const stackCount = new Map<number, number>();
/** The group a marker stands for when its members are folded away (the lead only), or undefined. */
function foldedGroup(s: Snapshot, i: number): Form | undefined {
  if (zoomF() >= FIGURE_ZOOM) return undefined;
  const f = groupsOf(s).top.get(i); if (!f || f.id === openGroup(s)) return undefined;
  return (groupsOf(s).idxs.get(f.id) as number[])[0] === i ? f : undefined;
}
/** Of a crowd of markers, the ones that fan out: the picked units and the rest of the group they belong to (the selected group only, never the whole crowd). */
function focusMembers(s: Snapshot, m: number[], picked: (i: number) => boolean): number[] {
  const ids = new Set<number>(); for (const i of m) if (picked(i)) { ids.add(s.id[i] as number); const f = (selForm ? s.forms.find((x) => x.id === selForm && x.units.includes(s.id[i] as number)) : undefined) ?? topFormOf(s, s.id[i] as number); if (f) for (const u of f.units) ids.add(u); }
  return m.filter((i) => ids.has(s.id[i] as number));
}
function markerLayout(s: Snapshot): Float32Array {
  const n = s.count, out = new Float32Array(n * 2), group: number[][] = [], gx: number[] = [], gy: number[] = [], gi = groupsOf(s), zoomed = zoomF() >= FIGURE_ZOOM, open = openGroup(s);
  stackCount.clear();
  for (let i = 0; i < n; i++) {
    const x = X(s.pos[i * 2] as number), y = Y(s.pos[i * 2 + 1] as number); out[i * 2] = x; out[i * 2 + 1] = y;
    if ((s.carrier[i] as number) >= 0) { out[i * 2] = out[i * 2 + 1] = -1e4; continue; } // inside a transport: not drawn on its own
    const f = gi.top.get(i); // a member of a group stands behind its lead unless the group is opened or the map is zoomed right in
    if (f && !zoomed && f.id !== open && (gi.idxs.get(f.id) as number[])[0] !== i) { out[i * 2] = out[i * 2 + 1] = -1e4; continue; }
    let k = 0;
    for (; k < group.length; k++) if (Math.hypot(x - (gx[k] as number), y - (gy[k] as number)) < CROWD_PX) break;
    if (k === group.length) { group.push([i]); gx.push(x); gy.push(y); } else (group[k] as number[]).push(i);
  }
  const picked = (i: number): boolean => s.id[i] === selUnit || selSet.has(s.id[i] as number);
  group.forEach((m) => {
    if (m.length < 2) return;
    const cx = m.reduce((a, i) => a + (out[i * 2] as number), 0) / m.length, cy = m.reduce((a, i) => a + (out[i * 2 + 1] as number), 0) / m.length;
    if (m.length >= STACK_MIN) { // a big crowd folds into one stack marker; a picked group alone fans out of it, in a tight spiral so the screen is not buried
      const fan = m.some(picked) ? focusMembers(s, m, picked) : [], rest = m.filter((i) => !fan.includes(i));
      if (rest.length >= 2 || !fan.length) {
        const rep = rest[0] as number; let units = 0;
        for (const i of rest) { const f = gi.top.get(i); units += f && !zoomed ? (gi.idxs.get(f.id) as number[]).length : 1; out[i * 2] = out[i * 2 + 1] = -1e4; }
        out[rep * 2] = cx; out[rep * 2 + 1] = cy; stackCount.set(rep, units);
      } else if (rest.length === 1) { out[(rest[0] as number) * 2] = cx; out[(rest[0] as number) * 2 + 1] = cy; }
      if (fan.length > 6) { fan.forEach((i, j) => { const t = j * 2.399963, rr = 15 * Math.sqrt(j + 0.5) + 14; out[i * 2] = cx + Math.cos(t) * rr; out[i * 2 + 1] = cy + Math.sin(t) * rr; }); return; }
      if (fan.length) { const r = Math.max(26, (fan.length * 24) / (2 * Math.PI)); fan.forEach((i, j) => { const t = -Math.PI / 2 + (j * 2 * Math.PI) / fan.length; out[i * 2] = cx + Math.cos(t) * r; out[i * 2 + 1] = cy + Math.sin(t) * r; }); }
      return;
    }
    const r = Math.max(16, (m.length * 22) / (2 * Math.PI));
    m.forEach((i, j) => { const t = -Math.PI / 2 + (j * 2 * Math.PI) / m.length; out[i * 2] = cx + Math.cos(t) * r; out[i * 2 + 1] = cy + Math.sin(t) * r; });
  });
  return out;
}
/** A folded group's marker shows the whole group's strength, a single unit its own. */
function groupStr(s: Snapshot, i: number): number {
  const f = foldedGroup(s, i); if (!f) return s.str[i] as number;
  const ix = groupsOf(s).idxs.get(f.id) as number[]; return ix.reduce((a, j) => a + (s.str[j] as number), 0) / ix.length;
}
/** Add every unit of the groups that these indices belong to, so picking a group picks all of it. */
function withGroups(s: Snapshot, idx: number[]): number[] {
  const gi = groupsOf(s), seen = new Set(idx);
  for (const i of idx) { const f = gi.top.get(i); if (f) for (const j of gi.idxs.get(f.id) as number[]) seen.add(j); }
  return [...seen];
}

/** State cells for home awareness, built once the graph is loaded. */
const sg: StateGrid | null = makeStateGrid(g.nodeX, g.nodeY, g.nodeState);
let intelKey = '', intelImg: HTMLCanvasElement | null = null, tintImg: HTMLCanvasElement | null = null;
const repFor = (s: Snapshot, st: number): number => s.rep.find((r) => r[0] === st)?.[1] ?? (s.held.includes(st) ? REP_HOME : REP_ABROAD);
/** Intel quality of a state for the viewer: 2 clear, 1 hazy, 0 grey (or abroad, where it stays fogged). */
const clarity = (s: Snapshot, st: number): number => (!s.held.includes(st) ? 0 : repFor(s, st) >= REP_CLEAR ? 2 : repFor(s, st) >= REP_HAZY ? 1 : 0);
/** One pixel per state cell: how much of the fog to lift there (row 0 is the top of the map). */
function intelImage(s: Snapshot): HTMLCanvasElement | null {
  if (!sg || !s.held.length) return null;
  const key = `${s.held.join(',')}|${s.rep.join(';')}`;
  if (key === intelKey && intelImg) return intelImg;
  intelKey = key; intelImg = intelImg ?? document.createElement('canvas'); intelImg.width = sg.w; intelImg.height = sg.h;
  tintImg = tintImg ?? document.createElement('canvas'); tintImg.width = sg.w; tintImg.height = sg.h;
  const c = intelImg.getContext('2d') as CanvasRenderingContext2D, d = c.createImageData(sg.w, sg.h), lift = [0, 170, 255];
  const tc = tintImg.getContext('2d') as CanvasRenderingContext2D, td = tc.createImageData(sg.w, sg.h), grey = [110, 45, 0];
  for (let j = 0; j < sg.h; j++) for (let i = 0; i < sg.w; i++) {
    const st = sg.grid[j * sg.w + i] as number; if (st === NO_STATE || !s.held.includes(st)) continue;
    const cl = clarity(s, st), p = ((sg.h - 1 - j) * sg.w + i) * 4; d.data[p + 3] = lift[cl] as number;
    td.data[p] = td.data[p + 1] = td.data[p + 2] = 150; td.data[p + 3] = grey[cl] as number;
  }
  c.putImageData(d, 0, 0); tc.putImageData(td, 0, 0); return intelImg;
}
/** The intel card of a state: reputation, what it costs in visibility, and what raises it. */
function intelCard(st: number, pre = ''): void {
  if (!snap || st === NO_STATE) return;
  const name = g.header.states[st] ?? '?', mine = snap.held.includes(st), r = repFor(snap, st), cl = clarity(snap, st);
  const h = hideThreshold(r), slip = h < 1 ? 'Nothing slips by: every unit and group is reported.' : `Groups smaller than ${h.toFixed(1)} slip by unreported (a foot patrol is 1, a truck column 3, an armoured column 5; units within 3 km count together)${h >= 5 ? ', so even a lone armoured column can move unseen' : ', but armour is always reported'}.`;
  const detail = r >= REP_IDENTIFY ? 'Reports give the exact unit type and position.' : r >= REP_CLASSIFY ? 'Reports give only the kind of unit and a position to the nearest 2 km.' : 'Reports are rumours: blips up to 6 km off, every 10 minutes at best.';
  const what = mine ? `${cl === 2 ? 'Clear.' : cl === 1 ? 'Hazy.' : 'Grey: the locals are hiding what goes on.'} ${slip} ${detail} Your own units and sensors still see normally.`
    : r >= REP_LOCAL_INTEL ? `Not yours, but the locals like you: they report blips of enemy movement. ${slip}` : 'Not yours: you see only what your own units, sensors and spies see. Scout it.';
  const next = mine ? (cl === 2 ? 'Keep it: reputation falls with fighting in its towns and with damage left unrepaired.' : `Raise it to ${cl === 1 ? REP_CLEAR : REP_HAZY} for ${cl === 1 ? 'clear' : 'hazy'} intel.`) : `Locals report blips at ${REP_LOCAL_INTEL} or more.`;
  showCard(pre + `<h3>${name} intel</h3><table>${row('Held by you', mine ? 'Yes' : 'No')}${row('Locals\u2019 reputation of you', `${r} / 100`)}</table><span class="k">${what} ${next}</span>
    <h4>What raises reputation here</h4><ul class="k"><li>Keep fighting out of its towns, and protect civilians</li><li>Garrison its cities and keep supply flowing</li><li>Rebuild damaged places</li><li>Keep taxes moderate</li></ul><span class="k">These levers arrive with cities and the economy; until then the demo buttons set it.</span>`, -1,
    `<button class="blow" data-rep="${st}:-10">Locals -10</button> <button class="blow" data-rep="${st}:10">Locals +10</button>`);
}

// ---------- places (design 6.0c) ----------
const placeTierOf = (n: number): number => tierOf(g.nodeKind[n] as number, g.nodePop[n] as number, g.nodeFlag[n] as number);
const placeName = (n: number): string => (g.header.names[g.nodeName[n] as number] as string) || 'this place';
function placeInfo(s: Snapshot, n: number): { owner: number; integrity: number; occ: number; myRep: number; holderRep: number } | null {
  for (let k = 0; k + 5 < s.places.length; k += 6) if (s.places[k] === n) return { owner: s.places[k + 1] as number, integrity: s.places[k + 2] as number, occ: s.places[k + 3] as number, myRep: s.places[k + 4] as number, holderRep: s.places[k + 5] as number };
  return null;
}
const TIER_WHY = [
  'A main city of its state: never for sale. It changes hands only by war or a peace deal, and losing it hurts.',
  'Can be bought when its locals like you (' + BUY_REP + ' or more) and have turned on their holder (below ' + HOLDER_REP + ').',
  'A small town: cheap to buy on the same rule, and its locals’ view of you sets what you hear within ' + LOCAL_M / 1000 + ' km of it.',
  'Can be bought like a city. Transport aircraft load only at airfields.',
  'Can be bought like a city. Ships launch from ports.',
  'Can be bought like a city. A base is where an army trains and stages.',
];
/** Structures, build and train buttons and queues of a place you hold (design 8.6, 11.4). */
function industryHtml(n: number, tier: number): { sight: string; rows: string; build: string; train: string; cancel: string; note: string } {
  const s = snap as Snapshot, ind = s.industry.find((x) => x.node === n), levels = ind?.levels ?? [], cap = MAX_LEVEL[tier] ?? 1;
  let rows = '', sight = '', build = '', train = '', cancel = '', note = '', built = 0;
  const eye = (() => { for (let k = 0; k + 6 < s.eyes.length; k += 7) if (s.eyes[k + 4] === n && !s.eyes[k + 5]) return { b: s.eyes[k + 2] as number, r: s.eyes[k + 3] as number, f: s.eyes[k + 6] as number }; return null; })();
  if (eye) sight += row('Sight', `${Math.round(eye.b / 1000)} km around it${eye.r ? `, radar ${Math.round(eye.r / 1000)} km for aircraft and ${Math.round((eye.r * SURFACE_SHARE) / 1000)} km on the ground` : ''}`) + row('Why', eye.f >= 100 ? 'Whole and welcome: full range. Damage or ill will among the locals shrinks it; a lost place fades over 3 hours.' : `${eye.f} % of full range kept: damage and the locals’ mood shrink it.`);
  for (const k of hosts(tier)) {
    const def = STRUCTURES[k] as { national?: boolean; multi?: boolean; soon?: boolean };
    if (def.national && !ind?.cap) continue;
    const cap = maxLevel(tier, k), lvl = (levels[k] ?? 0) + (ind?.building?.[0] === k ? 1 : 0) + (ind?.waiting.filter((j) => j[0] === k).length ?? 0), next = lvl + 1;
    const building = ind?.building && ind.building[0] === k ? `, level ${(levels[k] ?? 0) + 1} in ${ind.building[1].toFixed(1)} h` : '';
    if (lvl > 0) built++;
    if (lvl > 0) rows += row((STRUCTURES[k] as { name: string }).name + (def.soon ? ' (effect later)' : ''), (def.multi ? `${levels[k] ?? 0} of ${cap}` : `level ${levels[k] ?? 0} of ${cap}`) + building + (lvl > (levels[k] ?? 0) + (building ? 1 : 0) ? `, ${lvl - (levels[k] ?? 0) - (building ? 1 : 0)} more queued` : ""));
    if (lvl < cap && (ind?.building ? 1 : 0) + (ind?.waiting.length ?? 0) < BUILD_QUEUE_MAX) build += `<button class="blow" data-struct="${n}:${k}"${s.funds < buildCost(k, next) ? ' disabled' : ''} title="${(STRUCTURES[k] as { why: string }).why}">${(STRUCTURES[k] as { name: string }).name} ${next}: $${buildCost(k, next)}M, ${buildHours(k, next).toFixed(1)} h</button> `;
  }
  if (!built) rows += row('Structures', 'None yet: pick one under Build below');
  for (let kind = 0; kind < NEEDS.length; kind++) {
    const [st, need] = NEEDS[kind] as [number, number];
    if ((levels[st] ?? 0) < need || !kindUnlocked(s.research.done, kind)) continue;
    const full = (ind?.queues.find((q) => q[0] === st)?.[1].length ?? 0) >= QUEUE_MAX;
    train += `<span class="tpair"><button class="blow" data-train="${n}:${kind}"${full || s.funds < unitCost(kind) ? ' disabled' : ''}>Train ${KINDS[kind]?.name}: $${unitCost(kind)}M</button><button class="blow i" data-uinfo="${n}:${kind}" aria-label="About ${KINDS[kind]?.name}" title="What is it for?">i</button></span> `;
  }
  for (const [st, jobs] of ind?.queues ?? []) jobs.forEach(([kind, hrs, fresh], i) => { rows += row(`${(STRUCTURES[st] as { name: string }).name} queue`, `${KINDS[kind]?.name}, ${i < (ind?.slots[1] ?? 3) ? hrs.toFixed(1) + ' h' : 'waiting'}`) ; cancel += `<button class="blow" data-untrain="${n}:${st}:${i}">Cancel ${KINDS[kind]?.name} (${fresh ? 'all back' : 'half back'})</button> `; });
  note = `A place builds ${ind?.slots[0] ?? 1} structure${(ind?.slots[0] ?? 1) > 1 ? 's' : ''} at a time (a bigger command post allows up to 3) and trains ${ind?.slots[1] ?? 3} units at a time on each producing structure, with a queue behind. Money is paid now; cancel before work starts and all of it comes back, after that half. Work pauses while troops are taking the place or while your bills are unpaid. Level ${cap} is the most a ${TIER_NAMES[tier]?.toLowerCase()} takes.`;
  return { sight, rows, build, train, cancel, note };
}
let placeTab: 'info' | 'status' = 'info';
function placeCard(n: number): void {
  if (!snap) return;
  const t = placeTierOf(n), p = placeInfo(snap, n), st = g.nodeState[n] as number, pop = g.nodePop[n] as number;
  const name = placeName(n), owner = p ? p.owner : -1, myRep = p ? p.myRep : repFor(snap, st);
  const price = priceOf(t, pop, p ? p.integrity : 100, myRep);
  const why = saleWhy({ tier: t, owner, buyer: 0, buyerRep: myRep, holderRep: p ? p.holderRep : 100, funds: snap.funds, price, occ: p ? p.occ : 0 });
  const sh = snap.holders.find((h) => h[0] === st), outpost = owner === 0 && sh !== undefined && sh[1] !== 0;
  const stName = st !== NO_STATE ? (g.header.states[st] as string) : '?', tierName = TIER_NAMES[t] ?? 'Place';
  const who = owner < 0 ? 'Nobody yet (its state is unclaimed)' : owner === 0 ? (outpost ? `You (an outpost: the rest of ${stName} is held by the enemy)` : 'You') : 'The enemy';
  const holderText = owner < 0 ? `Unclaimed ${tierName.toLowerCase()} in ${stName}` : owner === 0 ? `Yours${outpost ? ', an outpost' : ''} · ${tierName} in ${stName}` : `Enemy ${tierName.toLowerCase()} in ${stName}`;
  const sn = owner > 0 ? seenPlaces.get(n) : undefined;
  const ind = owner === 0 && hosts(t).length ? industryHtml(n, t) : null;
  const note = owner === 0
    ? (t === CORE ? 'One of your core cities.' : `Yours. If its locals turn on you (below ${HOLDER_REP}) and like the enemy (${BUY_REP} or more), the enemy can buy it away. Handing an unhappy place over can cost less than holding it down.`)
    : owner < 0 ? 'Nobody holds it, so there is no one to buy it from.' : why ? `Not for sale to you: ${why}` : `For sale: $${price}M${myRep > BUY_REP ? ', with a discount because the locals like you' : ''}. Buying is lawful: it does not revolt back to the seller.`;
  // Info: what the place is (bars, facts and the rules for buying it)
  const integ = p ? p.integrity : 100;
  const bars: [string, number, string][] = [['Integrity', integ, `${integ} %`], ['Locals’ view', myRep, `${myRep} / 100`]];
  if (p && owner > 0) bars.push(['Holder’s view', p.holderRep, `${p.holderRep} / 100`]);
  const infoRows = row('Kind', tierName) + countyRows(n) + row('State', stName) + (pop ? row('Population', pop.toLocaleString()) : '') + row('Held by', who) + (ind ? ind.sight : '')
    + (owner !== 0 && t !== CORE ? row('Price', `$${price}M`) : '');
  const infoNote = `Integrity is how whole it is: fighting wears it down and it rebuilds slowly once the fighting stops. The locals’ view of you decides whether you can buy it and how much they tell you about what moves nearby.${owner === 0 ? '' : ' ' + (TIER_WHY[t] ?? '')} ${note}`;
  // Status: what is happening there now, and the build and train buttons of a place you hold
  const statusRows = baseRows(snap, n) + (p ? row('Integrity', `${p.integrity} %${p.occ ? ', troops are taking it' : ''}`) : '') + unrestRows(snap, n)
    + (sn ? row('Built here', seenLine(sn, snap.seconds, nowSeen.has(n))) : owner > 0 ? row('Built here', 'Unknown. Move a unit close (a recon unit or drone sees most), or plant an agent there.') : '')
    + (ind ? ind.rows : '') + row('Your treasury', `$${Math.round(snap.funds).toLocaleString()}M`);
  const groups: [string, string][] = ind ? [['Build', ind.build], ['Train (i: what the unit is for)', ind.train], ['Cancel training', ind.cancel]] : [];
  const statusNote = ind ? ind.note : owner > 0 ? 'Only what your units, sensors and agents have seen is shown.' : '';
  const acts = (owner > 0 && t !== CORE ? `<button class="blow" data-place="buy:${n}:0"${why ? ' disabled' : ''}>Buy for $${price}M</button> ` : '')
    + (owner === 0 && t !== CORE ? `<button class="blow" data-place="cede:${n}:0">Hand to enemy</button> <button class="blow" data-place="buy:${n}:1">Enemy offers to buy</button> ` : '')
    + (p ? `<br><span class="k">Demo:</span> <button class="blow" data-place="down:${n}:0">You -10</button> <button class="blow" data-place="up:${n}:0">You +10</button>` + (owner !== 0 ? ` <button class="blow" data-place="down:${n}:${owner}">Holder -10</button> <button class="blow" data-place="up:${n}:${owner}">Holder +10</button>` : ` <button class="blow" data-place="down:${n}:1">Enemy -10</button> <button class="blow" data-place="up:${n}:1">Enemy +10</button>`) : '');
  const reloc = owner === 0 && snap.capLost >= 0 && t === CORE && snap.industry.some((x) => x.node === n && x.cmp === 1) ? `<button class="blow" data-reloc="${n}"${snap.funds < RELOCATE_COST ? ' disabled' : ''}>Move the national capital here: $${RELOCATE_COST}M</button> ` : '';
  const promo = owner === 0 && PROMOTE_COST[t] !== undefined && !snap.industry.some((x) => x.node === n && x.size > 0) ? `<button class="blow" data-promote="${n}"${snap.funds < (PROMOTE_COST[t] as number) ? ' disabled' : ''} title="A walled compound you can enter, build in and defend as a last stand. No cap on how many.">Promote to compound: $${PROMOTE_COST[t]}M</button> ` : '';
  const enter = reloc + promo + (owner === 0 && snap.industry.some((x) => x.node === n && x.size > 0) ? `<button class="blow" data-enter="${n}">Enter compound</button> ` : '');
  const role = (TIER_ROLE[t] ?? 'A place on the map.') + (ind ? ' Build and train under Status.' : '');
  // the way into the compound sits right under the name, so a long card never pushes it off the screen
  showCard(placeCardHtml({ name, enter, integrity: integ, taking: !!p?.occ, holder: owner === 0 ? 'you' : owner > 0 ? 'enemy' : 'none', holderText, role, tab: placeTab, bars, infoRows, infoNote, statusRows, groups, statusNote }), PLACE_CARD + n, acts);
}
/** One line on what each kind of place is for, under the name on its card. */
const TIER_ROLE = ['Core city: a main city of its state, never for sale.', 'City: taxes, structures, and a walled compound once promoted.', 'Town: cheap to hold; its locals tell you what moves nearby.', 'Airfield: where aircraft are based, refuel and rearm.', 'Port: where ships launch, refuel and rearm.', 'Military base: where an army trains and stages.'];

// ---------- comms and emission posture (design 6.2, 6.5) ----------
const POSTURE_TIP = [
  'Silent: radar off, radio silent and harder to spot. What it sees stays with it until you switch back.',
  'Normal: radar on, reports through the nearest link.',
  `Active: radar at full power (${Math.round((ACTIVE_RANGE - 1) * 100)} % farther), but enemy EW teams and AWACS can hear it from twice its range.`,
];
const linkReach = (k: number, emit: number): number => (k === HQ ? HQ_LINK_M : k === RELAY ? RELAY_LINK_M : k === AWACS ? AWACS_LINK_M : k === EW && emit === ACTIVE ? JAM_M : 0);
function commsRow(s: Snapshot, i: number): string {
  const l = s.link[i] as number, n = s.waiting[i] as number;
  return row('Comms', `${LINK_NAMES[l] ?? 'Linked'}${n ? `, ${n} report${n > 1 ? 's' : ''} held` : ''}`) + row('Posture', POSTURES[s.emit[i] as number] ?? 'Normal');
}
function commsWhy(s: Snapshot, i: number): string {
  const l = s.link[i] as number, k = s.kind[i] as number, w: string[] = [];
  if (l === LINK_RELAY) w.push(`Its reports go through an HQ or relay and reach you about ${Math.round((RELAY_DELAY * TICK_SECONDS) / 60)} minutes late.`);
  if (l === LINK_CUT) w.push(`Out of reach of any link (your towns and cities within ${PLACE_LINK_M / 1000} km, an HQ within ${HQ_LINK_M / 1000} km, a relay within ${RELAY_LINK_M / 1000} km or an AWACS): what it sees reaches you only when it gets back in reach.`);
  if (l === LINK_JAMMED) w.push(`Jammed by an enemy EW team within ${JAM_M / 1000} km: it holds its reports until the jamming stops or it leaves.`);
  if (l === LINK_SILENT) w.push('Radio silent: it holds its reports until you take it off Silent.');
  if (l === LINK_DOWN) w.push('Its radio is knocked out: it holds its reports until repaired.');
  if (k === HQ || k === RELAY) w.push(`Links your units within ${linkReach(k, 1) / 1000} km.`);
  if (k === AWACS) w.push(`Links your units within ${AWACS_LINK_M / 1000} km at once and hears enemy radars.`);
  if (k === EW) w.push(s.emit[i] === ACTIVE ? `Jamming enemy links within ${JAM_M / 1000} km; enemy EW can hear it from ${(2 * JAM_M) / 1000} km.` : 'Listening for enemy radars and jammers. Set it to Active to jam.');
  const dep = s.deploy[i] as number;
  if (dep > 0) w.push(`Setting up: its radar comes on in ${Math.ceil(dep)} min if it stays put. Until then it sees only ${EYE_M / 1000} km by eye. Moving it packs it up at once.`);
  else if (dep === 0) w.push('Deployed: radar on. Any move order packs it up and it goes blind until it has stood still for 15 minutes again.');
  if (RADAR.has(k) && dep <= 0 && s.emit[i] === SILENT) w.push(`Radar off: it sees only ${EYE_M / 1000} km by eye.`);
  return w.length ? w.join(' ') + ' ' : '';
}
const money = (v: number): string => (v < 0 ? '-' : '') + '$' + (Math.abs(v) < 10 ? Math.abs(v).toFixed(1) : Math.round(Math.abs(v)).toLocaleString()) + 'M';
/** The rules of engagement that reach a unit: its division, else its corps, else Fire at will. */
function supplyRows(s: Snapshot, i: number): string {
  const rec = new Map<number, number[]>((s.policy ?? []).map((p) => [p.key, p.v])), d = s.unitDiv[i] as number, k = s.kind[i] as number;
  const dv = rec.get(d)?.[4] ?? -1, cv = rec.get(corpsKey(s.owner[i] as number, domainOf(k)))?.[4] ?? -1, v = dv >= 0 ? dv : cv >= 0 ? cv : 2;
  return row('Supply priority', `${PRIO_NAMES[v]} (${dv >= 0 ? 'division' : cv >= 0 ? 'corps' : 'default'}, set in Hub > Policy)`);
}
/** A plain warning when a unit is running dry: it slows and hits weaker, it does not die. */
function supplyWarn(s: Snapshot, i: number): string {
  const k = s.kind[i] as number, bits: string[] = [];
  if (needs(k, 0) && (s.fuel[i] as number) <= 0) bits.push('no fuel, cannot move');
  if (needs(k, 1) && (s.ammo[i] as number) <= 0) bits.push(`no ammo, hits at ${Math.round(NO_AMMO_ATTACK * 100)} %`);
  if (needs(k, 2) && (s.parts[i] as number) < PARTS_LOW) bits.push('worn parts, slower');
  if (needs(k, 3) && (s.sup[i] as number) <= 0) bits.push('no rations, half strength');
  return bits.length ? row('⚠ Low supply', bits.join('; ')) : '';
}
function roeLabel(s: Snapshot, i: number): string {
  const rec = new Map<number, number[]>((s.policy ?? []).map((p) => [p.key, p.v])), d = s.unitDiv[i] as number, k = s.kind[i] as number;
  const dv = rec.get(d)?.[3] ?? -1, cv = rec.get(corpsKey(s.owner[i] as number, domainOf(k)))?.[3] ?? -1, v = dv >= 0 ? dv : cv >= 0 ? cv : 2;
  return `${ROE_NAMES[v]} (${dv >= 0 ? 'division' : cv >= 0 ? 'corps' : 'default'}, set in Hub > Policy)`;
}
function readyRows(s: Snapshot, i: number): string {
  const r = s.ready[i] as number, w = s.wake[i] as number;
  return row('Aggression', roeLabel(s, i)) + supplyRows(s, i) + row('Readiness', `${READINESS[r]}${w > 0 ? `, waking: ${w.toFixed(1)} h` : ''}`) + row('Upkeep', `${money(upkeepKind(s.kind[i] as number) * (READY_UPKEEP[r] ?? 1))} a day`);
}
function readyBtn(s: Snapshot, i: number): string {
  return ` <button class="blow" data-ready="1" title="${READY_WHY[s.ready[i] as number]} Tap to change.">${READINESS[s.ready[i] as number]}</button>`;
}
/** The nation's daily ledger with a reason for each line (design 11.2, 11.3). */
function budgetHtml(): string {
  const s = snap as Snapshot, l = s.ledger;
  const lines = READINESS.map((n, r) => ((l.byReadiness[r] ?? 0) ? row(`${n} units`, `${l.byReadiness[r]}: ${money(-(l.upkeepByReadiness[r] ?? 0))}`) : '')).join('');
  const broke = s.broke > 0 ? `Bills are unpaid (${s.broke} h): Alert and Combat are cancelled and morale falls toward ${BROKE_MORALE_FLOOR} % until the treasury can pay. ` : '';
  return `<h3>Budget, per game day</h3><table>${row('Treasury', money(s.funds))}${row('Taxes', money(l.tax))}${lines}${l.modules ? row('Equipment upkeep', money(-l.modules)) : ''}${row('Net', money(l.net))}${row('Tax rate', `${Math.round(s.taxRate * 100)} %`)}${l.net < 0 ? row('Lasts', Number.isFinite(l.days) ? `${l.days.toFixed(1)} days` : '-') : ''}</table><span class="k">${broke}Taxes come from the places you hold: about $0.02M a day per thousand people, less where they are damaged or dislike you. Raising the rate brings more money and wears down the locals' view of you; lowering it does the opposite. Units pay upkeep by readiness: Reserve ${READY_UPKEEP[0]}, Ready ${READY_UPKEEP[1]}, Alert ${READY_UPKEEP[2]}, Combat ${READY_UPKEEP[3]} times their base cost (a unit leaving Reserve needs ${WAKE_HOURS} h).</span>`;
}
/** Research card (design 8.7): the branches, what each tech does and the current project. */
function researchHtml(): string {
  const r = (snap as Snapshot).research, cur = r.cur >= 0 ? TECHS[r.cur] : undefined;
  const rows = TECHS.map((t, i) => (r.done.includes(i) ? row(t.name, 'done') : r.cur === i ? row(t.name, `${Math.round(r.got)} / ${t.cost}`) : '')).join('');
  return `<h3>Research</h3><table>${row('Points an hour', r.rate.toFixed(1))}${row('Project', cur ? `${cur.name}: ${Math.round(r.got)} / ${cur.cost}, about ${r.rate > 0 ? Math.ceil((cur.cost - r.got) / r.rate) : '?'} h` : 'none')}${rows}</table><span class="k">Core cities earn points, and research labs (built in cities) earn more. One project at a time. ${cur ? cur.why : 'Pick a technology below; each says what it does.'}</span>`;
}
function researchActs(): string {
  const r = (snap as Snapshot).research;
  return TECHS.map((t, i) => (r.done.includes(i) || r.cur === i ? '' : `<button class="blow" data-research="${i}"${r.cur >= 0 || (t.req !== undefined && !r.done.includes(t.req)) ? ' disabled' : ''} title="${t.why}${t.req !== undefined ? ' Needs ' + (TECHS[t.req] as { name: string }).name + '.' : ''}">${BRANCHES[t.branch]?.split(' ')[0]}: ${t.name} (${t.cost})</button>`)).join(' ');
}
function missionsHtml(): string {
  const ms = (snap as Snapshot).missions;
  if (!ms.length) return '<h3>Missions</h3><span class="k">None right now: a new one is offered within the hour.</span>';
  return `<h3>Missions</h3><table>${ms.map((m) => row(MISSION_KINDS[m.kind]?.name ?? 'Mission', `${m.have} / ${m.need}, pays $${m.reward}M`)).join('')}</table><span class="k">${ms.map((m) => MISSION_KINDS[m.kind]?.why).join(' ')} Rewards are only money, never power. Skip a mission you do not want; the next comes after a pause.</span>`;
}
const STEP_TXT = ['Calm', 'Tension', 'Mobilizing', 'Ultimatum', 'Border incident', 'At war'];
const DRIVE_TXT = ['covets what you hold', 'sees your forces as weak', 'bears a grudge'];
const BLOCK_TXT = ['your visible forces', 'the cost of attacking your defences', 'your allies', 'the cost of breaking treaties', 'too little to gain'];
const nationName = (s: Snapshot, n: number): string => {
  if (s.scn && n > 0) return hubNationName(s, n, stateNames());
  const states = s.holders.filter((h) => h[1] === n).map((h) => g.header.states[h[0]] ?? '?').join(', ');
  return (n === 1 ? 'Enemy' : 'Nation ' + n) + (states ? ' (' + states + ')' : '');
};
const stateNames = (): string[] => g.header.states.map((_, i) => stateName(i));
const hrs = (ticks: number): string => (ticks / 600).toFixed(1) + ' h';
const NEWS_TXT = (n: { kind: number; a: number; b: number; x: number }, s: Snapshot): string => {
  const a = nationName(s, n.a), b = n.b === 0 ? 'you' : nationName(s, n.b);
  return [`${a}: hostile statements about ${b}`, `${a} is mobilizing against ${b}`, `${a} demands $${n.x}M from ${b}`, `Border incident: ${a} against ${b}`, `${a} and ${b} are at war`, `${a} stood down`, `${b} paid $${n.x}M to ${a}`, `${b} refused ${a}`, `${a} and ${b}: ${TREATY_NAMES[n.x] ?? 'treaty'} signed`, `${a} and ${b} agreed a ceasefire`, `${a} broke its treaty with ${b}`, `${a}: a state joined ${b} peacefully`, `${a} caught ${b} using decoys`, `${a} joined the war against ${b}`, `${a} attacked ${b} without warning`][n.kind] ?? '';
};
/** Posture (design 6.4): the alert level and a parade, both ways to be seen as strong. */
function postureHtml(s: Snapshot): string {
  const lv = ALERT_NAMES.map((nm, i) => `<button class="blow${s.alert === i ? ' on' : ''}" data-posture="alert:${i}">${nm}</button> `).join('');
  let node = -1;
  for (let k = 0; k + 5 < s.places.length; k += 6) { const n = s.places[k] as number; const t = placeTierOf(n); if (s.places[k + 1] === 0 && (t === CORE || t === MID)) { node = n; if (t === CORE) break; } }
  const par = s.parade.length ? `Parade under way, ${hrs(s.parade[1] as number)} left` : node >= 0 ? `<button class="blow" data-posture="parade:${node}">Hold a parade ($${PARADE_COST}M)</button>` : 'No city to parade in';
  return `<h3>Posture</h3><table>${row('Alert level', lv)}${row('Parade', par)}</table><span class="k">Alert sets every unit's readiness (Normal Ready, Elevated Alert, Maximum Combat) and costs upkeep. A parade makes you look up to 30 % stronger to anyone who can see the city, for four hours. Decoys caught by a recon pass cost you the nation's trust.</span>`;
}
/** Diplomacy rows for one nation (design 13): treaty, what it thinks of you and why, proposals, the last answer, and the offers you can make. */
function dealRows(s: Snapshot, n: number): string {
  const tr = s.treaties.find((t) => t[0] === n), op = s.opinions.find((o) => o[0] === n);
  const out: string[] = [row('Treaty', tr ? TREATY_NAMES[tr[1] as number] as string : 'None')];
  if (op) { const terms: string[] = []; for (let i = 2; i < op.length; i += 2) terms.push(`${OPINION_NAMES[op[i] as number]} ${(op[i + 1] as number) > 0 ? '+' : ''}${op[i + 1]}`); out.push(row('Thinks of you', `${op[1]}: ${terms.join(', ')}`)); }
  const ans = [...s.answers].reverse().find((a) => a[1] === n);
  if (ans) out.push(row('Last answer', `${TREATY_NAMES[ans[2] as number] ?? ''}: ${ans[3] ? 'accepted' : 'refused'} (${REASONS[ans[4] as number]})`));
  const at = s.wars.includes(n);
  for (const p of s.proposals.filter((x) => x[0] === n)) out.push(row('Offer', `${TREATY_NAMES[p[1] as number]}, ${hrs(p[2] as number)} left`) + `<tr><td colspan="2"><button class="blow" data-deal="r:${n}:${p[1]}:1">Accept</button> <button class="blow" data-deal="r:${n}:${p[1]}:0">Decline</button></td></tr>`);
  const inf = s.influence.find((x) => x[0] === n);
  if (inf) { const terms: string[] = []; for (let i = 2; i < inf.length; i += 2) terms.push(`${INFLUENCE_NAMES[inf[i] as number]} +${inf[i + 1]}`); out.push(row('Your influence', `${inf[1]} / 100${terms.length ? ': ' + terms.join(', ') : ''}`)); }
  const aidBtns = [10, 25, 50].map((m) => `<button class="blow" data-deal="a:${n}:${m}">Aid $${m}M</button> `).join('');
  const joinable = inf && (inf[1] as number) >= UNION_AT && (tr?.[1] as number) === 3 ? s.holders.filter((h) => h[1] === n).map((h) => h[0]) : [];
  const uni = joinable.length > 1 ? joinable.map((st) => `<button class="blow" data-deal="u:${n}:${st}">Unite ${g.header.states[st] ?? st}</button> `).join('') : '';
  const btn = (k: number, label: string): string => `<button class="blow" data-deal="p:${n}:${k}">${label}</button> `;
  let b = '';
  if (at) b = btn(4, 'Ask for ceasefire');
  else { const have = (tr?.[1] as number) ?? 0; for (const k of [1, 2, 3]) if (k > have) b += btn(k, 'Propose ' + (TREATY_NAMES[k] as string).toLowerCase()); if (have) b += `<button class="blow" data-deal="b:${n}">Break treaty</button>`; }
  if (!at) b += aidBtns + uni;
  out.push(`<tr><td colspan="2">${b}</td></tr>`);
  return out.join('');
}
/** Threat meter (design 12.6), capability, intent and ultimatums, deterrence ledger (12.7) and news. */
function neighboursHtml(): string {
  const s = snap as Snapshot, c = s.capability;
  if (!c.length && !s.intent.length && !s.deterred.length) return postureHtml(s);
  const rows: string[] = [];
  for (let i = 0; i < c.length; i += 4) {
    const n = c[i] as number, lo = c[i + 1] as number, hi = c[i + 2] as number, seen = c[i + 3] as number;
    const it = s.intent.find((x) => x.nation === n);
    const cap = seen ? (lo === hi ? '$' + hi + 'M' : '$' + lo + ' to ' + hi + 'M') + ' in reach, ' + seen + ' contact' + (seen > 1 ? 's' : '') : 'No intelligence';
    rows.push(row(nationName(s, n), cap));
    if (it) {
      rows.push(row('Intent', `${it.meter} / 100, ${STEP_TXT[it.step]}`));
      if (it.reasons.length) rows.push(row('Why', it.reasons.map((r) => DRIVE_TXT[r]).join('; ')));
      rows.push(dealRows(s, n));
      if (it.ultimatum === 1) rows.push(row('Ultimatum', `pay $${it.demand}M within ${hrs(it.left)}`) + `<tr><td colspan="2"><button class="blow" data-ult="${n}:1">Pay $${it.demand}M</button> <button class="blow" data-ult="${n}:0">Refuse</button></td></tr>`);
    }
  }
  const led = s.deterred.slice(-5).reverse().map((l) => row(`Deterred ${nationName(s, l.nation)}`, `${BLOCK_TXT[l.blocker]}${l.step >= 2 ? ' (it had mobilized)' : ''}`)).join('');
  const news = s.news.slice(-5).reverse().map((n) => `<div class="k">${NEWS_TXT(n, s)}</div>`).join('');
  return postureHtml(s) + '<h3>Neighbours</h3><table>' + rows.join('') + '</table>' + (led ? `<h3>Deterrence ledger (${s.deterred.length})</h3><table>${led}</table>` : '') + (news ? '<h3>News</h3>' + news : '') +
    '<span class="k">Capability: the price of the forces you can see that could reach you within a day, from your own contacts only. Intent climbs a ladder (tension, mobilization, ultimatum, incident, war) with at least 12 hours of warning; show enough force and it backs down. With no contacts you know only the public steps: scout, put radar up or plant a spy.</span>';
}
const missionActs = (): string => (snap as Snapshot).missions.map((m, i) => `<button class="blow" data-skip="${i}">Skip ${MISSION_KINDS[m.kind]?.name.toLowerCase()}</button>`).join(' ');
const taxBtn = (): string => ' <button class="blow" data-tax="1" title="Cycles 50, 75, 100, 125 and 150 %">Tax rate</button> <button class="blow" data-research="open">Research</button>';
function emitBtn(s: Snapshot, i: number): string {
  const e = s.emit[i] as number;
  return ` <button class="blow" data-emit="1" title="Emission posture: Silent hides, Active shows its strength">${POSTURES[e] ?? 'Normal'}</button>`;
}

// ---------- equipment and loadouts (design 8.0) ----------
let equipFor = -1, workKind = -1;
const ATK_NAMES = ['Soft', 'Hard', 'Air', 'Naval'];
const hasLoadouts = (k: number): boolean => !!LOADOUTS[k];
function equipRows(s: Snapshot, i: number): string {
  const k = s.kind[i] as number, n = slotsOf(k);
  let out = '';
  for (let q = 0; q < n; q++) out += row(`Slot ${q + 1}`, MODULES[s.mods[i * 2 + q] as number]?.name ?? 'Empty');
  if (hasLoadouts(k)) out += row('Loadout', LOADOUTS[k]?.[s.load[i] as number]?.name ?? '');
  const h = s.fitHours[i] as number;
  if (h > 0) out += row(s.fitSlot[i] === -1 ? 'Rearming' : 'Refitting', `${(s.fitSlot[i] === -1 ? LOADOUTS[k]?.[s.fitMod[i] as number]?.name : s.fitMod[i] ? MODULES[s.fitMod[i] as number]?.name : 'removing') ?? ''}, ${hm(h)}`);
  return out;
}
const equipBtn = (s: Snapshot, i: number): string => (slotsOf(s.kind[i] as number) || hasLoadouts(s.kind[i] as number) ? ` <button class="blow" data-equip="open">${hasLoadouts(s.kind[i] as number) ? 'Loadout' : 'Equipment'}</button>` : '');
/** Where this unit could refit now: a held city or base (a port for ships) within FIT_M. */
function fitSite(s: Snapshot, i: number): number {
  const x = s.pos[i * 2] as number, y = s.pos[i * 2 + 1] as number, o = s.owner[i] as number, ship = isShip(s.kind[i] as number);
  for (let k = 0; k + 5 < s.places.length; k += 6) {
    const n = s.places[k] as number; if (s.places[k + 1] !== o) continue;
    const t = placeTierOf(n); if (ship ? t !== PORT : t !== CORE && t !== MID && t !== BASE) continue;
    if (Math.hypot((g.nodeX[n] as number) - x, (g.nodeY[n] as number) - y) <= FIT_M) return n;
  }
  return -1;
}
/** The nearest place of the right tier your nation holds, by straight line, to offer as a destination when a unit is too far to refit. */
function nearestFitSite(s: Snapshot, i: number): number {
  const x = s.pos[i * 2] as number, y = s.pos[i * 2 + 1] as number, o = s.owner[i] as number, ship = isShip(s.kind[i] as number);
  let best = -1, bd = Infinity;
  for (let k = 0; k + 5 < s.places.length; k += 6) {
    const n = s.places[k] as number; if (s.places[k + 1] !== o) continue;
    const t = placeTierOf(n); if (ship ? t !== PORT : t !== CORE && t !== MID && t !== BASE) continue;
    const d = Math.hypot((g.nodeX[n] as number) - x, (g.nodeY[n] as number) - y); if (d < bd) { bd = d; best = n; }
  }
  return best;
}
function atAirfield(s: Snapshot, i: number): boolean {
  const x = s.pos[i * 2] as number, y = s.pos[i * 2 + 1] as number;
  for (let n = 0; n < g.nodeKind.length; n++) if (g.nodeKind[n] === NODE_KIND.airfield && Math.abs((g.nodeX[n] as number) - x) <= AIRFIELD_M && Math.hypot((g.nodeX[n] as number) - x, (g.nodeY[n] as number) - y) <= AIRFIELD_M) return true;
  return false;
}
/** Equipment screen state: which slot the picker is open for (-1 is the Gear page), the module tapped in it, the loadout tapped. */
let equipSlot = -1, equipPick = 0, loadPick = -1;
const kdl = (pct: number, up: boolean): string => { const r = Math.round(pct); if (!r) return ''; const good = up ? r > 0 : r < 0; return `<em class="kdl ${good ? 'up' : 'dn'}">${r > 0 ? '+' : '−'}${Math.abs(r)} %</em>`; };
const FXN: Record<string, string> = { atk: 'Firepower', def: 'Toughness', speed: 'Speed', sight: 'Sight', sig: 'Signature', range: 'Fuel range' };
const fxChips = (m: { fx?: Record<string, number> }): string => Object.entries(m.fx ?? {}).map(([key, v]) => { const pct = Math.round((v - 1) * 100); return `<em class="kdl ${(pct > 0) === (key !== 'sig') ? 'up' : 'dn'}">${FXN[key] ?? key} ${pct > 0 ? '+' : '−'}${Math.abs(pct)} %</em>`; }).join('');
const nf = (v: number): string => (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toString();
/** One stat as a bar with a base marker, the base number, the new number and a change chip. */
function statBar(r: { name: string; base: number; fitted: number; unit: string; up: boolean }): string {
  const sig = r.name === 'Signature', b = sig ? r.base * 100 : r.base, f = sig ? r.fitted * 100 : r.fitted, top = Math.max(b, f, 1e-9) * 1.25, pct = b ? ((f - b) / b) * 100 : 0, changed = Math.abs(f - b) > b * 0.001;
  const fill = changed ? ((r.up ? pct > 0 : pct < 0) ? 'good' : 'bad') : '';
  return `<div class="kstat"><span class="nm">${r.name}</span><div class="kbar"><i class="${fill}" style="width:${(f / top) * 100}%"></i><u style="left:${(b / top) * 100}%"></u></div><div class="v">${changed ? `<s>${nf(b)}</s>` : ''}<b>${nf(f)}${sig ? '' : r.unit}</b>${changed ? kdl(pct, r.up) : ''}</div></div>`;
}
function equipCard(i: number): void {
  if (!snap) return;
  const s = snap, k = s.kind[i] as number, name = KINDS[k]?.name ?? 'Unit', busy = (s.fitHours[i] as number) > 0;
  const head = `<h3>${name}</h3><div class="ktabs"><span>Status</span><span class="on">${hasLoadouts(k) ? 'Loadout' : 'Gear'}</span></div>`;
  if (hasLoadouts(k)) {
    const air = atAirfield(s, i), cur = s.load[i] as number, list = LOADOUTS[k] ?? [], pick = loadPick >= 0 && loadPick < list.length ? loadPick : cur, sel = list[pick], now = list[cur];
    const can = !busy && air, hrs = REARM_HOURS[k] ?? 1;
    const note = busy ? `<div class="knote w"><div><b>Rearming</b>It cannot fly until the new load is on.</div></div>` : air ? `<div class="knote ok"><div><b>Rearm here</b>Takes ${hrs} h on the ground at this airfield.</div></div>` : `<div class="knote w"><div><b>Land to change the loadout</b>Loadouts are changed on the ground at an airfield.</div></div>`;
    const bars = ATK_NAMES.map((n, q) => { const v = sel?.atk[q] ?? 0, o = now?.atk[q] ?? 0; return `<div class="kbk"><span>${n}</span><div class="kbar"><i class="${v > o ? 'good' : v < o ? 'bad' : ''}" style="width:${Math.min(100, v * 3.2)}%"></i></div><b>${v}${v !== o ? ` <small class="${v > o ? 'up' : 'dn'}">${v > o ? '▲' : '▼'}</small>` : ''}</b></div>`; }).join('');
    const reach = sel && now ? [kdl((sel.range / now.range - 1) * 100, true) && `Range ${kdl((sel.range / now.range - 1) * 100, true)}`, sel.sight !== now.sight ? `Sight ${kdl((sel.sight / now.sight - 1) * 100, true)}` : ''].filter(Boolean).join(' ') : '';
    showCard(`${head}<div class="kchips">${list.map((l, p) => `<button class="kchip${p === pick ? ' on' : ''}" data-lpick="${p}">${l.name}${p === cur ? ' · now' : ''}</button>`).join('')}</div><div class="kprev plain"><span>${sel?.why ?? ''}</span></div><h5>Attack against (${sel && sel !== now ? 'now → ' + sel.name : 'now'})</h5>${bars}${reach ? `<div class="kfx">${reach}</div>` : ''}${note}`, s.id[i] as number,
      `<div class="kpin"><button class="kghost" data-equip="back">Back</button><button class="kprim" data-load="${pick}"${can && pick !== cur ? '' : ' disabled'}>${pick === cur ? 'Already loaded' : `Rearm with ${sel?.name ?? ''} · ${hrs} h`}</button></div>`);
    return;
  }
  const site = fitSite(s, i), funds = s.funds, n = slotsOf(k);
  const fitted = [...Array(n).keys()].map((q) => s.mods[i * 2 + q] as number);
  const free = fitted.findIndex((id) => !id);
  const can = !busy && site >= 0, near = !busy && site < 0 ? nearestFitSite(s, i) : -1;
  const place = (m: number): string => placeName(m) || 'a place of yours';
  const away = (m: number): string => (Math.hypot((g.nodeX[m] as number) - (s.pos[i * 2] as number), (g.nodeY[m] as number) - (s.pos[i * 2 + 1] as number)) / 1000).toFixed(0);
  const site0 = isShip(k) ? 'port' : 'city or military base';
  const notice = busy ? `<div class="knote w"><div><b>A refit is under way</b>The unit stays put while it refits: ${hm(s.fitHours[i] as number)} left.</div></div>`
    : site < 0 ? `<div class="knote w"><div><b>Cannot fit here</b>${isShip(k) ? 'Ships' : 'Units'} must be within ${FIT_M / 1000} km of a ${site0} you hold. ${near >= 0 ? `The nearest is ${place(near)}, ${away(near)} km away.` : 'You hold none yet.'}</div></div>` : '';
  const lock = can ? '' : ' disabled';
  // ----- the picker for one slot -----
  if (equipSlot >= 0 && equipSlot < n) {
    const q = equipSlot, others = fitted.filter((_, z) => z !== q);
    const avail = MODULES.map((m, id) => ({ m, id })).filter(({ id }) => id && fits(k, id) && !others.includes(id) && id !== fitted[q]);
    const pick = avail.some((x) => x.id === equipPick) ? equipPick : 0, mp = MODULES[pick];
    const trial = fitted.slice(); trial[q] = pick;
    const base0 = unitSheet(k, fitted[0] ?? 0, fitted[1] ?? 0), prev = unitSheet(k, trial[0] ?? 0, trial[1] ?? 0);
    const diff = prev.map((r) => ({ r, o: base0.find((x) => x.name === r.name) ?? { ...r, fitted: 0 } })).filter(({ r, o }) => Math.abs(r.fitted - o.fitted) > 1e-6);
    const sg = (r: { name: string; fitted: number }): number => (r.name === 'Signature' ? r.fitted * 100 : r.fitted);
    const prevHtml = pick ? `<div class="kprev"><b>Preview with ${mp?.name}</b>${diff.map(({ r, o }) => r.name === 'Equipment upkeep' ? `<div><span>Upkeep</span><span>$${nf(o.fitted)}M → <b>$${nf(r.fitted)}M</b> a day</span></div>` : `<div><span>${r.name}</span><span>${nf(sg(o))} → <b>${nf(sg(r))}</b> ${kdl(((r.fitted - o.fitted) / (o.fitted || 1)) * 100, r.up)}</span></div>`).join('') || '<div><span class="k">No change to the numbers.</span></div>'}</div>` : '<div class="kprev plain"><span>Tap a module to see what it changes before you pay.</span></div>';
    const rows = avail.map(({ m, id }) => { const fx = (m as { fx?: Record<string, number> }).fx; return `<div class="kmod${id === pick ? ' sel' : ''}" data-pick="${id}"><div class="mh"><b>${m.name}</b><span>$${m.cost}M · ${m.hours} h</span></div><div class="fx">${fxChips({ fx }) || `<span class="k">${m.why}</span>`}</div>${id === pick ? `<p>${fx ? m.why + ' ' : ''}Upkeep $${m.upkeep}M a day.</p>` : ''}</div>`; }).join('');
    const afford = mp ? funds >= mp.cost : false;
    showCard(`<h3><button class="kback" data-slot="-1" aria-label="Back">‹</button> Slot ${q + 1}: choose a module <span class="k">$${Math.round(funds).toLocaleString()}M</span></h3>${notice}${prevHtml}${rows || '<span class="k">Nothing else fits this unit.</span>'}`, s.id[i] as number,
      `<div class="kpin"><button class="kghost" data-slot="-1">Cancel</button><button class="kprim" data-fit="${q}:${pick}"${can && pick && afford ? '' : ' disabled'}>${!pick ? 'Pick a module' : !can ? 'Cannot fit here' : !afford ? 'Too costly' : `Fit ${mp?.name} · $${mp?.cost}M · ${mp?.hours} h`}</button></div>`);
    return;
  }
  // ----- the Gear page: base stats, gear as the change, slot tiles -----
  const sheet = unitSheet(k, fitted[0] ?? 0, fitted[1] ?? 0);
  const stat = sheet.filter((r) => r.name !== 'Equipment upkeep').map(statBar).join('');
  const upkeep = sheet.find((r) => r.name === 'Equipment upkeep')?.fitted ?? 0;
  const slotTiles = fitted.map((id, q) => id ? `<div class="kslot"><div class="sh"><div class="t"><b>${MODULES[id]?.name}</b><span>Slot ${q + 1} · fitted</span></div></div><div class="fx">${fxChips(MODULES[id] as { fx?: Record<string, number> }) || `<span class="k">${MODULES[id]?.why}</span>`}</div><div class="sa"><button data-slot="${q}"${lock}>Change</button><button data-fit="${q}:0"${lock}>Remove · $${Math.round((MODULES[id]?.cost ?? 0) * REMOVE_REFUND)}M back</button></div></div>`
    : `<div class="kslot empty"${can ? ` data-slot="${q}"` : ''}><div class="sh"><div class="t"><b>Slot ${q + 1} · empty</b><span>${can ? `Tap to see what fits a ${name.toLowerCase()}` : 'Available at a place you hold'}</span></div><span class="chev">${can ? '›' : ''}</span></div></div>`).join('');
  const acts = `<div class="kpin"><button class="kghost" data-equip="back">Back</button>${near >= 0 && isGround(k) && !busy ? `<button class="kprim" data-goto="${near}">Send to ${place(near)} · ${away(near)} km</button>` : free >= 0 ? `<button class="kprim" data-slot="${free}"${lock}>Fit a module in slot ${free + 1}</button>` : ''}</div>`;
  showCard(`${head}${notice}<div class="kcol"><span>Stat</span><span>Base → with gear</span></div>${stat}<h5>Slots · ${fitted.filter(Boolean).length} of ${n}</h5>${slotTiles}<table>${row('Gear upkeep', `$${nf(upkeep)}M a day`)}${row('Treasury', `$${Math.round(funds).toLocaleString()}M`)}</table>`, s.id[i] as number, acts);
}

// ---------- disabled systems (design 9.1) ----------
const DAMAGE_WHY = ['Sensors out: it sees only ' + BLIND_M / 1000 + ' km.', 'Weapons out: it cannot fire.', 'Mobility out: it cannot move.', 'Comms out: it cannot report.'];
function damageRow(s: Snapshot, i: number): string {
  const out = SYSTEM_NAMES.map((n, k) => [n, s.disabled[i * 4 + k] as number] as const).filter(([, h]) => h > 0);
  return out.length ? row('Damage', out.map(([n, h]) => `${n} ${hm(h)}`).join(', ')) : '';
}
function damageWhy(s: Snapshot, i: number): string {
  const w = SYSTEM_NAMES.map((_, k) => ((s.disabled[i * 4 + k] as number) > 0 ? DAMAGE_WHY[k] : '')).filter(Boolean);
  if (!w.length) return '';
  w.push((s.parts[i] as number) <= 0 ? 'Repairs have stopped: it has no Parts left.' : `Crews repair one system at a time with Parts, ${CITY_REPAIR} times as fast within ${NEAR_PLACE_M / 1000} km of a place you hold.`);
  return w.join(' ') + ' ';
}

// ---------- logistics (design 6.0d) ----------
const STOCK_NAMES = ['Fuel', 'Ammo', 'Parts', 'Rations'];
const stockOf = (s: Snapshot, i: number, k: number): number => ([s.fuel, s.ammo, s.parts, s.sup][k] as Float32Array)[i] as number;
function stockRows(s: Snapshot, i: number): string {
  const k = s.kind[i] as number;
  let out = '';
  for (let q = 0; q < 4; q++) if (needs(k, q)) { const v = stockOf(s, i, q), low = q === 1 ? v <= 0 : q === 2 ? v < PARTS_LOW : q === 3 ? v <= 0 : v <= 0; out += row(STOCK_NAMES[q] as string, `${Math.round(v)} %${low ? ' ⚠' : ''}`); }
  if (k === 0) out += row('Load', `${Math.round(s.cargo[i] as number)} of ${CARGO_MAX} points`);
  return out;
}
/** Why each shortage matters, only for stocks that are short. */
function stockWhy(s: Snapshot, i: number): string {
  const k = s.kind[i] as number, w: string[] = [];
  if (needs(k, 0) && (s.fuel[i] as number) <= 0) w.push('Out of fuel: it cannot move until supply reaches it.');
  if (needs(k, 1) && (s.ammo[i] as number) <= 0) w.push(`Out of ammo: it hits at ${Math.round(NO_AMMO_ATTACK * 100)} % until rearmed.`);
  if (needs(k, 2) && (s.parts[i] as number) < PARTS_LOW) w.push(`Worn parts: speed ${Math.round((WORN_SPEED + (1 - WORN_SPEED) * Math.max(0, s.parts[i] as number) / PARTS_LOW) * 100)} %${(s.parts[i] as number) <= 0 ? ', and breakdowns cost strength' : ''}.`);
  if (needs(k, 3) && (s.sup[i] as number) <= 0) w.push('No rations: morale falls every hour and it fights at half strength.');
  if (s.fellBack[i]) w.push('Fell back to the nearest depot under its standing order.');
  if (k === 0) w.push('A truck column hands its load to your units within 3 km, wherever they are, and reloads at a depot.');
  return w.length ? w.join(' ') + ' ' : `Crews eat ${RATIONS_PER_H} % of their rations an hour; depots within 250 km by road refill everything. `;
}
/** What the picked units' standing orders are, in words. */
function standNow(ids: number[]): string {
  const s = snap; if (!s) return 'Free';
  const idx = ids.map((id) => s.id.indexOf(id)).filter((i) => i >= 0);
  return summary(idx.map((i) => s.stand[i] as number), idx.map((i) => s.standNode[i] as number), picker.radius, placeName);
}
/** The standing order in plain words: what the unit does when you give it nothing else (and while you are away). */
const standWord = (n: string): string => (n === 'Free' ? 'none' : n);
function standBtn(s: Snapshot, i: number): string {
  if (!isGround(s.kind[i] as number) || immobile(s.kind[i] as number)) return '';
  return ` <button class="blow" data-stand="open" title="Standing order: what this unit does when you give it nothing else, and while you are away. None means it just waits where it stands. Hold stays put, Defend guards a sector, Patrol walks a loop.">Standing: ${standWord(STAND_NAMES[s.stand[i] as number] ?? 'Free')}</button>`;
}
/** Selected units' posts: a ring for a Hold post, a dashed sector for Defend; and the loop being picked for a Patrol. */
function drawStanding(): void {
  const s = snap; if (!s) return;
  ctx.save(); ctx.lineWidth = 2; ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const drawn = new Set<number>();
  for (const id of pickedIds()) {
    const i = s.id.indexOf(id), m = i >= 0 ? (s.stand[i] as number) : 0, n = i >= 0 ? (s.standNode[i] as number) : -1;
    if (m <= 0 || n < 0 || drawn.has(n * 4 + m)) continue; drawn.add(n * 4 + m);
    const x = X(g.nodeX[n] as number), y = Y(g.nodeY[n] as number);
    ctx.strokeStyle = '#ffd24a'; ctx.fillStyle = '#ffd24a33';
    if (m === 2) { const r = (s.standR[i] as number) * 1000 * cam.scale; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke(); ctx.setLineDash([]); }
    ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fillStyle = '#14202e'; ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ffd24a'; ctx.fillText(m === 2 ? 'D' : m === 1 ? 'H' : 'P', x, y);
  }
  if (picker.pts && picker.pts.length) {
    ctx.strokeStyle = '#ffd24a'; ctx.setLineDash([6, 5]); ctx.beginPath();
    picker.pts.forEach((n, k) => { const x = X(g.nodeX[n] as number), y = Y(g.nodeY[n] as number); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    if (picker.pts.length > 2) { const n0 = picker.pts[0] as number; ctx.lineTo(X(g.nodeX[n0] as number), Y(g.nodeY[n0] as number)); }
    ctx.stroke(); ctx.setLineDash([]);
    picker.pts.forEach((n, k) => { const x = X(g.nodeX[n] as number), y = Y(g.nodeY[n] as number); ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.fillStyle = '#14202e'; ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ffd24a'; ctx.fillText(String(k + 1), x, y); });
  }
  ctx.restore();
}
/** Open the standing-orders card for the picked units. */
function standCard(): void {
  const ids = pickedIds(); if (!ids.length) return;
  const c = pickerCard(picker, ids.length, standNow(ids));
  showCard(c.body, -1, c.acts); dirty = true;
}
/** A tap while picking patrol waypoints: the place under it, else the nearest junction within reach. */
function patrolTap(sx: number, sy: number, node: number): void {
  if (!picker.pts) return;
  if (node < 0 || placeTierOf(node) < 0) { let bd = 44, best = -1; for (let i = 0; i < g.header.nodes; i++) { const dx = X(g.nodeX[i] as number) - sx; if (dx > bd || dx < -bd) continue; const d = Math.hypot(dx, Y(g.nodeY[i] as number) - sy); if (d < bd) { bd = d; best = i; } } if (best >= 0) node = best; }
  if (node < 0) { toast('No road junction there: tap closer to a town or a road.'); return; }
  if (picker.pts.length >= PATROL_MAX) { toast(`A patrol has at most ${PATROL_MAX} points.`); return; }
  if (picker.pts[picker.pts.length - 1] === node) return;
  picker.pts.push(node); standCard();
}
function standAct(a: string): void {
  const ids = pickedIds(); if (!ids.length) return;
  const [k, v] = a.split(':') as [string, string | undefined];
  if (k === 'open') { picker.open = true; picker.pts = null; standCard(); return; }
  if (k === 'r') { picker.radius = Number(v); standCard(); return; }
  if (k === 'pat') { picker.pts = []; standCard(); return; }
  if (k === 'patundo') { picker.pts?.pop(); standCard(); return; }
  if (k === 'patcancel') { picker.pts = null; standCard(); return; }
  if (k === 'patgo') {
    const pts = picker.pts ?? []; if (pts.length < PATROL_MIN) { toast(`Pick at least ${PATROL_MIN} points first.`); return; }
    for (const id of ids) post({ kind: 'command', command: { type: 'stand', owner: 0, unit: id, mode: PATROL, points: [...pts] } });
    toast(`Patrol set: ${pts.map(placeName).join(' → ')}.`); picker.pts = null; setTimeout(standCard, 500); return;
  }
  const mode = Number(v);
  for (const id of ids) post({ kind: 'command', command: { type: 'stand', owner: 0, unit: id, mode, radius: picker.radius } });
  toast(mode === 0 ? 'Standing order cleared.' : mode === HOLD ? 'Holding here.' : `Defending a ${picker.radius / 1000} km sector.`);
  setTimeout(standCard, 500);
}
function fallBtn(s: Snapshot, i: number): string {
  const f = s.fallback[i] as number;
  return ` <button class="blow" data-fallback="1" title="Standing order: when idle with fuel, ammo or strength below this, head for the nearest depot">Fall back: ${f ? `below ${f} %` : 'off'}</button>`;
}
function depotCard(node: number): void {
  if (!snap) return;
  const d = snap.depots.indexOf(node); if (d < 0) return;
  const st = snap.depotStock.slice(d * 4, d * 4 + 4), name = (g.header.names[g.nodeName[node] as number] as string) || 'Depot';
  showCard(`<h3>Depot: ${name}</h3><table>${STOCK_NAMES.map((n, q) => row(n, `${(st[q] ?? 0).toLocaleString()} points`)).join('')}${row('Your treasury', `$${Math.round(snap.funds).toLocaleString()}M`)}</table><span class="k">A point refills one percent of one unit. Units within 250 km by open road draw from the nearest depot that still has the stock they need; when one runs dry, the next nearest takes over. A depot at a place you hold restocks slowly by itself (national production) up to ${DEPOT_MAX.toLocaleString()}; you can also buy stock now.</span>`, -1,
    `<button class="blow" data-restock="${node}">Buy ${20 * POINTS_PER_M} of each ($20M)</button> ` + STOCK_NAMES.map((n, q) => {
      const idx = snap?.market[q] ?? 1, buy = quote(idx, q, 100), sell = quote(idx, q, -100);
      return `<br><span class="k">${n} at ${idx.toFixed(2)}x:</span> <button class="blow" data-trade="${node}:${q}:100">Buy 100: $${buy.toFixed(1)}M</button> <button class="blow" data-trade="${node}:${q}:-100">Sell 100: $${sell.toFixed(1)}M</button>`;
    }).join('') + `<br><span class="k">Prices move as you trade (about 1 in e per 800 points) and drift back to normal over time. A ${Math.round(FEE * 100)} % fee applies to every trade.</span>`);
}

/** Snapshot indices of the units aboard the carrier with this id. */
function aboardOf(s: Snapshot, id: number): number[] { const out: number[] = []; for (let i = 0; i < s.count; i++) if (s.carrier[i] === id) out.push(i); return out; }
/** Transport rows and buttons for a unit card: what a carrier holds, or the nearest own transport this unit can board. */
function transportBits(s: Snapshot, i: number): { rows: string; acts: string; status: string } {
  const k = s.kind[i] as number, spec = CARRIERS[k], id = s.id[i] as number, busy = s.busy[i] as number;
  const status = busy > 0 ? `${s.unloading[i] ? 'Unloading' : 'Loading'}: ${Math.ceil(busy / 60)} min left, it holds still meanwhile. ` : '';
  if ((s.carrier[i] as number) >= 0) { const c = s.id.indexOf(s.carrier[i] as number); return { rows: '', status: `Aboard a ${(KINDS[s.kind[c] as number]?.name ?? 'transport').toLowerCase()}: it rides along and shares its fate. `, acts: '' }; }
  if (spec) {
    const on = aboardOf(s, id), used = on.reduce((a, j) => a + (spec.takes[s.kind[j] as number] ?? 0), 0);
    const rows = row('Carrying', `${used} of ${spec.slots} slots${on.length ? ': ' + on.map((j) => KINDS[s.kind[j] as number]?.name).join(', ') : ''}`);
    return { rows, status, acts: on.length && !s.unloading[i] ? `<button class="blow" data-unload="1">Unload here</button>` : '' };
  }
  // the nearest own transport within reach that takes this kind and has room
  let best = -1, bd = BOARD_M;
  for (let c = 0; c < s.count; c++) {
    const cs = CARRIERS[s.kind[c] as number]; if (!cs || c === i || s.unloading[c] || (s.carrier[c] as number) >= 0) continue;
    const need = cs.takes[k]; if (!need) continue;
    const used = aboardOf(s, s.id[c] as number).reduce((a, j) => a + (cs.takes[s.kind[j] as number] ?? 0), 0); if (used + need > cs.slots) continue;
    const d = Math.hypot((s.pos[c * 2] as number) - (s.pos[i * 2] as number), (s.pos[c * 2 + 1] as number) - (s.pos[i * 2 + 1] as number)); if (d <= bd) { bd = d; best = c; }
  }
  if (best < 0) return { rows: '', status, acts: '' };
  const name = KINDS[s.kind[best] as number]?.name ?? 'transport';
  if (s.kind[best] === TRANSPORT_AIR && !nearAirfield(s.pos[best * 2] as number, s.pos[best * 2 + 1] as number)) return { rows: '', status: `${status}A ${name.toLowerCase()} is close by but can only load at an airfield. `, acts: '' };
  return { rows: '', status, acts: `<button class="blow" data-board="${s.id[best]}">Board ${name.toLowerCase()}</button>` };
}
function nearAirfield(x: number, y: number): boolean { for (let n = 0; n < g.header.nodes; n++) if (g.nodeKind[n] === NODE_KIND.airfield && Math.hypot((g.nodeX[n] as number) - x, (g.nodeY[n] as number) - y) <= AIRFIELD_M) return true; return false; }

/** Green lines on roads within reach of a depot (road distance 250 km, avoiding blown and snow-closed edges). */
function drawSupply(s: Snapshot): void {
  const key = `${s.depots.join(',')}|${s.blown.join(',')}|${s.closed.join(',')}`;
  if (key !== supplyKey) {
    supplyKey = key; supplyEdges = [];
    if (s.depots.length) {
      const reach = reachFrom(g, adj, s.depots, 250000, new Set([...s.blown, ...s.closed]));
      for (let e = 0; e < g.header.edges; e++) if (reach.has(g.edgeA[e] as number) && reach.has(g.edgeB[e] as number)) supplyEdges.push(e);
    }
  }
  if (!supplyEdges.length) return;
  ctx.strokeStyle = 'rgba(46,158,91,0.85)'; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.beginPath();
  for (const e of supplyEdges) { if (!onScreen(e)) continue; for (let k = g.edgeShapeStart[e] as number; k < (g.edgeShapeStart[e + 1] as number); k++) { const x = X(g.shapeX[k] as number), y = Y(g.shapeY[k] as number); if (k === g.edgeShapeStart[e]) ctx.moveTo(x, y); else ctx.lineTo(x, y); } }
  ctx.stroke();
}
const MONTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], MNAME = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dateText = (doy: number): string => { let d = doy, m = 0; while (m < 11 && d >= (MONTHS[m] as number)) { d -= MONTHS[m] as number; m++; } return `${MNAME[m]} ${d + 1}`; };
const hmin = (s: number): string => hm(s / 3600);
// ---------- companies and battalions (design 7.1) ----------
type Form = Snapshot['forms'][number];
const smallFormOf = (s: Snapshot, id: number): Form | undefined => { let best: Form | undefined; for (const f of s.forms) if (f.units.includes(id) && (!best || f.ech < best.ech)) best = f; return best; };
const topFormOf = (s: Snapshot, id: number): Form | undefined => { let f = smallFormOf(s, id); while (f && f.parent) f = s.forms.find((x) => x.id === f?.parent); return f; };
/** A distinct name for one of your units, counting the units of its kind in order: "3rd Armoured column" (design 6.4). */
function unitLabel(s: Snapshot, i: number): string { const k = s.kind[i] as number, o = s.owner[i] as number; let n = 1; for (let j = 0; j < i; j++) if (s.kind[j] === k && s.owner[j] === o) n++; return o === 0 ? `${ordinal(n)} ${KINDS[k]?.name ?? 'Unit'}` : (KINDS[k]?.name ?? 'Unit'); }
/** A group's spot in words: the place's own name, or "near <the closest named place>" for a plain junction (never "this place"). */
const spotCache = new Map<number, string>();
function spotName(n: number): string {
  if (n < 0) return 'on the move';
  const own = g.header.names[g.nodeName[n] as number] as string; if (own) return own;
  let r = spotCache.get(n); if (r !== undefined) return r;
  let bd = Infinity, best = -1; const x = g.nodeX[n] as number, y = g.nodeY[n] as number;
  for (const i of placeOrder) { if (!(g.header.names[g.nodeName[i] as number] as string)) continue; const d = Math.hypot((g.nodeX[i] as number) - x, (g.nodeY[i] as number) - y); if (d < bd) { bd = d; best = i; } }
  r = best >= 0 ? `near ${g.header.names[g.nodeName[best] as number]}` : 'in the field'; spotCache.set(n, r); return r;
}
const formName = (f: Form): string => f.name || `${ordinal(f.ord)} ${ECH_NAMES[f.ech]}, ${spotName(f.at)}`;
const groupPick = new Set<number>();
/** Split loose units into companies of 2 to 4 (balanced), so eight units make two companies of four and five make three and two. */
function companyChunks(ids: number[]): number[][] {
  const max = (CAPS[1] as number[])[1] as number, n = ids.length; if (n < 2) return [];
  const k = Math.ceil(n / max), out: number[][] = []; let at = 0;
  for (let c = 0; c < k; c++) { const take = Math.floor(n / k) + (c < n % k ? 1 : 0); out.push(ids.slice(at, at + take)); at += take; }
  return out;
}
/** Own ground units standing still at the same place as unit i. */
function mates(s: Snapshot, i: number): number[] {
  const n = s.node[i] as number, out: number[] = [];
  if (n < 0) return out;
  for (let j = 0; j < s.count; j++) if (s.owner[j] === 0 && s.node[j] === n && s.dest[j] === -1 && s.state[j] === 0 && (s.carrier[j] as number) < 0 && isGround(s.kind[j] as number)) out.push(j);
  return out;
}
/** Group section of a unit card: its formation (rename, split) or the picker for making one. */
const groupBits = groupBits0;
/** Shown beside Order and Stop (not hidden under More) for a loose ground unit when some company has room. */
function addBtn(s: Snapshot, i: number): string {
  if (s.owner[i] !== 0 || !isGround(s.kind[i] as number) || smallFormOf(s, s.id[i] as number) || !addTargets(s, i).length) return '';
  return ` <button class="blow" data-addto="${s.id[i]}">Add to a company…</button>`;
}
/** Companies with room that a loose unit could join, nearest first. */
function addTargets(s: Snapshot, i: number): { f: Form; km: number; unit: number }[] {
  const out: { f: Form; km: number; unit: number }[] = [], cap = (CAPS[1] as number[])[1] as number;
  for (const f of s.forms) {
    if (f.ech !== 1 || f.units.length >= cap) continue;
    const q = s.id.indexOf(f.units[0] as number); if (q < 0) continue;
    out.push({ f, unit: f.units[0] as number, km: Math.hypot((s.pos[q * 2] as number) - (s.pos[i * 2] as number), (s.pos[q * 2 + 1] as number) - (s.pos[i * 2 + 1] as number)) / 1000 });
  }
  return out.sort((a, b) => a.km - b.km).slice(0, 8);
}
/** A loose unit joining a company: now if they share a spot, else it walks there and joins on arrival (checked on each snapshot). */
const joins: { unit: number; target: number; node: number; t: number; assign: boolean }[] = [];
function joinCompany(a: number, b: number, assign = false): void {
  const s = snap; if (!s) return; const ia = s.id.indexOf(a), ib = s.id.indexOf(b); if (ia < 0 || ib < 0) return;
  const nb = s.node[ib] as number;
  if (s.node[ia] === nb && nb >= 0 && s.state[ia] === 0) { post({ kind: 'command', command: assign ? { type: 'assign', owner: 0, unit: a, to: b } : { type: 'merge', owner: 0, a, b } }); toast('Joining the company; it regroups for a while.'); return; }
  if (nb < 0 || s.state[ib] === 1) { toast('That company is on the move. Wait until it stops, then add the unit.'); return; }
  post({ kind: 'command', command: { type: 'moveTo', unit: a, node: nb } }); joins.push({ unit: a, target: b, node: nb, t: s.tick, assign }); toast(`It heads to ${placeName(nb) || 'the company'} and joins on arrival.`);
}
function joinTick(s: Snapshot): void {
  for (let k = joins.length - 1; k >= 0; k--) {
    const j = joins[k] as { unit: number; target: number; node: number; t: number; assign: boolean }, ia = s.id.indexOf(j.unit), ib = s.id.indexOf(j.target);
    if (ia < 0 || ib < 0) { joins.splice(k, 1); continue; }
    if (s.node[ia] === s.node[ib] && (s.node[ia] as number) >= 0 && s.state[ia] === 0) { joins.splice(k, 1); post({ kind: 'command', command: j.assign ? { type: 'assign', owner: 0, unit: j.unit, to: j.target } : { type: 'merge', owner: 0, a: j.unit, b: j.target } }); toast('Arrived: joining the company.'); }
    else if (s.tick - j.t > 6000) joins.splice(k, 1);
  }
}

/** Link with another group: companies make a battalion, battalions make a brigade (the same rules as Organise's Link). */
const linkSel = new Set<number>();
function linkBtn(s: Snapshot, i: number): string {
  if (s.owner[i] !== 0 || !isGround(s.kind[i] as number)) return '';
  const f = topFormOf(s, s.id[i] as number); if (!f || f.ech >= 3) return '';
  return ` <button class="blow" data-linkto="${s.id[i]}" aria-label="Link with another group" title="Link with another group: join this group with another of the same rank into the next rank up">Link…</button>`;
}
function linkCard(id: number): void {
  const s = snap; if (!s) return; const i = s.id.indexOf(id); if (i < 0) return;
  const mine = topFormOf(s, id), back = '<button class="blow" data-addx="1">Back</button>';
  if (!mine) { showCard(`<h3>Link with another group</h3><span class="k">This unit is not in a company yet. Make a company first (More, then Add to a company), then link companies into a battalion and battalions into a brigade.</span>`, -1, back); return; }
  const up = mine.ech + 1, upName = (ECH_NAMES[up] ?? '').toLowerCase(), cap = (CAPS[up] as [number, number])[1];
  const own = formName(mine);
  const why = mine.ech >= 3 ? 'A brigade is the highest rank for now.' : mine.left > 0 ? `${own} is still regrouping (${hm((mine.left * TICK_SECONDS) / 3600)} left). Link when it is done.` : '';
  const q = s.id.indexOf(mine.units[0] as number);
  const cand = s.forms.filter((f) => f.ech === mine.ech && f.id !== mine.id && !f.parent && s.owner[s.id.indexOf(f.units[0] as number)] === 0).map((f) => {
    const j = s.id.indexOf(f.units[0] as number), km = j >= 0 && q >= 0 ? Math.hypot((s.pos[j * 2] as number) - (s.pos[q * 2] as number), (s.pos[j * 2 + 1] as number) - (s.pos[q * 2 + 1] as number)) / 1000 : 1e9;
    const reason = f.left > 0 ? 'still regrouping' : f.at < 0 && mine.ech === 1 ? 'on the move: link it once it stops' : '';
    return { f, km, reason, walk: mine.ech === 1 && f.at !== mine.at && !reason };
  }).sort((a, b) => a.km - b.km).slice(0, 8);
  for (const x of [...linkSel]) if (!cand.some((c) => c.f.id === x && !c.reason)) linkSel.delete(x);
  const rows = cand.map((c) => `<button class="blow${linkSel.has(c.f.id) ? ' on' : ''}" data-linkpick2="${c.f.id}"${c.reason ? ' disabled' : ''}>${linkSel.has(c.f.id) ? '✓ ' : ''}${formName(c.f)} · ${c.f.units.length} units · ${c.km < 0.1 && !c.walk ? 'here' : `${c.km.toFixed(1)} km away`}${c.reason ? ` (${c.reason})` : c.walk ? ' (walks over, then links)' : ''}</button>`).join(' ');
  const n = linkSel.size + 1, ready = !why && linkSel.size >= 1 && n <= cap;
  const hint = why || (!cand.length ? `No other ${(ECH_NAMES[mine.ech] ?? '').toLowerCase()} to link with. Make another first.` : mine.ech === 1 ? `Pick the companies to join ${own}. Any that stand somewhere else walk over to it first, then the battalion forms and regroups for 90 minutes.` : `Pick the battalions to join ${own}. They can be anywhere: the brigade links at once and marches at the pace of the slowest.`);
  const go = `<button class="msel" data-linkgo="${id}" data-up="${up}"${ready ? '' : ' disabled'}>Link ${n} as ${upName}</button> ${back}`;
  showCard(`<h3>Link with another group</h3><span class="k">${hint} A ${upName} takes 2 to ${cap}.</span><div>${why ? '' : rows}</div>`, -1, go);
}
function addToCard(id: number): void {
  const s = snap; if (!s) return; const i = s.id.indexOf(id); if (i < 0) return;
  const t = addTargets(s, i);
  const rows = t.map((x) => `<button class="blow" data-addtof="${x.unit}" data-addfrom="${id}">${formName(x.f)} · ${x.f.units.length} units · ${x.km < 0.1 ? 'here' : `${x.km.toFixed(1)} km`}</button>`).join(' ');
  showCard(`<h3>Add to a company</h3><span class="k">Pick the company this unit joins. A company takes ${(CAPS[1] as number[])[0]} to ${(CAPS[1] as number[])[1]} units. If it is elsewhere, this unit walks there and joins on arrival; the company regroups for 30 minutes after.</span><div>${rows || 'No company has room.'}</div>`, -1, '<button class="blow" data-addx="1">Back</button>');
}
function groupBits0(s: Snapshot, i: number): { lead?: string; rows: string; why: string; acts: string } {
  if (s.owner[i] !== 0 || !isGround(s.kind[i] as number)) return { rows: '', why: '', acts: '' };
  const id = s.id[i] as number, f = (selForm ? s.forms.find((x) => x.id === selForm && x.units.includes(id)) : undefined) ?? topFormOf(s, id), small = smallFormOf(s, id);
  if (f) {
    const regroup = f.left > 0 ? `Regrouping: ${hm((f.left * TICK_SECONDS) / 3600)} left.${f.pend ? ' The move you gave it leaves when that is over.' : ' An order you give now is kept and leaves when that is over.'} ` : '';
    const mix = f.mixed ? 'Mixed arms: it marches 10 % slower and fights 10 % weaker than a plain one. ' : f.ech === 3 ? 'A brigade is a command link: its battalions can be anywhere, an order goes to all of them and they keep pace with the slowest. ' : f.ech === 2 ? 'A plain battalion fights 5 % better. ' : '';
    const parts = f.ech === 3 ? `${f.subs.length} battalions (${f.units.length} units)` : f.ech === 2 ? `${f.subs.length} ${f.subs.length === 1 ? 'company' : 'companies'}${f.units.length - f.subs.reduce((a, c) => a + (s.forms.find((x) => x.id === c)?.units.length ?? 0), 0) ? ' and loose units' : ''}` : `${f.units.length} units`;
    return { lead: f.left > 0 ? (f.pend ? `Leaves in ${hm((f.left * TICK_SECONDS) / 3600)}` : `Regrouping, ${hm((f.left * TICK_SECONDS) / 3600)} left`) : '', rows: row(ECH_NAMES[f.ech] as string, formName(f)) + row('Made of', f.ech === 2 ? `${parts} (${f.units.length} units)` : parts), why: `${regroup}${mix}An order to one goes to all, at the pace of the slowest. ${f.ech < 3 ? `To make a bigger group, tap Link with another group.` : ''} `, acts: `<button class="blow" data-members="${f.id}">${openForm === f.id ? 'Fold' : 'Members'}</button> <button class="blow" data-rename="${f.id}">Rename</button> <button class="blow" data-split="${f.id}"${f.left > 0 ? ' disabled' : ''}>${f.ech === 3 ? 'Split into battalions' : f.ech === 2 ? 'Split into companies' : 'Split up'}</button>` + (small && small.id !== f.id ? ` <button class="blow" data-split="${small.id}"${small.left > 0 ? ' disabled' : ''}>Split ${ECH_NAMES[small.ech]?.toLowerCase()} up</button>` : '') };
  }
  const near = mates(s, i); if (near.length < 2) return { rows: '', why: 'To merge: hold on empty ground and drag a box around units, then tap Merge; they gather and join. ', acts: '' };
  if (!groupPick.size) groupPick.add(id);
  const picks = near.map((j) => `<button class="blow${groupPick.has(s.id[j] as number) ? ' on' : ''}" data-gpick="${s.id[j]}">${unitLabel(s, j)}${smallFormOf(s, s.id[j] as number) ? ' ✓' : ''}</button>`).join(' ');
  const n = [...groupPick].filter((u) => near.some((j) => s.id[j] === u)).length;
  return { rows: row('Here', `${near.length} units standing still (tap to pick: ${n} picked)`) , why: `To merge: tap Merge all, or pick units and Group. A company takes ${(CAPS[1] as number[])[0]} to ${(CAPS[1] as number[])[1]} units, a battalion ${(CAPS[2] as number[])[0]} to ${(CAPS[2] as number[])[1]} companies or units, a brigade ${(CAPS[3] as number[])[0]} to ${(CAPS[3] as number[])[1]} battalions (drag one battalion onto another). Regrouping takes 30 minutes for a company and 90 for a battalion. `, acts: `<button class="msel" data-mergeall="1">Merge all ${near.length} here into a company</button><div>${picks}</div><button class="blow" data-group="1">Group as company</button> <button class="blow" data-group="2">Group as battalion</button> <button class="blow" data-formbat="${s.node[i]}">Form battalion here</button>` };
}
// ---------- selection set (Phase 6.1): box, Select all, Add, group orders ----------
/** Everything picked, primary first. */
const pickedIds = (): number[] => [selUnit, ...selSet].filter((x) => x >= 0);
/** Tap on a marker: replaces the selection, or with Add on, toggles that unit in or out of it. */
function pickUnit(hit: number): void {
  if (escortMode && snap && snap.owner[hit] === 0) {
    const ids = orderUnits().filter((u) => u !== snap!.id[hit]); escortMode = false;
    for (const u of ids) post({ kind: 'command', command: { type: 'escort', owner: 0, unit: u, target: snap.id[hit] as number } });
    toast(ids.length ? `${ids.length === 1 ? 'It follows' : ids.length + ' units follow'} ${unitLabel(snap, hit)}. Stop or any order ends it.` : 'A unit cannot escort itself.'); orderDone(); return;
  }
  selContact = -1; const inOrder = addMode && sheetNode >= 0, keepNode = sheetNode; if (!inOrder) { orderIntent = 0; sheetNode = -1; }
  const s = snap as Snapshot, id = s.id[hit] as number;
  if (addMode && s.owner[hit] === 0 && selUnit >= 0 && s.id.indexOf(selUnit) >= 0) {
    if (id === selUnit) { const nx = [...selSet][0]; if (nx !== undefined) { selSet.delete(nx); selUnit = nx; } else { addMode = false; unitCard(hit); return; } }
    else if (selSet.has(id)) selSet.delete(id); else selSet.add(id);
    selNode = -1; if (inOrder) { sheetCard(keepNode); dirty = true; return; }
    if (selSet.size) multiCard(); else { const i = s.id.indexOf(selUnit); if (i >= 0) unitCard(i); }
    dirty = true; return;
  }
  selSet.clear(); addMode = false; selUnit = id; selForm = 0; selNode = -1; unitCard(hit); dirty = true;
}
/** Make these units the selection (the first is the primary). */
function selectIds(ids: number[], what: string): void {
  if (!ids.length) { toast(`No units of yours ${what}.`); return; }
  gather = null; selSet.clear(); addMode = false; xcMode = false; selUnit = ids[0] as number; selNode = -1; selEdge = -1;
  for (const id of ids.slice(1)) selSet.add(id);
  if (selSet.size) multiCard(); else { const i = (snap as Snapshot).id.indexOf(selUnit); if (i >= 0) unitCard(i); }
  dirty = true;
}
/** Your units that can take orders (not those riding in a carrier). */
function myUnitIdx(): number[] { const out: number[] = []; if (snap) for (let i = 0; i < snap.count; i++) if (snap.owner[i] === 0 && (snap.carrier[i] as number) < 0) out.push(i); return out; }
function selectAll(): void { if (snap) selectIds(myUnitIdx().map((i) => snap!.id[i] as number), 'to select'); }
function selectBox(x0: number, y0: number, x1: number, y1: number): void {
  if (!snap) return; const at = markerLayout(snap), r = canvas.getBoundingClientRect(), lx = Math.min(x0, x1) - r.left, hx = Math.max(x0, x1) - r.left, ly = Math.min(y0, y1) - r.top, hy = Math.max(y0, y1) - r.top;
  selectIds(withGroups(snap, myUnitIdx().filter((i) => { const x = at[i * 2] as number, y = at[i * 2 + 1] as number; return x >= lx && x <= hx && y >= ly && y <= hy; })).map((i) => snap!.id[i] as number), 'inside that box');
}
function drawBox(): void {
  if (!boxFrom || !boxTo) return; const r = canvas.getBoundingClientRect(), x = Math.min(boxFrom[0], boxTo[0]) - r.left, y = Math.min(boxFrom[1], boxTo[1]) - r.top, w = Math.abs(boxFrom[0] - boxTo[0]), h = Math.abs(boxFrom[1] - boxTo[1]);
  ctx.fillStyle = '#ffd24a33'; ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]); ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h); ctx.setLineDash([]);
}
/** Drop one banner on another: merge now, or walk it over and merge on arrival, or say plainly why not. */
function dragMerge(a: number, b: number): void {
  const s = snap as Snapshot, ia = s.id.indexOf(a), ib = s.id.indexOf(b);
  if (ia < 0 || ib < 0) return;
  if (smallFormOf(s, a) || smallFormOf(s, b)) { post({ kind: 'command', command: { type: 'merge', owner: 0, a, b } }); toast('Linking into the bigger group. Platoons and companies must stand at one place; battalions and brigades can be apart.'); return; }
  const c = groupCheck(s, [a, b], 1);
  if (!c.why) { post({ kind: 'command', command: { type: 'merge', owner: 0, a, b } }); toast('Merging into a company.'); return; }
  if (!c.apart || (s.node[ib] as number) < 0) { toast(c.why); return; }
  const tn = s.node[ib] as number; post({ kind: 'command', command: { type: 'moveTo', unit: a, node: tn } }); gather = { ids: [a, b], ech: 1, node: tn }; toast(`${c.why} It heads to ${placeName(tn) || 'the other unit'} and merges on arrival.`);
}
/** Why the picked units cannot be grouped right now, in plain words (null when they can; a spread-out group is handled by gathering first). */
function groupCheck(s: Snapshot, ids: number[], ech: number, many = false): { why: string | null; apart: boolean } {
  const idx = ids.map((id) => s.id.indexOf(id)).filter((i) => i >= 0), caps = CAPS[ech] as number[];
  if (idx.some((i) => !isGround(s.kind[i] as number))) return { why: 'Only ground units form companies and battalions: pick foot, armour and trucks.', apart: false };
  if (ech === 1 && idx.length < (caps[0] as number)) return { why: `A company needs at least ${caps[0]} units; ${idx.length} picked.`, apart: false };
  if (ech === 1 && idx.some((i) => smallFormOf(s, s.id[i] as number))) return { why: 'Some of them already belong to a company. Split it first, or drag a banner onto it to add a unit.', apart: false };
  if (ech === 1 && !many && idx.length > (caps[1] as number)) return { why: `A company takes at most ${caps[1]} units; ${idx.length} picked.`, apart: false };
  if (idx.some((i) => s.state[i] === 1)) return { why: 'Some of them are still on the move. Stop them, or wait until they arrive.', apart: false };
  const nodes = new Set(idx.map((i) => s.node[i] as number));
  if (nodes.size > 1 || nodes.has(-1)) { const a = idx[0] as number; let far = 0; for (const i of idx) far = Math.max(far, Math.hypot((s.pos[i * 2] as number) - (s.pos[a * 2] as number), (s.pos[i * 2 + 1] as number) - (s.pos[a * 2 + 1] as number))); return { why: `Not at the same place: up to ${(far / 1000).toFixed(1)} km apart.`, apart: true }; }
  return { why: null, apart: false };
}
/** Merge the selection: group at once if they share a spot, else send them to the primary unit's place and group on arrival. */
function mergeSelection(ech: number): void {
  const s = snap as Snapshot, ids = pickedIds().filter((id) => { const q = s.id.indexOf(id); return q >= 0 && isGround(s.kind[q] as number); });
  const many = ech === 1 && ids.length > ((CAPS[1] as number[])[1] as number);
  const c = groupCheck(s, ids, ech, many);
  if (!c.why) { if (many) { const ch = companyChunks(ids); for (const units of ch) post({ kind: 'command', command: { type: 'group', owner: 0, units, ech } }); toast(`Merging ${ids.length} units into ${ch.length} companies.`); } else { post({ kind: 'command', command: { type: 'group', owner: 0, units: ids, ech } }); toast(`Merging ${ids.length} units into a ${ech === 1 ? 'company' : 'battalion'}.`); } return; }
  if (!c.apart) { toast(c.why); return; }
  const pq = s.id.indexOf(selUnit), target = pq >= 0 && (s.node[pq] as number) >= 0 ? (s.node[pq] as number) : (s.node[s.id.indexOf(ids[0] as number)] as number);
  if (target < 0) { toast('Wait until the primary unit stands on a junction, then try again.'); return; }
  let slow = 0, n = 0; const blocked = new Set([...s.blown, ...s.closed]);
  for (const id of ids) { const q = s.id.indexOf(id), from = s.node[q] as number; if (from === target) continue; post({ kind: 'command', command: { type: 'moveTo', unit: id, node: target } }); n++; const r = from >= 0 ? findRoute(g, adj, from, target, blocked) : null; if (r) slow = Math.max(slow, r.edges.reduce((a, e) => a + (g.edgeLen[e] as number) / edgeSpeedMs(g as unknown as Nav, e, s.kind[q] as number), 0)); }
  gather = { ids, ech, node: target }; toast(`${n} units head for ${placeName(target) || 'the meeting point'}${slow ? ` (the last arrives in ${hmin(slow)} at 1:1)` : ''}. They merge on arrival.`);
}
/** Called with each snapshot: finish a gather once every unit stands at the meeting place. */
function gatherTick(s: Snapshot): void {
  const gt = gather; if (!gt) return;
  const idx = gt.ids.map((id) => s.id.indexOf(id));
  if (idx.some((i) => i < 0 || s.owner[i] !== 0)) { gather = null; return; }
  if (idx.every((i) => s.node[i] === gt.node && s.state[i] === 0)) { gather = null; const parts = gt.ech === 1 ? companyChunks(gt.ids) : [gt.ids]; for (const units of parts) post({ kind: 'command', command: { type: 'group', owner: 0, units, ech: gt.ech } }); toast(`Gathered: ${gt.ids.length} units merge into ${gt.ech === 1 ? (parts.length > 1 ? parts.length + ' companies' : 'a company') : 'a battalion'}.`); }
}

// ---------- The Order sheet (design 6.6): pick an intention, tap the target, see the trip, confirm ----------
let thenMode = false, orderIntent = 0, sheetNode = -1, refusedSeen = -1, leaveShare = 2;
/** The ground units of the selection that can take a ground order. */
function orderUnits(): number[] {
  const s = snap as Snapshot;
  return pickedIds().filter((id) => { const q = s.id.indexOf(id); return q >= 0 && s.owner[q] === 0 && (s.carrier[q] as number) < 0 && isGround(s.kind[q] as number) && !isAir(s.kind[q] as number); });
}
/** True when every picked unit is an own ground unit, so the Order sheet handles the tap. */
const allGround = (): boolean => { const ids = pickedIds(); return ids.length > 0 && orderUnits().length === ids.length; };
function targetOf(node: number): Tgt & { owner: number } {
  const s = snap as Snapshot; let owner = -1, place = false;
  for (let k = 0; k < s.places.length; k += 6) if (s.places[k] === node) { place = true; owner = s.places[k + 1] as number; break; }
  if (owner < 0) { const st = g.nodeState[node] as number, h = s.holders.find(([x]) => x === st); if (h) owner = h[1]; }
  const ownLand = s.held.includes(g.nodeState[node] as number);
  return { kind: owner === 0 ? 'own' : owner > 0 ? 'enemy' : place ? 'neutral' : 'open', place, war: owner > 0 && s.wars.includes(owner), ownLand, owner };
}
/** The Order button: the intentions to choose from, then a tap on the map picks the target. */
function orderPicker(): void {
  orderIntent = 0; sheetNode = -1; addMode = false;
  const names = [1, 2, 3, 4, 5, 7, 8].map((n) => `<button class="kchip" data-intent="${n}" title="${INTENT_TIPS[n]}">${INTENT_NAMES[n]}</button>`).join('');
  showCard(`<h3>${thenMode ? 'Then…' : 'Order'}</h3><div class="k kwhy">${thenMode ? 'This goes out when the last step is over. ' : ''}Pick what they should do, then tap the place or junction on the map. Or skip this and tap a place: the sheet then offers what fits it.</div><div class="kchips">${names}<button class="kchip" data-escort="1" title="Follow one of your units wherever it goes">Escort</button></div>`, -1, `<div class="kpin"><button class="kghost" data-orderx="1">Cancel</button></div>`);
}
function sheetCard(node: number): void {
  const s = snap as Snapshot, ids = orderUnits(); if (!ids.length) { toast('Pick one of your ground units first.'); return; }
  sheetNode = node; const t = targetOf(node), opts = intentOptions(t), blocked = new Set([...s.blown, ...s.closed]);
  if (!orderIntent) orderIntent = MOVE;
  const sel = opts.find((o) => o.intent === orderIntent);
  let slow = 0, km = 0, noRoute = 0, wait = 0;
  for (const id of ids) {
    const q = s.id.indexOf(id), from = s.node[q] as number, kind = s.kind[q] as number, r = from >= 0 ? findRoute(g, adj, from, node, blocked) : null;
    if (!r) noRoute++; else { slow = Math.max(slow, r.edges.reduce((a, e) => a + (g.edgeLen[e] as number) / edgeSpeedMs(g as unknown as Nav, e, kind), 0)); km = Math.max(km, r.km); }
    const f = topFormOf(s, id); if (f && f.left > 0) wait = Math.max(wait, f.left);
  }
  const who = t.kind === 'own' ? 'yours' : t.kind === 'enemy' ? `held by ${hubNationName(s, t.owner, stateNames())}${t.war ? ' (at war)' : ' (not at war)'}` : t.kind === 'neutral' ? 'nobody holds it' : '';
  const chips = opts.map((o) => `<button class="kchip${o.intent === orderIntent ? ' on' : ''}" data-intent="${o.intent}"${o.ok ? '' : ' style="opacity:.5"'}>${INTENT_NAMES[o.intent]}${o.ok ? '' : ' ✗'}</button>`).join('');
  const why = sel ? (sel.ok ? INTENT_TIPS[sel.intent] : sel.why) : `${INTENT_NAMES[orderIntent]} does not fit there.`;
  const tiles = noRoute === ids.length ? `<div class="knote w"><div><b>No open road</b>They would wait where they are.</div></div>`
    : `<div class="ktiles"><div><span>Distance</span><b>${km.toFixed(0)} km</b></div><div><span>Arrives</span><b>${hmin(slow + wait * TICK_SECONDS)}</b><small>at 1:1</small></div><div><span>${wait ? 'Leaves in' : 'Leaves'}</span><b>${wait ? hm((wait * TICK_SECONDS) / 3600) : 'now'}</b>${wait ? '<small>regrouping</small>' : ''}</div></div>${noRoute ? `<div class="knote w"><div>${noRoute} of ${ids.length} found no road and would wait.</div></div>` : ''}`;
  const leaveAns = [`All ${ids.length} stay as the garrison.`, `About ${Math.ceil(ids.length / 2)} stay, the rest move on.`, `Only enough to meet the Required presence stay; the rest move on.`, 'All move on. The place may rise up until you garrison it.'][leaveShare] as string;
  const leave = orderIntent === OCCUPY ? `<h5>Leave behind once it is taken</h5><div class="kseg">${LEAVE_NAMES.map((n, k) => `<button class="${k === leaveShare ? 'on' : ''}" data-leave="${k}">${n === 'Required only' ? 'Required' : n}</button>`).join('')}</div><div class="kprev plain"><span>${leaveAns} Unsettled places pay half tax until they are Secured.</span></div>` : '';
  const war = t.kind === 'enemy' && !t.war ? `<div class="knote w"><div><b>You are not at war with them</b>Attack and Occupy need a war.</div><button class="blow" data-owar="${t.owner}">Declare war…</button></div>` : '';
  const going = `<div class="krow"><div class="t"><b>${ids.length} unit${ids.length === 1 ? ' goes' : 's go'}</b><span>${addMode ? 'Tap your banners on the map to add or remove them' : 'Tap Add, then tap more of your banners'}</span></div><button data-addmode="1">${addMode ? 'Done' : 'Add'}</button></div>`;
  showCard(`<h3>${placeName(node) || 'That junction'}${who ? ` <span class="k">${who}</span>` : ''}</h3><div class="klab">What should they do</div><div class="kchips">${chips}</div><div class="k kwhy">${why}</div>${war}${tiles}${leave}${going}`, -1,
    `<div class="kpin"><button class="kghost" data-orderx="1">Cancel</button>${[MOVE, 2, OCCUPY, 5, 7, 8].includes(orderIntent) ? `<button class="kghost" data-othen="1"${sel?.ok ? '' : ' disabled'}>Then…</button>` : ''}<button class="kprim" data-oconfirm="1"${sel?.ok ? '' : ' disabled'}>${sel?.ok ? `${thenMode ? 'Then ' : ''}${INTENT_NAMES[orderIntent]}${orderIntent === MOVE ? ' to' : ''} ${placeName(node) || 'there'}` : 'Cannot do that here'}</button></div>`);
}
function orderDone(): void { thenMode = false; orderIntent = 0; sheetNode = -1; const s = snap as Snapshot, i = s.id.indexOf(selUnit); if (selSet.size) multiCard(); else if (i >= 0) unitCard(i); else $('card').hidden = true; dirty = true; }
/** Toast what the sim says about orders it did not carry out. */
/** 6.7: an Unsettled place of yours shows Unrest, the garrison it needs and the tax you get meanwhile. */
function unrestRows(s: Snapshot, n: number): string {
  for (let k = 0; k + 3 < s.unrest.length; k += 4) if (s.unrest[k] === n) {
    const un = s.unrest[k + 1] as number, have = s.unrest[k + 2] as number, need = s.unrest[k + 3] as number;
    return row('Unsettled', `Unrest ${un} of 100. ${un >= 75 ? 'It may rise soon. ' : ''}It rises with too few troops and falls with enough; at 100 it goes back to its first owner. Taxes at half until it is Secured.`) + row('Garrison', `${have} of ${need} needed${have >= need ? ', enough' : ', leave more troops here'}`);
  }
  return '';
}
const warned = new Set<number>();
function unrestTick(s: Snapshot): void {
  const live = new Set<number>();
  for (let k = 0; k + 3 < s.unrest.length; k += 4) { const n = s.unrest[k] as number; live.add(n); if ((s.unrest[k + 1] as number) >= 75 && !warned.has(n)) { warned.add(n); toast(`${placeName(n)} is close to rising (Unrest ${s.unrest[k + 1]}). Send more troops.`); } }
  for (const n of [...warned]) if (!live.has(n) || false) warned.delete(n);
}
function refusalTick(s: Snapshot): void {
  unrestTick(s);
  for (const [tick, text] of s.refused) if (tick > refusedSeen) { toast(text); refusedSeen = tick; }
}
/** One order for the whole selection: each unit goes by its own kind (road, sail or fly). */
function multiOrder(node: number): void {
  if (allGround()) { sheetCard(node); return; }
  const s = snap as Snapshot; let n = 0, slowest = 0, noRoute = 0;
  const blocked = new Set([...s.blown, ...s.closed]);
  for (const id of pickedIds()) {
    const q = s.id.indexOf(id); if (q < 0 || s.owner[q] !== 0 || (s.carrier[q] as number) >= 0) continue;
    const kind = s.kind[q] as number, tx = g.nodeX[node] as number, ty = g.nodeY[node] as number; n++;
    if (isShip(kind)) post({ kind: 'command', command: { type: 'sail', unit: id, x: tx, y: ty } });
    else if (isAir(kind)) { const ground = g.nodeElev[node] as number, alt = kind === 6 || kind === 30 ? Math.min(4500, ground + 300) : kind === 13 ? Math.min(3000, ground + 150) : 8000; post({ kind: 'command', command: { type: 'fly', unit: id, x: tx, y: ty, alt } }); }
    else {
      post({ kind: 'command', command: { type: 'moveTo', unit: id, node } });
      const from = s.node[q] as number, r = from >= 0 ? findRoute(g, adj, from, node, blocked) : null;
      if (!r) noRoute++; else slowest = Math.max(slowest, r.edges.reduce((a, e) => a + (g.edgeLen[e] as number) / edgeSpeedMs(g as unknown as Nav, e, kind), 0));
    }
  }
  toast(`${n} units ordered to ${placeName(node) || 'that junction'}${slowest ? `: the slowest arrives in ${hmin(slowest)} at 1:1` : ''}${noRoute ? `. ${noRoute} found no open road and wait` : ''}.`);
  dirty = true;
}
function multiCard(): void {
  const s = snap as Snapshot, ids = pickedIds().map((id) => s.id.indexOf(id)).filter((i) => i >= 0);
  if (!ids.length) return;
  const by = new Map<string, number>(); let str = 0, moving = 0, inForm = 0; const posts = new Set<number>();
  for (const i of ids) { const nm = KINDS[s.kind[i] as number]?.name ?? 'Unit'; by.set(nm, (by.get(nm) ?? 0) + 1); str += s.str[i] as number; if (s.state[i] === 1) moving++; if (smallFormOf(s, s.id[i] as number)) inForm++; posts.add(s.emit[i] as number); }
  const inFight = ids.filter((i) => s.eng[i] === 1).length, avgStr = str / ids.length, weakest = Math.round(Math.min(...ids.map((i) => s.str[i] as number)));
  const mix = [...by].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${k}`).join(', '), post1 = posts.size === 1 ? (POSTURES[[...posts][0] as number] ?? 'Normal') : 'Mixed';
  const acts = `${inFight ? '<button class="msel wd" data-msel="withdraw">Withdraw</button>' : ''}<button class="msel" data-attack="1">Attack</button>${gunsOf(pickedIds()).length ? '<button class="msel" data-target="1">Target</button>' : ''}<button class="msel" data-order="1">Order</button><button class="msel" data-msel="stop">Stop</button><button class="msel" data-msel="emit" title="Emission posture for all: Silent hides, Active shows its strength">Posture: ${post1}</button><button class="msel" data-msel="stand" title="Hold, Defend sector or Patrol: keeps running while you are away">Orders: ${standNow(ids.map((i) => s.id[i] as number))}</button><button class="msel" data-msel="group1">Merge into company</button><button class="msel" data-msel="group2">Merge into battalion</button>${inForm ? '<button class="msel" data-msel="split">Split up</button>' : ''}<button class="msel${addMode ? ' on' : ''}" data-msel="add">${addMode ? 'Done adding' : 'Add units'}</button><button class="msel" data-msel="all">Select all</button><button class="msel" data-msel="xc">${xcMode ? 'Off road: tap the map' : 'Move off road'}</button><button class="msel" data-msel="clear">Clear</button>`;
  showCard(`<h3>${ids.length} units selected</h3><div class="hpl"><span class="hp"><i style="width:${Math.round(avgStr)}%;background:${hpColor(avgStr)}"></i></span> <b>${Math.round(avgStr)} %</b> average${inFight ? ` <span class="eng">${inFight} in battle</span>` : ''}</div><table>${row('Made of', mix)}${row('Average strength', `${Math.round(avgStr)} % (weakest ${weakest} %)`)}${inFight ? row('In battle', `${inFight} of ${ids.length}`) : ''}${row('On the move', `${moving} of ${ids.length}`)}${row('Posture', post1)}</table><span class="k">${addMode ? 'Tap your banners to add or remove them. ' : ''}Tap a place or junction to send all of them there: each goes by road, sea or air as its kind allows, and the slowest sets the arrival time. Drag a box (press and hold on empty ground, then drag) to pick a crowd.</span>`, s.id[ids[0] as number] as number, acts);
}
function multiAct(a: string): void {
  const s = snap as Snapshot, ids = pickedIds();
  if (a === 'withdraw') { let n = 0; for (const id of ids) { const q = s.id.indexOf(id); if (q >= 0 && s.eng[q] === 1) { post({ kind: 'command', command: { type: 'withdraw', owner: 0, unit: id } }); n++; } } toast(`${n} unit${n === 1 ? '' : 's'} break off and fall back.`); }
  else if (a === 'stop') { for (const id of ids) post({ kind: 'command', command: { type: 'stop', unit: id } }); toast(`${ids.length} units stop where they are.`); }
  else if (a === 'emit') { const cur = s.emit[s.id.indexOf(selUnit)] as number, next = cur === 1 ? SILENT : cur === SILENT ? ACTIVE : 1; for (const id of ids) post({ kind: 'command', command: { type: 'emit', unit: id, posture: next } }); toast(POSTURE_TIP[next] as string); }
  else if (a === 'stand') { picker.open = true; standCard(); return; }
  else if (a === 'group1' || a === 'group2') mergeSelection(a === 'group1' ? 1 : 2);
  else if (a === 'split') { const done = new Set<number>(); for (const id of ids) { const f = topFormOf(s, id); if (f && !done.has(f.id) && f.left === 0) { done.add(f.id); post({ kind: 'command', command: { type: 'split', owner: 0, form: f.id } }); } } toast(done.size ? `Split ${done.size} formation${done.size > 1 ? 's' : ''}.` : 'Nothing to split yet: a formation that is still regrouping cannot be split.'); }
  else if (a === 'add') addMode = !addMode;
  else if (a === 'all') { selectAll(); return; }
  else if (a === 'xc') xcMode = !xcMode;
  else if (a === 'clear') { selSet.clear(); selUnit = -1; addMode = false; xcMode = false; $('card').hidden = true; dirty = true; return; }
  multiCard(); dirty = true;
}
/** What the unit is doing and what waits behind it, as numbered steps (the Orders block of the unit card). */
function ordersBlock(s: Snapshot, i: number): string {
  if (s.owner[i] !== 0) return '';
  const id = s.id[i] as number, f = topFormOf(s, id), steps: string[] = [];
  const step = (n: number, title: string, sub: string): string => `<div class="kstep"><span class="n${n === 1 ? ' now' : ''}">${n}</span><div class="t"><b>${title}</b><span>${sub}</span></div></div>`;
  const dest = s.dest[i] as number, moving = s.state[i] === 1 && dest >= 0;
  if (f && f.left > 0) steps.push(step(steps.length + 1, 'Regroup', `Leaves in ${hm((f.left * TICK_SECONDS) / 3600)}${f.pend ? `; ${f.pend} order${f.pend === 1 ? '' : 's'} start then` : ''}`));
  else if (moving) steps.push(step(steps.length + 1, `Moving to ${placeName(dest) || 'a junction'}`, 'Tap Stop to halt it'));
  if (f && f.left > 0 && f.pend) steps.push(step(steps.length + 1, `${f.pend} queued order${f.pend === 1 ? '' : 's'}`, 'Cancelled by Stop'));
  const queued = s.steps.find((q) => q.unit === id)?.list ?? [];
  queued.forEach(([ik, nd], q) => steps.push(`<div class="kstep"><span class="n">${steps.length + 1}</span><div class="t"><b>Then ${INTENT_NAMES[ik]?.toLowerCase() ?? 'go'} ${placeName(nd) || 'a junction'}</b><span>Goes out when the step before is over</span></div><div class="kst"><button data-thenup="${id}:${q}" aria-label="Move earlier"${q ? '' : ' disabled'}>\u2191</button><button data-thendrop="${id}:${q}" aria-label="Cancel this step">\u2715</button></div></div>`));
  { const h = s.orderHunt[i] as number; if (h >= 0) { const c = s.contacts.find((q) => q.unit === h), nm = c ? contactName(c) : 'a contact no longer seen'; steps.push(s.orderAim[i] ? `<div class="kstep"><span class="n">\u2316</span><div class="t"><b>Target: ${nm}</b><span>${c && s.tick - c.t <= 2 ? 'Spotted now: it fires whenever it is in reach' : 'Not spotted now: it shoots other targets until a spotter finds it'}</span></div><div class="kst"><button data-untarget="${id}">Clear</button></div></div>` : step(steps.length + 1, `Attacking: ${nm}`, 'Follows where it was last seen')); } }
  const esc = s.escort.find((q) => q[0] === id), ci = esc ? s.id.indexOf(esc[1]) : -1;
  if (esc && ci >= 0) steps.push(`<div class="kstep"><span class="n">\u2192</span><div class="t"><b>Escorting ${unitLabel(s, ci)}</b><span>Follows it wherever it goes</span></div><div class="kst"><button data-release="${id}">Release</button></div></div>`);
  const sn = standNow([id]);
  return `<div class="klab">Orders</div>${steps.join('') || `<div class="kstep"><span class="n">\u2013</span><div class="t"><b>Waiting for orders</b><span>Tap Order, then a place on the map</span></div></div>`}<div class="kstep"><span class="n">\u21bb</span><div class="t"><b>Standing: ${sn}</b><span>Runs while you are away</span></div></div>`;
}
/** The plain "Chain of command" row: this unit, then each group it belongs to, each rank a tap target; plus one sentence about where it stands. */
function chainRow(s: Snapshot, i: number): string {
  const id = s.id[i] as number, rungs = chainOf(s.forms, id, ECH_NAMES, formName), sel = selForm || (rungs[rungs.length - 1]?.form ?? 0);
  const chips = rungs.map((r) => `<button class="rung${r.form === sel ? ' on' : ''}" data-chain="${r.form}" style="--gc:${groupCol(r.form)}" title="${r.name}">${r.label}<small>${r.name.replace(/, .*$/, '')}</small></button>`).join('<i>›</i>');
  return `<div class="chain"><b class="ch">Chain of command</b><div class="rungs"><span class="rung me">This unit</span>${rungs.length ? '<i>›</i>' : ''}${chips}</div><div class="k">${chainLine(rungs, s.forms)}</div></div>`;
}
/** The selected unit's card: kept up to date while it is open, so losses and morale show as they happen. */
function unitCard(i: number): void {
  if (!snap) return;
  if (selSet.size) { multiCard(); return; }
  if (equipFor === snap.id[i]) { equipCard(i); return; }
  const k = snap.kind[i] as number, str = snap.str[i] as number, mor = snap.mor[i] as number, dug = snap.dug[i] as number;
  const status = snap.eng[i] === 1 ? 'In a battle: it holds its ground and trades fire every 15 game minutes until one side is gone or breaks off. Tap Withdraw to break off.' : mor <= BROKEN ? 'Broken: it no longer fights and needs rest.' : snap.state[i] === 2 ? 'No open road to the destination (a blown bridge, a pass closed by snow, or an island).' : snap.state[i] === 1 ? 'On the move.' : dug > 1.02 ? `Holding and digging in: defence x${dug.toFixed(2)} (up to x1.8 after 2 hours still).` : (groupBits(snap, i).lead ? '' : 'Waiting for orders.');
  const env = snap.env[i] as number, lift = snap.lift[i] as number, xcK = (k === 2 ? XC_FOOT : XC_VEHICLE)[env] ?? 1;
  const ground = !isAir(k) && !isShip(k);
  const envRow = ground && env ? row('Terrain', `${ENV_NAMES[env]}${lift > 1.02 ? `, high ground: sight +${Math.round((lift - 1) * 100)} %` : ''}`) + (canManeuver(k) ? row('Off road', `${Math.round(OFFROAD_K * xcK * 100)} % of road speed${xcK > 1 ? ' (open plains bonus)' : xcK < 1 ? ' (rough ground)' : ''}`) : '') : '';
  const wkBtns = k === 5 ? WORK_KINDS.map((d, q) => `<button class="blow${workKind === q ? ' on' : ''}" data-wk="${q}" title="${d.why}">${workKind === q ? 'Tap a spot on your land' : d.name}: $${d.cost + DISPATCH_FEE}M, ${d.hours ? d.hours + ' h' : 'by damage'}</button> `).join('') : '';
  const xcBtn = wkBtns + (canManeuver(k) ? `<button class="blow" data-xc="1">${xcMode ? 'Off road: tap the map' : 'Move off road'}</button>` : '');
  const tb = transportBits(snap, i), gb = groupBits(snap, i);
  const lead = snap.owner[i] === 0 && gb.lead ? `<div class="k"><b>${gb.lead}</b></div>` : '';
  const chainHtml = snap.owner[i] === 0 && isGround(k) ? chainRow(snap, i) : '';
  const gHp = (() => { const f = snap.owner[i] === 0 ? topFormOf(snap, snap.id[i] as number) : undefined; if (!f) return ''; const ix = f.units.map((u) => snap!.id.indexOf(u)).filter((q) => q >= 0); if (ix.length < 2) return ''; const avg = ix.reduce((a, q) => a + (snap!.str[q] as number), 0) / ix.length; return `<div class="hpl ghp"><span class="hp"><i style="width:${Math.round(avg)}%;background:${hpColor(avg)}"></i></span> <b>${Math.round(avg)} %</b> whole group, ${ix.length} units. It fights as one and shares the hits.</div>`; })();
  const eng = snap.eng[i] === 1, hpl = `<div class="hpl"><span class="hp"><i style="width:${Math.max(0, Math.min(100, str))}%;background:${hpColor(str)}"></i></span> <b>${Math.round(str)} %</b> ${hpWord(str)}${eng ? ' <span class="eng">In battle</span>' : ''}</div>${gHp}${chainHtml}`;
  const more = tb.acts + gb.acts + fallBtn(snap, i) + readyBtn(snap, i) + emitBtn(snap, i) + equipBtn(snap, i);
  const grp = snap.owner[i] === 0 ? ((selForm ? snap.forms.find((x) => x.id === selForm && x.units.includes(snap!.id[i] as number)) : undefined) ?? topFormOf(snap, snap.id[i] as number)) : undefined;
  const groupPart = grp ? groupInfoHtml(grp.units.map((u) => snap!.kind[snap!.id.indexOf(u)] as number).filter((x) => x !== undefined && !Number.isNaN(x)), { n: snap.spread?.[i * 3] ?? 1, sensor: snap.spread?.[i * 3 + 1] === 1 }) : '';
  const statePane = `<table>${gb.rows}${row('Strength', `${Math.round(str)} %`)}${row('Morale', `${Math.round(mor)} %`)}${supplyWarn(snap, i)}${snap.owner[i] === 0 ? row('Division', snap.divs.find((d) => d.id === snap!.unitDiv[i])?.name ?? '-') : ''}${isAir(k) ? row('Altitude', `${Math.round(snap.alt[i] as number)} m`) : ''}${snap.owner[i] === 0 ? airSeaRows(snap, i, placeName) : ''}${tb.rows}</table>${snap.owner[i] === 0 ? airSeaActs(snap, i, airPick && airPick.unit === snap.id[i] ? airPick.m : null, airAim) : ''}${lead}<span class="k">${tb.status}${status}</span>${ordersBlock(snap, i)}<details class="more" data-more="1"${moreOpen ? ' open' : ''}><summary>Supplies, posture and terrain</summary><table>${stockRows(snap, i)}${readyRows(snap, i)}${commsRow(snap, i)}${damageRow(snap, i)}${equipRows(snap, i)}${envRow}</table></details><details class="det" data-det="1"${detOpen ? ' open' : ''}><summary>Details</summary><span class="k">${gb.why}${stockWhy(snap, i)}${damageWhy(snap, i)}${commsWhy(snap, i)}Tap a place or junction to send it there by road. Close this card to place more units.</span></details>`;
  const roleLine = `<div class="role">${unitInfo(k)?.role ?? ''}</div>`, tabsHtml = `<div class="ctabs"><button class="${cardTab === 'info' ? 'on' : ''}" data-ctab="info">Info</button><button class="${cardTab === 'state' ? 'on' : ''}" data-ctab="state">Status and orders</button></div>`;
  showCard(`<h3>${(() => { const fg = foldedGroup(snap, i); return fg ? formName(fg) : unitLabel(snap, i); })()}</h3>${hpl}${roleLine}${tabsHtml}${cardTab === 'info' ? groupPart + infoHtml(k) : statePane}`, snap.id[i] as number, (snap.carrier[i] as number) >= 0 ? '' : (snap.eng[i] === 1 ? `<button class="msel wd" data-withdraw="1">Withdraw</button> ` : '') + `<button class="msel" data-attack="1">Attack</button>${INDIRECT[k] ? '<button class="msel" data-target="1">Target</button>' : ''}<button class="msel" data-order="1">Order</button> <button class="blow" data-stop1="1">Stop</button> ` + linkBtn(snap, i) + (more || addBtn(snap, i) || xcBtn || standBtn(snap, i) ? `<details class="moreacts"${actsOpen ? ' open' : ''}><summary>More</summary>${standBtn(snap, i)}${addBtn(snap, i)}${xcBtn}${more}</details>` : ''));
}
/** Attack with the units picked before the contact was tapped: they drive to where it was seen, follow it, and fight when they meet it. */
function attackContact(cid: number): void {
  const s = snap; if (!s) return; const c = s.contacts.find((x) => x.unit === cid);
  const ids = attackers.filter((id) => { const q = s.id.indexOf(id); return q >= 0 && s.owner[q] === 0 && isGround(s.kind[q] as number) && !isAir(s.kind[q] as number); });
  if (!c) { toast('That contact is gone.'); return; }
  // based aircraft among the picked units fly a strike on it: one pass, then home
  const jets = attackers.filter((id) => { const q = s.id.indexOf(id); return q >= 0 && s.owner[q] === 0 && isAir(s.kind[q] as number) && s.air.st[q] !== 255; });
  // an enemy aircraft (classified as air) is intercepted instead: one air-to-air pass
  const flying = c.cat === CATS.indexOf('air');
  for (const u of jets) post({ kind: 'command', command: { type: 'sortie', owner: 0, unit: u, mission: flying ? M_INTERCEPT : M_STRIKE, target: cid } });
  if (jets.length && !ids.length) { toast(flying ? `Intercept: ${jets.length} aircraft scramble after it for one pass, then come home.` : `Strike: ${jets.length} aircraft take off for one pass on it, then come home to rearm.`); return; }
  if (!ids.length) { toast('Pick your ground units first, then tap the enemy and Attack.'); return; }
  let best = -1, bd = Infinity; for (let i = 0; i < g.header.nodes; i++) { const d = Math.hypot((g.nodeX[i] as number) - c.x, (g.nodeY[i] as number) - c.y); if (d < bd) { bd = d; best = i; } }
  if (best < 0) return;
  post({ kind: 'command', command: { type: 'intent', owner: 0, units: ids, intent: ATTACK, node: best, hunt: cid } });
  toast(`Attack: ${ids.length} unit${ids.length === 1 ? '' : 's'} head for the contact. They stop and fight when they meet it.`);
}
/** The normal map: tap a unit to select it, tap a place for its card, and with a unit selected tap a place or junction to send it there. Returns false when nothing was hit. */
// ---------- the enemy detail card (sensors S1) ----------
let selContact = -1, lastContactHtml = '';
let contactPlaceList: [number, number, number][] | null = null, selTrack: ReturnType<typeof contactTrack> = null;
const contactPlaces = (): [number, number, number][] => (contactPlaceList ??= placeOrder.map((i) => [i, g.nodeX[i] as number, g.nodeY[i] as number]));
function renderContactCard(force = false): void {
  const s = snap; if (!s) return;
  const c = s.contacts.find((x) => x.unit === selContact);
  if (!c) { selContact = -1; $('card').hidden = true; return; }
  let recon: { id: number; name: string; distM: number } | null = null, rd = Infinity;
  for (let i = 0; i < s.count; i++) {
    if (s.owner[i] !== 0 || (s.carrier[i] as number) >= 0 || ((s.kind[i] as number) !== 3 && (s.kind[i] as number) !== 18)) continue;
    const d = Math.hypot((s.pos[i * 2] as number) - c.x, (s.pos[i * 2 + 1] as number) - c.y); if (d < rd) { rd = d; recon = { id: s.id[i] as number, name: KINDS[s.kind[i] as number]?.name ?? 'recon', distM: Math.round(d) }; }
  }
  const card = contactCard(c, { seconds: s.seconds, tick: s.tick, placeName, places: contactPlaces(), ownerName: (n) => nationName(s, n), recon, attackers: attackers.filter((id) => { const q = s.id.indexOf(id); return q >= 0 && s.owner[q] === 0 && (s.carrier[q] as number) < 0; }).length, guns: gunsOf(attackers).length });
  selTrack = contactTrack(c, { tick: s.tick, places: contactPlaces() });
  const key = card.html + card.acts;
  if (!force && key === lastContactHtml && $('card').dataset['contact'] === String(c.unit) && !$('card').hidden) return;
  lastContactHtml = key; const fresh = $('card').hidden || $('card').dataset['contact'] !== String(c.unit); showCard(card.html, -1, card.acts); $('card').dataset['contact'] = String(c.unit); if (fresh) applyStop('peek'); dirty = true;
}
/** The ground units that were picked when a contact was tapped: the Attack button on its card sends them. */
let attackers: number[] = [];
/** The artillery among these unit ids (own guns not aboard a transport). */
function gunsOf(ids: readonly number[]): number[] {
  const s = snap; if (!s) return [];
  return ids.filter((id) => { const q = s.id.indexOf(id); return q >= 0 && s.owner[q] === 0 && (s.carrier[q] as number) < 0 && !!INDIRECT[s.kind[q] as number]; });
}
/** Target order: aim these guns at a contact; they stay where they are. */
function targetContact(ids: number[], cid: number): void {
  const s = snap; if (!s) return; const c = s.contacts.find((x) => x.unit === cid);
  if (!c) { toast('That contact is gone.'); return; }
  if (!ids.length) { toast('Pick your artillery first, then tap the enemy and Target.'); return; }
  post({ kind: 'command', command: { type: 'fireAt', owner: 0, units: ids, target: cid } });
  toast(`Target: ${ids.length} gun${ids.length === 1 ? '' : 's'} aimed at the ${contactName(c).toLowerCase()}. They fire whenever a spotter holds it in reach.`);
}
function pickContact(c: { unit: number }): void {
  if (targetMode) { targetMode = false; targetContact(gunsOf(pickedIds()), c.unit); const i = snap ? snap.id.indexOf(selUnit) : -1; if (selSet.size) multiCard(); else if (i >= 0) unitCard(i); dirty = true; return; }
  { const s = snap; if (s) { const prev = orderUnits(); if (prev.length) attackers = prev; } }
  selUnit = -1; selSet.clear(); addMode = false; xcMode = false; selNode = -1; selEdge = -1; selContact = c.unit; renderContactCard(true);
}
/** The nearest node (place or junction) to a screen point within `reach` pixels, or -1. */
function nearestNodeAt(sx: number, sy: number, reach: number): number {
  let bd = reach, n = -1;
  for (let i = 0; i < g.header.nodes; i++) { const dx = X(g.nodeX[i] as number) - sx; if (dx > bd || dx < -bd) continue; const d = Math.hypot(dx, Y(g.nodeY[i] as number) - sy); if (d < bd) { bd = d; n = i; } }
  return n;
}
function playTap(sx: number, sy: number, node: number): boolean {
  if (airPick && airPickTap(sx, sy, node)) return true;
  const at = markerLayout(snap as Snapshot), s = snap as Snapshot;
  // while the orders card is up, a map tap picks patrol waypoints or is ignored; once another card replaces it the picker resets
  if (picker.open || picker.pts) { if (!$('card').hidden && /^(Standing orders|Patrol: pick)/.test($('card').querySelector('h3')?.textContent ?? '')) { if (picker.pts) patrolTap(sx, sy, node); return true; } picker.open = false; picker.pts = null; }
  { const bp = battleHit(sx, sy, true); if (bp) { selUnit = -1; selSet.clear(); selContact = -1; battleCard(bp.id); dirty = true; return true; } } // the battle's label is drawn on top, so a tap on it wins
  // an order is waiting for its target: the tap names a place or junction even when your own banners stand on it (they crowd
  // the towns they hold, and a tap on them used to swap the order for that unit's card); Attack still takes an enemy contact
  if (orderIntent > 0 && !xcMode && !addMode && !escortMode && orderUnits().length) {
    if (orderIntent === ATTACK) { const ch = contactAt(s.contacts, sx, sy, X, Y); if (ch) { pickContact(ch); return true; } }
    const n = node >= 0 ? node : nearestNodeAt(sx, sy, 44);
    if (n >= 0) { sheetCard(n); return true; }
    toast('No town or road junction there. Zoom in a little, then tap a town or a road junction.'); return true;
  }
  let hit = -1, hd = 30;
  for (let i = 0; i < s.count; i++) { const d = Math.hypot((at[i * 2] as number) - sx, (at[i * 2 + 1] as number) - sy); if (d < hd) { hd = d; hit = i; } }
  if (hit >= 0) { pickUnit(hit); return true; }
  { const ch = contactAt(s.contacts, sx, sy, X, Y); if (ch) { pickContact(ch); return true; } }
  { const bt = battleHit(sx, sy); if (bt) { selUnit = -1; selSet.clear(); selContact = -1; battleCard(bt.id); dirty = true; return true; } }
  if (orderIntent > 0 && node >= 0 && !xcMode && orderUnits().length) { sheetCard(node); return true; }
  if (xcMode && selUnit >= 0 && s.id.indexOf(selUnit) >= 0) { unitTap(sx, sy, node); return true; }
  const near = node >= 0 && placeTierOf(node) >= 0;
  // with one of your units selected, a tap sends it (an owned place still shows its card through the unit card's close button)
  if (selUnit >= 0 && s.id.indexOf(selUnit) >= 0 && (s.owner[s.id.indexOf(selUnit)] as number) === 0) { unitTap(sx, sy, node); return true; }
  if (near) { selUnit = -1; selNode = node; selEdge = -1; placeCard(node); dirty = true; return true; }
  return false;
}
// ---------- the test tool (⋯ menu, Test tool): scenarios, placing, switches ----------
let ttTab = 'place', ttSide: 0 | 1 = 0, ttArm = 'arm', ttQuery = '', ttCount = 1, ttGroup = false, ttEnemy = false;
const ttLedger: Placed[] = [];
interface TtPending { owner: 0 | 1; kind: number; n: number; order?: Spec['order']; group?: boolean; a: number; ax: number; ay: number; bx: number; by: number; known: Set<number>; tries: number }
const ttPending: TtPending[] = [];
const ttPointKind = (k: number): boolean => isAir(k) || isShip(k);
const ttWorld = (sx: number, sy: number): [number, number] => [(sx - W / 2) / cam.scale + cam.cx, cam.cy - (sy - H / 2) / cam.scale];
function setGod(on: boolean): void { god = on; post({ kind: 'viewer', nation: god ? -1 : 0 }); dirty = true; }
/** Each side holds the state of the first place it puts a unit in and the player gets starting money. */
function claimHome(node: number, owner: number): void {
  const st = g.nodeState[node] as number;
  if (st === NO_STATE || homeSet.has(owner)) return;
  homeSet.add(owner); post({ kind: 'command', command: { type: 'hold', owner, state: st, held: true } }); post({ kind: 'command', command: { type: 'funds', owner, value: START_FUNDS } });
  if (owner) { post({ kind: 'command', command: { type: 'nation', nation: 1, archetype: 1 } }); post({ kind: 'command', command: { type: 'peace', hours: 2 } }); ttEnemy = true; }
  toast(`${owner ? 'The enemy holds' : 'You hold'} ${g.header.states[st]} and its towns, with $${START_FUNDS.toLocaleString()}M to spend: ${owner ? 'it sees' : 'you see'} every unit there. Tap Intel to check, or to buy towns.`);
}
/** An enemy nation for scenarios, without giving it a state (so a scenario never takes land from you). */
function ensureEnemy(): void { if (ttEnemy || homeSet.has(1)) return; ttEnemy = true; post({ kind: 'command', command: { type: 'nation', nation: 1, archetype: 1 } }); post({ kind: 'command', command: { type: 'peace', hours: 2 } }); }
function ttSpawn(owner: 0 | 1, kind: number, n: number, node: number, x: number, y: number, point: boolean): void {
  if (kind === DEPOT_KIND) { if (node >= 0) post({ kind: 'command', command: { type: 'depot', owner, node } }); ttLedger.push({ owner, kind, n: 1, depot: true }); return; }
  for (let i = 0; i < n; i++) {
    if (point) post({ kind: 'command', command: { type: 'spawn', owner, x: x + (i % 5) * 500, y: y + Math.floor(i / 5) * 500, kind } });
    else post({ kind: 'command', command: { type: 'spawnAt', owner, node, kind } });
  }
  ttLedger.push({ owner, kind, n });
}
function placeAt(node: number): void {
  const kind = kindSel, n = kind === DEPOT_KIND ? 1 : ttCount;
  if (kind === DEPOT_KIND && snap && snap.depots.includes(node)) { depotCard(node); return; }
  if (ttSide === 0 || kind !== DEPOT_KIND) claimHome(node, ttSide);
  ttSpawn(ttSide, kind, n, node, g.nodeX[node] as number, g.nodeY[node] as number, ttPointKind(kind));
  if (ttGroup && ttSide === 0 && n >= 2 && isGround(kind) && !isAir(kind)) ttPending.push({ owner: 0, kind, n, group: true, a: node, ax: 0, ay: 0, bx: 0, by: 0, known: new Set(snap?.id ?? []), tries: 0 });
  toast(`${placeSummary(ttSide, kind, n)} placed. ${ttSide && !god ? 'Enemy units are hidden by fog: turn on Reveal all in the test tool to see them. ' : ''}Tap a unit, then a destination.`);
  ttRefresh(); dirty = true;
}
/** Air and ships go anywhere you tap; ground units need a place or junction. */
function placePoint(sx: number, sy: number): boolean {
  if (!unitMode || !ttPointKind(kindSel)) return false;
  const [x, y] = ttWorld(sx, sy);
  ttSpawn(ttSide, kindSel, ttCount, -1, x, y, true);
  toast(`${placeSummary(ttSide, kindSel, ttCount)} placed at that point. Ships appear on the nearest water.`);
  ttRefresh(); dirty = true; return true;
}
function ttUndo(all: boolean): void {
  const list = undoable(ttLedger);
  if (!list.length) { toast('Nothing placed with the tool yet.'); return; }
  for (let k = list.length - 1; k >= 0; k--) { const p = list[k] as Placed; post({ kind: 'command', command: { type: 'removeTest', owner: p.owner, kind: p.kind, n: p.n } }); ttLedger.splice(ttLedger.indexOf(p), 1); if (!all) break; }
  toast(all ? 'Removed everything the tool placed.' : 'Removed the last batch.'); ttRefresh(); dirty = true;
}
/** The place (or port) nearest the middle of the screen, and a junction 1.5 to 3.5 km from it for a second army. */
function ttAnchor(kinds: number[]): number {
  let best = -1, bd = Infinity;
  for (let i = 0; i < g.header.nodes; i++) { if (!kinds.includes(g.nodeKind[i] as number)) continue; const d = Math.hypot((g.nodeX[i] as number) - cam.cx, (g.nodeY[i] as number) - cam.cy); if (d < bd) { bd = d; best = i; } }
  return best;
}
function ttNear(a: number, lo: number, hi: number, want: number): number {
  let best = a, bd = Infinity; const ax = g.nodeX[a] as number, ay = g.nodeY[a] as number;
  for (let i = 0; i < g.header.nodes; i++) { const d = Math.hypot((g.nodeX[i] as number) - ax, (g.nodeY[i] as number) - ay); if (d < lo || d > hi) continue; if (Math.abs(d - want) < bd) { bd = Math.abs(d - want); best = i; } }
  return best;
}
function ttNearest(x: number, y: number): number {
  let best = -1, bd = Infinity;
  for (let i = 0; i < g.header.nodes; i++) { const d = Math.hypot((g.nodeX[i] as number) - x, (g.nodeY[i] as number) - y); if (d < bd) { bd = d; best = i; } }
  return best;
}
function runPreset(p: Preset): void {
  if (!snap) { toast('The simulation is still starting. Try again in a second.'); return; }
  const a = ttAnchor(p.anchor === 'port' ? [NODE_KIND.port] : [NODE_KIND.city, NODE_KIND.town]);
  if (a < 0) { toast(p.anchor === 'port' ? 'No port found. Pan the map to a coast first.' : 'No town found. Pan the map first.'); return; }
  const b = p.anchor === 'port' ? a : ((n1) => (n1 === a ? ttNear(a, 300, 12000, 2500) : n1))(ttNear(a, 1500, 3500, 2500)), at = (n: number): { node: number; x: number; y: number } => ({ node: n, x: g.nodeX[n] as number, y: g.nodeY[n] as number });
  if (p.reveal) setGod(true);
  const known = new Set(snap.id), steps = expand(p, at(a), at(b));
  if (steps.some((s) => s.owner === 0 && !s.point)) claimHome(a, 0);
  if (steps.some((s) => s.owner === 1)) ensureEnemy();
  let span = 12000;
  for (const s of steps) {
    const node = s.out && !s.point ? ttNearest(s.x, s.y) : s.node;
    ttSpawn(s.owner, s.kind, s.n, node, s.x, s.y, s.point);
    span = Math.max(span, Math.hypot(s.x - (g.nodeX[a] as number), s.y - (g.nodeY[a] as number)) * 2.4);
    if (s.order) ttPending.push({ owner: s.owner, kind: s.kind, n: s.n, order: s.order, a, ax: g.nodeX[a] as number, ay: g.nodeY[a] as number, bx: g.nodeX[b] as number, by: g.nodeY[b] as number, known, tries: 0 });
  }
  cam.cx = g.nodeX[a] as number; cam.cy = g.nodeY[a] as number; cam.scale = Math.max(coverScale, Math.min(W, H) / span); clampCam();
  toast(`${p.name}: ${p.note}`); ttRefresh(); dirty = true;
}
/** Orders and groups that need the new units' ids, which come with the next snapshots. */
function ttTick(s: Snapshot): void {
  if (!ttPending.length) return;
  for (let k = ttPending.length - 1; k >= 0; k--) {
    const p = ttPending[k] as TtPending; p.tries++;
    const ids: number[] = []; for (let i = 0; i < s.count; i++) if (s.owner[i] === p.owner && s.kind[i] === p.kind && !p.known.has(s.id[i] as number)) ids.push(s.id[i] as number);
    if (ids.length < p.n && p.tries < 40) continue;
    ttPending.splice(k, 1);
    for (const id of ids) {
      p.known.add(id);
      if (p.order === 'raid') post({ kind: 'command', command: { type: 'fly', unit: id, x: p.ax, y: p.ay, alt: 8000 } });
      else if (p.order === 'toA') post({ kind: 'command', command: { type: 'moveTo', unit: id, node: p.a } });
      else if (p.order === 'scout') post({ kind: 'command', command: { type: 'maneuver', unit: id, x: p.bx, y: p.by } });
    }
    if (p.group && ids.length >= 2) for (const units of companyChunks(ids)) post({ kind: 'command', command: { type: 'group', owner: 0, units, ech: 1 } });
  }
}
const ttGrid = (): string => unitsFor(ttArm, ttQuery).map((k) => `<button class="kchip${k === kindSel ? ' on' : ''}" data-tt="kind:${k}">${unitName(k)}</button>`).join('') || '<span class="k">No unit matches.</span>';
function ttRefresh(): void { if ($('card').querySelector('.ttbadge')) testCard(); }
function testCard(): void {
  const c = $('card'), top = c.scrollTop, chip = (on: boolean, d: string, label: string): string => `<button class="kchip${on ? ' on' : ''}" data-tt="${d}">${label}</button>`;
  const n = kindSel === DEPOT_KIND ? 1 : ttCount, placed = undoable(ttLedger).length;
  const sum = `<div class="k ttsum">Tap the map to place <b>${placeSummary(ttSide, kindSel, n)}</b>.${ttSide && !god ? ' Enemy units stay hidden until you turn on Reveal all.' : ''}</div>`;
  const tabs = `<div class="kchips ttabs">${[['place', 'Place'], ['scen', 'Scenarios'], ['sw', 'Switches']].map(([id, l]) => chip(ttTab === id, `tab:${id}`, l as string)).join('')}</div>`;
  const place = `<div class="ttsec">Side</div><div class="kchips">${chip(ttSide === 0, 'side:0', 'You')}${chip(ttSide === 1, 'side:1', 'Enemy')}</div>
<div class="ttsec">Unit</div><input id="ttq" type="search" inputmode="search" autocomplete="off" placeholder="Search units" value="${ttQuery.replace(/"/g, '')}" aria-label="Search units">
<div class="kchips" id="ttarms">${ARMS.map((a) => chip(!ttQuery && a.id === ttArm, `arm:${a.id}`, a.name)).join('')}</div><div class="kchips" id="ttgrid">${ttGrid()}</div>
<div class="ttsec">How many</div><div class="kchips">${COUNTS.map((k) => chip(ttCount === k, `n:${k}`, `${k}`)).join('')}${chip(ttGroup, 'group', 'Group into companies')}</div>`;
  const scen = `<div class="k">One tap sets up units near the middle of the screen and moves the map there. Reveal all turns on for scenarios with an enemy, so you can watch both sides.</div><div class="kchips">${PRESETS.map((p) => chip(false, `preset:${p.id}`, p.name)).join('')}</div>`;
  const sw = `<div class="ttsec">Fog and money</div><div class="kchips">${chip(god, 'god', god ? 'Reveal all: on' : 'Reveal all: off')}<button class="kchip" data-tt="money">+ $2,000M</button></div>
<div class="ttsec">Speed</div><div class="kchips">${[['1', '1:1'], ['4', '4:1'], ['15', '15:1'], ['60', '60:1'], ['240', '240:1'], ['0', 'Pause']].map(([r, l]) => chip(simRatio === Number(r), `speed:${r}`, l as string)).join('')}</div>
<div class="ttsec">Skip ahead</div><div class="kchips">${SKIP.map((s) => `<button class="kchip" data-tt="skip:${s.ticks}">${s.label}</button>`).join('')}</div>`;
  const body = `<h3><span class="ttbadge">TEST</span> Test tool</h3>${sum}${tabs}${ttTab === 'scen' ? scen : ttTab === 'sw' ? sw : place}
<div class="k">Test builds only: turn the test tool off in the ⋯ menu. It changes no game rules.</div>`;
  const acts = `<button class="blow" data-tt="undo"${placed ? '' : ' disabled'}>Undo last</button><button class="blow wd" data-tt="clear"${placed ? '' : ' disabled'}>Clear all${placed ? ` (${placed})` : ''}</button><button class="blow" data-tt="off">Turn off</button>`;
  showCard(body, -1, acts); c.scrollTop = top;
}
{
  const card = $('card');
  card.addEventListener('input', (e) => { const t = e.target as HTMLInputElement; if (t.id !== 'ttq') return; ttQuery = t.value; const gr = card.querySelector('#ttgrid'); if (gr) gr.innerHTML = ttGrid(); card.querySelectorAll('#ttarms .kchip').forEach((b) => b.classList.toggle('on', !ttQuery && (b as HTMLElement).dataset['tt'] === `arm:${ttArm}`)); });
  card.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tt]'); if (!b || !unitMode) return;
    const [k, v = ''] = (b.dataset['tt'] as string).split(':');
    if (k === 'tab') ttTab = v;
    else if (k === 'side') { ttSide = v === '1' ? 1 : 0; sideSel = ttSide; }
    else if (k === 'arm') { ttArm = v; ttQuery = ''; kindSel = (ARMS.find((a) => a.id === v)?.kinds[0]) ?? kindSel; }
    else if (k === 'kind') { kindSel = Number(v); ttArm = armOf(kindSel).id; }
    else if (k === 'n') ttCount = Number(v);
    else if (k === 'group') ttGroup = !ttGroup;
    else if (k === 'preset') { const p = PRESETS.find((x) => x.id === v); if (p) runPreset(p); }
    else if (k === 'god') setGod(!god);
    else if (k === 'money') { post({ kind: 'command', command: { type: 'funds', owner: 0, value: Math.round(snap?.funds ?? 0) + 2000 } }); toast('Added $2,000M to your treasury.'); }
    else if (k === 'speed') { const sb = speedMenu.querySelector<HTMLElement>(`button[data-r="${v}"]`); if (sb) setSpeed(sb); }
    else if (k === 'skip') { for (const t of skipChunks(Number(v))) post({ kind: 'advance', ticks: t }); toast(`Skipped ahead ${SKIP.find((s) => s.ticks === Number(v))?.label.slice(1) ?? ''} of game time.`); }
    else if (k === 'undo') { ttUndo(false); return; }
    else if (k === 'clear') { ttUndo(true); return; }
    else if (k === 'off') { $('units').click(); return; }
    testCard();
  });
}
function unitTap(sx: number, sy: number, node: number): void {
  if (airPick && airPickTap(sx, sy, node)) return;
  if (unitMode && intelMode && node >= 0 && placeTierOf(node) >= 0) { selNode = node; placeCard(node); dirty = true; return; }
  if (unitMode && intelMode && sg) { intelCard(sg.at((sx - W / 2) / cam.scale + cam.cx, cam.cy - (sy - H / 2) / cam.scale)); return; }
  const at = snap ? markerLayout(snap) : null;
  // the nearest marker within reach wins, so a tap in a crowd picks the one under the finger
  let hit = -1, hd = 30;
  if (snap && at) for (let i = 0; i < snap.count; i++) { const d = Math.hypot((at[i * 2] as number) - sx, (at[i * 2 + 1] as number) - sy); if (d < hd) { hd = d; hit = i; } }
  if (snap && hit >= 0) { pickUnit(hit); return; }
  if (snap) { const ch = contactAt(snap.contacts, sx, sy, X, Y); if (ch) { pickContact(ch); return; } }
  if (xcMode && selSet.size && snap) { const x = (sx - W / 2) / cam.scale + cam.cx, y = cam.cy - (sy - H / 2) / cam.scale; let n = 0; for (const id of pickedIds()) { const q = snap.id.indexOf(id); if (q >= 0 && canManeuver(snap.kind[q] as number)) { post({ kind: 'command', command: { type: 'maneuver', unit: id, x, y } }); n++; } } xcMode = false; toast(`${n} units head straight across country.`); multiCard(); dirty = true; return; }
  if (xcMode && selUnit >= 0 && snap && snap.id.indexOf(selUnit) >= 0) {
    // across country: straight to the tapped point at the speed the ground allows
    const x = (sx - W / 2) / cam.scale + cam.cx, y = cam.cy - (sy - H / 2) / cam.scale;
    post({ kind: 'command', command: { type: 'maneuver', unit: selUnit, x, y } }); xcMode = false;
    const i = snap.id.indexOf(selUnit); unitCard(i); dirty = true; return;
  }
  // a unit is selected and the tap missed every town: take the nearest road junction within reach, so an order never needs a pixel-perfect tap
  if (node < 0 && snap && snap.id.indexOf(selUnit) >= 0) { let bd = 44; for (let i = 0; i < g.header.nodes; i++) { const dx = X(g.nodeX[i] as number) - sx; if (dx > bd || dx < -bd) continue; const d = Math.hypot(dx, Y(g.nodeY[i] as number) - sy); if (d < bd) { bd = d; node = i; } } }
  if (node < 0) { if (!snap || snap.id.indexOf(selUnit) < 0) { if (!placePoint(sx, sy)) toast('Zoom in to place a ground unit on a junction, or tap a town.'); } else toast('Zoom in, or tap a town or junction.'); return; }
  if (selSet.size && snap && node >= 0 && snap.id.indexOf(selUnit) >= 0) { multiOrder(node); return; }
  const si = snap ? snap.id.indexOf(selUnit) : -1;
  if (selUnit >= 0 && snap && si >= 0) {
    const from = snap.node[si] as number, kind = snap.kind[si] as number;
    if (isShip(kind)) {
      post({ kind: 'command', command: { type: 'sail', unit: selUnit, x: g.nodeX[node] as number, y: g.nodeY[node] as number } });
      showCard(`<h3>${KINDS[kind]?.name} ordered</h3><span class="k">Ships sail only on water and go around coasts. A destination more than 20 km from the sea is refused. Tap a port to send it there.</span>`);
      dirty = true; return;
    }
    if (isAir(kind)) {
      const ground = g.nodeElev[node] as number, alt = kind === 6 || kind === 30 ? Math.min(4500, ground + 300) : kind === 13 ? Math.min(3000, ground + 150) : 8000, tx = g.nodeX[node] as number, ty = g.nodeY[node] as number, dist = Math.hypot(tx - (snap.pos[si * 2] as number), ty - (snap.pos[si * 2 + 1] as number)), kmh = (KINDS[kind] as { kmh: number }).kmh;
      post({ kind: 'command', command: { type: 'fly', unit: selUnit, x: tx, y: ty, alt } });
      showCard(`<h3>${KINDS[kind]?.name} on its way</h3><table>${row('Distance', `${(dist / 1000).toFixed(0)} km straight`)}${row('Flight time at 1:1', hmin(dist / (kmh / 3.6)))}${row('Altitude', `${alt} m`)}</table><span class="k">Aircraft fly straight over any terrain. A helicopter refuses to lift off or land above 2,800 m.</span>`);
      dirty = true; return;
    }
    if (workKind >= 0 && kind === 5) {
      const def = WORK_KINDS[workKind] as { name: string; cost: number }, st = g.nodeState[node] as number;
      if (!snap.held.includes(st)) toast('Field works go up only on land you hold.');
      else if (snap.funds < def.cost + DISPATCH_FEE) toast(`It costs $${def.cost + DISPATCH_FEE}M.`);
      else { post({ kind: 'command', command: { type: 'fieldwork', owner: snap.owner[si] as number, unit: selUnit, kind: workKind, node } }); toast(`${def.name}: the engineers are on their way and can be caught on the road.`); workKind = -1; unitCard(si); }
      dirty = true; return;
    }
    if (isGround(kind) && !isAir(kind) && orderUnits().length) { sheetCard(node); dirty = true; return; }
    post({ kind: 'command', command: { type: 'moveTo', unit: selUnit, node } });
    { const fm = topFormOf(snap, snap.id[si] as number); if (fm && fm.left > 0) { showCard(`<h3>Order kept</h3><span class="k">${formName(fm)} is regrouping, ${hm((fm.left * TICK_SECONDS) / 3600)} left. It leaves for ${placeName(node) || 'that spot'} the moment that is over. Press Stop to cancel.</span>`); dirty = true; return; } }
    const r = from >= 0 ? findRoute(g, adj, from, node, new Set([...snap.blown, ...snap.closed])) : null;
    if (!r) showCard('<h3>No route</h3><span class="k">There is no open road to that place: a bridge may be blown, a pass closed by snow, or the place is on an island. The unit waits where it is (red ! on its marker).</span>');
    else { const secs = r.edges.reduce((a, e) => a + (g.edgeLen[e] as number) / edgeSpeedMs(g as unknown as Nav, e, kind), 0); showCard(`<h3>${KINDS[kind]?.name} on its way</h3><table>${row('Distance', `${r.km.toFixed(0)} km`)}${row(kind === 2 ? 'Marching time at 1:1' : 'Drive time at 1:1', hmin(secs))}</table><span class="k">${kind === 2 ? 'On foot at about 5 km/h without rest; a truck or helicopter carries foot troops much faster (Board on the unit card). ' : ''}Climbs and road limits are included. Use the speed buttons to pass time.</span>`); }
    dirty = true; return;
  }
  if (!unitMode) return;
  placeAt(node);
}
$('units').addEventListener('click', () => {
  unitMode = !unitMode; $('units').classList.toggle('on', unitMode); $('ttchip').hidden = !unitMode;
  $('menu').hidden = true; $('menubtn').setAttribute('aria-expanded', 'false');
  if (unitMode) { routeMode = false; $('route').classList.remove('on'); startSim(); testCard(); }
  else { $('card').hidden = true; selUnit = -1; }
  dirty = true;
});
$('ttchip').addEventListener('click', () => testCard());
void resumeSession();
const speedMenu = $('speedmenu'), moreBtn = $('more');
const setSpeed = (b: HTMLElement): void => {
  simRatio = Number(b.dataset['r']); post({ kind: 'speed', ratio: simRatio });
  speedMenu.querySelectorAll('button[data-r]').forEach((x) => x.classList.toggle('on', x === b));
  moreBtn.textContent = simRatio === 0 ? '\u275a\u275a Paused' : `\u25b6 ${b.textContent}`;
  speedMenu.hidden = true; moreBtn.setAttribute('aria-expanded', 'false');
};
speedMenu.querySelectorAll<HTMLButtonElement>('button[data-r]').forEach((b) => b.addEventListener('click', () => setSpeed(b)));
/** Only one popover (speed, more, layers) is open at a time. */
const layersEl = $('layers'), layersBtn = $('layersbtn');
function closePops(except = ''): void {
  if (except !== 'speed') { speedMenu.hidden = true; moreBtn.setAttribute('aria-expanded', 'false'); }
  if (except !== 'menu') { $('menu').hidden = true; $('menubtn').setAttribute('aria-expanded', 'false'); }
  if (except !== 'layers') { layersEl.hidden = true; layersBtn.setAttribute('aria-expanded', 'false'); layersBtn.classList.remove('on'); }
}
document.getElementById('map')?.addEventListener('pointerdown', () => closePops());
moreBtn.addEventListener('click', () => { const open = speedMenu.hidden; closePops('speed'); speedMenu.hidden = !open; moreBtn.setAttribute('aria-expanded', String(open)); });
layersBtn.addEventListener('click', () => { const open = layersEl.hidden; closePops('layers'); layersEl.hidden = !open; layersBtn.setAttribute('aria-expanded', String(open)); layersBtn.classList.toggle('on', open); });
$('structs').addEventListener('click', () => { showStructs = !showStructs; $('structs').classList.toggle('on', showStructs); dirty = true; });
$('supply').addEventListener('click', () => { showSupply = !showSupply; $('supply').classList.toggle('on', showSupply); dirty = true; });
$('intel').addEventListener('click', () => { intelMode = !intelMode; $('intel').classList.toggle('on', intelMode); if (intelMode) showCard(budgetHtml() + missionsHtml() + neighboursHtml() + '<h3>Intel</h3><span class="k">In states you hold you see every enemy unit, as clearly as the locals\u2019 reputation of you allows: clear, hazy (rough) or grey (rumours). Rings show who holds each place (blue you, red the enemy). Tap a town to see its locals, price and Buy, or an area to see why and what would improve it. Tap Intel again to go back to orders.</span>', -1, taxBtn() + missionActs()); else $('card').hidden = true; });

// ---------- toolbar ----------
document.querySelectorAll<HTMLButtonElement>('#views button[data-v]').forEach((b) => b.addEventListener('click', () => { if (b.disabled) return; view = b.dataset['v'] as 'terrain' | 'sat' | 'dash'; document.querySelectorAll('#views button').forEach((x) => x.classList.toggle('on', x === b)); dirty = true; }));
$('route').addEventListener('click', () => { routeMode = !routeMode; $('route').classList.toggle('on', routeMode); routeFrom = -1; route = null; if (routeMode) showCard('<h3>Route</h3><span class="k">Tap two places to see the road distance and drive time.</span>'); else $('card').hidden = true; dirty = true; });
$('selall').addEventListener('click', selectAll);
$('fit').addEventListener('click', () => { fit(); dirty = true; });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { dirty = true; });
(window as unknown as { __map: unknown }).__map = { g, cam, get dirty() { return dirty; }, get snap() { return snap; }, get sg() { return sg; }, drawNow: () => { const t = performance.now(); draw(); return performance.now() - t; }, fit, clampCam };


// ---------- the Hub (Phase 6.2): Nations, Intel, Money, Build, Market ----------
let hubOpen = false, hubTab: HubTab = 'nations', hubNation = -1, hubPlace = -1, hubDepot = 0, hubHtmlLast = '', hubTouch = 0;
const hubUi = hubUi0();
const NEWS_KEY = 'frontline_news_seen';
let newsSeen = 0; try { newsSeen = Number(localStorage.getItem(NEWS_KEY)) || 0; } catch { /* storage blocked */ }
const hubCtx = (): HubCtx => ({ unitName: (i) => unitLabel(snap as Snapshot, i), formName, s: snap as Snapshot, states: stateNames(), placeName, tier: placeTierOf, hour: 600, depot: hubDepot, ui: hubUi, nodeXY: (n) => [g.nodeX[n] as number, g.nodeY[n] as number] });
function renderHub(force = false): void {
  if (!snap) return;
  const el = $('hub');
  if (!force && performance.now() - hubTouch < 700) return;
  const scr = HUB_SCREENS.find((s) => s.id === hubScreenOf(hubTab)) as (typeof HUB_SCREENS)[number];
  // News: remember what you had not seen when the tab opened (so it can say "new"), then count everything as seen
  if (snap.tick < newsSeen) newsSeen = 0; // a new game starts the clock over
  if (hubTab === 'news') { if (hubUi.newsMark < 0) hubUi.newsMark = newsSeen; if (snap.tick > newsSeen) { newsSeen = snap.tick; try { localStorage.setItem(NEWS_KEY, String(newsSeen)); } catch { /* storage blocked: it counts as new again next visit */ } } } else hubUi.newsMark = -1;
  const newsN = hubTab === 'news' ? 0 : unseen(newsRowsOf({ ...hubCtx(), ui: { ...hubUi, newsFilter: 0 } }), newsSeen);
  const tabs = scr.tabs.length < 2 ? '' : scr.tabs.map((k) => `<button role="tab" data-tab="${k}" aria-selected="${k === hubTab}" class="${k === hubTab ? 'on' : ''}">${hubTabName(k)}${k === 'news' && newsN ? ` \u00b7 ${newsN}` : ''}</button>`).join('');
  const body = hubHtml(hubCtx(), hubTab, hubNation, hubPlace), html = `<div class="hh"><b>${scr.name}</b></div>${tabs ? `<div class="tabs" role="tablist">${tabs}</div>` : ''}<div class="hb">${body}</div>`;
  if (html === hubHtmlLast && !force) return;
  const old = el.querySelector('.hb'), top = old ? old.scrollTop : 0, open = [...el.querySelectorAll('details')].map((d) => d.open);
  hubHtmlLast = html; el.innerHTML = html;
  const nb = el.querySelector('.hb'); if (nb) nb.scrollTop = top;
  el.querySelectorAll('details').forEach((d, i) => { d.open = open[i] ?? false; });
}
function openHub(tab?: HubTab): void {
  if (tab && tab !== hubTab) { hubTab = tab; hubNation = -1; }
  lastTab[hubScreenOf(hubTab)] = hubTab;
  hubOpen = true; $('hub').hidden = false; $('card').hidden = true; setDock(hubScreenOf(hubTab)); hubHtmlLast = ''; renderHub(true);
}
function closeHub(): void { hubOpen = false; $('hub').hidden = true; setDock('map'); }
/** The bottom dock: Map plus the four screens. Each screen remembers the sub-tab you were on. */
const lastTab: Record<HubScreen, HubTab> = { forces: 'forces', nations: 'nations', economy: 'money', intel: 'intel' };
function setDock(s: HubScreen | 'map'): void { document.querySelectorAll<HTMLElement>('#dock button').forEach((b) => { const on = b.dataset['screen'] === s; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }); }
document.querySelectorAll<HTMLElement>('#dock button').forEach((b) => b.addEventListener('click', () => {
  const s = b.dataset['screen'] as HubScreen | 'map'; closePops();
  if (s === 'map') { closeHub(); return; }
  if (hubOpen && hubScreenOf(hubTab) === s) { closeHub(); return; }
  openHub(lastTab[s]);
}));
$('hub').addEventListener('pointerdown', () => { hubTouch = performance.now(); });
$('hub').addEventListener('click', (e) => {
  if (!snap) return;
  const t = e.target as HTMLElement, send = (command: Command): void => post({ kind: 'command', command }), again = (): void => { setTimeout(() => renderHub(true), 450); };
  const tab = t.closest<HTMLElement>('[data-tab]'); if (tab) { hubTab = tab.dataset['tab'] as HubTab; lastTab[hubScreenOf(hubTab)] = hubTab; hubNation = -1; hubPlace = -1; hubUi.spyTarget = -1; hubUi.spyNode = -1; hubUi.rosterKind = -1; hubUi.trade = null; renderHub(true); return; }
  const dl = t.closest<HTMLElement>('[data-deal]');
  if (dl) { hubUi.deal = null; const f = (dl.dataset['deal'] as string).split(':'), n = Number(f[1]), k = Number(f[2]); send(f[0] === 't' ? { type: 'propose', owner: 0, to: n, kind: 4, terms: { pay: Number(f[2]), treaty: Number(f[3]), give: (f[4] ?? '').split(',').filter(Boolean).map(Number), take: (f[5] ?? '').split(',').filter(Boolean).map(Number) } } : f[0] === 'h' ? { type: 'askAlly', owner: 0, ally: n, target: Number((f[2] as string).split('-')[0]), mode: Number((f[2] as string).split('-')[1]), amount: Number((f[2] as string).split('-')[2]) } : f[0] === 'a' ? { type: 'aid', owner: 0, to: n, amount: k } : f[0] === 'u' ? { type: 'unite', owner: 0, nation: n, state: k } : f[0] === 'p' ? { type: 'propose', owner: 0, to: n, kind: k } : f[0] === 'r' ? { type: 'reply', owner: 0, from: n, kind: k, accept: f[3] === '1' } : { type: 'breakTreaty', owner: 0, with: n }); again(); return; }
  const ul = t.closest<HTMLElement>('[data-ult]'); if (ul) { const [from, pay] = (ul.dataset['ult'] as string).split(':').map(Number) as [number, number]; send({ type: 'answer', owner: 0, from, pay: !!pay }); again(); return; }
  const po = t.closest<HTMLElement>('[data-posture]'); if (po) { send({ type: 'alert', owner: 0, level: Number((po.dataset['posture'] as string).split(':')[1]) }); again(); return; }
  const h = t.closest<HTMLElement>('[data-h]'); if (!h) return;
  const [kind, a, b] = (h.dataset['h'] as string).split(':') as [string, string | undefined, string | undefined];
  if (kind === 'close') closeHub();
  else if (kind === 'chron') chronicleOut(a === 'save');
  else if (kind === 'pol') { const [sc, id, f] = (a as string).split('.').map(Number) as [number, number, number]; send({ type: 'policy', owner: 0, scope: sc, id, field: f, value: Number(b) }); again(); }
  else if (kind === 'divsel') { const d = snap.divs.find((x) => x.id === Number(a)); if (d) { closeHub(); selectIds(d.units, `in ${d.name}`); } }
  else if (kind === 'divname') { const d = snap.divs.find((x) => x.id === Number(a)); const nm = d ? window.prompt('Name this division (empty for the automatic name)', d.custom ? d.name : '') : null; if (d && nm !== null) { send({ type: 'divName', owner: 0, div: d.id, name: nm }); again(); } }
  else if (kind === 'divmove') { if (hubUi.orgPick >= 0) { const q = snap.id.indexOf(hubUi.orgPick); hubUi.orgUndo = q >= 0 ? { unit: hubUi.orgPick, prev: snap.unitDiv[q] as number, tick: snap.tick } : null; send({ type: 'divMove', owner: 0, units: [hubUi.orgPick], div: Number(a) }); hubUi.orgPick = -1; hubUi.orgMore = []; again(); } }
  else if (kind === 'tidy') { send({ type: 'tidy', owner: 0, node: Number(a) }); toast('Tidying up: companies regroup for 30 minutes, battalions for 90.'); again(); }
  else if (kind === 'linkpick') { const id = Number(a); hubUi.linkPick = hubUi.linkPick.includes(id) ? hubUi.linkPick.filter((x) => x !== id) : [...hubUi.linkPick, id]; again(); }
  else if (kind === 'linkclear') { hubUi.linkPick = []; again(); }
  else if (kind === 'orgview') { hubUi.orgView = a as 'groups' | 'units' | 'divs'; renderHub(true); }
  else if (kind === 'orgopen') { hubUi.orgOpen = Number(a); renderHub(true); }
  else if (kind === 'linkdo') { const fs = hubUi.linkPick.map((id) => snap!.forms.find((f) => f.id === id)).filter((f): f is Form => !!f), units = fs.flatMap((f) => f.units), meet = fs[0]?.at ?? -1, far = Number(a) === 2 && meet >= 0 ? fs.filter((f) => f.at !== meet) : []; hubUi.linkPick = []; if (far.length) { for (const f of far) send({ type: 'intent', owner: 0, units: f.units, intent: MOVE, node: meet }); gather = { ids: units, ech: 2, node: meet }; toast(`${far.length === 1 ? formName(far[0] as Form) + ' walks' : far.length + ' companies walk'} to ${spotName(meet)}. The battalion forms when they arrive.`); again(); return; } send({ type: 'group', owner: 0, units, ech: Number(a) }); toast(`Linking ${fs.length} groups into a ${ECH_NAMES[Number(a)]?.toLowerCase()}. If it is refused, the reason shows in the orders list.`); again(); }
  else if (kind === 'orgundo') { const u = hubUi.orgUndo; if (u && snap.tick - u.tick <= 100 && u.prev >= 0) { send({ type: 'divMove', owner: 0, units: [u.unit], div: u.prev }); toast('Division move undone.'); } hubUi.orgUndo = null; again(); }
  else if (kind === 'orgmulti') { hubUi.orgMulti = !hubUi.orgMulti; renderHub(true); }
  else if (kind === 'orgswap') { const two = [hubUi.orgPick, ...hubUi.orgMore.filter((u) => u !== hubUi.orgPick)]; if (two.length === 2) { send({ type: 'swap', owner: 0, a: two[0] as number, b: two[1] as number }); toast('Swapped. Both companies regroup for 30 minutes.'); hubUi.orgPick = -1; hubUi.orgMore = []; again(); } }
  else if (kind === 'orgbring') {
    const ids = [hubUi.orgPick, ...hubUi.orgMore.filter((u) => u !== hubUi.orgPick)].filter((u) => u >= 0 && snap!.id.indexOf(u) >= 0), node = Number(a); let n = 0;
    for (const id of ids) { const q = snap!.id.indexOf(id); if (snap!.node[q] === node) continue; send({ type: 'moveTo', unit: id, node }); n++; }
    gather = { ids, ech: 1, node }; toast(`${n} unit${n === 1 ? '' : 's'} head for ${placeName(node) || 'the place'}. They join up as a company on arrival.`); hubUi.orgPick = -1; hubUi.orgMore = []; again();
  }
  else if (kind === 'orgpick') { const id = Number(a); if (hubUi.orgPick >= 0 && id >= 0 && id !== hubUi.orgPick) hubUi.orgMore = hubUi.orgMore.includes(id) ? hubUi.orgMore.filter((u) => u !== id) : [...hubUi.orgMore, id]; else if (id >= 0 && id === hubUi.orgPick) { const nx = hubUi.orgMore[0]; hubUi.orgPick = nx ?? -1; hubUi.orgMore = hubUi.orgMore.slice(1); } else { hubUi.orgPick = id; if (id < 0) { hubUi.orgMore = []; hubUi.orgMulti = false; } } renderHub(true); }
  else if (kind === 'orgout') { if (hubUi.orgPick >= 0) { send({ type: 'assign', owner: 0, unit: hubUi.orgPick, to: -1 }); hubUi.orgPick = -1; again(); } }
  else if (kind === 'orgto') { if (hubUi.orgPick >= 0) { joinCompany(hubUi.orgPick, Number(a), true); hubUi.orgPick = -1; again(); } }
  else if (kind === 'nation') { hubNation = Number(a); hubUi.deal = null; hubUi.war = -1; renderHub(true); }
  else if (kind === 'dealopen') { hubUi.deal = { nation: Number(a), pick: '' }; renderHub(true); }
  else if (kind === 'dealclose') { hubUi.deal = null; renderHub(true); }
  else if (kind === 'waropen') { hubUi.war = Number(a); hubUi.deal = null; renderHub(true); }
  else if (kind === 'warclose') { hubUi.war = -1; renderHub(true); }
  else if (kind === 'wardo') { hubUi.war = -1; send({ type: 'declare', owner: 0, on: Number(a) }); toast(`War declared on ${hubNationName(snap, Number(a), stateNames())}. Your units can now Attack and Occupy.`); again(); }
  else if (kind === 'dealterm' && hubUi.deal) {
    const tm = hubUi.deal.terms ?? (hubUi.deal.terms = { pay: 0, treaty: 0, give: [], take: [] }), v = Number(b);
    if (a === 'pay') tm.pay = v; else if (a === 'treaty') tm.treaty = v;
    else if (a === 'give' || a === 'take') { const l = tm[a]; const i = l.indexOf(v); if (i >= 0) l.splice(i, 1); else if (l.length < 3) l.push(v); }
    renderHub(true);
  }
  else if (kind === 'dealpick' && hubUi.deal) { hubUi.deal.pick = b === undefined ? (a as string) : a + ':' + b; renderHub(true); }
  else if (kind === 'back') { hubUi.deal = null; hubNation = -1; hubPlace = -1; renderHub(true); }
  else if (kind === 'tax') { const r = TAX_RATES[Number(a)]; if (r !== undefined) { send({ type: 'taxRate', owner: 0, rate: r }); again(); } }
  else if (kind === 'research') { send({ type: 'research', owner: 0, tech: Number(a) }); again(); }
  else if (kind === 'skip') { send({ type: 'skipMission', owner: 0, index: Number(a) }); again(); }
  else if (kind === 'trade') { const d = snap.depots[Math.min(hubDepot, snap.depots.length - 1)]; if (d !== undefined) { send({ type: 'trade', owner: 0, node: d, res: Number(a), qty: Number(b) }); hubUi.trade = null; toast(Number(b) > 0 ? 'Bought.' : 'Sold.'); again(); } }
  else if (kind === 'tradeopen') { hubUi.trade = { res: Number(a), qty: 100, sell: b === '1' }; renderHub(true); }
  else if (kind === 'tradeclose') { hubUi.trade = null; renderHub(true); }
  else if (kind === 'tradeside' && hubUi.trade) { hubUi.trade.sell = a === '1'; renderHub(true); }
  else if (kind === 'tradeqty' && hubUi.trade) { hubUi.trade.qty = Number(a); renderHub(true); }
  else if (kind === 'depot') { hubDepot = Number(a); renderHub(true); }
  else if (kind === 'placev') { hubPlace = Number(a); renderHub(true); }
  else if (kind === 'struct') { send({ type: 'build', owner: 0, node: Number(a), structure: Number(b) }); again(); }
  else if (kind === 'card') { const n = Number(a); cam.cx = g.nodeX[n] as number; cam.cy = g.nodeY[n] as number; cam.scale = Math.max(cam.scale, coverScale * 12); clampCam(); selNode = n; closeHub(); placeCard(n); dirty = true; }
  else if (kind === 'nfilter') { hubUi.newsFilter = Number(a); renderHub(true); }
  else if (kind === 'look') { cam.cx = Number(a); cam.cy = Number(b); cam.scale = Math.max(cam.scale, coverScale * 12); clampCam(); closeHub(); dirty = true; }
  else if (kind === 'spytarget') { hubUi.spyTarget = Number(a); hubUi.spyNode = -1; renderHub(true); }
  else if (kind === 'spynode') { hubUi.spyNode = Number(a); renderHub(true); }
  else if (kind === 'spymodepick') { hubUi.spyMode = Number(a); renderHub(true); }
  else if (kind === 'spycancel') { hubUi.spyTarget = -1; hubUi.spyNode = -1; renderHub(true); }
  else if (kind === 'spyplant') { renderHub(true); const el = $('hub').querySelector('.cats'); el?.scrollIntoView({ block: 'center' }); }
  else if (kind === 'spygo') { if (hubUi.spyTarget >= 0 && hubUi.spyNode >= 0) { send({ type: 'agent', owner: 0, target: hubUi.spyTarget, node: hubUi.spyNode, mode: MODES[hubUi.spyMode] as Mode, cover: AGENT_COVER }); hubUi.spyTarget = -1; hubUi.spyNode = -1; again(); toast('Agent planted. It starts working at once.'); } }
  else if (kind === 'spyout') { send({ type: 'recall', agent: Number(a) }); again(); }
  else if (kind === 'fsub') { hubUi.forcesSub = a as 'roster' | 'armies'; hubUi.rosterKind = -1; renderHub(true); }
  else if (kind === 'rcat') { hubUi.rosterCat = Number(a); hubUi.rosterKind = -1; renderHub(true); }
  else if (kind === 'rkind') { hubUi.rosterKind = Number(a); renderHub(true); }
  else if (kind === 'rback') { hubUi.rosterKind = -1; renderHub(true); }
  else if (kind === 'battle') { location.href = `./battle.html?x=${a}&y=${b}&k=${(h.dataset['h'] as string).split(':')[3] ?? -1}`; }
  else if (kind === 'place') { const n = Number(a); cam.cx = g.nodeX[n] as number; cam.cy = g.nodeY[n] as number; cam.scale = Math.max(cam.scale, coverScale * 12); clampCam(); selNode = n; closeHub(); placeCard(n); dirty = true; }
});
$('hub').addEventListener('change', (e) => {
  const t = e.target as HTMLSelectElement, id = t.dataset['spymode'];
  if (id !== undefined) { post({ kind: 'command', command: { type: 'agentmode', agent: Number(id), mode: MODES[Number(t.value)] as Mode } }); setTimeout(() => renderHub(true), 450); }
});
// ---------- toolbar: Inbox and the tools menu ----------
$('inbox').addEventListener('click', () => { if (!$('card').hidden && $('card').querySelector('.note, h3')?.textContent === 'Inbox') { $('card').hidden = true; return; } inboxCard(); });
// ---------- Away mode (design 4, 7.3): your game is kept, the world runs on while you are gone, alerts reach you as far as a web page can ----------
let awaySet: AwaySettings = loadAway(), sessions: Saves | null = null, resumeDone = false, resumedCapped = false;
const SLOT = 'map-session';
const awayNation = (n: number): string => (snap ? nationName(snap, n) : `Nation ${n}`);
const scheduler = new PageScheduler((text) => { toast(text); notifyOs(text); });
/** A system notification while this page is in the background (permission needed). With the app fully closed this cannot run: see ANDROID_NOTE. */
function notifyOs(text: string): void {
  try {
    if (!awaySet.alerts || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const show = (r?: ServiceWorkerRegistration): unknown => (r ? r.showNotification('Frontline USA', { body: text, tag: text }) : new Notification('Frontline USA', { body: text, tag: text }));
    void (navigator.serviceWorker?.getRegistration().then(show) ?? Promise.resolve(show())).catch(() => undefined);
  } catch { /* notifications blocked: the inbox still has it */ }
}
async function persistSession(data: Uint8Array): Promise<void> { if (!resumeDone) return; try { sessions ??= await Saves.open('map'); await sessions.save(SLOT, data, snap?.day ?? 0); } catch { /* storage blocked or full: the game keeps running, it just cannot be resumed */ } }
/** Open the saved game of this device, if any, run the time that passed while the app was closed (within the cap) and show the briefing. */
/** Remember where the camera was and the speed, so a resumed game opens on the same view at the same speed. */
const VIEW_KEY = 'frontline_view';
function saveView(): void { try { localStorage.setItem(VIEW_KEY, JSON.stringify({ cx: cam.cx, cy: cam.cy, z: cam.scale / coverScale, r: simRatio })); } catch { /* storage blocked: the next visit opens on the default view */ } }
function restoreView(): void {
  try {
    const o = JSON.parse(localStorage.getItem(VIEW_KEY) ?? 'null') as { cx: number; cy: number; z: number; r: number } | null;
    if (!o || ![o.cx, o.cy, o.z, o.r].every(Number.isFinite)) return;
    cam.cx = o.cx; cam.cy = o.cy; cam.scale = Math.max(coverScale * 0.5, o.z * coverScale); clampCam(); dirty = true;
    const b = document.querySelector<HTMLElement>(`#speedmenu button[data-r="${o.r}"]`); if (b) setSpeed(b);
  } catch { /* unreadable: keep the default view */ }
}
async function resumeSession(): Promise<void> {
  let saved: Uint8Array | undefined, ticks = 0;
  try {
    sessions = await Saves.open('map'); const row = await sessions.get(SLOT);
    if (row) {
      const d = decodeSave(row.data), why = saveWhy(d);
      if (!why) {
        saved = row.data; const gone = Date.now() - row.savedAt; ticks = awayTicks(gone, awaySet.capHours, awaySet.live); resumedCapped = awaySet.live && gone / 3600000 > awaySet.capHours;
        toast(`Welcome back. Your game from ${gone < 90000 ? 'a moment' : gone < 5400000 ? `${Math.round(gone / 60000)} minutes` : `${(gone / 3600000).toFixed(1)} hours`} ago is open${ticks > 0 ? `; catching up ${(ticks / 600).toFixed(1)} game hours on your standing orders…` : awaySet.live ? '.' : ': the clock was paused while you were away.'}`);
      }
    }
  } catch { /* no saved game, or storage blocked: start fresh */ }
  resumeDone = true;
  if (!saved && !SANDBOX) { openStart(false); return; }
  if (saved) restoreView();
  startSim(saved, ticks);
}
function onCaughtUp(m: Extract<FromWorker, { kind: 'caughtUp' }>): void {
  for (const a of m.items) { const x = a.node >= 0 ? (g.nodeX[a.node] as number) : undefined, y = a.node >= 0 ? (g.nodeY[a.node] as number) : undefined; inbox.add(m.seconds, a.kind === 'assault' ? 'assault' : a.kind === 'contact' ? 'contact' : a.kind === 'lost' ? 'capital' : 'info', alertText(a, placeName, awayNation), x, y); }
  renderInboxBadge();
  showCard(briefingHtml({ ...m, summary: awaySummary(m.feed, placeName) }, placeName, awayNation, resumedCapped), -1, '');
}
function onAlerts(m: Extract<FromWorker, { kind: 'alerts' }>): void {
  const due = dueTimes(Date.now(), m.from, m.items, (a) => alertText(a, placeName, awayNation));
  try { localStorage.setItem('frontline_away_alerts', JSON.stringify({ at: Date.now(), from: m.from, due: due.map((d) => ({ atMs: d.atMs, text: d.text })) })); } catch { /* storage blocked */ }
  if (document.hidden && awaySet.alerts) scheduler.schedule(due);
}
setInterval(() => { if (resumeDone && sim && snap && !document.hidden) { saveView(); post({ kind: 'save' }); } }, 20000);
document.addEventListener('visibilitychange', () => {
  if (!sim || !resumeDone) return;
  if (document.hidden) { saveView(); post({ kind: 'save' }); if (awaySet.live && awaySet.alerts) post({ kind: 'lookahead', ticks: awaySet.capHours * 600 }); if (!awaySet.live) post({ kind: 'speed', ratio: 0 }); }
  else { scheduler.cancel(); if (!awaySet.live) post({ kind: 'speed', ratio: simRatio }); }
});
window.addEventListener('pagehide', () => { if (sim && resumeDone) { saveView(); post({ kind: 'save' }); } });
/** The Away mode card: clock when closed, the cap, whether attacks may land while you are away, phone alerts. */
function awayCard(): void {
  const on = (b: boolean): string => (b ? ' on' : ''), a = awaySet, atk = !!snap?.attacksAway;
  const caps = AWAY_CAPS_H.map((h) => `<button class="blow${on(a.capHours === h)}" data-away="cap:${h}">${h} h</button>`).join(' ');
  showCard(`<h3>Away mode</h3><table><tr><td>Clock when closed</td><td>${a.live ? 'Live: the world runs on' : 'Paused until you return'}</td></tr><tr><td>Runs up to</td><td>${a.capHours} game hours</td></tr><tr><td>Attacks while away</td><td>${atk ? 'On: an AI may start a war on you' : 'Off: they build up and warn, but hold fire until you return'}</td></tr><tr><td>Phone alerts</td><td>${a.alerts ? (typeof Notification !== 'undefined' && Notification.permission === 'granted' ? 'On' : 'On, but the browser has not allowed notifications') : 'Off'}</td></tr>${snap && snap.heldFire ? `<tr><td>Attacks held back so far</td><td>${snap.heldFire}</td></tr>` : ''}</table><span class="k">Your game is kept on this device. While you are away your units follow their standing orders and your nation never starts a fight. You get a briefing when you return.</span><details class="more"><summary>Alerts with the app closed</summary><span class="k">${ANDROID_NOTE}</span></details>`, -1,
    `<button class="blow${on(a.live)}" data-away="live:1">Live</button> <button class="blow${on(!a.live)}" data-away="live:0">Paused when closed</button> <span class="k">Up to</span> ${caps} <button class="blow${on(atk)}" data-away="attacks">Attacks while away: ${atk ? 'On' : 'Off'}</button> <button class="blow${on(a.alerts)}" data-away="alerts">Phone alerts: ${a.alerts ? 'On' : 'Off'}</button> <button class="blow" data-away="fresh" title="Delete the saved game on this device and start over">Start a new game</button>`);
}
function awayAct(k: string, v: string | undefined): void {
  if (k === 'live') awaySet = { ...awaySet, live: v === '1' };
  else if (k === 'cap') awaySet = { ...awaySet, capHours: Number(v) };
  else if (k === 'attacks') { post({ kind: 'command', command: { type: 'awayRule', attacks: !snap?.attacksAway } }); setTimeout(awayCard, 400); return; }
  else if (k === 'alerts') {
    awaySet = { ...awaySet, alerts: !awaySet.alerts };
    if (awaySet.alerts && typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission().then(() => awayCard()).catch(() => undefined);
    else if (awaySet.alerts && typeof Notification === 'undefined') toast('This browser cannot show notifications; the inbox still collects alerts.');
  } else if (k === 'fresh') {
    if (!window.confirm('Delete your saved game on this device and start a new one?')) return;
    resumeDone = false; void (sessions ? sessions.remove(SLOT) : Promise.resolve()).finally(() => location.reload()); return;
  }
  saveAway(awaySet); awayCard();
}
$('away').addEventListener('click', () => { awayCard(); });
const menuEl = $('menu'), menuBtn = $('menubtn');
menuBtn.addEventListener('click', () => { const open = menuEl.hidden; closePops('menu'); menuEl.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open)); });
menuEl.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) { menuEl.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); } });
$('autoslow').classList.toggle('on', autoSlow);
$('autoslow').addEventListener('click', () => { autoSlow = !autoSlow; $('autoslow').classList.toggle('on', autoSlow); try { localStorage.setItem('frontline_autoslow', autoSlow ? '1' : '0'); } catch { /* storage blocked */ } toast(autoSlow ? 'Auto-slow on: time drops to 15:1 for a new contact, 4:1 for a fight, 1:1 for an assault or a lost capital.' : 'Auto-slow off: time keeps the speed you set.'); });

// ---------- start flow, hints and the Chronicle (Phase 6.3) ----------
const SANDBOX = new URLSearchParams(location.search).has('sandbox');
const FIRST_KEY = 'frontline_played', PENDING_KEY = 'frontline_pending_start', HINTS_KEY = 'frontline_hints_v1';
const safeGet = (k: string, store: Storage = localStorage): string | null => { try { return store.getItem(k); } catch { return null; } };
const safeSet = (k: string, v: string | null, store: Storage = localStorage): void => { try { if (v === null) store.removeItem(k); else store.setItem(k, v); } catch { /* storage blocked: the choice is just not remembered */ } };
let choice: StartChoice = defaultChoice(!safeGet(FIRST_KEY)), startProfiles: StateProfile[] = [], startAdj: number[][] = [];
const startEl = $('start');
/** Open the start sheet. With a game already running, Begin replaces it (after a confirmation) and Continue just closes the sheet. */
function openStart(saved: boolean): void {
  if (!startProfiles.length) { startProfiles = profiles(g, stateName); startAdj = adjacency(g).adj; }
  const pend = safeGet(PENDING_KEY, sessionStorage);
  if (pend && !saved) { safeSet(PENDING_KEY, null, sessionStorage); try { beginGame(JSON.parse(pend) as StartChoice); return; } catch { /* a stale choice: show the sheet */ } }
  choice = { ...choice, step: 1 }; startEl.hidden = false; renderStart(saved);
}
function renderStart(saved: boolean): void {
  const old = startEl.querySelector('.sb'), top = old ? old.scrollTop : 0;
  startEl.innerHTML = startHtml(choice, startProfiles, saved); startEl.dataset['saved'] = saved ? '1' : '';
  const nb = startEl.querySelector('.sb'); if (nb) nb.scrollTop = top;
}
function beginGame(c: StartChoice): void {
  const running = !!snap?.scn || !!snap?.held.length;
  if (running) {
    if (!window.confirm('Start a new game? Your current game on this device is deleted.')) return;
    safeSet(PENDING_KEY, JSON.stringify(c), sessionStorage); resumeDone = false;
    void (sessions ? sessions.remove(SLOT) : Promise.resolve()).finally(() => location.reload()); return;
  }
  safeSet(FIRST_KEY, '1'); safeSet(HINTS_KEY, JSON.stringify(initialHints()));
  hintState = initialHints(); clicked.clear();
  const seed = (Math.floor(Math.random() * 2147483000) + 1) | 0;
  startSim(undefined, 0, seed); homeSet.add(0);
  post({ kind: 'command', command: { type: 'scenario', ...toCfg(c, g.header.states.length, startAdj.length ? startAdj : adjacency(g).adj, START_FUNDS) } });
  post({ kind: 'advance', ticks: 1 }); // apply the setup at once instead of waiting a tick (6 s at 1:1)
  startEl.hidden = true; startEl.innerHTML = '';
  const slow = document.querySelector<HTMLElement>('#speedmenu button[data-r="1"]'); if (slow) setSpeed(slow);
  const ch = CHAPTERS[c.chapter], md = GAME_MODES[c.mode], home = stateName(c.state);
  toast(`You hold ${home} with $${START_FUNDS.toLocaleString()}M. ${c.peaceDays} days of opening peace.`);
  setTimeout(() => {
    const cap = snap?.industry.find((x) => x.cap === 1)?.node;
    if (cap !== undefined) { cam.cx = g.nodeX[cap] as number; cam.cy = g.nodeY[cap] as number; cam.scale = Math.max(cam.scale, coverScale * 12); clampCam(); dirty = true; }
    showCard(`<h3>${ch ? ch.name : 'Sandbox'}</h3><span class="k">${ch ? ch.briefing : 'No story and no goal: play your own way.'}</span><br><span class="k"><b>${md?.name ?? ''}</b>: ${c.peaceDays} days of opening peace. ${ch ? `Goal: ${ch.goal.name}.` : ''} Open Hub, Story any time.</span>`);
  }, 900);
}
startEl.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-start]'); if (!b) return;
  const [k, v] = (b.dataset['start'] as string).split(':') as [string, string | undefined], saved = !!startEl.dataset['saved'], n = Number(v);
  if (k === 'pick') choice = { ...choice, state: n };
  else if (k === 'random') choice = { ...choice, state: Math.floor(Math.random() * g.header.states.length) };
  else if (k === 'next') { if (choice.state < 0) return; choice = { ...choice, step: 2 }; }
  else if (k === 'back') choice = { ...choice, step: 1 };
  else if (k === 'chapter') choice = { ...choice, chapter: n };
  else if (k === 'mode') choice = pickMode(choice, n);
  else if (k === 'peace') { const i = PEACE_STEPS.indexOf(choice.peaceDays), j = Math.max(0, Math.min(PEACE_STEPS.length - 1, (i < 0 ? 1 : i) + (v === '+' ? 1 : -1))); choice = { ...choice, peaceDays: PEACE_STEPS[j] as number, adjust: true }; }
  else if (k === 'aggr') { const L = [0.75, 1, 1.5], i = L.indexOf(choice.aggr), j = Math.max(0, Math.min(2, (i < 0 ? 1 : i) + (v === '+' ? 1 : -1))); choice = { ...choice, aggr: L[j] as number, adjust: true }; }
  else if (k === 'prov') choice = { ...choice, provoked: v === '1', adjust: true };
  else if (k === 'away') choice = { ...choice, away: v === '1', adjust: true };
  else if (k === 'begin') { if (choice.state >= 0) beginGame(choice); return; }
  else if (k === 'continue') { startEl.hidden = true; return; }
  else if (k === 'skip') { startEl.hidden = true; startEl.innerHTML = ''; startSim(); safeSet(FIRST_KEY, '1'); toast('Sandbox: tap HQ to pick a home state, or use Test tool in the ⋯ menu.'); return; }
  renderStart(saved);
});
$('newgame').addEventListener('click', () => { openStart(true); });
/** Copy the Chronicle as text (or save it as a file when copying is not possible). */
function chronicleOut(asFile: boolean): void {
  const v = snap?.scn; if (!v || !snap) return;
  const s = snap, text = chronicleText(v, (n) => nationName(s, n), (i) => stateName(i), placeName);
  const save = (): void => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = 'frontline-chronicle.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  if (asFile || !navigator.clipboard) { save(); return; }
  navigator.clipboard.writeText(text).then(() => toast('Chronicle copied as text.'), save);
}
// hints: Guided start walks you through, Standard has one-tap help
let hintState: HintState = (() => { try { return { ...initialHints(), ...(JSON.parse(safeGet(HINTS_KEY) ?? '{}') as Partial<HintState>) }; } catch { return initialHints(); } })();
const clicked = new Set<string>();
document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement | null; if (!t?.closest) return;
  const r = t.closest<HTMLElement>('[data-r]'), tab = t.closest<HTMLElement>('[data-tab]'), id = t.closest<HTMLElement>('button[id]'), scr = t.closest<HTMLElement>('[data-screen]');
  if (r?.dataset['r']) clicked.add('speed:' + r.dataset['r']); if (tab?.dataset['tab']) clicked.add('tab:' + tab.dataset['tab']); if (id) clicked.add(id.id); if (scr?.dataset['screen']) clicked.add('screen:' + scr.dataset['screen']);
  // every data-* attribute on the tapped control and its parents: the tutorial notices "d:struct", "d:h=tax" and so on
  for (let el: HTMLElement | null = t, n = 0; el && n < 4; el = el.parentElement, n++) for (const k of Object.keys(el.dataset)) { if (k === 'hint' || k === 'hintswitch' || k === 'tut') continue; clicked.add('d:' + k); const v = el.dataset[k]; if (v && k === 'h') clicked.add('d:h=' + v); if (v && k === 'deal') clicked.add('d:deal=' + v.split(':')[0]); }
}, true);
const saveHints = (): void => safeSet(HINTS_KEY, JSON.stringify(hintState));
const tutorialOn = (s: Snapshot): boolean => !!s.scn && (s.scn.hints === 2 || !!hintState.on) && !hintState.off;
function hintTick(): void {
  const s = snap, el = $('hint'); if (!s || !tutorialOn(s)) { el.hidden = true; return; }
  const ctx = { s, clicked, homeName: s.scn ? stateName(s.scn.home) : 'your state', coachName: s.scn && s.scn.coach >= 0 ? nationName(s, s.scn.coach) : 'A neighbour' };
  const next = advanceHints(hintState, ctx);
  if (next !== hintState) { hintState = next; saveHints(); }
  const h = GUIDED_HINTS[hintState.i];
  if (!h) { el.hidden = true; return; }
  const m = hintState.marks?.[h.id], last = hintState.i === GUIDED_HINTS.length - 1;
  const html = `<b>${h.title}</b> <span class="k">${DAY_TITLES[h.day]?.split(':')[0] ?? ''} · step ${hintState.i + 1} of ${GUIDED_HINTS.length}</span><p>${h.body(ctx)}</p>`
    + `<details class="more"><summary>Design and test</summary><p class="k"><b>Why:</b> ${h.intent}</p><p class="k"><b>Should happen:</b> ${h.expect}</p><div class="row"><button data-hint="ok" class="${m === 'ok' ? 'on' : ''}">✓ Works</button><button data-hint="bad" class="${m === 'bad' ? 'on' : ''}">✗ Problem</button></div></details>`
    + `<div class="row">${h.done ? '' : `<button data-hint="next">${last ? 'Done' : 'Next'}</button>`}${h.id === 'week' ? '<button data-hint="day">Skip a day</button>' : ''}<button data-hint="skip">Skip step</button><button data-hint="steps">All steps</button><button data-hint="off">Hide</button></div>`;
  if (el.dataset['h'] !== html) { el.dataset['h'] = html; const open = el.querySelector('details')?.open; el.innerHTML = html; if (open) { const d = el.querySelector('details'); if (d) d.open = true; } }
  el.hidden = false;
}
function tutorialSheet(): void {
  const rows = tutorialRows(hintState); let day = 0, out = '';
  for (const r of rows) { if (r.day !== day) { day = r.day; out += `<h4>${DAY_TITLES[day] ?? ''}</h4>`; } out += `<button class="blow${r.state === 'now' ? ' on' : ''}" data-tut="go:${r.id}">${r.state === 'done' ? '✓ ' : r.state === 'now' ? '▶ ' : ''}${r.title}${r.mark === 'ok' ? ' · works' : r.mark === 'bad' ? ' · problem' : ''}</button> `; }
  showCard(`<h3>First-week tutorial</h3><span class="k">Seven days of steps that teach the game and double as a test script. Tap a step to jump to it.</span>${out}<div class="row"><button class="blow" data-tut="restart">Restart</button><button class="blow" data-tut="report">Copy test report</button><button class="blow" data-tut="${hintState.off ? 'show' : 'hide'}">${hintState.off ? 'Show' : 'Hide'} the tutorial card</button></div>`);
}
$('hint').addEventListener('click', (e) => {
  const k = (e.target as HTMLElement).closest<HTMLElement>('[data-hint]')?.dataset['hint']; if (!k) return;
  const cur = GUIDED_HINTS[hintState.i];
  if (k === 'off') hintState = { ...hintState, off: true };
  else if (k === 'steps') { tutorialSheet(); return; }
  else if (k === 'day') { for (const t of skipChunks(14400)) post({ kind: 'advance', ticks: t }); toast('Skipped ahead one game day.'); return; }
  else if ((k === 'ok' || k === 'bad') && cur) { const marks = { ...(hintState.marks ?? {}) }; if (marks[cur.id] === k) delete marks[cur.id]; else marks[cur.id] = k as Mark; hintState = { ...hintState, marks }; saveHints(); const el = $('hint'), open = el.querySelector('details')?.open; el.dataset['h'] = ''; hintTick(); if (open) { const d = el.querySelector('details'); if (d) d.open = true; } return; }
  else hintState = { ...hintState, i: hintState.i + 1 };
  saveHints(); hintTick();
});
$('howto').addEventListener('click', () => {
  showCard(`<h3>How to play</h3>${HELP_TOPICS.map(([q, a]) => `<details class="more"><summary>${q}</summary><p class="k">${a}</p></details>`).join('')}${snap?.scn ? `<button class="blow" data-tut="open">${tutorialOn(snap) ? 'First-week tutorial: all steps' : hintState.off ? 'Show the first-week tutorial' : 'Play the first-week tutorial'}</button>` : ''}`);
});
$('card').addEventListener('click', (e) => {
  const k = (e.target as HTMLElement).closest<HTMLElement>('[data-tut]')?.dataset['tut']; if (!k) return;
  if (k === 'open') { if (!tutorialOn(snap as Snapshot)) hintState = { ...hintState, on: true, off: false }; saveHints(); hintTick(); tutorialSheet(); return; }
  if (k === 'restart') { hintState = { i: 0, off: false, on: true, marks: {} }; clicked.clear(); saveHints(); $('hint').dataset['h'] = ''; hintTick(); toast('Tutorial restarted.'); $('card').hidden = true; return; }
  if (k === 'show' || k === 'hide') { hintState = { ...hintState, off: k === 'hide', on: true }; saveHints(); hintTick(); $('card').hidden = true; return; }
  if (k === 'report') { const text = tutorialReport(hintState); if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast('Test report copied.'), () => toast('Could not copy.')); else toast('Could not copy.'); return; }
  if (k.startsWith('go:')) { const i = GUIDED_HINTS.findIndex((x) => x.id === k.slice(3)); if (i >= 0) { hintState = { ...hintState, i, off: false, on: true }; saveHints(); $('hint').dataset['h'] = ''; hintTick(); $('card').hidden = true; } }
});
