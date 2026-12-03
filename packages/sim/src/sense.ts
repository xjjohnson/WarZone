import { KINDS, CATS, AIR_RADAR, AWACS, GROUND_RADAR, MOBILE_RADAR, SURVEILLANCE, RECON_DRONE, isAir } from './nav.js';
import type { World } from './world.js';
import { envAt } from './env.js';
import { STEALTH, SIZE, stealthReach, awarenessTick } from './awareness.js';
import { placeSight, visionTick } from './vision.js';
import { countySight } from './counties.js';
import { sonarMul } from './modules.js';
import { fxOf } from './research.js';
import { RADAR, linkStates, sightOf, signatureOf, emitReach, merge, hold, RECEIVERS, LINK_NOW, LINK_RELAY, RELAY_DELAY } from './comms.js';

/** Identification levels (design 6.1): a blip, a category, the exact type. */
export const DETECTED = 1, CLASSIFIED = 2, IDENTIFIED = 3;

/** What one nation knows about one enemy unit. The AI and the player's view use these, never the true state. */
export interface Contact {
  unit: number;
  x: number; y: number;
  /** Tick the unit was last seen. */
  t: number;
  /** Highest identification reached so far (identification persists, position goes stale). */
  level: number;
  /** Category index into CATS once Classified, else -1. */
  cat: number;
  /** Exact kind index once Identified, else -1. A decoy that was not exposed reports the kind it imitates. */
  kind: number;
  /** Owner, known only once Identified, else -1. */
  owner: number;
  /** Track (design: sensors S1): velocity in metres per tick from the last sightings, and how many sightings it rests on. Absent until two sightings 5 to 100 ticks apart. */
  vx?: number; vy?: number; n?: number;
  /** What made the last sighting: an observer's kind index (0 and up), -1 a held place's eyes or radar, -2 the locals (rough), -3 a passive receiver, -4 a county's vague blip (rough). */
  by?: number;
}

/**
 * How much each sensor family makes out, as the share of its range inside which it reaches each level (Justin, 2026-12-02:
 * a radar that sees out to 100 identifies at about 30, and upgrades grow both). Eyes: a category inside 80 percent, the exact
 * type inside 50. Recon units look harder: 90 and 70. Radar: 60 and 30 as a unit, and by post level 1 to 3: 50/20, 60/30, 70/40.
 * An airborne radar (AWACS) classifies inside 40 percent and identifies aircraft inside 15, never ground units.
 */
export interface Resolution { cls: number; id: number }
export const RES_EYES: Resolution = { cls: 0.8, id: 0.5 }, RES_RECON: Resolution = { cls: 0.9, id: 0.7 }, RES_AIRBORNE: Resolution = { cls: 0.4, id: 0.15 };
export const RES_RADAR: readonly Resolution[] = [{ cls: 0.5, id: 0.2 }, { cls: 0.5, id: 0.2 }, { cls: 0.6, id: 0.3 }, { cls: 0.7, id: 0.4 }];
/** A unit's own sensor family: radar kinds use the radar table (an AWACS its airborne one), recon units look harder, the rest see by eye. */
export function resolutionOf(kind: number): Resolution {
  if (kind === AWACS || kind === SURVEILLANCE) return RES_AIRBORNE;
  if (kind === RECON_DRONE) return RES_RECON;
  if (RADAR.has(kind)) return RES_RADAR[2] as Resolution;
  return KINDS[kind]?.cat === 'recon' ? RES_RECON : RES_EYES;
}
/** The level a target at distance d (within range) is made out at. */
/** Research can push a radar's shares up (the `resolve` bonus), never past these caps. */
export const RES_CAP: Resolution = { cls: 0.9, id: 0.6 };
export const scaleRes = (r: Resolution, m: number): Resolution => (m === 1 ? r : { cls: Math.min(RES_CAP.cls, r.cls * m), id: Math.min(RES_CAP.id, r.id * m) });
export const levelAt = (d: number, range: number, r: Resolution): number => (d <= r.id * range ? IDENTIFIED : d <= r.cls * range ? CLASSIFIED : DETECTED);
/** An AWACS picks out moving heavier ground units and ships (group size 3 or more in the awareness table, so not people on foot) at this share of its range. */
export const AWACS_MOVER_SHARE = 0.2, AWACS_MIN_SIZE = 3;
/** A ground radar also sees the surface, at this share of its range (the same as a radar post). */
export const SURFACE_SHARE_UNIT = 0.35;
/** A deployed mobile radar sees the surface at this share of its range (20 km of 50). */
export const SURFACE_SHARE_MOBILE = 0.4;

