// Rules of engagement (Justin 2026-12-02): an aggression level set per corps or division on the Governor policy
// cascade (division beats corps beats the default). Three levels:
//   Fire at will: shoots any enemy in range (the old behaviour, and the default).
//   Return fire: opens fire only on an enemy that is itself free to fire; never starts long-range shelling or sieges.
//   Hold fire: does not shoot at all, even when shot at. For parades, bluffs and units that must not give themselves away.
// Stateless on purpose: nothing extra to save, and two Return-fire sides next to each other simply do not fight.
import { isAir, isShip, KINDS } from './nav.js';
import type { World } from './world.js';

export const HOLD_FIRE = 0, RETURN_FIRE = 1, FIRE_AT_WILL = 2;
export const ROE_NAMES = ['Hold fire', 'Return fire', 'Fire at will'] as const;
export const ROE_TIPS = [
  'Never fires, even when shot at. Good for parades and for units that must stay unseen.',
  'Fires only at enemies that are free to fire. Will not start a bombardment or shell a place.',
  'Fires at any enemy in range. The default.',
] as const;
export const F_ROE_FIELD = 3;
const domainOfKind = (k: number): number => ((KINDS[k] as { cat: string } | undefined)?.cat === 'missile' ? 3 : isAir(k) ? 1 : isShip(k) ? 2 : 0);

/** A policy field that reaches a unit: its division, else its corps, else the default. */
export function cascade(w: World, u: number, field: number, dflt: number): number {
  if (!w.policy.size) return dflt;
  const d = w.divOf.get(u), dv = d !== undefined ? w.policy.get(d)?.[field] ?? -1 : -1;
  if (dv >= 0) return dv;
  const cv = w.policy.get(-((w.owner[u] as number) * 4 + domainOfKind(w.kind[u] as number)) - 1)?.[field] ?? -1;
  return cv >= 0 ? cv : dflt;
}
export const roeOf = (w: World, u: number): number => cascade(w, u, F_ROE_FIELD, FIRE_AT_WILL);
/** Supply priority (Justin 2026-12-02): when a depot runs short, High units are served first, Low units get half rations and Reserve units wait. */
export const RESERVE = 0, LOW = 1, NORMAL = 2, HIGH = 3;
export const PRIO_NAMES = ['Reserve', 'Low', 'Normal', 'High'] as const;
export const PRIO_TIPS = [
  'Last in line: when a depot is running short this group gets nothing until stocks recover.',
  'When a depot is running short this group gets half the usual share, after everyone else.',
  'Served in the normal order. The default.',
  'Served first from every depot, so it stays supplied while others go short.',
] as const;
export const F_SUPPLY_FIELD = 4;
export const supplyPrioOf = (w: World, u: number): number => cascade(w, u, F_SUPPLY_FIELD, NORMAL);
/** May unit u shoot at enemy e now? */
export function mayFire(w: World, u: number, e: number): boolean {
  const r = roeOf(w, u);
  return r === FIRE_AT_WILL || (r === RETURN_FIRE && roeOf(w, e) === FIRE_AT_WILL);
}
/** May unit u start a bombardment (indirect fire, ship shelling, siege fire) on its own? Only on Fire at will. */
export const mayBombard = (w: World, u: number): boolean => roeOf(w, u) === FIRE_AT_WILL;
