// The single door between the AI and the world (design 12.8: the AI never reads ground truth). Everything an AI nation is
// allowed to know is gathered here: its own units and places, its own contact list, and what is public (who holds which
// state). The rest of the AI code takes a `Knowledge` and cannot reach the world; a test checks that.
import { KINDS, CATS } from '../nav.js';
import { unitCost } from '../production.js';
import { placeTier, placeRep, requiredOf } from '../places.js';
import { warKey, pairKey } from '../pairs.js';
import { PARADE_SEE_M, PARADE_BOOST, PARADE_TICKS } from '../parade.js';
import { perceive } from './perception.js';
import { alliesOf, type Diplo } from './diplomacy.js';
import type { World } from '../world.js';
import { TECHS, researchWhy, unlockedFor } from '../research.js';
import { isAir, isShip } from '../nav.js';
import { engagedNow } from '../rounds.js';
import { dockedAt } from '../harbour.js';
import type { OwnUnit } from './perception.js';

/** The parts of an own unit the air and sea layer needs: stocks, whether it is fighting, its sortie or its naval order (a nation knows its own forces). */
function ownExtras(w: World, i: number): Partial<OwnUnit> {
  const k = w.kind[i] as number, o: Partial<OwnUnit> = { fuel: w.fuel[i] as number, ammo: w.ammo[i] as number, engaged: engagedNow(w, i) };
  const s = isAir(k) ? w.air.get(i) : undefined; if (s) o.air = { st: s.st, m: s.m, tgt: s.tgt };
  if (isShip(k)) { o.naval = w.naval.get(i)?.m ?? 0; o.docked = dockedAt(w, i); }
  return o;
}
import type { Knowledge, Sighting, Tables, Own } from './perception.js';

/** What a place is worth to whoever takes it, by tier, in the same units as gain (a core city is a prize, a town almost nothing). */
// literal tiers (CORE 0, MID 1, SMALL 2, AIRFIELD 3, PORT 4, BASE 5): places.ts is part of an import cycle
export const WORTH: Record<number, number> = { 0: 30, 1: 10, 2: 2, 3: 6, 4: 6, 5: 12 };

let tables: Tables | null = null;
/** Price and speed tables, built once from the unit list. A decoy is priced like the thing it imitates. */
export function tablesOf(): Tables {
  if (tables) return tables;
  const value = KINDS.map((k, i) => (k.decoy ? unitCost(1) : unitCost(i)));
  const kmh: number[] = KINDS.map((k) => k.kmh);
  const real = KINDS.map((k, i) => ({ k, i })).filter((x) => !x.k.decoy);
  const catKmh = CATS.map((c) => { const l: number[] = real.filter((x) => x.k.cat === c).map((x) => x.k.kmh); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : 40; });
  const cat = CATS.map((c) => { const v = real.filter((x) => x.k.cat === c).map((x) => value[x.i] as number); return v.length ? ([Math.min(...v), Math.max(...v)] as [number, number]) : ([0, 0] as [number, number]); });
  const all = real.map((x) => value[x.i] as number).sort((a, b) => a - b);
  tables = { value, kmh, catKmh, cat, blip: [all[0] as number, all[Math.floor(all.length * 0.75)] as number] };
  return tables;
}

/** The shortest distance between two sets of points (Infinity when either is empty). Squared distances and a running best keep it cheap on thousands of places. */
function gapBetween(as: readonly { x: number; y: number }[], bs: readonly { x: number; y: number }[]): number {
  if (!as.length || !bs.length) return Infinity;
  // a box around the second set lets most of the first be skipped once a close pair is known
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const b of bs) { if (b.x < x0) x0 = b.x; if (b.x > x1) x1 = b.x; if (b.y < y0) y0 = b.y; if (b.y > y1) y1 = b.y; }
  let best = Infinity;
  for (const a of as) {
    const ex = a.x < x0 ? x0 - a.x : a.x > x1 ? a.x - x1 : 0, ey = a.y < y0 ? y0 - a.y : a.y > y1 ? a.y - y1 : 0;
    if (ex * ex + ey * ey >= best) continue;
    for (const b of bs) { const dx = a.x - b.x, dy = a.y - b.y, d = dx * dx + dy * dy; if (d < best) best = d; }
  }
  return Math.sqrt(best);
}

/** Each silo (up to 3) makes a nation look this much stronger to every other nation (deterrence). */
export const SILO_SHOW = 0.2;

/** The state under a point, from the public map (255 when unknown). */
const stateUnder = (w: World, x: number, y: number): number => w.nav?.stateAt?.(x, y) ?? 255;

