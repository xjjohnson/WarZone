// Battles in rounds (Justin 2026-12-03, design 3.1b). Units that make contact stop and are Engaged until the fight is over. Each side deals its
// damage in ROUND_TICKS rounds (15 game minutes): the same attack, defence, terrain, aggression and supply math as before, but the hits land
// together once a round. A battle ends when nobody is in contact any more (one side destroyed, broken or withdrawn); a short report is kept for
// the Inbox. Engagement itself lives in combat.ts; this file holds the battle records, the Engaged test and the way out (Withdraw).
import type { World } from './world.js';
import { isAir, isShip } from './nav.js';

/** A round is 15 game minutes (150 ticks of 6 s). It must be a multiple of the combat sweep (5 ticks). */
export const ROUND_TICKS = 150;
/** A unit counts as engaged for this many ticks after the combat sweep last saw it in contact (one sweep). */
const CONTACT_TICKS = 5;
/** Ticks a unit that broke off stays free of re-engagement while it drives away (one round). */
export const DISENGAGE_TICKS = ROUND_TICKS;
export const MAX_ENDED = 40;
/** A battle with no contact for this many ticks (two sweeps) is over. */
const OVER_TICKS = 10;
/** A unit breaking away with no depot or place to fall back on runs this far straight away from the enemy. */
export const FLEE_M = 8000;

/** A fight in progress: where, since when, which units took part (ever) and the strength each side brought (owner, strength sum). */
export interface Battle { id: number; x: number; y: number; t0: number; last: number; rounds: number; units: number[]; start: [number, number][]; /** Tick each unit entered the fight (a late arrival only deals and takes a share of its first round). */ join: Record<number, number> }
/** One side of a finished battle: units that took part, units still alive, strength brought and strength left. */
export interface Side { owner: number; units: number; alive: number; start: number; end: number }
export interface BattleEnd { id: number; t0: number; tick: number; x: number; y: number; rounds: number; sides: Side[] }

/** Is unit u in contact with an enemy right now (so it holds its ground and fights)? */
export const engagedNow = (w: World, u: number): boolean => { const e = w.eng[u] as number; return e > 0 && w.tick - (e - 1) <= CONTACT_TICKS; };
/** Each battle keeps its own clock: its first round lands 15 game minutes after contact, the next every 15 minutes after that. */
export const battleDue = (w: World, b: Battle): boolean => w.tick > b.t0 && (w.tick - b.t0) % ROUND_TICKS === 0;
/** Ticks until the battle's next round lands. */
export const roundIn = (w: World, b: Battle): number => ROUND_TICKS - ((w.tick - b.t0) % ROUND_TICKS);
/** How much of a round the unit has been in the fight (a late arrival has not been there all fifteen minutes). */
export const partOf = (w: World, b: Battle, u: number): number => Math.min(1, (w.tick - (b.join[u] ?? b.t0)) / ROUND_TICKS);
/** May unit u be marked in contact now? Not while it is breaking away. */
export const markContact = (w: World, u: number): void => { const e = w.eng[u] as number; if (e < 0 && w.tick < -e) return; w.eng[u] = w.tick + 1; };

const strOf = (w: World, ids: number[], owner: number): number => { let s = 0; for (const u of ids) if (w.owner[u] === owner && (w.str[u] as number) > 0) s += w.str[u] as number; return s; };

