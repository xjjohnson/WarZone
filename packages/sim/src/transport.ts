// Transport and airlift (design 7.1): foot troops and vehicles board a carrier, ride with it at its speed and share
// its fate, then unload. Trucks drive on roads, helicopters land where the air is thick enough, transport aircraft
// use airfields only.
import { AIR, KINDS, TRANSPORT_HELI, TRANSPORT_AIR, groundNear, isAir, type Nav } from './nav.js';
import type { World } from './world.js';

/** Seconds per tick, repeated here to keep this module free of a world.ts import cycle. */
const TICK = 6;
const min = (m: number): number => Math.round((m * 60) / TICK);

/** Carriers by kind: slots, load and unload time in ticks, and the slots each passenger kind takes (absent = cannot ride). */
export const CARRIERS: Record<number, { slots: number; load: number; unload: number; takes: Record<number, number> }> = {
  0: { slots: 2, load: min(10), unload: min(5), takes: { 2: 1, 17: 1, 22: 1, 23: 1, 25: 1 } }, // truck column: foot troops and special forces
  [TRANSPORT_HELI]: { slots: 2, load: min(5), unload: min(5), takes: { 2: 1, 17: 1, 22: 1, 23: 1, 25: 1, 5: 2, 18: 2, 20: 2, 21: 2 } }, // foot troops, special forces, engineers, sensor teams, relays, EW teams
  [TRANSPORT_AIR]: { slots: 8, load: min(30), unload: min(30), takes: { 2: 1, 17: 1, 22: 1, 23: 1, 25: 1, 5: 2, 18: 2, 3: 2, 0: 3, 24: 3, 26: 3, 33: 3, 34: 5, 35: 4, 36: 4, 1: 4, 19: 3, 20: 2, 21: 2 } }, // foot, special forces, engineers, sensor teams, recon, trucks, armour, HQs, relays, EW teams
};
/** A unit boards from within this distance of a stopped carrier; unloaded units take the nearest junction within UNLOAD_SNAP_M. */
export const BOARD_M = 1000, UNLOAD_SNAP_M = 1500;
/** A transport aircraft loads and unloads only this close to an airfield. */
export const AIRFIELD_M = 3000;
const AIRFIELD_KIND = 4;

export const isCarrier = (kind: number): boolean => kind in CARRIERS;
export const aboard = (w: World, i: number): boolean => (w.carrier[i] as number) >= 0;

/** Slots in use on carrier c. */
export function slotsUsed(w: World, c: number): number {
  const t = (CARRIERS[w.kind[c] as number] as { takes: Record<number, number> }).takes;
  let n = 0;
  for (let i = 0; i < w.count; i++) if (w.carrier[i] === c) n += t[w.kind[i] as number] ?? 0;
  return n;
}

/** Road units are stopped when they have no route; everything else when it has reached its target point. */
const stopped = (w: World, i: number): boolean => ((w.node[i] as number) >= 0 ? !w.routes[i] : w.x[i] === w.tx[i] && w.y[i] === w.ty[i]);

/** Why carrier c cannot load or unload where it is now, or null when it can. */
export function carrierWhy(w: World, c: number, boarding = false): string | null {
  const k = w.kind[c] as number;
  if (!isCarrier(k)) return 'not a transport';
  if ((w.str[c] as number) <= 0) return 'destroyed';
  if (!stopped(w, c)) return 'still moving';
  // more units can join while a carrier is loading, but not once it is unloading
  if ((w.busy[c] as number) > 0 && (!boarding || w.unloading[c])) return w.unloading[c] ? 'busy unloading' : 'busy loading';
  const nav = w.nav;
  if (k === TRANSPORT_HELI && nav && groundNear(nav, w.x[c] as number, w.y[c] as number) > (AIR[k] as { hoverM: number }).hoverM) return 'too high to land';
  if (k === TRANSPORT_AIR && nav?.nodeKind && !nearAirfield(nav, w.x[c] as number, w.y[c] as number)) return 'not at an airfield';
  return null;
}

export function nearAirfield(nav: Nav, x: number, y: number): boolean {
  const kinds = nav.nodeKind as Uint8Array;
  for (let i = 0; i < kinds.length; i++) if (kinds[i] === AIRFIELD_KIND && Math.hypot((nav.nodeX[i] as number) - x, (nav.nodeY[i] as number) - y) <= AIRFIELD_M) return true;
  return false;
}

