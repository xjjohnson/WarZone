// Standing postures (design 7.1, chunk 6.1): Hold, Defend sector and Patrol. A posture is an order that keeps running while you look away,
// so it is the main lever in Away mode. It works on ground units on the road network and never leaves land the nation holds.
import { isAir, isShip } from './nav.js';
import { immobile, nearestNode, type World } from './world.js';
import { atWar } from './nations.js';
import { regrouping } from './formations.js';

export const FREE = 0, HOLD = 1, DEFEND = 2, PATROL = 3;
export const STAND_NAMES = ['Free', 'Hold', 'Defend', 'Patrol'] as const;
/** A one-line meaning of each posture, for the picker. */
export const STAND_TIPS = [
  'No standing order: the unit does what you last told it.',
  'Hold: stay at this post and dig in. If it is pushed off or sent away it drives back by itself.',
  'Defend sector: answer enemies seen inside the sector by driving to meet them, then return to the post.',
  'Patrol: drive a loop between waypoints on land you hold, forever, and fight what it meets.',
] as const;
/** Standing orders are looked at every 5 ticks (30 game seconds). */
export const STAND_EVERY = 5;
/** Sector radii the picker offers, in metres, and the default. */
export const SECTORS_M = [10000, 25000, 50000] as const;
export const SECTOR_DEFAULT_M = 25000;
/** A patrol has 2 to 6 waypoints, none farther than this from the first. */
export const PATROL_MIN = 2, PATROL_MAX = 6, PATROL_SPAN_M = 80000;
/** A patrol pauses this many ticks (2 game minutes) at each waypoint. */
export const PATROL_PAUSE = 20;
/** A contact older than this many ticks (10 game minutes) no longer draws a defender out. */
export const THREAT_FRESH = 100;
/** A defender below this strength stays at its post. */
export const DEFEND_MIN_STR = 40;

export interface Stand {
  mode: number;
  /** The post: where the unit stands (Hold, Defend) or the first waypoint (Patrol). */
  node: number;
  /** Sector radius in metres (Defend). */
  r: number;
  /** Patrol waypoints (nodes) and the one it is heading for. */
  pts: number[]; i: number;
  /** 1 while a Defend unit is out of its post answering a contact. */
  out: number;
  /** Tick it last stopped at a waypoint or finished a move (for the patrol pause). */
  since: number;
}

/** True when the nation may stand a unit on this node: a state it holds, a state where it owns a place, or any land when it owns nothing yet (a practice range). */
export function ownLand(w: World, owner: number, node: number): boolean {
  const nav = w.nav; if (!nav?.nodeState) return true;
  const st = nav.nodeState[node] as number, held = w.held.get(owner);
  if (held && held.size) return held.has(st);
  let any = false;
  for (const [n, p] of w.places) if (p.owner === owner) { any = true; if (nav.nodeState[n] === st) return true; }
  return !any;
}

/** Why a unit cannot take this posture, or null. */
export function standWhy(w: World, owner: number, u: number, mode: number, node: number, pts: number[]): string | null {
  if (u < 0 || u >= w.count || w.owner[u] !== owner || (w.str[u] as number) <= 0) return 'That unit is not yours.';
  if (mode === FREE) return null;
  const k = w.kind[u] as number;
  if (isAir(k) || isShip(k) || immobile(k)) return 'Standing postures are for ground units that can drive.';
  if ((w.node[u] as number) < 0 && node < 0) return 'Bring the unit onto a road first: a unit crossing open country has no post.';
  if (!w.nav) return 'The road map is not loaded.';
  if (mode < HOLD || mode > PATROL) return 'Unknown posture.';
  const post = mode === PATROL ? (pts[0] ?? -1) : node >= 0 ? node : (w.dest[u] as number) >= 0 ? (w.dest[u] as number) : (w.node[u] as number);
  if (post < 0 || post >= w.nav.nodeX.length) return 'Pick a place on the map for the post.';
  if (!ownLand(w, owner, post)) return 'A post must be on land you hold: a posture never takes a unit across a border.';
  if (mode === PATROL) {
    if (pts.length < PATROL_MIN || pts.length > PATROL_MAX) return `A patrol needs ${PATROL_MIN} to ${PATROL_MAX} waypoints.`;
    for (const p of pts) {
      if (p < 0 || p >= w.nav.nodeX.length) return 'A waypoint is not on the map.';
      if (!ownLand(w, owner, p)) return 'Every waypoint must be on land you hold.';
      if (Math.hypot((w.nav.nodeX[p] as number) - (w.nav.nodeX[post] as number), (w.nav.nodeY[p] as number) - (w.nav.nodeY[post] as number)) > PATROL_SPAN_M) return 'A patrol stays within 80 km of its first waypoint.';
    }
  }
  return null;
}

