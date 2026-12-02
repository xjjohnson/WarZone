// Engagement and morale (design 3.1). Units within ENGAGE_M of an enemy exchange fire every tick. Damage falls on
// strength; losses, being outnumbered and being flanked wear down morale; a unit whose morale is gone is broken
// and no longer fights. Entrenching (standing still) multiplies defence up to ENTRENCH_MAX.
import { isAir, isShip, SAM, MISSILE, SPECIAL_FORCES, SENSOR_TEAM } from './nav.js';
import { contactsOf } from './sense.js';
import { placesTick } from './places.js';
import { ammoAttack, AMMO_PER_SWEEP, PARTS_PER_DAMAGE } from './supply.js';
import { hit, isOut, WEAPONS } from './systems.js';
import { formAttack } from './formations.js';
import { airWar, airVuln } from './airwar.js';
import { indirectFire, groundAA, vsMul } from './arms.js';
import { shoreFire } from './navy.js';
import { antiMissile, coastalFire } from './missiledef.js';
import { defMul, atkMul, moraleMul, blastMul } from './modules.js';
import { mayFire } from './roe.js';
import type { World } from './world.js';

export const ENGAGE_M = 3000;
/** Combat runs every ENGAGE_EVERY ticks (30 game seconds) and scales its effects to match, to keep the kernel cheap. */
export const ENGAGE_EVERY = 5;
/** Share of full strength lost per tick by an equal unit under fire from one equal enemy. */
export const RATE = 0.04;
/** Morale lost per point of strength lost, and the strength below which a unit is dead. */
export const MORALE_PER_STR = 0.9;
export const BROKEN = 15;
/** Ticks standing still to be fully dug in (2 hours) and the defence multiplier then. */
export const ENTRENCH_TICKS = 1200, ENTRENCH_MAX = 1.8;
/** Attack and defence by kind index (design 3.1; air and ships join in 3.3). */
export const ATK = [0.2, 1.6, 1, 0.4, 0, 0.2, 0, 0, 0, 0, 0.8, 1.8, 2.2, 0, 0, 0, 0, 1.1, 0.1, 0.1, 0, 0, 0.5, 0.2, 0.2, 0.1, 0.4, 0, 0, 0, 0, 0, 0, 1, 2.4, 0.3, 0.2, 1.2, 1.5, 2.6, 0, 0.3];
export const DEF = [0.5, 1.4, 1, 0.6, 0.5, 0.5, 1, 1, 1, 1, 0.7, 1.5, 0.8, 1, 1, 1, 1, 0.9, 0.5, 0.6, 0.4, 0.5, 0.5, 0.4, 0.4, 0.5, 0.8, 0.5, 0.4, 0.8, 1, 1, 1, 1, 1.8, 0.7, 0.5, 0.9, 1.2, 1.9, 0.6, 0.5];
/** Ships fight ships within this range (design 3.3); ground units fight ground units within ENGAGE_M. */
export const NAVAL_ENGAGE_M = 12000;
const rangeOf = (kind: number): number => (isShip(kind) ? NAVAL_ENGAGE_M : ENGAGE_M);

/** What the battle report shows (design 3.1 and the combat mockups): why a unit left the fight and what it cost. */
export interface BattleEvent {
  tick: number; unit: number; owner: number; kind: number;
  reason: 'destroyed' | 'shot down' | 'morale' | 'flanked' | 'out of supply' | 'disabled' | 'captured';
  /** For 'disabled': which system was knocked out (SYSTEM_NAMES). */
  system?: number;
  /** Multipliers that applied to the unit when it fell: entrenchment, frontage (1 = one side only, up to 2.5 when surrounded), supply (1 supplied, 0.5 starved). */
  mods: { entrench: number; frontage: number; supply: number };
  /** Strength points lost, split into killed, wounded (recoverable) and prisoners (only when surrounded). */
  killed: number; wounded: number; prisoners: number;
}
export const MAX_REPORTS = 200;

export const fights = (kind: number): boolean => kind < ATK.length && !isAir(kind) && kind !== SAM && (kind <= 5 || isShip(kind) || kind === SPECIAL_FORCES || kind >= SENSOR_TEAM);
export const alive = (w: World, i: number): boolean => (w.str[i] as number) > 0;
export const broken = (w: World, i: number): boolean => (w.mor[i] as number) <= BROKEN;
export const dugIn = (w: World, i: number): number => 1 + (ENTRENCH_MAX - 1) * Math.min(1, (w.still[i] as number) / ENTRENCH_TICKS);

