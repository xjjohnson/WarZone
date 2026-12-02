import { describe, expect, it } from 'vitest';
import { makeGraph } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, snapshot, toSave, fromSave, encodeSave, decodeSave, type World } from './index.js';

const INF = 2, ARM = 1;
function world(): World {
  const g = makeGraph([[0, 0], [50000, 0]], [{ a: 0, b: 1, speed: 80 }]), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj: { start: new Uint32Array(3), edge: new Uint32Array(0) }, route: () => null }) as never);
  return w;
}
const spawn = (w: World, kind: number): number => { enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind }); step(w); return w.count - 1; };
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };

describe('Governor policy', () => {
  it('a corps setting reaches its units, a division overrides it, a hand setting stays until reset', () => {
    const w = world(); const a = spawn(w, INF), b = spawn(w, INF), t = spawn(w, ARM); run(w, 12);
    enqueue(w, { type: 'policy', owner: 0, scope: 0, id: 0, field: 0, value: 2 }); step(w); // Land corps: Alert
    expect([w.ready[a], w.ready[b], w.ready[t]]).toEqual([2, 2, 2]);
    const divA = snapshot(w, 0).unitDiv[a] as number;
    enqueue(w, { type: 'policy', owner: 0, scope: 1, id: divA, field: 0, value: 0 }); step(w); // the infantry division: Reserve
    expect([w.ready[a], w.ready[b], w.ready[t]]).toEqual([0, 0, 2]);
    enqueue(w, { type: 'readiness', unit: a, level: 3 }); step(w); expect(w.ready[a]).toBe(3);
    enqueue(w, { type: 'policy', owner: 0, scope: 1, id: divA, field: 0, value: 1 }); step(w);
    expect([w.ready[a], w.ready[b]]).toEqual([3, 1]); // a was set by hand
    enqueue(w, { type: 'unitReset', owner: 0, unit: a, field: 0 }); step(w); expect(w.ready[a]).toBe(1);
    expect(snapshot(w, 0).policy.length).toBe(2);
  });
  it('a new unit picks up the policy, and policy saves', () => {
    const w = world(); spawn(w, INF); run(w, 12);
    enqueue(w, { type: 'policy', owner: 0, scope: 0, id: 0, field: 1, value: 0 }); step(w); // Silent
    const c = spawn(w, INF); run(w, 12); expect(w.emit[c]).toBe(0);
    const r = fromSave(decodeSave(encodeSave(toSave(w)))); expect(snapshot(r, 0).policy.length).toBe(1);
  });
});
