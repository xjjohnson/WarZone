// Places: ownership, integrity, capture, rebuild and revolt (design 3.2). Only places that have been given an owner
// are tracked. Fighting near a place wears its Integrity down, a hostile ground unit that holds it unopposed
// takes it, damaged places rebuild slowly, and a captured place with no garrison for a day rises back to its first owner.
import { fights, alive, broken } from './combat.js';
import { repOf } from './awareness.js';
import type { Nav } from './nav.js';
import type { World } from './world.js';
import { assaultStep, garrisonHour, relocate, RELOCATE_AI_TICKS, RELOCATE_AUTO_TICKS, type Assault, type Squad } from './assault.js';
import { type Item, syncLayout, layoutHour, adjacent, YARD_I as LAY_YARD, COMMAND_I as LAY_CMD, PAIR_REBUILD } from './layout.js';

/** `rep` holds the locals' own view of nations where it differs from their state's (design 6.0c: small towns carry local reputation). */
export interface Place {
  owner: number; first: number; integrity: number; occ: number; empty: number; rep?: Record<number, number>;
  /** Blockaded by enemy warships until this tick (harbour.ts): taxes halved, no refit for its ships. */
  blk?: number;
  /** Structures (production.ts): level of each kind, the one being built, and a queue of units per producing structure. */
  b?: number[]; bq?: { s: number; left: number; t?: number; x?: number; y?: number }; /** Builds waiting behind the active one (already paid; level follows the order). */ bqn?: { s: number; left?: number; t?: number; x?: number; y?: number }[]; q?: Record<number, { kind: number; left: number; t?: number }[]>;
  /** 4B.0: the place has a walled compound (design 16.7), and `cap` is the owner + 1 when it is that nation's national capital. */
  cmp?: 1 | 2; cap?: number;
  /** 4B.1: placed structure instances in the compound (only places with a compound). */
  lay?: Item[];
  /** 4B.7: the assault in progress, the garrison posts (shares of 100 over Gate, Walls, Defences, Inner ring, Command post), garrison points when below full, and ticks until another assault may start. */
  as?: Assault; /** 4B.8: Take command squads (absent under Emergency orders). */ sq?: Squad[]; post?: number[]; gar?: number; rest?: number;
  /** Vision: the owner at the last sweep, and when each former owner lost the place (its eyes fade over FADE_TICKS). */
  sn?: number; fd?: Record<number, number>;
  /** 6.7: Unrest 0 to 100 of a place taken from its first owner (absent once Secured or never taken), and ticks spent at 20 or less. */
  un?: number; sec?: number;
}

/**
 * Place tiers (design 6.0c, Justin 2026-12-01): core cities are a state's main ones and never for sale; mid cities,
 * airfields, ports and military bases can be bought; small towns are cheap and carry local reputation.
 * Graph node kinds: 1 city, 2 town, 3 port, 4 airfield, 6 military base (0 junctions and 5 passes are not places).
 */
export const TIER_NAMES = ['Core city', 'City', 'Town', 'Airfield', 'Port', 'Military base'] as const;
export const CORE = 0, MID = 1, SMALL = 2, AIRFIELD = 3, PORT = 4, BASE = 5;
export const CORE_POP = 500000, MID_POP = 50000, CAPITAL_FLAG = 1;
export function tierOf(kind: number, pop: number, flag: number): number {
  if (kind === 3) return PORT;
  if (kind === 4) return AIRFIELD;
  if (kind === 6) return BASE;
  if (kind !== 1 && kind !== 2) return -1;
  return pop > CORE_POP || (flag & CAPITAL_FLAG) ? CORE : pop >= MID_POP ? MID : SMALL;
}
export const placeTier = (nav: Nav, node: number): number => tierOf(nav.nodeKind?.[node] ?? 0, nav.nodePop?.[node] ?? 0, nav.nodeFlag?.[node] ?? 0);

/** Prices in millions: a city or town about $1M per thousand people (at least $5M), sites a flat price. */
export const SITE_PRICE: Record<number, number> = { [AIRFIELD]: 120, [PORT]: 80, [BASE]: 250 };
/** A buyer needs local reputation of at least BUY_REP, and the locals must have turned on their holder (below HOLDER_REP). */
export const BUY_REP = 50, HOLDER_REP = 40;
/** A town's own reputation sets what its locals tell you within this distance (awareness). */
export const LOCAL_M = 15000;
/**
 * Price in millions: by size, scaled by Integrity (a ruin sells at half price) and by the locals' view of the buyer
 * (x1 at BUY_REP down to x0.75 at 100, so a popular buyer gets a discount).
 */
