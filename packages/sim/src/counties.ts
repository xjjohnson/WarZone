// Counties (design 16.7, Justin 2026-12-02): a layer between state and place. A county's control share is the population of
// the places in it that a nation holds over the population of all its places. Above 50 % the nation sees every
// non-stealth unit in it (as at home); from 25 to 50 % it sees blips. A county also averages its towns' own reputation
// views, and that average is what the locals report from when no single town is near. Counties are never bought or lost.
import { CATS, KINDS } from './nav.js';
import type { Nav } from './nav.js';
import type { World } from './world.js';
import type { Contact } from './sense.js';
import { DETECTED, IDENTIFIED } from './sense.js';
import { STEALTH, ROUGH_M } from './awareness.js';
import { placeTier, placeRep } from './places.js';

export const FULL_SHARE = 0.5, BLIP_SHARE = 0.25;
/** A place with no population on record (airfield, port, base) counts as this many people toward a county's total. */
export const SITE_WEIGHT = 1000;
const REFRESH_TICKS = 10;

interface Site { node: number; county: number; weight: number }
const sitesCache = new WeakMap<Nav, Map<number, Site[]>>();
/** Places of each county (county id to sites), from the pack's nodes. Built once per map. */
export function sitesOf(nav: Nav): Map<number, Site[]> {
  let m = sitesCache.get(nav); if (m) return m;
  m = new Map();
  if (nav.countyAt) for (let n = 0; n < nav.nodeX.length; n++) {
    if (placeTier(nav, n) < 0) continue;
    const c = nav.countyAt(nav.nodeX[n] as number, nav.nodeY[n] as number); if (!c) continue;
    const l = m.get(c) ?? []; l.push({ node: n, county: c, weight: Math.max(SITE_WEIGHT, nav.nodePop?.[n] ?? 0) }); m.set(c, l);
  }
  sitesCache.set(nav, m); return m;
}

export interface Share { total: number; held: Map<number, number> }
interface Table { tick: number; shares: Map<number, Share>; mood: Map<number, number | null> }
const tables = new WeakMap<World, Table>();

/** Control table, refreshed at most every REFRESH_TICKS ticks (ownership changes slowly). */
export function table(w: World): Table {
  const old = tables.get(w); if (old && w.tick - old.tick < REFRESH_TICKS && w.tick >= old.tick) return old;
  const shares = new Map<number, Share>();
  if (w.nav?.countyAt) for (const [c, sites] of [...sitesOf(w.nav)].sort((a, b) => a[0] - b[0])) {
    const s: Share = { total: 0, held: new Map() };
    for (const st of sites) { s.total += st.weight; const o = w.places.get(st.node)?.owner; if (o !== undefined && o >= 0) s.held.set(o, (s.held.get(o) ?? 0) + st.weight); }
    shares.set(c, s);
  }
  const t: Table = { tick: w.tick, shares, mood: new Map() }; tables.set(w, t); return t;
}
/** Share 0 to 1 of a county that a nation holds. */
export function controlShare(w: World, county: number, nation: number): number {
  const s = table(w).shares.get(county); return s && s.total > 0 ? (s.held.get(nation) ?? 0) / s.total : 0;
}
/** The nation holding the biggest share of a county (lowest id on a tie), and that share; owner -1 when nobody holds anything. */
export function topHolder(w: World, county: number): { owner: number; share: number } {
  const s = table(w).shares.get(county); let owner = -1, best = 0;
  if (s && s.total > 0) for (const [o, v] of [...s.held].sort((a, b) => a[0] - b[0])) if (v > best) { best = v; owner = o; }
  return { owner, share: s && s.total > 0 ? best / s.total : 0 };
}
/** How a county's share reads in words, and what it gives (shown on the map card). */
export function visionTier(share: number): 0 | 1 | 2 { return share > FULL_SHARE ? 2 : share >= BLIP_SHARE ? 1 : 0; }

/**
 * The county's mood toward a nation: the population-weighted average of its places' reputation of that nation, when at
 * least one town there has a view of its own (otherwise the state's value stands and this returns undefined).
 */
export function countyMood(w: World, county: number, nation: number): number | undefined {
  const t = table(w), key = county * 1024 + nation, hit = t.mood.get(key); if (hit !== undefined) return hit ?? undefined;
  const sites = w.nav ? sitesOf(w.nav).get(county) : undefined; let own = false, sum = 0, tot = 0;
  for (const st of sites ?? []) { const p = w.places.get(st.node); if (p?.rep?.[nation] !== undefined) own = true; sum += placeRep(w, st.node, nation) * st.weight; tot += st.weight; }
  const v = own && tot > 0 ? sum / tot : null; t.mood.set(key, v); return v ?? undefined;
}

/** What held counties show each nation: every non-stealth unit in a county it mostly holds, blips in one it partly holds. */
export function countySight(w: World, see: (owner: number, c: Contact) => void): void {
  const nav = w.nav; if (!nav?.countyAt) return;
  const tb = table(w); if (!tb.shares.size) return;
  for (let t = 0; t < w.count; t++) {
    if ((w.str[t] as number) <= 0 || (w.carrier[t] as number) >= 0 || STEALTH.has(w.kind[t] as number)) continue;
    const c = nav.countyAt(w.x[t] as number, w.y[t] as number), s = c ? tb.shares.get(c) : undefined; if (!s || s.total <= 0) continue;
    const to = w.owner[t] as number, kind = w.kind[t] as number, tk = KINDS[kind]; if (!tk) continue;
    for (const [o, v] of [...s.held].sort((a, b) => a[0] - b[0])) {
      if (o === to) continue;
      const tier = visionTier(v / s.total); if (!tier) continue;
      if (tier === 2) { const shown = tk.decoy ? 1 : kind; see(o, { unit: t, x: w.x[t] as number, y: w.y[t] as number, t: w.tick, level: IDENTIFIED, cat: CATS.indexOf((KINDS[shown] as { cat: (typeof CATS)[number] }).cat), kind: shown, owner: to, by: -1 }); }
      else see(o, { unit: t, x: Math.round((w.x[t] as number) / ROUGH_M) * ROUGH_M || 1, y: Math.round((w.y[t] as number) / ROUGH_M) * ROUGH_M || 1, t: w.tick, level: DETECTED, cat: -1, kind: -1, owner: -1, by: -4 });
    }
  }
}

/** For the snapshot: [county id, top holder, its share in percent, your share in percent, mood toward you or -1] for every county somebody holds. */
export function countyView(w: World, viewer: number): number[] {
  const out: number[] = [];
  for (const c of [...table(w).shares.keys()].sort((a, b) => a - b)) {
    const top = topHolder(w, c); if (top.owner < 0) continue;
    const mood = countyMood(w, c, viewer);
    out.push(c, top.owner, Math.round(top.share * 100), Math.round(controlShare(w, c, viewer) * 100), mood === undefined ? -1 : Math.round(mood));
  }
  return out;
}
