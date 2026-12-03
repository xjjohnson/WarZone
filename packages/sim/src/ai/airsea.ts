// How computer nations use aircraft and ships (air and naval plan section 10, Justin 2026-12-03). Pure: a Knowledge in, orders
// out, like operations.ts; the orchestrator checks every order with the same `why` rules the player's orders meet. The AI rules hold:
// it sees only its own contacts, gets no money it did not earn, and moves slowly and deliberately (a few orders each 5 game minutes).
// - Everyone: an Air base at the core city and a Shipyard at a port once the basic set stands; a couple of fighters, more when pressed;
//   a fighter on patrol over the capital while it is at war or mobilized; intercepts of enemy aircraft seen near its places.
// - At war: close air support for its own units in a fight; strikes on enemy units it has classified (an aggressive nation anywhere in
//   reach, a cautious one only near its own places); an aggressive nation's bombers hit the enemy place nearest its rally point.
// - Ships: a patrol boat or two at a port with a Shipyard; at war an aggressive nation bombards the nearest enemy port
//   and, with two ships or more and no trader's temper (greed over 0.7), blockades it; damaged ships go home; a cautious nation keeps its ships in port.
import { AGGRESSION, CAUTION, GREED } from './personality.js';
import type { Knowledge, OwnPlace, OwnUnit } from './perception.js';
import type { Order, Posture } from './operations.js';

// literal indices (kinds, structures, tiers, missions, naval orders), so this file stays pure
const FIGHTER = 7, BOMBER = 8, PATROL_BOAT = 10, DESTROYER = 11, ATTACK_HELI = 30, MULTIROLE = 31, CAS_JET = 32;
const AIRBASE = 2, SHIPYARD = 3, BARRACKS = 0, MOTOR = 1;
const CORE = 0, AIRFIELD = 3, PORT = 4;
const M_PATROL = 1, M_STRIKE = 2, M_CAS = 5, M_INTERCEPT = 6, PARKED = 0;
const N_BOMBARD = 1, N_BLOCKADE = 2, N_PORT = 3;
const AIR_CAT = 4;
/** Prices in millions (production.ts unitCost), for budgeting. */
const COST: Record<number, number> = { [FIGHTER]: 60, [BOMBER]: 90, [CAS_JET]: 33, [ATTACK_HELI]: 41, [PATROL_BOAT]: 23, [DESTROYER]: 75 };
const STRIKERS = new Set([CAS_JET, ATTACK_HELI, MULTIROLE]);
const SHIPS = new Set([PATROL_BOAT, DESTROYER, 12, 37, 38, 39]);
/** Enemy aircraft this close to one of its places are intercepted; a strike goes this far from the aircraft's base at most; a cautious nation strikes only this close to its own places. */
export const INTERCEPT_M = 80000, STRIKE_REACH_M = 250000, HOME_STRIKE_M = 30000;
/** Sightings fresher than this (ticks) count: an aircraft contact must be very fresh, a ground one a little older. */
const AIR_FRESH = 10, GROUND_FRESH = 60;
/** At most this many new sorties and naval orders each pass (slow and deliberate), plus intercepts. */
export const MAX_ORDERS = 2, MAX_INTERCEPTS = 2;
/** The air and sea layer spends money only when this much is left over the reserve. */
export const SPARE = 120;

const dist = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);
const ready = (u: OwnUnit): boolean => !!u.air && u.air.st === PARKED && (u.fuel ?? 100) >= 90 && (u.ammo ?? 100) >= 60 && u.str >= 60;

