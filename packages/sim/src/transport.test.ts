import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, snapshot, toSave, fromSave, encodeSave, decodeSave, hashWorld, MIGRATE, CARRIERS, boardWhy, TRANSPORT_HELI, TRANSPORT_AIR, type World } from './index.js';

const TRUCK = 0, ARMOUR = 1, FOOT = 2, KM = 1000;
function withNav(w: World, g: ReturnType<typeof makeGraph>): void {
  const adj = buildAdjacency(g);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
}
/** A straight road of 50 km in 5 km steps; node 0 is an airfield when `field` is set. */
function line(field = false): ReturnType<typeof makeGraph> {
  const g = makeGraph(Array.from({ length: 11 }, (_, i) => [i * 5 * KM, 0] as [number, number]), Array.from({ length: 10 }, (_, i) => ({ a: i, b: i + 1, speed: 90 })));
  if (field) g.nodeKind[0] = 4;
  return g;
}
const run = (w: World, n: number): void => { for (let t = 0; t < n; t++) step(w); };

describe('transport and airlift', () => {
  it('a foot patrol in a truck reaches a town 50 km away far sooner than on foot', () => {
    const w = createWorld(1); withNav(w, line());
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: TRUCK }); enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: FOOT }); enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: FOOT }); step(w);
    enqueue(w, { type: 'board', unit: 1, carrier: 0 }); step(w);
    expect(w.carrier[1]).toBe(0);
    run(w, (CARRIERS[TRUCK] as { load: number }).load);
    enqueue(w, { type: 'moveTo', unit: 0, node: 10 });
    enqueue(w, { type: 'moveTo', unit: 2, node: 10 });
    let truckAt = -1;
    for (let t = 0; t < 1000 && truckAt < 0; t++) { step(w); if (w.node[0] === 10 && !w.routes[0]) truckAt = t; }
    expect(truckAt).toBeGreaterThan(0); expect(truckAt).toBeLessThan(500); // about 45 minutes at 70 km/h, against 10 hours on foot
    expect(w.x[1]).toBe(w.x[0]); // the passenger rode along
    expect(w.x[2] as number).toBeLessThan(10 * KM); // the patrol on foot is still on the road
    enqueue(w, { type: 'unload', unit: 0 }); run(w, (CARRIERS[TRUCK] as { unload: number }).unload + 1);
    expect(w.carrier[1]).toBe(-1); expect(w.node[1]).toBe(10);
    enqueue(w, { type: 'moveTo', unit: 1, node: 9 }); run(w, 5);
    expect(w.x[1] as number).toBeLessThan(50 * KM);
  });
  it('a truck has two slots and carries only foot troops', () => {
    const w = createWorld(1); withNav(w, line());
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: TRUCK });
    for (let k = 0; k < 3; k++) enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: FOOT });
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); step(w);
    for (const u of [1, 2, 3, 4]) enqueue(w, { type: 'board', unit: u, carrier: 0 });
    step(w);
    expect([...w.carrier.subarray(0, 5)]).toEqual([-1, 0, 0, -1, -1]);
    expect(boardWhy(w, 3, 0)).toBe('no room left');
    expect(boardWhy(w, 4, 0)).toMatch(/cannot carry/);
  });
  it('passengers hide inside, take no orders and share the fate of their carrier', () => {
    const w = createWorld(1); withNav(w, line());
    enqueue(w, { type: 'spawnAt', owner: 0, node: 5, kind: TRUCK }); enqueue(w, { type: 'spawnAt', owner: 0, node: 5, kind: FOOT }); step(w);
    enqueue(w, { type: 'board', unit: 1, carrier: 0 }); step(w);
    enqueue(w, { type: 'moveTo', unit: 1, node: 0 }); step(w);
    expect(w.routes[1]).toBeNull();
    expect(snapshot(w, 0).sight[1]).toBe(0);
    w.str[0] = 40; step(w);
    expect(w.str[1]).toBe(40);
    w.str[0] = 0; step(w);
    expect(w.str[1]).toBe(0);
  });
  it('a transport aircraft loads armour only at an airfield and flies it there', () => {
    const w = createWorld(1); withNav(w, line(true));
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: TRANSPORT_AIR }); enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR });
    enqueue(w, { type: 'spawn', owner: 0, x: 25 * KM, y: 0, kind: TRANSPORT_AIR }); enqueue(w, { type: 'spawnAt', owner: 0, node: 5, kind: ARMOUR }); step(w);
    expect(boardWhy(w, 3, 2)).toBe('not at an airfield');
    enqueue(w, { type: 'board', unit: 1, carrier: 0 }); step(w);
    expect(w.carrier[1]).toBe(0);
    run(w, (CARRIERS[TRANSPORT_AIR] as { load: number }).load);
    enqueue(w, { type: 'fly', unit: 0, x: 400 * KM, y: 0, alt: 9000 }); run(w, 120);
    expect(w.x[1]).toBe(w.x[0]); expect(w.x[0] as number).toBeGreaterThan(100 * KM);
    enqueue(w, { type: 'unload', unit: 0 }); run(w, 400);
    expect(w.carrier[1]).toBe(0); // no airfield there: it cannot unload
  });
  it('a helicopter carries a foot patrol across country and lets it off on open ground', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: TRANSPORT_HELI }); enqueue(w, { type: 'spawn', owner: 0, x: 500, y: 0, kind: FOOT }); step(w);
    enqueue(w, { type: 'board', unit: 1, carrier: 0 }); run(w, (CARRIERS[TRANSPORT_HELI] as { load: number }).load + 1);
    enqueue(w, { type: 'fly', unit: 0, x: 30 * KM, y: 0, alt: 300 }); run(w, 100);
    enqueue(w, { type: 'unload', unit: 0 }); run(w, (CARRIERS[TRANSPORT_HELI] as { unload: number }).unload + 1);
    expect(w.carrier[1]).toBe(-1); expect(w.x[1]).toBe(30 * KM); expect(w.xc[1]).toBe(1);
  });
  it('loaded units survive a save, and old saves load with nobody aboard', () => {
    const w = createWorld(1); withNav(w, line());
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: TRUCK }); enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: FOOT }); step(w);
    enqueue(w, { type: 'board', unit: 1, carrier: 0 }); run(w, 3);
    const back = fromSave(decodeSave(encodeSave(toSave(w)))); withNav(back, line());
    expect(hashWorld(back)).toBe(hashWorld(w));
    const s = toSave(w) as unknown as Record<string, unknown>; delete s.carrier; delete s.busy; delete s.unloading; s.v = 9;
    const old = (MIGRATE[9] as (x: never) => { carrier: number[] })(s as never);
    expect(old.carrier).toEqual([-1, -1]);
  });
});
