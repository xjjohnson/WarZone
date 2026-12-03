// Equipment modules and aircraft loadouts (design 8.0, roadmap chunk 3.4).
// Ground units and ships carry 1 or 2 module slots; a module is fitted at a place their nation holds (a city or
// military base, a port for ships), costs money, takes game hours and adds upkeep. Aircraft pick a named loadout
// preset at an airfield, which takes rearm time. Generic role names only.
import { isShip, FIGHTER, BOMBER, SUBMARINE, ATTACK_HELI, MULTIROLE, CAS_JET } from './nav.js';
import type { World } from './world.js';
import { formSpeed } from './formations.js';
import { placeTier, CORE, MID, BASE, PORT } from './places.js';

export interface Module {
  name: string; for: 'ground' | 'ship' | 'both' | 'radar';
  /** Price in millions, fitting time in game hours, upkeep in millions per game day. */
  cost: number; hours: number; upkeep: number;
  /** What it does, for the card. */
  why: string;
  /** Stat multipliers while fitted (design 8.0): attack, defence, speed, sight, signature, fuel range. */
  fx?: Partial<Record<'atk' | 'def' | 'speed' | 'sight' | 'sig' | 'range', number>>;
}
export const NONE = 0, RECON_MAST = 1, JAMMER = 2, ANTI_DRONE = 3, ARMOUR_KIT = 4, PLOUGH = 5, BRIDGING = 6, MEDIC = 7, RELAY_KIT = 8, DECOY_EMITTER = 9, SONAR = 10, POINT_DEFENCE = 11, FUEL_TANKS = 12, RADAR_ANTENNA = 13, HEAVY_WEAPONS = 14, FIRE_CONTROL = 15, ENGINE_KIT = 16, CAMO_NET = 17;
export const MODULES: Module[] = [
  { name: 'Empty', for: 'both', cost: 0, hours: 0, upkeep: 0, why: '' },
  { name: 'Recon mast', for: 'ground', cost: 15, hours: 4, upkeep: 0.2, why: 'Sight +50 %, but it stands out a little more (signature +10 %).', fx: { sight: 1.5, sig: 1.1 } },
  { name: 'Jammer', for: 'both', cost: 30, hours: 6, upkeep: 0.5, why: 'On Active it cuts enemy links within 15 km, and enemy EW can hear it from 30 km.' },
  { name: 'Anti-drone kit', for: 'ground', cost: 20, hours: 4, upkeep: 0.3, why: 'Shoots down incoming drones and missiles: blast damage halved.' },
  { name: 'Extra armour', for: 'ground', cost: 25, hours: 8, upkeep: 0.3, why: 'Defence +25 %, speed -10 %.', fx: { def: 1.25, speed: 0.9 } },
  { name: 'Mine plough', for: 'ground', cost: 10, hours: 4, upkeep: 0.1, why: 'Breaches obstacles: off-road speed +25 %.' },
  { name: 'Bridging kit', for: 'ground', cost: 25, hours: 6, upkeep: 0.3, why: 'Crosses blown bridges at a quarter of road speed.' },
  { name: 'Medic team', for: 'both', cost: 10, hours: 3, upkeep: 0.2, why: 'Wounded return: +0.5 % strength an hour while it has rations, and morale falls 15 % slower under fire.' },
  { name: 'Radio relay', for: 'both', cost: 10, hours: 3, upkeep: 0.2, why: 'Links your units within 40 km, like a relay unit.' },
  { name: 'Decoy emitter', for: 'both', cost: 8, hours: 2, upkeep: 0.1, why: 'On Active it sounds like a radar to enemy EW from 40 km, to draw their attention.' },
  { name: 'Sonar array', for: 'ship', cost: 30, hours: 8, upkeep: 0.4, why: 'Finds submarines at twice the range.' },
  { name: 'Point defence', for: 'ship', cost: 35, hours: 8, upkeep: 0.5, why: 'Close-in guns: missile blast damage cut by 60 %.' },
  { name: 'Extra fuel tanks', for: 'both', cost: 8, hours: 2, upkeep: 0.1, why: 'Range +40 % (fuel lasts longer), signature +5 %.', fx: { sig: 1.05, range: 1.4 } },
  { name: 'Long-range antenna', for: 'radar', cost: 40, hours: 6, upkeep: 0.5, why: 'A mobile radar reaches 30 % farther, and enemy receivers hear it from 30 % farther too.', fx: { sight: 1.3 } },
  { name: 'Heavy weapons', for: 'both', cost: 30, hours: 6, upkeep: 0.4, why: 'A bigger gun: attack +25 %, but it is a little louder (signature +5 %).', fx: { atk: 1.25, sig: 1.05 } },
  { name: 'Fire control', for: 'both', cost: 25, hours: 5, upkeep: 0.3, why: 'Sights and a ballistic computer: attack +12 % and sight +15 %.', fx: { atk: 1.12, sight: 1.15 } },
  { name: 'Engine upgrade', for: 'both', cost: 20, hours: 5, upkeep: 0.3, why: 'A stronger engine: speed +15 %, but it burns more fuel (range -10 %).', fx: { speed: 1.15, range: 0.9 } },
  { name: 'Camouflage net', for: 'ground', cost: 8, hours: 2, upkeep: 0.1, why: 'Harder to spot: signature -20 %.', fx: { sig: 0.8 } },
];
/** Module slots by unit kind (design 8.0: 1 or 2 on ground units and ships; none on aircraft, missiles, decoys and fixed sites). */
export const SLOTS: Record<number, number> = { 0: 1, 1: 2, 2: 1, 3: 1, 5: 1, 10: 1, 11: 2, 12: 1, 17: 1, 18: 1, 19: 2, 20: 1, 21: 1, 14: 1, 15: 1, 27: 1, 33: 2, 34: 2, 35: 1, 36: 1, 37: 1, 38: 2, 39: 2, 40: 1, 41: 1 };
/** A unit refits within this distance of the place. Removing a module takes this long and refunds this share. */
export const FIT_M = 3000, REMOVE_HOURS = 1, REMOVE_REFUND = 0.5;
export const MODULE_JAM_M = 15000, MODULE_RELAY_M = 40000, DECOY_EMIT_M = 40000;
const HOUR = 600;

