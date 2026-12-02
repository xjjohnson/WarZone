import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, hashWorld, toSave, fromSave, encodeSave, decodeSave, snapshot, type World } from './index.js';
import { TOWER, BUNKER, DEPOT, UNIVERSITY, STRATCOM, STRUCTURES, buildWhy, buildCost, buildHours, unitTicks, maxLevel, hosts } from './production.js';
import { compoundTick, compoundsOf, capitalOf, START_COMPOUNDS, START_BASES, promoteWhy, grantCompound, REBUILD_PER_TICK } from './places.js';
import { sizeOf } from './layout.js';
import { researchRate } from './research.js';

const KM = 1000, HOUR = 600, FOOT = 2;
const run = (w: World, ticks: number): void => { for (let i = 0; i < ticks; i++) step(w); };
/** n core cities (node i has i-th largest population; node 0 is the flagged state capital with the fewest people) plus one mid city at the end. */
function world(cores = 3, funds = 5000): World {
  const n = cores + 1;
  const g = makeGraph(Array.from({ length: n }, (_, k) => [k * 50 * KM, 0] as [number, number]), Array.from({ length: n - 1 }, (_, k) => ({ a: k, b: k + 1, speed: 80 })));
  for (let k = 0; k < cores; k++) { (g.nodeKind as Uint8Array)[k] = 1; (g.nodePop as Uint32Array)[k] = 600000 + k * 1000; }
  (g.nodeFlag as Uint8Array)[0] = 1;
  (g.nodeKind as Uint8Array)[cores] = 1; (g.nodePop as Uint32Array)[cores] = 100000;
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  for (let k = 0; k < n; k++) enqueue(w, { type: 'claim', owner: 0, node: k });
  enqueue(w, { type: 'funds', owner: 0, value: funds }); step(w);
  return w;
}

