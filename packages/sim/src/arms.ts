// Wave 1 ground arms (build plan chunk 2): the anti-tank team, mortar, towed howitzer, short-range anti-air teams and
// the mobile anti-air gun. Numbers are rough on purpose and live in these tables so they are easy to tune.
//  - VS multiplies a unit's direct-fire attack against Soft and Hard targets (the Soft/Hard class table).
//  - INDIRECT units fire from beyond sight, but only at targets their side holds a fresh, classified contact on (a spotter).
//  - SHORT_AA units shoot aircraft that are low and close, on a fresh contact (a radar, a recon unit, a nearby friend).
import { RATE, ENGAGE_EVERY, DEF, dugIn, alive, broken } from './combat.js';
import { contactsOf, CLASSIFIED } from './sense.js';
import { isAir, SP_HOWITZER, ROCKET_ARTY } from './nav.js';
import { isOut, WEAPONS } from './systems.js';
import { ammoAttack, AMMO_PER_SWEEP } from './supply.js';
import { defMul, atkMul } from './modules.js';
import { lose, targetClass, airVuln } from './airwar.js';
import { mayBombard } from './roe.js';
import type { World } from './world.js';

export const AT_TEAM = 22, MORTAR = 23, HOWITZER = 24, MANPADS = 25, AA_GUN = 26;

/** Direct-fire multipliers [vs Soft, vs Hard] by attacker kind; kinds not listed use [1, 1]. */
export const VS: Record<number, [number, number]> = { [AT_TEAM]: [0.4, 6] };
export const vsMul = (attacker: number, target: number): number => (VS[attacker]?.[targetClass(target) === 1 ? 1 : 0] ?? 1);

/** Indirect fire: reach in metres and attack points; an armoured target takes only HARD_SHARE of it. */
export const INDIRECT: Record<number, { range: number; atk: number }> = { [MORTAR]: { range: 5000, atk: 0.9 }, [HOWITZER]: { range: 25000, atk: 1.4 }, [SP_HOWITZER]: { range: 35000, atk: 2 }, [ROCKET_ARTY]: { range: 70000, atk: 2.6 } };
/** Integrity an enemy place loses per sweep from this gun while a friendly unit is within SPOT_M of it, and the spotting distance. */
export const SIEGE: Record<number, number> = { [HOWITZER]: 0.3, [SP_HOWITZER]: 0.6, [ROCKET_ARTY]: 1 };
export const SPOT_M = 8000;
export const HARD_SHARE = 0.5;
/** Short-range anti-air: reach and the highest altitude (metres above sea level) it can hit, and strength taken off per sweep. */
export const SHORT_AA: Record<number, { range: number; ceiling: number; dmg: number }> = { [MANPADS]: { range: 4000, ceiling: 3500, dmg: 4 }, [AA_GUN]: { range: 5000, ceiling: 4500, dmg: 7 } };

export const ready = (w: World, u: number): boolean => alive(w, u) && !broken(w, u) && (w.carrier[u] as number) < 0 && !isOut(w, u, WEAPONS) && (w.ammo[u] as number) > 0;

/** Wear down enemy places within range, while a friendly unit stands within SPOT_M of the place to spot the fall of shot. */
export function siegeFire(w: World, a: number, range: number, siege: number): void {
  if (!siege || !w.nav) return;
  const owner = w.owner[a] as number, ax = w.x[a] as number, ay = w.y[a] as number;
  for (const [node, p] of w.places) {
    if (p.owner === owner || p.integrity <= 0) continue;
    const px = w.nav.nodeX[node] as number, py = w.nav.nodeY[node] as number;
    if (Math.hypot(px - ax, py - ay) > range) continue;
    let spotted = false;
    for (let u = 0; u < w.count && !spotted; u++) spotted = u !== a && w.owner[u] === owner && alive(w, u) && Math.hypot((w.x[u] as number) - px, (w.y[u] as number) - py) <= SPOT_M;
    if (spotted) { p.integrity = Math.max(0, p.integrity - siege * ((w.str[a] as number) / 100)); w.ammo[a] = Math.max(0, (w.ammo[a] as number) - AMMO_PER_SWEEP * 2); }
  }
}

export function indirectFire(w: World): void {
  for (let a = 0; a < w.count; a++) {
    const spec = INDIRECT[w.kind[a] as number]; if (!spec || !ready(w, a)) continue;
    if (!mayBombard(w, a)) continue;
    const ax = w.x[a] as number, ay = w.y[a] as number, owner = w.owner[a] as number;
    let best = -1, bestDmg = 0;
    const book = contactsOf(w, owner);
    /** A spotter holds it fresh and classified, it is an enemy on the ground in reach: the gun can hit it this sweep (its damage share), else 0. */
    const hittable = (c: { unit: number; level: number; t: number }): number => {
      const u = c.unit, k = w.kind[u] as number;
      if (!alive(w, u) || w.owner[u] === owner || c.level < CLASSIFIED || w.tick - c.t > ENGAGE_EVERY + 1 || isAir(k) || (w.carrier[u] as number) >= 0) return 0;
      if (Math.hypot((w.x[u] as number) - ax, (w.y[u] as number) - ay) > spec.range) return 0;
      return (targetClass(k) === 1 ? HARD_SHARE : 1) / ((DEF[k] as number) * dugIn(w, u) * defMul(w, u));
    };
    // a Target order (or an Attack on a contact) names the target: the gun fires at it whenever it can, and picks for itself only while it cannot
    const m = w.intents.get(a), aimed = m && m.hunt !== undefined ? book.get(m.hunt) : undefined;
    if (aimed) { const d = hittable(aimed); if (d > 0) { best = aimed.unit; bestDmg = d; } }
    if (best < 0) for (const c of book.values()) { const d = hittable(c); if (d > bestDmg) { best = c.unit; bestDmg = d; } }
    siegeFire(w, a, spec.range, SIEGE[w.kind[a] as number] ?? 0);
    if (best < 0) continue;
    lose(w, best, RATE * ENGAGE_EVERY * spec.atk * atkMul(w, a) * bestDmg * ((w.str[a] as number) / 100) * ammoAttack(w.ammo[a] as number), 'destroyed');
    w.ammo[a] = Math.max(0, (w.ammo[a] as number) - AMMO_PER_SWEEP * 2);
  }
}

export function groundAA(w: World): void {
  for (let a = 0; a < w.count; a++) {
    const spec = SHORT_AA[w.kind[a] as number]; if (!spec || !ready(w, a)) continue;
    const ax = w.x[a] as number, ay = w.y[a] as number;
    for (const c of contactsOf(w, w.owner[a] as number).values()) {
      const u = c.unit;
      if (!alive(w, u) || !isAir(w.kind[u] as number) || (w.alt[u] as number) <= 0 || (w.alt[u] as number) > spec.ceiling || w.tick - c.t > ENGAGE_EVERY + 1) continue;
      if (Math.hypot((w.x[u] as number) - ax, (w.y[u] as number) - ay) > spec.range) continue;
      lose(w, u, spec.dmg * airVuln(w.kind[u] as number) * ((w.str[a] as number) / 100), 'shot down');
      w.ammo[a] = Math.max(0, (w.ammo[a] as number) - AMMO_PER_SWEEP);
      break; // one target a sweep
    }
  }
}
