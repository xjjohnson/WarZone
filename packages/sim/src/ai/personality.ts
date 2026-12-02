// AI personalities (design 12.2): six weights from 0 to 1, fixed for a game apart from a little drift from events.
// Pure: no world access.
import { createRng } from '../rng.js';

export const ARCHETYPES = ['Hawk', 'Opportunist', 'Fortress', 'Diplomat', 'Merchant', 'Wildcard'] as const;
export const TRAITS = ['Aggression', 'Caution', 'Greed', 'Honor', 'Paranoia', 'Pride'] as const;
export const AGGRESSION = 0, CAUTION = 1, GREED = 2, HONOR = 3, PARANOIA = 4, PRIDE = 5;
export const WILDCARD = 5;

/** What each archetype is like on average: aggression, caution, greed, honor, paranoia, pride. Wildcard has no centre (it rolls extremes). */
const BASE: number[][] = [
  [0.85, 0.25, 0.5, 0.35, 0.5, 0.7], // Hawk
  [0.6, 0.45, 0.85, 0.3, 0.4, 0.4], // Opportunist: attacks the weak
  [0.2, 0.85, 0.3, 0.6, 0.85, 0.5], // Fortress: defends, rarely attacks
  [0.15, 0.6, 0.4, 0.9, 0.4, 0.4], // Diplomat: builds blocs
  [0.25, 0.6, 0.8, 0.6, 0.35, 0.3], // Merchant: avoids war that hurts trade
  [0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
];
/** A nation is its archetype plus this much random variation either way. */
export const SPREAD = 0.12;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** The six weights of a nation: a pure function of the game seed, the nation and its archetype, so a game always rebuilds the same people. */
export function makePersonality(seed: number, nation: number, arch: number): number[] {
  const rng = createRng(((seed ^ Math.imul(nation + 1, 0x9e3779b1) ^ Math.imul(arch + 7, 0x85ebca6b)) >>> 0) || 1);
  rng.next(); rng.next();
  if (arch === WILDCARD) return TRAITS.map(() => Math.round((0.05 + 0.9 * rng.next()) * 100) / 100);
  return (BASE[arch] ?? (BASE[0] as number[])).map((b) => Math.round(clamp01(b + (rng.next() * 2 - 1) * SPREAD) * 100) / 100);
}

/**
 * Own strength divided by the target's perceived strength that this personality wants before it attacks (design 12.4: Hawk
 * about 0.9, Opportunist 1.4, Fortress 2.5). Cautious nations ask for more, aggressive ones less.
 */
export const neededRatio = (t: readonly number[]): number => 0.7 + 2.4 * (t[CAUTION] as number) * (1 - 0.5 * (t[AGGRESSION] as number));

/** A trait moved by an event, kept inside 0 to 1 and within DRIFT_MAX of where the nation started. */
export const DRIFT_MAX = 0.2;
export function drifted(t: readonly number[], start: readonly number[], trait: number, delta: number): number[] {
  const out = [...t], s = start[trait] as number;
  out[trait] = clamp01(Math.max(s - DRIFT_MAX, Math.min(s + DRIFT_MAX, (t[trait] as number) + delta)));
  return out;
}