export function priceOf(tier: number, pop: number, integrity: number, buyerRep: number): number {
  const base = SITE_PRICE[tier] ?? Math.max(5, pop / 1000);
  return Math.round(base * (0.5 + (0.5 * Math.max(0, Math.min(100, integrity))) / 100) * (1.25 - Math.max(BUY_REP, Math.min(100, buyerRep)) / 200));
}
/** Why a sale cannot happen, in the player's words, or null. Shared by the sim and the place card. */
export function saleWhy(o: { tier: number; owner: number; buyer: number; buyerRep: number; holderRep: number; funds: number; price: number; occ: number }): string | null {
  if (o.tier < 0) return 'Only cities, towns, airfields, ports and military bases change hands.';
  if (o.owner < 0) return 'Nobody holds it yet.';
  if (o.owner === o.buyer) return 'It is already yours.';
  if (o.tier === CORE) return 'Core cities are never for sale: they change hands only by war or a peace deal.';
  if (o.occ > 0) return 'Troops are taking it: no sale while it is being fought over.';
  if (o.buyerRep < BUY_REP) return `The locals do not want you: their view of you is ${Math.round(o.buyerRep)}, a sale needs ${BUY_REP}.`;
  if (o.holderRep >= HOLDER_REP) return `The locals are content with their holder (${Math.round(o.holderRep)}); a place sells only once that falls below ${HOLDER_REP}.`;
  if (o.funds < o.price) return `It costs $${o.price}M and you have $${Math.round(o.funds)}M.`;
  return null;
}

const stateOfNode = (nav: Nav, node: number): number => (nav.nodeState?.[node] ?? 255) as number;
/** The locals' view of a nation at a place: its own value if one was set, else its state's. */
export function placeRep(w: World, node: number, nation: number): number {
  const own = w.places.get(node)?.rep?.[nation];
  return own ?? (w.nav ? repOf(w, nation, stateOfNode(w.nav, node)) : 0);
}
export function placePrice(w: World, node: number, buyer: number): number {
  const nav = w.nav as Nav, p = w.places.get(node);
  return priceOf(placeTier(nav, node), nav.nodePop?.[node] ?? 0, p?.integrity ?? 100, placeRep(w, node, buyer));
}
export function buyWhy(w: World, buyer: number, node: number): string | null {
  const nav = w.nav; if (!nav || node < 0 || node >= nav.nodeX.length) return 'No such place.';
  const p = w.places.get(node);
  return saleWhy({ tier: placeTier(nav, node), owner: p ? p.owner : -1, buyer, buyerRep: placeRep(w, node, buyer), holderRep: p ? placeRep(w, node, p.owner) : 100, funds: w.funds.get(buyer) ?? 0, price: placePrice(w, node, buyer), occ: p?.occ ?? 0 });
}
/** The buyer pays the holder and the place is the buyer's for good (a lawful sale: no revolt back to the seller). */
export function buy(w: World, buyer: number, node: number): void {
  const p = w.places.get(node) as Place, price = placePrice(w, node, buyer);
  w.funds.set(buyer, (w.funds.get(buyer) ?? 0) - price); w.funds.set(p.owner, (w.funds.get(p.owner) ?? 0) + price);
  p.owner = buyer; p.first = buyer; p.occ = 0; p.empty = 0;
  // a bought city gets a walled compound if the nation has room for one (design 16.7, about a dozen in all)
  if (placeTier(w.nav as Nav, node) === MID || placeTier(w.nav as Nav, node) === BASE) grantCompound(w, buyer, node);
}

