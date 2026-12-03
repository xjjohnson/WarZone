// Economy, part 2 (design 8.6, 11.4): structures in held places and unit production. A place builds one structure level
// at a time; every producing structure has its own queue, so a city with several builds in parallel. Money is paid up
// front, time is game hours (real hours at 1:1). Siege, occupation and bankruptcy pause work.
import { KINDS } from './nav.js';
import { placeTier, type Place } from './places.js';

// place tiers as in places.ts (literals here: the modules import each other, so no constants at load time)
const CORE = 0, MID = 1, SMALL = 2, AIRFIELD = 3, PORT = 4, BASE = 5;
import { upkeepKind } from './economy.js';
import { isShip } from './nav.js';
import { unlockedFor, fxOf, PHASED_ARRAY } from './research.js';
import type { World } from './world.js';
import { roomWhy, placeBuilt, adjacent, autoSpot, plannedOf, MULTI, BARRACKS_I, RECRUIT_I, PAIR_TRAIN } from './layout.js';
import { enqueue } from './world.js';
import { postFeed, F_BUILT, F_TRAINED } from './feed.js';

const HOUR = 600;
export const PROD_EVERY = 10;
export const BARRACKS = 0, MOTOR = 1, AIRBASE = 2, SHIPYARD = 3, MISSILEWORKS = 4, FACTORY = 5, FINANCE = 6, LABS = 7;
/** Added in 4B.0 (design 16.7): the command post, the capped defences, supporting structures and the capital-only national ones. */
export const COMMAND = 8, TOWER = 9, BUNKER = 10, AASITE = 11, RADARPOST = 12, DEPOT = 13, RECRUIT = 14, YARD = 15, STRATCOM = 16, UNIVERSITY = 17, EMBASSY = 18, INTELAGENCY = 19, SILO = 20, OILWELL = 21;
/**
 * `multi`: a place can hold several, each one a built instance (the level counts instances, up to the cap; each costs the base price).
 * `national`: only the national capital can host it. `soon`: the structure is built and counted but its main effect arrives in a later chunk.
 */
