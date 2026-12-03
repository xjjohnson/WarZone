// Aircraft at airfields (air and naval plan, Justin 2026-12-03). Every jet has a home base: an airfield, a military base or a place
// with an Air base structure (helicopters and drones can use any place you hold). A sortie is: parked, take off, fly the mission, come
// back, land, refuel and rearm on the ground. A strike makes one pass over its target and returns; a patrol fights a few short passes
// and returns when its passes or its fuel run out (the Bingo line: enough to get home plus a margin). Refuelling, rearming and repair
// happen only at the home base, and a bombed runway slows or stops sorties. Altitude is one of three bands with their own trade-offs.
// Aircraft that have never stood on a base of yours (old saves, test spawns) stay free-flying until they land at one.
import type { World } from './world.js';
import { KINDS, AIR, isAir, isShip, groundNear, TRANSPORT_HELI, TRANSPORT_AIR, ATTACK_HELI, RECON_DRONE, MISSILE, BOMBER } from './nav.js';
import { placeTier, AIRFIELD, BASE, NEAR_M } from './places.js';
import { burnPerM, REFUEL_PER_MIN, REPAIR_PER_MIN, ammoAttack } from './supply.js';
import { loadoutOf, burnMul, atkMul, REARM_HOURS } from './modules.js';
import { contactsOf, CLASSIFIED, IDENTIFIED, type Contact } from './sense.js';
import { scoutView } from './scout.js';
import { engagedNow, battleDue, ROUND_TICKS } from './rounds.js';
import { DEF, dugIn, alive } from './combat.js';
import { lose, targetClass, airVuln, AIR_K, AIR_REACH_M, STRIKE_M, BLIND_SHARE } from './airwar.js';
import { atWar } from './nations.js';
import { hitArea, sizeOf, FOOT } from './layout.js';
import { ALERT } from './economy.js';

export const PARKED = 0, TAKEOFF = 1, OUT = 2, RETURN = 3, LANDING = 4;
export const SORTIE_STATES = ['Parked', 'Taking off', 'On mission', 'Returning', 'Landing'] as const;
/**
 * Missions: fly to a point and circle (Move), Patrol a circle, Strike a contact or a place, Return to base, Rebase to another base,
 * Close air support over a friendly unit (its attack joins that unit's battle rounds), Intercept one enemy aircraft (one pass), Escort a
 * friendly aircraft (follows it and fights the enemy aircraft that come at it).
 */
export const M_MOVE = 0, M_PATROL = 1, M_STRIKE = 2, M_RTB = 3, M_REBASE = 4, M_CAS = 5, M_INTERCEPT = 6, M_ESCORT = 7;
export const MISSION_NAMES = ['Fly', 'Patrol', 'Strike', 'Return to base', 'Rebase', 'Close air support', 'Intercept', 'Escort'] as const;
/** Close air support: the aircraft is on station within this distance of the unit it covers. */
export const CAS_M = 6000;
/** An aircraft with an escort beside it takes this share of the damage enemy aircraft deal it. */
export const ESCORT_CUT = 0.7;
/** An intercept loses its target when its side has not seen it for this long (fast movers: 6 game minutes). */
export const INTERCEPT_TRACK = 60;
/**
 * Aim at, for a strike on a place: the whole place (an even spread), air defence first (anti-air sites, the radar post and SAM and radar
 * units there, at 70 % power), the runway and hangars (Air base structure, aircraft parked there) or the harbour (Shipyard, docked ships).
 * Aiming needs the place identified by a scout, a drone, a radar post or an agent at the moment you give the order.
 */
export const AIM_WHOLE = 0, AIM_AIRDEF = 1, AIM_RUNWAY = 2, AIM_HARBOUR = 3;
export const AIM_NAMES = ['Whole place', 'Air defence first', 'Runway and hangars', 'Harbour'] as const;
export const AIM_TIPS = [
  'An even spread over the place: Integrity falls, structures near the middle and units there are hit.',
  'Goes for anti-air sites, the radar post and SAM and radar units first, at 70 % power. Opens the way for the next raid.',
  'Goes for the Air base structure and aircraft parked on the runway (Integrity takes the full hit: the runway shuts sooner).',
  'Goes for the Shipyard and ships docked in the harbour.',
] as const;
/** Structures each aim goes for (production.ts indices: 2 Air base, 3 Shipyard, 11 Anti-air site, 12 Radar post). */
export const AIM_STRUCT: Record<number, number[]> = { [AIM_AIRDEF]: [11, 12], [AIM_RUNWAY]: [2], [AIM_HARBOUR]: [3] };
/** Kinds an air-defence strike goes for among the units in the place: SAM battery, ground radar, mobile radar, mobile AA gun. */
const AIRDEF_KINDS = new Set([9, 14, 27, 26]);
/** Power of an aimed strike on its structures (air defence fights back: 70 %), the extra on the units it aims at, and the share left for the rest. */
export const AIM_POWER = [1, 0.7, 1, 1], AIM_UNIT = 2, AIM_REST = 0.5;
/** A place without a walled compound loses a level of the aimed structure when one pass deals this much structure damage. */
export const AIM_LEVEL_HP = 25;
export const LOW = 0, MEDIUM = 1, HIGH = 2;
export const BAND_NAMES = ['Low', 'Medium', 'High'] as const;
export const BAND_TIPS = [
  'Under the radar: long-range SAMs see you only inside 20 km, but shoulder-launched missiles and AA guns can hit you. Burns 30 % more fuel.',
  'The default: above shoulder-launched missiles and AA guns, in reach of SAM batteries.',
  'Fuel-efficient and safe from short-range anti-air, but every radar sees you from far off and bombs are less accurate (strike damage x0.8).',
] as const;
/** Fuel burned per km by band, and strike damage by band. */
export const BAND_BURN = [1.3, 1, 0.85], BAND_STRIKE = [1, 1, 0.8];
/** A SAM battery sees a Low flyer only inside this range (the radar horizon). */
export const SAM_LOW_M = 20000;

