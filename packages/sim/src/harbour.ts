// Harbours and fleets (air and naval plan, Justin 2026-12-03). Ships sail anywhere on water, burn fuel at sea and refit only when
// docked at a harbour of yours: a port, or a coastal place with a Shipyard. The harbour level (port 1, Shipyard level up to 3) sets
// which ships it can rearm and repair: small ships at 1, destroyers and frigates at 2, cruisers and submarines at 3 (any harbour can
// refuel). There is no cap on ships: more ships than berths just refit at half speed. Orders on top of plain sailing: Bombard (shell
// an enemy place from the sea), Blockade (sit off an enemy port: its taxes halve and its ships cannot refit) and Return to port.
// Ship-to-ship fights use the battle rounds (combat.ts) with the reaches in nav.ts SHIP_RANGES.
import type { World } from './world.js';
import { KINDS, isShip, PORT_REACH_M, SHIP_RANGES, PATROL_BOAT, DESTROYER, SUBMARINE, CORVETTE, FRIGATE, CRUISER } from './nav.js';
import { placeTier, PORT } from './places.js';
import { REFUEL_PER_MIN, REARM_PER_MIN, REPAIR_PER_MIN, AMMO_PER_SWEEP, ammoAttack, burnPerM } from './supply.js';
import { atkMul } from './modules.js';
import { RATE, ENGAGE_EVERY, alive, broken } from './combat.js';
import { SHORE } from './navy.js';
import { strikePlace } from './sortie.js';
import { atWar } from './nations.js';
import { roeOf, HOLD_FIRE } from './roe.js';
import { isOut, WEAPONS } from './systems.js';

export const N_NONE = 0, N_BOMBARD = 1, N_BLOCKADE = 2, N_PORT = 3;
export const NAVAL_NAMES = ['Sail', 'Bombard', 'Blockade', 'Return to port'] as const;
export const NAVAL_TIPS = [
  '',
  'Sail into gun range of an enemy place and shell it: Integrity falls, structures and units there are hit. Needs a war.',
  'Sit off an enemy port: while a warship of yours is within 30 km its taxes are halved and its ships cannot refit. An act of war.',
  'Sail to the nearest harbour of yours to refuel, rearm and repair.',
] as const;
/** A ship is docked when it lies still within this distance of a harbour (ports reach the water from up to 20 km inland). */
export const DOCK_M = PORT_REACH_M + 2000;
/** A blockading warship must be within this distance of the port. */
export const BLOCKADE_M = 30000;
/** Harbour level a ship needs to rearm and repair (any harbour refuels). */
export const HARBOUR_NEED: Record<number, number> = { [PATROL_BOAT]: 1, [CORVETTE]: 1, [DESTROYER]: 2, [FRIGATE]: 2, [CRUISER]: 3, [SUBMARINE]: 3 };
/** Berths per harbour level; past that, ships refit at half speed. */
export const BERTHS_PER_LEVEL = 4;
/** A ship heads home by itself under this much fuel. */
export const SHIP_BINGO = 12;
/** Bombard: shell damage to a place, as strike power per point of the ship's shore attack per sweep. */
export const BOMBARD_K = 8;
const SHIPYARD_S = 3;

export interface NavalOrder { m: number; node: number }

const nx = (w: World, n: number): number => (w.nav ? (w.nav.nodeX[n] as number) : 0);
const ny = (w: World, n: number): number => (w.nav ? (w.nav.nodeY[n] as number) : 0);

/** Harbour level of a place, 0 if it is none: a port is level 1, a Shipyard raises it to its level (at most 3). */
export function harbourLevel(w: World, node: number): number {
  const p = w.places.get(node), nav = w.nav; if (!p || !nav) return 0;
  const yard = Math.min(3, p.b?.[SHIPYARD_S] ?? 0);
  return Math.max(placeTier(nav, node) === PORT ? 1 : 0, yard);
}
export const berthsOf = (w: World, node: number): number => harbourLevel(w, node) * BERTHS_PER_LEVEL;
export const blockaded = (w: World, node: number): boolean => (w.places.get(node)?.blk ?? -1) > w.tick;