/** Aircraft loadout presets: attack against Soft, Hard, Air and Naval targets (for the air war), sight and range factors, rearm hours. */
export interface Loadout { name: string; atk: [number, number, number, number]; sight: number; range: number; why: string }
export const LOADOUTS: Record<number, Loadout[]> = {
  [FIGHTER]: [
    { name: 'Air-to-air', atk: [0, 0, 24, 0], sight: 1, range: 1, why: 'Missiles for air combat.' },
    { name: 'Strike', atk: [12, 10, 6, 4], sight: 1, range: 0.85, why: 'Bombs for ground targets; shorter reach.' },
    { name: 'Recon pod', atk: [0, 0, 6, 0], sight: 2, range: 1, why: 'Cameras: sight doubled, little to fight with.' },
    { name: 'Long range', atk: [0, 0, 16, 0], sight: 1, range: 1.5, why: 'Drop tanks: range +50 %, fewer missiles.' },
    { name: 'Anti-radar', atk: [0, 0, 4, 0], sight: 1, range: 0.9, why: 'Homing missiles that fly at any radar or decoy emitter that is radiating within 40 km. A radar on Silent, or a packed one, cannot be hit.' },
  ],
  [BOMBER]: [
    { name: 'Strike', atk: [30, 26, 0, 8], sight: 1, range: 1, why: 'A heavy load for ground targets.' },
    { name: 'Anti-ship', atk: [4, 4, 0, 32], sight: 1, range: 0.9, why: 'Anti-ship missiles.' },
    { name: 'Long range', atk: [18, 14, 0, 4], sight: 1, range: 1.5, why: 'Extra fuel: range +50 %, lighter load.' },
  ],
};
LOADOUTS[ATTACK_HELI] = [
  { name: 'Anti-armour', atk: [8, 20, 2, 4], sight: 1, range: 1, why: 'Guided missiles for vehicles; weak against infantry and ships.' },
  { name: 'Support', atk: [16, 10, 3, 2], sight: 1, range: 1, why: 'Rockets and guns for troops in the open.' },
];
LOADOUTS[MULTIROLE] = [
  { name: 'Air-to-air', atk: [0, 0, 20, 4], sight: 1, range: 1, why: 'Missiles for air combat.' },
  { name: 'Strike', atk: [10, 10, 6, 6], sight: 1, range: 0.9, why: 'A mixed load for ground targets and some self-defence.' },
  { name: 'Anti-ship', atk: [2, 2, 2, 16], sight: 1, range: 0.9, why: 'Anti-ship missiles.' },
];
LOADOUTS[CAS_JET] = [
  { name: 'Close support', atk: [18, 16, 2, 4], sight: 1, range: 1, why: 'Bombs and cannon for troops and vehicles near the front.' },
  { name: 'Anti-armour', atk: [8, 22, 0, 2], sight: 1, range: 1, why: 'Heavy anti-vehicle load.' },
];
export const REARM_HOURS: Record<number, number> = { [FIGHTER]: 1, [BOMBER]: 2, [ATTACK_HELI]: 1, [MULTIROLE]: 1, [CAS_JET]: 1 };

