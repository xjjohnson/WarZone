import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, hashWorld, toSave, fromSave, encodeSave, decodeSave, snapshot, type World } from './index.js';
import { BARRACKS, MOTOR, FACTORY, FINANCE, AIRBASE, buildCost, buildHours, unitCost, unitTicks, buildWhy, trainWhy, levelOf, NEEDS, STRUCTURES } from './production.js';
import { placeTax } from './economy.js';
import { KINDS } from './nav.js';

const KM = 1000, HOUR = 600, FOOT = 2, ARMOUR = 1, BOMBER = 8;
const run = (w: World, ticks: number): void => { for (let i = 0; i < ticks; i++) step(w); };
/** Node 0 is a 100,000 city (a mid city), node 1 a 600,000 city (core), node 2 an airfield. */
function world(funds = 1000): World {
  const g = makeGraph([0, 1, 2, 3].map((k) => [k * 50 * KM, 0] as [number, number]), [0, 1, 2].map((k) => ({ a: k, b: k + 1, speed: 80 })));
  (g.nodeKind as Uint8Array)[0] = 1; (g.nodePop as Uint32Array)[0] = 100000; (g.nodeKind as Uint8Array)[1] = 1; (g.nodePop as Uint32Array)[1] = 600000; (g.nodeKind as Uint8Array)[2] = 4;
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  for (const n of [0, 1, 2]) enqueue(w, { type: 'claim', owner: 0, node: n });
  enqueue(w, { type: 'funds', owner: 0, value: funds }); step(w);
  return w;
}

