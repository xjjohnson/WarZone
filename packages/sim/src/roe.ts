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

/** The level that reaches a unit: its division, else its corps, else Fire at will. */
export function roeOf(w: World, u: number): number {
  if (!w.policy.size) return FIRE_AT_WILL;
  const d = w.divOf.get(u), dv = d !== undefined ? w.policy.get(d)?.[F_ROE_FIELD] ?? -1 : -1;
  if (dv >= 0) return dv;
  const cv = w.policy.get(-((w.owner[u] as number) * 4 + domainOfKind(w.kind[u] as number)) - 1)?.[F_ROE_FIELD] ?? -1;
  return cv >= 0 ? cv : FIRE_AT_WILL;
}
/** May unit u shoot at enemy e now? */
export function mayFire(w: World, u: number, e: number): boolean {
  const r = roeOf(w, u);
  return r === FIRE_AT_WILL || (r === RETURN_FIRE && roeOf(w, e) === FIRE_AT_WILL);
}
/** May unit u start a bombardment (indirect fire, ship shelling, siege fire) on its own? Only on Fire at will. */
export const mayBombard = (w: World, u: number): boolean => roeOf(w, u) === FIRE_AT_WILL;