/** A ship is still when it has nowhere left to sail. */
export const still = (w: World, u: number): boolean => w.x[u] === w.tx[u] && w.y[u] === w.ty[u] && !w.seaPath.has(u);
/** The harbour of its owner's the ship lies docked at, or -1. */
export function dockedAt(w: World, u: number): number {
  if (!isShip(w.kind[u] as number) || !still(w, u)) return -1;
  return nearestHarbour(w, w.owner[u] as number, w.x[u] as number, w.y[u] as number, DOCK_M);
}
export function nearestHarbour(w: World, owner: number, x: number, y: number, maxM = Infinity): number {
  let best = -1, bd = maxM;
  for (const [node, p] of [...w.places].sort((a, b) => a[0] - b[0])) {
    if (p.owner !== owner || harbourLevel(w, node) <= 0) continue;
    const d = Math.hypot(nx(w, node) - x, ny(w, node) - y); if (d <= bd) { bd = d; best = node; }
  }
  return best;
}

/** Send a ship to a point on (or beside) the water; returns false when there is no water route. */
export function sailTo(w: World, u: number, x: number, y: number, reach = PORT_REACH_M): boolean {
  const sea = w.nav?.sea;
  if (!sea) { w.tx[u] = x; w.ty[u] = y; w.seaPath.delete(u); return true; }
  const goal = sea.isWater(x, y) ? ([x, y] as [number, number]) : sea.nearest(x, y, reach);
  const path = goal ? sea.route(w.x[u] as number, w.y[u] as number, goal[0], goal[1]) : null;
  if (!path || !goal) return false;
  w.tx[u] = goal[0]; w.ty[u] = goal[1];
  if (path.length > 1) w.seaPath.set(u, path.slice(1)); else w.seaPath.delete(u);
  return true;
}

/** Why a naval order cannot be given, or null. */
export function navalWhy(w: World, owner: number, u: number, m: number, node: number): string | null {
  if (u < 0 || u >= w.count || w.owner[u] !== owner || !alive(w, u)) return 'That ship is not yours.';
  if (!isShip(w.kind[u] as number)) return 'Only ships take naval orders.';
  if (m === N_NONE) return null;
  if (m === N_PORT) return nearestHarbour(w, owner, w.x[u] as number, w.y[u] as number) < 0 ? 'You hold no harbour: a port, or a coastal place with a Shipyard.' : null;
  const p = w.places.get(node); if (!p || p.owner < 0) return 'Pick an enemy place.';
  if (p.owner === owner) return 'That place is yours.';
  if (!atWar(w, owner, p.owner)) return 'You are not at war with its holder.';
  if (m === N_BOMBARD && (SHORE[w.kind[u] as number]?.range ?? 0) <= 0) return `A ${KINDS[w.kind[u] as number]?.name.toLowerCase()} has no guns for land targets.`;
  if (m === N_BLOCKADE && harbourLevel(w, node) <= 0) return 'Only a port or a harbour can be blockaded.';
  return null;
}

/** Give the order: sail to a firing spot (Bombard), a station off the port (Blockade) or the nearest harbour (Return to port). */
export function navalOrder(w: World, u: number, m: number, node: number): boolean {
  w.naval.delete(u);
  if (m === N_NONE) return true;
  const owner = w.owner[u] as number, k = w.kind[u] as number;
  if (m === N_PORT) {
    const h = nearestHarbour(w, owner, w.x[u] as number, w.y[u] as number); if (h < 0) return false;
    if (!sailTo(w, u, nx(w, h), ny(w, h))) return false;
    w.naval.set(u, { m, node: h }); return true;
  }
  const reach = m === N_BOMBARD ? Math.max(2000, (SHORE[k]?.range ?? 0) * 0.8) : BLOCKADE_M * 0.6;
  if (!sailTo(w, u, nx(w, node), ny(w, node), reach)) return false;
  w.naval.set(u, { m, node }); return true;
}