/** Sensing runs every SENSE_EVERY ticks (30 game seconds). */
export const SENSE_EVERY = 5;
/** Contacts older than this many ticks are forgotten (12 game hours). */
export const FORGET_TICKS = 7200;
/** A unit standing still shows less of itself (design 6.4). */
export const STILL_SIGNATURE = 0.6;
/** A unit counts as standing on a site (and uses its horizon table) within this many metres of the node. */
/** A unit standing still in the deepest canyon shows this much less of itself (design 6.4). */
export const CANYON_HIDE = 0.4;
export const SITE_M = 1500;

export function contactsOf(w: World, owner: number): Map<number, Contact> {
  let m = w.contacts.get(owner);
  if (!m) { m = new Map(); w.contacts.set(owner, m); }
  return m;
}

/** Update every nation's contact list from what its units can see this sweep. */
export function sense(w: World): void {
  const n = w.count;
  // bucket units on a grid as wide as the longest sight so each observer only looks at its own and the 8 neighbouring cells
  const CELL = 10000, grid = new Map<number, number[]>(), key = (cx: number, cy: number): number => cx * 100003 + cy;
  for (let t = 0; t < n; t++) {
    const k = key(Math.floor((w.x[t] as number) / CELL), Math.floor((w.y[t] as number) / CELL));
    const l = grid.get(k); if (l) l.push(t); else grid.set(k, [t]);
  }
  const link = linkStates(w); w.link = link;
  /** A sighting goes to the nation at once, after the relay delay, or into the observer's own picture until it can report. */
  const report = (o: number, s: Contact): void => {
    const owner = w.owner[o] as number, l = link[o] as number;
    if (l === LINK_NOW) merge(contactsOf(w, owner), s, CLASSIFIED, IDENTIFIED);
    else if (l === LINK_RELAY) w.pending.push({ owner, at: w.tick + RELAY_DELAY, c: s });
    else hold(w, o, s);
  };
  for (let o = 0; o < n; o++) {
    const ok = KINDS[w.kind[o] as number];
    if (!ok || ok.sight <= 0 || (w.str[o] as number) <= 0 || (w.carrier[o] as number) >= 0) continue;
    const ox = w.x[o] as number, oy = w.y[o] as number, owner = w.owner[o] as number;
    const cx = Math.floor(ox / CELL), cy = Math.floor(oy / CELL);
    const lift = envAt(w, o).lift, sight = sightOf(w, o), reach = Math.ceil((sight * lift) / CELL), airOnly = AIR_RADAR.has(w.kind[o] as number) && w.kind[o] !== AWACS && w.kind[o] !== SURVEILLANCE && w.kind[o] !== GROUND_RADAR, movers = w.kind[o] === AWACS || w.kind[o] === SURVEILLANCE, res = scaleRes(resolutionOf(w.kind[o] as number), RADAR.has(w.kind[o] as number) ? fxOf(w, owner, 'resolve') : 1), surface = w.kind[o] === GROUND_RADAR || w.kind[o] === MOBILE_RADAR;
    for (let gx = -reach; gx <= reach; gx++) for (let gy = -reach; gy <= reach; gy++) for (const t of grid.get(key(cx + gx, cy + gy)) ?? []) {
      const to = w.owner[t] as number;
      if (to === owner || (w.str[t] as number) <= 0 || (w.carrier[t] as number) >= 0) continue; // units aboard a transport are hidden inside it
      const tk = KINDS[w.kind[t] as number];
      if (!tk || (airOnly && !isAir(w.kind[t] as number))) continue;
      // an AWACS also picks out moving heavier vehicles, columns and ships (a fifth of its range), never people on foot or ones standing still
      const gmti = movers && !isAir(w.kind[t] as number); if (gmti && ((!w.routes[t] && (w.dest[t] as number) < 0 && w.tx[t] === w.x[t] && w.ty[t] === w.y[t]) || (SIZE[w.kind[t] as number] ?? 0) < AWACS_MIN_SIZE)) continue;
      const tn0 = w.node[t] as number, hide = !w.routes[t] && tn0 >= 0 && w.nav?.rugged ? 1 - CANYON_HIDE * w.nav.rugged(tn0) : 1;
      // a stealth unit is found only by a detector close by (design 6.1a), whatever the observer's sight
      const stealth = STEALTH.has(w.kind[t] as number), sig = (w.routes[t] || isAir(w.kind[t] as number) || w.x[t] !== w.tx[t] || w.y[t] !== w.ty[t] ? 1 : STILL_SIGNATURE) * hide * signatureOf(w, t);
      const range = stealth ? Math.min(stealthReach(w.kind[o] as number, w.kind[t] as number) * sonarMul(w, o, t), sight * lift) : sight * sig * lift * (gmti ? AWACS_MOVER_SHARE : surface && !isAir(w.kind[t] as number) ? (w.kind[o] === MOBILE_RADAR ? SURFACE_SHARE_MOBILE : SURFACE_SHARE_UNIT) : 1), d = Math.hypot((w.x[t] as number) - ox, (w.y[t] as number) - oy);
      if (d > range) continue;
      // a sensor standing on a site with a horizon table cannot see over a ridge (design 6.3)
      if (w.nav?.los && w.nav.nodeElev && d > 1000) {
        const on = w.node[o] as number, tn = w.node[t] as number, air = isAir(w.kind[t] as number);
        // a flying target's height above the site is its altitude minus the site's ground; a ground target's is the difference of the two grounds
        if (on >= 0 && (air || tn >= 0) && Math.hypot(ox - (w.nav.nodeX[on] as number), oy - (w.nav.nodeY[on] as number)) < SITE_M &&
          !w.nav.los(on, (w.x[t] as number) - ox, (w.y[t] as number) - oy, (air ? (w.alt[t] as number) : (w.nav.nodeElev[tn] as number)) - (w.nav.nodeElev[on] as number))) continue;
      }
      // an airborne radar never identifies what it sees on the ground; stealth is found only close, so by the old rule
      const level = stealth ? (d <= 0.5 * range ? IDENTIFIED : d <= 0.8 * range ? CLASSIFIED : DETECTED) : gmti ? Math.min(CLASSIFIED, levelAt(d, range, res)) : levelAt(d, range, res);
      // a decoy passes for the real thing until a recon unit gets close; only then does Identified tell the truth
      const exposed = tk.decoy && level === IDENTIFIED && (ok.cat === 'recon' || w.kind[o] === RECON_DRONE) && d <= 0.35 * range;
      const shownKind = tk.decoy && !exposed ? 1 : (w.kind[t] as number);
      const shownCat = CATS.indexOf((KINDS[shownKind] as { cat: (typeof CATS)[number] }).cat);
      report(o, { unit: t, x: w.x[t] as number, y: w.y[t] as number, t: w.tick, level, cat: shownCat, kind: shownKind, owner: to, by: w.kind[o] as number });
    }
  }
  // passive receivers (EW teams, AWACS) hear enemy radars and jammers, at any posture of their own (design 6.2)
  for (let o = 0; o < n; o++) {
    if (!RECEIVERS.has(w.kind[o] as number) || (w.str[o] as number) <= 0 || (w.carrier[o] as number) >= 0) continue;
    const owner = w.owner[o] as number, ox = w.x[o] as number, oy = w.y[o] as number;
    for (let t = 0; t < n; t++) {
      if (w.owner[t] === owner) continue;
      const r = emitReach(w, t);
      if (r <= 0 || Math.hypot((w.x[t] as number) - ox, (w.y[t] as number) - oy) > r) continue;
      const k = w.kind[t] as number;
      report(o, { unit: t, x: w.x[t] as number, y: w.y[t] as number, t: w.tick, level: CLASSIFIED, cat: CATS.indexOf((KINDS[k] as { cat: (typeof CATS)[number] }).cat), kind: k, owner: w.owner[t] as number, by: -3 });
    }
  }
  // relayed reports that have arrived, and units back in touch handing over what they held
  if (w.pending.length) {
    const due = w.pending.filter((p) => p.at <= w.tick);
    if (due.length) { w.pending = w.pending.filter((p) => p.at > w.tick); for (const p of due) merge(contactsOf(w, p.owner), p.c, CLASSIFIED, IDENTIFIED); }
  }
  for (const [u, box] of [...w.outbox]) {
    if ((w.str[u] as number) <= 0) { w.outbox.delete(u); continue; } // lost with the unit
    const l = link[u] as number;
    if (l !== LINK_NOW && l !== LINK_RELAY) continue;
    w.outbox.delete(u);
    for (const c of box.values()) report(u, c);
  }
  visionTick(w);
  placeSight(w, grid, CELL, key, (o, c) => merge(contactsOf(w, o), c, CLASSIFIED, IDENTIFIED));
  countySight(w, (o, c) => merge(contactsOf(w, o), c, CLASSIFIED, IDENTIFIED));
  awarenessTick(w);
  for (const book of w.contacts.values()) for (const [u, c] of book) if (w.tick - c.t > FORGET_TICKS) book.delete(u);
}
