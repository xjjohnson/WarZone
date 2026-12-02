// Held-place sight and radar posts (design 6.1a and 6.2, Justin 2026-12-02). A place you hold lifts the fog around it,
// farther for a bigger place, and a radar post there reaches much farther, in three levels. Range falls with damage and
// with the locals' ill will, stealth units stay hidden, and ridges still block the view. Radars are loud: an enemy
// receiver (EW team or AWACS) hears a post from as far as it sees.
import { KINDS, CATS, isAir } from './nav.js';
import type { World } from './world.js';
import type { Contact } from './sense.js';
import { STILL_SIGNATURE, CANYON_HIDE, RES_EYES, RES_RADAR, levelAt } from './sense.js';
import { STEALTH } from './awareness.js';
import { PLACE_LINK_INTEGRITY, RECEIVERS } from './comms.js';
import { placeTier, placeRep, type Place } from './places.js';
import { fxOf } from './research.js';
import { workSenses } from './fieldworks.js';

/** Eyes of a held place in metres, by tier: capital and Core city 25 km, city 15, town 6, airfield and port 8, base 12. */
export const BUBBLE_M: Record<number, number> = { 0: 25000, 1: 15000, 2: 6000, 3: 8000, 4: 8000, 5: 12000 } // place tiers as in places.ts (literals: the modules import each other);
/** Radar post level (structure 12) to range in metres: levels 1 to 3. */
export const RADAR_M = [0, 40000, 60000, 80000];
/** A radar post sees the ground and sea at this share of its range; air at the full range. Aircraft are seen by eyes at this share of the bubble. */
export const SURFACE_SHARE = 0.35, EYE_AIR_SHARE = 0.5;
/** Ill will of the locals shrinks the bubble from full at this reputation down to MIN_REP_SHARE at 0. */
export const REP_FULL = 50, MIN_REP_SHARE = 0.6;
const RADARPOST = 12;
/** A place you lost keeps showing you its surroundings for this long, fading to nothing (Justin: a few hours rather than vanishing). */
export const FADE_TICKS = 3 * 600;

export interface Eyes { node: number; owner: number; x: number; y: number; bubble: number; radar: number; /** Radar post level 1 to 3 (0 none), which sets how much it makes out. */ rl: number; why: string; /** Share of full range kept (0 to 1) and 1 for a field work. */ f: number; work: boolean }

/** Share of its range a place keeps given damage and the locals' mood (1 when whole and liked). */
export function placeFactor(w: World, node: number): { f: number; why: string } {
  const p = w.places.get(node); if (!p || p.integrity < PLACE_LINK_INTEGRITY) return { f: 0, why: 'In ruins: it sees nothing until it is rebuilt.' };
  const rep = placeRep(w, node, p.owner), r = rep >= REP_FULL ? 1 : MIN_REP_SHARE + (1 - MIN_REP_SHARE) * (rep / REP_FULL), g = 0.25 + 0.75 * (p.integrity / 100), o = p.occ > 0 ? 0.5 : 1;
  const bits: string[] = []; if (g < 1) bits.push(`damage ${Math.round(p.integrity)} % integrity`); if (r < 1) bits.push(`locals’ view ${Math.round(rep)}`); if (o < 1) bits.push('under occupation');
  return { f: g * r * o, why: bits.length ? `Shrunk by ${bits.join(', ')}.` : 'Whole and welcome: full range.' };
}
/** Radar range of a place in metres: its post level, research and damage (0 with no post). */
export const radarRange = (w: World, node: number): number => { const p = w.places.get(node), lv = Math.min(3, p?.b?.[RADARPOST] ?? 0); return p && lv > 0 ? RADAR_M[lv]! * fxOf(w, p.owner, 'radar') * placeFactor(w, node).f : 0; };