/** Ticks (6 s) to take off and to land: 10 game minutes each; a unit on Alert or Combat readiness scrambles in 5. */
export const TAKEOFF_TICKS = 100, LANDING_TICKS = 100, SCRAMBLE_TICKS = 50;
/** Air-to-air is fought in short passes, one every 5 game minutes, at most PASSES per sortie; a strike is a single pass. A pass deals PASS_SWEEPS sweeps' worth of fire. */
export const PASS_TICKS = 50, PASS_SWEEPS = 6;
export const PASSES: Record<number, number> = { 7: 3, 31: 3, 30: 2, 32: 2, 8: 1 };
/** Ammo a pass uses (percent of a full load). */
export const PASS_AMMO = 35;
/** Bingo: head home with enough fuel for the trip plus this share, plus a flat reserve in percent. */
export const BINGO_MARGIN = 0.1, BINGO_RESERVE = 3;
/** A patrol circle that is not given a radius. */
export const PATROL_R = 30000;
/** A strike loses track of a contact not seen for this long (1 game hour) and comes home without dropping. */
export const TRACK_TICKS = 600;
/** Base capacity: aircraft a base turns around at full speed. More can be based there (no caps); the crews then work at half speed. */
export const CAP_AIRFIELD = 4, CAP_BASE = 8, CAP_PAD = 2, CAP_AIRBASE = [0, 6, 12, 20] as const;
const AIRBASE_S = 2;
/** Runway: under this Integrity sorties run at half speed, under the second nothing takes off or lands (helicopters only need 5). */
export const RUNWAY_SLOW = 50, RUNWAY_SHUT = 20, PAD_SHUT = 5;
/** A crash-landing on a shut runway costs this much strength. */
export const ROUGH_LANDING = 25;
/** Strikes on a place: integrity and structure damage per point of attack power, the share each unit there takes, and the cut for aircraft in hardened shelters (Air base level 3). */
export const STRIKE_INTEGRITY = 0.25, STRIKE_STRUCTURE = 1.5, STRIKE_UNIT_SHARE = 0.5, SHELTER = 0.5;
/** Aircraft caught on the ground are soft targets: they take this many times a troop's share. */
export const PARKED_HIT = 6;
/** Strength an aircraft mends per game minute parked at its base (full speed crews). */
export const MEND_PER_MIN = 0.1;
export const MAX_SORTIE_LOG = 60;

export interface Sortie {
  /** Home base node, or -1 while it has none (it then looks for the nearest base on its way home). */
  home: number;
  st: number; /** Ticks left in take-off or landing. */ t: number;
  m: number; band: number;
  /** Mission point (patrol centre, strike aim, move point) and patrol radius. */
  x: number; y: number; r: number;
  /** Strike target: a unit id (a contact) or -1; a place node or -1. */
  tgt: number; node: number;
  /** Passes left on this sortie; the tick the next pass may come; last position (for fuel burn). */
  passes: number; next: number; lx: number; ly: number;
  /** Aim at for a strike on a place (AIM_*; older saves have none: the whole place). */
  aim?: number;
  /** Close air support: the tick it came on station (-1 while away). Escort: the tick it last saw its charge in the air (-1 not yet). */
  on?: number;
}
export interface SortieReport { tick: number; unit: number; owner: number; kind: number; m: number; text: string; dmg: number; lost: boolean }

/** Kinds that sortie from a base. Transports keep their airlift rules, and missiles are spent on arrival. */
export const sorties = (kind: number): boolean => isAir(kind) && kind !== MISSILE && kind !== TRANSPORT_HELI && kind !== TRANSPORT_AIR;
/** Helicopters and drones need no runway: any place you hold will do. */
export const padOk = (kind: number): boolean => kind === ATTACK_HELI || kind === TRANSPORT_HELI || kind === RECON_DRONE;

const px = (w: World, n: number): number => (w.nav ? (w.nav.nodeX[n] as number) : 0);
const py = (w: World, n: number): number => (w.nav ? (w.nav.nodeY[n] as number) : 0);

/** How many aircraft the place at `node` turns around at full speed for this kind; 0 if it is no base for it. */
export function capacityOf(w: World, node: number, kind: number): number {
  const p = w.places.get(node), nav = w.nav; if (!p || !nav) return 0;
  const tier = placeTier(nav, node), lvl = Math.min(3, p.b?.[AIRBASE_S] ?? 0);
  const c = (tier === AIRFIELD ? CAP_AIRFIELD : tier === BASE ? CAP_BASE : 0) + (CAP_AIRBASE[lvl] ?? 0);
  return c > 0 ? c : padOk(kind) ? CAP_PAD : 0;
}
/** Runway state of a base, 0 (shut) to 1, from the place's Integrity. */
export function runwayOf(w: World, node: number, kind: number): number {
  const p = w.places.get(node); if (!p) return 0;
  if (padOk(kind)) return p.integrity >= PAD_SHUT ? 1 : 0;
  return p.integrity < RUNWAY_SHUT ? 0 : p.integrity < RUNWAY_SLOW ? 0.5 : 1;
}
/** Is the place a usable base for this unit's owner and kind? */
export const baseOk = (w: World, owner: number, node: number, kind: number): boolean => w.places.get(node)?.owner === owner && capacityOf(w, node, kind) > 0;
/** Aircraft based at a node (any state). */
export const basedAt = (w: World, node: number): number[] => { const a: number[] = []; for (const [u, s] of w.air) if (s.home === node && alive(w, u)) a.push(u); return a.sort((p, q) => p - q); };
/** Turn-around speed at a base: halved when more aircraft are parked there than it has room for, and by a damaged runway. */
export function crewRate(w: World, node: number, kind: number): number {
  let parked = 0; for (const [u, s] of w.air) if (s.home === node && s.st === PARKED && alive(w, u)) parked++;
  return (parked > capacityOf(w, node, kind) ? 0.5 : 1) * Math.max(0.5, runwayOf(w, node, kind));
}

