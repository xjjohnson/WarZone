// The operational layer (design 12.8): every 5 game minutes a computer nation turns its posture into orders: what to build and
// train, where the garrison and the field army stand, whether the army marches, how it is supplied. Pure: a Knowledge in, orders out.
// The nation plays by the player's rules: the orchestrator checks every order with the same `why` functions the player's commands use.
import { AGGRESSION, CAUTION, GREED } from './personality.js';
import { perceive, type Knowledge, type OwnPlace } from './perception.js';

export const OP_TICKS = 50;

export type Order =
  | { t: 'build'; node: number; structure: number }
  | { t: 'train'; node: number; kind: number }
  | { t: 'move'; unit: number; node: number }
  | { t: 'depot'; node: number }
  | { t: 'fallback'; unit: number; pct: number }
  | { t: 'tax'; rate: number }
  | { t: 'research'; tech: number }
  /** Air and sea layer (airsea.ts): a sortie for a based aircraft, a naval order for a ship. */
  | { t: 'sortie'; unit: number; mission: number; x?: number; y?: number; target?: number; node?: number }
  | { t: 'naval'; unit: number; mission: number; node: number };

/** What the strategic layer wants this nation to be doing about each other nation. */
export interface Posture {
  /** The nation it is preparing against or fighting (-1 none) and whether it is at war with it. */
  target: number; war: boolean; mobilized: boolean;
  /** Nations at war with it, and nations it is climbing toward (the threats and the aims). */
  enemies: number[];
}

// Indices into the kind and structure lists (production.ts) and place tiers (places.ts), kept here so this file stays pure.
const TRUCK = 0, ARMOUR = 1, FOOT = 2, RECON = 3, ENGINEER = 5, MOBILE_RADAR = 27;
/** Index of the Air defence tech in TECHS: it unlocks the mobile radar. */
const AIR_DEFENCE_TECH = 8;
const BARRACKS = 0, MOTOR = 1, FINANCE = 6, LABS = 7;
const CORE = 0, MID = 1, BASE = 5;
/** Ground kinds the layer commands. */
const GROUND = new Set([TRUCK, ARMOUR, FOOT, RECON, ENGINEER]);
/** Field units within this many metres of the rally node count as assembled. */
const ASSEMBLED_M = 6000;
/** An army marches when its assembled strength is this share of the enemy's perceived strength times the needed ratio. */
const MARCH_SHARE = 0.9;
/** A marching unit below this share of strength turns back. */
const TURN_BACK = 45;

/** Presence points one full-strength foot unit gives (places.ts presenceOf: strength / 4). */
const FOOT_PRESENCE = 25;

/** Enemy contacts this close to the capital (metres) pull the field army home before it does anything else. */
export const DEFEND_M = 60000;
/** Scouting and retreat (design 12.8): recon walks up to within this distance of the enemy place it is sent to, and a column that sees this multiple of its own local strength falls back. */
export const SCOUTED_M = 8000, LOSING_RATIO = 1.6, LOCAL_M = 25000;
/** Contact reports older than this many ticks do not count for local fights. */
const FRESH_TICKS = 600;

const dist = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);