/** What nation `me` knows of the world right now. Reads only its own units and places, its own contact list and the public holder list. */
export function knowledgeOf(w: World, me: number): Knowledge {
  const nav = w.nav, mine: [number, number][] = [];
  if (nav) for (const [n, p] of w.places) if (p.owner === me) mine.push([nav.nodeX[n] as number, nav.nodeY[n] as number]);
  let ownPower = 0;
  const t = tablesOf();
  for (let i = 0; i < w.count; i++) {
    if (w.owner[i] !== me || (w.str[i] as number) <= 0) continue;
    ownPower += (t.value[w.kind[i] as number] ?? 0) * Math.min(1, (w.str[i] as number) / 100);
    if (!mine.length) mine.push([w.x[i] as number, w.y[i] as number]);
  }
  const holder = new Map<number, number>();
  for (const [n, s] of w.held) for (const st of s) holder.set(st, n);
  // where other nations' land is, for guessing whose an unidentified intruder is: their places, else nodes of the states they hold (public map)
  let foreign: [number, number, number][] | null = null;
  const foreignPoints = (): [number, number, number][] => {
    if (foreign) return foreign;
    foreign = [];
    if (nav) {
      for (const [n, p] of w.places) if (p.owner !== me) foreign.push([nav.nodeX[n] as number, nav.nodeY[n] as number, p.owner]);
      if (!foreign.length && nav.nodeState) {
        const step = Math.max(1, Math.floor(nav.nodeX.length / 2000));
        for (let n = 0; n < nav.nodeX.length; n += step) { const h = holder.get(nav.nodeState[n] as number); if (h !== undefined && h !== me) foreign.push([nav.nodeX[n] as number, nav.nodeY[n] as number, h]); }
      }
    }
    return foreign;
  };
  const sightings: Sighting[] = [];
  for (const c of (w.contacts.get(me)?.values() ?? [])) {
    // the owner is known only once the contact is identified; otherwise it is guessed: the holder of the land under it, or, inside our own land, the nearest other nation
    let nation = c.owner;
    if (nation < 0) {
      const h = holder.get(stateUnder(w, c.x, c.y));
      if (h !== undefined && h !== me) nation = h;
      else { let best = Infinity; for (const [x, y, o] of foreignPoints()) { const d = Math.hypot(x - c.x, y - c.y); if (d < best) { best = d; nation = o; } } }
    }
    sightings.push({ x: c.x, y: c.y, age: w.tick - c.t, level: c.level, cat: c.cat, kind: c.kind, nation, id: c.unit });
  }
  // who holds what is public
  const places: Knowledge['places'] = [];
  if (nav) for (const [n, p] of [...w.places].sort((a, b) => a[0] - b[0])) { const worth = WORTH[placeTier(nav, n)] ?? 0; if (worth > 0) places.push({ node: n, x: nav.nodeX[n] as number, y: nav.nodeY[n] as number, owner: p.owner, worth, tier: placeTier(nav, n) }); }
  const nations = [...new Set([...holder.values(), ...places.map((p) => p.owner)])].sort((a, b) => a - b);
  const own: Own = { units: [], places: [], funds: w.funds.get(me) ?? 0, depots: w.depots.filter((d) => d[0] === me).map((d) => d[1]), techOptions: [], researching: (w.research.get(me)?.cur ?? -1) >= 0, taxRate: w.taxRate.get(me) ?? 1, broke: (w.broke.get(me) ?? 0) > 0 };
  for (let i = 0; i < w.count; i++) if (w.owner[i] === me && (w.str[i] as number) > 0 && (w.carrier[i] as number) < 0) own.units.push({ id: i, kind: w.kind[i] as number, x: w.x[i] as number, y: w.y[i] as number, node: w.node[i] as number, str: w.str[i] as number, moving: !!w.routes[i] || (w.dest[i] as number) >= 0 || w.x[i] !== w.tx[i] || w.y[i] !== w.ty[i], fallback: w.fallback[i] as number, ...ownExtras(w, i) });
  if (nav) for (const [n, p] of [...w.places].sort((a, b) => a[0] - b[0])) if (p.owner === me) own.places.push({ node: n, x: nav.nodeX[n] as number, y: nav.nodeY[n] as number, tier: placeTier(nav, n), levels: [...(p.b ?? [0, 0, 0, 0, 0, 0, 0])], building: !!p.bq, queued: Object.values(p.q ?? {}).reduce((a, q) => a + q.length, 0), integrity: p.integrity, unrest: p.un, need: requiredOf(placeTier(nav, n), placeRep(w, n, me)) });
  for (let i = 0; i < TECHS.length; i++) if (!researchWhy(w, me, i)) own.techOptions.push(i);
  own.unlocked = KINDS.map((_, i) => i).filter((i) => unlockedFor(w, me, i));
const diplo: Diplo = {
    treaties: [...w.treaties].sort((a, b) => a[0] - b[0]).map(([k, v]) => [Math.floor(k / 65536), k % 65536, v.kind, v.since] as [number, number, number, number]),
    wars: [...w.wars].sort((a, b) => a[0] - b[0]).map(([k, v]) => [Math.floor(k / 65536), k % 65536, v] as [number, number, number]),
    grudge: new Map(), breakers: new Map(w.breakers), step: new Map(), tick: w.tick,
    lastDeal: new Map(), gap: new Map(), ratio: new Map(), pull: new Map(), hegemon: -1, hollow: new Map(), embassy: new Set(), trust: new Map(),
  };
  { const tot = new Map<number, number>(); let all = 0; for (const a of places) if (a.owner >= 0) { tot.set(a.owner, (tot.get(a.owner) ?? 0) + a.worth); all += a.worth; } for (const [o, v] of [...tot].sort((x, y) => x[0] - y[0])) if (all > 0 && v / all > 0.4) diplo.hegemon = o; }
  const byOwner = new Map<number, { x: number; y: number }[]>();
  for (const a of places) { const l = byOwner.get(a.owner); if (l) l.push(a); else byOwner.set(a.owner, [a]); }
  for (const o of nations) {
    if (o === me) continue;
    const pr = w.ladder.get(pairKey(me, o)); diplo.grudge.set(o, pr?.grudge ?? 0); diplo.step.set(o, pr?.step ?? 0);
    const hl = w.hollow.get(pairKey(me, o)); if (hl !== undefined) diplo.hollow?.set(o, hl);
    const tr = w.trust.get(pairKey(me, o)); if (tr !== undefined) diplo.trust?.set(o, tr);
    const pu = w.aid.get(pairKey(o, me)); if (pu) diplo.pull?.set(o, pu);
    const d = w.deals.get(warKey(me, o)); if (d !== undefined) diplo.lastDeal.set(o, d);
    diplo.gap.set(o, gapBetween(byOwner.get(me) ?? [], byOwner.get(o) ?? []));
  }
  const show = new Map<number, number>();
  for (const pr of w.parades) {
    if (pr.owner === me || pr.until <= w.tick) continue;
    const nav = w.nav; if (!nav) continue;
    const px = nav.nodeX[pr.node] as number, py = nav.nodeY[pr.node] as number;
    let seenIt = false;
    for (let i = 0; i < w.count && !seenIt; i++) if (w.owner[i] === me && Math.hypot((w.x[i] as number) - px, (w.y[i] as number) - py) <= PARADE_SEE_M) seenIt = true;
    if (!seenIt) for (const c of w.contacts.get(me)?.values() ?? []) if (c.owner === pr.owner && Math.hypot(c.x - px, c.y - py) <= PARADE_SEE_M) { seenIt = true; break; }
    if (!seenIt) for (const pl of places) if (pl.owner === me && Math.hypot(pl.x - px, pl.y - py) <= 40000) { seenIt = true; break; }
    if (seenIt) show.set(pr.owner, 1 + PARADE_BOOST * ((pr.until - w.tick) / PARADE_TICKS));
  }
  // embassies and silos are public structures: every nation knows who keeps them
  const silos = new Map<number, number>();
  for (const p of w.places.values()) { if (p.owner < 0) continue; if ((p.b?.[18] ?? 0) > 0) diplo.embassy?.add(p.owner); const sl = p.b?.[20] ?? 0; if (sl > 0) silos.set(p.owner, (silos.get(p.owner) ?? 0) + sl); }
  for (const [o, n] of [...silos].sort((a, b) => a[0] - b[0])) show.set(o, (show.get(o) ?? 1) * (1 + SILO_SHOW * Math.min(3, n)));
  const k: Knowledge = { me, tick: w.tick, nations, mine, ownPower, sightings, tables: t, places, allyPower: new Map(), own, diplo, show };
  for (const o of nations) {
    if (o === me) continue;
    const p = perceive(k, o, 0.5);
    diplo.ratio.set(o, p.perceived > 0 ? ownPower / p.perceived : 10);
  }
  // allies: their strength as we read it adds to ours (halved) and to a target's allies' own (a discounted fear)
  for (const a of alliesOf(diplo, me)) k.ownPower += 0.5 * perceive(k, a, 0.5).perceived;
  for (const o of nations) { if (o === me) continue; let f = 0; for (const a of alliesOf(diplo, o)) if (a !== me) f += 0.6 * perceive(k, a, 0.5).perceived; if (f) k.allyPower.set(o, f / 100); }
  return k;
}
