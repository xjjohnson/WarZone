// Base assault, the last stand (design 16.7, chunk 4B.7). When the map defenders of a place with a walled compound are gone and an
// enemy ground force holds it, the fight moves inside the walls. It runs in four phases (perimeter, outer ring, inner ring, command
// post), each 30 to 90 game minutes: longer the better the defence is against the attack. At each phase end the attacker breaks
// through if its strength still beats the defence at the point it attacked, otherwise it is thrown back; three failures end the assault.
// The defender's Emergency orders are the garrison posts (where the garrison stands) and committing the reserve.
import type { Place } from './places.js';
import type { World } from './world.js';
import { type Item, gateOf, sizeOf, hitArea, syncLayout, COMMAND_I, BARRACKS_I, RECRUIT_I } from './layout.js';
import { ATK } from './combat.js';

/** Garrison posts: the places inside the compound where the garrison can be stood. */
export const POSTS = ['Gate', 'Walls', 'Defences', 'Inner ring', 'Command post'] as const;
export const DEFAULT_POSTS = [40, 20, 20, 10, 10];
export const PHASES = ['Perimeter', 'Outer ring', 'Inner ring', 'Command post'] as const;
/** Structure indexes (production.ts, literals here because the modules import each other). */
const TOWER = 9, BUNKER = 10, MOTOR = 1, DEPOT = 13;
/** Phase length in game minutes at the extremes, ticks per minute, assaults a defender may repulse before the attackers withdraw, and the rest after that. */
export const PHASE_MIN = 30, PHASE_MAX = 90, TICKS_PER_MIN = 10, REPULSES = 3, REST_TICKS = 3600;
/** The reserve: money for each batch and the garrison points it adds. */
export const RESERVE_COST = 8, RESERVE_POINTS = 16;
/** Relocating the national capital costs this much (millions); an AI nation or an idle player gets one after a delay. */
export const RELOCATE_COST = 120, RELOCATE_AI_TICKS = 3600, RELOCATE_AUTO_TICKS = 3600;
/** Share of the treasury lost when a capital falls (the shock), and morale lost by that nation's units. */
export const SHOCK_FUNDS = 0.15, SHOCK_MORALE = 15;

/** `probe` counts ticks until the attacker may pick a different point of the perimeter (it re-tests the gate and the walls every 20 game minutes). */
export interface Assault { by: number; phase: number; left: number; len: number; front: number; fails: number; probe: number }
export const PROBE_TICKS = 200;

export const garrisonMax = (p: Place): number => 30 + 8 * (p.b?.[BARRACKS_I] ?? 0) + 6 * (p.b?.[RECRUIT_I] ?? 0) + (p.cmp === 2 ? 20 : 0) + (p.cap ? 12 : 0);
export const garrisonOf = (p: Place): number => p.gar ?? garrisonMax(p);
export const postsOf = (p: Place): number[] => p.post ?? DEFAULT_POSTS;
/** Garrison points standing at one post. */
export const garAt = (p: Place, post: number): number => (garrisonOf(p) * (postsOf(p)[post] ?? 0)) / 100;