/** Called by the combat sweep with the contact pairs it found (flat [a, b, a, b ...]) before damage lands. Returns the battle each unit in contact belongs to. */
export function battleSweep(w: World, pairs: number[]): Map<number, Battle> {
  // components of units in contact (union-find over the pairs)
  const parent = new Map<number, number>();
  const find = (a: number): number => { let r = a; while ((parent.get(r) as number) !== r) r = parent.get(r) as number; let c = a; while (c !== r) { const n = parent.get(c) as number; parent.set(c, r); c = n; } return r; };
  for (let k = 0; k < pairs.length; k += 2) {
    const a = pairs[k] as number, b = pairs[k + 1] as number;
    if (!parent.has(a)) parent.set(a, a); if (!parent.has(b)) parent.set(b, b);
    const ra = find(a), rb = find(b); if (ra !== rb) parent.set(Math.max(ra, rb), Math.min(ra, rb));
  }
  const comps = new Map<number, number[]>();
  for (const u of [...parent.keys()].sort((a, b) => a - b)) { const r = find(u), l = comps.get(r); if (l) l.push(u); else comps.set(r, [u]); }
  const of = new Map<number, Battle>(); for (const b of w.battles) for (const u of b.units) of.set(u, b);
  const live = new Set<Battle>(), gone = new Set<Battle>(), mine = new Map<number, Battle>();
  for (const [, members] of [...comps].sort((a, b) => a[0] - b[0])) {
    const hit = new Set<Battle>(); for (const u of members) { const b = of.get(u); if (b && !live.has(b) && !gone.has(b)) hit.add(b); }
    let b: Battle | undefined;
    if (hit.size) {
      const sorted = [...hit].sort((p, q) => p.id - q.id); b = sorted[0] as Battle;
      for (const o of sorted.slice(1)) { // two fights run together: the older one absorbs the other
        for (const [ow, s] of o.start) { const e = b.start.find((q) => q[0] === ow); if (e) e[1] += s; else b.start.push([ow, s]); }
        for (const u of o.units) if (!b.units.includes(u)) { b.units.push(u); b.join[u] = o.join[u] ?? o.t0; }
        b.t0 = Math.min(b.t0, o.t0); b.rounds = Math.max(b.rounds, o.rounds); gone.add(o);
      }
    } else { b = { id: w.battleNext++, x: 0, y: 0, t0: w.tick, last: w.tick, rounds: 0, units: [], start: [], join: {} }; w.battles.push(b); }
    for (const u of members) if (!b.units.includes(u)) {
      b.units.push(u); b.join[u] = w.tick; const ow = w.owner[u] as number, e = b.start.find((q) => q[0] === ow);
      if (e) e[1] += w.str[u] as number; else b.start.push([ow, w.str[u] as number]);
    }
    b.units.sort((p, q) => p - q); b.start.sort((p, q) => p[0] - q[0]);
    let sx = 0, sy = 0; for (const u of members) { sx += w.x[u] as number; sy += w.y[u] as number; }
    b.x = sx / members.length; b.y = sy / members.length; b.last = w.tick; if (battleDue(w, b)) b.rounds++;
    live.add(b); for (const u of members) mine.set(u, b);
  }
  if (gone.size) w.battles = w.battles.filter((b) => !gone.has(b));
  const keep: Battle[] = [];
  for (const b of w.battles) {
    if (live.has(b) || w.tick - b.last <= OVER_TICKS) { keep.push(b); continue; }
    if (b.rounds > 0 || w.tick - b.t0 > OVER_TICKS) w.battleEnds.push(endOf(w, b));
  }
  w.battles = keep;
  if (w.battleEnds.length > MAX_ENDED) w.battleEnds.splice(0, w.battleEnds.length - MAX_ENDED);
  return mine;
}

function endOf(w: World, b: Battle): BattleEnd {
  const owners = b.start.map((s) => s[0]);
  const sides: Side[] = owners.map((o, k) => {
    const mine = b.units.filter((u) => w.owner[u] === o);
    return { owner: o, units: mine.length, alive: mine.filter((u) => (w.str[u] as number) > 0).length, start: Math.round((b.start[k] as [number, number])[1]), end: Math.round(strOf(w, b.units, o)) };
  });
  return { id: b.id, t0: b.t0, tick: w.tick, x: Math.round(b.x), y: Math.round(b.y), rounds: b.rounds, sides };
}

/** Is unit u's side behind in its fight (the strength of its own side in contact is under the biggest other side's)? Only a side that is losing falls back on its fall-back percent. */
export function losing(w: World, u: number): boolean {
  const b = w.battles.find((q) => q.units.includes(u)); if (!b) return false;
  const by = new Map<number, number>();
  for (const v of b.units) if ((w.str[v] as number) > 0 && engagedNow(w, v)) by.set(w.owner[v] as number, (by.get(w.owner[v] as number) ?? 0) + (w.str[v] as number));
  const mine = by.get(w.owner[u] as number) ?? 0; let top = 0; for (const [o, v] of by) if (o !== w.owner[u] && v > top) top = v;
  return mine < top;
}

