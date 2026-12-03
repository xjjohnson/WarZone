// Group spread (Justin, 2026-12-03): a bigger group spreads out and secures more ground, so each member sees and reaches a
// little farther; a recon, sensor or radar unit in the group adds a buff on top. Every number is in GROUP_SPREAD, one table to tune.
import { isShip } from './nav.js';
import { topOf, isGround } from './formations.js';
import type { World } from './world.js';

export const GROUP_SPREAD = {
  /** Sight of each member grows by this share per other member near it, up to sightMax (5 units +20 %, 11 or more +50 %). */
  sightPerUnit: 0.05, sightMax: 1.5,
  /** Direct-fire reach grows by this share per other member near it, up to reachMax (5 units +12 %, 11 or more +30 %: 3 km becomes 3.9 km). */
  reachPerUnit: 0.03, reachMax: 1.3,
  /** A recon vehicle, sensor team, mobile radar or ground radar in the group: every member's eyes +25 % and reach +10 % on top. */
  sensorSight: 1.25, sensorReach: 1.1,
  /** Members count only within this distance of the unit (the group's fighting spread, as combat's GROUP_M). */
  nearM: 4000,
} as const;
/** Kinds that spot for the group: recon vehicle, ground radar, sensor team, mobile radar. */
export const SPOTTERS = new Set<number>([3, 14, 18, 27]);

export interface Spread { n: number; sensor: boolean; sight: number; reach: number }
/** No group, or alone: no bonus. Worked out fresh each call (no cache), so a loaded save behaves exactly as the running game. */
const NONE: Spread = { n: 1, sensor: false, sight: 1, reach: 1 };

/** The spread bonus of unit `u`: how many members of its group stand near it, whether a spotter is among them, and the multipliers. */
export function spreadOf(w: World, u: number): Spread {
  const k = w.kind[u] as number;
  if (!isGround(k) || isShip(k) || (w.carrier[u] as number) >= 0) return NONE;
  const f = topOf(w, u); let r = NONE;
  if (f && f.units.length > 1) {
    const x = w.x[u] as number, y = w.y[u] as number; let n = 0, sensor = false;
    for (const m of f.units) {
      if ((w.str[m] as number) <= 0 || (w.carrier[m] as number) >= 0 || Math.hypot((w.x[m] as number) - x, (w.y[m] as number) - y) > GROUP_SPREAD.nearM) continue;
      n++; if (m !== u && SPOTTERS.has(w.kind[m] as number)) sensor = true;
    }
    if (n > 1 || sensor) r = {
      n, sensor,
      sight: Math.min(GROUP_SPREAD.sightMax, 1 + GROUP_SPREAD.sightPerUnit * (n - 1)) * (sensor ? GROUP_SPREAD.sensorSight : 1),
      reach: Math.min(GROUP_SPREAD.reachMax, 1 + GROUP_SPREAD.reachPerUnit * (n - 1)) * (sensor ? GROUP_SPREAD.sensorReach : 1),
    };
  }
  return r;
}