/** No cap on compounds (Justin, 2026-12-02): a nation starts with about START_COMPOUNDS city compounds (the capital and its biggest Core cities) and START_BASES bases, partly built, and adds more by buying mid cities or paying to promote one it holds. */
export const START_COMPOUNDS = 5, START_BASES = 3;
/** Promotion fee in millions by tier: a held city or base becomes a compound. */
export const PROMOTE_COST: Record<number, number> = { 0: 60, 1: 40, 5: 50 };
/** What a starting compound comes with (structure index and level). Since 2026-12-03 (Justin): nothing. Compounds and bases start empty; level 1 structures are cheap and quick. Kept as data so a scenario could hand out a head start. */
const START_BUILT: [number, number][] = [], START_BASE_BUILT: [number, number][] = [];
function partlyBuilt(p: Place, base: boolean): void {
  const b = (p.b ??= []);
  for (const [s, l] of [...START_BUILT, ...(base ? START_BASE_BUILT : [])]) { while (b.length <= s) b.push(0); if ((b[s] ?? 0) < l) b[s] = l; }
}
/** Why a place cannot be promoted to a compound now, or null. */
export function promoteWhy(w: World, owner: number, node: number): string | null {
  const nav = w.nav, p = w.places.get(node); if (!nav || !p || p.owner !== owner) return 'You do not hold it.';
  const fee = PROMOTE_COST[placeTier(nav, node)];
  if (fee === undefined) return 'Only cities and military bases take a compound; towns, airfields and ports use the short menu.';
  if (p.cmp) return 'It already has a compound.';
  if (p.occ > 0) return 'Troops are taking the place.';
  if ((w.funds.get(owner) ?? 0) < fee) return `Promoting it costs $${fee}M.`;
  return null;
}
export function promote(w: World, owner: number, node: number): void {
  if (promoteWhy(w, owner, node)) return;
  const p = w.places.get(node) as Place, tier = placeTier(w.nav as Nav, node);
  w.funds.set(owner, (w.funds.get(owner) ?? 0) - (PROMOTE_COST[tier] as number));
  p.cmp = tier === BASE ? 2 : 1;
}
/** Compounds a nation holds: kind 1 = city compounds, kind 2 = base compounds. */
export const compoundsOf = (w: World, owner: number, kind: 1 | 2 = 1): number => { let n = 0; for (const p of w.places.values()) if (p.owner === owner && p.cmp === kind) n++; return n; };
/** The nation's national capital: the place that carries its mark, or undefined. */
export function capitalOf(w: World, owner: number): number | undefined {
  for (const [n, p] of w.places) if (p.owner === owner && p.cap === owner + 1) return n;
  return undefined;
}
/** Give a place a compound when the nation has room. Returns whether it has one afterwards. */
export function grantCompound(w: World, owner: number, node: number, start = false): boolean {
  const p = w.places.get(node); if (!p || p.owner !== owner) return false;
  if (p.cmp) return true;
  const kind: 1 | 2 = w.nav && placeTier(w.nav, node) === BASE ? 2 : 1;
  if (start && compoundsOf(w, owner, kind) >= (kind === 2 ? START_BASES : START_COMPOUNDS)) return false;
  p.cmp = kind; if (start) partlyBuilt(p, kind === 2);
  return true;
}
/**
 * Once a game hour: every nation that holds a Core city has a national capital (the state capital with most people to
 * start) and compounds in its biggest Core cities up to the cap. A mark left on a place that changed hands is cleared.
 * Captured compounds are kept even over the cap; the cap only limits new ones.
 */
export function compoundTick(w: World): void {
  const nav = w.nav; if (!nav) return;
  const nodes = designate(w);
  for (const n of nodes) { const p = w.places.get(n) as Place; if (p.cmp) { syncLayout(p); layoutHour(p, p.occ > 0); garrisonHour(p); } }
}
/** The marking half of compoundTick: capitals, compounds and base compounds, without advancing any layout hour. Returns the place nodes in order. */
export function designate(w: World): number[] {
  const nav = w.nav; if (!nav) return [];
  const nodes = [...w.places.keys()].sort((a, b) => a - b), owners = new Set<number>();
  for (const n of nodes) { const p = w.places.get(n) as Place; if (p.cap !== undefined && p.cap !== p.owner + 1) delete p.cap; owners.add(p.owner); }
  for (const o of [...owners].sort((a, b) => a - b)) {
    const core = nodes.filter((n) => (w.places.get(n) as Place).owner === o && placeTier(nav, n) === CORE)
      .sort((a, b) => (((nav.nodeFlag?.[b] ?? 0) & CAPITAL_FLAG) - ((nav.nodeFlag?.[a] ?? 0) & CAPITAL_FLAG)) || ((nav.nodePop?.[b] ?? 0) - (nav.nodePop?.[a] ?? 0)) || a - b);
    if (!core.length) continue;
    const lost = w.shock.get(o);
    if (capitalOf(w, o) === undefined) {
      // a nation that lost its capital is in shock until it relocates; a computer nation or an idle player relocates by itself after a while
      if (lost === undefined || w.tick - lost >= (w.nations.has(o) ? RELOCATE_AI_TICKS : RELOCATE_AUTO_TICKS)) {
        const c = w.places.get(core[0] as number) as Place; c.cap = o + 1; if (!c.cmp) { c.cmp = 1; partlyBuilt(c, false); } w.shock.delete(o);
        if (lost !== undefined) relocate(w, o, core[0] as number, true);
      }
    }
    for (const n of core) if (!grantCompound(w, o, n, true)) break;
  }
  // every nation's bases, in node order, up to the base cap (bought bases get theirs on purchase)
  for (const n of nodes) { const p = w.places.get(n) as Place; if (placeTier(nav, n) === BASE && !p.cmp) grantCompound(w, p.owner, n, true); }
  return nodes;
}
/** Hand a place to another nation for nothing (letting an unhappy town go can cost less than holding it). */
export function cede(w: World, owner: number, node: number, to: number): boolean {
  const p = w.places.get(node);
  if (!p || p.owner !== owner || to === owner || to < 0 || p.occ > 0) return false;
  p.owner = to; p.first = to; p.occ = 0; p.empty = 0; return true;
}
/** A nation that holds a state owns every place in it nobody holds yet (cities, towns, airfields, ports, bases). */
export function claimState(w: World, owner: number, state: number): void {
  const nav = w.nav; if (!nav?.nodeState) return;
  for (let n = 0; n < nav.nodeX.length; n++) if (nav.nodeState[n] === state && placeTier(nav, n) >= 0 && !w.places.has(n)) { const p: Place = { owner, first: owner, integrity: 100, occ: 0, empty: 0 }; /* places start empty: the compound is bare and you build level 1 structures (cheap and quick) */ w.places.set(n, p); }
}
/** Places with their own local reputation, as [x, y, place] for the awareness sweep. */
export function localPlaces(w: World): [number, number, Place][] {
  const nav = w.nav, out: [number, number, Place][] = []; if (!nav) return out;
  for (const [n, p] of w.places) if (p.rep) out.push([nav.nodeX[n] as number, nav.nodeY[n] as number, p]);
  return out;
}

