// Disabled systems (design 9.1, roadmap chunk 3.1b): a damaging hit can knock out a unit's Sensors, Weapons, Mobility
// or Comms for a few game hours. Crews repair them with Parts, twice as fast near a place their nation holds.
import { KINDS, isAir } from './nav.js';
import type { World } from './world.js';

export const SENSORS = 0, WEAPONS = 1, MOBILITY = 2, COMMS = 3;
export const SYSTEM_NAMES = ['Sensors', 'Weapons', 'Mobility', 'Comms'] as const;
/** Chance of a system hit per strength point lost in one sweep, capped per sweep. */
export const DISABLE_PER_STR = 0.003, DISABLE_MAX = 0.1;
/** Repair work for one system in ticks (3 game hours), done twice as fast within NEAR_PLACE_M of a place the unit's nation holds. */
export const REPAIR_TICKS = 1800, NEAR_PLACE_M = 15000, CITY_REPAIR = 2;
/** Parts used per hour while repairing; with no Parts left, repairs stop. */
export const REPAIR_PARTS_PER_H = 3;
/** With Sensors out a unit sees only this far. */
export const BLIND_M = 1500;

const at = (u: number, s: number): number => u * 4 + s;
export const isOut = (w: World, u: number, s: number): boolean => (w.dis[at(u, s)] as number) > 0;
export const anyOut = (w: World, u: number): boolean => isOut(w, u, 0) || isOut(w, u, 1) || isOut(w, u, 2) || isOut(w, u, 3);

/** Systems a hit can knock out on this kind: no Weapons hit on an unarmed unit, no Mobility hit in the air (it would fall), no Sensors hit on a blind decoy. */
export function systemsOf(kind: number, atk: number): number[] {
  const out: number[] = [];
  if ((KINDS[kind]?.sight ?? 0) > 0) out.push(SENSORS);
  if (atk > 0) out.push(WEAPONS);
  if (!isAir(kind) && (KINDS[kind]?.kmh ?? 0) > 0) out.push(MOBILITY);
  if (!KINDS[kind]?.decoy) out.push(COMMS);
  return out;
}

/** Roll for a system hit after a unit lost `lost` strength. Returns the system knocked out, or -1. */
export function hit(w: World, u: number, lost: number, atk: number): number {
  const p = Math.min(DISABLE_MAX, lost * DISABLE_PER_STR);
  if (p <= 0 || w.rng.next() >= p) return -1;
  const sys = systemsOf(w.kind[u] as number, atk).filter((s) => !isOut(w, u, s));
  if (!sys.length) return -1;
  const s = sys[w.rng.int(sys.length)] as number;
  w.dis[at(u, s)] = REPAIR_TICKS;
  return s;
}

/** Repair work over `ticks` ticks for every damaged unit; uses Parts. */
export function repairTick(w: World, ticks: number): void {
  for (let u = 0; u < w.count; u++) {
    if (!anyOut(w, u) || (w.str[u] as number) <= 0) continue;
    if ((w.parts[u] as number) <= 0) continue; // nothing to fix it with
    const o = w.owner[u] as number, x = w.x[u] as number, y = w.y[u] as number;
    let near = false;
    if (w.nav) for (const [node, p] of w.places) if (p.owner === o && Math.abs((w.nav.nodeX[node] as number) - x) < NEAR_PLACE_M && Math.hypot((w.nav.nodeX[node] as number) - x, (w.nav.nodeY[node] as number) - y) <= NEAR_PLACE_M) { near = true; break; }
    const work = ticks * (near ? CITY_REPAIR : 1);
    // one system at a time, in order: Mobility first so a column gets moving, then Weapons, Sensors, Comms
    for (const s of [MOBILITY, WEAPONS, SENSORS, COMMS]) if (isOut(w, u, s)) { w.dis[at(u, s)] = Math.max(0, (w.dis[at(u, s)] as number) - work); break; }
    w.parts[u] = Math.max(0, (w.parts[u] as number) - REPAIR_PARTS_PER_H * (ticks / 600));
  }
}
