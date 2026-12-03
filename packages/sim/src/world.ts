import { spreadOf } from './spread.js';
import { createRng, type Rng } from './rng.js';
import type { Command, Snapshot, Industry } from './protocol.js';
import { fnv1a, hex } from './hash.js';
import { edgeSpeedMs, pointOnEdge, KINDS, AIR, MISSILE, isAir, isShip, groundNear, PORT_REACH_M, type Nav } from './nav.js';
import type { Place } from './places.js';
import { setPolicy, resetUnit, markSet, F_READY, F_EMIT, F_FALL } from './policy.js';
import { type Division, divTick, renameDivision, moveToDivision, divName, divisionUnits } from './divisions.js';
import { type Formation, group, groupWhy, merge, assign, swap, rename, split, formBattalion, tidy, expandOrders, formTick } from './formations.js';
import { moveItem, takeStore, sizeOf, type Item } from './layout.js';
import { demolish, MOVE_COST } from './production.js';
import { promote, claimState, buyWhy, buy, cede, placeRep, compoundTick, designate, placeTier, CORE, requiredOf, presenceOf, NEAR_M } from './places.js';
import { takeCommand, orderSquad, setPosts, commitReserve, relocate, relocateWhy, assaultsView, garrisonOf, garrisonMax } from './assault.js';
import { RECRUIT_COST_M, spiesTick, spyView, type Agent, type Incident } from './spies.js';
import { engagedNow, battlesView, endedView, disengage, type Battle, type BattleEnd } from './rounds.js';
import { engage, alive, broken, detonate, dugIn, MISSILE_STRENGTH, ENGAGE_EVERY, type BattleEvent } from './combat.js';
import { sense, SENSE_EVERY, IDENTIFIED, type Contact } from './sense.js';
import { NORMAL, LINK_NOW, sightOf, deployLeft, type Pending } from './comms.js';
import { repairTick, isOut, MOBILITY } from './systems.js';
import { modulesTick, startFit, startLoadout, loadoutWhy, has, speedMul, offroadMul, burnMul, BRIDGING } from './modules.js';
import { nearAirfield } from './transport.js';
import { airTick, sortieOrder, sortieWhy, bandAlt, bingoOf, capacityOf, basedAt, runwayOf, M_MOVE, M_RTB, type Sortie, type SortieReport } from './sortie.js';
import { lifts, liftBurn, liftWhy, liftHome, liftTick } from './airlift.js';
import { harbourTick, navalOrder, navalWhy, sailTo, shipBurn, dockedAt, harbourLevel, blockaded, BERTHS_PER_LEVEL, N_BLOCKADE, type NavalOrder } from './harbour.js';
import { feedTick, type FeedItem } from './feed.js';
import { productionTick, STRUCTURES, buildWhy, trainWhy, startBuild, queueUnit, cancelUnit, cancelBuild, buildSlots, unitSlots } from './production.js';
import { missionTick, skipMission, measure, type Missions } from './missions.js';
import { marketTick, tradeWhy, trade, newIndex } from './market.js';
import { scoutView } from './scout.js';
import { countyView } from './counties.js';
import { type FieldWork, worksTick, workWhy, startWork, cancelWork } from './fieldworks.js';
import { eyesOf, heardPosts, SURFACE_SHARE } from './vision.js';
import { researchTick, researchWhy, startResearch, researchRate, fxOf, type Research } from './research.js';
import { economyTick, dormant, readinessWhy, setReadiness, ledgerOf, READY_BURN, TAX_RATES } from './economy.js';
import { envAt } from './env.js';
import { aboard, board, boardWhy, carrierWhy, startUnload, transportTick } from './transport.js';
import { capabilityOf } from './capability.js';
import type { Parade } from './parade.js';
import { startScenario, scenarioTick, scnView, type Scn } from './scenario.js';
import { AWAY_SLOW, thinkTick, setNation, payUltimatum, refuseUltimatum, intentView, OPENING_PEACE, type AiNation, type Assessment, type NewsItem, type LedgerItem, type Proposal, type Answer, proposeTo, replyTo, breakTreaty, declareBy, aidTo, askAlly, unite, paradeAt, setAlert, diploView } from './nations.js';
import type { Pair } from './ai/ladder.js';
import { addStep, editStep, stepsTick, escortWhy, escortTick, type Step } from './steps.js';
import { standTick, setStand, standWhy, STAND_EVERY, type Stand } from './standing.js';
import { intentExpand, intentTick, fireAtWhy, ATTACK as ATTACK_I, type Mark } from './intent.js';
import { dayOfYear, seasonUpdate, supplyTick, workTick, workTime, rebuildBlocked, burnPerM, partsSpeed, SUPPLY_EVERY, ENGINEER, FALLBACK_DEFAULT, CARGO_MAX, DEPOT_START, DEPOT_MAX, POINTS_PER_M } from './supply.js';

/** Game seconds per sim tick (design section 4). */
export const TICK_SECONDS = 6;
/** Demo unit speed in map units per game second (placeholder until real movement lands in Phase 2). */
const SPEED = 0.01;
/** Share of its road speed a ground unit keeps when it moves across country in a battle. */
export const OFFROAD_K = 0.4;
/** A ground unit can move across country (it has a speed and is neither an aircraft, a ship nor a missile). */
/** Fixed emplacements (SAM battery, ground radar) have no speed: they never take a move order. */
export const immobile = (kind: number): boolean => ((KINDS[kind] as { kmh: number } | undefined)?.kmh ?? 0) <= 0;
export const canManeuver = (kind: number): boolean => !isAir(kind) && !isShip(kind) && kind !== MISSILE && ((KINDS[kind] as { kmh: number } | undefined)?.kmh ?? 0) > 0;
const MODE_INDEX: Record<string, number> = { observe: 0, penetrate: 1, sabotage: 2, subvert: 3, steal: 4 };
const CAP = 4096;

/**
 * Struct-of-arrays world state. Ids are indices. This is the kernel's placeholder content:
 * units that march to targets, enough to prove determinism, saves and speed independence.
 */
export interface World {
  seed: number;
  tick: number;
  rng: Rng;
  count: number;
  x: Float32Array;
  y: Float32Array;
  tx: Float32Array;
  ty: Float32Array;
  owner: Int32Array;
  /** Road units (design 2.1): current node (-1 = free-moving demo unit), route nodes and edges, leg index, metres done on the leg. */
  kind: Uint8Array;
  node: Int32Array;
  dest: Int32Array;
  leg: Int32Array;
  along: Float32Array;
  routes: ({ nodes: number[]; edges: number[] } | null)[];
  blocked: Uint8Array;
  /** Blown edges. Part of the saved state. */
  blown: Set<number>;
  /** The road graph, attached by the host (not saved; the pack checksum is). */
  nav: Nav | null;
  /** Per nation: what it knows of other nations' units (design 6.1). */
  contacts: Map<number, Map<number, Contact>>;
  /** Supply (design 2.3): fuel and supply stock per unit (percent), engineer work, depots as [owner, node], season state. */
  fuel: Float32Array;
  sup: Float32Array;
  /** Logistics (design 6.0d): Ammo and Parts per unit in percent (`sup` is Rations), truck load in points, fall-back threshold in percent (0 off) and whether the unit already fell back. Saved. */
  ammo: Float32Array; parts: Float32Array; cargo: Float32Array; fallback: Uint8Array; fellBack: Uint8Array;
  /** Stock of each depot (same order as `depots`): fuel, ammo, parts, rations in points. Saved. Derived: road reach of each depot. */
  depotStock: number[][]; reach: Map<number, number>[];
  /** Comms (design 6.2, 6.5): emission posture per unit (0 Silent, 1 Normal, 2 Active), relayed reports on their way, and what cut-off units hold until they can report. Saved. Derived: each unit's link state at the last sweep. */
  /** Disabled systems (design 9.1): repair ticks left per unit and system (Sensors, Weapons, Mobility, Comms), 4 per unit. Saved. */
  dis: Int32Array;
  /** Equipment (design 8.0): module in each of 2 slots per unit, aircraft loadout preset, and a refit in progress (ticks left, slot or -1 for a loadout, module or preset). Saved. */
  mods: Uint8Array; load: Uint8Array; fitLeft: Int32Array; fitSlot: Int8Array; fitMod: Uint8Array;
  /** Derived: unusable edges for a unit with a bridging kit (snow closures only). */
  closedOnly: Set<number>;
  emit: Uint8Array; pending: Pending[]; outbox: Map<number, Map<number, Contact>>; link: Uint8Array;
  /** Aircraft altitude in metres above sea level (0 for ground units). Saved. */
  alt: Float32Array;
  /** Combat (design 3.1): strength and morale 0 to 100, ticks standing still (for entrenching). Saved. */
  str: Float32Array; mor: Float32Array; still: Int32Array;
  /** Battles in rounds (rounds.ts): per unit the tick of its last contact plus one (0 never; negative: breaking away until that tick). Fights in progress and the last finished ones. Saved. */
  eng: Int32Array; battles: Battle[]; battleNext: number; battleEnds: BattleEnd[];
  /** 1 when a ground unit has left the roads to move across country in a battle (design 16.4, battlefield view). Saved. */
  xc: Uint8Array;
  /** Transport (design 7.1): the unit carrying this one (-1 none), ticks a carrier still needs to load or unload, 1 while it unloads. Saved. */
  carrier: Int32Array; busy: Int32Array; unloading: Uint8Array;
  /** Home awareness (design 6.1a): states each nation holds, and the locals' reputation of each nation per state (0 to 100). Saved. */
  held: Map<number, Set<number>>; rep: Map<number, Map<number, number>>;
  /** Treasury of each nation in millions (design 6.0c; the full budget arrives with the economy, Phase 4). Saved. */
  funds: Map<number, number>;
  /** Economy (design 11): readiness per unit (0 Reserve, 1 Ready, 2 Alert, 3 Combat) and ticks left waking from Reserve; tax-rate setting and hours of unpaid bills per nation. Saved. */
  research: Map<number, Research>;
  /** Market price index of Fuel, Ammo, Parts and Rations (design 11.3). Saved. */
  market: number[];
  /** Missions per nation (design 11.3): up to three, money rewards. Saved. */
  missions: Map<number, Missions>;
  ready: Uint8Array; wake: Int32Array; taxRate: Map<number, number>; broke: Map<number, number>;
  workEdge: Int32Array;
  workLeft: Int32Array;
  depots: [number, number][];
  /** Snow-closed passes that engineers have cleared for this winter. Saved. */
  opened: Set<number>;
  /** Day of the year at tick 0 (0 to 364). Saved. */
  startDay: number;
  /** Derived, rebuilt after loading: snow-closed edges, every unusable edge, which day those were computed for, supply reach per nation. */
  closedNow: Set<number>;
  blockedAll: Set<number>;
  dayKey: number;
  supply: Map<number, Map<number, number>>;
  supplyDirty: boolean;
  /** Derived: remaining waypoints of each sailing ship (rebuilt from position and target when missing, e.g. after a load). */
  seaPath: Map<number, [number, number][]>;
  /** Tracked places by graph node (design 3.2). Saved. */
  places: Map<number, Place>;
  /** Recent battle events for the report (derived, newest last, not saved). */
  reports: BattleEvent[];
  /** Spies (design 6.3): agents, nation Counterintel, caught-agent incidents and the next agent id. Saved. */
  agents: Agent[]; counterintel: Map<number, number>; incidents: Incident[]; nextAgent: number;
  /** Field works built by engineers (fieldworks.ts) and the next id. */
  works: FieldWork[]; nextWork: number;
  /** Computer-run nations (design 12.2, Phase 5): archetype and personality weights. Saved. Derived: what each concluded about the others at its last think. */
  nations: Map<number, AiNation>; assessed: Map<number, Map<number, Assessment>>;
  /** Escalation ladder per (nation, target) pair, the news feed, the deterrence ledger, wars (pair key to start tick) and the tick the opening peace ends (design 12.5, 12.7). Saved. */
  treaties: Map<number, { kind: number; since: number }>; proposals: Proposal[]; answers: Answer[]; breakers: Map<number, number>; deals: Map<number, number>; aid: Map<number, number>; parades: Parade[]; alert: Map<number, number>; hollow: Map<number, number>; /** Diplomacy: a nation's trust in another (key a*65536+b, 0 to 100, default 50), and who started each war (war key to the attacker). */ trust: Map<number, number>; warBy: Map<number, number>; /** The tick `a` last asked `b` to join a war (key a*65536+b). */ asked: Map<number, number>; /** 4B.7: nations without a national capital, with the tick it fell. */ shock: Map<number, number>;
  ladder: Map<number, Pair>; feed: FeedItem[]; news: NewsItem[]; ledger: LedgerItem[]; wars: Map<number, number>; peaceUntil: number;
  /** Formations (design 7.1): companies and battalions, the next id and how many each nation has formed per echelon (key owner * 4 + echelon). Saved. */
  forms: Map<number, Formation>; formNext: number; formOrd: Map<number, number>;
  /** Standing postures per unit (standing.ts). Saved. */
  standing: Map<number, Stand>;
  /** Attack and Occupy order marks per unit (intent.ts). Saved. The refusals are what the player's orders were told, newest last; they are not saved. */
  intents: Map<number, Mark>; steps: Map<number, Step[]>; escort: Map<number, number>; refusals: [number, number, string][];
  /** 6.5: divisions, which division each unit is in, and the next id. Saved. */
  divs: Map<number, Division>; divOf: Map<number, number>; divNext: number;
  /** 6.8: policy records (corps and division) and the settings each unit was given by hand (bit per setting). Saved. */
  policy: Map<number, number[]>; unitSet: Map<number, number>;
  /** Away mode (design 4): true while the host catches up time the app was closed; whether computer nations may start a war on the player then (a setting, saved); and how many attacks were held back (saved, shown in the briefing). */
  away: boolean; attacksWhileAway: boolean; heldFire: number;
  /** The scenario chosen at the start (mode, chapter, milestones, Chronicle); null for a sandbox started by hand. Saved. */
  scn: Scn | null;
  queue: Command[];
  /** Aircraft at bases (sortie.ts): home base, sortie state and mission per based aircraft; the sortie reports; naval orders (harbour.ts). */
  air: Map<number, Sortie>; sortieLog: SortieReport[]; naval: Map<number, NavalOrder>;
}