export interface Structure { name: string; cost: number; hours: number; why: string; produces: boolean; multi?: boolean; national?: boolean; soon?: boolean }
/** Base cost in millions and hours at the full price. A first level is cheap and quick (see `buildCost`); level n then costs n - 0.6 times the base and takes 1 + 0.6 (n - 1) times as long. */
export const STRUCTURES: Structure[] = [
  { name: 'Barracks', cost: 30, hours: 6, produces: true, why: 'Trains infantry, engineers and, at higher levels, special forces and headquarters.' },
  { name: 'Motor pool', cost: 40, hours: 8, produces: true, why: 'Builds trucks, armour, recon, decoys and, at higher levels, electronic warfare teams.' },
  { name: 'Air base', cost: 80, hours: 12, produces: true, why: 'Builds helicopters and jets; bombers and transports need level 2, AWACS level 3.' },
  { name: 'Shipyard', cost: 80, hours: 12, produces: true, why: 'Builds ships: patrol boats, destroyers at level 2, submarines at level 3.' },
  { name: 'Missile works', cost: 100, hours: 12, produces: true, why: 'Builds missiles, air defence batteries and ground radar.' },
  { name: 'Factory', cost: 60, hours: 10, produces: false, why: 'Speeds up every production line in the place by 25 % a level.' },
  { name: 'Finance centre', cost: 50, hours: 8, produces: false, why: 'Raises the taxes the place pays by 20 % a level.' },
  { name: 'Research lab', cost: 70, hours: 10, produces: false, why: 'Adds 2 research points an hour per level.' },
  { name: 'Command post', cost: 40, hours: 8, produces: false, why: 'The heart of the compound: its level sets how big the walled base grows and how much it can hold (used by the base view).' },
  { name: 'Guard tower', cost: 15, hours: 4, produces: false, multi: true, why: 'Raises the garrison’s defence in a last stand. Several can stand; each place has a cap.' },
  { name: 'Bunker', cost: 25, hours: 6, produces: false, multi: true, why: 'A hardened firing position that protects the garrison in a last stand. Several can stand; each place has a cap.' },
  { name: 'Anti-air site', cost: 35, hours: 6, produces: false, multi: true, why: 'Shoots at hostile aircraft within 6 km of the place, in the open game as well as a last stand. Each site costs aircraft strength every sweep. Several can stand; each place has a cap.' },
  { name: 'Radar post', cost: 30, hours: 6, produces: false, why: 'Level 1 to 3 reaches 40, 60 and 80 km (aircraft at full range, ground and sea at a third). Level 3 needs Phased-array radar. A bigger radar is louder: enemy EW teams and AWACS hear it from as far as it sees.' },
  { name: 'Depot', cost: 20, hours: 4, produces: false, why: 'Makes the place a supply depot: fuel, ammunition, parts and rations for units within road reach.' },
  { name: 'Recruiting office', cost: 25, hours: 5, produces: false, why: 'Cuts training time for every unit built in the place by 15 % a level.' },
  { name: 'Reconstruction yard', cost: 35, hours: 6, produces: false, why: 'Repair crews: the place rebuilds Integrity 50 % faster a level when it is not under fire.' },
  { name: 'Strategic command', cost: 120, hours: 16, produces: false, national: true, why: 'National headquarters, capital only: every HQ unit, radio relay and relay kit of the nation links 50 % farther, so your units stay in contact deeper into enemy land.' },
  { name: 'National university', cost: 100, hours: 14, produces: false, national: true, why: 'Capital only: adds 6 research points an hour per level.' },
  { name: 'Embassy', cost: 80, hours: 12, produces: false, national: true, why: 'Capital only: a standing diplomatic office. Every nation thinks 8 points better of you, which makes treaties and ceasefires easier to get.' },
  { name: 'Intelligence agency', cost: 90, hours: 12, produces: false, national: true, why: 'Capital only: the counter-spy service. Each level adds 20 Counterintel against enemy agents and 10 Cover to your own agents abroad.' },
  { name: 'Strategic silo', cost: 200, hours: 24, produces: false, national: true, multi: true, why: 'Capital only: a hardened missile silo, visible to every nation. Each silo (up to 3) makes your strength look 20 % bigger to everyone, so aggressive neighbours think twice. Strategic weapons themselves arrive later.' },
  { name: 'Oil well', cost: 40, hours: 6, produces: false, multi: true, why: 'Pumps $0.3M an hour (about $7M a day) into its own store (up to $15M); tap the well in the compound, or Collect all, to bank it. Taxes stay automatic.' },
];
/** Research points an hour per level of the National university (the research tick reads it). */
export const UNI_RP = 6;
export const RECRUIT_CUT = 0.15, YARD_BOOST = 0.5;
/** Which structures a kind of place can host, and the highest level it takes. */
const HOSTS: Record<number, number[]> = {
  [CORE]: [BARRACKS, MOTOR, AIRBASE, MISSILEWORKS, FACTORY, FINANCE, LABS, COMMAND, TOWER, BUNKER, AASITE, RADARPOST, DEPOT, RECRUIT, YARD, STRATCOM, UNIVERSITY, EMBASSY, INTELAGENCY, SILO, OILWELL],
  [MID]: [BARRACKS, MOTOR, FACTORY, FINANCE, LABS, COMMAND, TOWER, BUNKER, AASITE, RADARPOST, DEPOT, RECRUIT, YARD, OILWELL],
  [SMALL]: [BARRACKS, FINANCE, TOWER, RADARPOST, DEPOT],
  [AIRFIELD]: [AIRBASE, AASITE, TOWER, RADARPOST, DEPOT],
  [PORT]: [SHIPYARD, AASITE, TOWER, DEPOT],
  [BASE]: [BARRACKS, MOTOR, MISSILEWORKS, COMMAND, TOWER, BUNKER, AASITE, RADARPOST, DEPOT, RECRUIT],
};
export const MAX_LEVEL: Record<number, number> = { [CORE]: 3, [MID]: 2, [SMALL]: 1, [AIRFIELD]: 3, [PORT]: 3, [BASE]: 2 };
/** Per-tier caps that differ from MAX_LEVEL: for a multi structure the number of instances a place holds. */
const CAPS: Record<number, Record<number, number>> = {
  [CORE]: { [TOWER]: 6, [BUNKER]: 4, [AASITE]: 4, [RADARPOST]: 3, [DEPOT]: 2, [RECRUIT]: 2, [YARD]: 2, [SILO]: 2, [OILWELL]: 3, [STRATCOM]: 1, [UNIVERSITY]: 3, [EMBASSY]: 1, [INTELAGENCY]: 3, [COMMAND]: 5 },
  [MID]: { [OILWELL]: 2, [TOWER]: 4, [BUNKER]: 3, [AASITE]: 3, [RADARPOST]: 2, [DEPOT]: 2, [RECRUIT]: 2, [YARD]: 2, [COMMAND]: 3 },
  [SMALL]: { [TOWER]: 2, [RADARPOST]: 1, [DEPOT]: 1 },
  [AIRFIELD]: { [AASITE]: 4, [TOWER]: 2, [RADARPOST]: 2, [DEPOT]: 1 },
  [PORT]: { [AASITE]: 2, [TOWER]: 2, [DEPOT]: 1 },
  [BASE]: { [TOWER]: 6, [BUNKER]: 4, [AASITE]: 4, [RADARPOST]: 2, [DEPOT]: 2, [RECRUIT]: 2, [COMMAND]: 3 },
};
/** The highest level (or, for a multi structure, the most instances) a kind of place takes of this structure. */
export const maxLevel = (tier: number, s: number): number => CAPS[tier]?.[s] ?? MAX_LEVEL[tier] ?? 1;
export const hosts = (tier: number): number[] => HOSTS[tier] ?? [];
export const levelOf = (p: Place | undefined, s: number): number => p?.b?.[s] ?? 0;
/** Level 1 of a single structure costs 40 % of the base price and takes a quarter of the base time but never more than 25 game minutes (a barracks: $12M, 25 min); upgrades cost more and take longer. */
export const FIRST_COST = 0.4, FIRST_TIME = 0.25, FIRST_MAX_HOURS = 25 / 60;
export const buildCost = (s: number, level: number): number => { const d = STRUCTURES[s] as Structure; return Math.round(d.cost * (d.multi ? 1 : level === 1 ? FIRST_COST : level - 0.6) * 10) / 10; };
export const buildHours = (s: number, level: number): number => {
  const d = STRUCTURES[s] as Structure;
  if (d.multi) return d.hours;
  return level === 1 ? Math.min(d.hours * FIRST_TIME, FIRST_MAX_HOURS) : d.hours * (1 + 0.6 * (level - 1));
};
/** Jobs a place holds at once: the active build plus those waiting (each paid when queued). */
export const BUILD_QUEUE_MAX = 5;
export const buildJobs = (p: Place): number => (p.bq ? 1 : 0) + (p.bqn?.length ?? 0);
/**
 * Slots (Justin, 2026-12-03): how many builds run at once and how many units train at once on each line, from the Command post level.
 * Builds: 1 slot, 2 at Command level 2, 3 at level 4. Units: 3 on every line, 4 at Command level 3, 5 at level 5. Extra jobs wait their turn.
 */