/** The distance of an item from the gate in tiles (the gate is the middle of the bottom row). */
const gateDist = (p: Place, i: Item): number => { const [gx, gy] = gateOf(p); return Math.max(Math.abs(i.x + 1 - gx), Math.abs(i.y + 1 - gy)); };
const NEAR_GATE = 5;
/** What the compound's structures add to the defence at one post, scaled by their health. Placement matters: towers and bunkers near the gate defend the gate. */
export function structureAt(p: Place, post: number): number {
  let v = 0;
  for (const i of p.lay ?? []) {
    const h = Math.max(0, i.hp) / 100, near = gateDist(p, i) <= NEAR_GATE;
    if (post === 0 && (i.s === TOWER || i.s === BUNKER) && near) v += (i.s === TOWER ? 4 : 6) * h;
    else if (post === 1 && i.s === TOWER && !near) v += 4 * h;
    else if (post === 2 && i.s === BUNKER && !near) v += 6 * h;
    else if (post === 3 && (i.s === BARRACKS_I || i.s === MOTOR || i.s === DEPOT)) v += (i.s === BARRACKS_I ? 4 : 2) * (p.b?.[i.s] ?? 1) * h;
    else if (post === 4 && i.s === COMMAND_I) v += 5 * (p.b?.[COMMAND_I] ?? 1) * h;
  }
  return v;
}
export const defenceAt = (p: Place, post: number): number => garAt(p, post) + structureAt(p, post) + counterAt(p, post);
/** Attack power of a hostile force: strength left times attack stat. */
export function attackPower(w: World, units: readonly number[]): number {
  let a = 0; for (const i of units) a += ((w.str[i] as number) / 100) * (ATK[w.kind[i] as number] ?? 0) * 5; return a;
}
/** The post a phase attacks: the weaker of Gate and Walls at the perimeter, then the defences, the inner ring and the command post. */
export const frontOf = (p: Place, phase: number): number => (phase === 0 ? (defenceAt(p, 0) <= defenceAt(p, 1) ? 0 : 1) : phase + 1);
const phaseTicks = (a: number, d: number): number => TICKS_PER_MIN * Math.round(PHASE_MIN + (PHASE_MAX - PHASE_MIN) * (d / (a + d + 1e-9)));
/** Where on the grid the attack lands, for area damage. */
function frontSpot(p: Place, front: number): [number, number] {
  const n = sizeOf(p), [gx, gy] = gateOf(p);
  if (front === 0) return [gx, gy];
  if (front === 1) return [0, n >> 1];
  if (front === 2) return [n >> 2, (n * 2) / 3];
  if (front === 4) { const c = (p.lay ?? []).find((i) => i.s === COMMAND_I); if (c) return [c.x + 1, c.y + 1]; }
  return [n >> 1, n >> 1];
}
/** Computer nations post their garrison where the attack is: heavy on the front, light elsewhere. */
const aiPosts = (front: number): number[] => (front <= 1 ? [35, 35, 10, 10, 10] : [10, 10, 10, 10, 10].map((v, k) => (k === front ? 60 : v)));

/**
 * Take command (4B.8): the garrison becomes squads you move yourself. A squad is a number of garrison points standing at a post or
 * walking to another (10 game minutes per step of distance). Only squads that have arrived defend; the shares of `p.post` follow them,
 * so the rest of the assault reads the same numbers as with Emergency orders. A squad ordered to counter-attack pays 15 % of itself
 * for +35 % defence at its post until the phase ends. Switching on and off is instant: shares become squads and back.
 */
