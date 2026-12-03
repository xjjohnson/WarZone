import { SHIP_RANGES } from './nav.js';
// How far each kind can hit (the light red ring on the map) and what it hits there, from the combat tables.
// Shared by the sim (an Attack order stops a unit when its target is in reach) and the phone (the ring and the Info text).
import { ATK, ENGAGE_M, NAVAL_ENGAGE_M, SAM_RANGE_M } from './combat.js';
import { INDIRECT, SHORT_AA } from './arms.js';
import { AIR_REACH_M, STRIKE_M } from './airwar.js';
import { KINDS } from './nav.js';

/** How far a unit can hit, in metres, and what it hits there: direct fire 3 km, the indirect and anti-air tables, ships 12 km, SAM 60 km, fighters 40 km at aircraft. 0 when unarmed. */
export function attackReach(kind: number): { m: number; what: string } {
  const ind = INDIRECT[kind]; if (ind) return { m: ind.range, what: 'ground targets a spotter holds' };
  const aa = SHORT_AA[kind]; if (aa) return { m: aa.range, what: 'low aircraft' };
  if (kind === 9) return { m: SAM_RANGE_M, what: 'aircraft and missiles' };
  if (kind === 7 || kind === 31) return { m: AIR_REACH_M, what: 'aircraft' };
  if (kind === 8 || kind === 30 || kind === 32) return { m: STRIKE_M, what: 'ground targets under it' };
  if (SHIP_RANGES[kind]) return { m: Math.max(NAVAL_ENGAGE_M, SHIP_RANGES[kind].sea), what: 'ships (past 12 km only ones your side sees)' };
  if ((ATK[kind] ?? 0) > 0 && KINDS[kind]?.cat !== 'missile') return { m: ENGAGE_M, what: 'enemies in contact' };
  return { m: 0, what: '' };
}
/** How close an attacking ground unit drives before it stops and fires: guns with a long reach stop at 90 % of it, direct-fire troops close to 80 % of their reach (they are the ones that go in). */
export const stopRange = (kind: number): number => { const r = attackReach(kind).m; return r > ENGAGE_M ? r * 0.9 : r * 0.8; };
