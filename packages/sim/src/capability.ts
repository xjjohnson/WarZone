// Capability band for the threat meter (design 12.6): what the viewer can see of what each other nation could bring against it
// within a day, from the viewer's own contact list. The same reading the AI uses, so the player is as informed as an AI would be.
import { knowledgeOf } from './ai/knowledge.js';
import { perceive } from './ai/perception.js';
import type { World } from './world.js';

/** Flat [nation, low, high, seen] per nation that holds land, in nation order: strength in millions, and how many contacts back it. seen 0 means no intelligence. */
export function capabilityOf(w: World, viewer: number): number[] {
  const k = knowledgeOf(w, viewer), out: number[] = [];
  for (const n of k.nations) {
    if (n === viewer) continue;
    const p = perceive(k, n, 0.5);
    out.push(n, Math.round(p.low * 10) / 10, Math.round(p.high * 10) / 10, p.seen);
  }
  return out;
}