/** Each sweep: a place that changed hands starts a fade for its former owner. */
export function visionTick(w: World): void {
  for (const p of w.places.values()) {
    if (p.sn !== undefined && p.sn !== p.owner && p.sn >= 0) { (p.fd ??= {})[p.sn] = w.tick; }
    p.sn = p.owner;
    if (p.fd) { for (const k of Object.keys(p.fd)) if (w.tick - (p.fd[+k] as number) >= FADE_TICKS || +k === p.owner) delete p.fd[+k]; if (!Object.keys(p.fd).length) delete p.fd; }
  }
}
const sortedCache = new WeakMap<object, { n: number; keys: number[] }>();
/** The place nodes in ascending order, kept until the number of places changes (places are only ever added, never swapped for others). */
function sortedNodes(w: World): number[] {
  const c = sortedCache.get(w.places);
  if (c && c.n === w.places.size) return c.keys;
  const keys = [...w.places.keys()].sort((a, b) => a - b); sortedCache.set(w.places, { n: keys.length, keys }); return keys;
}
/** Every held place that sees something, in node order, plus lost places still fading for their old owner (eyes only). */
export function eyesOf(w: World): Eyes[] {
  const nav = w.nav, out: Eyes[] = []; if (!nav) return out;
  for (const node of sortedNodes(w)) {
    const p = w.places.get(node) as Place;
    if (p.fd) for (const k of Object.keys(p.fd).map(Number).sort((a, b) => a - b)) {
      const left = 1 - (w.tick - (p.fd[k] as number)) / FADE_TICKS, tier = placeTier(nav, node), b = (BUBBLE_M[tier] ?? 0) * left * fxOf(w, k, 'sight');
      if (left > 0 && b > 0) out.push({ node, owner: k, x: nav.nodeX[node] as number, y: nav.nodeY[node] as number, bubble: b, radar: 0, rl: 0, why: 'Lost: its view fades over three hours.', f: left, work: false });
    }
    if (p.owner < 0) continue;
    const tier = placeTier(nav, node), base = BUBBLE_M[tier] ?? 0, { f, why } = placeFactor(w, node);
    const bubble = base * f * fxOf(w, p.owner, 'sight'), radar = radarRange(w, node);
    if (bubble > 0 || radar > 0) out.push({ node, owner: p.owner, x: nav.nodeX[node] as number, y: nav.nodeY[node] as number, bubble, radar, rl: Math.min(3, p.b?.[RADARPOST] ?? 0), why, f, work: false });
  }
  for (const k of workSenses(w)) if (k.eyes > 0 || k.radar > 0) out.push({ node: k.node, owner: k.owner, x: k.x, y: k.y, bubble: k.eyes, radar: k.radar, rl: k.radar > 0 ? 1 : 0, why: 'A field work: fragile, and a radar site can be heard.', f: 1, work: true });
  return out;
}

/** What a place sees this sweep goes straight to its nation (a place is a link). `grid` buckets units by CELL metres. */
export function placeSight(w: World, grid: Map<number, number[]>, CELL: number, key: (cx: number, cy: number) => number, see: (owner: number, c: Contact) => void): void {
  for (const e of eyesOf(w)) {
    const reach = Math.ceil(Math.max(e.bubble, e.radar) / CELL), cx = Math.floor(e.x / CELL), cy = Math.floor(e.y / CELL);
    for (let gx = -reach; gx <= reach; gx++) for (let gy = -reach; gy <= reach; gy++) for (const t of grid.get(key(cx + gx, cy + gy)) ?? []) {
      const to = w.owner[t] as number, kt = w.kind[t] as number;
      if (to === e.owner || (w.str[t] as number) <= 0 || (w.carrier[t] as number) >= 0 || STEALTH.has(kt)) continue;
      const tk = KINDS[kt]; if (!tk) continue;
      const air = isAir(kt), tn = w.node[t] as number, hide = !w.routes[t] && tn >= 0 && w.nav?.rugged ? 1 - CANYON_HIDE * w.nav.rugged(tn) : 1;
      const sig = (w.routes[t] || air ? 1 : STILL_SIGNATURE) * hide;
      const d = Math.hypot((w.x[t] as number) - e.x, (w.y[t] as number) - e.y);
      // what the eyes of the place and its radar make out, each by its own rule; the better reading counts
      const re = e.bubble * (air ? EYE_AIR_SHARE : 1) * sig, rr = e.radar * (air ? 1 : SURFACE_SHARE) * sig;
      const level = Math.max(d <= re ? levelAt(d, re, RES_EYES) : 0, d <= rr ? levelAt(d, rr, RES_RADAR[Math.max(1, e.rl)] as never) : 0);
      if (!level) continue;
      if (w.nav?.los && w.nav.nodeElev && d > 1000 && !w.nav.los(e.node, (w.x[t] as number) - e.x, (w.y[t] as number) - e.y, (air ? (w.alt[t] as number) : tn >= 0 ? (w.nav.nodeElev[tn] as number) : 0) - (w.nav.nodeElev[e.node] as number))) continue;
      const shownKind = tk.decoy ? 1 : kt, shownCat = CATS.indexOf((KINDS[shownKind] as { cat: (typeof CATS)[number] }).cat);
      see(e.owner, { unit: t, x: w.x[t] as number, y: w.y[t] as number, t: w.tick, level, cat: shownCat, kind: shownKind, owner: to, by: -1 });
    }
  }
}

/** Radar posts of other nations that a receiver of `viewer` hears: [node, owner, reach in metres]. */
export function heardPosts(w: World, viewer: number): number[] {
  const rec: number[] = [];
  for (let i = 0; i < w.count; i++) if (w.owner[i] === viewer && RECEIVERS.has(w.kind[i] as number) && (w.str[i] as number) > 0 && (w.carrier[i] as number) < 0) rec.push(i);
  const out: number[] = []; if (!rec.length) return out;
  for (const e of eyesOf(w)) {
    if (e.owner === viewer || e.radar <= 0) continue;
    if (rec.some((i) => Math.hypot((w.x[i] as number) - e.x, (w.y[i] as number) - e.y) <= e.radar)) out.push(e.node, e.owner, Math.round(e.radar));
  }
  return out;
}