export function planAirSea(k: Knowledge, t: readonly number[], post: Posture): Order[] {
  const out: Order[] = [], own = k.own;
  if (!own.places.length) return out;
  const agg = t[AGGRESSION] as number, caut = t[CAUTION] as number, greed = t[GREED] as number;
  const pressed = post.war || post.mobilized, hostile = (n: number): boolean => post.enemies.includes(n) || (post.war && n === post.target);
  const core = own.places.find((p) => p.tier === CORE) ?? (own.places[0] as OwnPlace);
  const can = (kind: number): boolean => !own.unlocked || own.unlocked.includes(kind);
  let funds = own.funds - (15 + 25 * caut);

  // ---- structures: an Air base at the core city (or an airfield) and a Shipyard at a port, once the ground basics stand
  const basics = (core.levels[BARRACKS] ?? 0) >= 1 && (core.levels[MOTOR] ?? 0) >= 1;
  const yards = own.places.filter((p) => (p.levels[SHIPYARD] ?? 0) > 0);
  if (basics && funds > SPARE) {
    const ab = [core, ...own.places.filter((p) => p.tier === AIRFIELD)].find((p) => !p.building && (p.levels[AIRBASE] ?? 0) < 1);
    if (ab && !own.places.some((p) => (p.levels[AIRBASE] ?? 0) > 0)) { out.push({ t: 'build', node: ab.node, structure: AIRBASE }); funds -= 80; }
    const port = own.places.find((p) => p.tier === PORT && !p.building && (p.levels[SHIPYARD] ?? 0) < 1);
    if (port && !yards.length && funds > SPARE) { out.push({ t: 'build', node: port.node, structure: SHIPYARD }); funds -= 80; }
  }

  // ---- training: fighters first, then strike aircraft when pressed, then ships; one a pass
  const count = (set: (u: OwnUnit) => boolean): number => own.units.filter(set).length;
  const fighters = count((u) => u.kind === FIGHTER || u.kind === MULTIROLE), strikers = count((u) => STRIKERS.has(u.kind) && u.kind !== MULTIROLE), ships = count((u) => SHIPS.has(u.kind));
  const wantFighters = (pressed ? 2 : 1) + Math.round(caut), wantStrikers = pressed ? Math.round(1 + 2 * agg) : 0, wantShips = yards.length ? (pressed ? 1 + Math.round(2 * agg) : 1) : 0;
  const train = (kinds: number[], at: OwnPlace[], s: number): boolean => {
    const kind = kinds.find((q) => can(q)); if (kind === undefined || funds < SPARE + (COST[kind] ?? 50)) return false;
    const p = at.filter((q) => (q.levels[s] ?? 0) > 0 && q.queued < 3).sort((a, b) => a.queued - b.queued || a.node - b.node)[0]; if (!p) return false;
    out.push({ t: 'train', node: p.node, kind }); funds -= COST[kind] ?? 50; return true;
  };
  const airAt = own.places.filter((p) => (p.levels[AIRBASE] ?? 0) > 0);
  if (!(fighters < wantFighters && train([FIGHTER], airAt, AIRBASE)) && !(strikers < wantStrikers && train([CAS_JET, ATTACK_HELI], airAt, AIRBASE))) {
    if (ships < wantShips) train(yards.some((p) => (p.levels[SHIPYARD] ?? 0) >= 2) && agg > 0.5 ? [DESTROYER, PATROL_BOAT] : [PATROL_BOAT], yards, SHIPYARD);
  }

  // ---- aircraft
  const air = own.units.filter((u) => u.air);
  const free = air.filter(ready);
  const take = (pred: (u: OwnUnit) => boolean, near: { x: number; y: number }): OwnUnit | undefined => {
    const c = free.filter(pred).sort((a, b) => dist(a.x, a.y, near.x, near.y) - dist(b.x, b.y, near.x, near.y) || a.id - b.id)[0];
    if (c) free.splice(free.indexOf(c), 1);
    return c;
  };
  const fighter = (u: OwnUnit): boolean => u.kind === FIGHTER || u.kind === MULTIROLE;
  // intercept enemy aircraft over or near its places (only nations it fights)
  let intercepts = 0;
  const hunted = new Set(air.filter((u) => u.air?.m === M_INTERCEPT && u.air.st !== PARKED).map((u) => u.air?.tgt));
  for (const s of k.sightings) {
    if (intercepts >= MAX_INTERCEPTS || s.id === undefined || s.cat !== AIR_CAT || s.age > AIR_FRESH || !hostile(s.nation) || hunted.has(s.id)) continue;
    if (!own.places.some((p) => dist(p.x, p.y, s.x, s.y) <= INTERCEPT_M)) continue;
    const f = take(fighter, s); if (!f) break;
    out.push({ t: 'sortie', unit: f.id, mission: M_INTERCEPT, target: s.id }); intercepts++; hunted.add(s.id);
  }
  let orders = 0;
  // a standing patrol over the capital while pressed
  if (pressed && !air.some((u) => u.air?.m === M_PATROL && u.air.st !== PARKED)) {
    const f = take(fighter, core); if (f) { out.push({ t: 'sortie', unit: f.id, mission: M_PATROL, x: core.x, y: core.y }); orders++; }
  }
  if (post.war) {
    // close air support for its own units in a fight
    const covered = new Set(air.filter((u) => u.air?.m === M_CAS && u.air.st !== PARKED).map((u) => u.air?.tgt));
    for (const g of own.units.filter((u) => u.engaged && !u.air && !SHIPS.has(u.kind)).sort((a, b) => a.id - b.id)) {
      if (orders >= MAX_ORDERS || covered.has(g.id)) continue;
      const c = take((u) => STRIKERS.has(u.kind), g); if (!c) break;
      out.push({ t: 'sortie', unit: c.id, mission: M_CAS, target: g.id }); covered.add(g.id); orders++;
    }
    // strikes on enemy units it has classified: anywhere in reach for a bold nation, near home for a cautious one
    const struck = new Set(air.filter((u) => u.air?.m === M_STRIKE && u.air.st !== PARKED).map((u) => u.air?.tgt));
    const homeOnly = caut > 0.6 && agg < 0.5;
    const targets = k.sightings.filter((s) => s.id !== undefined && s.cat !== AIR_CAT && s.level >= 2 && s.age <= GROUND_FRESH && hostile(s.nation) && !struck.has(s.id) && (!homeOnly || own.places.some((p) => dist(p.x, p.y, s.x, s.y) <= HOME_STRIKE_M)))
      .sort((a, b) => (k.tables.value[b.kind] ?? 0) - (k.tables.value[a.kind] ?? 0) || dist(a.x, a.y, core.x, core.y) - dist(b.x, b.y, core.x, core.y));
    for (const s of targets) {
      if (orders >= MAX_ORDERS) break;
      const c = take((u) => (STRIKERS.has(u.kind) || u.kind === BOMBER) && dist(u.x, u.y, s.x, s.y) <= STRIKE_REACH_M, s); if (!c) continue;
      out.push({ t: 'sortie', unit: c.id, mission: M_STRIKE, target: s.id }); orders++;
    }
    // a bold nation's bombers hit the enemy's nearest place
    if (agg > 0.6 && orders < MAX_ORDERS) {
      const aim = k.places.filter((p) => p.owner === post.target).sort((a, b) => dist(a.x, a.y, core.x, core.y) - dist(b.x, b.y, core.x, core.y) || a.node - b.node)[0];
      const b = aim ? take((u) => u.kind === BOMBER, aim) : undefined;
      if (aim && b) { out.push({ t: 'sortie', unit: b.id, mission: M_STRIKE, node: aim.node }); orders++; }
    }
  }

  // ---- ships
  const fleet = own.units.filter((u) => SHIPS.has(u.kind)).sort((a, b) => a.id - b.id);
  const bold = agg > 0.5 && !(caut > 0.6), trader = greed > 0.7;
  const ports = post.war ? k.places.filter((p) => p.owner === post.target && p.tier === PORT) : [];
  let blockading = fleet.some((u) => u.naval === N_BLOCKADE);
  for (const s of fleet) {
    if (orders >= MAX_ORDERS) break;
    // a hurt ship, or one sent out with nothing left to do, goes home to refit
    if ((s.str < 50 || (s.ammo ?? 100) < 25) && (s.docked ?? -1) < 0 && s.naval !== N_PORT) { out.push({ t: 'naval', unit: s.id, mission: N_PORT, node: -1 }); orders++; continue; }
    if (!post.war || !bold || s.naval || s.str < 80 || (s.ammo ?? 100) < 60 || (s.fuel ?? 100) < 60 || !ports.length) continue;
    const aim = [...ports].sort((a, b) => dist(a.x, a.y, s.x, s.y) - dist(b.x, b.y, s.x, s.y) || a.node - b.node)[0] as { node: number };
    const block = !trader && !blockading && fleet.length >= 2 && agg > 0.6;
    out.push({ t: 'naval', unit: s.id, mission: block ? N_BLOCKADE : N_BOMBARD, node: aim.node }); orders++;
    if (block) blockading = true;
  }
  return out;
}
