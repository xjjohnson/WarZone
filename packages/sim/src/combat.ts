// Engagement and morale (design 3.1). Units within ENGAGE_M of an enemy exchange fire every tick. Damage falls on
// strength; losses, being outnumbered and being flanked wear down morale; a unit whose morale is gone is broken
// and no longer fights. Entrenching (standing still) multiplies defence up to ENTRENCH_MAX.
import { spreadOf as groupSpread, GROUP_SPREAD } from './spread.js';
import { isAir, isShip, SAM, MISSILE, SPECIAL_FORCES, SENSOR_TEAM, SHIP_RANGES } from './nav.js';
import { isLow, SAM_LOW_M } from './sortie.js';
import { contactsOf } from './sense.js';
import { placesTick } from './places.js';
import { ammoAttack, AMMO_PER_SWEEP, PARTS_PER_DAMAGE } from './supply.js';
import { hit, isOut, WEAPONS } from './systems.js';
import { formAttack, topOf } from './formations.js';
import { airWar, airVuln } from './airwar.js';
import { indirectFire, groundAA, vsMul } from './arms.js';
import { shoreFire } from './navy.js';
import { placeFire } from './placefire.js';
import { antiMissile, coastalFire } from './missiledef.js';
import { defMul, atkMul, moraleMul, blastMul } from './modules.js';
import { mayFire } from './roe.js';
import { ROUND_TICKS, battleSweep, battleDue, partOf, markContact, disengage, engagedNow, losing, type Battle } from './rounds.js';
import type { World } from './world.js';

export const ENGAGE_M = 3000;
/** A formation fights as one (Justin 2026-12-03): members this close to a comrade in contact join the fight with their own fire, and the damage the group takes is shared out among them. A member further off has split away and is on its own. */
export const GROUP_M = 4000;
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
export const ATK = [0.2, 1.6, 1, 0.4, 0, 0.2, 0, 0, 0, 0, 1.0, 2.2, 2.6, 0, 0, 0, 0, 1.1, 0.1, 0.1, 0, 0, 0.5, 0.2, 0.2, 0.1, 0.4, 0, 0, 0, 0, 0, 0, 1, 2.4, 0.3, 0.2, 1.5, 1.9, 3.2, 0, 0.3];
export const DEF = [0.5, 1.4, 1, 0.6, 0.5, 0.5, 1, 1, 1, 1, 0.7, 1.5, 0.8, 1, 1, 1, 1, 0.9, 0.5, 0.6, 0.4, 0.5, 0.5, 0.4, 0.4, 0.5, 0.8, 0.5, 0.4, 0.8, 1, 1, 1, 1, 1.8, 0.7, 0.5, 0.9, 1.2, 1.9, 0.6, 0.5];
/** Ships fight ships within this range (design 3.3); ground units fight ground units within ENGAGE_M. */
export const NAVAL_ENGAGE_M = 12000;
/** Ships reach other ships as far as their guns and missiles go (nav.ts SHIP_RANGES), but past NAVAL_ENGAGE_M only at what their side sees: a fresh contact. */
const NAVAL_CELL = Math.max(NAVAL_ENGAGE_M, ...Object.values(SHIP_RANGES).map((r) => r.sea));
/** Grid cell for the contact sweep: the longest reach in that layer, so a group's longer reach (spread.ts) still finds its foes in the 3 by 3 cells. */
const rangeOf = (kind: number): number => (isShip(kind) ? NAVAL_CELL : ENGAGE_M * GROUP_SPREAD.reachMax * GROUP_SPREAD.sensorReach);
/** Contacts this fresh count as seen for a ship's long shot. */
export const SHIP_SEEN_TICKS = 30;
/** Can ship u fire on ship e: in its reach and either close or held as a fresh contact by u's side? */
export function shipHits(w: World, u: number, e: number): boolean {
  const d = Math.hypot((w.x[u] as number) - (w.x[e] as number), (w.y[u] as number) - (w.y[e] as number));
  if (d > Math.max(NAVAL_ENGAGE_M, SHIP_RANGES[w.kind[u] as number]?.sea ?? 0)) return false;
  if (d <= NAVAL_ENGAGE_M) return true;
  const c = contactsOf(w, w.owner[u] as number).get(e); return !!c && w.tick - c.t <= SHIP_SEEN_TICKS;
}

