// Engagement and morale (design 3.1). Units within ENGAGE_M of an enemy exchange fire every tick. Damage falls on
// strength; losses, being outnumbered and being flanked wear down morale; a unit whose morale is gone is broken
// and no longer fights. Entrenching (standing still) multiplies defence up to ENTRENCH_MAX.
import { isAir, isShip, SAM } from './nav.js';
import { contactsOf } from './sense.js';
import { placesTick } from './places.js';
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
export const ATK = [0.2, 1.6, 1, 0.4, 0, 0.2];
export const DEF = [0.5, 1.4, 1, 0.6, 0.5, 0.5];

export const fights = (kind: number): boolean => kind < ATK.length && !isAir(kind) && !isShip(kind) && kind !== SAM;
export const alive = (w: World, i: number): boolean => (w.str[i] as number) > 0;
export const broken = (w: World, i: number): boolean => (w.mor[i] as number) <= BROKEN;
export const dugIn = (w: World, i: number): number => 1 + (ENTRENCH_MAX - 1) * Math.min(1, (w.still[i] as number) / ENTRENCH_TICKS);

export function engage(w: World): void {
  samFire(w);
  const n = w.count, CELL = ENGAGE_M, grid = new Map<number, number[]>(), key = (cx: number, cy: number): number => cx * 100003 + cy;
  for (let i = 0; i < n; i++) {
    const idle = !w.routes[i] && w.x[i] === w.tx[i] && w.y[i] === w.ty[i];
    w.still[i] = idle ? (w.still[i] as number) + ENGAGE_EVERY : 0;
    if (!fights(w.kind[i] as number) || !alive(w, i)) continue;
    const k = key(Math.floor((w.x[i] as number) / CELL), Math.floor((w.y[i] as number) / CELL));
    const l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]);
  }
  const loss = new Float32Array(n), mloss = new Float32Array(n);
  const foes: number[] = [];
  for (let e = 0; e < n; e++) {
    const k = w.kind[e] as number;
    if (!fights(k) || !alive(w, e)) continue;
    const ex = w.x[e] as number, ey = w.y[e] as number, cx = Math.floor(ex / CELL), cy = Math.floor(ey / CELL);
    foes.length = 0;
    for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) for (const u of grid.get(key(cx + gx, cy + gy)) ?? []) {
      if (w.owner[u] !== w.owner[e] && Math.hypot((w.x[u] as number) - ex, (w.y[u] as number) - ey) <= ENGAGE_M) foes.push(u);
    }
    if (!foes.length) continue;
    // each enemy's fire is shared among the units it can reach; here e takes its share from every foe (equal split by distance-free rule)
    let dmg = 0, vx = 0, vy = 0;
    for (const u of foes) {
      if (broken(w, u)) continue;
      dmg += RATE * (ATK[w.kind[u] as number] as number) * ((w.str[u] as number) / 100);
      const d = Math.hypot((w.x[u] as number) - ex, (w.y[u] as number) - ey) || 1; vx += ((w.x[u] as number) - ex) / d; vy += ((w.y[u] as number) - ey) / d;
    }
    const per = dmg / Math.max(1, foes.length) * Math.min(foes.length, 3); // a crowd adds fire but with diminishing returns
    const taken = per / ((DEF[k] as number) * dugIn(w, e));
    const spread = 1 - Math.hypot(vx, vy) / foes.length; // 0: all enemies on one side, towards 1: surrounded
    loss[e] = taken * ENGAGE_EVERY; mloss[e] = taken * ENGAGE_EVERY * MORALE_PER_STR * (1 + 1.5 * spread);
  }
  placesTick(w, loss, ENGAGE_EVERY);
  for (let i = 0; i < n; i++) {
    if (loss[i]) { w.str[i] = Math.max(0, (w.str[i] as number) - (loss[i] as number)); w.mor[i] = Math.max(0, (w.mor[i] as number) - (mloss[i] as number)); }
    else if (fights(w.kind[i] as number) && (w.mor[i] as number) < 100) w.mor[i] = Math.min(100, (w.mor[i] as number) + 0.02 * ENGAGE_EVERY);
  }
}

/** A SAM battery engages aircraft within this range that its radar holds a fresh contact on (terrain masks apply through the contact). */
export const SAM_RANGE_M = 60000;
/** Strength an aircraft loses per sweep (30 game seconds) from each battery that tracks it. */
export const SAM_DAMAGE = 8;
export function samFire(w: World): void {
  for (let s = 0; s < w.count; s++) {
    if (w.kind[s] !== SAM || !alive(w, s)) continue;
    for (const c of contactsOf(w, w.owner[s] as number).values()) {
      const u = c.unit;
      if (!alive(w, u) || !isAir(w.kind[u] as number) || w.tick - c.t > ENGAGE_EVERY + 1) continue;
      if (Math.hypot((w.x[u] as number) - (w.x[s] as number), (w.y[u] as number) - (w.y[s] as number)) <= SAM_RANGE_M) w.str[u] = Math.max(0, (w.str[u] as number) - SAM_DAMAGE);
    }
  }
}
