import type { World } from './world.js';
import { KINDS, isAir, isShip } from './nav.js';
import { TICK_SECONDS } from './world.js';
import { supplyPrioOf, RESERVE, LOW, NORMAL } from './roe.js';

/** A unit is in supply when a usable road leads to one of its nation's depots within this many kilometres. */
export const SUPPLY_KM = 250;
/** Supply bookkeeping runs once a game minute. */
export const SUPPLY_EVERY = 10;
/**
 * Logistics (design 6.0d and 2.3b, Justin 2026-12-01: "if you need ammo or fuel or parts or anything supply wise it
 * should also work that in"). Every unit carries four stocks in percent: Fuel (burned by driving), Ammo (by firing),
 * Parts (worn by hours on the move and by damage) and Rations (`sup`, eaten all the time). Depots hold finite stocks
 * of each, in points (one point refills one percent of one unit), and refill units within road reach; truck columns
 * carry a load forward to units beyond reach.
 */
export const STOCKS = ['fuel', 'ammo', 'parts', 'rations'] as const;
/** Rations eaten per game hour by every unit, and refilled per game minute in reach of a depot. */
export const RATIONS_PER_H = 2, SUPPLY_GAIN_H = 12;
/** Kept for older callers: rations lost per hour out of supply. */
export const SUPPLY_DECAY_H = RATIONS_PER_H;
/** Refill per game minute in reach of a depot that has stock (percent). */
export const REFUEL_PER_MIN = 10, REARM_PER_MIN = 5, REPAIR_PER_MIN = 2;
/** Parts worn per game hour on the move, by unit category; foot troops wear little. */
export const PARTS_PER_H: Record<string, number> = { armour: 6, logistics: 3, recon: 4, infantry: 1, naval: 1, air: 2, defence: 2, missile: 0 };
/** Parts lost per strength point lost in combat. */
export const PARTS_PER_DAMAGE = 0.5;
/** Ammo fired per combat sweep (30 game seconds) by a unit that is shooting: a full load lasts about 5.5 hours of steady fire. */
export const AMMO_PER_SWEEP = 0.15;
/** With no ammo a unit attacks at this share of its strength (design 2.3b acceptance). */
export const NO_AMMO_ATTACK = 0.25;
/** Below this many percent of Parts a unit slows down, to WORN_SPEED at none, and with no Parts it breaks down: strength lost per hour. */
export const PARTS_LOW = 25, WORN_SPEED = 0.5, BREAKDOWN_PER_H = 1;
/** With no rations a unit loses this much morale per hour. */
export const HUNGER_MORALE_PER_H = 3;
/** A new depot's stock of each kind, its slow restock per game hour when it stands at a place its owner holds, and the most it holds. */
/** A depot stock under this many points is "short": supply priority then decides who is served. */
export const DEPOT_SHORT = 1000;
export const DEPOT_START = 1500, DEPOT_RESTOCK_H = 30, DEPOT_MAX = 5000;
/** Buying stock: points of each kind per million. */
export const POINTS_PER_M = 5;
/** Truck columns carry this many points and hand them out to units within CONVOY_M; they load at a depot within CONVOY_M. */
export const CARGO_MAX = 300, CONVOY_M = 3000;
/** Standing fall-back doctrine (design 16.4): an idle unit with Fuel, Ammo or strength under this many percent heads for the nearest depot. */
export const FALLBACK_DEFAULT = 25;
/** High passes (summit at or above this many metres) are closed by snow between these days of the year (Nov 15 to May 15). */
export const PASS_CLOSE_M = 3000, CLOSE_FROM_DOY = 319, CLOSE_TO_DOY = 135;
/** Engineer work times in game ticks: clear snow from a pass, rebuild a bridge, a tunnel, any other blown road. */
export const WORK_TICKS = { snow: 3600, bridge: 14400, tunnel: 43200, road: 7200 } as const;
export const ENGINEER = 5;

const EDGE_BRIDGE = 1, EDGE_TUNNEL = 2, EDGE_PASS = 8;

/** Day of the year (0 to 364) of the game clock. */
export function dayOfYear(w: World): number { return (w.startDay + Math.floor((w.tick * TICK_SECONDS) / 86400)) % 365; }
export const winter = (doy: number): boolean => doy >= CLOSE_FROM_DOY || doy < CLOSE_TO_DOY;

const passCache = new WeakMap<object, number[]>();
/** Edges that snow closes: pass edges whose summit is high enough. */
function highPasses(w: World): number[] {
  const nav = w.nav; if (!nav || !nav.edgeFlags || !nav.nodeElev) return [];
  let list = passCache.get(nav);
  if (!list) {
    list = [];
    for (let e = 0; e < nav.edgeA.length; e++) {
      if (!((nav.edgeFlags[e] as number) & EDGE_PASS)) continue;
      if (Math.max(nav.nodeElev[nav.edgeA[e] as number] as number, nav.nodeElev[nav.edgeB[e] as number] as number) >= PASS_CLOSE_M) list.push(e);
    }
    passCache.set(nav, list);
  }
  return list;
}