export const buildSlotsAt = (cmd: number): number => Math.min(3, 1 + Math.floor(cmd / 2));
export const unitSlotsAt = (cmd: number): number => 3 + (cmd >= 3 ? 1 : 0) + (cmd >= 5 ? 1 : 0);
export const buildSlots = (p: Place): number => buildSlotsAt(levelOf(p, COMMAND));
export const unitSlots = (p: Place): number => unitSlotsAt(levelOf(p, COMMAND));

/** What builds each unit kind: [structure, level]. Same order as KINDS. */
export const NEEDS: [number, number][] = [
  [MOTOR, 1], [MOTOR, 1], [BARRACKS, 1], [MOTOR, 1], [MOTOR, 1], [BARRACKS, 1], [AIRBASE, 1], [AIRBASE, 1], [AIRBASE, 2], [MISSILEWORKS, 1], [SHIPYARD, 1],
  [SHIPYARD, 2], [SHIPYARD, 3], [MISSILEWORKS, 1], [MISSILEWORKS, 1], [AIRBASE, 3], [AIRBASE, 2], [BARRACKS, 2], [BARRACKS, 1], [BARRACKS, 2], [MOTOR, 1], [MOTOR, 2],
  [BARRACKS, 1], [BARRACKS, 1], [MOTOR, 1], [BARRACKS, 1], [MOTOR, 2], [MOTOR, 2], [AIRBASE, 1], [AIRBASE, 2],
  [AIRBASE, 2], [AIRBASE, 2], [AIRBASE, 1],
  [MOTOR, 1], [MOTOR, 2], [MOTOR, 2], [MOTOR, 2],
  [SHIPYARD, 1], [SHIPYARD, 2], [SHIPYARD, 3],
  [MOTOR, 2], [MOTOR, 2],
];
/** Game hours to build one at level 1 of its structure. */
export const BUILD_HOURS = [3, 8, 2, 4, 3, 4, 10, 12, 24, 10, 16, 36, 48, 6, 8, 40, 20, 6, 4, 6, 3, 6, 4, 3, 6, 3, 8, 10, 6, 24, 14, 16, 10, 8, 14, 12, 16, 12, 24, 48, 14, 12];
/** Price in millions: fifteen days of the unit's upkeep. */
export const unitCost = (kind: number): number => Math.max(2, Math.round(upkeepKind(kind) * 15));
/** Jobs one unit line holds in all: the slots that train at once plus the ones waiting behind them. */
export const QUEUE_MAX = 10;
/** Production time of a unit in ticks at this place: faster with the structure's level and the place's factory. */
export function unitTicks(p: Place, kind: number): number {
  const [s, need] = NEEDS[kind] as [number, number], lvl = Math.max(need, levelOf(p, s));
  return Math.round(((BUILD_HOURS[kind] as number) / (1 + 0.2 * (lvl - 1)) / (1 + 0.25 * levelOf(p, FACTORY)) / (1 + RECRUIT_CUT * levelOf(p, RECRUIT)) * (s === BARRACKS_I && adjacent(p, BARRACKS_I, RECRUIT_I) ? PAIR_TRAIN : 1)) * HOUR);
}
/** Finance centres raise what a place pays. */
export const financeMul = (p: Place): number => 1 + 0.2 * levelOf(p, FINANCE);