/** The nearest base of the owner's that takes this kind (open runway first), or -1. */
export function nearestBase(w: World, owner: number, kind: number, x: number, y: number, open = true, skip = -1): number {
  let best = -1, bd = Infinity;
  for (const [node] of [...w.places].sort((a, b) => a[0] - b[0])) {
    if (node === skip || !baseOk(w, owner, node, kind) || (open && runwayOf(w, node, kind) <= 0)) continue;
    const d = Math.hypot(px(w, node) - x, py(w, node) - y); if (d < bd) { bd = d; best = node; }
  }
  return best;
}

/** Altitude in metres above sea level for a band at a point (Low hugs the ground, helicopters stay under their ceiling). */
export function bandAlt(w: World, kind: number, band: number, x: number, y: number): number {
  const ceil = (AIR[kind] as { ceilingM: number }).ceilingM, ground = w.nav ? groundNear(w.nav, x, y) : 0;
  if (band === LOW) return Math.min(ceil, ground + 150);
  if (band === HIGH) return Math.min(ceil, 11000);
  return Math.min(ceil, Math.max(ground + 1000, (AIR[kind] as { hoverM: number }).hoverM < Infinity ? ground + 600 : 5000));
}
/** Is the aircraft flying Low (radar-horizon rules)? */
export const isLow = (w: World, u: number): boolean => w.air.get(u)?.band === LOW && (w.alt[u] as number) > 0;

/** Fuel (percent) needed to fly from here to its base, with the Bingo margin. */
export function bingoOf(w: World, u: number): number {
  const s = w.air.get(u); if (!s) return 0;
  const home = s.home >= 0 ? s.home : nearestBase(w, w.owner[u] as number, w.kind[u] as number, w.x[u] as number, w.y[u] as number);
  if (home < 0) return 0;
  const d = Math.hypot(px(w, home) - (w.x[u] as number), py(w, home) - (w.y[u] as number));
  return d * burnPerM(w.kind[u] as number, 0, 1) * burnMul(w, u) * (BAND_BURN[s.band] ?? 1) * (1 + BINGO_MARGIN) + BINGO_RESERVE;
}

function report(w: World, u: number, s: Sortie, text: string, dmg = 0, lost = false): void {
  w.sortieLog.push({ tick: w.tick, unit: u, owner: w.owner[u] as number, kind: w.kind[u] as number, m: s.m, text, dmg: Math.round(dmg), lost });
  if (w.sortieLog.length > MAX_SORTIE_LOG) w.sortieLog.shift();
}

/** Base an aircraft at a node (it stands parked there). */
export function adopt(w: World, u: number, node: number): Sortie {
  const s: Sortie = { home: node, st: PARKED, t: 0, m: M_RTB, band: MEDIUM, x: px(w, node), y: py(w, node), r: 0, tgt: -1, node: -1, passes: PASSES[w.kind[u] as number] ?? 0, next: 0, lx: px(w, node), ly: py(w, node) };
  w.air.set(u, s); park(w, u, s); return s;
}
function park(w: World, u: number, s: Sortie): void {
  const x = px(w, s.home), y = py(w, s.home);
  w.x[u] = w.tx[u] = x; w.y[u] = w.ty[u] = y; w.alt[u] = 0; w.node[u] = s.home; w.routes[u] = null; w.dest[u] = -1; s.lx = x; s.ly = y;
}

