// Influence (design 13.4): the pull one nation has over another, from 0 to 100, with its reasons. Pure and public:
// it reads only treaties and wars (which everyone can see) and the aid one side has sent the other.
import { pairKey, warKey } from './pairs.js';
import type { World } from './world.js';

export const INFLUENCE_NAMES = ['Aid', 'Treaty', 'Shared enemy', 'Long friendship'] as const;
/** Influence needed for a state to join peacefully (and an alliance is required too). */
export const UNION_AT = 80;
export const AID_STEPS = [10, 25, 50] as const;
/** Points of influence per $1M of aid, and the most that aid alone can hold. */
export const AID_PER_M = 0.2, AID_CAP = 60;
const DAY = 14400;

export function influenceOf(w: World, owner: number, target: number): { total: number; terms: [number, number][] } {
  const terms: [number, number][] = [];
  const aid = w.aid.get(pairKey(owner, target)) ?? 0;
  if (aid >= 1) terms.push([0, Math.round(Math.min(AID_CAP, aid))]);
  const tr = w.treaties.get(warKey(owner, target));
  if (tr) {
    terms.push([1, tr.kind === 3 ? 20 : tr.kind === 2 ? 10 : 5]);
    if (tr.kind === 3) terms.push([3, Math.round(Math.min(15, ((w.tick - tr.since) / (10 * DAY)) * 15))]);
  }
  let shared = false;
  for (const [k] of w.wars) { const a = Math.floor(k / 65536), b = k % 65536; for (const e of [a, b]) { const f = e === a ? b : a; if (f !== owner && f !== target && w.wars.has(warKey(owner, f)) && w.wars.has(warKey(target, f))) shared = true; } }
  if (shared) terms.push([2, 10]);
  return { total: Math.min(100, terms.reduce((s, t) => s + t[1], 0)), terms };
}
