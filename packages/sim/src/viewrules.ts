// Rules for a screen that holds only a snapshot (design 16.7, chunk 4B.3): the compound view asks "may I?" without a World.
// These mirror `buildWhy` and `trainWhy` using what the snapshot's `Industry` entry carries; the sim still checks every command.
import type { Industry } from './protocol.js';
import type { Place } from './places.js';
import type { Item } from './layout.js';
import { roomWhy, fitsAt } from './layout.js';
import { STRUCTURES, NEEDS, QUEUE_MAX, BUILD_QUEUE_MAX, hosts, maxLevel, buildCost, unitCost, unitTicks, type Structure } from './production.js';
import { plannedOf } from './layout.js';
import { kindUnlocked } from './research.js';

/** A stand-in Place built from a snapshot entry, good for the pure layout and timing functions. */
export function placeOfView(ind: Industry): Place {
  const lay: Item[] = ind.lay.map(([s, x, y, hp, st]) => ({ s, x, y, hp, st }));
  const p: Place = { owner: 0, first: 0, integrity: 100, occ: 0, empty: 0, b: ind.levels.slice(), lay, cmp: (ind.cmp || undefined) as 1 | 2 | undefined, cap: ind.cap ? 1 : 0 };
  if (ind.site) p.bq = { s: ind.site[0], left: 1, x: ind.site[1], y: ind.site[2] };
  else if (ind.building) p.bq = { s: ind.building[0], left: 1 };
  if (ind.waiting.length) p.bqn = ind.waiting.map(([s, x, y]) => (x >= 0 ? { s, x, y } : { s }));
  return p;
}
/** Why a structure (next level or one more instance) cannot be started now, or null. Same order of checks as `buildWhy`. */
export function buildWhyView(ind: Industry, tier: number, funds: number, occupied: boolean, s: number, x?: number, y?: number): string | null {
  const def = STRUCTURES[s] as Structure | undefined; if (!def) return 'Unknown structure.';
  if (!hosts(tier).includes(s)) return `A ${def.name.toLowerCase()} cannot go here.`;
  if (def.national && !ind.cap) return 'Only your national capital can host it.';
  if ((ind.building ? 1 : 0) + ind.waiting.length >= BUILD_QUEUE_MAX) return `The build queue is full (${BUILD_QUEUE_MAX}).`;
  const next = plannedOf(placeOfView(ind), s) + 1;
  if (next > maxLevel(tier, s)) return def.multi ? `This place already holds as many as it can (${maxLevel(tier, s)}).` : 'Already as high as this kind of place goes.';
  if (occupied) return 'Troops are taking the place: no building.';
  const room = roomWhy(placeOfView(ind), s, x, y); if (room) return room;
  if (buildCost(s, next) > funds) return `It costs $${buildCost(s, next)}M.`;
  return null;
}
/** Why a unit cannot be queued now, or null. */
export function trainWhyView(ind: Industry, funds: number, done: readonly number[], kind: number): string | null {
  const need = NEEDS[kind]; if (!need) return 'Unknown unit.';
  if ((ind.levels[need[0]] ?? 0) < need[1]) return `Needs a ${STRUCTURES[need[0]]?.name.toLowerCase()} of level ${need[1]} here.`;
  if (!kindUnlocked(done, kind)) return 'Not researched yet.';
  if ((ind.queues.find((q) => q[0] === need[0])?.[1].length ?? 0) >= QUEUE_MAX) return 'The queue is full.';
  if (unitCost(kind) > funds) return `It costs $${unitCost(kind)}M.`;
  return null;
}
/** Game hours to train a unit here (before research bonuses). */
export const trainHoursView = (ind: Industry, kind: number): number => unitTicks(placeOfView(ind), kind) / 600;
/** True when moving or placing structure s at x,y keeps it inside the walls and clear of the others (skip: the placed item being moved). */
export const fitsView = (ind: Industry, s: number, x: number, y: number, skip = -1): boolean => fitsAt(placeOfView(ind), s, x, y, skip);