/** Why the order cannot be given now, or null. */
export function sortieWhy(w: World, u: number, m: number, target: { x?: number; y?: number; unit?: number; node?: number; aim?: number }): string | null {
  const s = w.air.get(u); if (!s) return 'This aircraft has no home base yet: land it at an airfield of yours first.';
  const k = w.kind[u] as number, owner = w.owner[u] as number;
  if (!alive(w, u)) return 'It is lost.';
  if ((w.fitLeft[u] as number) > 0) return 'It is rearming.';
  if (s.st === PARKED && m !== M_RTB && m !== M_REBASE && runwayOf(w, s.home, k) <= 0) return 'The runway is shut: the base is too badly damaged for take-offs.';
  if (m === M_STRIKE) {
    const lo = loadoutOf(w, u); if (!lo || lo.atk[0] + lo.atk[1] + lo.atk[3] <= 0) return 'Its loadout carries nothing for ground or sea targets: change the loadout.';
    if (target.unit !== undefined && target.unit >= 0) {
      const c = contactsOf(w, owner).get(target.unit); if (!c) return 'You no longer see that target.';
      if (c.owner >= 0 && !atWar(w, owner, c.owner)) return 'You are not at war with that nation.';
    } else if (target.node !== undefined && target.node >= 0) {
      const p = w.places.get(target.node); if (!p || p.owner < 0) return 'Nobody holds that place.';
      if (p.owner === owner) return 'That place is yours.';
      if (!atWar(w, owner, p.owner)) return 'You are not at war with its holder.';
      const aim = target.aim ?? AIM_WHOLE;
      if (aim !== AIM_WHOLE && (scoutView(w, owner).find((q) => q.node === target.node)?.level ?? 0) < IDENTIFIED) return 'To aim at part of a place, a scout, drone, radar post or agent must have it identified now. Strike the whole place, or scout it first.';
    } else return 'Pick a target you can see, or an enemy place.';
  }
  if (m === M_CAS) {
    const lo = loadoutOf(w, u); if (!lo || lo.atk[0] + lo.atk[1] <= 0) return 'Its loadout carries nothing for ground targets: change the loadout.';
    const f = target.unit ?? -1;
    if (f < 0 || f >= w.count || !alive(w, f) || w.owner[f] !== owner) return 'Close air support covers a unit of yours: pick one.';
    const fk = w.kind[f] as number; if (isAir(fk) || isShip(fk)) return 'Close air support covers ground units.';
  }
  if (m === M_INTERCEPT || m === M_ESCORT) { const lo = loadoutOf(w, u); if (!lo || lo.atk[2] <= 0) return 'Its loadout has no air-to-air weapons: change the loadout.'; }
  if (m === M_INTERCEPT) {
    const t = target.unit ?? -1, c = t >= 0 ? contactsOf(w, owner).get(t) : undefined;
    if (!c || !alive(w, t)) return 'Pick an enemy aircraft you can see.';
    if (!isAir(w.kind[t] as number) || (w.alt[t] as number) <= 0) return 'Intercept needs an enemy aircraft in the air.';
    if (c.owner >= 0 && !atWar(w, owner, c.owner)) return 'You are not at war with that nation.';
  }
  if (m === M_ESCORT) {
    const t = target.unit ?? -1;
    if (t === u) return 'It cannot escort itself.';
    if (t < 0 || t >= w.count || !alive(w, t) || w.owner[t] !== owner || !isAir(w.kind[t] as number)) return 'Escort needs an aircraft of yours to follow.';
  }
  if (m === M_PATROL) { const lo = loadoutOf(w, u); if (lo && lo.atk[2] <= 0) return 'Its loadout has no air-to-air weapons: it can fly there, but not fight.'; }
  if (m === M_REBASE && (target.node === undefined || !baseOk(w, owner, target.node, k))) return 'Rebase needs an airfield, base or Air base of yours.';
  return null;
}

/** Give a based aircraft its mission. Parked aircraft take off first (scramble faster on Alert); airborne ones turn at once. */
export function sortieOrder(w: World, u: number, m: number, o: { x?: number; y?: number; r?: number; unit?: number; node?: number; band?: number; aim?: number }): void {
  const s = w.air.get(u) as Sortie, k = w.kind[u] as number;
  if (o.band !== undefined && o.band >= LOW && o.band <= HIGH) s.band = o.band;
  s.m = m; s.tgt = o.unit ?? -1; s.node = o.node ?? -1; s.r = o.r ?? PATROL_R; s.on = -1;
  s.aim = m === M_STRIKE && s.node >= 0 && o.aim !== undefined && o.aim >= AIM_WHOLE && o.aim <= AIM_HARBOUR ? o.aim : AIM_WHOLE;
  if ((m === M_CAS || m === M_ESCORT) && s.tgt >= 0) { s.x = w.x[s.tgt] as number; s.y = w.y[s.tgt] as number; }
  else if (s.node >= 0 && w.nav) { s.x = px(w, s.node); s.y = py(w, s.node); } else if (s.tgt >= 0) { const c = contactsOf(w, w.owner[u] as number).get(s.tgt); s.x = c?.x ?? (w.x[u] as number); s.y = c?.y ?? (w.y[u] as number); } else { s.x = o.x ?? (w.x[u] as number); s.y = o.y ?? (w.y[u] as number); }
  // a plain flight that ends on a base of yours lands there: it is a rebase
  if (m === M_MOVE && w.nav) { const b = nearestBase(w, w.owner[u] as number, k, s.x, s.y, false); if (b >= 0 && b !== s.home && Math.hypot(px(w, b) - s.x, py(w, b) - s.y) <= 3000) { s.m = M_REBASE; s.node = b; } }
  if (s.st === PARKED || s.st === LANDING) {
    if (s.m === M_RTB) { if (s.st === LANDING) return; return; }
    if (s.st === PARKED && s.m === M_REBASE && s.node === s.home) return;
    s.st = TAKEOFF; s.t = (w.ready[u] as number) >= ALERT ? SCRAMBLE_TICKS : TAKEOFF_TICKS;
    if (runwayOf(w, s.home, k) < 1) s.t *= 2;
    return;
  }
  if (s.st === TAKEOFF) return; // goes when the take-off is done
  if (s.m === M_RTB) { goHome(w, u, s); return; }
  s.st = OUT; aim(w, u, s);
}
function aim(w: World, u: number, s: Sortie): void { w.tx[u] = s.x; w.ty[u] = s.y; w.alt[u] = bandAlt(w, w.kind[u] as number, s.band, s.x, s.y); w.node[u] = -1; }
function goHome(w: World, u: number, s: Sortie): void {
  const k = w.kind[u] as number, owner = w.owner[u] as number;
  if (s.home < 0 || !baseOk(w, owner, s.home, k)) s.home = nearestBase(w, owner, k, w.x[u] as number, w.y[u] as number, false);
  s.st = RETURN; s.m = M_RTB;
  if (s.home < 0) { w.tx[u] = w.x[u] as number; w.ty[u] = w.y[u] as number; return; }
  w.tx[u] = px(w, s.home); w.ty[u] = py(w, s.home); w.node[u] = -1;
  if ((w.alt[u] as number) <= 0) w.alt[u] = bandAlt(w, k, s.band, w.x[u] as number, w.y[u] as number);
}

/**
 * What an aircraft knows of contact u: its side's report, or its own sighting when it is out of comms reach and holding what it sees
 * (comms.ts `hold`): a pilot fights what his own radar shows even when he cannot pass it on. The fresher of the two.
 */
