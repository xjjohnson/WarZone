// Attacking a place (Justin 2026-12-03): a ground unit with an Attack order on an enemy place drives until the place is in reach, stops and fires
// on it. Fire wears the place's Integrity down and, in a walled compound, knocks the structures about by area damage. Taking the place is still a
// separate matter (capture on the map, the assault inside the walls). Only a nation at war with the holder may be fired on, and the unit must
// be ready (alive, armed, has ammo) and allowed to shoot (rules of engagement). Artillery fires on places through arms.ts `siegeFire` (it needs a spotter).
import { RATE, ENGAGE_EVERY, ENGAGE_M, ATK, alive, broken, fights } from './combat.js';
import { ATTACK } from './intent.js';
import { isOut, WEAPONS } from './systems.js';
import { ammoAttack, AMMO_PER_SWEEP } from './supply.js';
import { atkMul } from './modules.js';
import { formAttack } from './formations.js';
import { atWar } from './nations.js';
import { INDIRECT } from './arms.js';
import { hitArea, gateOf, sizeOf } from './layout.js';
import { mayBombard } from './roe.js';
import type { World } from './world.js';

/** Integrity and structure health lost per point of attack, per sweep (30 game seconds). A platoon of tanks at full strength takes about an hour and a half to wreck a bare town. */
export const PLACE_INTEGRITY_K = 2, STRUCTURE_K = 8;
/** Walled compounds are shelled where the attackers stand: the gate, the middle of a wall, then the middle, in turn. */
const spot = (p: Parameters<typeof gateOf>[0], k: number): [number, number] => { const n = sizeOf(p); return k === 0 ? gateOf(p) : k === 1 ? [0, n >> 1] : [n >> 1, n >> 1]; };

/** Why unit u cannot fire on the place at `node` now (null if it can). */
export function placeFireWhy(w: World, u: number, node: number): string | null {
  const p = w.places.get(node); if (!w.nav || !p || p.owner < 0) return 'Nobody holds it.';
  if (p.owner === w.owner[u]) return 'It is yours.';
  if (!atWar(w, w.owner[u] as number, p.owner)) return 'Not at war with its holder.';
  if (!alive(w, u) || broken(w, u) || (w.carrier[u] as number) >= 0 || isOut(w, u, WEAPONS) || (w.ammo[u] as number) <= 0) return 'The unit cannot fire.';
  if (!fights(w.kind[u] as number) || INDIRECT[w.kind[u] as number] || (ATK[w.kind[u] as number] ?? 0) <= 0) return 'It has no direct fire.';
  if (!mayBombard(w, u)) return 'Its rules of engagement hold fire.';
  return null;
}

/** Units with an Attack mark on an enemy place that stand within reach of it fire on it. */
export function placeFire(w: World): void {
  const nav = w.nav; if (!nav) return;
  for (const [u, m] of [...w.intents].sort((a, b) => a[0] - b[0])) {
    if (m.k !== ATTACK || m.hunt !== undefined || u >= w.count) continue;
    const p = w.places.get(m.node); if (!p || placeFireWhy(w, u, m.node)) continue;
    if (Math.hypot((w.x[u] as number) - (nav.nodeX[m.node] as number), (w.y[u] as number) - (nav.nodeY[m.node] as number)) > ENGAGE_M) continue;
    if (p.integrity <= 0 && !p.lay?.length) continue;
    const hit = RATE * ENGAGE_EVERY * (ATK[w.kind[u] as number] as number) * ((w.str[u] as number) / 100) * formAttack(w, u) * atkMul(w, u) * ammoAttack(w.ammo[u] as number);
    p.integrity = Math.max(0, p.integrity - hit * PLACE_INTEGRITY_K);
    if (p.cmp && p.lay?.length) { const [x, y] = spot(p, Math.floor(w.tick / ENGAGE_EVERY) % 3); hitArea(p, x, y, 2, hit * STRUCTURE_K); }
    w.ammo[u] = Math.max(0, (w.ammo[u] as number) - AMMO_PER_SWEEP);
  }
}
