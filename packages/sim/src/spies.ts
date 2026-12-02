// Spies and counter-spies (design 6.3). Agents are assets, not map units: each is assigned to a nation and a place with a
// mode. Every game hour each agent may be caught: chance = clamp(0.5 + (Counterintel - Cover) / 100, 0.02, 0.9) scaled by mode risk.
import { contactsOf, IDENTIFIED } from './sense.js';
import { CATS, KINDS } from './nav.js';
import { alive } from './combat.js';
import { placeRep } from './places.js';
import { INTELAGENCY, levelOf } from './production.js';
import { TECHS } from './research.js';
import type { World } from './world.js';

export const MODES = ['observe', 'penetrate', 'sabotage', 'subvert', 'steal'] as const;
export type Mode = (typeof MODES)[number];
/** Risk scale per mode (low, medium, high). */
export const RISK: Record<Mode, number> = { observe: 0.5, penetrate: 1, sabotage: 1.5, subvert: 1.5, steal: 1.5 };
export const HOUR_TICKS = 600, OBSERVE_RADIUS_M = 25000, SABOTAGE_PER_HOUR = 2;
/** Counter-spy service: each Intelligence agency level adds this much Counterintel to its nation and this much Cover to its own agents abroad; Signals intelligence adds a little more. */
export const AGENCY_COUNTER = 20, AGENCY_COVER = 10, SIGINT_COUNTER = 10;
/** Subvert (per game hour a living agent works): the target place's locals lose this much liking for their holder and gain this much for the agent's nation (unrest). */
/** Recruiting an agent costs this many millions (Justin, 2026-12-02); an order without the money is dropped. */
export const RECRUIT_COST_M = 5;
export const SUBVERT_DROP = 2, SUBVERT_GAIN = 1;
/** Steal tech: research points a game hour towards the agent owner's current project, when the target nation already has that tech. */
export const STEAL_RP = 5;
const SIGINT = TECHS.findIndex((t) => t.name === 'Signals intelligence');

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

const bestAgency = (w: World, n: number): number => {
  let lvl = 0;
  for (const p of w.places.values()) if (p.owner === n && p.occ === 0) lvl = Math.max(lvl, levelOf(p, INTELAGENCY));
  return lvl;
};
/** A nation's Counterintel with its parts: the set value (scenario or command) is a floor, offices and tech add up. */
export function counterintelOf(w: World, n: number): { total: number; terms: [string, number][] } {
  const terms: [string, number][] = [];
  const set = w.counterintel.get(n) ?? 0; if (set > 0) terms.push(['Set by order', set]);
  const lvl = bestAgency(w, n); if (lvl > 0) terms.push([`Intelligence agency level ${lvl}`, AGENCY_COUNTER * lvl]);
  if (SIGINT >= 0 && w.research.get(n)?.done.includes(SIGINT)) terms.push(['Signals intelligence', SIGINT_COUNTER]);
  return { total: Math.min(100, terms.reduce((a, t) => a + t[1], 0)), terms };
}
/** Cover an agent really has: its own plus a bonus from its nation's Intelligence agency. */
export const coverOf = (w: World, a: Agent): number => Math.min(100, a.cover + AGENCY_COVER * bestAgency(w, a.owner));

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
    const p = catchChance(counterintelOf(w, a.target).total, coverOf(w, a), a.mode);
    if (w.rng.next() < p) { w.incidents.push({ tick: w.tick, owner: a.owner, target: a.target, mode: a.mode, agent: a.id }); continue; }
    keep.push(a);
    if (a.mode === 'subvert') {
      const pl = w.places.get(a.node);
      if (pl && pl.owner === a.target) {
        const rep = pl.rep ?? (pl.rep = {});
        rep[a.target] = Math.max(0, placeRep(w, a.node, a.target) - SUBVERT_DROP);
        rep[a.owner] = Math.min(100, placeRep(w, a.node, a.owner) + SUBVERT_GAIN);
      }
    }
    if (a.mode === 'steal') {
      const mine = w.research.get(a.owner), theirs = w.research.get(a.target);
      if (mine && mine.cur >= 0 && theirs?.done.includes(mine.cur)) mine.got += STEAL_RP;
    }
    if (a.mode === 'sabotage') { const pl = w.places.get(a.node); if (pl && pl.owner === a.target) pl.integrity = Math.max(0, pl.integrity - SABOTAGE_PER_HOUR); }
  }
  w.agents = keep;
}