function seenBy(w: World, a: number, u: number): Contact | undefined {
  const c = contactsOf(w, w.owner[a] as number).get(u), o = w.outbox.get(a)?.get(u);
  return !o ? c : !c || o.t > c.t ? o : c;
}
/** Every contact an aircraft knows of (its side's list plus its own held sightings), each once. */
function pictureOf(w: World, a: number): Contact[] {
  const box = w.outbox.get(a), out: Contact[] = [];
  for (const c of contactsOf(w, w.owner[a] as number).values()) { const o = box?.get(c.unit); out.push(o && o.t > c.t ? o : c); }
  if (box) for (const o of box.values()) if (!contactsOf(w, w.owner[a] as number).has(o.unit)) out.push(o);
  return out;
}
const fresh = (w: World, a: number, u: number, ticks: number): { x: number; y: number; level: number } | null => {
  const c = seenBy(w, a, u); return c && w.tick - c.t <= ticks && alive(w, u) ? c : null;
};

/** Is aircraft t flown with an escort of its side close beside it (an Escort sortie on it, airborne, within air-to-air reach)? */
export function escorted(w: World, t: number): boolean {
  for (const [e, q] of w.air) {
    if (q.m !== M_ESCORT || q.st !== OUT || q.tgt !== t || !alive(w, e) || w.owner[e] !== w.owner[t]) continue;
    if (Math.hypot((w.x[e] as number) - (w.x[t] as number), (w.y[e] as number) - (w.y[t] as number)) <= AIR_REACH_M) return true;
  }
  return false;
}

/** One strike pass on a unit: the loadout's attack for that target class, as PASS_SWEEPS sweeps of fire at once. `share` scales a pass flown for part of a round (close air support that came late). */
function strikeUnit(w: World, a: number, t: number, level: number, share = 1): number {
  const lo = loadoutOf(w, a); if (!lo) return 0;
  const k = w.kind[t] as number, cls = targetClass(k), atk = lo.atk[cls] as number; if (atk <= 0) return 0;
  const s = w.air.get(a) as Sortie, blind = cls !== 2 && level < CLASSIFIED;
  const dmg = AIR_K * PASS_SWEEPS * atk * share * (blind ? BLIND_SHARE : 1) * ((w.str[a] as number) / 100) * ammoAttack(w.ammo[a] as number) * atkMul(w, a) * (BAND_STRIKE[s.band] ?? 1)
    / (cls === 2 ? 1 / airVuln(k) : (DEF[k] as number) * dugIn(w, t)) * (cls === 2 && escorted(w, t) ? ESCORT_CUT : 1);
  const before = w.str[t] as number; lose(w, t, dmg, cls === 2 ? 'shot down' : 'destroyed');
  w.ammo[a] = Math.max(0, (w.ammo[a] as number) - PASS_AMMO * share);
  return before - (w.str[t] as number);
}

/** The best enemy in the battle a close-support aircraft is covering: one in contact with its side's troops there, in reach of its loadout, the most damage for the shot. */
function casTarget(w: World, a: number, units: readonly number[]): { unit: number; level: number } | null {
  const lo = loadoutOf(w, a); if (!lo) return null;
  const owner = w.owner[a] as number, cs = contactsOf(w, owner); let best: { unit: number; level: number } | null = null, bv = 0;
  for (const t of units) {
    if (w.owner[t] === owner || !alive(w, t) || !engagedNow(w, t) || !atWar(w, owner, w.owner[t] as number)) continue;
    // the troops in contact are the spotters: they see what they are fighting, and the pilot is talked onto it (a fresher contact report may know it better)
    const c = cs.get(t), level = c && w.tick - c.t <= ROUND_TICKS ? Math.max(c.level, CLASSIFIED) : CLASSIFIED;
    const k = w.kind[t] as number, cls = targetClass(k); if (cls === 2) continue;
    const v = (lo.atk[cls] as number) / ((DEF[k] as number) * dugIn(w, t));
    if (v > bv) { bv = v; best = { unit: t, level }; }
  }
  return best;
}

/** The nearest enemy aircraft in the air that the escort's side sees within air-to-air reach of the aircraft it guards. */
function threatTo(w: World, e: number, t: number): number {
  const owner = w.owner[e] as number; let best = -1, bd = Infinity;
  for (const c of pictureOf(w, e)) {
    const u = c.unit;
    if (!alive(w, u) || w.owner[u] === owner || !isAir(w.kind[u] as number) || (w.alt[u] as number) <= 0 || w.tick - c.t > 10) continue;
    if (c.owner >= 0 && !atWar(w, owner, c.owner)) continue;
    if (Math.hypot(c.x - (w.x[t] as number), c.y - (w.y[t] as number)) > AIR_REACH_M) continue;
    const d = Math.hypot(c.x - (w.x[e] as number), c.y - (w.y[e] as number)); if (d > AIR_REACH_M || d >= bd) continue;
    bd = d; best = u;
  }
  return best;
}

/**
 * A strike on a place (an aircraft's pass, a ship's broadside): Integrity falls (taxes and production follow it), structures in a walled
 * compound are hit around the middle, and enemy units standing in the place take a share: troops in the open, aircraft parked on the
 * runway (hardened shelters at Air base level 3 halve that) and ships in its harbour. `power` is attack points times strength share.
 */
