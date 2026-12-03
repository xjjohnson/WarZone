// Intentions (design 16.4, chunk 6.6): what you want a unit to DO at a place, not just where to drive. An intention is compiled into the
// older primitives (moveTo, stand) so there is one code path for replay, Away mode and saves; Attack and Occupy also keep an order mark
// on the unit, which the card shows and which finishes when the unit arrives (Attack) or the place changes hands (Occupy).
import type { World } from './world.js';
import { atWar } from './nations.js';
import { standWhy, HOLD, DEFEND, PATROL, SECTOR_DEFAULT_M } from './standing.js';
import { isAir, isShip } from './nav.js';
import { immobile } from './world.js';
import { placeTier, placeRep, requiredOf, presenceOf } from './places.js';
import { contactsOf, IDENTIFIED, CLASSIFIED } from './sense.js';
import { stopRange } from './reach.js';
import { INDIRECT } from './arms.js';

export const MOVE = 1, ATTACK = 2, OCCUPY = 3, DEFEND_I = 4, GARRISON = 5, PATROL_I = 6, HOLD_I = 7, WITHDRAW = 8;
export const INTENT_NAMES = ['', 'Move', 'Attack', 'Occupy', 'Defend', 'Garrison', 'Patrol', 'Hold', 'Withdraw'] as const;
/** One line on what each intention does, shown on the Order sheet. */
export const INTENT_TIPS = [
  '',
  'Drive there by road and stand. It does not look for a fight.',
  'Drive until the target is in reach of your weapons, stop and fire. Guns stop far back, troops close in. Needs a war.',
  'Attack an enemy place, take it, then stay as its garrison. Needs a war.',
  'Hold a sector around a place of yours and meet enemies that come into it.',
  'Move into a place you hold and stay as its garrison.',
  'Drive a loop between 2 to 6 places or junctions you hold, for ever.',
  'Stay on this spot and dig in. If it is pushed off or sent away it drives back by itself.',
  'Fall back to a place you hold to refuel, rest and refit.',
] as const;
/** The order mark kept for Attack and Occupy: the intention, the target node and when it was given. */
export interface Mark { k: number; node: number; t: number; /** Attack on a contact: the contact's unit id. The unit keeps re-aiming at where the contact was last seen, and holds the fight until it is over. */ hunt?: number; /** Target order (artillery): fire at the contact from where the gun stands; never drive after it. */ aim?: number; /** Occupy only: who stays once it is taken (LEAVE_*). Absent means all. */ keep?: number }
/** Leave X behind (design 3.3): how much of an Occupy force stays as the garrison once the place changes hands. */
export const LEAVE_ALL = 0, LEAVE_HALF = 1, LEAVE_REQUIRED = 2, LEAVE_NONE = 3;
export const LEAVE_NAMES = ['All', 'Half', 'Required only', 'None'] as const;

export interface IntentCmd { type: 'intent'; /** Set on an order sent out of a unit's step queue; a plain order clears the queue behind it. */ step?: boolean; owner: number; units: number[]; intent: number; node: number; radius?: number; points?: number[]; share?: number; /** Attack a contact you can see (its unit id), even in the open or on your own land. */ hunt?: number }

/** Who owns the ground at a node: the place there if it has an owner, else the holder of its state, else -1. */
export function ownerAt(w: World, node: number): number {
  const p = w.places.get(node); if (p && p.owner >= 0) return p.owner;
  const nav = w.nav; if (!nav?.nodeState) return -1;
  const st = nav.nodeState[node] as number;
  for (const [n, set] of [...w.held].sort((a, b) => a[0] - b[0])) if (set.has(st)) return n;
  return -1;
}