export function createWorld(seed: number): World {
  return {
    seed, tick: 0, rng: createRng(seed), count: 0, air: new Map(), sortieLog: [], naval: new Map(), standing: new Map(), intents: new Map(), steps: new Map(), escort: new Map(), refusals: [], divs: new Map(), divOf: new Map(), divNext: 1, policy: new Map(), unitSet: new Map(), away: false, attacksWhileAway: false, heldFire: 0, scn: null, nations: new Map(), assessed: new Map(), treaties: new Map(), proposals: [], answers: [], breakers: new Map(), deals: new Map(), aid: new Map(), parades: [], alert: new Map(), hollow: new Map(), trust: new Map(), warBy: new Map(), asked: new Map(), shock: new Map(), ladder: new Map(), feed: [], news: [], ledger: [], wars: new Map(), peaceUntil: OPENING_PEACE,
    x: new Float32Array(CAP), y: new Float32Array(CAP), tx: new Float32Array(CAP), ty: new Float32Array(CAP),
    owner: new Int32Array(CAP), queue: [], forms: new Map(), formNext: 1, formOrd: new Map(),
    kind: new Uint8Array(CAP), node: new Int32Array(CAP).fill(-1), dest: new Int32Array(CAP).fill(-1), leg: new Int32Array(CAP), along: new Float32Array(CAP),
    routes: new Array<{ nodes: number[]; edges: number[] } | null>(CAP).fill(null), blocked: new Uint8Array(CAP), blown: new Set(), nav: null, contacts: new Map(),
    alt: new Float32Array(CAP), str: new Float32Array(CAP).fill(100), mor: new Float32Array(CAP).fill(100), still: new Int32Array(CAP), eng: new Int32Array(CAP), battles: [], battleNext: 1, battleEnds: [], xc: new Uint8Array(CAP), held: new Map(), rep: new Map(), funds: new Map(), research: new Map(), market: newIndex(), missions: new Map(), ready: new Uint8Array(CAP).fill(1), wake: new Int32Array(CAP), taxRate: new Map(), broke: new Map(), carrier: new Int32Array(CAP).fill(-1), busy: new Int32Array(CAP), unloading: new Uint8Array(CAP), fuel: new Float32Array(CAP).fill(100), sup: new Float32Array(CAP).fill(100), ammo: new Float32Array(CAP).fill(100), parts: new Float32Array(CAP).fill(100), cargo: new Float32Array(CAP), fallback: new Uint8Array(CAP).fill(FALLBACK_DEFAULT), fellBack: new Uint8Array(CAP), depotStock: [], reach: [], dis: new Int32Array(CAP * 4), mods: new Uint8Array(CAP * 2), load: new Uint8Array(CAP), fitLeft: new Int32Array(CAP), fitSlot: new Int8Array(CAP), fitMod: new Uint8Array(CAP), closedOnly: new Set(), emit: new Uint8Array(CAP).fill(NORMAL), pending: [], outbox: new Map(), link: new Uint8Array(0), workEdge: new Int32Array(CAP).fill(-1), workLeft: new Int32Array(CAP),
    depots: [], opened: new Set(), startDay: 335, closedNow: new Set(), blockedAll: new Set(), dayKey: -1, supply: new Map(), supplyDirty: true, seaPath: new Map(), places: new Map(), reports: [], agents: [], counterintel: new Map(), incidents: [], nextAgent: 1, works: [], nextWork: 1,
  };
}

/** The graph node closest to a point (a linear scan: only used when a unit leaves or rejoins the roads). */
export function nearestNode(nav: Nav, x: number, y: number): number {
  let best = 0, bd = Infinity;
  for (let k = 0; k < nav.nodeX.length; k++) { const dx = (nav.nodeX[k] as number) - x, dy = (nav.nodeY[k] as number) - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = k; } }
  return best;
}

export function attachNav(w: World, nav: Nav): void { w.nav = nav; w.dayKey = -1; rebuildBlocked(w); }

function plan(w: World, u: number, from: number): void {
  const nav = w.nav;
  if (!nav || w.dest[u] === from) { w.routes[u] = null; w.dest[u] = -1; w.blocked[u] = 0; return; }
  const r = nav.route(from, w.dest[u] as number, blockedFor(w, u));
  w.routes[u] = r; w.leg[u] = 0; w.along[u] = 0; w.node[u] = from;
  w.blocked[u] = r ? 0 : 1;
}

/** Edges a unit cannot use: a bridging kit crosses blown bridges, so only snow closures stop it. */
const blockedFor = (w: World, u: number): Set<number> => (has(w, u, BRIDGING) ? w.closedOnly : w.blockedAll);

/** Advance one road unit by dt seconds along its route. */
function drive(w: World, u: number, dt: number): void {
  const nav = w.nav as Nav;
  let rem = dt;
  while (rem > 0) {
    const r = w.routes[u];
    if (!r) return;
    const leg = w.leg[u] as number, e = r.edges[leg];
    if (e === undefined) { w.routes[u] = null; w.dest[u] = -1; w.node[u] = r.nodes[r.nodes.length - 1] as number; return; }
    if (blockedFor(w, u).has(e)) { plan(w, u, r.nodes[leg] as number); continue; }
    if ((w.fuel[u] as number) <= 0) return; // out of fuel: stalled until supply reaches it
    const v = edgeSpeedMs(nav, e, w.kind[u] as number) * partsSpeed(w.parts[u] as number) * speedMul(w, u) * fxOf(w, w.owner[u] as number, 'speed') * (w.blown.has(e) ? 0.25 : 1), left = (nav.edgeLen[e] as number) - (w.along[u] as number);
    if (!(v > 0)) return; // no speed on this road (an emplacement, or a total stall): wait instead of dividing by zero
    const need = left / v;
    const burn = burnPerM(w.kind[u] as number, nav.edgeUp[e] as number, nav.edgeLen[e] as number) * burnMul(w, u) * (READY_BURN[w.ready[u] as number] ?? 1) * fxOf(w, w.owner[u] as number, 'fuel');
    // run out of fuel part-way along the edge when the tank cannot cover what remains of the step
    const reach = burn > 0 ? Math.max(0, w.fuel[u] as number) / burn : Infinity;
    if (need <= rem && left <= reach) { rem -= need; w.fuel[u] = (w.fuel[u] as number) - burn * left; w.along[u] = 0; w.leg[u] = leg + 1; w.node[u] = r.nodes[leg + 1] as number; }
    else { const m = Math.min(v * rem, reach); w.along[u] = (w.along[u] as number) + m; w.fuel[u] = Math.max(0, (w.fuel[u] as number) - burn * m); rem = 0; }
  }
}

/**
 * What a moving unit still has to do (design 4B.5): the road edges left on its route (the first one partly driven), the free-moving goal point
 * for aircraft, ships and cross-country marches, and the seconds the march should take at today's speed (a guide: fuel stops and blocked bridges
 * are not predicted).
 */
