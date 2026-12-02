import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute, makeCounties, fillCounty, countyAtPoint } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, contactsOf, snapshot, DETECTED, IDENTIFIED, SPECIAL_FORCES, type World } from './index.js';
import { controlShare, topHolder, countyMood, visionTier } from './counties.js';

const KM = 1000, ARMOUR = 1;
/** One county (id 1) across x 0..300 km holding three towns at 0, 100 and 200 km; a second county (id 2) beyond 300 km with one town. */
function world(): World {
  const xs = [0, 100 * KM, 200 * KM, 400 * KM];
  const g = makeGraph(xs.map((x) => [x, 0] as [number, number]), [0, 1, 2].map((k) => ({ a: k, b: k + 1, speed: 80 })));
  for (let n = 0; n < 4; n++) { (g.nodeKind as Uint8Array)[n] = 2; (g.nodePop as Uint32Array)[n] = n === 0 ? 30000 : 10000; }
  g.nodeState.fill(1);
  const cg = makeCounties(100, 4, 5000, -50 * KM, 10 * KM, ['One, XX', 'Two, XX'], [1, 1]);
  fillCounty(cg, 1, [[[-50 * KM, 10 * KM], [300 * KM, 10 * KM], [300 * KM, -10 * KM], [-50 * KM, -10 * KM]]]);
  fillCounty(cg, 2, [[[300 * KM, 10 * KM], [450 * KM, 10 * KM], [450 * KM, -10 * KM], [300 * KM, -10 * KM]]]);
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, countyAt: (x: number, y: number) => countyAtPoint(cg, x, y), counties: { names: cg.names, state: [...cg.state] }, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  enqueue(w, { type: 'funds', owner: 0, value: 1000 });
  step(w); return w;
}
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };
const claim = (w: World, owner: number, ...nodes: number[]): void => { for (const n of nodes) enqueue(w, { type: 'claim', owner, node: n }); run(w, 12); };
const spawn = (w: World, x: number, owner = 1): number => { enqueue(w, { type: 'spawn', owner, x, y: 0, kind: ARMOUR }); step(w); return w.count - 1; };
const seen = (w: World, u: number): number => { run(w, 130); return contactsOf(w, 0).get(u)?.level ?? 0; };

describe('counties', () => {
  it('control share is held population over total population', () => {
    const w = world(); claim(w, 0, 0); claim(w, 1, 1);
    expect(controlShare(w, 1, 0)).toBeCloseTo(30000 / 50000 * 1, 1); // town 0 is 30k of 30k+10k+10k
    expect(controlShare(w, 1, 1)).toBeCloseTo(0.2, 1);
    expect(topHolder(w, 1).owner).toBe(0);
    expect(visionTier(0.6)).toBe(2); expect(visionTier(0.3)).toBe(1); expect(visionTier(0.1)).toBe(0);
  });
  it('a county you mostly hold shows every unit in it, even far from your places', () => {
    const w = world(); claim(w, 0, 0, 1, 2); // 50k of 50k
    const u = spawn(w, 280 * KM); // 80 km from the nearest place, outside any held-place bubble
    expect(seen(w, u)).toBe(IDENTIFIED);
  });
  it('a county you partly hold shows blips only', () => {
    const w = world(); claim(w, 0, 1, 2); claim(w, 1, 0); // 20k of 50k = 40 %
    const u = spawn(w, 280 * KM);
    expect(seen(w, u)).toBe(DETECTED);
  });
  it('under a quarter shows nothing, and stealth stays hidden', () => {
    const w = world(); claim(w, 0, 1); claim(w, 1, 0, 2); // 10k of 50k = 20 %
    const u = spawn(w, 280 * KM); expect(seen(w, u)).toBe(0);
    const w2 = world(); claim(w2, 0, 0, 1, 2);
    enqueue(w2, { type: 'spawn', owner: 1, x: 280 * KM, y: 0, kind: SPECIAL_FORCES }); step(w2);
    expect(seen(w2, w2.count - 1)).toBe(0);
  });
  it('another county is not affected', () => {
    const w = world(); claim(w, 0, 0, 1, 2);
    const u = spawn(w, 420 * KM); expect(seen(w, u)).toBe(0);
  });
  it('averages its towns’ own views into a county mood and reports it in the snapshot', () => {
    const w = world(); claim(w, 0, 0, 1, 2);
    expect(countyMood(w, 1, 0)).toBeUndefined();
    w.places.get(0)!.rep = { 0: 20 }; w.places.get(1)!.rep = { 0: 80 }; // town 2 keeps the state's value (default 40 abroad)
    run(w, 12); // let the cached table refresh
    const m = countyMood(w, 1, 0)!; expect(m).toBeGreaterThan(20); expect(m).toBeLessThan(80);
    const s = snapshot(w, 0); const i = s.counties.indexOf(1);
    expect(s.counties.slice(i, i + 5).slice(0, 4)).toEqual([1, 0, 100, 100]);
  });
});
