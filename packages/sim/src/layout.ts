// Compound layout (design 16.7, chunk 4B.1): a walled grid inside a city with placed structure instances. The sim keeps
// the grid, validates placement, applies light adjacency effects, area damage and the stores of resource structures.
// Pure functions of a Place; the module imports only types so places.ts and production.ts can both use it.
import type { Place } from './places.js';

/** A placed structure instance. Tiles are x to the right, y down; the gate stands on the bottom row. */
export interface Item { s: number; x: number; y: number; hp: number; st?: number }
/** Footprint [width, height] of each structure, by structure index (production.ts). */
export const FOOT: [number, number][] = [
  [3, 2], [3, 3], [4, 3], [4, 3], [3, 3], [3, 2], [2, 2], [2, 2], // barracks, motor pool, air base, shipyard, missile works, factory, finance, lab
  [3, 3], [1, 1], [2, 1], [2, 2], [1, 1], [3, 2], [2, 2], [2, 2], // command post, tower, bunker, anti-air, radar post, depot, recruiting, yard
  [3, 3], [3, 3], [2, 2], [2, 2], [2, 2], [2, 2], // strategic command, university, embassy, intelligence, silo, oil well
];
/** Structures that exist as several placed instances (the level counts instances). Must match `multi` in production.ts (tested). */
export const MULTI = new Set([9, 10, 11, 20, 21]);
export const COMMAND_I = 8, DEPOT_I = 13, RECRUIT_I = 14, YARD_I = 15, BARRACKS_I = 0, OIL_I = 21;
/** Money a working oil well adds to its store each game hour, and the most a well holds (design 16.7: tap to collect). */
export const OIL_PER_H = 0.3, OIL_STORE = 15;
/** Depots are explosive: when one is destroyed its neighbours within EXPLODE_R tiles take EXPLODE_DMG. */
export const EXPLODE_R = 2, EXPLODE_DMG = 30;
export const PAIR_TRAIN = 0.9, PAIR_REBUILD = 1.25;

/** Grid side: the capital grows from 12 to 24 with the command post, a major city from 10 to 18, a military base from 12 to 20. 0 when the place has no compound. */
export function sizeOf(p: Place): number {
  if (!p.cmp) return 0;
  const lvl = p.b?.[COMMAND_I] ?? 0;
  return p.cap ? Math.min(32, 12 + 4 * lvl) : p.cmp === 2 ? Math.min(20, 12 + 2 * lvl) : Math.min(18, 10 + 2 * lvl);
}
export const gateOf = (p: Place): [number, number] => { const n = sizeOf(p); return [n >> 1, n - 1]; };
/** How many placed instances a structure level count stands for. */
export const instances = (p: Place, s: number): number => { const l = p.b?.[s] ?? 0; return MULTI.has(s) ? l : l > 0 ? 1 : 0; };
const overlap = (ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number): boolean => ax < bx + bw && bx < ax + aw && ay < by + bh && by < ay + ah;
/** True when a footprint of structure s at x,y lies inside the walls (the bottom row is the gate road) and clear of every other item and of the site being built. */
export function fitsAt(p: Place, s: number, x: number, y: number, skip = -1): boolean {
  const n = sizeOf(p), f = FOOT[s]; if (!n || !f) return false;
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x + f[0] > n || y + f[1] > n - 1) return false;
  const lay = p.lay ?? [];
  for (let i = 0; i < lay.length; i++) { const o = lay[i] as Item, g = FOOT[o.s] as [number, number]; if (i !== skip && overlap(x, y, f[0], f[1], o.x, o.y, g[0], g[1])) return false; }
  for (const j of [p.bq, ...(p.bqn ?? [])]) if (j && j.x !== undefined && j.y !== undefined) { const g = FOOT[j.s] as [number, number]; if (overlap(x, y, f[0], f[1], j.x, j.y, g[0], g[1])) return false; }
  return true;
}
/** Levels (or instances) of a structure including the ones queued to be built. */
export const plannedOf = (p: Place, s: number): number => (p.b?.[s] ?? 0) + (p.bq?.s === s ? 1 : 0) + (p.bqn ?? []).filter((j) => j.s === s).length;
/** The free spot nearest the middle of the compound (ties: top row first, then left), or null when it is full. */
export function autoSpot(p: Place, s: number): [number, number] | null {
  const n = sizeOf(p), f = FOOT[s]; if (!n || !f) return null;
  let best: [number, number] | null = null, bd = Infinity;
  for (let y = 0; y + f[1] <= n - 1; y++) for (let x = 0; x + f[0] <= n; x++) {
    const d = Math.hypot(x + f[0] / 2 - n / 2, y + f[1] / 2 - (n - 1) / 2);
    if (d < bd - 1e-9 && fitsAt(p, s, x, y)) { bd = d; best = [x, y]; }
  }
  return best;
}
/** Why a structure cannot go in the compound at x,y (or anywhere, when x and y are missing), or null. Upgrades of an instance already placed need no room. */
export function roomWhy(p: Place, s: number, x?: number, y?: number): string | null {
  if (!p.cmp) return null;
  if (!MULTI.has(s) && plannedOf(p, s) > 0) return null; // a level on a structure already standing needs no new room
  if (x !== undefined && y !== undefined) return fitsAt(p, s, x, y) ? null : 'It does not fit there: keep it inside the walls and clear of other structures.';
  return autoSpot(p, s) ? null : 'There is no room in the compound: a bigger command post widens the walls.';
}
/** Keep the placed items in step with the structure levels: add missing instances in the best free spot, drop extras from the end. */
export function syncLayout(p: Place): void {
  if (!p.cmp) return;
  const lay = (p.lay ??= []);
  for (let s = 0; s < FOOT.length; s++) {
    let have = 0; for (const i of lay) if (i.s === s) have++;
    for (let want = instances(p, s); have < want; have++) { const at = autoSpot(p, s); if (!at) break; lay.push({ s, x: at[0], y: at[1], hp: 100 }); }
    for (let k = lay.length - 1; have > instances(p, s) && k >= 0; k--) if ((lay[k] as Item).s === s) { lay.splice(k, 1); have--; }
  }
}
/** A structure level was finished: place a new instance at the chosen tile when it is still free, else in the best spot. */
export function placeBuilt(p: Place, s: number, x?: number, y?: number): void {
  if (!p.cmp) return;
  const lay = (p.lay ??= []), have = lay.filter((i) => i.s === s).length;
  if (have < instances(p, s)) {
    const at = x !== undefined && y !== undefined && fitsAt(p, s, x, y) ? [x, y] as [number, number] : autoSpot(p, s);
    if (at) lay.push({ s, x: at[0], y: at[1], hp: 100 });
  }
}
const touches = (a: Item, b: Item): boolean => { const f = FOOT[a.s] as [number, number], g = FOOT[b.s] as [number, number]; return overlap(a.x - 1, a.y, f[0] + 2, f[1], b.x, b.y, g[0], g[1]) || overlap(a.x, a.y - 1, f[0], f[1] + 2, b.x, b.y, g[0], g[1]); };
/** True when an item of structure a stands next to an item of structure b (edges touching), both standing. */
export function adjacent(p: Place, a: number, b: number): boolean {
  const lay = p.lay; if (!lay) return false;
  for (const i of lay) if (i.s === a && i.hp > 0) for (const j of lay) if (j.s === b && j.hp > 0 && touches(i, j)) return true;
  return false;
}
/** Distance in tiles from a point to the nearest tile of an item (0 inside it). */
const reach = (i: Item, x: number, y: number): number => { const f = FOOT[i.s] as [number, number]; return Math.max(i.x - x, x - (i.x + f[0] - 1), 0, i.y - y, y - (i.y + f[1] - 1), 0); };
/**
 * Area damage at tile x,y (design 16.7: bombs and shells hit the area, so dispersal is a defence): each item within r tiles
 * loses dmg scaled down by distance. An item at 0 is destroyed: a multi structure loses one instance, a single one a level
 * (and stays standing at half health while any level remains). Depots explode once, hurting their neighbours.
 * Returns the structure kinds destroyed, in order.
 */
