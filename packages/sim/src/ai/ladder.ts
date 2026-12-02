// The escalation ladder (design 12.5). A pure state machine per (nation, target): the nation climbs one step at a time
// while its utility stays above its bar, with a minimum time on every step so the target always has hours to react,
// and falls back when the utility drops. Falling back from a mobilisation is a successful deterrence.
import { AGGRESSION } from './personality.js';
import type { Terms } from './utility.js';

export const COLD = 0, TENSION = 1, MOBILIZATION = 2, ULTIMATUM = 3, INCIDENT = 4, WAR = 5;
export const STEP_NAMES = ['Cold', 'Tension', 'Mobilization', 'Ultimatum', 'Incident', 'War'] as const;
/** Intent meter (0 to 100) at the start of each step. */
export const STEP_METER = [0, 25, 50, 70, 85, 100];
/** Ticks (6 game seconds each) of minimum time on a step: 3.6 game hours, so Tension to War takes at least 4 steps, 14.4 hours at the slowest scale, 12.2 at the fastest. */
export const MIN_DWELL = 3600;
/** Hawks escalate faster and gentle nations slower: dwell scale 0.85 (aggression 1) to 1.3 (aggression 0). */
export const dwellScale = (t: readonly number[]): number => 1.3 - 0.45 * (t[AGGRESSION] as number);
/** Utility must be above the bar for this many thinks in a row before a calm nation shows Tension. */
export const ABOVE_NEEDED = 2;
/** Falls back when utility is below this share of the bar. */
export const RELEASE = 0.8;
/** Thinks (30 game minutes each) between near-miss entries for one target, and calm after a paid ultimatum (ticks). */
export const NEAR_MISS_EVERY = 14400, CALM_AFTER_TRIBUTE = 28800, ULTIMATUM_TICKS = 3600;
/** Ultimatum state: none, waiting for an answer, paid, refused. */
export const U_NONE = 0, U_WAIT = 1, U_PAID = 2, U_REFUSED = 3;

export interface Pair {
  step: number; since: number; above: number; grudge: number; calm: number; nm: number;
  ult: number; demand: number; deadline: number;
  /** Last reading: utility, bar, reasons (drive codes), and the peak terms of the current climb. */
  u: number; th: number; reasons: number[]; blocker: number;
}
export const newPair = (): Pair => ({ step: 0, since: 0, above: 0, grudge: 0, calm: 0, nm: -NEAR_MISS_EVERY, ult: U_NONE, demand: 0, deadline: 0, u: 0, th: 1, reasons: [], blocker: 0 });

export type LadderEvent =
  | { kind: 'up'; to: number }
  | { kind: 'down'; to: number; from: number; blocker: number }
  | { kind: 'nearmiss'; blocker: number };

/** Intent meter for a pair: the start of its step plus a share of the way to the next, by how far the utility is over its bar. */
export function intentOf(p: Pair): number {
  if (p.step >= WAR) return 100;
  const base = STEP_METER[p.step] as number, next = STEP_METER[p.step + 1] as number;
  return Math.round(base + (next - base) * Math.max(0, Math.min(1, p.u / p.th)) * 0.9);
}

/**
 * One strategic think. `attract` is what the attack would be worth ignoring its costs (aggression x win chance x gain); when it clears the
 * bar but the costs hold the nation back, that is a near-miss.
 */
export function advance(p: Pair, terms: Terms, t: readonly number[], tick: number, peaceUntil: number, attract: number, lessonCap?: number): LadderEvent[] {
  const ev: LadderEvent[] = [];
  p.u = terms.utility; p.th = terms.threshold; p.reasons = terms.reasons; p.blocker = terms.blocker;
  if (p.step >= WAR) return ev;
  const over = terms.utility > terms.threshold;
  p.above = over ? p.above + 1 : 0;
  if ((tick < peaceUntil && lessonCap === undefined) || tick < p.calm) { if (p.step > COLD) { ev.push({ kind: 'down', to: COLD, from: p.step, blocker: terms.blocker }); p.step = COLD; p.since = tick; p.ult = U_NONE; } return ev; }
  if (p.step === COLD) {
    if (p.above >= ABOVE_NEEDED) { p.step = TENSION; p.since = tick; ev.push({ kind: 'up', to: TENSION }); }
    else if (!over && attract > terms.threshold && tick - p.nm >= NEAR_MISS_EVERY) { p.nm = tick; ev.push({ kind: 'nearmiss', blocker: terms.blocker }); }
    return ev;
  }
  if (over && tick - p.since >= MIN_DWELL * dwellScale(t)) {
    // an ultimatum must be answered or run out before the nation acts on it
    // the Guided start's coach neighbour may climb to the lesson cap during the opening peace, never beyond it
    if (lessonCap !== undefined && tick < peaceUntil && p.step >= lessonCap) return ev;
    if (p.step === ULTIMATUM && !(p.ult === U_REFUSED || (p.ult === U_WAIT && tick >= p.deadline))) return ev;
    p.step++; p.since = tick; ev.push({ kind: 'up', to: p.step });
  } else if (terms.utility < terms.threshold * RELEASE) {
    const from = p.step;
    p.step--; p.since = tick; p.above = 0;
    if (p.step < ULTIMATUM) p.ult = U_NONE;
    ev.push({ kind: 'down', to: p.step, from, blocker: terms.blocker });
  }
  return ev;
}