export function marchOf(w: World, u: number): { eta: number; edges: number[]; goal: [number, number] | null } {
  const nav = w.nav, r = w.routes[u];
  if ((w.node[u] as number) >= 0 && nav && r) {
    const leg = w.leg[u] as number, edges = r.edges.slice(leg);
    let eta = 0;
    edges.forEach((e, k) => { const v = edgeSpeedMs(nav, e, w.kind[u] as number) * partsSpeed(w.parts[u] as number) * speedMul(w, u) * fxOf(w, w.owner[u] as number, 'speed') * (w.blown.has(e) ? 0.25 : 1); eta += ((nav.edgeLen[e] as number) - (k === 0 ? (w.along[u] as number) : 0)) / Math.max(0.1, v); });
    return { eta, edges, goal: null };
  }
  const dx = (w.tx[u] as number) - (w.x[u] as number), dy = (w.ty[u] as number) - (w.y[u] as number), len = Math.hypot(dx, dy);
  if (len < 1) return { eta: 0, edges: [], goal: null };
  const free = isAir(w.kind[u] as number) || isShip(w.kind[u] as number), kmh = (KINDS[w.kind[u] as number] as { kmh: number }).kmh / 3.6;
  const v = free ? kmh : w.xc[u] ? kmh * OFFROAD_K * envAt(w, u).speed * partsSpeed(w.parts[u] as number) * speedMul(w, u) * offroadMul(w, u) : SPEED;
  if (!free && !w.xc[u]) return { eta: 0, edges: [], goal: null };
  return { eta: len / Math.max(0.1, v), edges: [], goal: [w.tx[u] as number, w.ty[u] as number] };
}

/** Commands are applied at the start of the next tick, in arrival order. */
export function enqueue(w: World, c: Command): void { w.queue.push(c); }

/** One fixed step. Order: commands, AI intents (none yet), orders, movement. */
const STAND_CANCEL = new Set(['moveTo', 'move', 'maneuver', 'sail', 'fly', 'stop', 'board']);
export function step(w: World): void {
  thinkTick(w); // computer nations decide first, so what they order is applied this tick and the queue is empty between ticks
  applyCommands(w);
  stepWorld(w);
}

/**
 * Apply everything waiting in the queue, in order, and empty it. The step does this once per tick; the worker also calls it the
 * moment a player command arrives, so a button press takes effect at once instead of at the next 6 game second tick. Applying early
 * gives the same state as applying at the start of the next step (the queue order is the same), so a given sequence of
 * commands and steps still always gives the same world.
 */
/** Tell the player why an order was not carried out (the last 8 are kept, the newest last). */
export function refuse(w: World, owner: number, text: string): void {
  const last = w.refusals[w.refusals.length - 1];
  if (last && last[0] === w.tick && last[1] === owner && last[2] === text) return; // one line for a formation of many
  w.refusals.push([w.tick, owner, text]); if (w.refusals.length > 8) w.refusals.shift();
}

