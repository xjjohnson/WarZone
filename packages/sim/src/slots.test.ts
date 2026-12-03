import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, toSave, fromSave, encodeSave, decodeSave, snapshot, type World } from './index.js';
import { BARRACKS, MOTOR, COMMAND, buildCost, unitCost, unitTicks, unitSlotsAt, buildSlotsAt, buildRefund, QUEUE_MAX } from './production.js';
import { DISBAND_AFTER_HOURS } from './economy.js';
import { marketTick, demandTarget } from './market.js';
import { brokeSpeed } from './modules.js';

const KM = 1000, HOUR = 600, FOOT = 2;
const run = (w: World, ticks: number): void => { for (let i = 0; i < ticks; i++) step(w); };
function world(funds = 1000): World {
  const g = makeGraph([0, 1].map((k) => [k * 50 * KM, 0] as [number, number]), [{ a: 0, b: 1, speed: 80 }]);
  (g.nodeKind as Uint8Array)[0] = 1; (g.nodePop as Uint32Array)[0] = 600000;
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  enqueue(w, { type: 'claim', owner: 0, node: 0 }); enqueue(w, { type: 'funds', owner: 0, value: funds }); step(w);
  return w;
}

describe('slots, refunds and upkeep', () => {
  it('slot counts grow with the command post', () => {
    expect([0, 1, 2, 3, 4, 5].map(buildSlotsAt)).toEqual([1, 1, 2, 2, 3, 3]);
    expect([0, 2, 3, 4, 5].map(unitSlotsAt)).toEqual([3, 3, 4, 4, 5]);
  });
  it('three units train at once, and a waiting one moves up as each finishes', () => {
    const w = world(); step(w); const p = w.places.get(0)!; p.b = [1, 0, 0, 0, 0, 0, 0];
    for (let k = 0; k < 5; k++) enqueue(w, { type: 'train', owner: 0, node: 0, kind: FOOT });
    step(w);
    expect(p.q?.[BARRACKS]?.length).toBe(5);
    run(w, unitTicks(p, FOOT) + 20);
    // the first three finished together, the other two started after
    expect(p.q?.[BARRACKS]?.length).toBe(2);
    const snap = snapshot(w, 0), ind = snap.industry.find((i) => i.node === 0)!;
    expect(ind.slots).toEqual([1, 3]);
    run(w, unitTicks(p, FOOT) + 20); expect(p.q).toBeUndefined();
    expect(w.owner.subarray(0, w.count).filter((o) => o === 0).length).toBe(5);
    expect(QUEUE_MAX).toBeGreaterThanOrEqual(8);
  });
  it('a job that has not started refunds in full; one under way gives half', () => {
    const w = world(); step(w); const p = w.places.get(0)!; p.b = [1, 0, 0, 0, 0, 0, 0];
    for (let k = 0; k < 4; k++) enqueue(w, { type: 'train', owner: 0, node: 0, kind: FOOT });
    step(w); run(w, 30); // three are in slots and have begun, the fourth waits
    const f1 = w.funds.get(0)!;
    enqueue(w, { type: 'cancelTrain', owner: 0, node: 0, structure: BARRACKS, index: 3 }); step(w);
    expect(w.funds.get(0)! - f1).toBeCloseTo(unitCost(FOOT), 5); // waiting: all of it
    const f2 = w.funds.get(0)!;
    enqueue(w, { type: 'cancelTrain', owner: 0, node: 0, structure: BARRACKS, index: 0 }); step(w);
    expect(w.funds.get(0)! - f2).toBeCloseTo(unitCost(FOOT) / 2, 5); // begun: half
  });
  it('builds run in parallel only with a bigger command post, never the same structure twice, and refund by start', () => {
    const w = world(); step(w); const p = w.places.get(0)!;
    enqueue(w, { type: 'build', owner: 0, node: 0, structure: BARRACKS }); enqueue(w, { type: 'build', owner: 0, node: 0, structure: MOTOR }); step(w);
    expect(p.bq?.s).toBe(BARRACKS); expect(p.bqn?.map((j) => j.left !== undefined)).toEqual([false]); // one slot: the motor pool waits
    expect(buildRefund(p, 1)).toBeCloseTo(buildCost(MOTOR, 1), 5); // not started: all of it
    run(w, 20); expect(buildRefund(p, 0)).toBeCloseTo(buildCost(BARRACKS, 1) / 2, 5);
    // a command post of level 2 gives two slots: the waiting motor pool starts at once
    const w2 = world(); step(w2); const q = w2.places.get(0)!; q.b = [0, 0, 0, 0, 0, 0, 0, 0, 2]; expect(q.b[COMMAND]).toBe(2);
    enqueue(w2, { type: 'build', owner: 0, node: 0, structure: BARRACKS }); enqueue(w2, { type: 'build', owner: 0, node: 0, structure: MOTOR }); enqueue(w2, { type: 'build', owner: 0, node: 0, structure: BARRACKS }); step(w2);
    expect(q.bq?.s).toBe(BARRACKS); expect(q.bqn?.map((j) => [j.s, j.left !== undefined])).toEqual([[MOTOR, true], [BARRACKS, false]]); // level 2 of the barracks waits for level 1
    const w3 = fromSave(decodeSave(encodeSave(toSave(w2, 't'))) as never); expect(w3.places.get(0)!.bqn).toEqual(q.bqn);
    run(w2, 3 * HOUR); expect(q.b[BARRACKS]).toBeGreaterThanOrEqual(1); expect(q.b[MOTOR]).toBe(1);
  });
  it('no debt: the treasury stays at zero, units slow down first and a unit is only lost after a week broke', () => {
    const w = world(0.1); step(w); w.places.get(0)!.integrity = 0; w.missions.set(0, { list: [], wait: 1e9, done: 0 });
    for (let k = 0; k < 4; k++) enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: 1 });
    step(w); run(w, 3 * HOUR);
    expect(w.funds.get(0)).toBe(0); expect(w.broke.get(0)).toBeGreaterThan(0);
    expect(brokeSpeed(10)).toBeCloseTo(0.8, 5); expect(brokeSpeed(100)).toBe(0.5);
    run(w, (DISBAND_AFTER_HOURS - 10) * HOUR); expect(w.funds.get(0)).toBe(0);
    expect(w.str.subarray(0, 4).every((v) => v > 0)).toBe(true); // still all there
    run(w, 30 * HOUR);
    expect(w.str.subarray(0, 4).filter((v) => v <= 0).length).toBeGreaterThanOrEqual(1);
    expect(w.str.subarray(0, 4).filter((v) => v <= 0).length).toBeLessThanOrEqual(2); // one a day, not a purge
  });
  it('the market moves with demand and the computer nations, and no round trip makes money', () => {
    const w = world(); step(w);
    for (const n of [1, 2, 3, 4]) enqueue(w, { type: 'nation', nation: n, archetype: n % 5 }); step(w);
    const seen = new Set<number>();
    for (let h = 1; h <= 24 * 6; h++) { w.tick = h * HOUR; marketTick(w); seen.add(Math.round((w.market[0] as number) * 20)); }
    expect(seen.size).toBeGreaterThan(4);
    expect(Math.max(...w.market)).toBeLessThanOrEqual(3); expect(Math.min(...w.market)).toBeGreaterThanOrEqual(0.3);
    expect(demandTarget(0, 0)).not.toBeCloseTo(demandTarget(5, 0), 2);
  });
});