export const slotsOf = (kind: number): number => SLOTS[kind] ?? 0;
export const has = (w: World, u: number, m: number): boolean => w.mods[u * 2] === m || w.mods[u * 2 + 1] === m;
/** Kinds with a gun worth upgrading (attack modules fit only these). */
export const ARMED = new Set([1, 2, 10, 11, 12, 17, 22, 23, 24, 25, 26, 33, 34, 35, 36, 37, 38, 39, 41]);
export const fits = (kind: number, m: number): boolean => { const f = MODULES[m]?.for; return !!f && slotsOf(kind) > 0 && (!MODULES[m]?.fx?.atk || ARMED.has(kind)) && (f === 'radar' ? kind === 14 || kind === 15 : f === 'both' || (f === 'ship') === isShip(kind)); };
export const loadoutOf = (w: World, u: number): Loadout | undefined => LOADOUTS[w.kind[u] as number]?.[w.load[u] as number];

/** Product of one effect across the fitted modules (design 8.0). */
export const fxMods = (m0: number, m1: number, key: 'atk' | 'def' | 'speed' | 'sight' | 'sig' | 'range'): number => (MODULES[m0]?.fx?.[key] ?? 1) * (MODULES[m1]?.fx?.[key] ?? 1);
const fxu = (w: World, u: number, key: 'atk' | 'def' | 'speed' | 'sight' | 'sig' | 'range'): number => fxMods(w.mods[u * 2] as number, w.mods[u * 2 + 1] as number, key);
/** Effect multipliers from fitted modules and the loadout. */
export function sightMul(w: World, u: number): number { return fxu(w, u, 'sight') * (loadoutOf(w, u)?.sight ?? 1); }
export function sigMul(w: World, u: number): number { return fxu(w, u, 'sig'); }
export const defMul = (w: World, u: number): number => fxu(w, u, 'def');
export const atkMul = (w: World, u: number): number => fxu(w, u, 'atk');
/** Unpaid bills slow every unit of the nation: 2 % a game hour of bankruptcy, down to half speed (design 11.3, Justin 2026-12-03). */
export const brokeSpeed = (hours: number): number => (hours > 0 ? Math.max(0.5, 1 - 0.02 * hours) : 1);
export const speedMul = (w: World, u: number): number => fxu(w, u, 'speed') * formSpeed(w, u) * (w.broke.size ? brokeSpeed(w.broke.get(w.owner[u] as number) ?? 0) : 1);
export const offroadMul = (w: World, u: number): number => (has(w, u, PLOUGH) ? 1.25 : 1);
export const burnMul = (w: World, u: number): number => 1 / fxu(w, u, 'range');
export const moraleMul = (w: World, u: number): number => (has(w, u, MEDIC) ? 0.85 : 1);
export const blastMul = (w: World, u: number): number => (has(w, u, POINT_DEFENCE) ? 0.4 : has(w, u, ANTI_DRONE) ? 0.5 : 1);
export const sonarMul = (w: World, observer: number, target: number): number => (w.kind[target] === SUBMARINE && has(w, observer, SONAR) ? 2 : 1);