export const NEAR_M = 2500, FIGHT_M = 3000;
/** Hours a hostile unit must hold a place unopposed, scaled by population (small towns fall sooner). */
export const CAPTURE_TICKS = 1200; // 2 hours (a City; see captureTicks)
/** 6.7: taking a place takes 1 hour for a town, 2 for a city or site, 4 for a core city. */
export const captureTicks = (tier: number): number => (tier === SMALL ? 600 : tier === CORE ? 2400 : CAPTURE_TICKS);
/** 6.7: Required presence in strength points (a full platoon counts 25) by tier, and the unrest rules (per game hour; 600 ticks). */
export const REQUIRED = [150, 75, 25, 50, 50, 50] as const;
export const UNREST_START = 40, UNREST_SECURE = 20, UNREST_WARN = 75, SECURE_TICKS = 14400, UNSETTLED_TAX = 0.5, HOUR = 600;
export const requiredOf = (tier: number, rep: number): number => Math.round((REQUIRED[tier] ?? 50) * (1 + 0.5 * Math.max(0, Math.min(1, (50 - rep) / 50))));
export const presenceOf = (str: number): number => str / 4;
export const REVOLT_TICKS = 14400; // 24 hours without a garrison
/** Integrity points lost per strength point lost by units fighting within FIGHT_M, and rebuild per tick (about 5 per game day). */
export const DAMAGE_PER_STR = 0.12, REBUILD_PER_TICK = 5 / 14400;
/** Reconstruction yard (production.ts YARD, literals here: the modules import each other): index and rebuild boost per level. */
const YARD_I = LAY_YARD, YARD_BOOST_P = 0.5;
/** Fraction of integrity a captured place keeps as it changes hands (the rest burned). */
export const CAPTURE_LOSS = 0.15;

export function placeAt(w: World, node: number): Place | undefined { return w.places.get(node); }