/** Why an intention cannot be given, or null. */
export function intentWhy(w: World, c: IntentCmd): string | null {
  const nav = w.nav; if (!nav) return 'The road map is not loaded.';
  if (!c.units.length) return 'Pick a unit first.';
  if (c.intent < MOVE || c.intent > WITHDRAW) return 'Unknown order.';
  const need = c.intent === PATROL_I ? (c.points?.[0] ?? -1) : c.node;
  if (need < 0 || need >= nav.nodeX.length) return 'Pick a place or junction on the map.';
  for (const u of c.units) if (u < 0 || u >= w.count || w.owner[u] !== c.owner || (w.str[u] as number) <= 0) return 'That unit is not yours.';
  const k = w.kind[c.units[0] as number] as number, land = !isAir(k) && !isShip(k) && !immobile(k);
  const who = ownerAt(w, c.node);
  if (c.intent === ATTACK && c.hunt !== undefined) {
    // an enemy you can see, wherever it stands: your own ground is no bar. You may only name a contact your nation holds, and a named owner must be a nation at war with you.
    if (!land) return 'Only ground units attack and occupy.';
    const k2 = contactsOf(w, c.owner).get(c.hunt);
    if (!k2) return 'You no longer have that contact.';
    if (k2.level >= IDENTIFIED && k2.owner >= 0 && !atWar(w, c.owner, k2.owner)) return 'You are not at war with that nation. Declare war first (Hub, Nations).';
    return null;
  }
  if (c.intent === ATTACK || c.intent === OCCUPY) {
    if (!land) return 'Only ground units attack and occupy.';
    if (who === c.owner) return c.intent === OCCUPY ? 'That place is already yours: use Garrison.' : 'That is your own ground.';
    if (c.intent === OCCUPY && !w.places.get(c.node)) return 'Occupy needs a place (a town, city, base, port or airfield).';
    if (who < 0) return c.intent === OCCUPY ? 'Nobody holds that place: you can buy it, not occupy it.' : null;
    if (!atWar(w, c.owner, who)) return 'You are not at war with that nation. Declare war first (Hub, Nations).';
    return null;
  }
  if (c.intent === GARRISON || c.intent === WITHDRAW) {
    if (!land) return 'Only ground units garrison or withdraw to a place.';
    const p = w.places.get(c.node);
    if (!p || p.owner !== c.owner) return c.intent === GARRISON ? 'Garrison needs a place you hold.' : 'Withdraw to a place you hold.';
    return standWhy(w, c.owner, c.units[0] as number, HOLD, c.node, []);
  }
  if (c.intent === DEFEND_I) return standWhy(w, c.owner, c.units[0] as number, DEFEND, c.node, []);
  if (c.intent === HOLD_I) return standWhy(w, c.owner, c.units[0] as number, HOLD, c.node, []);
  if (c.intent === PATROL_I) return standWhy(w, c.owner, c.units[0] as number, PATROL, -1, c.points ?? []);
  return null;
}

/** Replace every `intent` command in a queue by the primitives that carry it out; a refused one is reported and dropped. */
export function intentExpand<T extends { type: string }>(w: World, queue: T[], refuse: (owner: number, text: string) => void): T[] {
  if (!queue.some((c) => c.type === 'intent')) return queue;
  const out: T[] = [];
  for (const q of queue) {
    if (q.type !== 'intent') { out.push(q); continue; }
    const c = q as unknown as IntentCmd, why = intentWhy(w, c);
    if (!c.step) for (const u of c.units) { w.steps.delete(u); w.escort.delete(u); }
    if (why) { refuse(c.owner, why); continue; }
    let units = [...c.units].sort((a, b) => a - b);
    if (c.intent === GARRISON && c.share === 1) units = units.slice(0, Math.max(1, Math.floor(units.length / 2)));
    for (const u of units) {
      const add = (x: object): void => { out.push(x as T); };
      if (c.intent === MOVE) add({ type: 'moveTo', unit: u, node: c.node });
      else if (c.intent === ATTACK || c.intent === OCCUPY) { add({ type: 'moveTo', unit: u, node: c.node }); add({ type: 'orderMark', unit: u, k: c.intent, node: c.node, keep: c.intent === OCCUPY ? c.share ?? LEAVE_REQUIRED : undefined, hunt: c.intent === ATTACK ? c.hunt : undefined }); }
      else if (c.intent === DEFEND_I) add({ type: 'stand', owner: c.owner, unit: u, mode: DEFEND, node: c.node, radius: c.radius ?? SECTOR_DEFAULT_M });
      else if (c.intent === PATROL_I) add({ type: 'stand', owner: c.owner, unit: u, mode: PATROL, points: c.points ?? [] });
      else add({ type: 'stand', owner: c.owner, unit: u, mode: HOLD, node: c.node }); // Garrison, Hold and Withdraw: stand at the post (the posture drives there)
    }
  }
  return out;
}

/** Why a gun cannot be given a Target order on contact `target` (null if it can). Artillery only; the contact must be your own, on the ground, and its owner, if known, at war with you. */
export function fireAtWhy(w: World, owner: number, u: number, target: number): string | null {
  if (u < 0 || u >= w.count || w.owner[u] !== owner || (w.str[u] as number) <= 0) return 'That unit is not yours.';
  if (!INDIRECT[w.kind[u] as number]) return 'Only artillery (mortars, howitzers, rocket launchers) takes a Target order.';
  const c = contactsOf(w, owner).get(target);
  if (!c) return 'You no longer have that contact.';
  if (c.level < CLASSIFIED) return 'Guns need a classified contact: get a spotter closer first.';
  if (isAir(c.kind) && c.level >= IDENTIFIED) return 'Guns cannot hit aircraft.';
  if (c.level >= IDENTIFIED && c.owner >= 0 && !atWar(w, owner, c.owner)) return 'You are not at war with that nation. Declare war first (Hub, Nations).';
  return null;
}