/** Where a unit can refit: the node of a place its nation holds of the right tier within FIT_M, or -1. */
export function fitPlace(w: World, u: number): number {
  const nav = w.nav; if (!nav) return -1;
  const x = w.x[u] as number, y = w.y[u] as number, o = w.owner[u] as number, ship = isShip(w.kind[u] as number);
  let best = -1, bd = FIT_M;
  for (const [node, p] of w.places) {
    if (p.owner !== o) continue;
    const dx = (nav.nodeX[node] as number) - x; if (Math.abs(dx) > bd) continue;
    const d = Math.hypot(dx, (nav.nodeY[node] as number) - y); if (d > bd) continue;
    const t = placeTier(nav, node);
    if (ship ? t === PORT : t === CORE || t === MID || t === BASE) { best = node; bd = d; }
  }
  return best;
}
/** Why a module cannot be fitted or removed now, or '' when it can. */
export function fitWhy(w: World, u: number, slot: number, m: number): string {
  const k = w.kind[u] as number;
  if (slot < 0 || slot >= slotsOf(k)) return 'no such slot';
  if ((w.fitLeft[u] as number) > 0) return 'already refitting';
  if (m !== NONE && !fits(k, m)) return 'does not fit this unit';
  if (m !== NONE && has(w, u, m)) return 'already fitted';
  if (m === NONE && !w.mods[u * 2 + slot]) return 'slot is empty';
  if (fitPlace(w, u) < 0) return isShip(k) ? 'needs a port you hold' : 'needs a city or military base you hold';
  if (m !== NONE && (w.funds.get(w.owner[u] as number) ?? 0) < (MODULES[m] as Module).cost) return 'not enough money';
  return '';
}
/** Start fitting module m into a slot (NONE removes what is there). Pays at once; the module works when the refit is done. */
export function startFit(w: World, u: number, slot: number, m: number): void {
  if (fitWhy(w, u, slot, m)) return;
  const o = w.owner[u] as number;
  if (m !== NONE) w.funds.set(o, (w.funds.get(o) ?? 0) - (MODULES[m] as Module).cost);
  w.fitSlot[u] = slot; w.fitMod[u] = m;
  w.fitLeft[u] = Math.round((m === NONE ? REMOVE_HOURS : (MODULES[m] as Module).hours) * HOUR);
}
/** Why an aircraft cannot switch to this loadout now, or ''. */
export function loadoutWhy(w: World, u: number, preset: number, nearAirfield: (x: number, y: number) => boolean): string {
  const list = LOADOUTS[w.kind[u] as number];
  if (!list || preset < 0 || preset >= list.length) return 'no such loadout';
  if (w.load[u] === preset) return 'already carried';
  if ((w.fitLeft[u] as number) > 0) return 'already rearming';
  if ((w.alt[u] as number) > 0 && (w.x[u] !== w.tx[u] || w.y[u] !== w.ty[u])) return 'in flight';
  if (!nearAirfield(w.x[u] as number, w.y[u] as number)) return 'needs an airfield';
  return '';
}
export function startLoadout(w: World, u: number, preset: number): void {
  w.fitSlot[u] = -1; w.fitMod[u] = preset;
  w.fitLeft[u] = Math.round((REARM_HOURS[w.kind[u] as number] ?? 1) * HOUR);
}

/** Every tick: refits count down and finish; every hour medic teams return wounded. */
export function modulesTick(w: World): void {
  for (let u = 0; u < w.count; u++) {
    if (!(w.fitLeft[u] as number)) continue;
    if ((w.str[u] as number) <= 0) { w.fitLeft[u] = 0; continue; }
    w.fitLeft[u] = (w.fitLeft[u] as number) - 1;
    if (w.fitLeft[u]) continue;
    const slot = w.fitSlot[u] as number, m = w.fitMod[u] as number;
    if (slot < 0) { w.load[u] = m; continue; }
    const at = u * 2 + slot, old = w.mods[at] as number;
    if (m === NONE && old) { const o = w.owner[u] as number; w.funds.set(o, (w.funds.get(o) ?? 0) + (MODULES[old] as Module).cost * REMOVE_REFUND); }
    w.mods[at] = m; w.supplyDirty = true;
  }
  if (w.tick % HOUR !== 0 || w.tick === 0) return;
  for (let u = 0; u < w.count; u++) {
    if ((w.str[u] as number) <= 0) continue;
    if (has(w, u, MEDIC) && (w.sup[u] as number) > 0) w.str[u] = Math.min(100, (w.str[u] as number) + 0.5);
  }
}
/** Upkeep of a unit's modules in millions per game day. */
export const upkeepOf = (w: World, u: number): number => (MODULES[w.mods[u * 2] as number]?.upkeep ?? 0) + (MODULES[w.mods[u * 2 + 1] as number]?.upkeep ?? 0);