/** Fuel a ship burns per metre at sea. */
export const shipBurn = (kind: number): number => burnPerM(kind, 0, 1);

/** Every combat sweep: bombardments and blockades; once a game minute (every other sweep) refit in harbour and send dry ships home. */
export function harbourTick(w: World): void {
  for (const [u, o] of [...w.naval].sort((a, b) => a[0] - b[0])) {
    if (u >= w.count || !alive(w, u)) { w.naval.delete(u); continue; }
    if (o.m === N_PORT) { if (still(w, u)) w.naval.delete(u); continue; }
    const p = w.places.get(o.node), owner = w.owner[u] as number;
    if (!p || p.owner < 0 || p.owner === owner || !atWar(w, owner, p.owner)) { w.naval.delete(u); continue; }
    const d = Math.hypot((w.x[u] as number) - nx(w, o.node), (w.y[u] as number) - ny(w, o.node));
    if (o.m === N_BLOCKADE) { if (d <= BLOCKADE_M && !broken(w, u)) p.blk = w.tick + ENGAGE_EVERY * 3; continue; }
    // bombard: in reach, guns ready and allowed: shell the place
    const spec = SHORE[w.kind[u] as number];
    if (!spec || d > spec.range || broken(w, u) || isOut(w, u, WEAPONS) || (w.ammo[u] as number) <= 0 || roeOf(w, u) === HOLD_FIRE) continue;
    const hit = RATE * ENGAGE_EVERY * spec.atk * ((w.str[u] as number) / 100) * ammoAttack(w.ammo[u] as number) * atkMul(w, u);
    strikePlace(w, owner, o.node, hit * BOMBARD_K);
    w.ammo[u] = Math.max(0, (w.ammo[u] as number) - AMMO_PER_SWEEP);
  }
  if (w.tick % (ENGAGE_EVERY * 2) !== 0) return;
  const docked = new Map<number, number[]>();
  for (let u = 0; u < w.count; u++) {
    if (!isShip(w.kind[u] as number) || !alive(w, u)) continue;
    const h = dockedAt(w, u);
    if (h >= 0) { const l = docked.get(h); if (l) l.push(u); else docked.set(h, [u]); continue; }
    // a dry ship at sea heads for the nearest harbour by itself (once; a new order clears it)
    if ((w.fuel[u] as number) < SHIP_BINGO && !w.naval.has(u) && !w.fellBack[u]) { w.fellBack[u] = 1; navalOrder(w, u, N_PORT, -1); }
  }
  for (const [h, ships] of [...docked].sort((a, b) => a[0] - b[0])) {
    if (blockaded(w, h)) continue;
    const lvl = harbourLevel(w, h), rate = ships.length > berthsOf(w, h) ? 0.5 : 1;
    for (const u of ships) {
      w.fuel[u] = Math.min(100, (w.fuel[u] as number) + REFUEL_PER_MIN * rate); w.sup[u] = Math.min(100, (w.sup[u] as number) + 1); w.fellBack[u] = 0;
      if (lvl < (HARBOUR_NEED[w.kind[u] as number] ?? 1)) continue;
      w.ammo[u] = Math.min(100, (w.ammo[u] as number) + REARM_PER_MIN * rate); w.parts[u] = Math.min(100, (w.parts[u] as number) + REPAIR_PER_MIN * rate);
      if ((w.str[u] as number) < 100) w.str[u] = Math.min(100, (w.str[u] as number) + 0.2 * rate);
    }
  }
}

/** Can ship u hit ship e (in its sea reach, and either close or held as a fresh contact by u's side)? */
export function shipReach(kind: number): number { return (SHIP_RANGES[kind] as { sea: number } | undefined)?.sea ?? 0; }
