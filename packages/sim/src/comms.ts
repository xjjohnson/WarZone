// Comms reach and emission posture (design 6.2 and 6.5, roadmap chunk 2.2b).
// What a unit sees reaches its nation's picture only through a link: an owned town or city, an HQ unit, a radio relay
// or an AWACS. A unit out of reach, jammed or keeping radio silence holds what it saw and reports it when it can.
import { KINDS, SAM, GROUND_RADAR, AWACS, DESTROYER, FIGHTER, MOBILE_RADAR, SURVEILLANCE } from './nav.js';
import type { World } from './world.js';
import type { Contact } from './sense.js';
import { fxOf } from './research.js';
import { spreadOf } from './spread.js';
import { workSenses } from './fieldworks.js';
import { READY_SIGNATURE } from './economy.js';
import { isOut, SENSORS, COMMS, BLIND_M } from './systems.js';
import { has, sightMul, sigMul, JAMMER, RELAY_KIT, DECOY_EMITTER, MODULE_JAM_M, MODULE_RELAY_M, DECOY_EMIT_M } from './modules.js';

export const HQ = 19, RELAY = 20, EW = 21;
/** Emission posture per unit (design 6.2). */
export const SILENT = 0, NORMAL = 1, ACTIVE = 2;
export const POSTURES = ['Silent', 'Normal', 'Active'] as const;
/** Link reach in metres. */
export const HQ_LINK_M = 60000, RELAY_LINK_M = 40000, AWACS_LINK_M = 250000, PLACE_LINK_M = 30000;
/** An Active EW team cuts enemy links inside this radius. */
export const JAM_M = 25000;
/** Reports passed through an HQ or relay chain arrive this many ticks later (3 game minutes). */
export const RELAY_DELAY = 30;
/** A place keeps working as a link while its integrity is at least this. */
export const PLACE_LINK_INTEGRITY = 25;
/** Units with a radar: Silent turns it off (eyes only, EYE_M), Active runs it at full power (ACTIVE_RANGE times farther). */
export const RADAR = new Set<number>([SAM, GROUND_RADAR, AWACS, DESTROYER, FIGHTER, 31, MOBILE_RADAR, SURVEILLANCE]);
/** A mobile radar must stand still this long (15 game minutes) before its radar is on; it goes blind the moment it moves. */
export const DEPLOY_TICKS = 150;
/** Game ticks left before a mobile radar is deployed (0 when it is, -1 for any other unit). */
export const deployLeft = (w: World, i: number): number => (w.kind[i] === MOBILE_RADAR ? Math.max(0, DEPLOY_TICKS - (w.still[i] as number)) : -1);
export const EYE_M = 5000, ACTIVE_RANGE = 1.3;
/** How visible a unit is by posture: Silent hides, Active shows itself. */
export const SILENT_SIGNATURE = 0.7, ACTIVE_SIGNATURE = 1.25;
/** Fixed air defence sites are wired into the national net and report at once. */
export const WIRED = new Set<number>([SAM, GROUND_RADAR]);
/** Passive receivers find enemy emitters: a radar on Normal within its range, on Active within twice it, an Active jammer within twice its radius. */
export const RECEIVERS = new Set<number>([EW, AWACS]);

/** Link state of a unit, shown on its card. */
export const LINK_NOW = 0, LINK_RELAY = 1, LINK_CUT = 2, LINK_JAMMED = 3, LINK_SILENT = 4, LINK_DOWN = 5;
export const LINK_NAMES = ['Linked', 'Via HQ or relay', 'Cut off', 'Jammed', 'Radio silent', 'Radio knocked out'] as const;

export interface Pending { owner: number; at: number; c: Contact }

const live = (w: World, i: number): boolean => (w.str[i] as number) > 0 && (w.carrier[i] as number) < 0;

