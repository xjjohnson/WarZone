import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, supplyPrioOf, type World } from './index.js';

const KM = 1000, FOOT = 2;
function setup(): World {
  const g = makeGraph([[0, 0], [50 * KM, 0]], [{ a: 0, b: 1, speed: 80 }]), adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  enqueue(w, { type: 'depot', owner: 0, node: 0 });
  enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: FOOT }); enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: 1 });
  step(w); return w;
}
const setPrio = (w: World, v: number): void => { enqueue(w, { type: 'policy', owner: 0, scope: 1, id: w.divOf.get(0) as number, field: 4, value: v }); step(w); };
describe('supply priority', () => {
  it('defaults to Normal and follows the division', () => {
    const w = setup(); expect(supplyPrioOf(w, 0)).toBe(2);
    expect(w.divOf.get(0)).not.toBe(w.divOf.get(1));
    setPrio(w, 3); expect(supplyPrioOf(w, 0)).toBe(3); expect(supplyPrioOf(w, 1)).toBe(2);
  });
  it('when a depot is short, High is served first and Reserve gets nothing', () => {
    const w = setup(); (w.depotStock[0] as number[])[3] = 5; (w.depotStock[0] as number[])[1] = 5;
    w.policy.set(-(0 * 4 + 0) - 1, [-1, -1, -1, -1, 0]); // the Land corps is Reserve
    w.policy.set(w.divOf.get(1) as number, [-1, -1, -1, -1, 3]); // unit 1 sits in a High division
    expect(w.divOf.get(0)).not.toBe(w.divOf.get(1));
    w.ammo[0] = 10; w.ammo[1] = 10; step(w); for (let i = 0; i < 12; i++) step(w);
    expect(w.ammo[1]).toBeGreaterThan(10); expect(w.ammo[0]).toBe(10);
  });
});
