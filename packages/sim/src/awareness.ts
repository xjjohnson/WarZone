// Home awareness, local intel and stealth (design 6.1a). A nation sees every enemy unit in the states it holds, in as
// much detail as the locals' reputation of it allows; abroad, friendly locals report blips. Stealth units show up only
// to a detector close by.
import { KINDS, CATS, SUBMARINE, SPECIAL_FORCES, SENSOR_TEAM, PATROL_BOAT, DESTROYER, isShip } from './nav.js';
import { contactsOf, DETECTED, CLASSIFIED, IDENTIFIED, SENSE_EVERY } from './sense.js';
import { localPlaces, LOCAL_M, type Place } from './places.js';
import type { World } from './world.js';
import { countyMood } from './counties.js';

/** Reputation 0 to 100 a nation starts with in a state it holds, and anywhere else. */
export const REP_HOME = 70, REP_ABROAD = 40;
/**
 * What the locals let slip, by size (Justin 2026-12-01: "anything big like armor... would definitely get spotted but
 * more small stuff may slip by... if you have a bad reputation the locals can actively hide... larger amounts of troops").
 * A group (units of one side within FORMATION_M, troops aboard counted with their carrier) is reported only when its
 * size is above the hide threshold, which grows from 0 at REP_ALL_SEEN to HIDE_MAX at reputation 0.
 */
export const REP_ALL_SEEN = 80, HIDE_MAX = 12, FORMATION_M = 3000;
export const hideThreshold = (rep: number): number => Math.max(0, ((REP_ALL_SEEN - rep) / REP_ALL_SEEN) * HIDE_MAX);
/** How hard a unit is to keep quiet: a foot patrol 1, a truck column 3, an armoured column 5, aircraft and ships loud. */
export const SIZE: Record<number, number> = { 0: 3, 1: 5, 2: 1, 3: 2, 4: 5, 5: 2, 6: 3, 7: 6, 8: 6, 9: 4, 10: 6, 11: 6, 12: 6, 13: 8, 14: 4, 15: 6, 16: 6, 17: 1, 18: 2, 19: 3, 20: 2, 21: 2, 27: 4, 28: 1, 29: 5, 37: 6, 38: 6, 39: 6 };
/** Detail of what is reported, by reputation: exact types at REP_IDENTIFY or more, categories at REP_CLASSIFY or more, else blips. Abroad, REP_LOCAL_INTEL or more gives blips. The map shades held states clear at REP_CLEAR or more, hazy at REP_HAZY or more, else grey. */
export const REP_IDENTIFY = 50, REP_CLASSIFY = 25, REP_LOCAL_INTEL = 60, REP_CLEAR = 75, REP_HAZY = 40;
/** Stealth units (special forces, submarines) are hidden from ordinary sight, radar and awareness. */
export const STEALTH = new Set<number>([SPECIAL_FORCES, SUBMARINE]);
/** Any unit finds a stealth unit within this distance (it walks into it). */
export const BUMP_M = 500;
/** How close a detector must be to find a stealth unit: sensor teams and recon vehicles find anything stealthy on land, warships find submarines. */
export function stealthReach(observer: number, target: number): number {
  const RECON = 3;
  if (target === SUBMARINE) return observer === PATROL_BOAT || observer === DESTROYER ? 10000 : isShip(observer) ? 3000 : 0;
  if (observer === SENSOR_TEAM) return 8000;
  if (observer === RECON) return 3000;
  return BUMP_M;
}

/** Reports from the locals get vaguer as reputation falls (design 6.1a): exact at REP_IDENTIFY or more, to the nearest 2 km at REP_CLASSIFY or more, and below that rumours up to RUMOUR_M off that only come in every RUMOUR_TICKS. Abroad, blips are to the nearest 2 km. */
export const ROUGH_M = 2000, RUMOUR_M = 6000, RUMOUR_TICKS = 100;
function reported(w: World, t: number, r: number, home: boolean): [number, number] {
  const x = w.x[t] as number, y = w.y[t] as number, snap = (v: number): number => Math.round(v / ROUGH_M) * ROUGH_M || 1;
  if (home && r >= REP_IDENTIFY) return [x, y];
  if (!home || r >= REP_CLASSIFY) return [snap(x), snap(y)];
  const slot = Math.floor(w.tick / RUMOUR_TICKS);
  if (w.tick - slot * RUMOUR_TICKS >= SENSE_EVERY) return [0, 0]; // a rumour comes in once per period, on its first sweep
  // a fixed pseudo-random offset per unit and rumour period, so the same save always shows the same rumours
  let h = (t * 2654435761 + slot * 40503) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
  const ang = ((h & 0xffff) / 65536) * 2 * Math.PI, dist = ((h >>> 16) / 65536) * RUMOUR_M;
  return [x + Math.cos(ang) * dist || 1, y + Math.sin(ang) * dist || 1];
}
export const holds = (w: World, nation: number, state: number): boolean => w.held.get(nation)?.has(state) ?? false;
export function repOf(w: World, nation: number, state: number): number {
  const v = w.rep.get(nation)?.get(state);
  return v ?? (holds(w, nation, state) ? REP_HOME : REP_ABROAD);
}

/** State index under unit i (255 when unknown). */
export function stateOf(w: World, i: number): number {
  const nav = w.nav; if (!nav) return 255;
  const n = w.node[i] as number;
  if (n >= 0 && nav.nodeState && !w.routes[i]) return nav.nodeState[n] as number;
  return nav.stateAt ? nav.stateAt(w.x[i] as number, w.y[i] as number) : n >= 0 && nav.nodeState ? (nav.nodeState[n] as number) : 255;
}