/** Orders for one operational pass. */
export function plan(k: Knowledge, t: readonly number[], post: Posture, neededRatio: number): Order[] {
  const out: Order[] = [], own = k.own;
  if (!own.places.length) return out;
  const agg = t[AGGRESSION] as number, caut = t[CAUTION] as number, greed = t[GREED] as number;
  const pressed = post.war || post.mobilized;
  const core = [...own.places].sort((a, b) => b.tier === CORE ? 1 : a.tier === CORE ? -1 : a.tier - b.tier || a.node - b.node).find((p) => p.tier === CORE) ?? (own.places[0] as OwnPlace);
  let funds = own.funds;
  const reserve = 15 + 25 * caut;

  // ---- money: tax rate follows the treasury, research is never idle
  if (!own.broke && funds < 10 && own.taxRate < 1.25) out.push({ t: 'tax', rate: 1.25 });
  else if (funds > 120 && own.taxRate > 1) out.push({ t: 'tax', rate: 1 });
  if (!own.researching && own.techOptions.length) out.push({ t: 'research', tech: own.techOptions[Math.floor(((agg + greed) * 7 + k.tick / OP_TICKS) % own.techOptions.length)] as number });

  // ---- structures: a basic set in the core city first, then each city, then the economy and the labs
  const wanted = (p: OwnPlace): [number, number][] =>
    p.tier === CORE ? [[BARRACKS, 1], [MOTOR, 1], [FINANCE, 1], [LABS, 1], [BARRACKS, 2], [MOTOR, 2]]
      : p.tier === MID ? [[BARRACKS, 1], [MOTOR, 1], [FINANCE, 1]] : p.tier === BASE ? [[BARRACKS, 1], [MOTOR, 1]] : [[BARRACKS, 1], [FINANCE, 1]];
  for (const p of own.places) {
    if (p.building || funds <= reserve + 40) continue;
    const pick = wanted(p).find(([s, lvl]) => (p.levels[s] ?? 0) < lvl);
    if (pick) { out.push({ t: 'build', node: p.node, structure: pick[0] }); funds -= 40; }
  }

  // ---- forces by role
  const units = own.units.filter((u) => GROUND.has(u.kind));
  const queuedAt = new Map<number, number>(); for (const p of own.places) queuedAt.set(p.node, p.queued);
  const count = (kind: number): number => units.filter((u) => u.kind === kind).length;
  const slots = garrisonSlots(k, post);
  const wantFoot = slots.reduce((a, s) => a + s.cap, 0), wantArmour = Math.round(2 + 8 * agg + (pressed ? 4 : 0)), wantRecon = 1, wantEngineer = 1;
  const inQueue = own.places.reduce((a, p) => a + p.queued, 0);
  const need: [number, number][] = [[FOOT, wantFoot - count(FOOT)], [ARMOUR, wantArmour - count(ARMOUR)], [RECON, wantRecon - count(RECON)], [ENGINEER, wantEngineer - count(ENGINEER)]];
  need.sort((a, b) => (pressed && b[0] === ARMOUR ? 1 : 0) - (pressed && a[0] === ARMOUR ? 1 : 0) || b[1] - a[1]);
  let budget = Math.max(0, funds - reserve), queued = inQueue;
  for (const [kind, short] of need) {
    for (let n = 0; n < short && n < 2 && queued < 6; n++) {
      const cost = KIND_COST[kind] as number;
      if (budget < cost) break;
      // the first place that makes this kind: needs its structure
      const s = kind === ARMOUR || kind === RECON ? MOTOR : BARRACKS;
      const at = own.places.filter((p) => (p.levels[s] ?? 0) > 0 && (queuedAt.get(p.node) ?? 0) < 3).sort((a, b) => (queuedAt.get(a.node) ?? 0) - (queuedAt.get(b.node) ?? 0) || a.node - b.node)[0];
      if (!at) break;
      out.push({ t: 'train', node: at.node, kind }); queuedAt.set(at.node, (queuedAt.get(at.node) ?? 0) + 1); budget -= cost; queued++;
    }
  }

  // ---- sensors (design S7): once Air defence is researched, one mobile radar per nation, parked at a place with a motor pool level 2.
  // A unit that stands still deploys by itself, so parking it is all the AI has to do.
  if (!own.techOptions.includes(AIR_DEFENCE_TECH) && !own.units.some((u) => u.kind === MOBILE_RADAR) && budget >= (KIND_COST[MOBILE_RADAR] as number)) {
    const at = own.places.filter((p) => (p.levels[MOTOR] ?? 0) >= 2 && (queuedAt.get(p.node) ?? 0) < 3).sort((x, y) => x.node - y.node)[0];
    if (at) { out.push({ t: 'train', node: at.node, kind: MOBILE_RADAR }); budget -= KIND_COST[MOBILE_RADAR] as number; queued++; }
  }

  // ---- garrison: foot units hold the places that need them, the border ones first
  const foot = units.filter((u) => u.kind === FOOT);
  const free = slots.map((s) => ({ ...s, left: s.cap })), assigned = new Set<number>();
  for (const u of foot) { const s = free.find((f) => f.left > 0 && dist(u.x, u.y, f.x, f.y) < 1500); if (s) { s.left--; assigned.add(u.id); } }
  for (const u of foot) {
    if (assigned.has(u.id) || u.moving) continue;
    const s = free.filter((f) => f.left > 0).sort((a, b) => Number(b.taken) - Number(a.taken) || dist(u.x, u.y, a.x, a.y) - dist(u.x, u.y, b.x, b.y) || a.node - b.node)[0];
    if (!s) continue;
    s.left--; assigned.add(u.id);
    if (u.node >= 0 && u.node !== s.node) out.push({ t: 'move', unit: u.id, node: s.node });
  }

  // ---- field army: gather at the rally node, march when strong enough, turn back when hurt
  const field = units.filter((u) => u.kind === ARMOUR || u.kind === RECON);
  const aim = post.target >= 0 ? k.places.filter((p) => p.owner === post.target) : [];
  const rally = rallyNode(own.places, aim, core);
  for (const u of field) if (u.fallback === 0) out.push({ t: 'fallback', unit: u.id, pct: 30 });
  if (!own.depots.includes(rally.node) && own.funds > reserve) out.push({ t: 'depot', node: rally.node });
  if (!own.depots.includes(core.node) && own.funds > reserve) out.push({ t: 'depot', node: core.node });
  const near = field.filter((u) => dist(u.x, u.y, rally.x, rally.y) <= ASSEMBLED_M);
  const armoured = near.filter((u) => u.kind === ARMOUR);
  const enemyPower = post.war && post.target >= 0 ? perceive(k, post.target, caut).perceived : 0;
  const fieldPower = armoured.reduce((a, u) => a + (k.tables.value[u.kind] ?? 0) * (u.str / 100), 0);
  const target = post.war ? nearestEnemyPlace(k, post, rally) : null;
  // the whole nation's power counts against the enemy's reading, scaled by how much of it stands in the field
  // scouting (design 12.8): a nation with no contact on its target does not march blind. Recon goes first; with no recon left it may still march but asks for half as much again.
  const hostile = (n: number): boolean => post.enemies.includes(n) || n === post.target;
  const intel = post.target < 0 || perceive(k, post.target, caut).intel;
  const hasRecon = field.some((u) => u.kind === RECON);
  const margin = intel ? 1 : hasRecon ? Infinity : 1.5;
  const strong = target && armoured.length >= 3 && fieldPower + k.ownPower * 0.25 >= MARCH_SHARE * neededRatio * enemyPower * 0.5 * margin;
  const scoutAt = post.target >= 0 && !intel && (post.war || post.mobilized) ? nearestEnemyPlace(k, post, rally) : null;

  // defend the capital first: enemy contacts near it call every field unit home
  const nearCore = k.sightings.filter((s) => s.age < FRESH_TICKS && hostile(s.nation) && dist(s.x, s.y, core.x, core.y) <= DEFEND_M);
  if (nearCore.length) {
    for (const u of field) if (!u.moving && dist(u.x, u.y, core.x, core.y) > 3000 && u.node >= 0) out.push({ t: 'move', unit: u.id, node: core.node });
    return out;
  }
  const localEnemy = (x: number, y: number): number => k.sightings.filter((s) => s.age < FRESH_TICKS && hostile(s.nation) && dist(s.x, s.y, x, y) <= LOCAL_M).reduce((a, s) => a + (k.tables.value[s.kind] ?? k.tables.blip[0]), 0);
  const localOwn = (x: number, y: number): number => field.filter((u) => dist(u.x, u.y, x, y) <= LOCAL_M).reduce((a, u) => a + (k.tables.value[u.kind] ?? 0) * (u.str / 100), 0);
  for (const u of field) {
    if (u.kind === RECON && scoutAt) { if (!u.moving && u.node >= 0 && dist(u.x, u.y, scoutAt.x, scoutAt.y) > SCOUTED_M) out.push({ t: 'move', unit: u.id, node: scoutAt.node }); continue; }
    // a column that sees clearly more than it has falls back to the rally point instead of fighting on
    const foe = localEnemy(u.x, u.y);
    if (foe > 0 && foe > LOSING_RATIO * localOwn(u.x, u.y) && u.node >= 0 && dist(u.x, u.y, rally.x, rally.y) > ASSEMBLED_M) { out.push({ t: 'move', unit: u.id, node: rally.node }); continue; }
    if (u.kind === RECON && !target) { if (!u.moving && u.node >= 0 && dist(u.x, u.y, rally.x, rally.y) > ASSEMBLED_M) out.push({ t: 'move', unit: u.id, node: rally.node }); continue; }
    const marching = target && dist(u.x, u.y, rally.x, rally.y) > ASSEMBLED_M * 1.5;
    if (u.str < TURN_BACK && marching) { if (u.node >= 0 && !u.moving) out.push({ t: 'move', unit: u.id, node: rally.node }); continue; }
    if (u.moving || u.node < 0) continue;
    if (strong && target) out.push({ t: 'move', unit: u.id, node: target.node });
    else if (dist(u.x, u.y, rally.x, rally.y) > ASSEMBLED_M * 0.5 && u.node !== rally.node) out.push({ t: 'move', unit: u.id, node: rally.node });
  }
  return out;
}