export function rebuildBlocked(w: World): void {
  const s = new Set<number>(w.blown);
  for (const e of w.closedNow) if (!w.opened.has(e)) s.add(e);
  w.blockedAll = s; w.supplyDirty = true;
  const c = new Set<number>(); for (const e of w.closedNow) if (!w.opened.has(e)) c.add(e); w.closedOnly = c;
}

/** Called every tick: recompute the snow closures when the date changes. */
export function seasonUpdate(w: World): void {
  const day = dayOfYear(w);
  if (day === w.dayKey) return;
  w.dayKey = day;
  const next = winter(day) ? new Set(highPasses(w)) : new Set<number>();
  if (!next.size) w.opened.clear();
  w.closedNow = next;
  rebuildBlocked(w);
}

/** Road distance in metres from every node within SUPPLY_KM of the nation's depots, avoiding blocked edges. */
function field(w: World, owner: number): Map<number, number> {
  const nav = w.nav, dist = new Map<number, number>();
  if (!nav) return dist;
  const limit = SUPPLY_KM * 1000, heap: [number, number][] = [];
  const push = (it: [number, number]): void => { heap.push(it); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if ((heap[p] as [number, number])[0] <= (heap[i] as [number, number])[0]) break; [heap[p], heap[i]] = [heap[i] as [number, number], heap[p] as [number, number]]; i = p; } };
  const pop = (): [number, number] => { const top = heap[0] as [number, number], last = heap.pop() as [number, number]; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && (heap[l] as [number, number])[0] < (heap[m] as [number, number])[0]) m = l; if (r < heap.length && (heap[r] as [number, number])[0] < (heap[m] as [number, number])[0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i] as [number, number], heap[m] as [number, number]]; i = m; } } return top; };
  for (const [o, n] of w.depots) if (o === owner) { dist.set(n, 0); push([0, n]); }
  while (heap.length) {
    const [d, u] = pop();
    if (d > (dist.get(u) ?? Infinity)) continue;
    for (let k = nav.adj.start[u] as number; k < (nav.adj.start[u + 1] as number); k++) {
      const e = nav.adj.edge[k] as number; if (w.blockedAll.has(e)) continue;
      const v = (nav.edgeA[e] === u ? nav.edgeB[e] : nav.edgeA[e]) as number, nd = d + (nav.edgeLen[e] as number);
      if (nd <= limit && nd < (dist.get(v) ?? Infinity)) { dist.set(v, nd); push([nd, v]); }
    }
  }
  return dist;
}

/** True when the unit stands within reach of a depot of its own nation. */
export function inSupply(w: World, u: number): boolean {
  const f = w.supply.get(w.owner[u] as number), n = w.node[u] as number;
  return !!f && n >= 0 && f.has(n);
}

/** Road reach of each depot on its own (index into w.depots), rebuilt with the national reach. */
function rebuildReach(w: World): void {
  w.supply = new Map(); w.reach = [];
  for (const o of new Set(w.depots.map((d) => d[0]))) w.supply.set(o, field(w, o));
  w.depots.forEach((d) => { w.reach.push(fieldFrom(w, d[1])); });
  w.supplyDirty = false;
}
function fieldFrom(w: World, node: number): Map<number, number> {
  const saved = w.depots; w.depots = [[-1, node]];
  try { return field(w, -1); } finally { w.depots = saved; }
}

/** The unit's stock array for one of the four kinds. */
export const stockArr = (w: World, k: number): Float32Array => [w.fuel, w.ammo, w.parts, w.sup][k] as Float32Array;
/** Index of the nearest own depot (by road) that reaches the unit and still holds stock of kind k, or -1. */
export function nearestDepot(w: World, u: number, k = -1): number {
  const n = w.node[u] as number; if (n < 0) return -1;
  let best = -1, bd = Infinity;
  w.depots.forEach((d, i) => {
    if (d[0] !== w.owner[u]) return;
    const dist = w.reach[i]?.get(n); if (dist === undefined || dist >= bd) return;
    if (k >= 0 && ((w.depotStock[i] as number[])[k] as number) <= 0) return;
    best = i; bd = dist;
  });
  return best;
}
const RATE = [REFUEL_PER_MIN, REARM_PER_MIN, REPAIR_PER_MIN, SUPPLY_GAIN_H / 60];
const MINUTE_H = 1 / 60;
const usesFuel = (kind: number): boolean => isFinite((KINDS[kind] as { rangeKm: number }).rangeKm);
/** Kinds that carry each stock: fuel for anything with a tank, ammo for anything that shoots, parts for vehicles, rations for crews. */
export function needs(kind: number, k: number): boolean {
  if (k === 0) return usesFuel(kind);
  if (k === 1) return kind !== 4 && kind !== 13; // decoys and missiles carry no reloads
  if (k === 2) return kind !== 4 && kind !== 13;
  return kind !== 4 && kind !== 13;
}
/** Speed factor from worn parts: 1 down to WORN_SPEED as Parts fall from PARTS_LOW to 0. */
export const partsSpeed = (parts: number): number => (parts >= PARTS_LOW ? 1 : WORN_SPEED + (1 - WORN_SPEED) * Math.max(0, parts) / PARTS_LOW);
/** Attack factor from ammunition: full until empty, then NO_AMMO_ATTACK. */
export const ammoAttack = (ammo: number): number => (ammo > 0 ? 1 : NO_AMMO_ATTACK);