export interface Squad { n: number; at: number; to: number; left: number; ctr: number }
export const SQUAD_SIZE = 8, STEP_TICKS = 100, COUNTER_COST = 0.15, COUNTER_BONUS = 0.35;
/** Cut garrison points into squads by the posts' shares (each at most SQUAD_SIZE points, at least one per post that has a share). */
export function makeSquads(p: Place): Squad[] {
  const g = garrisonOf(p), shares = postsOf(p), out: Squad[] = [];
  shares.forEach((s, post) => { let pts = (g * s) / 100; while (pts > 0.01) { const n = Math.min(SQUAD_SIZE, pts); out.push({ n, at: post, to: -1, left: 0, ctr: 0 }); pts -= n; } });
  return out;
}
/** Squads follow the garrison's size (losses and the reserve share out evenly), and the shares follow the squads that have arrived. */
export function syncSquads(p: Place): void {
  const sq = p.sq; if (!sq) return;
  const g = garrisonOf(p), tot = sq.reduce((a, s) => a + s.n, 0);
  if (tot > 0 && Math.abs(tot - g) > 0.01) { const k = g / tot; for (const s of sq) s.n *= k; }
  else if (tot <= 0 && g > 0) sq.push({ n: g, at: 0, to: -1, left: 0, ctr: 0 });
  const out = POSTS.map(() => 0); for (const s of sq) if (s.to < 0) out[s.at] = (out[s.at] as number) + s.n;
  p.post = out.map((v) => (g > 0 ? (v * 100) / g : 0));
}
/** One sweep of squad movement. */
export function squadStep(p: Place, every: number): void {
  for (const s of p.sq ?? []) if (s.to >= 0) { s.left -= every; if (s.left <= 0) { s.at = s.to; s.to = -1; s.left = 0; } }
  syncSquads(p);
}
export function takeCommand(w: World, owner: number, node: number, on: boolean): boolean {
  const p = w.places.get(node); if (!p || p.owner !== owner || !p.cmp) return false;
  if (on && !p.sq) { p.sq = makeSquads(p); syncSquads(p); }
  else if (!on && p.sq) { const sh = POSTS.map(() => 0); for (const s of p.sq) sh[s.to >= 0 ? s.to : s.at] = (sh[s.to >= 0 ? s.to : s.at] as number) + s.n; p.post = normalisePosts(sh) ?? DEFAULT_POSTS; delete p.sq; }
  return true;
}
/** Send a squad to a post (it walks, then defends there), or order it to counter-attack where it stands. */
export function orderSquad(w: World, owner: number, node: number, i: number, to: number, counter: boolean): boolean {
  const p = w.places.get(node), s = p?.sq?.[i]; if (!p || !s || p.owner !== owner || !(to >= 0 && to < POSTS.length)) return false;
  if (counter) {
    if (s.to >= 0 || s.ctr || !p.as) return false;
    p.gar = Math.max(0, garrisonOf(p) - s.n * COUNTER_COST); s.ctr = 1; syncSquads(p); return true;
  }
  if (s.to >= 0 ? s.to === to : s.at === to) return false;
  const from = s.to >= 0 ? s.to : s.at; s.to = to; s.left = Math.abs(to - from) * STEP_TICKS; s.ctr = 0; syncSquads(p); return true;
}
/** Counter-attacking squads that have arrived add to the defence at their post. */
export const counterAt = (p: Place, post: number): number => (p.sq ?? []).reduce((a, s) => a + (s.ctr && s.to < 0 && s.at === post ? s.n * COUNTER_BONUS : 0), 0);

/** Posts must be five non-negative numbers; they are scaled to total 100. */
export function normalisePosts(shares: readonly number[]): number[] | null {
  if (shares.length !== POSTS.length || shares.some((v) => !Number.isFinite(v) || v < 0)) return null;
  const t = shares.reduce((a, b) => a + b, 0); if (t <= 0) return null;
  const out = shares.map((v) => Math.floor((v * 100) / t)); out[out.indexOf(Math.max(...out))]! += 100 - out.reduce((a, b) => a + b, 0);
  return out;
}
/** Set the garrison posts of one of your places (Emergency orders). */
export function setPosts(w: World, owner: number, node: number, shares: readonly number[]): boolean {
  const p = w.places.get(node), s = normalisePosts(shares);
  if (!p || p.owner !== owner || !p.cmp || !s || p.sq) return false; // under Take command the squads decide
  p.post = s; return true;
}
export function reserveWhy(w: World, owner: number, node: number): string | null {
  const p = w.places.get(node);
  if (!p || p.owner !== owner || !p.cmp) return 'Not one of your compounds.';
  if (!p.as) return 'The reserve is committed only while the compound is under assault.';
  if ((w.funds.get(owner) ?? 0) < RESERVE_COST) return `Committing the reserve costs $${RESERVE_COST}M.`;
  if (garrisonOf(p) >= 2 * garrisonMax(p)) return 'The garrison cannot take more men inside these walls.';
  return null;
}
/** Commit the reserve: money for men, added to the garrison now. */
export function commitReserve(w: World, owner: number, node: number): boolean {
  if (reserveWhy(w, owner, node)) return false;
  const p = w.places.get(node) as Place;
  w.funds.set(owner, (w.funds.get(owner) ?? 0) - RESERVE_COST); p.gar = garrisonOf(p) + RESERVE_POINTS; return true;
}

