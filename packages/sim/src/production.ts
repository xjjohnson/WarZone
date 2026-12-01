// Economy, part 2 (design 8.6, 11.4): structures in held places and unit production. A place builds one structure level
// at a time; every producing structure has its own queue, so a city with several builds in parallel. Money is paid up
// front, time is game hours (real hours at 1:1). Siege, occupation and bankruptcy pause work.
import { KINDS } from './nav.js';
import { placeTier, type Place } from './places.js';

// place tiers as in places.ts (literals here: the modules import each other, so no constants at load time)
const CORE = 0, MID = 1, SMALL = 2, AIRFIELD = 3, PORT = 4, BASE = 5;
import { upkeepKind } from './economy.js';
import { isShip } from './nav.js';
import { unlockedFor, fxOf } from './research.js';
import type { World } from './world.js';
import { enqueue } from './world.js';

const HOUR = 600;
export const PROD_EVERY = 10;
export const BARRACKS = 0, MOTOR = 1, AIRBASE = 2, SHIPYARD = 3, MISSILEWORKS = 4, FACTORY = 5, FINANCE = 6, LABS = 7;
export interface Structure { name: string; cost: number; hours: number; why: string; produces: boolean }
/** Base cost in millions and hours for level 1. Level n costs n times as much and takes 1 + 0.6 (n - 1) times as long (as in V1). */
export const STRUCTURES: Structure[] = [
  { name: 'Barracks', cost: 30, hours: 6, produces: true, why: 'Trains infantry, engineers and, at higher levels, special forces and headquarters.' },
  { name: 'Motor pool', cost: 40, hours: 8, produces: true, why: 'Builds trucks, armour, recon, decoys and, at higher levels, electronic warfare teams.' },
  { name: 'Air base', cost: 80, hours: 12, produces: true, why: 'Builds helicopters and jets; bombers and transports need level 2, AWACS level 3.' },
  { name: 'Shipyard', cost: 80, hours: 12, produces: true, why: 'Builds ships: patrol boats, destroyers at level 2, submarines at level 3.' },
  { name: 'Missile works', cost: 100, hours: 12, produces: true, why: 'Builds missiles, air defence batteries and ground radar.' },
  { name: 'Factory', cost: 60, hours: 10, produces: false, why: 'Speeds up every production line in the place by 25 % a level.' },
  { name: 'Finance centre', cost: 50, hours: 8, produces: false, why: 'Raises the taxes the place pays by 20 % a level.' },
  { name: 'Research lab', cost: 70, hours: 10, produces: false, why: 'Adds 2 research points an hour per level.' },
];
/** Which structures a kind of place can host, and the highest level it takes. */
const HOSTS: Record<number, number[]> = {
  [CORE]: [BARRACKS, MOTOR, AIRBASE, MISSILEWORKS, FACTORY, FINANCE, LABS],
  [MID]: [BARRACKS, MOTOR, FACTORY, FINANCE, LABS],
  [SMALL]: [BARRACKS, FINANCE],
  [AIRFIELD]: [AIRBASE],
  [PORT]: [SHIPYARD],
  [BASE]: [BARRACKS, MOTOR, MISSILEWORKS],
};
export const MAX_LEVEL: Record<number, number> = { [CORE]: 3, [MID]: 2, [SMALL]: 1, [AIRFIELD]: 3, [PORT]: 3, [BASE]: 2 };
export const hosts = (tier: number): number[] => HOSTS[tier] ?? [];
export const levelOf = (p: Place | undefined, s: number): number => p?.b?.[s] ?? 0;
export const buildCost = (s: number, level: number): number => (STRUCTURES[s] as Structure).cost * level;
export const buildHours = (s: number, level: number): number => (STRUCTURES[s] as Structure).hours * (1 + 0.6 * (level - 1));

/** What builds each unit kind: [structure, level]. Same order as KINDS. */
export const NEEDS: [number, number][] = [
  [MOTOR, 1], [MOTOR, 1], [BARRACKS, 1], [MOTOR, 1], [MOTOR, 1], [BARRACKS, 1], [AIRBASE, 1], [AIRBASE, 1], [AIRBASE, 2], [MISSILEWORKS, 1], [SHIPYARD, 1],
  [SHIPYARD, 2], [SHIPYARD, 3], [MISSILEWORKS, 1], [MISSILEWORKS, 1], [AIRBASE, 3], [AIRBASE, 2], [BARRACKS, 2], [BARRACKS, 1], [BARRACKS, 2], [MOTOR, 1], [MOTOR, 2],
];
/** Game hours to build one at level 1 of its structure. */
export const BUILD_HOURS = [3, 8, 2, 4, 3, 4, 10, 12, 24, 10, 16, 36, 48, 6, 8, 40, 20, 6, 4, 6, 3, 6];
/** Price in millions: fifteen days of the unit's upkeep. */
export const unitCost = (kind: number): number => Math.max(2, Math.round(upkeepKind(kind) * 15));
export const QUEUE_MAX = 5;
/** Production time of a unit in ticks at this place: faster with the structure's level and the place's factory. */
export function unitTicks(p: Place, kind: number): number {
  const [s, need] = NEEDS[kind] as [number, number], lvl = Math.max(need, levelOf(p, s));
  return Math.round(((BUILD_HOURS[kind] as number) / (1 + 0.2 * (lvl - 1)) / (1 + 0.25 * levelOf(p, FACTORY))) * HOUR);
}
/** Finance centres raise what a place pays. */
export const financeMul = (p: Place): number => 1 + 0.2 * levelOf(p, FINANCE);

