import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, attachNav, placeAt, type World } from './index.js';
import { scoutView } from './scout.js';
import { makeGraph } from '@frontline/data';

const KM = 1000;
// node 0 is the viewer's town; node 1 is an enemy town 30 km east
function setup(): World {
  const pts: [number, number][] = [[0, 0], [30 * KM, 0]];
  const g = makeGraph(pts, [], pts.map(() => 100)), w = createWorld(1);
  attachNav(w, Object.assign(g, { nodeKind: Uint8Array.from([2, 2]), nodePop: Uint32Array.from([7000, 7000]), nodeFlag: new Uint8Array(2), nodeState: Uint8Array.from([0, 1]), stateAt: () => 0, adj: { start: new Uint32Array(3), edge: new Uint32Array(0) } }) as never);
  enqueue(w, { type: 'hold', owner: 0, state: 0, held: true }); enqueue(w, { type: 'hold', owner: 1, state: 1, held: true });
  step(w);
  (placeAt(w, 1) as { b?: number[] }).b = [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1];
  return w;
}

describe('scouting enemy places', () => {
  it('shows nothing without a sensor close enough', () => {
    const w = setup(); step(w);
    expect(scoutView(w, 0).find((s) => s.node === 1)).toBeUndefined();
  });
  it('a recon unit next to a place identifies its structures', () => {
    const w = setup();
    enqueue(w, { type: 'spawn', owner: 0, x: 29 * KM, y: 0, kind: 3 }); step(w);
    const s = scoutView(w, 0).find((x) => x.node === 1);
    expect(s?.level).toBe(3); expect(s?.levels[0]).toBe(2); expect(s?.levels[12]).toBe(1); expect(s?.total).toBe(3);
  });
  it('an agent in the place knows everything, a far unit nothing', () => {
    const w = setup();
    enqueue(w, { type: 'funds', owner: 0, value: 100 }); enqueue(w, { type: 'agent', owner: 0, target: 1, node: 1, mode: 'observe', cover: 90 }); step(w);
    expect(scoutView(w, 0).find((x) => x.node === 1)?.level).toBe(3);
  });
  it('never reports your own places', () => {
    const w = setup(); expect(scoutView(w, 0).some((x) => x.node === 0)).toBe(false);
  });
});