const bandAltOf = (w: World, u: number): number => bandAlt(w, w.kind[u] as number, (w.air.get(u) as Sortie).band, w.x[u] as number, w.y[u] as number);
export function applyCommands(w: World): void {
  for (const c of expandOrders(w, intentExpand(w, w.queue, (o, t) => refuse(w, o, t)))) {
    // a unit aboard a transport takes no orders of its own until it is unloaded
    if ('unit' in c && c.unit >= 0 && c.unit < w.count && aboard(w, c.unit)) continue;
    // a hands-on move or stop replaces the unit's standing posture; set it again after the move
    if ('unit' in c && STAND_CANCEL.has(c.type)) { w.standing.delete(c.unit); w.intents.delete(c.unit); }
    if (c.type === 'stop' && 'unit' in c) { w.steps.delete(c.unit); w.escort.delete(c.unit); }
    if (c.type === 'escort') { if (c.target < 0) w.escort.delete(c.unit); else { const why = escortWhy(w, c.owner, c.unit, c.target); if (why) refuse(w, c.owner, why); else { w.escort.set(c.unit, c.target); w.steps.delete(c.unit); w.standing.delete(c.unit); w.intents.delete(c.unit); } } continue; }
    if (c.type === 'then') { const why = addStep(w, c.owner, c.units, c.intent, c.node, c.share); if (why) refuse(w, c.owner, why); continue; }
    if (c.type === 'thenEdit') { editStep(w, c.owner, c.unit, c.index, c.op); continue; }
    if (c.type === 'orderMark') { if (c.unit >= 0 && c.unit < w.count) { const m: Mark = { k: c.k, node: c.node, t: w.tick }; if (c.keep !== undefined) m.keep = c.keep; if (c.hunt !== undefined) m.hunt = c.hunt; w.intents.set(c.unit, m); } continue; }
    if (c.type === 'fireAt') { for (const u of [...c.units].sort((a, b) => a - b)) { if (c.target < 0) { const m = w.intents.get(u); if (m?.aim && w.owner[u] === c.owner) w.intents.delete(u); continue; } const why = fireAtWhy(w, c.owner, u, c.target); if (why) { refuse(w, c.owner, why); break; } w.intents.set(u, { k: ATTACK_I, node: w.node[u] as number, t: w.tick, hunt: c.target, aim: 1 }); } continue; }
    if (c.type === 'stand') { w.intents.delete(c.unit); const why = standWhy(w, c.owner, c.unit, c.mode, c.node ?? -1, c.points ?? []); if (why) { if (c.mode !== 0) refuse(w, c.owner, why); } else setStand(w, c.unit, c.mode, c.node ?? -1, c.radius, c.points ?? []); continue; }
    if (c.type === 'scenario') { startScenario(w, c, (o, st) => { const s = w.held.get(o) ?? new Set<number>(); s.add(st); claimState(w, o, st); designate(w); w.held.set(o, s); }); continue; }
    if (c.type === 'sortie' && c.mission === M_RTB && c.unit >= 0 && c.unit < w.count && w.owner[c.unit] === c.owner && lifts(w.kind[c.unit] as number)) { const why = liftHome(w, c.unit); if (why) refuse(w, c.owner, why); continue; }
    if (c.type === 'sortie') { if (c.unit >= 0 && c.unit < w.count && w.owner[c.unit] === c.owner) { const t = { x: c.x, y: c.y, unit: c.target, node: c.node, aim: c.aim }; const why = sortieWhy(w, c.unit, c.mission, t); if (why) refuse(w, c.owner, why); else sortieOrder(w, c.unit, c.mission, { ...t, r: c.r, band: c.band }); } continue; }
    if (c.type === 'band') { const s = w.air.get(c.unit); if (s && w.owner[c.unit] === c.owner && c.band >= 0 && c.band <= 2) { s.band = c.band; if ((w.alt[c.unit] as number) > 0) w.alt[c.unit] = bandAltOf(w, c.unit); } continue; }
    if (c.type === 'naval') { const why = navalWhy(w, c.owner, c.unit, c.mission, c.node); if (why) refuse(w, c.owner, why); else if (!navalOrder(w, c.unit, c.mission, c.node)) refuse(w, c.owner, 'No water route there.'); else { w.fellBack[c.unit] = 0; w.steps.delete(c.unit); } continue; }
    if (c.type === 'awayRule') { w.attacksWhileAway = !!c.attacks; continue; }
    if (c.type === 'group') { const why = groupWhy(w, c.owner, c.units, c.ech); if (why) refuse(w, c.owner, why); else group(w, c.owner, c.units, c.ech, c.name ?? ''); continue; }
    if (c.type === 'rename') { rename(w, c.owner, c.form, c.name); continue; }
    if (c.type === 'split') { split(w, c.owner, c.form); continue; }
    if (c.type === 'policy') { const why = setPolicy(w, c.owner, c.scope, c.id, c.field, c.value); if (why) refuse(w, c.owner, why); continue; }
    if (c.type === 'unitReset') { const why = resetUnit(w, c.owner, c.unit, c.field); if (why) refuse(w, c.owner, why); continue; }
    if (c.type === 'divName') { renameDivision(w, c.owner, c.div, c.name); continue; }
    if (c.type === 'divMove') { const why = moveToDivision(w, c.owner, c.units, c.div); if (why) refuse(w, c.owner, why); continue; }
    if (c.type === 'merge') { const why = merge(w, c.owner, c.a, c.b); if (why) refuse(w, c.owner, why); continue; }
    if (c.type === 'swap') { const why = swap(w, c.owner, c.a, c.b); if (why) refuse(w, c.owner, why); continue; }
    if (c.type === 'assign') { const why = assign(w, c.owner, c.unit, c.to); if (why) refuse(w, c.owner, why); continue; }
    if (c.type === 'formBattalion') { formBattalion(w, c.owner, c.node); continue; }
    if (c.type === 'tidy') { const why = tidy(w, c.owner, c.node); if (why) refuse(w, c.owner, why); continue; }
    if (c.type === 'peace') { w.peaceUntil = Math.max(0, Math.round(c.hours * 600)); continue; }
    if (c.type === 'propose') { proposeTo(w, c.owner, c.to, c.kind, c.terms); continue; }
    if (c.type === 'reply') { replyTo(w, c.owner, c.from, c.kind, c.accept); continue; }
    if (c.type === 'breakTreaty') { breakTreaty(w, c.owner, c.with); continue; }
    if (c.type === 'declare') { const why = declareBy(w, c.owner, c.on); if (why) refuse(w, c.owner, why); continue; }
    if (c.type === 'parade') { paradeAt(w, c.owner, c.node); continue; }
    if (c.type === 'alert') { setAlert(w, c.owner, c.level); continue; }
    if (c.type === 'askAlly') { askAlly(w, c.owner, c.ally, c.target, c.mode, c.amount); continue; }
    if (c.type === 'aid') { aidTo(w, c.owner, c.to, c.amount); continue; }
    if (c.type === 'unite') { unite(w, c.owner, c.nation, c.state); continue; }
    if (c.type === 'answer') { if (c.pay) payUltimatum(w, c.owner, c.from); else refuseUltimatum(w, c.owner, c.from); continue; }
    if (c.type === 'nation') { setNation(w, c.nation, c.archetype); continue; }
    if (c.type === 'hold') { const s = w.held.get(c.owner) ?? new Set<number>(); if (c.held) { s.add(c.state); claimState(w, c.owner, c.state); designate(w); } else s.delete(c.state); w.held.set(c.owner, s); continue; }
    if (c.type === 'restock') {
      // buy stock for a depot with the treasury (until the economy brings production and convoys from cities)
      const i = w.depots.findIndex((d) => d[0] === c.owner && d[1] === c.node), cost = Math.max(0, c.millions), have = w.funds.get(c.owner) ?? 0;
      if (i >= 0 && cost > 0 && have >= cost) { const s = w.depotStock[i] as number[]; for (let k = 0; k < 4; k++) s[k] = Math.min(DEPOT_MAX, (s[k] as number) + cost * POINTS_PER_M); w.funds.set(c.owner, have - cost); }
      continue;
    }
    if (c.type === 'fit') { if (c.unit >= 0 && c.unit < w.count) startFit(w, c.unit, c.slot, c.module); continue; }
    if (c.type === 'loadout') { const nav = w.nav; if (c.unit >= 0 && c.unit < w.count && !loadoutWhy(w, c.unit, c.preset, (x, y) => !nav?.nodeKind || nearAirfield(nav, x, y))) startLoadout(w, c.unit, c.preset); continue; }
    if (c.type === 'readiness') { if (c.unit >= 0 && c.unit < w.count && !readinessWhy(w, c.unit, Math.round(c.level))) { setReadiness(w, c.unit, Math.round(c.level)); if (w.policy.size) markSet(w, c.unit, F_READY); } continue; }
    if (c.type === 'build') { if (!buildWhy(w, c.owner, c.node, c.structure, c.x, c.y)) startBuild(w, c.node, c.structure, c.x, c.y); continue; }
    if (c.type === 'moveStruct') { const p = w.places.get(c.node); if (p && p.owner === c.owner && p.occ === 0 && (w.funds.get(c.owner) ?? 0) >= MOVE_COST && moveItem(p, c.structure, c.index, c.x, c.y)) w.funds.set(c.owner, (w.funds.get(c.owner) ?? 0) - MOVE_COST); continue; }
    if (c.type === 'demolish') { demolish(w, c.owner, c.node, c.structure, c.index); continue; }
    if (c.type === 'posts') { setPosts(w, c.owner, c.node, c.shares); continue; }
    if (c.type === 'command') { takeCommand(w, c.owner, c.node, c.on); continue; }
    if (c.type === 'squad') { orderSquad(w, c.owner, c.node, c.squad, c.to, !!c.counter); continue; }
    if (c.type === 'reserve') { commitReserve(w, c.owner, c.node); continue; }
    if (c.type === 'relocate') { if (w.nav && !relocateWhy(w, c.owner, c.node, placeTier(w.nav, c.node) === CORE)) relocate(w, c.owner, c.node); continue; }
    if (c.type === 'collect') { const p = w.places.get(c.node); if (p && p.owner === c.owner) w.funds.set(c.owner, (w.funds.get(c.owner) ?? 0) + takeStore(p)); continue; }
    if (c.type === 'collectAll') { let t = 0; for (const n of [...w.places.keys()].sort((a, b) => a - b)) { const p = w.places.get(n) as Place; if (p.owner === c.owner) t += takeStore(p); } w.funds.set(c.owner, (w.funds.get(c.owner) ?? 0) + t); continue; }
    if (c.type === 'train') { if (!trainWhy(w, c.owner, c.node, c.kind)) queueUnit(w, c.node, c.kind); continue; }
    if (c.type === 'cancelBuild') { cancelBuild(w, c.owner, c.node, c.index); continue; }
    if (c.type === 'cancelTrain') { cancelUnit(w, c.owner, c.node, c.structure, c.index); continue; }
    if (c.type === 'skipMission') { skipMission(w, c.owner, c.index); continue; }
    if (c.type === 'trade') { if (!tradeWhy(w, c.owner, c.node, c.res, c.qty)) trade(w, c.owner, c.node, c.res, c.qty); continue; }
    if (c.type === 'research') { if (w.funds.has(c.owner) && !researchWhy(w, c.owner, c.tech)) startResearch(w, c.owner, c.tech); continue; }
    if (c.type === 'taxRate') { if ((TAX_RATES as readonly number[]).includes(c.rate)) w.taxRate.set(c.owner, c.rate); continue; }
    if (c.type === 'emit') { if (c.unit >= 0 && c.unit < w.count) { w.emit[c.unit] = Math.max(0, Math.min(2, Math.round(c.posture))); if (w.policy.size) markSet(w, c.unit, F_EMIT); } continue; }
    if (c.type === 'withdraw') { if (c.unit >= 0 && c.unit < w.count && w.owner[c.unit] === c.owner && !disengage(w, c.unit)) refuse(w, c.owner, 'That unit is not in a battle.'); continue; }
    if (c.type === 'fallback') { if (c.unit >= 0 && c.unit < w.count) { w.fallback[c.unit] = Math.max(0, Math.min(90, Math.round(c.percent))); w.fellBack[c.unit] = 0; if (w.policy.size) markSet(w, c.unit, F_FALL); } continue; }
    if (c.type === 'buy') { if (!buyWhy(w, c.owner, c.node)) buy(w, c.owner, c.node); continue; }
    if (c.type === 'cede') { cede(w, c.owner, c.node, c.to); continue; }
    if (c.type === 'funds') { w.funds.set(c.owner, Math.max(0, c.value)); continue; }
    if (c.type === 'placeRep') { const p = w.places.get(c.node); if (p) { p.rep = { ...(p.rep ?? {}), [c.nation]: Math.max(0, Math.min(100, c.value)) }; } continue; }
    if (c.type === 'reputation') { const m = w.rep.get(c.nation) ?? new Map<number, number>(); m.set(c.state, Math.max(0, Math.min(100, c.value))); w.rep.set(c.nation, m); continue; }
    if (c.type === 'board') { if (!boardWhy(w, c.unit, c.carrier)) board(w, c.unit, c.carrier); continue; }
    if (c.type === 'unload') { if (c.unit >= 0 && c.unit < w.count && !carrierWhy(w, c.unit) && w.carrier.subarray(0, w.count).includes(c.unit)) startUnload(w, c.unit); continue; }
    if (c.type === 'removeTest') { let n = Math.min(c.n, 200); for (let i = w.count - 1; i >= 0 && n > 0; i--) if (w.owner[i] === c.owner && w.kind[i] === c.kind && alive(w, i)) { w.str[i] = 0; n--; } continue; }
    if (c.type === 'spawn' && w.count < CAP) {
      // ships appear on water: a port on land launches into the nearest water, and nothing is created if there is none
      let sx = c.x, sy = c.y;
      if (isShip(c.kind ?? 0) && w.nav?.sea) { const q = w.nav.sea.isWater(c.x, c.y) ? ([c.x, c.y] as [number, number]) : w.nav.sea.nearest(c.x, c.y, PORT_REACH_M); if (!q) continue; [sx, sy] = q; }
      const i = w.count++;
      w.x[i] = w.tx[i] = sx; w.y[i] = w.ty[i] = sy; w.owner[i] = c.owner; w.kind[i] = c.kind ?? 0; if (w.kind[i] === MISSILE) w.str[i] = MISSILE_STRENGTH; if (w.kind[i] === 0) w.cargo[i] = CARGO_MAX;
    } else if (c.type === 'claim' && w.nav && c.node >= 0 && c.node < w.nav.nodeX.length && !w.places.has(c.node)) {
      w.places.set(c.node, { owner: c.owner, first: c.owner, integrity: 100, occ: 0, empty: 0 });
    } else if (c.type === 'agent' && w.nav && c.node >= 0 && c.node < w.nav.nodeX.length && c.owner !== c.target && (w.funds.get(c.owner) ?? 0) >= RECRUIT_COST_M) {
      w.funds.set(c.owner, (w.funds.get(c.owner) ?? 0) - RECRUIT_COST_M);
      w.agents.push({ id: w.nextAgent++, owner: c.owner, target: c.target, node: c.node, mode: c.mode, cover: Math.max(0, Math.min(100, c.cover)) });
    } else if (c.type === 'recall') {
      w.agents = w.agents.filter((a) => a.id !== c.agent);
    } else if (c.type === 'agentmode') {
      const a = w.agents.find((x) => x.id === c.agent); if (a) a.mode = c.mode;
    } else if (c.type === 'counterintel') {
      w.counterintel.set(c.nation, Math.max(0, Math.min(100, c.value)));
    } else if (c.type === 'sail' && c.unit >= 0 && c.unit < w.count && isShip(w.kind[c.unit] as number)) {
      const u = c.unit; w.naval.delete(u); w.fellBack[u] = 0;
      sailTo(w, u, c.x, c.y, PORT_REACH_M);
    } else if (c.type === 'fly' && c.unit >= 0 && c.unit < w.count && w.air.has(c.unit)) {
      // a based aircraft flies a sortie: take off, fly there and circle until its fuel says go home (or land, if it is a base of yours)
      const why = sortieWhy(w, c.unit, M_MOVE, { x: c.x, y: c.y }); if (!why) sortieOrder(w, c.unit, M_MOVE, { x: c.x, y: c.y });
    } else if (c.type === 'fly' && c.unit >= 0 && c.unit < w.count && isAir(w.kind[c.unit] as number)) {
      const a = AIR[w.kind[c.unit] as number] as { ceilingM: number; hoverM: number };
      const u = c.unit, hover = a.hoverM < Infinity;
      const dry = liftWhy(w, u, c.x, c.y); if (dry) { refuse(w, w.owner[u] as number, dry); continue; }
      // a helicopter cannot lift off from, or land on, ground above its hover ceiling
      if (c.alt <= a.ceilingM && !(hover && w.nav && (groundNear(w.nav, w.x[u] as number, w.y[u] as number) > a.hoverM || groundNear(w.nav, c.x, c.y) > a.hoverM))) { w.tx[u] = c.x; w.ty[u] = c.y; w.alt[u] = c.alt; w.node[u] = -1; w.routes[u] = null; }
    } else if (c.type === 'maneuver' && c.unit >= 0 && c.unit < w.count && canManeuver(w.kind[c.unit] as number)) {
      // leave the road where the unit stands and head straight for the point across country
      const u = c.unit;
      if ((w.node[u] as number) >= 0) { const p = unitPos(w, u); w.x[u] = p[0]; w.y[u] = p[1]; w.node[u] = -1; w.routes[u] = null; w.dest[u] = -1; w.blocked[u] = 0; }
      w.xc[u] = 1; w.tx[u] = c.x; w.ty[u] = c.y; w.dest[u] = -1;
    } else if (c.type === 'halt' && c.unit >= 0 && c.unit < w.count) {
      const u = c.unit;
      if ((w.node[u] as number) >= 0) { const p = unitPos(w, u); w.x[u] = p[0]; w.y[u] = p[1]; w.node[u] = -1; w.routes[u] = null; w.dest[u] = -1; w.blocked[u] = 0; w.leg[u] = 0; w.along[u] = 0; }
      w.tx[u] = w.x[u] as number; w.ty[u] = w.y[u] as number; w.xc[u] = 0; w.seaPath.delete(u);
    } else if (c.type === 'stop' && c.unit >= 0 && c.unit < w.count) {
      // a road unit finishes the segment it is on; everything else halts where it is
      const u = c.unit, r = w.routes[u];
      if ((w.node[u] as number) >= 0) { if (r) { const next = r.nodes[(w.leg[u] as number) + 1]; if (next !== undefined) { r.nodes.length = (w.leg[u] as number) + 2; r.edges.length = (w.leg[u] as number) + 1; w.dest[u] = next; } } }
      else { w.tx[u] = w.x[u] as number; w.ty[u] = w.y[u] as number; w.seaPath.delete(u); if (w.xc[u]) w.dest[u] = -1; }
    } else if (c.type === 'move' && c.unit >= 0 && c.unit < w.count && !immobile(w.kind[c.unit] as number)) {
      w.tx[c.unit] = c.x; w.ty[c.unit] = c.y;
    } else if (c.type === 'spawnAt' && w.nav && w.count < CAP && c.node >= 0 && c.node < w.nav.nodeX.length) {
      const i = w.count++;
      w.node[i] = c.node; w.kind[i] = c.kind; w.owner[i] = c.owner; if (c.kind === 0) w.cargo[i] = CARGO_MAX; w.x[i] = w.tx[i] = w.nav.nodeX[c.node] as number; w.y[i] = w.ty[i] = w.nav.nodeY[c.node] as number;
    } else if (c.type === 'moveTo' && immobile(w.kind[c.unit] as number)) {
      // a SAM battery or radar cannot move: ignoring the order keeps its position finite
    } else if (c.type === 'moveTo' && w.nav && c.unit >= 0 && c.unit < w.count && (w.node[c.unit] as number) >= 0) {
      const at = w.routes[c.unit] ? (w.routes[c.unit] as { nodes: number[] }).nodes[w.leg[c.unit] as number] as number : w.node[c.unit] as number;
      w.dest[c.unit] = c.node; plan(w, c.unit, at); w.fellBack[c.unit] = 0;
    } else if (c.type === 'moveTo' && w.nav && c.unit >= 0 && c.unit < w.count && w.xc[c.unit] && c.node >= 0 && c.node < w.nav.nodeX.length) {
      // an off-road unit first drives across country to the nearest road junction, then takes the roads
      const u = c.unit, j = nearestNode(w.nav, w.x[u] as number, w.y[u] as number);
      w.tx[u] = w.nav.nodeX[j] as number; w.ty[u] = w.nav.nodeY[j] as number; w.dest[u] = c.node;
    } else if (c.type === 'blow' && w.nav && c.edge >= 0 && c.edge < w.nav.edgeA.length) {
      w.blown.add(c.edge); rebuildBlocked(w);
    } else if (c.type === 'fieldwork') {
      if (!workWhy(w, c.owner, c.unit, c.kind, c.node)) { startWork(w, c.owner, c.unit, c.kind, c.node); w.queue.push({ type: 'moveTo', unit: c.unit, node: c.node }); }
    } else if (c.type === 'promote') {
      promote(w, c.owner, c.node);
    } else if (c.type === 'cancelWork') {
      cancelWork(w, c.owner, c.id);
    } else if (c.type === 'depot' && w.nav && c.node >= 0 && c.node < w.nav.nodeX.length && !w.depots.some((d) => d[0] === c.owner && d[1] === c.node)) {
      w.depots.push([c.owner, c.node]); w.depotStock.push([DEPOT_START, DEPOT_START, DEPOT_START, DEPOT_START]); w.supplyDirty = true;
    } else if (c.type === 'work' && w.nav && c.unit >= 0 && c.unit < w.count && w.kind[c.unit] === ENGINEER && (w.node[c.unit] as number) >= 0 && c.edge >= 0 && c.edge < w.nav.edgeA.length && (w.blown.has(c.edge) || w.blockedAll.has(c.edge))) {
      const u = c.unit, at = w.routes[u] ? (w.routes[u] as { nodes: number[] }).nodes[w.leg[u] as number] as number : w.node[u] as number;
      w.workEdge[u] = c.edge; w.workLeft[u] = workTime(w, c.edge);
      // go to the nearer reachable end of the edge; if already at one, work starts at once
      let go = at === w.nav.edgeA[c.edge] || at === w.nav.edgeB[c.edge] ? at : -1;
      if (go < 0) {
        const ra = w.nav.route(at, w.nav.edgeA[c.edge] as number, w.blockedAll), rb = w.nav.route(at, w.nav.edgeB[c.edge] as number, w.blockedAll);
        go = ra && (!rb || ra.edges.length <= rb.edges.length) ? w.nav.edgeA[c.edge] as number : rb ? w.nav.edgeB[c.edge] as number : -1;
      }
      if (go < 0) w.workEdge[u] = -1; else if (go !== at) { w.dest[u] = go; plan(w, u, at); }
    }
  }
  w.queue.length = 0;
}

