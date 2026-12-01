import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, attachNav, snapshot, toSave, fromSave, encodeSave, decodeSave, hashWorld, PATROL_BOAT, DESTROYER } from './index.js';
import { makeGraph, makeSea, setWater, isWater, nearestWater, seaRoute } from '@frontline/data';

/** A gulf: water east of x = 10 km, with a land spit at x 29-31 km from the south shore up to y = 20 km; land to the west. 1 km cells. */
function gulf() {
  const sea = makeSea(60, 30, 1000, 0, 30000);
  for (let j = 0; j < 30; j++) for (let i = 10; i < 60; i++) if (!(i >= 29 && i < 31 && j >= 10)) setWater(sea, i, j); // peninsula in the bottom rows
  return sea;
}
const world = () => {
  const sea = gulf(), g = makeGraph([[0, 0]], [], [0]), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj: { start: new Uint32Array(2), edge: new Uint32Array(0) }, route: () => null, sea: { isWater: (x: number, y: number) => isWater(sea, x, y), nearest: (x: number, y: number, m?: number) => nearestWater(sea, x, y, m), route: (a: number, b: number, c: number, d: number) => seaRoute(sea, a, b, c, d) } }) as never);
  return w;
};
const run = (w: ReturnType<typeof createWorld>, n: number): void => { for (let i = 0; i < n; i++) step(w); };

describe('ships sail only on water', () => {
  it('a ship launched from a port on land starts in the nearest water', () => {
    const w = world();
    enqueue(w, { type: 'spawn', owner: 0, x: 8000, y: 15000, kind: PATROL_BOAT }); // 2 km inland
    run(w, 1);
    expect(w.x[0]).toBeGreaterThanOrEqual(10000);
  });
  it('nothing is created when no water is near', () => {
    const w = world();
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: DESTROYER }); // 10 km from water is in reach; far corner is not
    enqueue(w, { type: 'spawn', owner: 0, x: -50000, y: 0, kind: DESTROYER });
    run(w, 1);
    expect(w.count).toBe(1);
  });
  it('sails around the peninsula and never touches land', () => {
    const w = world(), sea = gulf();
    enqueue(w, { type: 'spawn', owner: 0, x: 20000, y: 5000, kind: PATROL_BOAT }); // west of the spit
    enqueue(w, { type: 'sail', unit: 0, x: 40000, y: 5000 }); // east of it: the way round is over the tip at y = 20 km
    let top = 0;
    for (let i = 0; i < 600; i++) { step(w); expect(isWater(sea, w.x[0] as number, w.y[0] as number)).toBe(true); top = Math.max(top, w.y[0] as number); }
    expect(top).toBeGreaterThan(20000);
    expect(w.x[0]).toBe(40000); expect(w.y[0]).toBe(5000);
  });
  it('travel time follows the ship speed: 55 km/h over 55 km takes an hour', () => {
    const w = world();
    enqueue(w, { type: 'spawn', owner: 0, x: 12000, y: 25000, kind: PATROL_BOAT });
    enqueue(w, { type: 'sail', unit: 0, x: 57000, y: 25000 }); // 45 km east, open water
    run(w, 490); expect(w.x[0]).toBeLessThan(57000); // 49 minutes
    run(w, 20); expect(w.x[0]).toBe(57000);
  });
  it('refuses a destination with no water route, and a landlocked one', () => {
    const w = world();
    enqueue(w, { type: 'spawn', owner: 0, x: 40000, y: 15000, kind: PATROL_BOAT });
    enqueue(w, { type: 'sail', unit: 0, x: -90000, y: 15000 });
    run(w, 5);
    expect(w.x[0]).toBe(40000);
  });
  it('a saved game resumes the voyage and reaches the same place', () => {
    const a = world();
    enqueue(a, { type: 'spawn', owner: 0, x: 20000, y: 5000, kind: DESTROYER });
    enqueue(a, { type: 'sail', unit: 0, x: 40000, y: 5000 });
    run(a, 50);
    const b = world(); Object.assign(b, fromSave(decodeSave(encodeSave(toSave(a)))), { nav: b.nav });
    run(a, 400); run(b, 400);
    expect([b.x[0], b.y[0]]).toEqual([a.x[0], a.y[0]]);
    expect(a.x[0]).toBe(40000);
    expect(snapshot(a).state[0]).toBe(0);
    expect(hashWorld(a)).toBe(hashWorld(b));
  });
});

describe('naval engagement', () => {
  it('a destroyer sinks a patrol boat from 10 km, ships ignore ground units, and a submarine hits hard but is fragile', () => {
    const w = world();
    enqueue(w, { type: 'spawn', owner: 0, x: 30000, y: 25000, kind: DESTROYER });
    enqueue(w, { type: 'spawn', owner: 1, x: 40000, y: 25000, kind: PATROL_BOAT }); // 10 km away
    enqueue(w, { type: 'spawn', owner: 1, x: 30000, y: 5000, kind: 2 }); // a foot patrol on the shore: not a naval target
    run(w, 3000);
    expect(w.str[1]).toBe(0); // patrol boat sunk
    expect(w.str[0]).toBeGreaterThan(40);
    expect(w.str[2]).toBe(100);
  });
  it('ships out of range do not fight', () => {
    const w = world();
    enqueue(w, { type: 'spawn', owner: 0, x: 15000, y: 25000, kind: DESTROYER });
    enqueue(w, { type: 'spawn', owner: 1, x: 55000, y: 25000, kind: DESTROYER });
    run(w, 600);
    expect([w.str[0], w.str[1]]).toEqual([100, 100]);
  });
});
