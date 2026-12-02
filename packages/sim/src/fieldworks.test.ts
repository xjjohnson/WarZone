import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, contactsOf, snapshot, toSave, fromSave, encodeSave, decodeSave, FIGHTER, EW, type World } from './index.js';
import { workWhy, WORK_KINDS, DISPATCH_FEE, FIELD_DEPOT_STOCK } from './fieldworks.js';
import { cede } from './places.js';

const KM = 1000, HOUR = 600, ENGINEER = 5, ARMOUR = 1;
/** Three nodes 30 km apart, all state 1, held by nation 0. */
function world(): World {
  const g = makeGraph([0, 1, 2].map((k) => [k * 30 * KM, 0] as [number, number]), [0, 1].map((k) => ({ a: k, b: k + 1, speed: 80 })));
  g.nodeState.fill(1);
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl), stateAt: () => 1 }));
  enqueue(w, { type: 'hold', owner: 0, state: 1, held: true }); enqueue(w, { type: 'funds', owner: 0, value: 100 });
  enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ENGINEER }); step(w);
  return w;
}
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };

describe('field works', () => {
  it('an engineer drives out, builds, and the observation post sees 8 km', () => {
    const w = world();
    enqueue(w, { type: 'fieldwork', owner: 0, unit: 0, kind: 0, node: 2 }); step(w);
    expect(w.funds.get(0)).toBeCloseTo(100 - 6 - DISPATCH_FEE, 5);
    expect(w.works.length).toBe(1);
    run(w, HOUR); expect(w.works[0]!.done).toBe(false); // still driving or just arrived
    enqueue(w, { type: 'spawn', owner: 1, x: 60 * KM + 4 * KM, y: 0, kind: ARMOUR }); // 4 km past the post, standing: seen to 8 x 0.6 = 4.8 km
    run(w, 4 * HOUR);
    expect(w.works[0]!.done).toBe(true);
    expect(contactsOf(w, 0).get(w.count - 1)?.level ?? 0).toBeGreaterThan(0);
    const v = snapshot(w, 0).works; expect(v.slice(0, 3)).toEqual([1, 0, 0]); expect(v[5]).toBe(1);
  });
  it('is refused off your land, for the wrong unit, without money or past the cap', () => {
    const w = world();
    expect(workWhy(w, 0, 0, 0, 1)).toBeNull();
    expect(workWhy(w, 0, 5, 0, 1)).toMatch(/engineer/);
    enqueue(w, { type: 'funds', owner: 0, value: 3 }); step(w);
    expect(workWhy(w, 0, 0, 1, 1)).toMatch(/costs/);
    enqueue(w, { type: 'hold', owner: 0, state: 1, held: false }); step(w);
    expect(workWhy(w, 0, 0, 0, 1)).toMatch(/land you hold/);
    expect(WORK_KINDS.length).toBe(5);
  });
  it('a hostile ground unit wrecks a finished work; losing the land takes it too', () => {
    const w = world();
    enqueue(w, { type: 'fieldwork', owner: 0, unit: 0, kind: 2, node: 0 }); step(w);
    run(w, 4 * HOUR); expect(w.works[0]!.done).toBe(true);
    enqueue(w, { type: 'spawn', owner: 1, x: 500, y: 0, kind: ARMOUR }); run(w, 200);
    expect(w.works.length).toBe(0);
  });
  it('a radar site is a loud radar that an enemy EW team hears', () => {
    const w = world();
    enqueue(w, { type: 'fieldwork', owner: 0, unit: 0, kind: 1, node: 0 }); step(w);
    run(w, 7 * HOUR); expect(w.works[0]!.done).toBe(true);
    enqueue(w, { type: 'spawn', owner: 1, x: 30 * KM, y: 0, kind: EW }); step(w);
    expect(snapshot(w, 1).heard.length).toBe(3);
    enqueue(w, { type: 'spawn', owner: 1, x: 35 * KM, y: 0, kind: FIGHTER }); run(w, 6);
    expect(contactsOf(w, 0).get(w.count - 1)?.level ?? 0).toBeGreaterThan(0);
  });
  it('saves and loads', () => {
    const w = world(); enqueue(w, { type: 'fieldwork', owner: 0, unit: 0, kind: 0, node: 1 }); step(w); run(w, 50);
    const r = fromSave(decodeSave(encodeSave(toSave(w))));
    expect(r.works).toEqual(w.works); expect(r.nextWork).toBe(w.nextWork);
  });
  it('a field depot opens a small stock, and wrecking it takes the stock away', () => {
    const w = world();
    enqueue(w, { type: 'fieldwork', owner: 0, unit: 0, kind: 3, node: 2 }); step(w);
    expect(w.depots.length).toBe(0);
    run(w, 6 * HOUR); expect(w.works[0]!.done).toBe(true);
    expect(w.depots).toEqual([[0, 2]]); for (const v of w.depotStock[0]!) { expect(v).toBeLessThanOrEqual(FIELD_DEPOT_STOCK); expect(v).toBeGreaterThan(300); } // the team on site draws a little
    expect(workWhy(w, 0, 0, 3, 2)).toMatch(/already/);
    enqueue(w, { type: 'spawn', owner: 1, x: 60 * KM + 500, y: 0, kind: ARMOUR }); run(w, 300);
    expect(w.works.length).toBe(0); expect(w.depots.length).toBe(0); expect(w.depotStock.length).toBe(0);
  });
  it('a road repair needs a broken road, clears it and frees the team', () => {
    const w = world();
    expect(workWhy(w, 0, 0, 4, 1)).toMatch(/No broken/);
    enqueue(w, { type: 'blow', edge: 0 }); step(w); expect(w.blown.has(0)).toBe(true);
    expect(workWhy(w, 0, 0, 4, 1)).toBeNull();
    enqueue(w, { type: 'fieldwork', owner: 0, unit: 0, kind: 4, node: 0 }); step(w);
    run(w, 14 * HOUR);
    expect(w.blown.has(0)).toBe(false); expect(w.works.length).toBe(0);
  });
  it('unguarded engineers can be captured by hostile troops; guarded ones are not', () => {
    const w = world();
    enqueue(w, { type: 'spawn', owner: 1, x: 800, y: 0, kind: ARMOUR }); step(w);
    run(w, 400);
    expect(w.owner[0]).toBe(1); expect(w.reports.some((r) => r.reason === 'captured' && r.owner === 0)).toBe(true);
    const g = world();
    enqueue(g, { type: 'spawn', owner: 0, x: 100, y: 0, kind: ARMOUR }); enqueue(g, { type: 'spawn', owner: 1, x: 800, y: 0, kind: 1 }); step(g);
    for (let i = 0; i < 400 && g.str[0]! > 0; i++) { step(g); if (g.owner[0] !== 0) break; }
    expect(g.owner[0]).toBe(0);
  });
  it('a place handed back by a treaty keeps its buildings', () => {
    const w = world(); w.places.set(1, { owner: 0, first: 0, integrity: 100, occ: 0, empty: 0, b: [2, 1, 0, 0, 0, 1, 1] });
    expect(cede(w, 0, 1, 1)).toBe(true); expect(cede(w, 1, 1, 0)).toBe(true);
    expect(w.places.get(1)!.owner).toBe(0); expect(w.places.get(1)!.b).toEqual([2, 1, 0, 0, 0, 1, 1]);
  });
});
