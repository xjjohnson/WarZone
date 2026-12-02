import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, hashWorld, toSave, fromSave, encodeSave, decodeSave, snapshot, type World } from './index.js';
import { TECHS, researchWhy, researchRate, fxOf, unlockedFor, CORE_RP, LAB_RP } from './research.js';
import { trainWhy, unitTicks, LABS } from './production.js';
import { ledgerOf } from './economy.js';

const KM = 1000, HOUR = 600, BOMBER = 8, FOOT = 2;
const run = (w: World, ticks: number): void => { for (let i = 0; i < ticks; i++) step(w); };
const idx = (name: string): number => TECHS.findIndex((t) => t.name === name);
function world(): World {
  const g = makeGraph([0, 1, 2].map((k) => [k * 50 * KM, 0] as [number, number]), [0, 1].map((k) => ({ a: k, b: k + 1, speed: 80 })));
  (g.nodeKind as Uint8Array)[0] = 1; (g.nodePop as Uint32Array)[0] = 600000; (g.nodeKind as Uint8Array)[1] = 4;
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  enqueue(w, { type: 'claim', owner: 0, node: 0 }); enqueue(w, { type: 'claim', owner: 0, node: 1 }); enqueue(w, { type: 'funds', owner: 0, value: 5000 }); step(w);
  return w;
}

describe('research', () => {
  it('an Unsettled core city or lab adds no points until it is Secured', () => {
    const w = world(); w.places.get(0)!.b = [1, 1, 0, 0, 0, 0, 0, 0]; w.places.get(0)!.b![LABS] = 2;
    w.places.get(0)!.un = 50;
    expect(researchRate(w, 0)).toBe(0);
    delete w.places.get(0)!.un;
    expect(researchRate(w, 0)).toBeCloseTo(CORE_RP + 2 * LAB_RP, 5);
  });
  it('needs the prerequisite, and only one project runs at a time', () => {
    const w = world();
    expect(researchWhy(w, 0, idx('Strategic aviation'))).toMatch(/Heavy lift/);
    enqueue(w, { type: 'research', owner: 0, tech: idx('Heavy lift') }); step(w);
    expect(researchWhy(w, 0, idx('Blue-water navy'))).toMatch(/one at a time/);
  });
  it('a core city earns points an hour and a lab adds more; a finished tech unlocks its units', () => {
    const w = world(); w.places.get(0)!.b = [1, 1, 0, 0, 0, 0, 0, 0];
    w.places.get(0)!.b![LABS] = 2;
    expect(researchRate(w, 0)).toBeCloseTo(CORE_RP + 2 * LAB_RP, 5);
    expect(unlockedFor(w, 0, BOMBER)).toBe(false);
    enqueue(w, { type: 'research', owner: 0, tech: idx('Heavy lift') }); step(w);
    run(w, 10 * HOUR);
    expect(snapshot(w, 0).research.got).toBeCloseTo(10 * 5.5, 0);
    run(w, 40 * HOUR);
    expect(snapshot(w, 0).research.done).toContain(idx('Heavy lift'));
    expect(snapshot(w, 0).research.cur).toBe(-1);
  });
  it('locked units cannot be queued until researched', () => {
    const w = world(); w.places.get(0)!.b = [0, 0, 3, 0, 0, 0, 0, 0];
    expect(trainWhy(w, 0, 0, BOMBER)).toMatch(/Not researched/);
    w.research.set(0, { done: [idx('Heavy lift'), idx('Strategic aviation')], cur: -1, got: 0 });
    expect(trainWhy(w, 0, 0, BOMBER)).toBeNull();
  });
  it('bonuses apply: upkeep, build time and taxes', () => {
    const w = world(); w.places.get(0)!.b = [1, 1, 0, 0, 0, 0, 0, 0];
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: FOOT }); step(w);
    const l0 = ledgerOf(w, 0); expect(fxOf(w, 0, 'upkeep')).toBe(1);
    w.research.set(0, { done: [idx('Industrial efficiency'), idx('Leaner forces'), idx('Tax administration')], cur: -1, got: 0 });
    const l1 = ledgerOf(w, 0);
    expect(l1.units).toBeCloseTo(l0.units * 0.9, 5); expect(l1.tax).toBeCloseTo(l0.tax * 1.1, 5);
    enqueue(w, { type: 'train', owner: 0, node: 0, kind: FOOT }); step(w);
    expect(w.places.get(0)!.q![0]![0]!.left).toBe(Math.round(unitTicks(w.places.get(0)!, FOOT) * 0.85));
  });
  it('saves round-trip research', () => {
    const w = world(); enqueue(w, { type: 'research', owner: 0, tech: idx('Air defence') }); run(w, 3 * HOUR);
    const r = fromSave(decodeSave(encodeSave(toSave(w)))); r.nav = w.nav;
    expect(hashWorld(r)).toBe(hashWorld(w)); expect(r.research.get(0)!.cur).toBe(idx('Air defence'));
  });
});