/** Price of each trainable kind in millions (production.ts unitCost), for budgeting. */
const KIND_COST: Record<number, number> = { [FOOT]: 5, [ARMOUR]: 23, [RECON]: 8, [ENGINEER]: 8, [MOBILE_RADAR]: 15 };

/** Where foot units should stand: a few at each core city, one at each city and base, more at the places facing the threat. */
export function garrisonSlots(k: Knowledge, post: Posture): { node: number; x: number; y: number; cap: number; taken: boolean }[] {
  const aim = k.places.filter((p) => post.enemies.includes(p.owner) || p.owner === post.target);
  const slots = k.own.places.filter((p) => p.tier === CORE || p.tier === MID || p.tier === BASE || p.unrest !== undefined).map((p) => {
    let cap = p.tier === CORE ? 2 : p.tier === MID || p.tier === BASE ? 1 : 0;
    const d = aim.length ? Math.min(...aim.map((a) => dist(p.x, p.y, a.x, a.y))) : Infinity;
    if (d < 120000 && cap > 0) cap += 1;
    // 6.7: a place we took stays Unsettled and rises unless enough troops stand in it, so it gets at least its Required presence
    if (p.unrest !== undefined) cap = Math.max(cap, Math.ceil(p.need / FOOT_PRESENCE));
    return { node: p.node, x: p.x, y: p.y, cap, taken: p.unrest !== undefined };
  });
  // taken places first, so the nearest idle foot units fill them before the quiet ones
  return slots.sort((a, b) => Number(b.taken) - Number(a.taken));
}
/** Our place closest to what we mean to take (or the core city when there is no aim). */
export function rallyNode(places: OwnPlace[], aim: { x: number; y: number }[], core: OwnPlace): OwnPlace {
  if (!aim.length) return core;
  let best = core, bd = Infinity;
  for (const p of places) { if (p.tier > BASE) continue; const d = Math.min(...aim.map((a) => dist(p.x, p.y, a.x, a.y))); if (d < bd) { bd = d; best = p; } }
  return best;
}
/** The place to attack: the enemy's nearest (by straight line from the rally node), a richer one breaking ties. */
function nearestEnemyPlace(k: Knowledge, post: Posture, from: { x: number; y: number }): { node: number; x: number; y: number } | null {
  const c = k.places.filter((p) => p.owner === post.target);
  if (!c.length) return null;
  return [...c].sort((a, b) => dist(a.x, a.y, from.x, from.y) - a.worth * 500 - (dist(b.x, b.y, from.x, from.y) - b.worth * 500) || a.node - b.node)[0] as { node: number; x: number; y: number };
}
