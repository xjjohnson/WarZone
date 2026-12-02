import { KINDS, CATS, AIR_RADAR, AWACS, isAir } from './nav.js';
import type { World } from './world.js';
import { envAt } from './env.js';
import { STEALTH, stealthReach, awarenessTick } from './awareness.js';
import { placeSight, visionTick } from './vision.js';
import { countySight } from './counties.js';
import { sonarMul } from './modules.js';
import { linkStates, sightOf, signatureOf, emitReach, merge, hold, RECEIVERS, LINK_NOW, LINK_RELAY, RELAY_DELAY } from './comms.js';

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
    const lift = envAt(w, o).lift, sight = sightOf(w, o), reach = Math.ceil((sight * lift) / CELL), airOnly = AIR_RADAR.has(w.kind[o] as number) && w.kind[o] !== AWACS, movers = w.kind[o] === AWACS;
    for (let gx = -reach; gx <= reach; gx++) for (let gy = -reach; gy <= reach; gy++) for (const t of grid.get(key(cx + gx, cy + gy)) ?? []) {
      const to = w.owner[t] as number;
      if (to === owner || (w.str[t] as number) <= 0 || (w.carrier[t] as number) >= 0) continue; // units aboard a transport are hidden inside it
      const tk = KINDS[w.kind[t] as number];
      if (!tk || (airOnly && !isAir(w.kind[t] as number))) continue;
      // an AWACS also picks out moving vehicles and columns on the ground or sea (a third of its range), never ones standing still
      const gmti = movers && !isAir(w.kind[t] as number); if (gmti && !w.routes[t] && (w.dest[t] as number) < 0) continue;
      const tn0 = w.node[t] as number, hide = !w.routes[t] && tn0 >= 0 && w.nav?.rugged ? 1 - CANYON_HIDE * w.nav.rugged(tn0) : 1;
      // a stealth unit is found only by a detector close by (design 6.1a), whatever the observer's sight
      const stealth = STEALTH.has(w.kind[t] as number), sig = (w.routes[t] || isAir(w.kind[t] as number) ? 1 : STILL_SIGNATURE) * hide * signatureOf(w, t);
      const range = stealth ? Math.min(stealthReach(w.kind[o] as number, w.kind[t] as number) * sonarMul(w, o, t), sight * lift) : sight * sig * lift * (gmti ? 0.33 : 1), d = Math.hypot((w.x[t] as number) - ox, (w.y[t] as number) - oy);
      if (d > range) continue;
      // a sensor standing on a site with a horizon table cannot see over a ridge (design 6.3)
      if (w.nav?.los && w.nav.nodeElev && d > 1000) {
        const on = w.node[o] as number, tn = w.node[t] as number, air = isAir(w.kind[t] as number);
        // a flying target's height above the site is its altitude minus the site's ground; a ground target's is the difference of the two grounds
        if (on >= 0 && (air || tn >= 0) && Math.hypot(ox - (w.nav.nodeX[on] as number), oy - (w.nav.nodeY[on] as number)) < SITE_M &&
          !w.nav.los(on, (w.x[t] as number) - ox, (w.y[t] as number) - oy, (air ? (w.alt[t] as number) : (w.nav.nodeElev[tn] as number)) - (w.nav.nodeElev[on] as number))) continue;
      }
      const level = d <= 0.5 * range ? IDENTIFIED : d <= 0.8 * range ? CLASSIFIED : DETECTED;
      // a decoy passes for the real thing until a recon unit gets close; only then does Identified tell the truth
      const exposed = tk.decoy && level === IDENTIFIED && ok.cat === 'recon' && d <= 0.35 * range;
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