export function hitArea(p: Place, x: number, y: number, r: number, dmg: number): number[] {
  const lay = p.lay, gone: number[] = []; if (!lay) return gone;
  const wrecked: Item[] = [];
  for (const i of lay) { const d = reach(i, x, y); if (d <= r) { i.hp -= dmg * (1 - d / (r + 1)); if (i.hp <= 0) wrecked.push(i); } }
  for (let k = 0; k < wrecked.length; k++) {
    const i = wrecked[k] as Item; if (!lay.includes(i)) continue;
    if (i.s === DEPOT_I) for (const o of lay) if (o !== i && o.hp > 0 && touchesWithin(i, o, EXPLODE_R)) { o.hp -= EXPLODE_DMG; if (o.hp <= 0) wrecked.push(o); }
    gone.push(i.s);
    const b = (p.b ??= []); b[i.s] = Math.max(0, (b[i.s] ?? 0) - 1);
    if (!MULTI.has(i.s) && (b[i.s] ?? 0) > 0) i.hp = 50; else lay.splice(lay.indexOf(i), 1);
  }
  return gone;
}
const touchesWithin = (a: Item, b: Item, r: number): boolean => { const f = FOOT[a.s] as [number, number], g = FOOT[b.s] as [number, number]; return overlap(a.x - r, a.y - r, f[0] + 2 * r, f[1] + 2 * r, b.x, b.y, g[0], g[1]); };
/** Move one placed item (edit mode). Returns false when the new spot is not free. */
export function moveItem(p: Place, s: number, index: number, x: number, y: number): boolean {
  const lay = p.lay; if (!lay) return false;
  let k = -1, seen = 0; for (let i = 0; i < lay.length; i++) if ((lay[i] as Item).s === s) { if (seen === index) { k = i; break; } seen++; }
  if (k < 0 || !fitsAt(p, s, x, y, k)) return false;
  (lay[k] as Item).x = x; (lay[k] as Item).y = y; return true;
}
/** Once a game hour: repair damage a little, fill the stores of working oil wells. `idle` places (under fire) neither repair nor produce. */
export function layoutHour(p: Place, idle: boolean): void {
  const lay = p.lay; if (!lay || idle) return;
  const yard = 1 + 0.5 * (p.b?.[YARD_I] ?? 0);
  for (const i of lay) {
    if (i.hp < 100) i.hp = Math.min(100, i.hp + 2 * yard);
    if (i.s === OIL_I) i.st = Math.min(OIL_STORE, (i.st ?? 0) + OIL_PER_H * (i.hp / 100));
  }
}
/** Money waiting in the place's wells. */
export const stored = (p: Place): number => { let t = 0; for (const i of p.lay ?? []) t += i.st ?? 0; return t; };
export function takeStore(p: Place): number { let t = 0; for (const i of p.lay ?? []) if (i.st) { t += i.st; i.st = 0; } return t; }