/** Why a place cannot start this structure level now, or null. */
export function buildWhy(w: World, owner: number, node: number, s: number): string | null {
  const nav = w.nav, p = w.places.get(node); if (!nav) return 'No map.';
  if (!p || p.owner !== owner) return 'You do not hold it.';
  const tier = placeTier(nav, node);
  if (!hosts(tier).includes(s)) return `A ${STRUCTURES[s]?.name.toLowerCase() ?? 'structure'} cannot go here.`;
  if (p.bq) return 'Already building something here: one at a time.';
  const next = levelOf(p, s) + 1;
  if (next > (MAX_LEVEL[tier] ?? 1)) return 'Already as high as this kind of place goes.';
  if (p.occ > 0) return 'Troops are taking the place: no building.';
  if (buildCost(s, next) > (w.funds.get(owner) ?? 0)) return `It costs $${buildCost(s, next)}M.`;
  return null;
}
/** Why a unit cannot be queued at a place now, or null. */
export function trainWhy(w: World, owner: number, node: number, kind: number): string | null {
  const p = w.places.get(node), need = NEEDS[kind]; if (!p || p.owner !== owner) return 'You do not hold it.';
  if (!need) return 'Unknown unit.';
  if (levelOf(p, need[0]) < need[1]) return `Needs a ${STRUCTURES[need[0]]?.name.toLowerCase()} of level ${need[1]} here.`;
  if (!unlockedFor(w, owner, kind)) return 'Not researched yet.';
  if ((p.q?.[need[0]]?.length ?? 0) >= QUEUE_MAX) return 'The queue is full.';
  if (unitCost(kind) > (w.funds.get(owner) ?? 0)) return `It costs $${unitCost(kind)}M.`;
  return null;
}
export function startBuild(w: World, node: number, s: number): void {
  const p = w.places.get(node) as Place, next = levelOf(p, s) + 1;
  w.funds.set(p.owner, (w.funds.get(p.owner) ?? 0) - buildCost(s, next));
  p.bq = { s, left: Math.round(buildHours(s, next) * HOUR) };
}
export function queueUnit(w: World, node: number, kind: number): void {
  const p = w.places.get(node) as Place, s = (NEEDS[kind] as [number, number])[0];
  w.funds.set(p.owner, (w.funds.get(p.owner) ?? 0) - unitCost(kind));
  const q = (p.q ??= {}); (q[s] ??= []).push({ kind, left: Math.round(unitTicks(p, kind) * fxOf(w, p.owner, 'build')) });
}
/** Drop a queued unit (index in that structure's queue) and refund half its price. */
export function cancelUnit(w: World, owner: number, node: number, s: number, index: number): void {
  const p = w.places.get(node), q = p?.q?.[s]; if (!p || p.owner !== owner || !q || !q[index]) return;
  const [j] = q.splice(index, 1); w.funds.set(owner, (w.funds.get(owner) ?? 0) + unitCost((j as { kind: number }).kind) / 2);
  if (!q.length) delete (p.q as Record<number, unknown>)[s];
  if (!Object.keys(p.q as object).length) delete p.q;
}

/** Work goes on only at places not under attack, for nations that can pay their bills. */
const working = (w: World, p: Place): boolean => p.occ === 0 && !(w.broke.get(p.owner) ?? 0);

export function productionTick(w: World): void {
  if (w.tick % PROD_EVERY !== 0) return;
  const nav = w.nav; if (!nav) return;
  for (const [node, p] of w.places) {
    if (!p.bq && !p.q) continue;
    if (!working(w, p)) continue;
    if (p.bq) {
      p.bq.left -= PROD_EVERY;
      if (p.bq.left <= 0) { const b = (p.b ??= [0, 0, 0, 0, 0, 0, 0]); b[p.bq.s] = (b[p.bq.s] ?? 0) + 1; delete p.bq; }
    }
    if (p.q) {
      for (const sKey of Object.keys(p.q).map(Number).sort((a, b) => a - b)) {
        const q = p.q[sKey] as { kind: number; left: number }[], head = q[0]; if (!head) { delete p.q[sKey]; continue; }
        head.left -= PROD_EVERY;
        if (head.left > 0) continue;
        q.shift();
        if (isShip(head.kind)) enqueue(w, { type: 'spawn', owner: p.owner, kind: head.kind, x: nav.nodeX[node] as number, y: nav.nodeY[node] as number });
        else enqueue(w, { type: 'spawnAt', owner: p.owner, node, kind: head.kind });
        if (!q.length) delete p.q[sKey];
      }
      if (!Object.keys(p.q).length) delete p.q;
    }
  }
}
export const kindName = (k: number): string => KINDS[k]?.name ?? 'Unit';
