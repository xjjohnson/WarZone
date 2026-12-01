import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute, EDGE_FLAG } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, hashWorld, toSave, fromSave, encodeSave, decodeSave, snapshot, inSupply, ENGINEER, WORK_TICKS, SUPPLY_KM } from './index.js';
import type { World } from './index.js';

const KM = 1000, ARMOUR = 1, TRUCK = 0;
function withNav(w: World, g: ReturnType<typeof makeGraph>): void {
  const adj = buildAdjacency(g);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
}
const run = (w: World, ticks: number): void => { for (let i = 0; i < ticks; i++) step(w); };
const HOUR = 600; // ticks in a game hour

/** depot(0) - 50 km - town(1) - 50 km pass edge - summit(2, 3300 m) - 50 km - far side(3). */
const passRoad = (): ReturnType<typeof makeGraph> => makeGraph([[0, 0], [50 * KM, 0], [100 * KM, 0], [150 * KM, 0]], [
  { a: 0, b: 1, speed: 80 }, { a: 1, b: 2, speed: 60, flags: EDGE_FLAG.pass }, { a: 2, b: 3, speed: 60 },
], [100, 1500, 3300, 1500]);

describe('supply', () => {
  it('cutting the pass starves a unit on the far side', () => {
    const w = createWorld(1); w.startDay = 200; withNav(w, passRoad());
    enqueue(w, { type: 'depot', owner: 0, node: 0 }); enqueue(w, { type: 'spawnAt', owner: 0, node: 3, kind: ARMOUR }); step(w); run(w, 10);
    expect(inSupply(w, 0)).toBe(true);
    run(w, 30 * HOUR); expect(w.sup[0]).toBe(100);
    enqueue(w, { type: 'blow', edge: 1 }); run(w, 11);
    expect(inSupply(w, 0)).toBe(false);
    run(w, 10 * HOUR); expect(w.sup[0]).toBeLessThan(85); // rations: about two days carried, eaten at 2 % an hour
    run(w, 45 * HOUR); expect(w.sup[0]).toBe(0);
    expect(snapshot(w, 0).sup[0]).toBe(0);
  });

  it('supply reach stops at the supply radius', () => {
    const w = createWorld(1); w.startDay = 200;
    withNav(w, makeGraph([[0, 0], [(SUPPLY_KM - 10) * KM, 0], [(SUPPLY_KM + 10) * KM, 0]], [{ a: 0, b: 1, speed: 100 }, { a: 1, b: 2, speed: 100 }]));
    enqueue(w, { type: 'depot', owner: 0, node: 0 }); enqueue(w, { type: 'spawnAt', owner: 0, node: 1, kind: TRUCK }); enqueue(w, { type: 'spawnAt', owner: 0, node: 2, kind: TRUCK }); step(w); run(w, 10);
    expect([inSupply(w, 0), inSupply(w, 1)]).toEqual([true, false]);
  });

  it('a loaded column is slower and burns more fuel over a high pass than on the plains', () => {
    const trip = (up: number): { ticks: number; fuel: number } => {
      const w = createWorld(1); w.startDay = 200;
      withNav(w, makeGraph([[0, 0], [60 * KM, 0]], [{ a: 0, b: 1, speed: 80, up }]));
      enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); step(w); enqueue(w, { type: 'moveTo', unit: 0, node: 1 });
      let t = 0; while (t < 100000) { step(w); t++; if (!w.routes[0]) break; }
      return { ticks: t, fuel: 100 - (w.fuel[0] as number) };
    };
    const plains = trip(0), pass = trip(1500);
    expect(pass.ticks).toBeGreaterThan(plains.ticks * 1.05);
    expect(pass.fuel).toBeGreaterThan(plains.fuel * 1.2);
  });

  it('a unit out of supply runs dry about 300 km out and stalls', () => {
    const w = createWorld(1); w.startDay = 200;
    withNav(w, makeGraph([[0, 0], [400 * KM, 0]], [{ a: 0, b: 1, speed: 100 }]));
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); step(w); enqueue(w, { type: 'moveTo', unit: 0, node: 1 });
    run(w, 40 * HOUR);
    expect(w.fuel[0]).toBe(0);
    expect(w.routes[0]).not.toBeNull();
    expect(w.along[0]).toBeGreaterThan(295 * KM); expect(w.along[0]).toBeLessThan(305 * KM);
  });
});

