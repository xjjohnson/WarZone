// Economy, part 1 (design 11.1, 11.2, 11.3): units cost upkeep scaled by readiness, places pay taxes, and a nation that
// cannot pay is bankrupt. Money is in millions, rates are per game day, and everything is settled once an hour.
// Only nations with a treasury (a `funds` entry) are on the books; the others are free, as in tests and sandbox setups.
import { upkeepOf } from './modules.js';
import { placeRep, placeTier, CORE, MID, SMALL, UNSETTLED_TAX } from './places.js';
import { fxOf } from './research.js';
import { financeMul } from './production.js';
import type { World } from './world.js';

const HOUR = 600;
/** Readiness (design 11.2): Reserve is cheap, slow to wake and hard to see; Combat burns fuel hard and is easy to see. */
export const RESERVE = 0, READY = 1, ALERT = 2, COMBAT = 3;
export const READINESS = ['Reserve', 'Ready', 'Alert', 'Combat'] as const;
export const READY_UPKEEP = [0.25, 1, 1.6, 2.2] as const;
export const READY_SIGNATURE = [0.5, 1, 1.25, 1.4] as const;
export const READY_BURN = [0, 1, 1, 1.25] as const;
export const READY_WHY = [
  'Reserve: a quarter of the upkeep and half as easy to see, but it will not move, and it needs 4 hours to wake up.',
  'Ready: normal upkeep and normal visibility.',
  'Alert: 1.6 times the upkeep, and 25 % easier to see.',
  'Combat: 2.2 times the upkeep, 40 % easier to see and 25 % more fuel burned.',
] as const;
/** Game hours a unit needs to come out of Reserve. */
export const WAKE_HOURS = 4;

/** Base upkeep per unit kind (same order as KINDS), millions per game day at Ready. */
export const UNIT_UPKEEP = [0.3, 1.5, 0.45, 0.5, 0.2, 0.4, 2, 4, 6, 2, 1.5, 5, 5, 0.5, 1, 8, 3, 1, 0.5, 1, 0.3, 0.8, 0.4, 0.35, 1, 0.27, 1.2, 1, 0.6, 3, 2.7, 5.5, 2.2, 1, 2.6, 2.2, 3, 2.5, 3.5, 7, 3, 4] as const;
export const upkeepKind = (kind: number): number => UNIT_UPKEEP[kind] ?? 0.5;

/** Taxes: millions per game day per thousand people in a city or town, and a flat sum for each kind of site. */
export const TAX_PER_1000 = 0.02;
// literal tiers (PORT 4, AIRFIELD 3, BASE 5): places.ts is part of an import cycle and may not be initialised yet
export const SITE_TAX: Record<number, number> = { 4: 1.5, 3: 0.5, 5: 0 };
/** Tax-rate settings (design 11.3): income scales with the rate, and locals are angered by high rates and soothed by low ones. */
export const TAX_RATES = [0.5, 0.75, 1, 1.25, 1.5] as const;
/** Local reputation points lost per game hour at a tax rate above 1, per 1.0 above (and gained below it, at 60 %). */
export const TAX_ANGER_PER_HOUR = 0.1;
export const taxRateOf = (w: World, owner: number): number => w.taxRate.get(owner) ?? 1;

/** Bankruptcy (design 11.3): after the first hour of unpaid bills, morale falls toward this floor and Alert or Combat is cancelled. */
export const BROKE_MORALE_FLOOR = 30, BROKE_MORALE_PER_HOUR = 1;
/**
 * A long shortfall is the only road to disbanding (Justin, 2026-12-03): the treasury never goes below zero and there are no loans. Unpaid bills first
 * slow the troops and wear their morale down; only after 7 straight game days broke does the weakest-spirited unit walk off, then one more a day.
 */
export const DISBAND_AFTER_HOURS = 168, DISBAND_EVERY_HOURS = 24;

/** Taxes of a port under enemy blockade (harbour.ts; kept here to avoid an import cycle). */
export const BLOCKADE_TAX = 0.5;
/** What a place pays in taxes per game day at tax rate 1: size, scaled by Integrity and the locals' view of its holder. */
export function placeTax(w: World, node: number): number {
  const nav = w.nav, p = w.places.get(node); if (!nav || !p || p.occ > 0) return 0;
  const tier = placeTier(nav, node);
  const base = tier === CORE || tier === MID || tier === SMALL ? (nav.nodePop?.[node] ?? 0) / 1000 * TAX_PER_1000 : (SITE_TAX[tier] ?? 0);
  return (p.un !== undefined ? UNSETTLED_TAX : 1) * ((p.blk ?? -1) > w.tick ? BLOCKADE_TAX : 1) * base * financeMul(p) * (p.integrity / 100) * (0.6 + 0.4 * (placeRep(w, node, p.owner) / 100));
}

