// Ships hit the shore (build plan wave 3, Justin: "ships may hit land if within range"). A ship fires on enemy ground
// units that its side holds a fresh classified contact on, and wears down enemy places a friendly unit can spot.
import { RATE, ENGAGE_EVERY, DEF, dugIn, alive } from './combat.js';
import { contactsOf, CLASSIFIED } from './sense.js';
import { isAir, isShip, PATROL_BOAT, DESTROYER, CORVETTE, FRIGATE, CRUISER, SHIP_RANGES } from './nav.js';
import { ammoAttack, AMMO_PER_SWEEP } from './supply.js';
import { defMul, atkMul } from './modules.js';
import { lose, targetClass } from './airwar.js';
import { ready, siegeFire, HARD_SHARE } from './arms.js';
import { mayBombard } from './roe.js';
import type { World } from './world.js';

/** Shore bombardment by ship kind: reach in metres (from the one ship range table, SHIP_RANGES in nav.ts), attack points against ground units, integrity taken off a spotted place per sweep. */
const shore = (k: number): number => (SHIP_RANGES[k] as { shore: number }).shore;
export const SHORE: Record<number, { range: number; atk: number; siege: number }> = {
  [PATROL_BOAT]: { range: shore(PATROL_BOAT), atk: 0.4, siege: 0.1 },
  [DESTROYER]: { range: shore(DESTROYER), atk: 0.8, siege: 0.3 },
  [CORVETTE]: { range: shore(CORVETTE), atk: 0.6, siege: 0.2 },
  [FRIGATE]: { range: shore(FRIGATE), atk: 1, siege: 0.4 },
  [CRUISER]: { range: shore(CRUISER), atk: 1.6, siege: 0.8 },
};

export function shoreFire(w: World): void {
  for (let a = 0; a < w.count; a++) {
    const spec = SHORE[w.kind[a] as number]; if (!spec || !isShip(w.kind[a] as number) || !ready(w, a)) continue;
    if (!mayBombard(w, a)) continue;
    const ax = w.x[a] as number, ay = w.y[a] as number, owner = w.owner[a] as number;
    let best = -1, bestDmg = 0;
    for (const c of contactsOf(w, owner).values()) {
      const u = c.unit, k = w.kind[u] as number;
      if (!alive(w, u) || w.owner[u] === owner || c.level < CLASSIFIED || w.tick - c.t > ENGAGE_EVERY + 1 || isAir(k) || isShip(k) || (w.carrier[u] as number) >= 0) continue;
      if (Math.hypot((w.x[u] as number) - ax, (w.y[u] as number) - ay) > spec.range) continue;
      const dmg = (targetClass(k) === 1 ? HARD_SHARE : 1) / ((DEF[k] as number) * dugIn(w, u) * defMul(w, u));
      if (dmg > bestDmg) { best = u; bestDmg = dmg; }
    }
    siegeFire(w, a, spec.range, spec.siege);
    if (best < 0) continue;
    lose(w, best, RATE * ENGAGE_EVERY * spec.atk * atkMul(w, a) * bestDmg * ((w.str[a] as number) / 100) * ammoAttack(w.ammo[a] as number), 'destroyed');
    w.ammo[a] = Math.max(0, (w.ammo[a] as number) - AMMO_PER_SWEEP * 2);
  }
}
