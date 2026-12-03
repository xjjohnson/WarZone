// The Then step queue (design: interface round two, Orders tab). A unit can hold a short list of later orders; each goes out as soon as the
// one before it is over (the unit has no route, no Attack or Occupy mark and no standing post other than a Hold on arrival). Steps are plain
// intentions, so every rule that refuses an intention (war, held ground, kind of unit) applies again when the step goes out.
import type { World } from './world.js';
import { intentWhy, type IntentCmd, MOVE, ATTACK, OCCUPY, DEFEND_I, PATROL_I, GARRISON, HOLD_I, WITHDRAW } from './intent.js';
import { HOLD } from './standing.js';
import { isAir, isShip } from './nav.js';
import { immobile } from './world.js';
import { regrouping } from './formations.js';

export interface Step { intent: number; node: number; share?: number }
/** Steps a unit may hold after its current order. */
export const STEP_MAX = 4;
/** Intentions that never end (a sector or a loop), so nothing can come after them. */
const ENDLESS = new Set([DEFEND_I, PATROL_I]);
const STEPPABLE = new Set([MOVE, ATTACK, OCCUPY, GARRISON, HOLD_I, WITHDRAW]);

/** Add one step to each unit's list. Returns why it was refused, or null. */
export function addStep(w: World, owner: number, units: number[], intent: number, node: number, share?: number): string | null {
  if (!STEPPABLE.has(intent)) return ENDLESS.has(intent) ? 'Defend and Patrol never end, so nothing can follow them.' : 'That order cannot be queued.';
  const why = intentWhy(w, { type: 'intent', owner, units, intent, node, share }); if (why) return why;
  for (const u of units) {
    const have = w.steps.get(u) ?? [];
    if (have.length >= STEP_MAX) return `A unit holds at most ${STEP_MAX} later steps.`;
  }
  for (const u of [...units].sort((a, b) => a - b)) { const l = w.steps.get(u) ?? []; const s: Step = { intent, node }; if (share !== undefined) s.share = share; l.push(s); w.steps.set(u, l); }
  return null;
}

/** Drop a step (op 0) or move it one place earlier (op 1). */
export function editStep(w: World, owner: number, unit: number, index: number, op: number): void {
  if (unit < 0 || unit >= w.count || w.owner[unit] !== owner) return;
  const l = w.steps.get(unit); if (!l || index < 0 || index >= l.length) return;
  if (op === 0) l.splice(index, 1);
  else if (op === 1 && index > 0) { const a = l[index - 1] as Step; l[index - 1] = l[index] as Step; l[index] = a; }
  if (!l.length) w.steps.delete(unit);
}

/** A plain order from the player replaces whatever was queued behind it. */
export function clearSteps(w: World, units: number[]): void { for (const u of units) w.steps.delete(u); }

/** Every few ticks: a unit whose order is over takes its next step. A refused step is dropped (and reported) and the one after it is tried next time. */
export function stepsTick(w: World): void {
  if (!w.steps.size) return;
  const queued = new Set<number>(); for (const c of w.queue) { const u = (c as { unit?: number }).unit; if (u !== undefined) queued.add(u); }
  for (const [u, list] of [...w.steps].sort((a, b) => a[0] - b[0])) {
    if (u >= w.count || (w.str[u] as number) <= 0) { w.steps.delete(u); continue; }
    if (queued.has(u) || regrouping(w, u) || w.routes[u] || w.intents.has(u)) continue;
    const st = w.standing.get(u); if (st && st.mode !== HOLD) continue;
    const s = list.shift() as Step; if (!list.length) w.steps.delete(u);
    const c: IntentCmd & { step?: boolean } = { type: 'intent', owner: w.owner[u] as number, units: [u], intent: s.intent, node: s.node, step: true }; if (s.share !== undefined) c.share = s.share;
    w.queue.push(c as never);
  }
}

// ---------- Escort: a unit that follows another and stays with it ----------
/** Why a unit cannot escort another, or null. */
export function escortWhy(w: World, owner: number, unit: number, target: number): string | null {
  if (unit < 0 || unit >= w.count || w.owner[unit] !== owner || (w.str[unit] as number) <= 0) return 'That unit is not yours.';
  if (target < 0 || target >= w.count || w.owner[target] !== owner || (w.str[target] as number) <= 0) return 'Pick one of your own units to escort.';
  if (unit === target) return 'A unit cannot escort itself.';
  const k = w.kind[unit] as number; if (isAir(k) || isShip(k) || immobile(k)) return 'Only ground units escort.';
  const t = w.kind[target] as number; if (isAir(t) || isShip(t)) return 'Ground units escort ground units only.';
  if (w.escort.get(target) === unit) return 'They already escort each other.';
  return null;
}
/** Every few ticks: an escort follows its charge to wherever it stands. Ends when either dies, or on a plain order or Stop. */
export function escortTick(w: World): void {
  if (!w.escort.size) return;
  for (const [u, t] of [...w.escort].sort((a, b) => a[0] - b[0])) {
    if (u >= w.count || t >= w.count || (w.str[u] as number) <= 0 || (w.str[t] as number) <= 0 || w.owner[u] !== w.owner[t]) { w.escort.delete(u); continue; }
    const at = w.node[t] as number; if (at < 0 || w.node[u] === at) continue;
    if (w.routes[u] && w.dest[u] === at) continue;
    w.queue.push({ type: 'moveTo', unit: u, node: at } as never);
  }
}