/** Places with their own view of nations, bucketed by LOCAL_M so a lookup only reads the nine cells around a unit (hundreds of places carry a view once taxes or spies have moved it). */
interface LocalIndex { all: [number, number, Place][]; cells: Map<number, number[]> }
const cellKey = (cx: number, cy: number): number => cx * 100003 + cy;
function indexLocals(all: [number, number, Place][]): LocalIndex {
  const cells = new Map<number, number[]>();
  all.forEach(([px, py], i) => { const k = cellKey(Math.floor(px / LOCAL_M), Math.floor(py / LOCAL_M)), l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); });
  return { all, cells };
}
/** The view of nation n held by the nearest place within LOCAL_M that has its own value for n (a town's locals talk about their surroundings), or undefined. Same answer as scanning every place in order. */
function localRep(ix: LocalIndex, n: number, x: number, y: number): number | undefined {
  const cx = Math.floor(x / LOCAL_M), cy = Math.floor(y / LOCAL_M), cand: number[] = [];
  for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) { const l = ix.cells.get(cellKey(cx + gx, cy + gy)); if (l) for (const i of l) cand.push(i); }
  cand.sort((a, b) => a - b);
  let best = LOCAL_M, r: number | undefined;
  for (const i of cand) { const [px, py, p] = ix.all[i] as [number, number, Place]; const v = p.rep?.[n]; if (v === undefined) continue; const d = Math.hypot(px - x, py - y); if (d <= best) { best = d; r = v; } }
  return r;
}

/** Add what home awareness and local intel tell each nation. Runs with each sensing sweep. */
export function awarenessTick(w: World): void {
  const nations = [...new Set([...w.held.keys(), ...w.rep.keys()])].sort((a, b) => a - b);
  if (!nations.length) return;
  const size = groupSizes(w), locals = indexLocals(localPlaces(w));
  for (let t = 0; t < w.count; t++) {
    if ((w.str[t] as number) <= 0 || (w.carrier[t] as number) >= 0 || STEALTH.has(w.kind[t] as number)) continue;
    const st = stateOf(w, t); if (st === 255) continue;
    const to = w.owner[t] as number, kind = w.kind[t] as number, tk = KINDS[kind]; if (!tk) continue;
    const cty = w.nav?.countyAt?.(w.x[t] as number, w.y[t] as number) ?? 0;
    for (const n of nations) {
      if (n === to) continue;
      const r = localRep(locals, n, w.x[t] as number, w.y[t] as number) ?? (cty ? countyMood(w, cty, n) : undefined) ?? repOf(w, n, st);
      if ((size[t] as number) <= hideThreshold(r)) continue; // small enough for the locals to keep quiet about
      const level = holds(w, n, st) ? (r >= REP_IDENTIFY ? IDENTIFIED : r >= REP_CLASSIFY ? CLASSIFIED : DETECTED) : r >= REP_LOCAL_INTEL ? DETECTED : 0;
      if (!level) continue;
      // locals see a decoy as the real thing; only a recon unit can expose it
      const shownKind = tk.decoy ? 1 : kind, shownCat = CATS.indexOf((KINDS[shownKind] as { cat: (typeof CATS)[number] }).cat);
      const book = contactsOf(w, n), old = book.get(t), lv = Math.max(level, old?.level ?? 0);
      const ids = { level: lv, cat: lv >= CLASSIFIED ? shownCat : -1, kind: lv >= IDENTIFIED ? shownKind : -1, owner: lv >= IDENTIFIED ? to : -1 };
      // own sensors saw it this sweep: they know where it is, the locals only add detail
      if (old && old.t === w.tick) { Object.assign(old, ids); continue; }
      const [x, y] = reported(w, t, r, holds(w, n, st));
      if (!x && !y) continue; // a vague source with nothing new to tell this sweep
      // locals give no track: their positions are rough (or, at good reputation, exact but without a velocity)
      const by = holds(w, n, st) && r >= REP_IDENTIFY ? -1 : -2;
      if (old) { Object.assign(old, ids, { x, y, t: w.tick, by }); delete old.vx; delete old.vy; old.n = 1; } else book.set(t, { unit: t, x, y, t: w.tick, by, ...ids });
    }
  }
}

/** Size of the group each unit moves in: its own size plus troops aboard it plus every other unit of its side within FORMATION_M. */
export function groupSizes(w: World): Float32Array {
  const n = w.count, own = new Float32Array(n), out = new Float32Array(n), CELL = FORMATION_M, grid = new Map<number, number[]>(), key = (cx: number, cy: number): number => cx * 100003 + cy;
  for (let i = 0; i < n; i++) {
    if ((w.str[i] as number) <= 0 || STEALTH.has(w.kind[i] as number)) continue;
    const c = w.carrier[i] as number, s = SIZE[w.kind[i] as number] ?? 2;
    if (c >= 0) { own[c] = (own[c] as number) + s; continue; }
    own[i] = (own[i] as number) + s;
    const k = key(Math.floor((w.x[i] as number) / CELL), Math.floor((w.y[i] as number) / CELL)); const l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]);
  }
  for (const l of grid.values()) for (const i of l) {
    const cx = Math.floor((w.x[i] as number) / CELL), cy = Math.floor((w.y[i] as number) / CELL); let tot = 0;
    for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) for (const j of grid.get(key(cx + gx, cy + gy)) ?? []) if (w.owner[j] === w.owner[i] && Math.hypot((w.x[j] as number) - (w.x[i] as number), (w.y[j] as number) - (w.y[i] as number)) <= FORMATION_M) tot += own[j] as number;
    out[i] = tot;
  }
  return out;
}