/** Why unit p cannot board carrier c now, or null. */
export function boardWhy(w: World, p: number, c: number): string | null {
  if (p === c || p < 0 || c < 0 || p >= w.count || c >= w.count) return 'no such unit';
  if (w.owner[p] !== w.owner[c]) return 'not your transport';
  if (aboard(w, p) || aboard(w, c)) return 'already aboard';
  const spec = CARRIERS[w.kind[c] as number];
  if (!spec) return 'not a transport';
  const need = spec.takes[w.kind[p] as number];
  if (!need) return `a ${(KINDS[w.kind[c] as number]?.name ?? 'transport').toLowerCase()} cannot carry it`;
  if ((w.str[p] as number) <= 0) return 'destroyed';
  if (isCarrier(w.kind[p] as number) && slotsUsedAny(w, p)) return 'it is carrying units itself';
  if (!stopped(w, p)) return 'still moving';
  const why = carrierWhy(w, c, true);
  if (why) return why;
  if (Math.hypot((w.x[p] as number) - (w.x[c] as number), (w.y[p] as number) - (w.y[c] as number)) > BOARD_M) return 'too far from the transport';
  if (slotsUsed(w, c) + need > spec.slots) return 'no room left';
  return null;
}
const slotsUsedAny = (w: World, c: number): boolean => { for (let i = 0; i < w.count; i++) if (w.carrier[i] === c) return true; return false; };

/** Put p aboard c (checked by boardWhy). The carrier holds still while it loads. */
export function board(w: World, p: number, c: number): void {
  w.carrier[p] = c; w.routes[p] = null; w.dest[p] = -1; w.blocked[p] = 0; w.node[p] = -1; w.xc[p] = 0; w.seaPath.delete(p);
  w.x[p] = w.tx[p] = w.x[c] as number; w.y[p] = w.ty[p] = w.y[c] as number;
  w.busy[c] = Math.max(w.busy[c] as number, (CARRIERS[w.kind[c] as number] as { load: number }).load); w.unloading[c] = 0;
}

/** Start unloading c (checked by carrierWhy); the units step off when the time is up. */
export function startUnload(w: World, c: number): void {
  w.busy[c] = (CARRIERS[w.kind[c] as number] as { unload: number }).unload; w.unloading[c] = 1;
}

/** Each tick: count down loading and unloading, let unloaded units off, carry passengers along and share the carrier's losses. */
export function transportTick(w: World, nearestNode: (nav: Nav, x: number, y: number) => number): void {
  for (let c = 0; c < w.count; c++) {
    if (!(w.busy[c] as number)) continue;
    w.busy[c] = (w.busy[c] as number) - 1;
    if (w.busy[c] || !w.unloading[c]) continue;
    w.unloading[c] = 0;
    for (let p = 0; p < w.count; p++) {
      if (w.carrier[p] !== c) continue;
      w.carrier[p] = -1;
      const x = w.x[c] as number, y = w.y[c] as number, nav = w.nav;
      const j = nav ? nearestNode(nav, x, y) : -1;
      if (nav && j >= 0 && Math.hypot((nav.nodeX[j] as number) - x, (nav.nodeY[j] as number) - y) <= UNLOAD_SNAP_M) { w.node[p] = j; w.x[p] = w.tx[p] = nav.nodeX[j] as number; w.y[p] = w.ty[p] = nav.nodeY[j] as number; }
      else { w.node[p] = -1; w.xc[p] = isAir(w.kind[p] as number) ? 0 : 1; w.x[p] = w.tx[p] = x; w.y[p] = w.ty[p] = y; }
    }
  }
  for (let p = 0; p < w.count; p++) {
    const c = w.carrier[p] as number;
    if (c < 0) continue;
    w.x[p] = w.tx[p] = w.x[c] as number; w.y[p] = w.ty[p] = w.y[c] as number; w.still[p] = 0;
    // what hits the carrier hits the units inside: they never keep more strength than it has
    if ((w.str[p] as number) > (w.str[c] as number)) w.str[p] = w.str[c] as number;
    if ((w.str[c] as number) <= 0) { w.str[p] = 0; w.carrier[p] = -1; }
  }
}
