// Spies and counter-spies (design 6.3). Agents are assets, not map units: each is assigned to a nation and a place with a
// mode. Every game hour each agent may be caught: chance = clamp(0.5 + (Counterintel - Cover) / 100, 0.02, 0.9) scaled by mode risk.
import { contactsOf, IDENTIFIED } from './sense.js';
import { CATS, KINDS } from './nav.js';
import { alive } from './combat.js';
import type { World } from './world.js';

export const MODES = ['observe', 'penetrate', 'sabotage', 'subvert', 'steal'] as const;
export type Mode = (typeof MODES)[number];
/** Risk scale per mode (low, medium, high). */
export const RISK: Record<Mode, number> = { observe: 0.5, penetrate: 1, sabotage: 1.5, subvert: 1.5, steal: 1.5 };
export const HOUR_TICKS = 600, OBSERVE_RADIUS_M = 25000, SABOTAGE_PER_HOUR = 2;

export interface Agent { id: number; owner: number; target: number; node: number; mode: Mode; cover: number }
/** Cover a freshly planted agent starts with (0 to 100). */
export const AGENT_COVER = 60;

/** What the viewer may know about spies: its own agents, the Counterintel of the nations they work against and of its own home, and incidents it was part of. */
export interface SpyView { agents: { id: number; target: number; node: number; mode: number; cover: number }[]; counter: [number, number][]; incidents: { tick: number; owner: number; target: number; mode: number }[] }
export function spyView(w: World, viewer: number): SpyView {
  const mine = w.agents.filter((a) => a.owner === viewer), nations = new Set<number>([viewer, ...mine.map((a) => a.target)]);
  return {
    agents: mine.map((a) => ({ id: a.id, target: a.target, node: a.node, mode: MODES.indexOf(a.mode), cover: a.cover })),
    counter: [...nations].sort((a, b) => a - b).map((n) => [n, w.counterintel.get(n) ?? 0] as [number, number]),
    incidents: w.incidents.filter((i) => i.owner === viewer || i.target === viewer).slice(-20).map((i) => ({ tick: i.tick, owner: i.owner, target: i.target, mode: MODES.indexOf(i.mode) })),
  };
}

export interface Incident { tick: number; owner: number; target: number; mode: Mode; agent: number }

export const catchChance = (counterintel: number, cover: number, mode: Mode): number =>
  Math.min(0.9, Math.max(0.02, (0.5 + (counterintel - cover) / 100) * RISK[mode]));

export function spiesTick(w: World): void {
  // Observe agents show the target nation's units near their place at Identified level
  for (const a of w.agents) {
    if (a.mode !== 'observe' || !w.nav) continue;
    const ax = w.nav.nodeX[a.node] as number, ay = w.nav.nodeY[a.node] as number, book = contactsOf(w, a.owner);
    for (let u = 0; u < w.count; u++) {
      if (w.owner[u] !== a.target || !alive(w, u) || Math.hypot((w.x[u] as number) - ax, (w.y[u] as number) - ay) > OBSERVE_RADIUS_M) continue;
      const kind = w.kind[u] as number, k = KINDS[kind];
      if (!k) continue;
      book.set(u, { unit: u, x: w.x[u] as number, y: w.y[u] as number, t: w.tick, level: IDENTIFIED, cat: CATS.indexOf(k.cat), kind, owner: a.target });
    }
  }
  if (w.tick === 0 || w.tick % HOUR_TICKS !== 0 || !w.agents.length) return;
  const keep: Agent[] = [];
  for (const a of w.agents) {
    const p = catchChance(w.counterintel.get(a.target) ?? 0, a.cover, a.mode);
    if (w.rng.next() < p) { w.incidents.push({ tick: w.tick, owner: a.owner, target: a.target, mode: a.mode, agent: a.id }); continue; }
    keep.push(a);
    if (a.mode === 'sabotage') { const pl = w.places.get(a.node); if (pl && pl.owner === a.target) pl.integrity = Math.max(0, pl.integrity - SABOTAGE_PER_HOUR); }
  }
  w.agents = keep;
}