export function strikePlace(w: World, owner: number, node: number, power: number, aim = AIM_WHOLE, spread = 2, wrecked?: number[]): number {
  const p = w.places.get(node), nav = w.nav; if (!p || !nav || power <= 0) return 0;
  const aimed = AIM_STRUCT[aim], sp = AIM_POWER[aim] ?? 1;
  // an aimed run spends most of its weight on its targets: the town around them takes half (the runway aim hits the runway itself, so Integrity takes the lot)
  const before = p.integrity; p.integrity = Math.max(0, p.integrity - power * STRIKE_INTEGRITY * (aim === AIM_WHOLE || aim === AIM_RUNWAY ? 1 : AIM_REST));
  const gone: number[] = [];
  if (aimed) {
    const hp = power * STRIKE_STRUCTURE * sp;
    const it = p.cmp && p.lay?.length ? p.lay.filter((i) => aimed.includes(i.s)).sort((a, b) => a.s - b.s || a.y - b.y || a.x - b.x)[0] : undefined;
    if (it) { const f = FOOT[it.s] ?? [1, 1]; gone.push(...hitArea(p, it.x + (f[0] >> 1), it.y + (f[1] >> 1), spread, hp)); }
    else if (hp >= AIM_LEVEL_HP) { const s = aimed.find((q) => (p.b?.[q] ?? 0) > 0); if (s !== undefined && p.b) { p.b[s] = (p.b[s] as number) - 1; gone.push(s); } }
  } else if (p.cmp && p.lay?.length) { const n = sizeOf(p); gone.push(...hitArea(p, n >> 1, n >> 1, spread, power * STRIKE_STRUCTURE)); }
  if (wrecked) wrecked.push(...gone);
  const x = px(w, node), y = py(w, node), shelter = (p.b?.[AIRBASE_S] ?? 0) >= 3 ? SHELTER : 1;
  let hurt = 0;
  for (let u = 0; u < w.count; u++) {
    if (w.owner[u] === owner || !alive(w, u) || (w.carrier[u] as number) >= 0) continue;
    const k = w.kind[u] as number, d = Math.hypot((w.x[u] as number) - x, (w.y[u] as number) - y);
    let dmg = 0, f = 1;
    if (isAir(k)) { if ((w.alt[u] as number) <= 0 && d <= NEAR_M) { dmg = AIR_K * power * STRIKE_UNIT_SHARE * shelter * PARKED_HIT; f = aim === AIM_RUNWAY ? AIM_UNIT : aimed ? AIM_REST : 1; } }
    else if (isShip(k)) { if (d <= 22000 && w.x[u] === w.tx[u] && w.y[u] === w.ty[u] && !w.seaPath.has(u)) { dmg = AIR_K * power * STRIKE_UNIT_SHARE / (DEF[k] as number); f = aim === AIM_HARBOUR ? AIM_UNIT : aimed ? AIM_REST : 1; } }
    else if (d <= NEAR_M) { dmg = AIR_K * power * STRIKE_UNIT_SHARE / ((DEF[k] as number) * dugIn(w, u)); f = aim === AIM_AIRDEF && AIRDEF_KINDS.has(k) ? AIM_UNIT * sp : aimed ? AIM_REST : 1; }
    if (dmg > 0) { const b = w.str[u] as number; lose(w, u, dmg * f, 'destroyed'); hurt += b - (w.str[u] as number); }
  }
  return before - p.integrity + hurt;
}

/** One air-to-air pass on the best enemy aircraft in reach of a patrol. */
function airPass(w: World, a: number, s: Sortie): number {
  const lo = loadoutOf(w, a); if (!lo || lo.atk[2] <= 0) return 0;
  const owner = w.owner[a] as number; let best = -1, bd = Infinity;
  for (const c of pictureOf(w, a)) {
    const u = c.unit;
    if (!alive(w, u) || w.owner[u] === owner || !isAir(w.kind[u] as number) || (w.alt[u] as number) <= 0 || w.tick - c.t > 10) continue;
    if (c.owner >= 0 && !atWar(w, owner, c.owner)) continue;
    if (Math.hypot(c.x - s.x, c.y - s.y) > s.r + AIR_REACH_M) continue;
    const d = Math.hypot(c.x - (w.x[a] as number), c.y - (w.y[a] as number)); if (d > AIR_REACH_M || d >= bd) continue;
    bd = d; best = u;
  }
  if (best < 0) return -1;
  return strikeUnit(w, a, best, CLASSIFIED);
}

