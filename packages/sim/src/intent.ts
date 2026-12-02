// Intentions (design 16.4, chunk 6.6): what you want a unit to DO at a place, not just where to drive. An intention is compiled into the
// older primitives (moveTo, stand) so there is one code path for replay, Away mode and saves; Attack and Occupy also keep an order mark
// on the unit, which the card shows and which finishes when the unit arrives (Attack) or the place changes hands (Occupy).
import type { World } from './world.js';
import { atWar } from './nations.js';
import { standWhy, HOLD, DEFEND, PATROL, SECTOR_DEFAULT_M } from './standing.js';
import { isAir, isShip } from './nav.js';
import { immobile } from './world.js';

export const MOVE = 1, ATTACK = 2, OCCUPY = 3, DEFEND_I = 4, GARRISON = 5, PATROL_I = 6, HOLD_I = 7, WITHDRAW = 8;
export const INTENT_NAMES = ['', 'Move', 'Attack', 'Occupy', 'Defend', 'Garrison', 'Patrol', 'Hold', 'Withdraw'] as const;
/** One line on what each intention does, shown on the Order sheet. */
export const INTENT_TIPS = [
  '',
  'Drive there by road and stand. It does not look for a fight.',
  'Advance on an enemy place or position and fight what is there. Needs a war.',
  'Attack an enemy place, take it, then stay as its garrison. Needs a war.',
  'Hold a sector around a place of yours and meet enemies that come into it.',
  'Move into a place you hold and stay as its garrison.',
  'Drive a loop between 2 to 6 places or junctions you hold, for ever.',
  'Stay on this spot and dig in. If it is pushed off or sent away it drives back by itself.',
  'Fall back to a place you hold to refuel, rest and refit.',
] as const;
/** The order mark kept for Attack and Occupy: the intention, the target node and when it was given. */
export interface Mark { k: number; node: number; t: number }

export interface IntentCmd { type: 'intent'; owner: number; units: number[]; intent: number; node: number; radius?: number; points?: number[]; share?: number }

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
    if (why) { refuse(c.owner, why); continue; }
    let units = [...c.units].sort((a, b) => a - b);
    if (c.intent === GARRISON && c.share === 1) units = units.slice(0, Math.max(1, Math.floor(units.length / 2)));
    for (const u of units) {
      const add = (x: object): void => { out.push(x as T); };
      if (c.intent === MOVE) add({ type: 'moveTo', unit: u, node: c.node });
      else if (c.intent === ATTACK || c.intent === OCCUPY) { add({ type: 'moveTo', unit: u, node: c.node }); add({ type: 'orderMark', unit: u, k: c.intent, node: c.node }); }
      else if (c.intent === DEFEND_I) add({ type: 'stand', owner: c.owner, unit: u, mode: DEFEND, node: c.node, radius: c.radius ?? SECTOR_DEFAULT_M });
      else if (c.intent === PATROL_I) add({ type: 'stand', owner: c.owner, unit: u, mode: PATROL, points: c.points ?? [] });
      else add({ type: 'stand', owner: c.owner, unit: u, mode: HOLD, node: c.node }); // Garrison, Hold and Withdraw: stand at the post (the posture drives there)
    }
  }
  return out;
}

/** Every few ticks: an Attack ends when the unit arrives; an Occupy ends when the place changes hands, and then the unit garrisons it. */
export function intentTick(w: World, setStand: (w: World, u: number, mode: number, node: number) => void): void {
  for (const [u, m] of [...w.intents].sort((a, b) => a[0] - b[0])) {
    if (u >= w.count || (w.str[u] as number) <= 0) { w.intents.delete(u); continue; }
    if (m.k === ATTACK) { if (w.node[u] === m.node && !w.routes[u]) w.intents.delete(u); continue; }
    const p = w.places.get(m.node);
    if (p && p.owner === w.owner[u]) { w.intents.delete(u); if (w.node[u] === m.node && !standWhy(w, w.owner[u] as number, u, HOLD, m.node, [])) setStand(w, u, HOLD, m.node); }
  }
}
