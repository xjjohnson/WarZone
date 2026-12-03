// The air war (build plan chunk 1). Armed aircraft use the attack numbers of their loadout: against Soft, Hard, Air and
// Naval targets (modules.ts LOADOUTS). Fighters hunt aircraft, bombers and strikers hit ground units, ships and places.
// Like artillery, a strike needs a spotter: the owner's contact list must hold a fresh sighting of the target. Anti-air
// sites in held places and helicopters' weak skins are the other counters (SAM fire is in combat.ts).
import { isAir, isShip, BOMBER, TRANSPORT_HELI, ATTACK_HELI, KINDS } from './nav.js';
import { contactsOf, CLASSIFIED } from './sense.js';
import { loadoutOf, LOADOUTS } from './modules.js';
import { isOut, WEAPONS } from './systems.js';
import { ammoAttack, AMMO_PER_SWEEP } from './supply.js';
import { emitReach, RADAR } from './comms.js';
import { POINT_DEFENCE, DECOY_EMITTER, has } from './modules.js';
import { alive, dugIn, DEF, ENGAGE_EVERY, MAX_REPORTS } from './combat.js';
import type { World } from './world.js';

/** Damage scale: strength lost per sweep (30 game seconds) per point of loadout attack, at full strength. */
export const AIR_K = 0.12;
/** Fighters engage aircraft this far from them; a strike needs the aircraft within STRIKE_M of its target. */
export const AIR_REACH_M = 40000, STRIKE_M = 4000;
/** A target seen only as a blip (not classified) takes this share of a strike: suppression, not a kill. */
export const BLIND_SHARE = 0.2;
/** Helicopters take this much more from every anti-air source. */
export const HELI_VULN = 1.5;
/** Anti-air site: strength an overflying aircraft loses per sweep per site, within SITE_AA_M of the place. */
export const SITE_AA_DAMAGE = 3, SITE_AA_M = 6000;
const AASITE = 11;
/** Anti-radar loadout (sensors design S5): reach, strength taken off per sweep, and how much SAM cover and point defence cut it. */
export const ARM_M = 40000, ARM_DAMAGE = 30, ARM_SAM_COVER = 0.5, ARM_SAM_M = 15000, ARM_POINT_DEFENCE = 0.4;
const SAM_KIND = 9;

/** Soft, Hard, Air, Naval: the class a target counts as when an aircraft picks its attack number. */
export function targetClass(kind: number): 0 | 1 | 2 | 3 {
  if (isAir(kind)) return 2;
  if (isShip(kind)) return 3;
  return KINDS[kind]?.cat === 'armour' ? 1 : 0;
}
/** Damage multiplier on a target that is an aircraft (helicopters are soft-skinned). */
export const airVuln = (kind: number): number => (kind === TRANSPORT_HELI || kind === ATTACK_HELI ? HELI_VULN : 1);

const armed = (kind: number): boolean => kind in LOADOUTS;

export function lose(w: World, u: number, by: number, reason: 'destroyed' | 'shot down'): void {
  const was = alive(w, u);
  w.str[u] = Math.max(0, (w.str[u] as number) - by);
  if (!isAir(w.kind[u] as number)) w.mor[u] = Math.max(0, (w.mor[u] as number) - by * 0.9);
  if (was && !alive(w, u)) {
    w.reports.push({ tick: w.tick, unit: u, owner: w.owner[u] as number, kind: w.kind[u] as number, x: Math.round(w.x[u] as number), y: Math.round(w.y[u] as number), reason, mods: { entrench: 1, frontage: 1, supply: 1 }, killed: 100, wounded: 0, prisoners: 0 });
    if (w.reports.length > MAX_REPORTS) w.reports.shift();
  }
}

/**
 * An anti-radar missile homes on whatever is radiating: the nearest enemy radar or decoy emitter that is switched on and
 * within ARM_M. Answers: switch the radar to Silent (or keep a mobile radar packed), put a decoy emitter beside it so the
 * strike picks the decoy first, keep a SAM battery within ARM_SAM_M (shoots half the missiles down) or fit point defence.
 */