/** Set (or clear, with mode FREE) a unit's standing posture. The post defaults to the road node it stands on or is heading for. */
export function setStand(w: World, u: number, mode: number, node = -1, r = SECTOR_DEFAULT_M, pts: number[] = []): void {
  if (mode === FREE) { w.standing.delete(u); return; }
  const here = (w.dest[u] as number) >= 0 ? (w.dest[u] as number) : (w.node[u] as number);
  const post = mode === PATROL ? (pts[0] as number) : node >= 0 ? node : here;
  w.standing.set(u, { mode, node: post, r: (SECTORS_M as readonly number[]).includes(r) ? r : SECTOR_DEFAULT_M, pts: mode === PATROL ? [...pts] : [], i: 1, out: 0, since: w.tick });
}

/** Send an idle road unit to a node by the fastest road route; false when none exists. */
function send(w: World, u: number, to: number): boolean {
  const nav = w.nav, n = w.node[u] as number; if (!nav || n < 0) return false;
  if (n === to) return true;
  const r = nav.route(n, to, w.blockedAll); if (!r) return false;
  w.dest[u] = to; w.routes[u] = r; w.leg[u] = 0; w.along[u] = 0; w.blocked[u] = 0; w.fellBack[u] = 0; return true;
}

/** Hostile contacts of a nation that are fresh and inside its held land: the ones a Defend unit may answer. */
function threats(w: World, owner: number): { x: number; y: number }[] {
  const book = w.contacts.get(owner); if (!book) return [];
  const out: { x: number; y: number }[] = [], practice = w.nations.size === 0;
  for (const c of [...book.values()].sort((a, b) => a.unit - b.unit)) {
    if (w.tick - c.t > THREAT_FRESH) continue;
    if (c.owner >= 0 ? (c.owner === owner || !(practice || atWar(w, owner, c.owner))) : false) continue;
    out.push({ x: c.x, y: c.y });
  }
  return out;
}

/** Every STAND_EVERY ticks: Hold units return to their post, Defend units answer and come back, Patrol units walk their loop. */
export function standTick(w: World): void {
  const nav = w.nav; if (!nav || !w.standing.size) return;
  const cache = new Map<number, { x: number; y: number }[]>();
  for (const u of [...w.standing.keys()].sort((a, b) => a - b)) {
    const st = w.standing.get(u) as Stand;
    if (u >= w.count || (w.str[u] as number) <= 0) { w.standing.delete(u); continue; }
    const n = w.node[u] as number;
    if (n < 0 || w.routes[u] || regrouping(w, u) || (w.carrier[u] as number) >= 0 || (w.busy[u] as number) > 0 || w.fellBack[u]) continue; // moving, aboard, loading, or fell back for supplies: the posture waits
    if (st.mode === HOLD) { if (n !== st.node) send(w, u, st.node); continue; }
    if (st.mode === PATROL) {
      const want = st.pts[st.i % st.pts.length] as number;
      if (n === want) {
        if (st.since < 0) st.since = w.tick;
        if (w.tick - st.since >= PATROL_PAUSE) { st.i = (st.i + 1) % st.pts.length; st.since = -1; send(w, u, st.pts[st.i] as number); }
      } else { st.since = -1; if (!send(w, u, want)) st.i = (st.i + 1) % st.pts.length; }
      continue;
    }
    // Defend: the nearest fresh hostile contact inside the sector draws the unit out, on roads inside land the nation holds
    const o = w.owner[u] as number;
    let list = cache.get(o); if (!list) { list = threats(w, o); cache.set(o, list); }
    const px = nav.nodeX[st.node] as number, py = nav.nodeY[st.node] as number;
    let best = -1, bd = Infinity;
    if ((w.str[u] as number) >= DEFEND_MIN_STR) for (let k = 0; k < list.length; k++) {
      const t = list[k] as { x: number; y: number }, d = Math.hypot(t.x - px, t.y - py);
      if (d <= st.r && d < bd) { bd = d; best = k; }
    }
    if (best >= 0) {
      const t = list[best] as { x: number; y: number }, to = nearestNode(nav, t.x, t.y);
      if (to !== n && Math.hypot((nav.nodeX[to] as number) - px, (nav.nodeY[to] as number) - py) <= st.r && ownLand(w, o, to) && send(w, u, to)) st.out = 1;
    } else if (n !== st.node) { send(w, u, st.node); } else st.out = 0;
  }
}