export function engage(w: World): void {
  samFire(w);
  airWar(w);
  indirectFire(w);
  groundAA(w);
  shoreFire(w);
  antiMissile(w);
  coastalFire(w);
  const n = w.count, grid = new Map<number, number[]>(), key = (cx: number, cy: number): number => cx * 100003 + cy;
  for (let i = 0; i < n; i++) {
    const idle = !w.routes[i] && w.x[i] === w.tx[i] && w.y[i] === w.ty[i];
    w.still[i] = idle ? (w.still[i] as number) + ENGAGE_EVERY : 0;
    if (!fights(w.kind[i] as number) || !alive(w, i) || (w.carrier[i] as number) >= 0) continue;
    const cl = rangeOf(w.kind[i] as number), k = key(Math.floor((w.x[i] as number) / cl), Math.floor((w.y[i] as number) / cl)) * 2 + (isShip(w.kind[i] as number) ? 1 : 0);
    const l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]);
  }
  const loss = new Float32Array(n), mloss = new Float32Array(n), spreadOf = new Float32Array(n);
  const foes: number[] = [], fired = new Uint8Array(n);
  for (let e = 0; e < n; e++) {
    const k = w.kind[e] as number;
    if (!fights(k) || !alive(w, e) || (w.carrier[e] as number) >= 0) continue;
    const ex = w.x[e] as number, ey = w.y[e] as number, CELL = rangeOf(k), ship = isShip(k) ? 1 : 0, cx = Math.floor(ex / CELL), cy = Math.floor(ey / CELL);
    foes.length = 0;
    for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) for (const u of grid.get(key(cx + gx, cy + gy) * 2 + ship) ?? []) {
      if (w.owner[u] !== w.owner[e] && Math.hypot((w.x[u] as number) - ex, (w.y[u] as number) - ey) <= CELL) foes.push(u);
    }
    if (!foes.length) continue;
    // each enemy's fire is shared among the units it can reach; here e takes its share from every foe (equal split by distance-free rule)
    let dmg = 0, vx = 0, vy = 0;
    for (const u of foes) {
      if (broken(w, u) || isOut(w, u, WEAPONS) || !mayFire(w, u, e)) continue;
      dmg += RATE * (ATK[w.kind[u] as number] as number) * ((w.str[u] as number) / 100) * formAttack(w, u) * atkMul(w, u) * vsMul(w.kind[u] as number, k) * ammoAttack(w.ammo[u] as number) * ((w.sup[u] as number) <= 0 ? 0.5 : 1);
      if ((ATK[w.kind[u] as number] as number) > 0) fired[u] = 1;
      const d = Math.hypot((w.x[u] as number) - ex, (w.y[u] as number) - ey) || 1; vx += ((w.x[u] as number) - ex) / d; vy += ((w.y[u] as number) - ey) / d;
    }
    const per = dmg / Math.max(1, foes.length) * Math.min(foes.length, 3); // a crowd adds fire but with diminishing returns
    const taken = per / ((DEF[k] as number) * dugIn(w, e) * defMul(w, e));
    const spread = 1 - Math.hypot(vx, vy) / foes.length; // 0: all enemies on one side, towards 1: surrounded
    spreadOf[e] = spread; loss[e] = taken * ENGAGE_EVERY; mloss[e] = taken * ENGAGE_EVERY * MORALE_PER_STR * (1 + 1.5 * spread) * moraleMul(w, e);
  }
  placesTick(w, loss, ENGAGE_EVERY);
  for (let i = 0; i < n; i++) { if (fired[i]) w.ammo[i] = Math.max(0, (w.ammo[i] as number) - AMMO_PER_SWEEP); if (loss[i]) w.parts[i] = Math.max(0, (w.parts[i] as number) - (loss[i] as number) * PARTS_PER_DAMAGE); }
  for (let i = 0; i < n; i++) {
    if (loss[i]) {
      const wasOut = broken(w, i) || !alive(w, i);
      w.str[i] = Math.max(0, (w.str[i] as number) - (loss[i] as number)); w.mor[i] = Math.max(0, (w.mor[i] as number) - (mloss[i] as number));
      if (!wasOut && (broken(w, i) || !alive(w, i))) {
        const sp = spreadOf[i] as number, starved = (w.sup[i] as number) <= 0, lostStr = 100 - (w.str[i] as number), pris = sp > 0.5 && alive(w, i) ? 0.15 : 0;
        w.reports.push({ tick: w.tick, unit: i, owner: w.owner[i] as number, kind: w.kind[i] as number, reason: !alive(w, i) ? 'destroyed' : starved ? 'out of supply' : sp > 0.5 ? 'flanked' : 'morale',
          mods: { entrench: Math.round(dugIn(w, i) * 100) / 100, frontage: Math.round((1 + 1.5 * sp) * 100) / 100, supply: starved ? 0.5 : 1 },
          killed: Math.round(lostStr * (0.55 - pris)), wounded: Math.round(lostStr * 0.35), prisoners: Math.round(lostStr * (0.1 + pris)) * (sp > 0.5 ? 1 : 0) });
        if (w.reports.length > MAX_REPORTS) w.reports.shift();
      }
      if (alive(w, i)) {
        const s = hit(w, i, loss[i] as number, ATK[w.kind[i] as number] ?? 0);
        if (s >= 0) {
          const sp = spreadOf[i] as number;
          w.reports.push({ tick: w.tick, unit: i, owner: w.owner[i] as number, kind: w.kind[i] as number, reason: 'disabled', system: s, mods: { entrench: Math.round(dugIn(w, i) * 100) / 100, frontage: Math.round((1 + 1.5 * sp) * 100) / 100, supply: (w.sup[i] as number) <= 0 ? 0.5 : 1 }, killed: 0, wounded: 0, prisoners: 0 });
          if (w.reports.length > MAX_REPORTS) w.reports.shift();
        }
      }
    }
    else if (fights(w.kind[i] as number) && (w.mor[i] as number) < 100 && (w.sup[i] as number) > 0) w.mor[i] = Math.min(100, (w.mor[i] as number) + 0.02 * ENGAGE_EVERY);
  }
}