/** Every few ticks: an Attack ends when the unit arrives; an Occupy ends when the place changes hands, and then the units that were asked to stay garrison it (Leave X behind) while the rest are released where they stand. */
export function intentTick(w: World, setStand: (w: World, u: number, mode: number, node: number) => void, near: (x: number, y: number) => number): void {
  const taken = new Map<number, number[]>(), keepOf = new Map<number, number>(); // place -> arrived Occupy units, by unit id
  for (const [u, m] of [...w.intents].sort((a, b) => a[0] - b[0])) {
    if (u >= w.count || (w.str[u] as number) <= 0) { w.intents.delete(u); continue; }
    if (m.k === ATTACK) {
      if (m.hunt !== undefined && !m.aim && w.nav) {
        // chase: re-aim at where the contact was last seen once it has moved on (only what the nation's own sensors hold, never the unit itself)
        const c = contactsOf(w, w.owner[u] as number).get(m.hunt);
        if (c && w.tick - c.t <= 20 && Math.hypot(c.x - (w.nav.nodeX[m.node] as number), c.y - (w.nav.nodeY[m.node] as number)) > 3000) {
          const j = near(c.x, c.y);
          if (j !== m.node) { m.node = j; w.queue.push({ type: 'moveTo', unit: u, node: j }, { type: 'orderMark', unit: u, k: ATTACK, node: j, hunt: m.hunt }); }
        }
      }
      const pl = m.hunt === undefined ? w.places.get(m.node) : undefined, me = w.owner[u] as number;
      if (pl && w.nav) {
        // attack on a place: it ends when the place is no longer an enemy's (taken, bought, peace); the unit stops once the place is in reach and fires (placefire.ts)
        if (pl.owner < 0 || pl.owner === me || !atWar(w, me, pl.owner)) { w.intents.delete(u); continue; }
        const d = Math.hypot((w.x[u] as number) - (w.nav.nodeX[m.node] as number), (w.y[u] as number) - (w.nav.nodeY[m.node] as number));
        if (d <= stopRange(w.kind[u] as number) && (w.routes[u] || w.x[u] !== w.tx[u] || w.y[u] !== w.ty[u])) w.queue.push({ type: 'halt', unit: u });
        continue;
      }
      if (m.hunt !== undefined && INDIRECT[w.kind[u] as number]) {
        // a gun with a long reach stops once the contact it was sent at is in reach: it shells it from there while a spotter holds it
        const c = contactsOf(w, w.owner[u] as number).get(m.hunt);
        if (c && c.level >= CLASSIFIED && w.tick - c.t <= 20 && Math.hypot(c.x - (w.x[u] as number), c.y - (w.y[u] as number)) <= stopRange(w.kind[u] as number) && (w.routes[u] || w.x[u] !== w.tx[u] || w.y[u] !== w.ty[u])) w.queue.push({ type: 'halt', unit: u });
      }
      if (m.hunt !== undefined && !w.routes[u]) { const c = contactsOf(w, w.owner[u] as number).get(m.hunt); if (!c || w.tick - c.t > 600) { w.intents.delete(u); continue; } if (INDIRECT[w.kind[u] as number]) continue; }
      if (w.node[u] === m.node && !w.routes[u]) w.intents.delete(u);
      continue;
    }
    const p = w.places.get(m.node);
    if (p && p.owner === w.owner[u]) {
      w.intents.delete(u); keepOf.set(u, m.keep ?? LEAVE_ALL);
      if (w.node[u] === m.node) { const l = taken.get(m.node); if (l) l.push(u); else taken.set(m.node, [u]); }
    }
  }
  const nav = w.nav;
  for (const [node, units] of [...taken].sort((a, b) => a[0] - b[0])) {
    // the units were all given their choice on one order, but may differ; the first one's choice sets the place's rule
    const keep = (units[0] !== undefined ? keepOf.get(units[0]) : undefined) ?? LEAVE_ALL;
    let stay = units.length;
    if (keep === LEAVE_NONE) stay = 0;
    else if (keep === LEAVE_HALF) stay = Math.ceil(units.length / 2);
    else if (keep === LEAVE_REQUIRED && nav) {
      const owner = w.owner[units[0] as number] as number, need = requiredOf(placeTier(nav, node), placeRep(w, node, owner));
      let have = 0; stay = 0;
      for (const u of units) { if (have >= need) break; have += presenceOf(w.str[u] as number); stay++; }
    }
    for (let i = 0; i < units.length && i < stay; i++) { const u = units[i] as number; if (!standWhy(w, w.owner[u] as number, u, HOLD, node, [])) setStand(w, u, HOLD, node); }
  }
}
