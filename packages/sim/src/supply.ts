import type { World } from './world.js';
import { KINDS } from './nav.js';
import { TICK_SECONDS } from './world.js';

/** A unit is in supply when a usable road leads to one of its nation's depots within this many kilometres. */
export const SUPPLY_KM = 250;
/** Supply bookkeeping runs once a game minute. */
export const SUPPLY_EVERY = 10;
/** Stock lost per game hour while out of supply (percent), and gained per game hour while in supply. */
export const SUPPLY_DECAY_H = 4, SUPPLY_GAIN_H = 12;
/** Fuel refilled per game minute while in supply (percent). */
export const REFUEL_PER_MIN = 10;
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

/** Once a game minute: rebuild supply reach if roads or depots changed, then refuel and feed or starve the units. */
export function supplyTick(w: World): void {
  if (w.supplyDirty) {
    w.supply = new Map();
    for (const o of new Set(w.depots.map((d) => d[0]))) w.supply.set(o, field(w, o));
    w.supplyDirty = false;
  }
  for (let u = 0; u < w.count; u++) {
    if ((w.node[u] as number) < 0 || !KINDS[w.kind[u] as number]) continue;
    if (inSupply(w, u)) {
      w.fuel[u] = Math.min(100, (w.fuel[u] as number) + REFUEL_PER_MIN);
      w.sup[u] = Math.min(100, (w.sup[u] as number) + SUPPLY_GAIN_H / 60);
    } else w.sup[u] = Math.max(0, (w.sup[u] as number) - SUPPLY_DECAY_H / 60);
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