/** What the battle report shows (design 3.1 and the combat mockups): why a unit left the fight and what it cost. */
export interface BattleEvent {
  tick: number; unit: number; owner: number; kind: number;
  /** Where the unit stood (metres), so the map can mark a loss where it happened. */
  x?: number; y?: number;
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
  placeFire(w);
  groundAA(w);
  shoreFire(w);
  antiMissile(w);
  coastalFire(w);
  const n = w.count, grid = new Map<number, number[]>(), key = (cx: number, cy: number): number => cx * 100003 + cy, reach = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const idle = !w.routes[i] && w.x[i] === w.tx[i] && w.y[i] === w.ty[i];
    w.still[i] = idle ? (w.still[i] as number) + ENGAGE_EVERY : 0;
    if (!fights(w.kind[i] as number) || !alive(w, i) || (w.carrier[i] as number) >= 0) continue;
    reach[i] = isShip(w.kind[i] as number) ? NAVAL_ENGAGE_M : ENGAGE_M * groupSpread(w, i).reach; // a bigger group spreads out and reaches farther (spread.ts)
    const cl = rangeOf(w.kind[i] as number), k = key(Math.floor((w.x[i] as number) / cl), Math.floor((w.y[i] as number) / cl)) * 2 + (isShip(w.kind[i] as number) ? 1 : 0);
    const l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]);
  }
  const loss = new Float32Array(n), mloss = new Float32Array(n), spreadOf = new Float32Array(n);
  // Battles run in rounds (rounds.ts): contact is seen every sweep and holds units in place, but the hits land together once a round.
  const pairs: number[] = [], contact = new Uint8Array(n);
  const foes: number[] = [], fired = new Uint8Array(n), fl: number[][] = [], fe: number[] = [], joined = new Uint8Array(n);
  for (let e = 0; e < n; e++) {
    const k = w.kind[e] as number;
    if (!fights(k) || !alive(w, e) || (w.carrier[e] as number) >= 0) continue;
    const ex = w.x[e] as number, ey = w.y[e] as number, CELL = rangeOf(k), ship = isShip(k) ? 1 : 0, cx = Math.floor(ex / CELL), cy = Math.floor(ey / CELL);
    foes.length = 0;
    for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) for (const u of grid.get(key(cx + gx, cy + gy) * 2 + ship) ?? []) {
      if (w.owner[u] === w.owner[e]) continue;
      if (ship ? shipHits(w, u, e) || shipHits(w, e, u) : Math.hypot((w.x[u] as number) - ex, (w.y[u] as number) - ey) <= (reach[u] as number)) foes.push(u);
    }
    if (!foes.length) continue;
    contact[e] = 1; markContact(w, e); for (const u of foes) if (u > e) pairs.push(e, u); else pairs.push(u, e);
    fl[e] = foes.slice(); fe.push(e);
  }
  // A formation attacks as one: members near a comrade in contact join the same fight, so the group's firepower adds up.
  for (let k = 0, nc = fe.length; k < nc; k++) {
    const e = fe[k] as number, f = topOf(w, e); if (!f || f.units.length < 2) continue;
    for (const m of f.units) {
      if (contact[m] || !fights(w.kind[m] as number) || !alive(w, m) || (w.carrier[m] as number) >= 0 || isShip(w.kind[m] as number) !== isShip(w.kind[e] as number)) continue;
      if (Math.hypot((w.x[m] as number) - (w.x[e] as number), (w.y[m] as number) - (w.y[e] as number)) > GROUP_M) continue;
      contact[m] = 1; joined[m] = 1; markContact(w, m); fl[m] = (fl[e] as number[]).slice(); fe.push(m);
      for (const u of fl[m] as number[]) { if (u > m) pairs.push(m, u); else pairs.push(u, m); (fl[u] ??= []).push(m); } // the foe now takes this member's fire too
    }
  }
  // The round's damage is worked out twice, from the strengths at the start and from the strengths the first pass leaves, and averaged (Heun's method),
  // so a unit that is dying during the round does not fire at full strength for all fifteen minutes.
  const bo: Map<number, Battle> = battleSweep(w, pairs), part = (u: number): number => { const b = bo.get(u); return b ? partOf(w, b, u) : 1; };
  const due = (u: number): boolean => { const b = bo.get(u); return !!b && battleDue(w, b); };
  const calc = (e: number, S: Float32Array, mark: boolean): [number, number] => {
    const k = w.kind[e] as number, ex = w.x[e] as number, ey = w.y[e] as number, list = fl[e] as number[];
    // each enemy's fire is shared among the units it can reach; here e takes its share from every foe (equal split by distance-free rule)
    let dmg = 0, vx = 0, vy = 0;
    for (const u of list) {
      if (broken(w, u) || isOut(w, u, WEAPONS) || !mayFire(w, u, e) || (isShip(k) && !shipHits(w, u, e))) continue;
      dmg += RATE * (ATK[w.kind[u] as number] as number) * ((S[u] as number) / 100) * part(u) * formAttack(w, u) * atkMul(w, u) * vsMul(w.kind[u] as number, k) * ammoAttack(w.ammo[u] as number) * ((w.sup[u] as number) <= 0 ? 0.5 : 1);
      if (mark && (ATK[w.kind[u] as number] as number) > 0) fired[u] = 1;
      const d = Math.hypot((w.x[u] as number) - ex, (w.y[u] as number) - ey) || 1; vx += ((w.x[u] as number) - ex) / d; vy += ((w.y[u] as number) - ey) / d;
    }
    const per = dmg / Math.max(1, list.length) * Math.min(list.length, 3); // a crowd adds fire but with diminishing returns
    return [per / ((DEF[k] as number) * dugIn(w, e) * defMul(w, e)), 1 - Math.hypot(vx, vy) / list.length]; // taken per tick, and the spread: 0 all enemies on one side, towards 1 surrounded
  };
  const fd = fe.filter((u) => due(u) && !joined[u]); // a member that joined only fires: the hits its group takes are the ones its comrades in contact take, shared out below
  if (fd.length) {
    const first = new Float32Array(n), S2 = Float32Array.from(w.str.subarray(0, n));
    for (const e of fd) { const [t] = calc(e, w.str, true); first[e] = t; }
    for (const e of fd) S2[e] = Math.max(0, (w.str[e] as number) - (first[e] as number) * ROUND_TICKS);
    for (const e of fd) {
      const [t2, spread] = calc(e, S2, false), taken = ((first[e] as number) + t2) / 2;
      const pe = part(e); spreadOf[e] = spread; loss[e] = taken * ROUND_TICKS * pe; mloss[e] = taken * ROUND_TICKS * pe * MORALE_PER_STR * (1 + 1.5 * spread) * moraleMul(w, e);
    }
  }
  shareDamage(w, loss, mloss, contact);
  placesTick(w, loss, ENGAGE_EVERY);
  for (let i = 0; i < n; i++) { if (fired[i]) w.ammo[i] = Math.max(0, (w.ammo[i] as number) - AMMO_PER_SWEEP * (ROUND_TICKS / ENGAGE_EVERY)); if (loss[i]) w.parts[i] = Math.max(0, (w.parts[i] as number) - (loss[i] as number) * PARTS_PER_DAMAGE); }
  for (let i = 0; i < n; i++) {
    if (loss[i]) {
      const wasOut = broken(w, i) || !alive(w, i);
      w.str[i] = Math.max(0, (w.str[i] as number) - (loss[i] as number)); w.mor[i] = Math.max(0, (w.mor[i] as number) - (mloss[i] as number));
      if (!wasOut && (broken(w, i) || !alive(w, i))) {
        const sp = spreadOf[i] as number, starved = (w.sup[i] as number) <= 0, lostStr = 100 - (w.str[i] as number), pris = sp > 0.5 && alive(w, i) ? 0.15 : 0;
        w.reports.push({ tick: w.tick, unit: i, owner: w.owner[i] as number, kind: w.kind[i] as number, x: Math.round(w.x[i] as number), y: Math.round(w.y[i] as number), reason: !alive(w, i) ? 'destroyed' : starved ? 'out of supply' : sp > 0.5 ? 'flanked' : 'morale',
          mods: { entrench: Math.round(dugIn(w, i) * 100) / 100, frontage: Math.round((1 + 1.5 * sp) * 100) / 100, supply: starved ? 0.5 : 1 },
          killed: Math.round(lostStr * (0.55 - pris)), wounded: Math.round(lostStr * 0.35), prisoners: Math.round(lostStr * (0.1 + pris)) * (sp > 0.5 ? 1 : 0) });
        if (w.reports.length > MAX_REPORTS) w.reports.shift();
      }
      if (alive(w, i)) {
        const s = hit(w, i, loss[i] as number, ATK[w.kind[i] as number] ?? 0);
        if (s >= 0) {
          const sp = spreadOf[i] as number;
          w.reports.push({ tick: w.tick, unit: i, owner: w.owner[i] as number, kind: w.kind[i] as number, x: Math.round(w.x[i] as number), y: Math.round(w.y[i] as number), reason: 'disabled', system: s, mods: { entrench: Math.round(dugIn(w, i) * 100) / 100, frontage: Math.round((1 + 1.5 * sp) * 100) / 100, supply: (w.sup[i] as number) <= 0 ? 0.5 : 1 }, killed: 0, wounded: 0, prisoners: 0 });
          if (w.reports.length > MAX_REPORTS) w.reports.shift();
        }
      }
    }
    else if (!contact[i] && fights(w.kind[i] as number) && (w.mor[i] as number) < 100 && (w.sup[i] as number) > 0) w.mor[i] = Math.min(100, (w.mor[i] as number) + 0.02 * ENGAGE_EVERY);
  }
  // the end of a round is when a unit decides to break off: a broken unit flees, and one under its fall-back percent drives back to a depot
  for (let i = 0; i < n; i++) if (contact[i] && due(i) && alive(w, i) && engagedNow(w, i) && (broken(w, i) || ((w.fallback[i] as number) > 0 && (w.str[i] as number) < (w.fallback[i] as number) && losing(w, i)))) disengage(w, i);
}