function stepWorld(w: World): void {
  const d0 = SPEED * TICK_SECONDS;
  for (let i = 0; i < w.count; i++) {
    // units aboard ride with their carrier (transportTick); a carrier holds still while it loads or unloads
    if (aboard(w, i) || (w.busy[i] as number) > 0 || isOut(w, i, MOBILITY) || (w.fitLeft[i] as number) > 0 || dormant(w, i) || engagedNow(w, i)) continue; // in contact with an enemy: it holds its ground and fights (rounds.ts). A mobility hit stops it until repaired; a refit keeps it in place
    if ((w.node[i] as number) >= 0 && w.nav) {
      if (w.routes[i]) { drive(w, i, TICK_SECONDS); const p = unitPos(w, i); w.x[i] = p[0]; w.y[i] = p[1]; }
      continue;
    }
    if (isShip(w.kind[i] as number) && w.nav?.sea) { sail(w, i); continue; }
    const dx = (w.tx[i] as number) - (w.x[i] as number), dy = (w.ty[i] as number) - (w.y[i] as number);
    const len = Math.hypot(dx, dy), lift = lifts(w.kind[i] as number);
    if (lift && len > 0 && (w.fuel[i] as number) <= 0) { w.tx[i] = w.x[i] as number; w.ty[i] = w.y[i] as number; continue; } // a dry transport has come down
    // aircraft, and ships on a map without a water mask, move straight at their own speed
    const d = isAir(w.kind[i] as number) || isShip(w.kind[i] as number) ? ((KINDS[w.kind[i] as number] as { kmh: number }).kmh / 3.6) * TICK_SECONDS
      : w.xc[i] ? ((KINDS[w.kind[i] as number] as { kmh: number }).kmh / 3.6) * OFFROAD_K * envAt(w, i).speed * partsSpeed(w.parts[i] as number) * speedMul(w, i) * offroadMul(w, i) * TICK_SECONDS : d0;
    if (lift) liftBurn(w, i, Math.min(len, d));
    if (len <= d) {
      w.x[i] = w.tx[i] as number; w.y[i] = w.ty[i] as number;
      // back on the road network: continue to the destination by road
      if (w.xc[i] && (w.dest[i] as number) >= 0 && w.nav) { const j = nearestNode(w.nav, w.x[i] as number, w.y[i] as number); w.xc[i] = 0; w.node[i] = j; plan(w, i, j); }
    }
    else { w.x[i] = (w.x[i] as number) + (dx / len) * d; w.y[i] = (w.y[i] as number) + (dy / len) * d; }
  }
  airTick(w);
  liftTick(w);
  seasonUpdate(w);
  workTick(w);
  if (w.tick % SUPPLY_EVERY === 0) { supplyTick(w); repairTick(w, SUPPLY_EVERY); }
  modulesTick(w);
  economyTick(w);
  productionTick(w);
  if (w.tick % 600 === 0) compoundTick(w);
  if (w.tick % 10 === 0) { formTick(w); intentTick(w, setStand, (x, y) => nearestNode(w.nav as Nav, x, y)); stepsTick(w); escortTick(w); divTick(w); }
  researchTick(w);
  feedTick(w);
  if (w.scn && w.tick % 600 === 0) scenarioTick(w);
  marketTick(w);
  missionTick(w);
  detonate(w);
  worksTick(w);
  spiesTick(w);
  if (w.tick % STAND_EVERY === 0) standTick(w);
  if (w.tick % ENGAGE_EVERY === 0) { harbourTick(w); engage(w); }
  transportTick(w, nearestNode);
  if (w.tick % (w.away ? SENSE_EVERY * AWAY_SLOW : SENSE_EVERY) === 0) sense(w);
  w.tick++;
}

/** Move a ship along its water route; a missing route (after a load) is planned again from where it is. */
function sail(w: World, i: number): void {
  const sea = (w.nav as Nav).sea as NonNullable<Nav['sea']>;
  let path = w.seaPath.get(i);
  if (!path) {
    if (w.x[i] === w.tx[i] && w.y[i] === w.ty[i]) return;
    const r = sea.route(w.x[i] as number, w.y[i] as number, w.tx[i] as number, w.ty[i] as number);
    if (!r) { w.tx[i] = w.x[i] as number; w.ty[i] = w.y[i] as number; return; }
    path = r.slice(1); w.seaPath.set(i, path);
  }
  // at sea a ship burns fuel by distance; a dry ship drifts to a stop until a tanker or a harbour reaches it
  const burn = shipBurn(w.kind[i] as number) * burnMul(w, i); if (burn > 0 && (w.fuel[i] as number) <= 0) return;
  let left = Math.min(((KINDS[w.kind[i] as number] as { kmh: number }).kmh / 3.6) * TICK_SECONDS, burn > 0 ? (w.fuel[i] as number) / burn : Infinity);
  const go = left;
  while (left > 0 && path.length) {
    const [px, py] = path[0] as [number, number], dx = px - (w.x[i] as number), dy = py - (w.y[i] as number), len = Math.hypot(dx, dy);
    if (len <= left) { w.x[i] = px; w.y[i] = py; left -= len; path.shift(); }
    else { w.x[i] = (w.x[i] as number) + (dx / len) * left; w.y[i] = (w.y[i] as number) + (dy / len) * left; left = 0; }
  }
  if (burn > 0) w.fuel[i] = Math.max(0, (w.fuel[i] as number) - burn * (go - left));
  if (!path.length) w.seaPath.delete(i);
}

/** Where a road unit is: on its current edge, or at its node. */
export function unitPos(w: World, u: number): [number, number] {
  const nav = w.nav, r = w.routes[u];
  if (!nav) return [w.x[u] as number, w.y[u] as number];
  if (r) { const e = r.edges[w.leg[u] as number]; if (e !== undefined) return pointOnEdge(nav, e, r.nodes[w.leg[u] as number] as number, w.along[u] as number); }
  const n = w.node[u] as number; return [nav.nodeX[n] as number, nav.nodeY[n] as number];
}

