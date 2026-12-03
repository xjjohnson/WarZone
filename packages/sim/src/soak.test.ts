import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, hashWorld, type World } from './index.js';

const KM = 1000, DAY = 14400;
/** Three states along a 600 km road, 20 nodes each: a core city, two cities and three towns apiece. */
export function soakWorld(seed: number, archs: number[], peaceHours: number): World {
  const n = 60, g = makeGraph(Array.from({ length: n }, (_, i) => [i * 10 * KM, (i % 3) * 800] as [number, number]), Array.from({ length: n - 1 }, (_, i) => ({ a: i, b: i + 1, speed: 80 })));
  for (let i = 0; i < n; i++) {
    g.nodeState[i] = Math.floor(i / 20);
    const r = i % 20;
    if (r === 4) { g.nodeKind[i] = 1; g.nodePop[i] = 600000; } else if (r === 9 || r === 14) { g.nodeKind[i] = 1; g.nodePop[i] = 120000; } else if (r === 1 || r === 6 || r === 17) { g.nodeKind[i] = 2; g.nodePop[i] = 8000; }
  }
  const adj = buildAdjacency(g), w = createWorld(seed);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl), stateAt: (x: number) => Math.min(2, Math.floor(x / (200 * KM))) }));
  for (let s = 0; s < 3; s++) { enqueue(w, { type: 'hold', owner: s, state: s, held: true }); enqueue(w, { type: 'funds', owner: s, value: 400 }); enqueue(w, { type: 'nation', nation: s, archetype: archs[s] as number }); }
  enqueue(w, { type: 'peace', hours: peaceHours });
  step(w);
  return w;
}
const SOAK_DAYS = Number((import.meta as unknown as { env: Record<string, string | undefined> }).env['VITE_SOAK_DAYS'] ?? 8);

describe('AI soak (design 20; VITE_SOAK_DAYS=100 for the full run)', () => {
  it('three computer nations on three seeds build, fortify, fight and stay sane', () => {
    let warSeeds = 0, captures = 0;
    for (const [seed, archs] of [[1, [0, 0, 1]], [2, [0, 1, 0]], [3, [1, 1, 0]]] as const) {
      const w = soakWorld(seed, [...archs], 12), t0 = performance.now(), start = new Map([...w.places].map(([n, p]) => [n, p.owner]));
      // every nation raised an army: the peak count of live units seen at the end of any day (a nation may lose a war by the end, now that battles run in rounds)
      const peak = [0, 0, 0], live = (n: number): number => [...Array(w.count).keys()].filter((i) => w.owner[i] === n && (w.str[i] as number) > 0).length;
      for (let t = 0; t < SOAK_DAYS * DAY; t++) { step(w); if (t % DAY === DAY - 1) for (let n = 0; n < 3; n++) peak[n] = Math.max(peak[n] as number, live(n)); }
      const ms = performance.now() - t0;
      for (const v of [w.x, w.y, w.str, w.mor, w.fuel]) for (let i = 0; i < w.count; i++) expect(Number.isFinite(v[i])).toBe(true);
      for (const [, f] of w.funds) { expect(Number.isFinite(f)).toBe(true); expect(f).toBeGreaterThanOrEqual(0); }
      for (let s = 0; s < 3; s++) expect(peak[s]).toBeGreaterThan(5);
      if (w.wars.size) warSeeds++;
      for (const [n, p] of w.places) if (p.owner !== start.get(n)) captures++;
      expect(ms / (SOAK_DAYS * DAY)).toBeLessThan(2); // under 2 ms a tick with three nations at war
    }
    expect(warSeeds).toBeGreaterThanOrEqual(2);
    if (SOAK_DAYS >= 30) expect(captures).toBeGreaterThan(0);
  }, 600000);
  it('is deterministic', () => {
    const run = (): string => { const w = soakWorld(5, [0, 1, 2], 2); for (let t = 0; t < 2 * DAY; t++) step(w); return hashWorld(w); };
    expect(run()).toBe(run());
  }, 120000);
  it('the nation obeys the rules: no free units and no negative treasury', () => {
    const w = soakWorld(7, [1, 1, 1], 1000); let spawned = 0;
    for (let t = 0; t < DAY; t++) { step(w); }
    for (let i = 0; i < w.count; i++) if ((w.str[i] as number) > 0) spawned++;
    expect(spawned).toBeGreaterThan(8); expect(spawned).toBeLessThan(60);
    for (const [, f] of w.funds) expect(f).toBeGreaterThanOrEqual(0);
  }, 60000);
});