describe('seasons and engineers', () => {
  it('a high pass closes in winter, and an engineer team clears it in six game hours', () => {
    const w = createWorld(1); w.startDay = 320; withNav(w, passRoad()); // Nov 17
    enqueue(w, { type: 'spawnAt', owner: 0, node: 1, kind: TRUCK }); enqueue(w, { type: 'spawnAt', owner: 0, node: 1, kind: ENGINEER }); step(w);
    expect(snapshot(w, 0).closed).toEqual([1]);
    enqueue(w, { type: 'moveTo', unit: 0, node: 3 }); step(w);
    expect(snapshot(w, 0).state[0]).toBe(2); // no way through
    enqueue(w, { type: 'work', unit: 1, edge: 1 }); run(w, WORK_TICKS.snow - 5);
    expect(snapshot(w, 0).closed).toEqual([1]);
    run(w, 10);
    expect(snapshot(w, 0).closed).toEqual([]);
    enqueue(w, { type: 'moveTo', unit: 0, node: 3 }); step(w);
    expect(snapshot(w, 0).state[0]).toBe(1);
  });

  it('the pass reopens by itself in spring and ignores lower passes', () => {
    const w = createWorld(1); w.startDay = 133; withNav(w, passRoad()); // May 14
    step(w); expect(w.closedNow.size).toBe(1);
    run(w, 3 * 24 * HOUR); expect(w.closedNow.size).toBe(0);
    const low = createWorld(1); low.startDay = 330;
    withNav(low, makeGraph([[0, 0], [50 * KM, 0]], [{ a: 0, b: 1, flags: EDGE_FLAG.pass }], [100, 2400]));
    step(low); expect(low.closedNow.size).toBe(0);
  });

  it('blowing a tunnel cuts the road and a rebuild restores it after 72 game hours', () => {
    const w = createWorld(1); w.startDay = 200;
    withNav(w, makeGraph([[0, 0], [10 * KM, 0], [20 * KM, 0]], [{ a: 0, b: 1 }, { a: 1, b: 2, flags: EDGE_FLAG.tunnel }]));
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); enqueue(w, { type: 'spawnAt', owner: 0, node: 1, kind: ENGINEER }); enqueue(w, { type: 'blow', edge: 1 }); step(w);
    enqueue(w, { type: 'moveTo', unit: 0, node: 2 }); step(w);
    expect(snapshot(w, 0).state[0]).toBe(2);
    enqueue(w, { type: 'work', unit: 1, edge: 1 }); run(w, WORK_TICKS.tunnel - 5);
    expect(w.blown.has(1)).toBe(true);
    run(w, 10);
    expect(w.blown.has(1)).toBe(false);
  });

  it('is deterministic and survives save and reload mid-work', () => {
    const mk = (): World => {
      const w = createWorld(9); w.startDay = 320; withNav(w, passRoad());
      enqueue(w, { type: 'depot', owner: 0, node: 0 }); enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ENGINEER }); enqueue(w, { type: 'spawnAt', owner: 0, node: 1, kind: TRUCK }); step(w);
      enqueue(w, { type: 'work', unit: 0, edge: 1 }); return w;
    };
    const a = mk(), b = mk();
    run(a, 2000); run(b, 2000);
    expect(hashWorld(a)).toBe(hashWorld(b));
    const c = fromSave(decodeSave(encodeSave(toSave(b)))); withNav(c, passRoad());
    expect(hashWorld(c)).toBe(hashWorld(b));
    run(a, 3000); run(c, 3000);
    expect(hashWorld(c)).toBe(hashWorld(a));
    expect(a.opened.has(1)).toBe(true);
  });
});