export function hashWorld(w: World): string {
  const head = new Int32Array([w.tick, w.count, w.rng.state() | 0, w.queue.length]);
  let h = fnv1a(new Uint8Array(head.buffer));
  for (const a of [w.x, w.y, w.tx, w.ty, w.owner, w.node, w.dest, w.leg, w.along, w.alt, w.str, w.mor, w.still, w.eng]) h = fnv1a(new Uint8Array(a.buffer, 0, w.count * 4), h);
  h = fnv1a(Uint8Array.from(w.kind.subarray(0, w.count)), h);
  if (w.xc.subarray(0, w.count).some((v) => v)) h = fnv1a(Uint8Array.from(w.xc.subarray(0, w.count)), h);
  if (w.carrier.subarray(0, w.count).some((v) => v >= 0) || w.busy.subarray(0, w.count).some((v) => v)) { h = fnv1a(new Uint8Array(Int32Array.from(w.carrier.subarray(0, w.count)).buffer), h); h = fnv1a(new Uint8Array(Int32Array.from(w.busy.subarray(0, w.count)).buffer), h); h = fnv1a(Uint8Array.from(w.unloading.subarray(0, w.count)), h); }
  h = fnv1a(new Uint8Array(w.fuel.buffer, 0, w.count * 4), h); h = fnv1a(new Uint8Array(w.sup.buffer, 0, w.count * 4), h); h = fnv1a(new Uint8Array(w.ammo.buffer, 0, w.count * 4), h); h = fnv1a(new Uint8Array(w.parts.buffer, 0, w.count * 4), h); h = fnv1a(new Uint8Array(w.cargo.buffer, 0, w.count * 4), h); h = fnv1a(Uint8Array.from(w.fallback.subarray(0, w.count)), h); h = fnv1a(Uint8Array.from(w.fellBack.subarray(0, w.count)), h); h = fnv1a(Uint8Array.from(w.emit.subarray(0, w.count)), h); h = fnv1a(new Uint8Array(w.dis.buffer, 0, w.count * 16), h); h = fnv1a(Uint8Array.from(w.mods.subarray(0, w.count * 2)), h); h = fnv1a(Uint8Array.from(w.load.subarray(0, w.count)), h); h = fnv1a(new Uint8Array(w.fitLeft.buffer, 0, w.count * 4), h); h = fnv1a(Uint8Array.from(w.fitSlot.subarray(0, w.count), (v) => v & 255), h); h = fnv1a(Uint8Array.from(w.fitMod.subarray(0, w.count)), h); if (w.pending.length) h = fnv1a(new Uint8Array(Int32Array.from(w.pending.flatMap((p) => [p.owner, p.at, p.c.unit, Math.round(p.c.x), Math.round(p.c.y), p.c.t, p.c.level])).buffer), h); for (const [u, box] of w.outbox) { const a: number[] = [u]; for (const c of box.values()) a.push(c.unit, Math.round(c.x), Math.round(c.y), c.t, c.level); h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); } if (w.depotStock.length) h = fnv1a(new Uint8Array(Int32Array.from(w.depotStock.flat().map((v) => Math.round(v * 100))).buffer), h); h = fnv1a(new Uint8Array(w.workEdge.buffer, 0, w.count * 4), h); h = fnv1a(new Uint8Array(w.workLeft.buffer, 0, w.count * 4), h);
  { const a: number[] = []; for (const [n, p] of [...w.places].sort((x, y) => x[0] - y[0])) { a.push(n, p.owner, p.first, Math.round(p.integrity * 100), p.occ, p.empty); if (p.cmp || p.cap) { a.push(-8, p.cmp ?? 0, p.cap ?? 0); for (const i of p.lay ?? []) a.push(-9, i.s, i.x, i.y, Math.round(i.hp * 100), Math.round((i.st ?? 0) * 100)); } if (p.rep) for (const [k, v] of Object.entries(p.rep)) a.push(-2, Number(k), Math.round(v * 100)); if (p.un !== undefined) a.push(-10, Math.round(p.un * 100), p.sec ?? 0); } for (const [o, v] of [...w.funds].sort((x, y) => x[0] - y[0])) a.push(-3, o, Math.round(v * 100)); for (const [n, p] of [...w.places].sort((x, y) => x[0] - y[0])) if (p.b || p.bq || p.q || p.bqn) { a.push(-4, n, ...(p.b ?? []), -6, p.bq ? p.bq.s : -1, p.bq ? p.bq.left : 0); for (const j of p.bqn ?? []) a.push(-5, j.s, j.x ?? -1, j.y ?? -1, j.left ?? -1); for (const k of Object.keys(p.q ?? {}).map(Number).sort((x, y) => x - y)) { a.push(-7, k); for (const j of (p.q as Record<number, { kind: number; left: number }[]>)[k] as { kind: number; left: number }[]) a.push(j.kind, j.left); } } h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  if (w.ladder.size || w.wars.size || w.news.length || w.ledger.length || w.peaceUntil !== OPENING_PEACE) { const a: number[] = [-5, w.peaceUntil, w.news.length, w.ledger.length]; for (const [k, v] of [...w.ladder].sort((x, y) => x[0] - y[0])) a.push(k, v.step, v.since, v.above, Math.round(v.grudge * 1000), v.calm, v.nm, v.ult, v.demand, v.deadline); for (const [k, v] of [...w.wars].sort((x, y) => x[0] - y[0])) a.push(-4, k, v); for (const l of w.ledger) a.push(l.tick, l.by, l.target, l.blocker, l.step); h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  if (w.trust.size || w.warBy.size || w.asked.size) { const a: number[] = [-9]; for (const [k, v] of [...w.asked].sort((x, y) => x[0] - y[0])) a.push(-11, k, v); for (const [k, v] of [...w.trust].sort((x, y) => x[0] - y[0])) a.push(k, Math.round(v * 100)); for (const [k, v] of [...w.warBy].sort((x, y) => x[0] - y[0])) a.push(-10, k, v); h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  if (w.parades.length || w.alert.size || w.hollow.size) { const a: number[] = [-5]; for (const p of w.parades) a.push(p.owner, p.node, p.until); for (const [k, v] of [...w.alert].sort((x, y) => x[0] - y[0])) a.push(-6, k, v); for (const [k, v] of [...w.hollow].sort((x, y) => x[0] - y[0])) a.push(-7, k, v); h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  if (w.aid.size) { const a: number[] = [-4]; for (const [k, v] of [...w.aid].sort((x, y) => x[0] - y[0])) a.push(k, Math.round(v * 100)); h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  if (w.treaties.size || w.proposals.length || w.breakers.size || w.deals.size) { const a: number[] = [-3]; for (const [k, v] of [...w.treaties].sort((x, y) => x[0] - y[0])) a.push(k, v.kind, v.since); for (const p of w.proposals) a.push(-2, p.from, p.to, p.kind, p.tick); for (const [k, v] of [...w.breakers].sort((x, y) => x[0] - y[0])) a.push(-1, k, v); for (const [k, v] of [...w.deals].sort((x, y) => x[0] - y[0])) a.push(-8, k, v); h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  if (w.nations.size) { const a: number[] = [-6]; for (const [n, v] of [...w.nations].sort((x, y) => x[0] - y[0])) a.push(n, v.arch, ...v.t.map((q) => Math.round(q * 1000))); h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  if (w.market.some((v) => v !== 1)) h = fnv1a(new Uint8Array(Int32Array.from(w.market.map((v) => Math.round(v * 10000))).buffer), h);
  if (w.missions.size) { const a: number[] = []; for (const [o, m] of [...w.missions].sort((x, y) => x[0] - y[0])) { a.push(-9, o, m.wait, m.done); for (const x of m.list) a.push(x.kind, x.base, x.need, x.reward); } h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  if (w.research.size) { const a: number[] = []; for (const [o, r] of [...w.research].sort((x, y) => x[0] - y[0])) a.push(-8, o, r.cur, Math.round(r.got * 100), ...r.done); h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  { const a: number[] = [w.nextAgent]; for (const g of w.agents) a.push(g.id, g.owner, g.target, g.node, g.cover, (MODE_INDEX[g.mode] ?? 0)); for (const [n, v] of [...w.counterintel].sort((x, y) => x[0] - y[0])) a.push(-n - 1, v); a.push(w.incidents.length); h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  { const a: number[] = [-9]; for (const [n, s] of [...w.held].sort((x, y) => x[0] - y[0])) a.push(n, ...[...s].sort((x, y) => x - y), -1); for (const [n, m] of [...w.rep].sort((x, y) => x[0] - y[0])) for (const [s, v] of [...m].sort((x, y) => x[0] - y[0])) a.push(n, s, v); if (a.length > 1) h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  if (w.ready.subarray(0, w.count).some((v) => v !== 1) || w.taxRate.size || w.broke.size) { h = fnv1a(Uint8Array.from(w.ready.subarray(0, w.count)), h); h = fnv1a(new Uint8Array(w.wake.buffer, 0, w.count * 4), h); h = fnv1a(new Uint8Array(Int32Array.from([...[...w.taxRate].sort((a, b) => a[0] - b[0])].flatMap(([o, r]) => [o, Math.round(r * 100)]).concat(-5, ...[...w.broke].sort((a, b) => a[0] - b[0]).flat())).buffer), h); }
  h = fnv1a(new Uint8Array(Int32Array.from([...w.works.flatMap((k) => [k.id, k.kind, k.node, k.done ? 1 : 0, Math.round(k.hp)]), -9, w.startDay, ...w.depots.flat(), -7, ...[...w.opened].sort((a, b) => a - b)]).buffer), h);
  if (w.blown.size) h = fnv1a(new Uint8Array(Int32Array.from([...w.blown].sort((a, b) => a - b)).buffer), h);
  for (const [o, book] of w.contacts) { const a: number[] = [o]; for (const c of book.values()) { a.push(c.unit, Math.round(c.x), Math.round(c.y), c.t, c.level, c.cat, c.kind, c.owner); if (c.n !== undefined) a.push(-6, Math.round((c.vx ?? 0) * 100), Math.round((c.vy ?? 0) * 100), c.n); } h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  if (w.scn) { const q = w.scn, a: number[] = [-7, q.mode, q.chapter, q.streakFrom, q.best, q.miles.length, q.chron.length, q.coach, q.peaceDays, Math.round(q.aggr * 100), q.provoked ? 1 : 0]; for (const k of Object.keys(q.k).sort()) a.push(q.k[k] as number); h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  if (w.standing.size || w.attacksWhileAway || w.heldFire) { const a: number[] = [-8, w.attacksWhileAway ? 1 : 0, w.heldFire]; for (const [u, s] of [...w.standing].sort((x, y) => x[0] - y[0])) a.push(u, s.mode, s.node, s.r, s.i, s.out, ...s.pts); h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  if (w.intents.size) { const a: number[] = [-7]; for (const [u, m] of [...w.intents].sort((x, y) => x[0] - y[0])) a.push(u, m.k, m.node, m.keep ?? -1, m.hunt ?? -1, m.aim ?? 0); h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  if (w.steps.size) { const a: number[] = [-9]; for (const [u, l] of [...w.steps].sort((x, y) => x[0] - y[0])) { a.push(u, l.length); for (const s of l) a.push(s.intent, s.node, s.share ?? -1); } h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  if (w.air.size || w.naval.size) { const a: number[] = [-12]; for (const [u, q] of [...w.air].sort((x, y) => x[0] - y[0])) a.push(u, q.home, q.st, q.t, q.m, q.band, Math.round(q.x), Math.round(q.y), q.r, q.tgt, q.node, q.passes, q.next, q.aim ?? 0, q.on ?? -1); for (const [u, o] of [...w.naval].sort((x, y) => x[0] - y[0])) a.push(-13, u, o.m, o.node); h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  if (w.escort.size) { const a: number[] = [-10]; for (const [u, t] of [...w.escort].sort((x, y) => x[0] - y[0])) a.push(u, t); h = fnv1a(new Uint8Array(Int32Array.from(a).buffer), h); }
  return hex(h);
}

/**
 * What the UI may see. For a nation (`viewer` >= 0) that is its own units in full plus its contact list: enemy units
 * appear only as far as its sensors have identified them. `viewer` -1 is the debug "all seen" view with every unit.
 */
/** Every tracked place as [node, owner, integrity, occupied, locals' view of the viewer, locals' view of the holder] (ownership is public). */
/** Your places that are still Unsettled (6.7): node, Unrest, garrison present, required. */
function unrestView(w: World, me: number): number[] {
  const a: number[] = [], nav = w.nav; if (!nav) return a;
  for (const [n, p] of [...w.places].sort((x, y) => x[0] - y[0])) {
    if (p.owner !== me || p.un === undefined) continue;
    let str = 0; const px = nav.nodeX[n] as number, py = nav.nodeY[n] as number;
    for (let i = 0; i < w.count; i++) if (w.owner[i] === me && alive(w, i) && (w.carrier[i] as number) < 0 && Math.hypot((w.x[i] as number) - px, (w.y[i] as number) - py) <= NEAR_M && !broken(w, i)) str += w.str[i] as number;
    a.push(n, Math.round(p.un), Math.round(presenceOf(str)), requiredOf(placeTier(nav, n), placeRep(w, n, me)));
  }
  return a;
}
function placesView(w: World, me: number): Int32Array {
  const a: number[] = [];
  for (const [n, p] of [...w.places].sort((x, y) => x[0] - y[0])) a.push(n, p.owner, Math.round(p.integrity), p.occ > 0 ? 1 : 0, Math.round(placeRep(w, n, me)), Math.round(placeRep(w, n, p.owner)));
  return Int32Array.from(a);
}
/** Structures and queues of the viewer's own places (design 8.6): node, levels, building (structure and hours left, -1 none), then each queue as [structure, [kind, hours left]...]. */
function industryView(w: World, me: number): Industry[] {
  const out: Industry[] = [];
  for (const [n, p] of [...w.places].sort((x, y) => x[0] - y[0])) {
    if (p.owner !== me || !(p.b || p.bq || p.bqn || p.q || p.cmp)) continue;
    out.push({ node: n, gar: Math.round(garrisonOf(p) * 10) / 10, garMax: garrisonMax(p), integrity: Math.round(p.integrity), cmp: p.cmp ?? 0, cap: p.cap === me + 1 ? 1 : 0, levels: Array.from({ length: STRUCTURES.length }, (_, k) => p.b?.[k] ?? 0), size: sizeOf(p), lay: (p.lay ?? []).map((i: Item) => [i.s, i.x, i.y, Math.round(i.hp), Math.round((i.st ?? 0) * 10) / 10] as [number, number, number, number, number]), site: p.bq?.x !== undefined ? [p.bq.s, p.bq.x, p.bq.y as number] : null, building: p.bq ? [p.bq.s, (p.bq.left * TICK_SECONDS) / 3600] : null, waiting: (p.bqn ?? []).map((j) => [j.s, j.x ?? -1, j.y ?? -1] as [number, number, number]), run: (p.bqn ?? []).filter((j) => j.left !== undefined).map((j) => ((j.left as number) * TICK_SECONDS) / 3600), fresh: [p.bq, ...(p.bqn ?? [])].filter((j) => !!j).map((j) => (j && j.left !== undefined && (j.t === undefined || j.left < j.t) ? 0 : 1)), slots: [buildSlots(p), unitSlots(p)] as [number, number],
      queues: Object.keys(p.q ?? {}).map(Number).sort((a, b) => a - b).map((k) => [k, ((p.q as Record<number, { kind: number; left: number; t?: number }[]>)[k] as { kind: number; left: number; t?: number }[]).map((j, n) => [j.kind, (j.left * TICK_SECONDS) / 3600, n < unitSlots(p) && (j.t === undefined || j.left < j.t) ? 0 : 1] as [number, number, number])] as [number, [number, number, number][]]) });
  }
  return out;
}
/** Field works the viewer can see: its own, and enemy ones inside its eyes or radar (an active radar site is also heard by receivers). */
function worksView(w: World, me: number): number[] {
  if (!w.works.length) return [];
  const mine = eyesOf(w).filter((e) => e.owner === me), out: number[] = [];
  for (const k of w.works) {
    if (k.owner !== me && !(k.done && mine.some((e) => Math.hypot(e.x - k.x, e.y - k.y) <= Math.max(e.bubble, e.radar * SURFACE_SHARE)))) continue;
    out.push(k.id, k.owner, k.kind, Math.round(k.x), Math.round(k.y), k.done ? 1 : 0, Math.round(k.hp), Math.round(((k.left * TICK_SECONDS) / 3600) * 10));
  }
  return out;
}
export function snapshot(w: World, viewer = 0): Snapshot {
  const ids: number[] = [];
  for (let i = 0; i < w.count; i++) if ((viewer < 0 || w.owner[i] === viewer) && (w.str[i] as number) > 0) ids.push(i);
  const marches = ids.map((i) => (aboard(w, i) ? { eta: 0, edges: [] as number[], goal: null } : marchOf(w, i))), rtOff = new Int32Array(ids.length + 1);
  marches.forEach((m, k) => { rtOff[k + 1] = (rtOff[k] as number) + m.edges.length; });
  const n = ids.length, pick = <T extends { [i: number]: number }>(a: T): number[] => ids.map((i) => a[i] as number);
  const contacts = viewer < 0 ? [] : [...(w.contacts.get(viewer)?.values() ?? [])].map((c) => ({ ...c }));
  return {
    tick: w.tick, seconds: w.tick * TICK_SECONDS, count: n,
    id: Int32Array.from(ids),
    pos: Float32Array.from({ length: n * 2 }, (_, k) => (k % 2 ? w.y : w.x)[ids[k >> 1] as number] as number),
    eta: Float32Array.from(marches, (m) => m.eta), rtOff, rtEdges: Int32Array.from(marches.flatMap((m) => m.edges)), goal: Float32Array.from(marches.flatMap((m) => (m.goal ? m.goal : [NaN, NaN]))),
    owner: Int32Array.from(pick(w.owner)), kind: Uint8Array.from(pick(w.kind)), dest: Int32Array.from(pick(w.dest)), node: Int32Array.from(pick(w.node)),
    state: Uint8Array.from(ids, (i) => (w.blocked[i] ? 2 : w.routes[i] || ((isAir(w.kind[i] as number) || isShip(w.kind[i] as number) || w.xc[i]) && (w.x[i] !== w.tx[i] || w.y[i] !== w.ty[i])) ? 1 : 0)),
    spread: Float32Array.from({ length: n * 3 }, (_, k) => { const p = spreadOf(w, ids[(k / 3) | 0] as number); return k % 3 === 0 ? p.n : k % 3 === 1 ? (p.sensor ? 1 : 0) : p.reach; }),
    sight: Float32Array.from(ids, (i) => sightOf(w, i) * (w.routes[i] ? 1 : 0.6) * envAt(w, i).lift * (aboard(w, i) ? 0 : 1)),
    carrier: Int32Array.from(ids, (i) => w.carrier[i] as number), busy: Float32Array.from(ids, (i) => (w.busy[i] as number) * TICK_SECONDS), unloading: Uint8Array.from(ids, (i) => w.unloading[i] as number),
    env: Uint8Array.from(ids, (i) => envAt(w, i).cls), lift: Float32Array.from(ids, (i) => envAt(w, i).lift),
    str: Float32Array.from(ids, (i) => w.str[i] as number), mor: Float32Array.from(ids, (i) => w.mor[i] as number), dug: Float32Array.from(ids, (i) => dugIn(w, i)),
    eng: Uint8Array.from(ids, (i) => (engagedNow(w, i) ? 1 : 0)), battles: battlesView(w, viewer < 0 ? 0 : viewer), ended: endedView(w, viewer < 0 ? 0 : viewer),
    reports: w.reports.filter((r) => viewer < 0 || r.owner === viewer || ((w.contacts.get(viewer)?.get(r.unit)?.level ?? 0) >= IDENTIFIED)).slice(-40).map((r) => ({ ...r, mods: { ...r.mods } })),
    divs: [...w.divs.values()].filter((d) => d.owner === (viewer < 0 ? 0 : viewer)).sort((a, b) => a.id - b.id).map((d) => ({ id: d.id, arm: d.arm, name: divName(d), custom: d.name !== '', units: divisionUnits(w, d.id) })), unitDiv: Int32Array.from(ids, (i) => w.divOf.get(i) ?? -1),
    policy: [...w.policy].filter(([k]) => (k < 0 ? Math.floor((-k - 1) / 4) : w.divs.get(k)?.owner) === (viewer < 0 ? 0 : viewer)).sort((a, b) => a[0] - b[0]).map(([key, v]) => ({ key, v: [...v] })), setMask: Uint8Array.from(ids, (i) => w.unitSet.get(i) ?? 0),
    escort: [...w.escort].filter(([u]) => w.owner[u] === (viewer < 0 ? 0 : viewer)).sort((a, b) => a[0] - b[0]),
    steps: [...w.steps].filter(([u]) => w.owner[u] === (viewer < 0 ? 0 : viewer)).sort((a, b) => a[0] - b[0]).map(([unit, l]) => ({ unit, list: l.map((s) => [s.intent, s.node] as [number, number]) })),
    orderK: Uint8Array.from(ids, (i) => w.intents.get(i)?.k ?? 0), orderNode: Int32Array.from(ids, (i) => w.intents.get(i)?.node ?? -1), orderHunt: Int32Array.from(ids, (i) => w.intents.get(i)?.hunt ?? -1), orderAim: Uint8Array.from(ids, (i) => w.intents.get(i)?.aim ?? 0), refused: w.refusals.filter((r) => r[1] === (viewer < 0 ? 0 : viewer)).map((r) => [r[0], r[2]] as [number, string]),
    fuel: Float32Array.from(ids, (i) => w.fuel[i] as number), sup: Float32Array.from(ids, (i) => w.sup[i] as number), ammo: Float32Array.from(ids, (i) => w.ammo[i] as number), parts: Float32Array.from(ids, (i) => w.parts[i] as number), cargo: Float32Array.from(ids, (i) => w.cargo[i] as number), fallback: Uint8Array.from(ids, (i) => w.fallback[i] as number), fellBack: Uint8Array.from(ids, (i) => w.fellBack[i] as number), emit: Uint8Array.from(ids, (i) => w.emit[i] as number), stand: Uint8Array.from(ids, (i) => w.standing.get(i)?.mode ?? 0), standNode: Int32Array.from(ids, (i) => w.standing.get(i)?.node ?? -1), standOut: Uint8Array.from(ids, (i) => w.standing.get(i)?.out ?? 0), standR: Uint8Array.from(ids, (i) => Math.round((w.standing.get(i)?.r ?? 0) / 1000)), attacksAway: w.attacksWhileAway, heldFire: w.heldFire, scn: scnView(w), link: Uint8Array.from(ids, (i) => (w.link[i] ?? LINK_NOW)), waiting: Uint16Array.from(ids, (i) => w.outbox.get(i)?.size ?? 0), mods: Uint8Array.from({ length: n * 2 }, (_, k) => w.mods[(ids[k >> 1] as number) * 2 + (k & 1)] as number), load: Uint8Array.from(ids, (i) => w.load[i] as number), fitHours: Float32Array.from(ids, (i) => ((w.fitLeft[i] as number) * TICK_SECONDS) / 3600), fitSlot: Int8Array.from(ids, (i) => w.fitSlot[i] as number), fitMod: Uint8Array.from(ids, (i) => w.fitMod[i] as number), disabled: Float32Array.from({ length: n * 4 }, (_, k) => ((w.dis[(ids[k >> 2] as number) * 4 + (k & 3)] as number) * TICK_SECONDS) / 3600), work: Int32Array.from(ids, (i) => w.workEdge[i] as number), alt: Float32Array.from(ids, (i) => w.alt[i] as number),
    depots: w.depots.filter((d) => viewer < 0 || d[0] === viewer).map((d) => d[1]), depotStock: w.depots.flatMap((d, i) => (viewer < 0 || d[0] === viewer ? (w.depotStock[i] as number[]).map((v) => Math.round(v)) : [])), closed: [...w.closedNow].filter((e) => !w.opened.has(e)).sort((a, b) => a - b), day: dayOfYear(w),
    places: placesView(w, viewer < 0 ? 0 : viewer), unrest: unrestView(w, viewer < 0 ? 0 : viewer), funds: w.funds.get(viewer < 0 ? 0 : viewer) ?? 0,
    market: [...w.market],
    missions: (w.missions.get(viewer < 0 ? 0 : viewer)?.list ?? []).map((x) => ({ kind: x.kind, have: Math.max(0, measure(w, viewer < 0 ? 0 : viewer, x.kind) - x.base), need: x.need, reward: x.reward })),
    spies: spyView(w, viewer < 0 ? 0 : viewer), assaults: assaultsView(w, viewer < 0 ? 0 : viewer), capLost: w.shock.get(viewer < 0 ? 0 : viewer) ?? -1, industry: industryView(w, viewer < 0 ? 0 : viewer), scouted: scoutView(w, viewer < 0 ? 0 : viewer), eyes: eyesOf(w).filter((e) => e.owner === (viewer < 0 ? 0 : viewer)).flatMap((e) => [Math.round(e.x), Math.round(e.y), Math.round(e.bubble), Math.round(e.radar), e.work ? -1 : e.node, e.work ? 0 : e.radar === 0 && w.places.get(e.node)?.owner !== e.owner ? 1 : 0, Math.round(e.f * 100)]), heard: viewer < 0 ? [] : heardPosts(w, viewer), counties: countyView(w, viewer < 0 ? 0 : viewer), forms: [...w.forms.values()].filter((f) => f.owner === (viewer < 0 ? 0 : viewer)).sort((a, b) => a.id - b.id).map((f) => ({ id: f.id, ech: f.ech, ord: f.ord, at: f.at, name: f.name, units: [...f.units], subs: [...f.subs], parent: f.parent, left: Math.max(0, f.ready - w.tick), mixed: f.mixed, pend: f.pend?.length ? 1 : 0, dom: f.dom ?? 0 })), works: worksView(w, viewer < 0 ? 0 : viewer), research: { done: [...(w.research.get(viewer < 0 ? 0 : viewer)?.done ?? [])], cur: w.research.get(viewer < 0 ? 0 : viewer)?.cur ?? -1, got: w.research.get(viewer < 0 ? 0 : viewer)?.got ?? 0, rate: researchRate(w, viewer < 0 ? 0 : viewer) },
    deploy: Float32Array.from(ids, (i) => { const d = deployLeft(w, i); return d < 0 ? -1 : (d * TICK_SECONDS) / 60; }),
    ready: Uint8Array.from(ids, (i) => w.ready[i] as number), wake: Float32Array.from(ids, (i) => ((w.wake[i] as number) * TICK_SECONDS) / 3600), ledger: ledgerOf(w, viewer < 0 ? 0 : viewer), taxRate: w.taxRate.get(viewer < 0 ? 0 : viewer) ?? 1, broke: w.broke.get(viewer < 0 ? 0 : viewer) ?? 0,
    holders: [...w.held].sort((a, b) => a[0] - b[0]).flatMap(([n, s]) => [...s].sort((a, b) => a - b).map((st) => [st, n] as [number, number])),
    held: viewer < 0 ? [] : [...(w.held.get(viewer) ?? [])].sort((a, b) => a - b), rep: viewer < 0 ? [] : [...(w.rep.get(viewer) ?? [])].sort((a, b) => a[0] - b[0]),
    capability: capabilityOf(w, viewer < 0 ? 0 : viewer),
    ...airSeaView(w, viewer < 0 ? 0 : viewer, ids),
    feed: w.feed.filter((f) => f.owner === (viewer < 0 ? 0 : viewer)).slice(-80).map((f) => ({ ...f })), ...aiView(w, viewer < 0 ? 0 : viewer), ...diploView(w, viewer < 0 ? 0 : viewer),
    contacts, blown: [...w.blown].sort((a, b) => a - b), hash: hashWorld(w),
  };
}

/** Bases, harbours, sortie states and naval orders of the viewer (air and naval plan). */
function airSeaView(w: World, me: number, ids: number[]): Pick<Snapshot, 'air' | 'sortieLog' | 'bases'> {
  const air = {
    st: Uint8Array.from(ids, (i) => w.air.get(i)?.st ?? 255), home: Int32Array.from(ids, (i) => w.air.get(i)?.home ?? -1), m: Uint8Array.from(ids, (i) => w.air.get(i)?.m ?? 0),
    band: Uint8Array.from(ids, (i) => w.air.get(i)?.band ?? 1), passes: Uint8Array.from(ids, (i) => w.air.get(i)?.passes ?? 0), bingo: Float32Array.from(ids, (i) => (w.air.has(i) ? bingoOf(w, i) : 0)),
    naval: Uint8Array.from(ids, (i) => w.naval.get(i)?.m ?? 0), navalNode: Int32Array.from(ids, (i) => w.naval.get(i)?.node ?? -1), docked: Int32Array.from(ids, (i) => (isShip(w.kind[i] as number) ? dockedAt(w, i) : -1)),
  };
  const bases: number[] = [];
  const dockN = new Map<number, number>(); for (const h of air.docked) if (h >= 0) dockN.set(h, (dockN.get(h) ?? 0) + 1);
  for (const [n, p] of [...w.places].sort((a, b) => a[0] - b[0])) {
    const mine = p.owner === me, cap = mine ? capacityOf(w, n, 7) : 0, hl = mine ? harbourLevel(w, n) : 0, blk = blockaded(w, n) ? 1 : 0;
    if (!cap && !hl && !(blk && p.owner !== me && [...w.naval].some(([u, o]) => o.node === n && o.m === N_BLOCKADE && w.owner[u] === me))) continue;
    bases.push(n, cap, cap ? basedAt(w, n).filter((u) => w.owner[u] === me).length : 0, cap ? runwayOf(w, n, 7) : 0, hl, hl * BERTHS_PER_LEVEL, dockN.get(n) ?? 0, blk);
  }
  return { air, sortieLog: w.sortieLog.filter((r) => r.owner === me).slice(-30).map((r) => ({ tick: r.tick, unit: r.unit, kind: r.kind, m: r.m, text: r.text, dmg: r.dmg, lost: r.lost })), bases };
}

/** What the viewer may see of the AI's ladder, news and deterrence ledger (design 12.5 to 12.7). */
function aiView(w: World, me: number): Pick<Snapshot, 'intent' | 'deterred' | 'news' | 'wars'> {
  const seenOf = (n: number): number => { let c = 0; for (const x of w.contacts.get(me)?.values() ?? []) if (x.owner === n) c++; return c; };
  const intent = intentView(w, me, seenOf);
  const news = w.news.filter((n) => n.kind === 4 || n.a === me || n.b === me).filter((n) => (n.kind !== 1 && n.kind !== 5) || n.a === me || seenOf(n.a) > 0).slice(-30).map((n) => ({ ...n }));
  const ledger = w.ledger.filter((l) => l.target === me).slice(-40).map((l) => ({ tick: l.tick, nation: l.by, blocker: l.blocker, step: l.step }));
  const wars = [...w.wars.keys()].filter((k) => Math.floor(k / 65536) === me || k % 65536 === me).map((k) => (Math.floor(k / 65536) === me ? k % 65536 : Math.floor(k / 65536))).sort((a, b) => a - b);
  return { intent, deterred: ledger, news, wars };
}