/** Sight radius after posture: a radar off on Silent sees only with eyes, on Active it reaches farther. */
export function sightOf(w: World, i: number): number {
  const k = w.kind[i] as number, s0 = (KINDS[k]?.sight ?? 0) * sightMul(w, i) * fxOf(w, w.owner[i] as number, 'sight') * (RADAR.has(k) ? fxOf(w, w.owner[i] as number, 'radar') : 1), s = isOut(w, i, SENSORS) ? Math.min(s0, BLIND_M) : s0;
  if (!RADAR.has(k)) return s * spreadOf(w, i).sight; // a bigger group spreads out and sees more (spread.ts)
  if (k === MOBILE_RADAR && deployLeft(w, i) > 0) return Math.min(s, EYE_M);
  const sc = k === AWACS || k === SURVEILLANCE ? Math.min(s, AIRBORNE_CAP_M) : s, sj = radarJammed(w, i) ? sc * JAM_RADAR_SHARE : sc;
  const e = w.emit[i] as number;
  return e === SILENT ? Math.min(sj, EYE_M) : e === ACTIVE ? sj * ACTIVE_RANGE : sj;
}
export const signatureOf = (w: World, i: number): number => (w.emit[i] === SILENT ? SILENT_SIGNATURE : w.emit[i] === ACTIVE ? ACTIVE_SIGNATURE : 1) * sigMul(w, i) * (READY_SIGNATURE[w.ready[i] as number] ?? 1);
/** An enemy jammer (EW team or jammer module on Active) within its radius cuts a radar's range to this share; closer targets still burn through. */
export const JAM_RADAR_SHARE = 0.5;
/** Research cannot stretch an airborne radar past this. */
export const AIRBORNE_CAP_M = 500000;
export function radarJammed(w: World, i: number): boolean {
  const ox = w.x[i] as number, oy = w.y[i] as number, owner = w.owner[i] as number;
  for (let j = 0; j < w.count; j++) if (w.owner[j] !== owner && jamming(w, j) && Math.hypot((w.x[j] as number) - ox, (w.y[j] as number) - oy) <= jamRadius(w, j)) return true;
  return false;
}
export const jamming = (w: World, i: number): boolean => (w.kind[i] === EW || has(w, i, JAMMER)) && w.emit[i] === ACTIVE && live(w, i);
/** Jamming radius: an EW team reaches farther than a jammer module. */
export const jamRadius = (w: World, i: number): number => (w.kind[i] === EW ? JAM_M : MODULE_JAM_M);
/** How far a passive receiver can hear this unit (0 when it does not emit). */
export function emitReach(w: World, i: number): number {
  if (!live(w, i) || w.emit[i] === SILENT) return 0;
  if (deployLeft(w, i) > 0) return 0; // a packed radar is not radiating
  if (RADAR.has(w.kind[i] as number)) return sightOf(w, i) * (w.emit[i] === ACTIVE ? 2 : 1);
  if (jamming(w, i)) return 2 * jamRadius(w, i);
  return w.emit[i] === ACTIVE && has(w, i, DECOY_EMITTER) ? DECOY_EMIT_M : 0;
}

/** Link sources of each nation as [x, y, radius, tier]; places on a grid since a held state has hundreds of them. */
interface Net { units: [number, number, number, number][]; cells: Map<number, [number, number][]> }
const CELL = PLACE_LINK_M, key = (cx: number, cy: number): number => cx * 100003 + cy;

/** Strategic command (structure 16, capital only) stretches every HQ and relay link of its nation by this factor. */
export const STRATCOM_LINK = 1.5;
function nets(w: World): Map<number, Net> {
  const m = new Map<number, Net>(), sc = new Set<number>();
  for (const p of w.places.values()) if (p.owner >= 0 && p.occ === 0 && (p.b?.[16] ?? 0) > 0 && p.integrity >= PLACE_LINK_INTEGRITY) sc.add(p.owner);
  const lk = (o: number, r: number): number => (sc.has(o) ? r * STRATCOM_LINK : r);
  const get = (o: number): Net => { let n = m.get(o); if (!n) { n = { units: [], cells: new Map() }; m.set(o, n); } return n; };
  for (let i = 0; i < w.count; i++) {
    if (!live(w, i)) continue;
    const k = w.kind[i] as number;
    if (k === HQ) get(w.owner[i] as number).units.push([w.x[i] as number, w.y[i] as number, lk(w.owner[i] as number, HQ_LINK_M), LINK_RELAY]);
    else if (k === RELAY) get(w.owner[i] as number).units.push([w.x[i] as number, w.y[i] as number, lk(w.owner[i] as number, RELAY_LINK_M), LINK_RELAY]);
    else if (k === AWACS) get(w.owner[i] as number).units.push([w.x[i] as number, w.y[i] as number, AWACS_LINK_M, LINK_NOW]);
    else if (has(w, i, RELAY_KIT)) get(w.owner[i] as number).units.push([w.x[i] as number, w.y[i] as number, lk(w.owner[i] as number, MODULE_RELAY_M), LINK_RELAY]);
  }
  for (const k of workSenses(w)) if (k.relay > 0) get(k.owner).units.push([k.x, k.y, k.relay, LINK_RELAY]);
  if (w.nav) for (const [node, p] of w.places) {
    if (p.owner < 0 || p.integrity < PLACE_LINK_INTEGRITY) continue;
    const x = w.nav.nodeX[node] as number, y = w.nav.nodeY[node] as number, cells = get(p.owner).cells, k = key(Math.floor(x / CELL), Math.floor(y / CELL));
    const l = cells.get(k); if (l) l.push([x, y]); else cells.set(k, [[x, y]]);
  }
  return m;
}