/** Why a place cannot start this structure level now, or null. */
export function buildWhy(w: World, owner: number, node: number, s: number, x?: number, y?: number): string | null {
  const nav = w.nav, p = w.places.get(node); if (!nav) return 'No map.';
  if (!p || p.owner !== owner) return 'You do not hold it.';
  const tier = placeTier(nav, node);
  if (!hosts(tier).includes(s)) return `A ${STRUCTURES[s]?.name.toLowerCase() ?? 'structure'} cannot go here.`;
  if ((STRUCTURES[s] as Structure).national && p.cap !== owner + 1) return 'Only your national capital can host it.';
  if (buildJobs(p) >= BUILD_QUEUE_MAX) return `The build queue is full (${BUILD_QUEUE_MAX}).`;
  const next = plannedOf(p, s) + 1;
  if (next > maxLevel(tier, s)) return (STRUCTURES[s] as Structure).multi ? `This place already holds as many as it can (${maxLevel(tier, s)}).` : 'Already as high as this kind of place goes.';
  if (p.occ > 0) return 'Troops are taking the place: no building.';
  if (s === RADARPOST && next >= 3 && !(w.research.get(owner)?.done.includes(PHASED_ARRAY) ?? false)) return 'A level 3 radar needs the Phased-array radar technology first.';
  { const room = roomWhy(p, s, x, y); if (room) return room; }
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
export function startBuild(w: World, node: number, s: number, x?: number, y?: number): void {
  const p = w.places.get(node) as Place, next = plannedOf(p, s) + 1;
  w.funds.set(p.owner, (w.funds.get(p.owner) ?? 0) - buildCost(s, next));
  const job: { s: number; left?: number; t?: number; x?: number; y?: number } = { s };
  if (p.cmp && (MULTI.has(s) || next === 1)) { const at = x !== undefined && y !== undefined ? [x, y] : autoSpot(p, s); if (at) { job.x = at[0]; job.y = at[1]; } }
  (p.bqn ??= []).push(job); fillBuilds(p);
}
/** Level this queue entry will reach: the standing level plus the jobs for the same structure before it (index 0 is the active build). */
export function jobLevel(p: Place, index: number): number {
  const jobs = [p.bq, ...(p.bqn ?? [])]; const s = (jobs[index] as { s: number }).s;
  return (p.b?.[s] ?? 0) + jobs.slice(0, index + 1).filter((j) => j?.s === s).length;
}
/** Is this job under way? Running jobs sit at the front of the queue, so they are `bq` and the entries that carry `left`. */
const running = (j: { left?: number } | undefined): boolean => !!j && j.left !== undefined;
/** A job that has begun work (and so gives only half its price back). */
const begun = (j: { left?: number; t?: number }): boolean => j.left !== undefined && (j.t === undefined || j.left < j.t);
/**
 * Start waiting builds while a slot is free. A structure never runs twice at once (its levels go in order), and a job never
 * jumps ahead of an earlier job for the same structure; otherwise the queue is first come, first served.
 */
export function fillBuilds(p: Place): void {
  if (!p.bq && p.bqn) { const i = p.bqn.findIndex(running); if (i >= 0) { const [j] = p.bqn.splice(i, 1) as [{ s: number; left: number; t?: number; x?: number; y?: number }]; p.bq = j; } }
  const q = p.bqn ?? [], slots = buildSlots(p);
  for (;;) {
    if ((p.bq ? 1 : 0) + q.filter(running).length >= slots) break;
    const act = new Set<number>(); if (p.bq) act.add(p.bq.s); for (const j of q) if (running(j)) act.add(j.s);
    const seen = new Set<number>(); let pick = -1;
    for (let i = 0; i < q.length; i++) { const j = q[i] as { s: number; left?: number }; if (running(j)) continue; if (!act.has(j.s) && !seen.has(j.s)) { pick = i; break; } seen.add(j.s); }
    if (pick < 0) break;
    const [j] = q.splice(pick, 1) as [{ s: number; x?: number; y?: number }], t = Math.round(buildHours(j.s, levelOf(p, j.s) + 1) * HOUR), job = { ...j, left: t, t };
    if (!p.bq) p.bq = job; else { const at = q.findIndex((x) => !running(x)); q.splice(at < 0 ? q.length : at, 0, job); }
  }
  if (p.bqn && !p.bqn.length) delete p.bqn;
}
/**
 * Drop a job of the build queue. A job that has not started gives its whole price back; one under way gives half. Earlier jobs of the
 * same structure stay, so levels stay in order.
 */
export function cancelBuild(w: World, owner: number, node: number, index: number): void {
  const p = w.places.get(node); if (!p || p.owner !== owner || !p.bq && !p.bqn) return;
  const n = buildJobs(p), jobs = [p.bq, ...(p.bqn ?? [])]; if (index < 0 || index >= n) return;
  const j = jobs[index] as { s: number; left?: number; t?: number }, s = j.s; if (jobs.slice(index + 1).some((o) => o?.s === s)) return;
  const lvl = jobLevel(p, index);
  w.funds.set(owner, (w.funds.get(owner) ?? 0) + buildCost(s, lvl) * (begun(j) ? 0.5 : 1));
  if (index === 0) delete p.bq; else (p.bqn as unknown[]).splice(index - 1, 1);
  fillBuilds(p);
}
/** What cancelling build job `index` gives back now, in millions (the view shows it next to Cancel). */
export function buildRefund(p: Place, index: number): number {
  const jobs = [p.bq, ...(p.bqn ?? [])], j = jobs[index]; if (!j) return 0;
  return buildCost(j.s, jobLevel(p, index)) * (begun(j) ? 0.5 : 1);
}
export function queueUnit(w: World, node: number, kind: number): void {
  const p = w.places.get(node) as Place, s = (NEEDS[kind] as [number, number])[0];
  w.funds.set(p.owner, (w.funds.get(p.owner) ?? 0) - unitCost(kind));
  const t = Math.round(unitTicks(p, kind) * fxOf(w, p.owner, 'build')), q = (p.q ??= {}); (q[s] ??= []).push({ kind, left: t, t });
}
/** Drop a queued unit (index in that structure's queue). One that has not started training gives its whole price back, one under way gives half. */
export function cancelUnit(w: World, owner: number, node: number, s: number, index: number): void {
  const p = w.places.get(node), q = p?.q?.[s]; if (!p || p.owner !== owner || !q || !q[index]) return;
  const [j] = q.splice(index, 1) as [{ kind: number; left: number; t?: number }];
  const started = index < unitSlots(p) && (j.t === undefined || j.left < j.t);
  w.funds.set(owner, (w.funds.get(owner) ?? 0) + unitCost(j.kind) * (started ? 0.5 : 1));
  if (!q.length) delete (p.q as Record<number, unknown>)[s];
  if (!Object.keys(p.q as object).length) delete p.q;
}

/** Work goes on only at places not under attack, for nations that can pay their bills. */
const working = (w: World, p: Place): boolean => p.occ === 0 && !(w.broke.get(p.owner) ?? 0);

export function productionTick(w: World): void {
  if (w.tick % PROD_EVERY !== 0) return;
  const nav = w.nav; if (!nav) return;
  for (const [node, p] of w.places) {
    if (!p.bq && !p.bqn && !p.q) continue;
    if (!working(w, p)) continue;
    if (p.bq || p.bqn) {
      const act = [p.bq, ...(p.bqn ?? []).filter(running)].filter((j) => !!j) as { s: number; left: number; x?: number; y?: number }[], done: typeof act = [];
      for (const j of act) { j.left -= PROD_EVERY; if (j.left <= 0) done.push(j); }
      for (const j of done) {
        if (j === p.bq) delete p.bq; else (p.bqn as unknown[]).splice((p.bqn as unknown[]).indexOf(j), 1);
        const b = (p.b ??= [0, 0, 0, 0, 0, 0, 0]); while (b.length <= j.s) b.push(0);
        b[j.s] = (b[j.s] ?? 0) + 1; placeBuilt(p, j.s, j.x, j.y);
        postFeed(w, F_BUILT, p.owner, node, j.s, b[j.s] ?? 0);
        if (j.s === DEPOT) enqueue(w, { type: 'depot', owner: p.owner, node });
      }
      fillBuilds(p);
    }
    // 6.7: the people of a place that is still Unsettled do not train for their new holder (queues keep their place in line)
    if (p.q && p.un === undefined) {
      const slots = unitSlots(p);
      for (const sKey of Object.keys(p.q).map(Number).sort((a, b) => a - b)) {
        const q = p.q[sKey] as { kind: number; left: number }[];
        // the first `slots` jobs train together; the rest wait and move up as each one finishes
        const going = q.slice(0, slots); for (const j of going) j.left -= PROD_EVERY;
        for (const head of going) {
          if (head.left > 0) continue;
          q.splice(q.indexOf(head), 1); postFeed(w, F_TRAINED, p.owner, node, head.kind);
          if (isShip(head.kind)) enqueue(w, { type: 'spawn', owner: p.owner, kind: head.kind, x: nav.nodeX[node] as number, y: nav.nodeY[node] as number });
          else enqueue(w, { type: 'spawnAt', owner: p.owner, node, kind: head.kind });
        }
        if (!q.length) delete p.q[sKey];
      }
      if (!Object.keys(p.q).length) delete p.q;
    }
  }
}
export const kindName = (k: number): string => KINDS[k]?.name ?? 'Unit';

/** Moving a placed structure in edit mode costs a little (millions). */
export const MOVE_COST = 2;
/** Take down the index-th placed instance of a structure: half its base price back, one instance or one level less. Not while a build is on or troops are taking the place. */
export function demolish(w: World, owner: number, node: number, s: number, index: number): void {
  const p = w.places.get(node); if (!p || p.owner !== owner || p.occ > 0 || p.bq || !p.lay) return;
  let k = -1, seen = 0; for (let i = 0; i < p.lay.length; i++) if ((p.lay[i] as { s: number }).s === s) { if (seen === index) { k = i; break; } seen++; }
  if (k < 0 || !p.b || (p.b[s] ?? 0) < 1) return;
  w.funds.set(owner, (w.funds.get(owner) ?? 0) + buildCost(s, 1) / 2);
  p.b[s] = (p.b[s] ?? 0) - 1;
  if (MULTI.has(s) || p.b[s] === 0) p.lay.splice(k, 1);
}