function antiRadar(w: World, a: number, ax: number, ay: number, owner: number): void {
  let best = -1, bd = ARM_M;
  for (let u = 0; u < w.count; u++) {
    if (w.owner[u] === owner || !alive(w, u) || (w.carrier[u] as number) >= 0 || isAir(w.kind[u] as number) || emitReach(w, u) <= 0) continue;
    if (!RADAR.has(w.kind[u] as number) && !has(w, u, DECOY_EMITTER)) continue;
    const d = Math.hypot((w.x[u] as number) - ax, (w.y[u] as number) - ay);
    if (d < bd) { bd = d; best = u; }
  }
  if (best < 0) return;
  let cut = has(w, best, POINT_DEFENCE) ? ARM_POINT_DEFENCE : 1;
  for (let s = 0; s < w.count; s++) if (w.kind[s] === SAM_KIND && w.owner[s] === w.owner[best] && alive(w, s) && Math.hypot((w.x[s] as number) - (w.x[best] as number), (w.y[s] as number) - (w.y[best] as number)) <= ARM_SAM_M) { cut *= ARM_SAM_COVER; break; }
  lose(w, best, AIR_K * ARM_DAMAGE * cut * ((w.str[a] as number) / 100) * ammoAttack(w.ammo[a] as number), 'destroyed');
  w.ammo[a] = Math.max(0, (w.ammo[a] as number) - AMMO_PER_SWEEP * 2);
}

/** Run once per combat sweep. Aircraft based at an airfield (sortie.ts) fight in passes on their sorties instead. */
export function airWar(w: World): void {
  for (let a = 0; a < w.count; a++) {
    const ak = w.kind[a] as number;
    if (!armed(ak) || w.air.has(a) || !alive(w, a) || (w.alt[a] as number) <= 0 || (w.carrier[a] as number) >= 0 || isOut(w, a, WEAPONS)) continue;
    const lo = loadoutOf(w, a); if (!lo || (w.fitLeft[a] as number) > 0) continue;
    const ax = w.x[a] as number, ay = w.y[a] as number, owner = w.owner[a] as number;
    if (lo.name === 'Anti-radar') { antiRadar(w, a, ax, ay, owner); continue; }
    let best = -1, bestDmg = 0;
    for (const c of contactsOf(w, owner).values()) {
      const u = c.unit;
      if (!alive(w, u) || w.owner[u] === owner || w.tick - c.t > ENGAGE_EVERY + 1 || (w.carrier[u] as number) >= 0 || (isAir(w.kind[u] as number) && (w.alt[u] as number) <= 0)) continue;
      const k = w.kind[u] as number, cls = targetClass(k), atk = lo.atk[cls] as number; if (atk <= 0) continue;
      const d = Math.hypot((w.x[u] as number) - ax, (w.y[u] as number) - ay);
      if (d > (cls === 2 ? AIR_REACH_M : STRIKE_M)) continue;
      const blind = cls !== 2 && c.level < CLASSIFIED;
      const dmg = atk * (blind ? BLIND_SHARE : 1) / (cls === 2 ? 1 : (DEF[k] as number) * dugIn(w, u));
      if (dmg > bestDmg) { best = u; bestDmg = dmg; }
    }
    if (best >= 0) {
      const k = w.kind[best] as number, cls = targetClass(k);
      const dmg = AIR_K * bestDmg * ((w.str[a] as number) / 100) * ammoAttack(w.ammo[a] as number) * (cls === 2 ? airVuln(k) : 1);
      lose(w, best, dmg, cls === 2 ? 'shot down' : 'destroyed');
      w.ammo[a] = Math.max(0, (w.ammo[a] as number) - AMMO_PER_SWEEP * 2);
    }
    // a strike loadout over an enemy place wears down its integrity
    if (ak === BOMBER || lo.atk[0] + lo.atk[1] > 0) {
      const nav = w.nav; if (!nav) continue;
      for (const [node, p] of w.places) {
        if (p.owner === owner || p.integrity <= 0) continue;
        if (Math.hypot((nav.nodeX[node] as number) - ax, (nav.nodeY[node] as number) - ay) > STRIKE_M) continue;
        p.integrity = Math.max(0, p.integrity - Math.max(lo.atk[0], lo.atk[1]) * 0.03 * ((w.str[a] as number) / 100));
      }
    }
  }
  // anti-air sites in held places shoot at hostile aircraft overhead
  const nav = w.nav; if (!nav) return;
  for (const [node, p] of w.places) {
    const n = p.b?.[AASITE] ?? 0; if (n <= 0) continue;
    const px = nav.nodeX[node] as number, py = nav.nodeY[node] as number;
    for (let u = 0; u < w.count; u++) {
      if (!alive(w, u) || w.owner[u] === p.owner || !isAir(w.kind[u] as number) || (w.alt[u] as number) <= 0) continue;
      if (Math.hypot((w.x[u] as number) - px, (w.y[u] as number) - py) <= SITE_AA_M) lose(w, u, SITE_AA_DAMAGE * n * airVuln(w.kind[u] as number), 'shot down');
    }
  }
}