/** Once a game minute: rebuild reach if roads or depots changed, use up stocks, refill from depots and trucks, restock depots, and send worn-out idle units back. */
export function supplyTick(w: World): void {
  if (w.supplyDirty) rebuildReach(w);
  const nav = w.nav;
  // depots at a place their owner holds restock slowly (national production stands in until the economy arrives)
  w.depots.forEach((d, i) => {
    const p = w.places.get(d[1]); if (!p || p.owner !== d[0]) return;
    const s = w.depotStock[i] as number[]; for (let k = 0; k < 4; k++) s[k] = Math.min(DEPOT_MAX, (s[k] as number) + DEPOT_RESTOCK_H * MINUTE_H);
  });
  for (let u = 0; u < w.count; u++) {
    const kind = w.kind[u] as number, spec = KINDS[kind]; if (!spec || (w.str[u] as number) <= 0) continue;
    // use: everyone eats; vehicles on the move wear their parts
    if (needs(kind, 3)) w.sup[u] = Math.max(0, (w.sup[u] as number) - RATIONS_PER_H * MINUTE_H);
    const moving = !!w.routes[u] || ((w.node[u] as number) < 0 && (w.x[u] !== w.tx[u] || w.y[u] !== w.ty[u]));
    if (moving && (w.carrier[u] as number) < 0) w.parts[u] = Math.max(0, (w.parts[u] as number) - (PARTS_PER_H[spec.cat] ?? 2) * MINUTE_H);
    if ((w.parts[u] as number) <= 0 && needs(kind, 2) && !isAir(kind)) w.str[u] = Math.max(1, (w.str[u] as number) - BREAKDOWN_PER_H * MINUTE_H);
    if ((w.sup[u] as number) <= 0 && needs(kind, 3)) w.mor[u] = Math.max(0, (w.mor[u] as number) - HUNGER_MORALE_PER_H * MINUTE_H);
  }
  // refill from the nearest depot in reach that still has that stock, High priority units first (the order only matters when a depot runs short)
  const order: number[] = [];
  for (let u = 0; u < w.count; u++) if ((w.str[u] as number) > 0 && (w.node[u] as number) >= 0 && (w.carrier[u] as number) < 0 && KINDS[w.kind[u] as number]) order.push(u);
  if (w.policy.size) { const pr = new Map<number, number>(); for (const u of order) pr.set(u, supplyPrioOf(w, u)); order.sort((a, b) => (pr.get(b) as number) - (pr.get(a) as number) || a - b); }
  for (const u of order) {
    const kind = w.kind[u] as number, prio = w.policy.size ? supplyPrioOf(w, u) : NORMAL;
    for (let k = 0; k < 4; k++) {
      if (!needs(kind, k)) continue;
      const a = stockArr(w, k), want = Math.min(100 - (a[u] as number), RATE[k] as number); if (want <= 0) continue;
      const di = nearestDepot(w, u, k); if (di < 0) continue;
      const s = w.depotStock[di] as number[], short = (s[k] as number) < DEPOT_SHORT;
      if (short && prio === RESERVE) continue;
      const got = Math.min(short && prio === LOW ? want / 2 : want, s[k] as number);
      s[k] = (s[k] as number) - got; a[u] = (a[u] as number) + got;
    }
  }
  convoyTick(w);
  if (nav) fallBack(w);
}

