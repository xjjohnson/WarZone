import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, attachNav, placeAt, toSave, fromSave, encodeSave, decodeSave, hashWorld, CAPTURE_TICKS, REVOLT_TICKS, type World } from './index.js';
import { makeGraph } from '@frontline/data';

const FOOT = 2;
function city(): World {
  const g = makeGraph([[0, 0]], [], [100]), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj: { start: new Uint32Array(2), edge: new Uint32Array(0) }, route: () => null }) as never);
  enqueue(w, { type: 'claim', owner: 0, node: 0 });
  return w;
}
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };

describe('places: integrity, capture, revolt, rebuild', () => {
  it('an unopposed hostile unit takes the place after the occupation time', () => {
    const w = city();
    enqueue(w, { type: 'spawn', owner: 1, x: 1000, y: 0, kind: FOOT });
    run(w, CAPTURE_TICKS - 50); expect(placeAt(w, 0)?.owner).toBe(0);
    run(w, 100); expect(placeAt(w, 0)?.owner).toBe(1);
    expect(placeAt(w, 0)?.integrity).toBeLessThan(100); // some burned in the handover
  });
  it('fighting at the place wears Integrity down, and a garrison stops the capture', () => {
    const w = city();
    for (let i = 0; i < 4; i++) { enqueue(w, { type: 'spawn', owner: 0, x: -500, y: i * 20, kind: FOOT }); enqueue(w, { type: 'spawn', owner: 1, x: 1000, y: i * 20, kind: FOOT }); }
    for (let i = 0; i < 4; i++) enqueue(w, { type: 'move', unit: 4 + i, x: -90000, y: 0 }); // attackers press on
    run(w, 600);
    const p = placeAt(w, 0)!;
    expect(p.integrity).toBeLessThan(100);
    expect(p.owner).toBe(0);
  });
  it('a captured place with no garrison for a day revolts back to its first owner', () => {
    const w = city();
    enqueue(w, { type: 'spawn', owner: 1, x: 1000, y: 0, kind: FOOT });
    run(w, CAPTURE_TICKS + 50); expect(placeAt(w, 0)?.owner).toBe(1);
    enqueue(w, { type: 'move', unit: 0, x: 400000, y: 0 }); // the occupier marches away (a long way: speed is slow in the test world)
    w.x[0] = 400000; w.tx[0] = 400000;
    run(w, REVOLT_TICKS + 100);
    expect(placeAt(w, 0)?.owner).toBe(0);
  });
  it('a taken place starts Unsettled at half taxes; a garrison settles it and it then becomes Secured', () => {
    const w = city();
    for (let i = 0; i < 4; i++) enqueue(w, { type: 'spawn', owner: 1, x: 1000 + i * 50, y: 0, kind: FOOT });
    run(w, CAPTURE_TICKS + 50);
    const p = placeAt(w, 0)!; expect(p.owner).toBe(1); expect(p.un).toBeGreaterThanOrEqual(30); expect(p.un).toBeLessThanOrEqual(60);
    const u0 = p.un as number; run(w, 600); expect(p.un as number).toBeLessThan(u0); // four platoons stand there: it calms
    run(w, 600 * 40); expect(p.un).toBeUndefined();
  });
  it('an unsettled place with nobody in it rises and goes back to its first owner', () => {
    const w = city();
    enqueue(w, { type: 'spawn', owner: 1, x: 1000, y: 0, kind: FOOT });
    run(w, CAPTURE_TICKS + 50); w.x[0] = 400000; w.tx[0] = 400000;
    run(w, 600 * 14); expect(placeAt(w, 0)?.owner).toBe(0); expect(placeAt(w, 0)?.un).toBeUndefined();
  });
  it('a damaged place rebuilds slowly when quiet and saves round-trip', () => {
    const w = city(); run(w, 1); placeAt(w, 0)!.integrity = 40;
    run(w, 14400);
    expect(placeAt(w, 0)!.integrity).toBeGreaterThan(44); expect(placeAt(w, 0)!.integrity).toBeLessThan(46);
    const r = fromSave(decodeSave(encodeSave(toSave(w))));
    expect(placeAt(r, 0)?.integrity).toBeCloseTo(placeAt(w, 0)!.integrity, 3);
    expect(hashWorld(r)).toBe(hashWorld(w));
  });
});