describe('4B.0 structure catalogue and compounds', () => {
  it('the state capital becomes the national capital and every Core city gets a compound', () => {
    const w = world(3); compoundTick(w);
    expect(capitalOf(w, 0)).toBe(0);
    expect([0, 1, 2].map((n) => w.places.get(n)!.cmp)).toEqual([1, 1, 1]);
    expect(w.places.get(3)!.cmp).toBeUndefined(); // the mid city has none until bought
  });
  it('a nation starts with about five compounds, partly built, and adds more by promotion with no cap', () => {
    const w = world(START_COMPOUNDS + 4); compoundTick(w); compoundTick(w);
    expect(compoundsOf(w, 0)).toBe(START_COMPOUNDS);
    expect(w.places.get(0)!.cmp).toBe(1); // the capital always has one
    expect(w.places.get(0)!.b![8]).toBe(1); expect(w.places.get(0)!.b![9]).toBe(1); // a command post and a tower stand from the start
    const n = [...w.places.keys()].find((k) => !w.places.get(k)!.cmp)!; expect(promoteWhy(w, 0, n)).toBeNull();
    enqueue(w, { type: 'promote', owner: 0, node: n }); step(w);
    expect(compoundsOf(w, 0)).toBe(START_COMPOUNDS + 1); expect(w.funds.get(0)).toBeCloseTo(5000 - 60, 0);
    expect(promoteWhy(w, 0, n)).toMatch(/already/);
  });
  it('several defences are allowed up to a cap, each at the flat base price', () => {
    const w = world(3); compoundTick(w); step(w);
    const cap = maxLevel(0, TOWER); expect(cap).toBeGreaterThan(1);
    expect(buildCost(TOWER, 3)).toBe(buildCost(TOWER, 1)); expect(buildHours(TOWER, 3)).toBe(buildHours(TOWER, 1));
    for (let i = w.places.get(1)!.b![TOWER] ?? 0; i < cap; i++) {
      expect(buildWhy(w, 0, 1, TOWER)).toBeNull();
      enqueue(w, { type: 'build', owner: 0, node: 1, structure: TOWER }); step(w); run(w, buildHours(TOWER, 1) * HOUR + 20);
    }
    expect(w.places.get(1)!.b![TOWER]).toBe(cap);
    expect(buildWhy(w, 0, 1, TOWER)).toMatch(/as many as it can/);
    expect(buildWhy(w, 0, 1, BUNKER)).toBeNull();
  });
  it('national structures go only in the capital', () => {
    const w = world(3); compoundTick(w); step(w);
    expect(buildWhy(w, 0, 0, UNIVERSITY)).toBeNull();
    expect(buildWhy(w, 0, 1, UNIVERSITY)).toMatch(/capital/);
    expect(buildWhy(w, 0, 1, STRATCOM)).toMatch(/capital/);
    expect(hosts(2)).not.toContain(STRATCOM); expect(STRUCTURES[STRATCOM]!.national).toBe(true);
    // the university adds research points at the capital only
    const before = researchRate(w, 0); for (const n of [0, 1]) { const b = (w.places.get(n)!.b ??= []); while (b.length <= UNIVERSITY) b.push(0); b[UNIVERSITY] = 2; }
    expect(researchRate(w, 0) - before).toBe(12);
  });
  it('a depot structure makes the place a supply depot', () => {
    const w = world(3); step(w);
    enqueue(w, { type: 'build', owner: 0, node: 1, structure: DEPOT }); step(w); run(w, buildHours(DEPOT, 1) * HOUR + 40);
    expect(w.places.get(1)!.b![DEPOT]).toBe(1); expect(w.depots.some((d) => d[0] === 0 && d[1] === 1)).toBe(true);
  });
  it('a recruiting office cuts training time and a reconstruction yard speeds the rebuild', () => {
    const w = world(3); step(w);
    const p = w.places.get(1)!; p.b = [1, 0, 0, 0, 0, 0, 0];
    const slow = unitTicks(p, FOOT); p.b = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0];
    expect(unitTicks(p, FOOT) / slow).toBeCloseTo(1 / 1.3, 2);
    p.integrity = 50; p.b = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]; run(w, 50);
    expect(p.integrity - 50).toBeGreaterThan(0); // runs only while no fight is on
    const q = w.places.get(2)!; q.integrity = 50; step(w); run(w, 50); const base = q.integrity - 50;
    expect((p.integrity - 50) / base).toBeGreaterThan(1.9);
    void REBUILD_PER_TICK;
  });
  it('a captured capital stops being the capital and a mid city bought gets a compound', () => {
    const w = world(3); compoundTick(w);
    w.places.get(0)!.owner = 1; compoundTick(w);
    expect(w.places.get(0)!.cap).toBe(2); // the old capital now carries its new owner's mark
    expect(capitalOf(w, 0)).toBe(2); // nation 0 still holds Core cities and picks the next one (the relocation rules come with 4B.7)
    expect(capitalOf(w, 1)).toBe(0);
  });
  it('military bases get their own kind of compound under a separate cap', () => {
    const n = START_BASES + 3;
    const g = makeGraph(Array.from({ length: n + 1 }, (_, k) => [k * 50 * KM, 0] as [number, number]), Array.from({ length: n }, (_, k) => ({ a: k, b: k + 1, speed: 80 })));
    (g.nodeKind as Uint8Array)[0] = 1; (g.nodePop as Uint32Array)[0] = 600000; for (let k = 1; k <= n; k++) (g.nodeKind as Uint8Array)[k] = 6;
    const adj = buildAdjacency(g), w = createWorld(1);
    attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
    for (let k = 0; k <= n; k++) enqueue(w, { type: 'claim', owner: 0, node: k });
    step(w); compoundTick(w);
    expect(compoundsOf(w, 0, 1)).toBe(1); expect(compoundsOf(w, 0, 2)).toBe(START_BASES);
    expect(sizeOf(w.places.get(1)!)).toBe(14); // 12 plus the starting command post
    expect(w.places.get(START_BASES)!.cmp).toBe(2); expect(w.places.get(START_BASES + 1)!.cmp).toBeUndefined();
    expect(w.places.get(1)!.b![0]).toBe(1); // a starting base has barracks and a motor pool already
  });
  it('snapshot shows compound and capital marks, and saves keep them', () => {
    const w = world(3); compoundTick(w); step(w);
    const ind = snapshot(w, 0).industry.find((x) => x.node === 0)!;
    expect(ind.cap).toBe(1); expect(ind.cmp).toBe(1); expect(ind.levels.length).toBe(STRUCTURES.length);
    const w2 = fromSave(decodeSave(encodeSave(toSave(w, 'test')))); w2.nav = w.nav;
    expect(w2.places.get(0)!.cap).toBe(1); expect(hashWorld(w2)).toBe(hashWorld(w));
    run(w, 700); run(w2, 700); expect(hashWorld(w2)).toBe(hashWorld(w));
  });
});