/** Break off: the unit stops fighting, drops its standing post and drives to the nearest depot or place of its owner (or just stops). It cannot be pinned again for a round. */
export function disengage(w: World, u: number): boolean {
  if (u < 0 || u >= w.count || (w.str[u] as number) <= 0 || !engagedNow(w, u)) return false;
  w.eng[u] = -(w.tick + DISENGAGE_TICKS); w.standing.delete(u); w.intents.delete(u);
  const nav = w.nav, n = w.node[u] as number, me = w.owner[u] as number;
  w.routes[u] = null; w.dest[u] = -1; w.blocked[u] = 0; w.leg[u] = 0; w.along[u] = 0;
  if (!nav || n < 0) {
    // no road under it: run straight away from the enemy it was fighting (a ship sails, a ground unit goes across country); with nobody near it simply stops
    const k = w.kind[u] as number; let ax = 0, ay = 0;
    for (let j = 0; j < w.count; j++) if (w.owner[j] !== me && (w.str[j] as number) > 0 && Math.hypot((w.x[j] as number) - (w.x[u] as number), (w.y[j] as number) - (w.y[u] as number)) <= 12000) { ax += (w.x[u] as number) - (w.x[j] as number); ay += (w.y[u] as number) - (w.y[j] as number); }
    const len = Math.hypot(ax, ay);
    if (len > 0) { w.tx[u] = (w.x[u] as number) + (ax / len) * FLEE_M; w.ty[u] = (w.y[u] as number) + (ay / len) * FLEE_M; if (!isAir(k) && !isShip(k)) w.xc[u] = 1; }
    else { w.tx[u] = w.x[u] as number; w.ty[u] = w.y[u] as number; w.xc[u] = 0; }
    return true;
  }
  const cand: number[] = []; for (const d of w.depots) if (d[0] === me) cand.push(d[1]); for (const [node, p] of w.places) if (p.owner === me) cand.push(node);
  cand.sort((a, b) => Math.hypot((nav.nodeX[a] as number) - (w.x[u] as number), (nav.nodeY[a] as number) - (w.y[u] as number)) - Math.hypot((nav.nodeX[b] as number) - (w.x[u] as number), (nav.nodeY[b] as number) - (w.y[u] as number)) || a - b);
  for (const dn of cand.slice(0, 3)) {
    if (dn === n) continue;
    const r = nav.route(n, dn, w.blockedAll);
    if (r) { w.dest[u] = dn; w.routes[u] = r; w.fellBack[u] = 1; return true; }
  }
  return true;
}

/** The view for one nation: its fights (ones with a unit of its own), the sides' strengths as it sees them, and the finished ones. */
export interface BattleView { id: number; x: number; y: number; t0: number; rounds: number; /** Seconds to the next round. */ next: number; mine: [number, number]; foe: [number, number]; foes: [number, number][]; units: number[] }
export function battlesView(w: World, viewer: number): BattleView[] {
  const out: BattleView[] = [];
  for (const b of w.battles) {
    const mine = b.units.filter((u) => w.owner[u] === viewer && (w.str[u] as number) > 0 && engagedNow(w, u));
    if (!mine.length) continue;
    const foes = b.units.filter((u) => w.owner[u] !== viewer && (w.str[u] as number) > 0 && engagedNow(w, u));
    out.push({ id: b.id, x: Math.round(b.x), y: Math.round(b.y), t0: b.t0, rounds: b.rounds, next: roundIn(w, b) * 6, mine: [mine.length, Math.round(strOf(w, mine, viewer))], foe: [foes.length, Math.round(foes.reduce((a, u) => a + (w.str[u] as number), 0))], foes: foes.map((u) => [u, Math.round(w.str[u] as number)] as [number, number]), units: mine });
  }
  return out;
}
export const endedView = (w: World, viewer: number): BattleEnd[] => w.battleEnds.filter((e) => e.sides.some((s) => s.owner === viewer));