describe('structures and production', () => {
  it('training waits while a place is Unsettled, and research gets nothing from it', () => {
    const w = world(); step(w);
    w.places.get(0)!.b = [1, 0, 0, 0, 0, 0, 0];
    enqueue(w, { type: 'train', owner: 0, node: 0, kind: FOOT }); step(w);
    w.places.get(0)!.first = 1; w.places.get(0)!.un = 50; // taken from nation 1: unrest takes hours to move
    run(w, unitTicks(w.places.get(0)!, FOOT) + 200);
    expect(w.places.get(0)!.q?.[BARRACKS]?.length).toBe(1);
    delete w.places.get(0)!.un;
    run(w, 3 * HOUR * 24);
    expect(w.places.get(0)!.q).toBeUndefined();
  });
  it('a structure takes its cost and its hours, one at a time per place', () => {
    const w = world(); step(w);
    expect(buildWhy(w, 0, 0, BARRACKS)).toBeNull();
    enqueue(w, { type: 'build', owner: 0, node: 0, structure: BARRACKS }); step(w);
    expect(w.funds.get(0)).toBeCloseTo(1000 - buildCost(BARRACKS, 1), 0);
    expect(buildWhy(w, 0, 0, MOTOR)).toMatch(/one at a time/);
    run(w, buildHours(BARRACKS, 1) * HOUR - 20);
    expect(levelOf(w.places.get(0), BARRACKS)).toBe(0);
    run(w, 40);
    expect(levelOf(w.places.get(0), BARRACKS)).toBe(1);
    // level 2 costs twice and takes 1.6 times as long; a mid city stops at 2
    expect(buildCost(BARRACKS, 2)).toBe(2 * buildCost(BARRACKS, 1)); expect(buildHours(BARRACKS, 2)).toBeCloseTo(1.6 * buildHours(BARRACKS, 1), 5);
  });
  it('units need the right structure and level, and come out after their hours', () => {
    const w = world(); step(w);
    expect(trainWhy(w, 0, 0, FOOT)).toMatch(/barracks/i);
    w.places.get(0)!.b = [1, 0, 0, 0, 0, 0, 0];
    expect(trainWhy(w, 0, 0, FOOT)).toBeNull();
    expect(trainWhy(w, 0, 0, ARMOUR)).toMatch(/motor pool/i);
    enqueue(w, { type: 'train', owner: 0, node: 0, kind: FOOT }); step(w);
    expect(w.funds.get(0)).toBeCloseTo(1000 - unitCost(FOOT), 0);
    const n = w.count; run(w, unitTicks(w.places.get(0)!, FOOT) - 20); expect(w.count).toBe(n);
    run(w, 40); expect(w.count).toBe(n + 1); expect(w.kind[n]).toBe(FOOT); expect(w.owner[n]).toBe(0);
  });
  it('a factory speeds production up, parallel structures build side by side', () => {
    const w = world(); step(w);
    const slow = unitTicks({ owner: 0, first: 0, integrity: 100, occ: 0, empty: 0, b: [1, 1, 0, 0, 0, 0, 0] }, ARMOUR);
    const fast = unitTicks({ owner: 0, first: 0, integrity: 100, occ: 0, empty: 0, b: [1, 1, 0, 0, 0, 2, 0] }, ARMOUR);
    expect(fast / slow).toBeCloseTo(1 / 1.5, 2);
    w.places.get(0)!.b = [1, 1, 0, 0, 0, 0, 0];
    enqueue(w, { type: 'train', owner: 0, node: 0, kind: FOOT }); enqueue(w, { type: 'train', owner: 0, node: 0, kind: ARMOUR }); step(w);
    const n = w.count; run(w, unitTicks(w.places.get(0)!, FOOT) + 20);
    expect(w.count).toBe(n + 1); // the barracks job is done, the motor pool one is still going
    run(w, unitTicks(w.places.get(0)!, ARMOUR)); expect(w.count).toBe(n + 2);
  });
  it('taking a state gives its core city a basic set; finance centres raise taxes', () => {
    const w = world(); w.places.clear(); (w.nav as { nodeState?: Uint8Array }).nodeState = new Uint8Array(4); enqueue(w, { type: 'hold', owner: 0, state: 0, held: true }); step(w);
    const p = w.places.get(1)!; expect(p.b).toEqual([1, 1, 0, 0, 0, 1, 1, 0, 1, 1]);
    const before = placeTax(w, 1); p.b![FINANCE] = 2;
    expect(placeTax(w, 1) / before).toBeCloseTo(1.4 / 1.2, 3);
  });
  it('troops taking the place, or unpaid bills, pause work; cancelling refunds half', () => {
    const w = world(); step(w); w.places.get(0)!.b = [1, 0, 0, 0, 0, 0, 0];
    enqueue(w, { type: 'train', owner: 0, node: 0, kind: FOOT }); step(w);
    const left = () => w.places.get(0)!.q![BARRACKS]![0]!.left;
    const l0 = left(); for (let i = 0; i < 100; i++) { w.places.get(0)!.occ = 1; step(w); } expect(left()).toBe(l0);
    w.places.get(0)!.occ = 0; w.broke.set(0, 3); run(w, 100); expect(left()).toBe(l0);
    w.broke.delete(0); run(w, 100); expect(left()).toBeLessThan(l0);
    const f = w.funds.get(0)!; enqueue(w, { type: 'cancelTrain', owner: 0, node: 0, structure: BARRACKS, index: 0 }); step(w);
    expect(w.funds.get(0)).toBeCloseTo(f + unitCost(FOOT) / 2, 1); expect(w.places.get(0)!.q).toBeUndefined();
  });
  it('every unit kind has a structure, a time and a price; bombers need a level 2 air base', () => {
    expect(NEEDS.length).toBe(KINDS.length);
    for (let k = 0; k < KINDS.length; k++) expect(unitCost(k)).toBeGreaterThan(0);
    expect(NEEDS[BOMBER]).toEqual([AIRBASE, 2]); expect(STRUCTURES[FACTORY]!.produces).toBe(false);
    const w = world(); step(w); expect(buildWhy(w, 0, 0, AIRBASE)).toMatch(/cannot go here/); // a mid city has no air base
    expect(buildWhy(w, 0, 2, AIRBASE)).toBeNull();
  });
  it('saves round-trip structures and queues; the snapshot lists them', () => {
    const w = world(); step(w); w.places.get(0)!.b = [1, 0, 0, 0, 0, 0, 0];
    enqueue(w, { type: 'train', owner: 0, node: 0, kind: FOOT }); enqueue(w, { type: 'build', owner: 0, node: 0, structure: FINANCE }); run(w, 50);
    const r = fromSave(decodeSave(encodeSave(toSave(w)))); r.nav = w.nav;
    expect(hashWorld(r)).toBe(hashWorld(w));
    const s = snapshot(w, 0).industry.find((i) => i.node === 0)!;
    expect(s.building?.[0]).toBe(FINANCE); expect(s.queues[0]![0]).toBe(BARRACKS); expect(s.levels[BARRACKS]).toBe(1);
  });
});