/**
 * One combat sweep (every `every` ticks) for a place with a compound. `host` are the hostile ground units within reach and `mine` the
 * count of the holder's own on the map. Returns true when the place changed hands.
 */
export function assaultStep(w: World, node: number, p: Place, host: readonly number[], mine: number, every: number): boolean {
  if (p.rest) p.rest = Math.max(0, p.rest - every);
  let a = p.as;
  if (!a) {
    if (host.length === 0 || mine > 0 || p.rest) return false;
    const by = w.owner[host[0] as number] as number, front = frontOf(p, 0), att = attackPower(w, host), d = defenceAt(p, front);
    a = p.as = { by, phase: 0, left: phaseTicks(att, d), len: phaseTicks(att, d), front, fails: 0, probe: PROBE_TICKS };
    p.occ = 1; p.empty = 0;
    if (w.nations.has(p.owner)) p.post = aiPosts(front);
    return false;
  }
  if (host.length === 0) { delete p.as; p.occ = 0; return false; } // the attackers left or died: the assault is over
  if (mine > 0) return false; // relief has arrived: the map fight decides first, the assault waits
  const scale = every / 5, att = attackPower(w, host);
  if (p.sq) squadStep(p, every);
  if (a.phase === 0) { a.probe -= every; if (a.probe <= 0) { a.front = frontOf(p, 0); a.probe = PROBE_TICKS; } } else a.front = a.phase + 1;
  const d = defenceAt(p, a.front);
  // attrition: the defence thins the attackers, the attack hurts the garrison at the front and shells the structures there
  const loss = d * 0.012 * scale;
  for (const i of host) w.str[i] = Math.max(0, (w.str[i] as number) - loss / host.length);
  p.gar = Math.max(0, garrisonOf(p) - att * 0.0008 * scale * ((postsOf(p)[a.front] ?? 0) / 20)); // the garrison at the front bears the attack
  const [sx, sy] = frontSpot(p, a.front); hitArea(p, sx, sy, 3, att * 0.15 * scale);
  p.integrity = Math.max(0, p.integrity - att * 0.01 * scale);
  a.left -= every;
  if (a.left > 0) return false;
  // the phase is over: through or thrown back
  const aNow = attackPower(w, host.filter((i) => (w.str[i] as number) > 0)), dNow = defenceAt(p, a.front);
  if (aNow > dNow) {
    a.phase++; a.fails = 0; a.probe = PROBE_TICKS; for (const s of p.sq ?? []) s.ctr = 0;
    if (a.phase >= PHASES.length) { capture(w, node, p, a.by); return true; }
    a.front = a.phase + 1; a.len = a.left = phaseTicks(aNow, defenceAt(p, a.front));
    if (w.nations.has(p.owner)) p.post = aiPosts(a.front);
  } else {
    a.fails++;
    if (a.fails >= REPULSES) { delete p.as; p.occ = 0; p.rest = REST_TICKS; for (const i of host) w.mor[i] = Math.max(0, (w.mor[i] as number) - 40); return false; }
    a.len = a.left = phaseTicks(aNow, dNow);
  }
  return false;
}