/** Every tick: take-offs, landings, missions, fuel, the Bingo line, and turn-around on the ground. */
export function airTick(w: World): void {
  // aircraft standing on a base of theirs are based there (new aircraft from an Air base, and aircraft from older saves once they land)
  for (let u = 0; u < w.count; u++) {
    const k = w.kind[u] as number;
    if (!sorties(k) || w.air.has(u) || !alive(w, u) || (w.alt[u] as number) > 0 || (w.carrier[u] as number) >= 0) continue;
    const n = w.node[u] as number;
    if (n >= 0 && baseOk(w, w.owner[u] as number, n, k)) { adopt(w, u, n); continue; }
    if (w.x[u] !== w.tx[u] || w.y[u] !== w.ty[u]) continue;
    const b = nearestBase(w, w.owner[u] as number, k, w.x[u] as number, w.y[u] as number, false);
    if (b >= 0 && Math.hypot(px(w, b) - (w.x[u] as number), py(w, b) - (w.y[u] as number)) <= 3000) adopt(w, u, b);
  }
  if (!w.air.size) return;
  const turn = w.tick % 10 === 0;
  for (const [u, s] of [...w.air].sort((a, b) => a[0] - b[0])) {
    if (u >= w.count || !alive(w, u) || w.owner[u] === undefined) { w.air.delete(u); continue; }
    const k = w.kind[u] as number, owner = w.owner[u] as number;
    if (s.home >= 0 && !baseOk(w, owner, s.home, k)) {
      // the base was lost or wrecked out of use: parked aircraft fly to the next base, or are lost with it
      const nb = nearestBase(w, owner, k, w.x[u] as number, w.y[u] as number, false, s.home);
      if (s.st === PARKED || s.st === TAKEOFF || s.st === LANDING) {
        if (nb < 0) { report(w, u, s, 'Lost on the ground with its base.', 0, true); lose(w, u, 200, 'destroyed'); w.air.delete(u); continue; }
        s.home = nb; s.st = RETURN; s.m = M_RTB; w.node[u] = -1; w.alt[u] = bandAlt(w, k, s.band, w.x[u] as number, w.y[u] as number); w.tx[u] = px(w, nb); w.ty[u] = py(w, nb);
      } else s.home = nb;
    }
    if (s.st === PARKED) {
      if (turn && s.home >= 0) {
        // refuel, rearm and repair on the ground (once a game minute), slower when the base is crowded or its runway damaged
        const r = crewRate(w, s.home, k);
        w.fuel[u] = Math.min(100, (w.fuel[u] as number) + REFUEL_PER_MIN * r); w.ammo[u] = Math.min(100, (w.ammo[u] as number) + (100 / ((REARM_HOURS[k] ?? 1) * 60)) * r); // a full reload takes the kind's rearm time
        w.parts[u] = Math.min(100, (w.parts[u] as number) + REPAIR_PER_MIN * r); w.sup[u] = Math.min(100, (w.sup[u] as number) + 1);
        if ((w.str[u] as number) < 100 && (w.places.get(s.home)?.integrity ?? 0) > 0) w.str[u] = Math.min(100, (w.str[u] as number) + MEND_PER_MIN * r);
      }
      continue;
    }
    if (s.st === TAKEOFF) {
      if (--s.t > 0) continue;
      s.passes = PASSES[k] ?? 0; s.next = w.tick;
      if (s.m === M_RTB) { s.st = PARKED; continue; }
      s.st = OUT; aim(w, u, s); s.lx = w.x[u] as number; s.ly = w.y[u] as number; continue;
    }
    if (s.st === LANDING) {
      if (--s.t > 0) continue;
      s.st = PARKED; park(w, u, s); s.passes = PASSES[k] ?? 0; continue;
    }
    // airborne: burn fuel for the distance flown, and a little while circling
    const moved = Math.hypot((w.x[u] as number) - s.lx, (w.y[u] as number) - s.ly), circling = moved === 0;
    const perM = burnPerM(k, 0, 1) * burnMul(w, u) * (BAND_BURN[s.band] ?? 1);
    w.fuel[u] = Math.max(0, (w.fuel[u] as number) - perM * (circling ? ((KINDS[k] as { kmh: number }).kmh / 3.6) * 6 * 0.5 : moved));
    s.lx = w.x[u] as number; s.ly = w.y[u] as number;
    if ((w.fuel[u] as number) <= 0) { report(w, u, s, 'Ran out of fuel and went down.', 0, true); lose(w, u, 200, 'destroyed'); w.air.delete(u); continue; }
    if (s.st === RETURN) {
      if (s.home < 0) { s.home = nearestBase(w, owner, k, w.x[u] as number, w.y[u] as number, false); if (s.home >= 0) goHome(w, u, s); continue; }
      if (w.x[u] !== w.tx[u] || w.y[u] !== w.ty[u]) continue;
      if (runwayOf(w, s.home, k) <= 0) {
        // the runway is shut: divert to another open base in reach, or come down hard here
        const nb = nearestBase(w, owner, k, w.x[u] as number, w.y[u] as number, true, s.home);
        if (nb >= 0 && Math.hypot(px(w, nb) - (w.x[u] as number), py(w, nb) - (w.y[u] as number)) * perM < (w.fuel[u] as number) - BINGO_RESERVE) { report(w, u, s, 'Diverted: its runway is shut.'); s.home = nb; goHome(w, u, s); continue; }
        lose(w, u, ROUGH_LANDING, 'destroyed'); report(w, u, s, 'Crash-landed on a wrecked runway.', 0, !alive(w, u)); if (!alive(w, u)) { w.air.delete(u); continue; }
      }
      s.st = LANDING; s.t = runwayOf(w, s.home, k) < 1 ? LANDING_TICKS * 2 : LANDING_TICKS; w.alt[u] = 0; continue;
    }
    // OUT on a mission
    if (s.m === M_REBASE) {
      if (s.node < 0 || !baseOk(w, owner, s.node, k)) { goHome(w, u, s); continue; }
      s.home = s.node; s.st = RETURN; w.tx[u] = px(w, s.home); w.ty[u] = py(w, s.home); continue;
    }
    if ((w.fuel[u] as number) <= bingoOf(w, u)) { report(w, u, s, 'Bingo fuel: heading home.'); goHome(w, u, s); continue; }
    if (s.m === M_STRIKE) {
      if (s.tgt >= 0) {
        const c = fresh(w, u, s.tgt, TRACK_TICKS);
        if (!c) { report(w, u, s, 'Lost track of the target: came home without dropping.'); goHome(w, u, s); continue; }
        s.x = c.x; s.y = c.y; w.tx[u] = c.x; w.ty[u] = c.y;
        if (Math.hypot(c.x - (w.x[u] as number), c.y - (w.y[u] as number)) <= STRIKE_M) {
          const d = strikeUnit(w, u, s.tgt, c.level);
          report(w, u, s, d > 0 ? `Strike pass on a ${KINDS[w.kind[s.tgt] as number]?.name ?? 'target'}: ${Math.round(d)} strength taken off${alive(w, s.tgt) ? '' : ', destroyed'}.` : 'Strike pass: no effect on that target.', d);
          goHome(w, u, s);
        }
        continue;
      }
      if (s.node >= 0) {
        const p = w.places.get(s.node);
        if (!p || p.owner === owner || p.owner < 0 || !atWar(w, owner, p.owner)) { report(w, u, s, 'The target is no longer an enemy place: came home.'); goHome(w, u, s); continue; }
        if (Math.hypot(s.x - (w.x[u] as number), s.y - (w.y[u] as number)) <= STRIKE_M) {
          const lo = loadoutOf(w, u), atk = lo ? Math.max(lo.atk[0], lo.atk[1]) : 0;
          const power = atk * ((w.str[u] as number) / 100) * ammoAttack(w.ammo[u] as number) * atkMul(w, u) * (BAND_STRIKE[s.band] ?? 1) * (k === BOMBER ? 1.5 : 1);
          const gone: number[] = [], aim = s.aim ?? AIM_WHOLE;
          const d = strikePlace(w, owner, s.node, power, aim, k === BOMBER ? 2 : 1, gone); w.ammo[u] = Math.max(0, (w.ammo[u] as number) - PASS_AMMO);
          report(w, u, s, `Bombing run on a place${aim ? ` (${AIM_NAMES[aim]})` : ''}: Integrity now ${Math.round(p.integrity)} %${gone.length ? `, ${gone.length === 1 ? 'a structure' : `${gone.length} structures`} knocked down a level` : ''}.`, d);
          goHome(w, u, s);
        }
        continue;
      }
      goHome(w, u, s); continue;
    }
    if (s.m === M_CAS) {
      const f = s.tgt;
      if (f < 0 || f >= w.count || !alive(w, f) || w.owner[f] !== owner) { report(w, u, s, 'The unit it was covering is gone: heading home.'); goHome(w, u, s); continue; }
      s.x = w.x[f] as number; s.y = w.y[f] as number; w.tx[u] = s.x; w.ty[u] = s.y;
      if (Math.hypot(s.x - (w.x[u] as number), s.y - (w.y[u] as number)) > CAS_M) { s.on = -1; continue; }
      if ((s.on ?? -1) < 0) s.on = w.tick;
      const b = engagedNow(w, f) ? w.battles.find((q) => q.units.includes(f)) : undefined;
      if (!b || !battleDue(w, b)) continue;
      // its attack joins the round: one pass on the best enemy in the fight, scaled by how much of the round it was overhead
      const share = Math.min(1, (w.tick - (s.on as number)) / ROUND_TICKS), t = share > 0 ? casTarget(w, u, b.units) : null;
      if (!t) continue;
      const d = strikeUnit(w, u, t.unit, t.level, share);
      report(w, u, s, `Close air support: ${Math.round(d)} strength off a ${KINDS[w.kind[t.unit] as number]?.name ?? 'target'} in the battle${alive(w, t.unit) ? '' : ', destroyed'}.`, d);
      if ((w.ammo[u] as number) <= 0) { report(w, u, s, 'Out of ammunition: heading home to rearm.'); goHome(w, u, s); }
      continue;
    }
    if (s.m === M_INTERCEPT) {
      const c = fresh(w, u, s.tgt, INTERCEPT_TRACK);
      if (!c || (w.alt[s.tgt] as number) <= 0) { report(w, u, s, 'Lost the aircraft it was sent after: heading home.'); goHome(w, u, s); continue; }
      s.x = c.x; s.y = c.y; w.tx[u] = c.x; w.ty[u] = c.y;
      if (Math.hypot(c.x - (w.x[u] as number), c.y - (w.y[u] as number)) <= AIR_REACH_M) {
        const d = strikeUnit(w, u, s.tgt, CLASSIFIED); s.passes = Math.max(0, s.passes - 1);
        report(w, u, s, `Intercept: ${Math.round(d)} strength off a ${KINDS[w.kind[s.tgt] as number]?.name ?? 'aircraft'}${alive(w, s.tgt) ? '' : ', shot down'}. Heading home.`, d);
        goHome(w, u, s);
      }
      continue;
    }
    if (s.m === M_ESCORT) {
      const t = s.tgt;
      if (t < 0 || t >= w.count || !alive(w, t) || w.owner[t] !== owner) { report(w, u, s, 'The aircraft it was escorting is gone: heading home.'); goHome(w, u, s); continue; }
      const ts = w.air.get(t);
      if ((w.alt[t] as number) > 0) s.on = w.tick;
      else if ((s.on ?? -1) >= 0 || !ts || ts.st === PARKED) { report(w, u, s, 'Escort done: its charge is on the ground. Heading home.'); goHome(w, u, s); continue; }
      s.x = w.x[t] as number; s.y = w.y[t] as number; w.tx[u] = s.x; w.ty[u] = s.y;
      if (s.passes > 0 && w.tick >= s.next && (w.alt[t] as number) > 0) {
        const foe = threatTo(w, u, t);
        if (foe >= 0) {
          const d = strikeUnit(w, u, foe, CLASSIFIED); s.passes--; s.next = w.tick + PASS_TICKS;
          report(w, u, s, `Escort pass: ${Math.round(d)} strength off an enemy ${KINDS[w.kind[foe] as number]?.name ?? 'aircraft'}${alive(w, foe) ? '' : ', shot down'}.`, d);
          if (s.passes <= 0 || (w.ammo[u] as number) <= 0) { report(w, u, s, 'Out of missiles: leaving the escort to rearm.'); goHome(w, u, s); }
        }
      }
      continue;
    }
    if (s.m === M_PATROL && s.passes > 0 && w.tick >= s.next && Math.hypot(s.x - (w.x[u] as number), s.y - (w.y[u] as number)) <= s.r + AIR_REACH_M) {
      const d = airPass(w, u, s);
      if (d >= 0) { s.passes--; s.next = w.tick + PASS_TICKS; report(w, u, s, `Air-to-air pass: ${Math.round(d)} strength taken off an enemy aircraft.`, d); if (s.passes <= 0 || (w.ammo[u] as number) <= 0) { report(w, u, s, 'Out of missiles: heading home to rearm.'); goHome(w, u, s); } }
    }
  }
}
