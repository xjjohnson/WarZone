// Wave 3 missile defence: the anti-missile battery and coastal missiles. Abstract game mechanics only: a battery gets a
// chance each sweep to knock down a cruise missile inside its reach, and coastal launchers sink ships they have spotted.
import { RATE, ENGAGE_EVERY, DEF, dugIn, alive } from './combat.js';
import { contactsOf, CLASSIFIED } from './sense.js';
import { isShip, MISSILE, ANTI_MISSILE, COASTAL_MISSILES } from './nav.js';
import { ammoAttack, AMMO_PER_SWEEP } from './supply.js';
import { defMul } from './modules.js';
import { lose } from './airwar.js';
import { ready } from './arms.js';
import { mayBombard } from './roe.js';
import type { World } from './world.js';

/** Interception: reach in metres and the chance per sweep (30 game seconds). A missile is in reach for about four sweeps, so 0.2 each is about 60 % overall. */
export const INTERCEPT = { range: 15000, chance: 0.2 };
/** Coastal missiles: reach in metres and attack points against ships. */
export const COASTAL = { range: 60000, atk: 3 };

export function antiMissile(w: World): void {
  for (let b = 0; b < w.count; b++) {
    if (w.kind[b] !== ANTI_MISSILE || !ready(w, b)) continue;
    const bx = w.x[b] as number, by = w.y[b] as number;
    for (const c of contactsOf(w, w.owner[b] as number).values()) {
      const m = c.unit;
      if (w.kind[m] !== MISSILE || !alive(w, m) || (w.alt[m] as number) <= 0 || w.owner[m] === w.owner[b] || w.tick - c.t > ENGAGE_EVERY + 1) continue;
      if (Math.hypot((w.x[m] as number) - bx, (w.y[m] as number) - by) > INTERCEPT.range) continue;
      w.ammo[b] = Math.max(0, (w.ammo[b] as number) - AMMO_PER_SWEEP * 2);
      if (w.rng.next() < INTERCEPT.chance * ((w.str[b] as number) / 100)) lose(w, m, 100, 'shot down');
      break; // one attempt a sweep
    }
  }
}

export function coastalFire(w: World): void {
  for (let a = 0; a < w.count; a++) {
    if (w.kind[a] !== COASTAL_MISSILES || !ready(w, a) || !mayBombard(w, a)) continue;
    const ax = w.x[a] as number, ay = w.y[a] as number, owner = w.owner[a] as number;
    let best = -1, bestDmg = 0;
    for (const c of contactsOf(w, owner).values()) {
      const u = c.unit, k = w.kind[u] as number;
      if (!alive(w, u) || w.owner[u] === owner || c.level < CLASSIFIED || w.tick - c.t > ENGAGE_EVERY + 1 || !isShip(k)) continue;
      if (Math.hypot((w.x[u] as number) - ax, (w.y[u] as number) - ay) > COASTAL.range) continue;
      const dmg = 1 / ((DEF[k] as number) * dugIn(w, u) * defMul(w, u));
      if (dmg > bestDmg) { best = u; bestDmg = dmg; }
    }
    if (best < 0) continue;
    lose(w, best, RATE * ENGAGE_EVERY * COASTAL.atk * bestDmg * ((w.str[a] as number) / 100) * ammoAttack(w.ammo[a] as number), 'destroyed');
    w.ammo[a] = Math.max(0, (w.ammo[a] as number) - AMMO_PER_SWEEP * 3);
  }
}