/** Called by engage() every ENGAGE_EVERY ticks with the strength each unit lost this sweep. */
export function placesTick(w: World, lost: Float32Array, every: number): void {
  const nav = w.nav; if (!nav) return;
  // fighting units, binned in FIGHT_M cells once per sweep: a place then looks at nine cells instead of every unit (thousands of places, hundreds of units)
  const cells = new Map<number, number[]>(), CELL_KEY = 4096;
  for (let i = 0; i < w.count; i++) {
    if (!alive(w, i) || !fights(w.kind[i] as number) || (w.carrier[i] as number) >= 0) continue;
    const key = Math.floor((w.x[i] as number) / FIGHT_M) * CELL_KEY + Math.floor((w.y[i] as number) / FIGHT_M), l = cells.get(key);
    if (l) l.push(i); else cells.set(key, [i]);
  }
  const near: number[] = [];
  for (const [node, p] of w.places) {
    const px = nav.nodeX[node] as number, py = nav.nodeY[node] as number;
    let fought = 0, mine = 0, hostile = 0, mineStr = 0; const host: number[] = []; const owner0 = p.owner;
    near.length = 0;
    const cx = Math.floor(px / FIGHT_M), cy = Math.floor(py / FIGHT_M);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = cells.get((cx + a) * CELL_KEY + cy + b); if (l) for (const i of l) near.push(i); }
    if (near.length > 1) near.sort((m, n) => m - n); // unit order, as a full scan would give it
    for (const i of near) {
      if (Math.abs((w.x[i] as number) - px) > FIGHT_M || Math.abs((w.y[i] as number) - py) > FIGHT_M) continue;
      const d = Math.hypot((w.x[i] as number) - px, (w.y[i] as number) - py);
      if (d <= FIGHT_M) fought += lost[i] as number;
      if (d <= NEAR_M && !broken(w, i)) { if (w.owner[i] === p.owner) { mine++; if (!w.busy[i] && (w.carrier[i] as number) < 0) mineStr += w.str[i] as number; } else { hostile++; host.push(i); } }
    }
    p.integrity = Math.max(0, p.integrity - fought * DAMAGE_PER_STR);
    if (p.cmp) {
      // a walled compound falls only to an assault inside its walls (4B.7), never by simply standing on the map node
      assaultStep(w, node, p, host, mine, every);
      if (!p.as) { p.occ = 0; if (mine > 0) p.empty = 0; else if (p.owner !== p.first && p.un === undefined) { p.empty += every; if (p.empty >= REVOLT_TICKS) { p.owner = p.first; p.empty = 0; } } }
    } else
    if (hostile > 0 && mine === 0) {
      p.occ += every; p.empty = 0;
      if (p.occ >= captureTicks(placeTier(nav, node))) {
        // the occupier is the owner of the first hostile unit in range, in unit order
        for (let i = 0; i < w.count; i++) if (alive(w, i) && fights(w.kind[i] as number) && (w.carrier[i] as number) < 0 && w.owner[i] !== p.owner && Math.hypot((w.x[i] as number) - px, (w.y[i] as number) - py) <= NEAR_M && !broken(w, i)) { p.owner = w.owner[i] as number; break; }
        p.integrity *= 1 - CAPTURE_LOSS; p.occ = 0; p.empty = 0;
      }
    } else {
      p.occ = 0;
      if (mine > 0) p.empty = 0;
      else if (p.owner !== p.first && p.un === undefined) { p.empty += every; if (p.empty >= REVOLT_TICKS) { p.owner = p.first; p.empty = 0; } }
    }
    unrestStep(w, node, p, owner0, mineStr, fought, every);
    if (fought === 0 && !p.as && p.integrity < 100) p.integrity = Math.min(100, p.integrity + REBUILD_PER_TICK * every * (1 + YARD_BOOST_P * (p.b?.[YARD_I] ?? 0)) * (adjacent(p, LAY_YARD, LAY_CMD) ? PAIR_REBUILD : 1));
  }
}

/** 6.7: a place taken from its first owner starts Unsettled; troops of its holder near it settle it, too few unsettle it, and a rising of 100 returns it to its first owner. */
function unrestStep(w: World, node: number, p: Place, before: number, presence: number, fought: number, every: number): void {
  const nav = w.nav as Nav;
  if (p.owner !== before) {
    if (p.owner === p.first) { delete p.un; delete p.sec; } else { const rep = placeRep(w, node, p.owner); p.un = Math.max(20, Math.min(80, UNREST_START + (50 - rep) / 5 + (100 - p.integrity) / 5)); p.sec = 0; }
    return;
  }
  if (p.un === undefined) return;
  const h = every / HOUR, need = requiredOf(placeTier(nav, node), placeRep(w, node, p.owner)), have = presenceOf(presence);
  let d = have >= need ? -3 : have > 0 ? 2 : 5;
  if (fought > 0) d += 2;
  if (p.integrity < 50) d += 1;
  p.un = Math.max(0, Math.min(100, p.un + d * h));
  if (p.un >= 100) {
    // the place rises: the holder's troops nearby are hurt and it goes back to its first owner
    const px = nav.nodeX[node] as number, py = nav.nodeY[node] as number;
    for (let i = 0; i < w.count; i++) if (alive(w, i) && w.owner[i] === p.owner && Math.hypot((w.x[i] as number) - px, (w.y[i] as number) - py) <= NEAR_M) w.str[i] = Math.max(1, (w.str[i] as number) - 10);
    p.owner = p.first; p.empty = 0; p.occ = 0; delete p.un; delete p.sec; return;
  }
  if (p.un <= UNREST_SECURE) { p.sec = (p.sec ?? 0) + every; if (p.sec >= SECURE_TICKS) { delete p.un; delete p.sec; } } else p.sec = 0;
}
