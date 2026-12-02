// AI nations (design 12, Phase 5). 5.1: each AI nation has a personality and a strategic think every 30 game minutes in
// which it reads every other nation from its own knowledge. The decisions come with 5.2.
import { makePersonality, drifted, ARCHETYPES } from './ai/personality.js';
import { knowledgeOf } from './ai/knowledge.js';
import { perceiveAs, ratio, type Perceived } from './ai/perception.js';
import type { World } from './world.js';

/** A computer-run nation: archetype index, its six weights now, and the weights it started with (drift stays near them). */
export interface AiNation { arch: number; t: number[]; start: number[] }
/** Strategic think interval: 30 game minutes at 6 s per tick (design 12.8). */
export const THINK_TICKS = 300;

/** What a nation concluded about another at its last think: the perceived band and its own power over the target's perceived power. */
export interface Assessment extends Perceived { ratio: number }

/** Make a nation computer-run with an archetype (index into ARCHETYPES); its weights come from the game seed. */
export function setNation(w: World, nation: number, arch: number): void {
  const a = Math.max(0, Math.min(ARCHETYPES.length - 1, Math.round(arch)));
  const t = makePersonality(w.seed, nation, a);
  w.nations.set(nation, { arch: a, t, start: [...t] });
}
/** Move one trait by an event (an insult, a betrayal, a humiliation); it stays within DRIFT_MAX of its start. */
export function drift(w: World, nation: number, trait: number, delta: number): void {
  const n = w.nations.get(nation); if (!n) return;
  n.t = drifted(n.t, n.start, trait, delta);
}

/** Read every other nation as `nation` perceives it, from its own knowledge only. */
export function assess(w: World, nation: number): Map<number, Assessment> {
  const n = w.nations.get(nation), out = new Map<number, Assessment>();
  if (!n) return out;
  const k = knowledgeOf(w, nation);
  for (const other of k.nations) {
    if (other === nation) continue;
    const p = perceiveAs(k, other, n.t);
    out.set(other, { ...p, ratio: ratio(k, p) });
  }
  return out;
}

/** The strategic think of every computer nation, in nation order. */
export function thinkTick(w: World): void {
  if (!w.nations.size || w.tick % THINK_TICKS !== 0) return;
  for (const nation of [...w.nations.keys()].sort((a, b) => a - b)) w.assessed.set(nation, assess(w, nation));
}