/** Truck columns load at a depot and hand their load to units of their side close by, wherever they are. */
function convoyTick(w: World): void {
  const nav = w.nav;
  for (let t = 0; t < w.count; t++) {
    if (w.kind[t] !== 0 || (w.str[t] as number) <= 0) continue;
    const tx = w.x[t] as number, ty = w.y[t] as number;
    // load at a depot within reach of the truck's position
    if (nav && (w.cargo[t] as number) < CARGO_MAX) w.depots.forEach((d, i) => {
      if (d[0] !== w.owner[t] || Math.hypot((nav.nodeX[d[1]] as number) - tx, (nav.nodeY[d[1]] as number) - ty) > CONVOY_M) return;
      const s = w.depotStock[i] as number[];
      for (let k = 0; k < 4 && (w.cargo[t] as number) < CARGO_MAX; k++) { const take = Math.min(s[k] as number, (CARGO_MAX - (w.cargo[t] as number)) / 4, 25); s[k] = (s[k] as number) - take; w.cargo[t] = (w.cargo[t] as number) + take; }
    });
    if ((w.cargo[t] as number) <= 0) continue;
    for (let u = 0; u < w.count; u++) {
      if (u === t || w.owner[u] !== w.owner[t] || (w.str[u] as number) <= 0 || isAir(w.kind[u] as number) || isShip(w.kind[u] as number)) continue;
      if (Math.abs((w.x[u] as number) - tx) > CONVOY_M || Math.abs((w.y[u] as number) - ty) > CONVOY_M || Math.hypot((w.x[u] as number) - tx, (w.y[u] as number) - ty) > CONVOY_M) continue;
      for (let k = 0; k < 4 && (w.cargo[t] as number) > 0; k++) {
        if (!needs(w.kind[u] as number, k)) continue;
        const a = stockArr(w, k), give = Math.min(100 - (a[u] as number), RATE[k] as number, w.cargo[t] as number); if (give <= 0) continue;
        a[u] = (a[u] as number) + give; w.cargo[t] = (w.cargo[t] as number) - give;
      }
    }
  }
}

/** Standing doctrine: an idle road unit whose Fuel, Ammo or strength is under its threshold drives to the nearest depot that reaches it. */
function fallBack(w: World): void {
  const nav = w.nav; if (!nav) return;
  for (let u = 0; u < w.count; u++) {
    const thr = w.fallback[u] as number, n = w.node[u] as number;
    if (!thr || n < 0 || w.routes[u] || (w.str[u] as number) <= 0 || (w.carrier[u] as number) >= 0 || (w.busy[u] as number) > 0) continue;
    const low = (needs(w.kind[u] as number, 0) && (w.fuel[u] as number) < thr) || (needs(w.kind[u] as number, 1) && (w.ammo[u] as number) < thr) || (w.str[u] as number) < thr;
    if (!low) { w.fellBack[u] = 0; continue; }
    if (w.fellBack[u]) continue; // already went back once: wait for orders or a refill
    const di = nearestDepot(w, u); if (di < 0) continue;
    const dn = (w.depots[di] as [number, number])[1]; w.fellBack[u] = 1;
    if (dn === n || Math.hypot((nav.nodeX[dn] as number) - (w.x[u] as number), (nav.nodeY[dn] as number) - (w.y[u] as number)) <= CONVOY_M) continue;
    const r = nav.route(n, dn, w.blockedAll);
    if (r) { w.dest[u] = dn; w.routes[u] = r; w.leg[u] = 0; w.along[u] = 0; w.blocked[u] = 0; }
  }
}

/** Every tick: engineers standing at one end of their work edge make progress on it. */
export function workTick(w: World): void {
  const nav = w.nav; if (!nav) return;
  for (let u = 0; u < w.count; u++) {
    const e = w.workEdge[u] as number;
    if (e < 0 || w.routes[u]) continue;
    const n = w.node[u] as number;
    if (n !== nav.edgeA[e] && n !== nav.edgeB[e]) continue;
    w.workLeft[u] = (w.workLeft[u] as number) - 1;
    if ((w.workLeft[u] as number) > 0) continue;
    if (w.blown.has(e)) w.blown.delete(e); else w.opened.add(e);
    w.workEdge[u] = -1;
    rebuildBlocked(w);
  }
}

/** How long engineers need on this edge, in ticks. */
export function workTime(w: World, e: number): number {
  const f = (w.nav?.edgeFlags?.[e] ?? 0) as number;
  if (!w.blown.has(e)) return WORK_TICKS.snow;
  return f & EDGE_TUNNEL ? WORK_TICKS.tunnel : f & EDGE_BRIDGE ? WORK_TICKS.bridge : WORK_TICKS.road;
}

/** Fuel burned per metre: a full tank is `range` km; climbing burns more (up to 2.5 times on a steep road). */
export function burnPerM(kind: number, up: number, len: number): number {
  const range = (KINDS[kind] as { rangeKm: number }).rangeKm;
  if (!isFinite(range)) return 0;
  const climb = (up / Math.max(1, len)) * 1000; // metres of ascent per km
  return (100 / (range * 1000)) * (1 + Math.min(1.5, climb * 0.01));
}