/**
 * Link state of every unit this sweep. A nation with no network at all (no place, HQ, relay or AWACS: a practice
 * range) reports directly, as before comms existed.
 */
export function linkStates(w: World): Uint8Array {
  const out = new Uint8Array(w.count), net = nets(w), jams: number[] = [];
  for (let i = 0; i < w.count; i++) if (jamming(w, i)) jams.push(i);
  for (let i = 0; i < w.count; i++) {
    const o = w.owner[i] as number, k = w.kind[i] as number, n = net.get(o);
    if (!n) { out[i] = LINK_NOW; continue; }
    if (isOut(w, i, COMMS)) { out[i] = LINK_DOWN; continue; }
    if (w.emit[i] === SILENT) { out[i] = LINK_SILENT; continue; }
    if (WIRED.has(k)) { out[i] = LINK_NOW; continue; }
    const x = w.x[i] as number, y = w.y[i] as number;
    if (jams.some((j) => w.owner[j] !== o && Math.hypot((w.x[j] as number) - x, (w.y[j] as number) - y) <= jamRadius(w, j))) { out[i] = LINK_JAMMED; continue; }
    let best = k === AWACS ? LINK_NOW : k === HQ || k === RELAY ? LINK_RELAY : LINK_CUT;
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let gx = -1; gx <= 1 && best !== LINK_NOW; gx++) for (let gy = -1; gy <= 1; gy++) {
      if ((n.cells.get(key(cx + gx, cy + gy)) ?? []).some((p) => Math.hypot(p[0] - x, p[1] - y) <= PLACE_LINK_M)) { best = LINK_NOW; break; }
    }
    for (const s of n.units) if (s[3] < best && Math.hypot(s[0] - x, s[1] - y) <= s[2]) best = s[3];
    out[i] = best;
  }
  return out;
}

/** A track needs two sightings at least a sweep (5 ticks) and at most 100 ticks (10 game minutes) apart; a move under 5 m counts as standing still. Velocity is kept to 0.01 m per tick so saves and hashes agree. */
export const TRACK_MIN_TICKS = 5, TRACK_MAX_TICKS = 100, TRACK_STILL_M = 5;
const r2 = (v: number): number => Math.round(v * 100) / 100;

/** Fold one sighting into a nation's picture. The sighting carries what the observer made out (category, kind, owner); the book shows as much as the best level reached. */
export function merge(book: Map<number, Contact>, s: Contact, CLASSIFIED: number, IDENTIFIED: number): void {
  const old = book.get(s.unit), lv = Math.max(s.level, old?.level ?? 0);
  const ids = { level: lv, cat: lv >= CLASSIFIED ? s.cat : -1, kind: lv >= IDENTIFIED ? s.kind : -1, owner: lv >= IDENTIFIED ? s.owner : -1 };
  if (!old) { book.set(s.unit, { unit: s.unit, x: s.x, y: s.y, t: s.t, ...(s.by !== undefined ? { by: s.by } : {}), ...ids }); return; }
  if (s.t >= old.t) {
    // a track: two sightings far enough apart (a sweep) and not too stale give a velocity, smoothed over the last few
    const dt = s.t - old.t, rough = (old.by === -2 || old.by === -4 || s.by === -2 || s.by === -4);
    if (rough) { delete old.vx; delete old.vy; old.n = 1; }
    else if (dt >= TRACK_MIN_TICKS && dt <= TRACK_MAX_TICKS) {
      const vx = (s.x - old.x) / dt, vy = (s.y - old.y) / dt, still = Math.hypot(s.x - old.x, s.y - old.y) < TRACK_STILL_M;
      old.vx = still ? 0 : old.vx === undefined ? r2(vx) : r2(0.5 * old.vx + 0.5 * vx); old.vy = still ? 0 : old.vy === undefined ? r2(vy) : r2(0.5 * old.vy + 0.5 * vy);
      old.n = Math.min(9, (old.n ?? 1) + 1);
    } else if (dt > TRACK_MAX_TICKS) { delete old.vx; delete old.vy; old.n = 1; }
    old.x = s.x; old.y = s.y; old.t = s.t; if (s.by !== undefined) old.by = s.by;
  }
  Object.assign(old, ids);
}

/** Hold a sighting in a cut-off unit's own picture until it can report (latest position, best level). */
export function hold(w: World, unit: number, s: Contact): void {
  let box = w.outbox.get(unit);
  if (!box) { box = new Map(); w.outbox.set(unit, box); }
  const old = box.get(s.unit);
  if (!old) { box.set(s.unit, { ...s }); return; }
  const lv = Math.max(old.level, s.level);
  if (s.t >= old.t) Object.assign(old, s, { level: lv }); else old.level = lv;
}