/** A SAM battery engages aircraft within this range that its radar holds a fresh contact on (terrain masks apply through the contact). */
export const SAM_RANGE_M = 60000;
/** Strength an aircraft loses per sweep (30 game seconds) from each battery that tracks it. */
export const SAM_DAMAGE = 8;
export function samFire(w: World): void {
  for (let s = 0; s < w.count; s++) {
    if (w.kind[s] !== SAM || !alive(w, s) || isOut(w, s, WEAPONS)) continue;
    for (const c of contactsOf(w, w.owner[s] as number).values()) {
      const u = c.unit;
      if (!alive(w, u) || !isAir(w.kind[u] as number) || w.tick - c.t > ENGAGE_EVERY + 1) continue;
      if (Math.hypot((w.x[u] as number) - (w.x[s] as number), (w.y[u] as number) - (w.y[s] as number)) <= SAM_RANGE_M) w.str[u] = Math.max(0, (w.str[u] as number) - SAM_DAMAGE * airVuln(w.kind[u] as number));
    }
  }
}

/** A cruise missile has little strength (a SAM sweep or two kills it) and, on reaching its target point, blasts everything within BLAST_M. */
export const BLAST_M = 1500, BLAST_DAMAGE = 45, MISSILE_STRENGTH = 10;
export const PLACE_BLAST_M = 2500, PLACE_BLAST_INTEGRITY = 12;
export function detonate(w: World): void {
  for (let m = 0; m < w.count; m++) {
    // a missile waiting on its launcher has no altitude yet: only a launched one (given a fly order) explodes on arrival
    if (w.kind[m] !== MISSILE || !alive(w, m) || (w.alt[m] as number) <= 0 || w.x[m] !== w.tx[m] || w.y[m] !== w.ty[m]) continue;
    const mx = w.x[m] as number, my = w.y[m] as number;
    for (let i = 0; i < w.count; i++) {
      if (i === m || !alive(w, i) || w.owner[i] === w.owner[m] || isAir(w.kind[i] as number)) continue;
      if (Math.hypot((w.x[i] as number) - mx, (w.y[i] as number) - my) <= BLAST_M) { const b = BLAST_DAMAGE * blastMul(w, i); w.str[i] = Math.max(0, (w.str[i] as number) - b); w.mor[i] = Math.max(0, (w.mor[i] as number) - b); }
    }
    if (w.nav) for (const [node, p] of w.places) if (Math.hypot((w.nav.nodeX[node] as number) - mx, (w.nav.nodeY[node] as number) - my) <= PLACE_BLAST_M) p.integrity = Math.max(0, p.integrity - PLACE_BLAST_INTEGRITY);
    w.str[m] = 0;
  }
}