export interface Ledger {
  /** Millions per game day. */
  tax: number; units: number; modules: number; net: number;
  /** Game days the treasury lasts at this rate (Infinity when the net is not negative). */
  days: number;
  /** Units on the books by readiness, and the upkeep each level costs (for the "why" lines). */
  byReadiness: number[]; upkeepByReadiness: number[];
}
/** A nation's daily ledger, computed from the world (nothing stored: it always matches the hourly settlement). */
export function ledgerOf(w: World, owner: number): Ledger {
  let tax = 0, units = 0, modules = 0;
  for (const [node, p] of w.places) if (p.owner === owner) tax += placeTax(w, node);
  tax *= taxRateOf(w, owner) * fxOf(w, owner, 'tax');
  const byReadiness = [0, 0, 0, 0], upkeepByReadiness = [0, 0, 0, 0];
  for (let u = 0; u < w.count; u++) {
    if (w.owner[u] !== owner || (w.str[u] as number) <= 0) continue;
    const r = w.ready[u] as number, c = upkeepKind(w.kind[u] as number) * (READY_UPKEEP[r] ?? 1);
    units += c * fxOf(w, owner, 'upkeep'); /* research lowers it */ byReadiness[r] = (byReadiness[r] ?? 0) + 1; upkeepByReadiness[r] = (upkeepByReadiness[r] ?? 0) + c * fxOf(w, owner, 'upkeep');
    modules += upkeepOf(w, u);
  }
  const net = tax - units - modules;
  return { tax, units, modules, net, days: net < 0 ? (w.funds.get(owner) ?? 0) / -net : Infinity, byReadiness, upkeepByReadiness };
}

/** Why a unit's readiness cannot be set to `level` right now, or null. */
export function readinessWhy(w: World, u: number, level: number): string | null {
  if (level < RESERVE || level > COMBAT) return 'No such readiness level.';
  if (level > READY && (w.broke.get(w.owner[u] as number) ?? 0) > 0) return 'The treasury is empty: bills are unpaid, so nothing can go on Alert.';
  return null;
}
/** Set a unit's readiness. Leaving Reserve starts the wake-up delay; stepping into it is at once. */
export function setReadiness(w: World, u: number, level: number): void {
  const old = w.ready[u] as number; if (level === old) return;
  w.ready[u] = level;
  w.wake[u] = old === RESERVE ? WAKE_HOURS * HOUR : 0;
}
/** A unit that is in Reserve or still waking cannot move. */
export const dormant = (w: World, u: number): boolean => w.ready[u] === RESERVE || (w.wake[u] as number) > 0;

/** Every tick: wake-ups count down. Every game hour: the books are settled for each nation with a treasury. */
export function economyTick(w: World): void {
  for (let u = 0; u < w.count; u++) if ((w.wake[u] as number) > 0) w.wake[u] = (w.wake[u] as number) - 1;
  if (w.tick % HOUR !== 0 || w.tick === 0) return;
  for (const owner of [...w.funds.keys()].sort((a, b) => a - b)) {
    const l = ledgerOf(w, owner), have = w.funds.get(owner) ?? 0, next = have + l.net / 24;
    if (next < 0) { w.funds.set(owner, 0); w.broke.set(owner, (w.broke.get(owner) ?? 0) + 1); }
    else { w.funds.set(owner, next); if (w.broke.has(owner)) w.broke.delete(owner); }
    // tax rate and the locals: a high rate wears their view of the holder down at every place the nation holds
    const rate = taxRateOf(w, owner);
    if (rate !== 1) {
      const delta = rate > 1 ? -(rate - 1) * TAX_ANGER_PER_HOUR : (1 - rate) * TAX_ANGER_PER_HOUR * 0.6;
      for (const [node, p] of [...w.places].sort((a, b) => a[0] - b[0])) {
        if (p.owner !== owner) continue;
        p.rep = { ...(p.rep ?? {}), [owner]: Math.max(0, Math.min(100, placeRep(w, node, owner) + delta)) };
      }
    }
    if ((w.broke.get(owner) ?? 0) > 0) {
      for (let u = 0; u < w.count; u++) {
        if (w.owner[u] !== owner || (w.str[u] as number) <= 0) continue;
        if ((w.ready[u] as number) > READY) w.ready[u] = READY;
        if ((w.mor[u] as number) > BROKE_MORALE_FLOOR) w.mor[u] = Math.max(BROKE_MORALE_FLOOR, (w.mor[u] as number) - BROKE_MORALE_PER_HOUR);
      }
      const hrs = w.broke.get(owner) as number;
      if (hrs >= DISBAND_AFTER_HOURS && (hrs - DISBAND_AFTER_HOURS) % DISBAND_EVERY_HOURS === 0) {
        let worst = -1; for (let u = 0; u < w.count; u++) if (w.owner[u] === owner && (w.str[u] as number) > 0 && (worst < 0 || (w.mor[u] as number) < (w.mor[worst] as number))) worst = u;
        if (worst >= 0) w.str[worst] = 0;
      }
    }
  }
}
