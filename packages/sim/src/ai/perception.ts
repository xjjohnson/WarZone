// Perceived strength (design 12.3). Every AI nation reads its neighbours from its own contact list, never from the truth:
// this file sees only a `Knowledge`, built by knowledge.ts, the single door between the AI and the world.
import { CAUTION } from './personality.js';
import type { Diplo } from './diplomacy.js';

/** One contact as the nation sees it. `nation` is who it belongs to as far as the nation can tell (-1 when it cannot). */
export interface Sighting {
  x: number; y: number; age: number; level: number; cat: number; kind: number; nation: number;
  /** The contact's track number in the nation's own list (what an order aims at). */
  id?: number;
}
/** Price and speed tables by kind and the value range of each category (a unit's worth is its price). */
export interface Tables {
  value: number[]; kmh: number[]; catKmh: number[];
  /** Value range [low, high] of a Classified contact by category index, and of a bare blip. */
  cat: [number, number][]; blip: [number, number];
}
export interface OwnUnit {
  id: number; kind: number; x: number; y: number; node: number; str: number; moving: boolean; fallback: number;
  /** Stocks in percent, and whether it is in a fight now. */
  fuel?: number; ammo?: number; engaged?: boolean;
  /** A based aircraft: sortie state (0 parked), mission and the unit or contact it is aimed at. */
  air?: { st: number; m: number; tgt: number };
  /** A ship: its naval order (0 none) and the harbour it lies docked at (-1 at sea). */
  naval?: number; docked?: number;
}
export interface OwnPlace { node: number; x: number; y: number; tier: number; levels: number[]; building: boolean; queued: number; integrity: number; /** 6.7: Unrest of a place it took (undefined once Secured or if never taken) and the ground strength it needs (a full foot unit is 25). */ unrest?: number; need: number }
export interface Own { units: OwnUnit[]; places: OwnPlace[]; funds: number; depots: number[]; techOptions: number[]; researching: boolean; taxRate: number; broke: boolean; /** Kinds its research has unlocked (for the air and sea layer; absent means all). */ unlocked?: number[] }
export interface Knowledge {
  me: number; tick: number;
  /** Nations that hold land (public knowledge), and where this nation's own places and units are. */
  nations: number[]; mine: [number, number][];
  /** What the nation's own units are worth. A nation knows its own forces. */
  ownPower: number;
  sightings: Sighting[];
  tables: Tables;
  /** Every tracked place, as the public sees it: where it is, who holds it and what it is worth (design 12.4 gain). */
  places: { node: number; x: number; y: number; owner: number; worth: number; tier: number }[];
  /** The nation's own forces and holdings (it knows its own), for the operational layer (design 12.8). */
  own: Own;
  /** Treaties and wars (public) and the nation's own memory of the others (design 13). */
  diplo: Diplo;
  /** A parade (design 6.4) the nation sees makes the target look stronger by this factor, fading to 1 as the parade ends. */
  show?: Map<number, number>;
  /** Strength of each nation's allies and guarantors that would join its side (zero until treaties exist), as far as this nation knows. */
  allyPower: Map<number, number>;
}

/** Contacts older than this many ticks may have moved on or been destroyed (matches the 12 hour forgetting time of contact lists). */
export const STALE_TICKS = 7200;
/** A unit counts as in reach when it can get to a place of ours within this many game hours by road (design 12.3), with a detour factor on the straight line. */
export const REACH_HOURS = 24, DETOUR = 1.3;
/** A unit that cannot move (SAM, radar) matters to an attacker only near us. */
export const STATIC_REACH_M = 150000;
const IDENTIFIED = 3, CLASSIFIED = 2;

/** With no contact at all, a nation guesses what a holder of those places could field: this many times their worth (in unit-price millions). */
export const CAPACITY_K = 3;
export const capacityOf = (k: Knowledge, target: number): number => CAPACITY_K * k.places.filter((p) => p.owner === target).reduce((a, p) => a + p.worth, 0);

export interface Perceived {
  /** Band of the target's strength in reach, from what is seen (the units' price in millions). */
  low: number; high: number;
  /** Single reading: the top of the band for a fully cautious nation, the midpoint for a reckless one. */
  perceived: number;
  /** Sightings that count, and whether the nation has any intelligence at all on the target. */
  seen: number; intel: boolean;
}

function band(t: Tables, s: Sighting): [number, number] {
  let lo: number, hi: number;
  if (s.level >= IDENTIFIED && s.kind >= 0) { lo = hi = t.value[s.kind] ?? 0; }
  else if (s.level >= CLASSIFIED && s.cat >= 0) [lo, hi] = t.cat[s.cat] ?? t.blip;
  else [lo, hi] = t.blip;
  // an old contact may have left or been destroyed: the floor sinks, the ceiling stays
  return [lo * Math.max(0, 1 - s.age / STALE_TICKS), hi];
}
function speed(t: Tables, s: Sighting): number {
  if (s.level >= IDENTIFIED && s.kind >= 0) return t.kmh[s.kind] ?? 40;
  if (s.level >= CLASSIFIED && s.cat >= 0) return t.catKmh[s.cat] ?? 40;
  return 40;
}
/** Is the sighting able to reach one of our places within REACH_HOURS (or, if it cannot move, is it near us)? */
export function inReach(k: Knowledge, s: Sighting): boolean {
  if (!k.mine.length) return true;
  let d = Infinity;
  for (const [x, y] of k.mine) d = Math.min(d, Math.hypot(s.x - x, s.y - y));
  const v = speed(k.tables, s);
  return v <= 0 ? d <= STATIC_REACH_M : (d * DETOUR) / 1000 / v <= REACH_HOURS;
}

/** The target's strength as `me` perceives it, for a nation with this much caution (design 12.3): perceived = high - (1 - caution) x (high - low) x 0.5. */
export function perceive(k: Knowledge, target: number, caution: number): Perceived {
  let low = 0, high = 0, seen = 0;
  for (const s of k.sightings) {
    if (s.nation !== target) continue;
    seen++;
    if (!inReach(k, s)) continue;
    const [lo, hi] = band(k.tables, s); low += lo; high += hi;
  }
  // no intelligence at all: hidden strength looks like uncertainty (design 12.3), a band from nothing up to what the target's places could field
  const f = k.show?.get(target) ?? 1;
  if (seen === 0) high = capacityOf(k, target) * (f > 1 ? f : 1);
  else { low *= f; high *= f; }
  return { low, high, perceived: high - (1 - caution) * (high - low) * 0.5, seen, intel: seen > 0 };
}
/** Same reading for a personality (an array of the six weights). */
export const perceiveAs = (k: Knowledge, target: number, t: readonly number[]): Perceived => perceive(k, target, t[CAUTION] as number);

/** Own power divided by the target's perceived power; Infinity when the target shows nothing at all. */
export const ratio = (k: Knowledge, p: Perceived): number => (p.perceived > 0 ? k.ownPower / p.perceived : Infinity);