/**
 * Shared damage: the hits a formation takes are spread over all its members in the fight, so it is not picked off one platoon at a time. A member that can take
 * less than its share (it has little strength left) takes what it has and the rest goes to the others. Morale loss is shared the same way. A formation that
 * has been split, or a member that has drifted out of contact, is on its own.
 */
export function shareDamage(w: World, loss: Float32Array, mloss: Float32Array, contact: Uint8Array): void {
  const seen = new Set<number>();
  for (let i = 0; i < w.count; i++) {
    if (!loss[i] || !contact[i]) continue;
    const f = topOf(w, i); if (!f || seen.has(f.id)) continue; seen.add(f.id);
    const mem = f.units.filter((m) => m < w.count && contact[m] && alive(w, m)).sort((a, b) => (w.str[a] as number) - (w.str[b] as number) || a - b);
    if (mem.length < 2) continue;
    let l = 0, ml = 0; for (const m of mem) { l += loss[m] as number; ml += mloss[m] as number; }
    for (let k = 0; k < mem.length; k++) { const m = mem[k] as number, take = Math.min(w.str[m] as number, l / (mem.length - k)); loss[m] = take; l -= take; mloss[m] = ml / mem.length; }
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
      if (!alive(w, u) || !isAir(w.kind[u] as number) || (w.alt[u] as number) <= 0 || w.tick - c.t > ENGAGE_EVERY + 1) continue;
      if (Math.hypot((w.x[u] as number) - (w.x[s] as number), (w.y[u] as number) - (w.y[s] as number)) <= (isLow(w, u) ? SAM_LOW_M : SAM_RANGE_M)) w.str[u] = Math.max(0, (w.str[u] as number) - SAM_DAMAGE * airVuln(w.kind[u] as number));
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