/** The base falls: structures lose a level, the queues are lost, and a capital falling is a shock but not the end. */
function capture(w: World, node: number, p: Place, by: number): void {
  const old = p.owner, wasCapital = p.cap === old + 1;
  p.owner = by; p.integrity *= 0.85; p.occ = 0; p.empty = 0; p.gar = 4; delete p.as; delete p.post; delete p.sq; delete p.bq; delete p.bqn; delete p.q;
  for (const i of p.lay ?? []) i.hp -= 40;
  const lay = p.lay ?? [], b = (p.b ??= []);
  for (const i of lay.filter((x) => x.hp <= 0)) { b[i.s] = Math.max(0, (b[i.s] ?? 0) - 1); lay.splice(lay.indexOf(i), 1); }
  for (let k = 0; k < b.length; k++) b[k] = Math.max(0, (b[k] ?? 0) - 1);
  syncLayout(p);
  void node;
  if (wasCapital) {
    delete p.cap; w.shock.set(old, w.tick);
    w.funds.set(old, (w.funds.get(old) ?? 0) * (1 - SHOCK_FUNDS));
    const r = w.research.get(old); if (r) r.got = 0;
    for (let i = 0; i < w.count; i++) if (w.owner[i] === old) w.mor[i] = Math.max(0, (w.mor[i] as number) - SHOCK_MORALE);
  }
}

export function relocateWhy(w: World, owner: number, node: number, tierCore: boolean): string | null {
  if (!w.shock.has(owner)) return 'You still have a national capital.';
  const p = w.places.get(node);
  if (!p || p.owner !== owner) return 'Not one of your places.';
  if (!tierCore || p.cmp !== 1) return 'The new capital must be one of your core cities with a compound.';
  if ((w.funds.get(owner) ?? 0) < RELOCATE_COST) return `Relocating the capital costs $${RELOCATE_COST}M.`;
  return null;
}
export function relocate(w: World, owner: number, node: number, free = false): void {
  const p = w.places.get(node) as Place;
  if (!free) w.funds.set(owner, (w.funds.get(owner) ?? 0) - RELOCATE_COST);
  p.cap = owner + 1; w.shock.delete(owner);
}

/** Once a game hour: the garrison fills back toward its size, or drains back down after a reserve. */
export function garrisonHour(p: Place): void {
  if (!p.as && p.sq) for (const s of p.sq) if (s.to >= 0) { s.at = s.to; s.to = -1; s.left = 0; } // out of battle every squad has long since arrived
  if (p.as || p.gar === undefined) { syncSquads(p); return; }
  const max = garrisonMax(p);
  p.gar = p.gar < max ? Math.min(max, p.gar + 1) : Math.max(max, p.gar - 1);
  if (p.gar === max) delete p.gar;
  syncSquads(p);
}

/** What the viewer sees of assaults on its own compounds. */
export interface AssaultView { /** 4B.8: 1 under Take command, and the squads as [points, at post, walking to post or -1, ticks left, counter-attacking 0/1]. */ cmd: number; squads: number[][]; node: number; by: number; phase: number; hours: number; front: number; att: number; def: number; gar: number; garMax: number; posts: number[]; fails: number }
export function assaultsView(w: World, me: number): AssaultView[] {
  const out: AssaultView[] = [];
  for (const [node, p] of [...w.places].sort((x, y) => x[0] - y[0])) {
    if (p.owner !== me || !p.as) continue;
    const host: number[] = [];
    for (let i = 0; i < w.count; i++) if ((w.str[i] as number) > 0 && w.owner[i] === p.as.by && Math.hypot((w.x[i] as number) - (w.nav?.nodeX[node] ?? 0), (w.y[i] as number) - (w.nav?.nodeY[node] ?? 0)) <= 2500 && ATK[w.kind[i] as number]) host.push(i);
    out.push({ cmd: p.sq ? 1 : 0, squads: (p.sq ?? []).map((s) => [Math.round(s.n * 10) / 10, s.at, s.to, s.left, s.ctr]), node, by: p.as.by, phase: p.as.phase, hours: (p.as.left / TICKS_PER_MIN) / 60, front: p.as.front, att: Math.round(attackPower(w, host) * 10) / 10, def: Math.round(defenceAt(p, p.as.front) * 10) / 10, gar: Math.round(garrisonOf(p) * 10) / 10, garMax: garrisonMax(p), posts: [...postsOf(p)], fails: p.as.fails });
  }
  return out;
}
