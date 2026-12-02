import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute, EDGE_FLAG } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, hashWorld, toSave, fromSave, encodeSave, decodeSave, snapshot, TICK_SECONDS } from './index.js';
import type { World } from './index.js';

const KM = 1000;
/** Attach a graph the way the worker does: the pack's arrays plus a route function. */
function withNav(w: World, g: ReturnType<typeof makeGraph>): void {
  const adj = buildAdjacency(g);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
}
/** Ticks until the unit is idle at its destination (or limit). */
function runUntilIdle(w: World, u: number, limit = 100000): number {
  const start = w.tick;
  while (w.tick - start < limit) { step(w); if (!w.routes[u]) break; }
  return w.tick - start;
}

describe('road movement', () => {
  // ten 10 km legs on a 100 km/h road
  const line = (): ReturnType<typeof makeGraph> => makeGraph(Array.from({ length: 11 }, (_, i) => [i * 10 * KM, 0] as [number, number]), Array.from({ length: 10 }, (_, i) => ({ a: i, b: i + 1, speed: 100 })));

  it('an armoured column covers 100 km at 40 km/h in 2.5 game hours', () => {
    const w = createWorld(1); withNav(w, line());
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: 1 }); step(w);
    enqueue(w, { type: 'moveTo', unit: 0, node: 10 });
    const ticks = runUntilIdle(w, 0);
    expect(Math.abs(ticks * TICK_SECONDS - 2.5 * 3600)).toBeLessThanOrEqual(2 * TICK_SECONDS);
    expect(w.node[0]).toBe(10);
  });

  it('a unit never goes faster than the road allows', () => {
    const g = makeGraph([[0, 0], [60 * KM, 0]], [{ a: 0, b: 1, speed: 30 }]);
    const w = createWorld(1); withNav(w, g);
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: 0 }); step(w);
    enqueue(w, { type: 'moveTo', unit: 0, node: 1 });
    const ticks = runUntilIdle(w, 0);
    expect(ticks * TICK_SECONDS).toBeGreaterThanOrEqual(2 * 3600 - TICK_SECONDS); // 60 km at 30 km/h
  });

  // A to B directly (a bridge, 40 km) or around through C (30 + 30 km)
  const diamond = (): ReturnType<typeof makeGraph> => makeGraph([[0, 0], [40 * KM, 0], [20 * KM, 20 * KM]], [
    { a: 0, b: 1, speed: 80, flags: EDGE_FLAG.bridge }, { a: 0, b: 2, speed: 80, len: 30 * KM }, { a: 2, b: 1, speed: 80, len: 30 * KM },
  ]);

  it('a blown bridge forces a detour', () => {
    const direct = createWorld(1); withNav(direct, diamond());
    enqueue(direct, { type: 'spawnAt', owner: 0, node: 0, kind: 1 }); step(direct); enqueue(direct, { type: 'moveTo', unit: 0, node: 1 });
    const t1 = runUntilIdle(direct, 0);
    const blown = createWorld(1); withNav(blown, diamond());
    enqueue(blown, { type: 'spawnAt', owner: 0, node: 0, kind: 1 }); enqueue(blown, { type: 'blow', edge: 0 }); step(blown); enqueue(blown, { type: 'moveTo', unit: 0, node: 1 });
    const t2 = runUntilIdle(blown, 0);
    expect(t2).toBeGreaterThan(t1 * 1.4); // 60 km instead of 40 km
    expect(blown.node[0]).toBe(1);
  });

  it('blowing the only road blocks the unit', () => {
    const w = createWorld(1); withNav(w, diamond());
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: 1 }); enqueue(w, { type: 'blow', edge: 0 }); enqueue(w, { type: 'blow', edge: 1 }); step(w);
    enqueue(w, { type: 'moveTo', unit: 0, node: 1 }); step(w);
    expect(snapshot(w).state[0]).toBe(2);
    expect(w.node[0]).toBe(0);
  });

  it('a bridge blown ahead of a moving column reroutes it', () => {
    const w = createWorld(1); withNav(w, diamond());
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: 1 }); step(w); enqueue(w, { type: 'moveTo', unit: 0, node: 1 }); step(w);
    for (let i = 0; i < 20; i++) step(w);
    enqueue(w, { type: 'blow', edge: 0 }); runUntilIdle(w, 0);
    expect(w.node[0]).toBe(1);
  });

  it('is deterministic and survives save and reload', () => {
    const mk = (): World => { const w = createWorld(5); withNav(w, line()); enqueue(w, { type: 'spawnAt', owner: 1, node: 0, kind: 1 }); enqueue(w, { type: 'spawnAt', owner: 1, node: 3, kind: 2 }); step(w); enqueue(w, { type: 'moveTo', unit: 0, node: 10 }); enqueue(w, { type: 'moveTo', unit: 1, node: 9 }); return w; };
    const a = mk(), b = mk();
    for (let i = 0; i < 700; i++) { step(a); step(b); }
    expect(hashWorld(a)).toBe(hashWorld(b));
    const c = fromSave(decodeSave(encodeSave(toSave(b)))); withNav(c, line());
    expect(hashWorld(c)).toBe(hashWorld(b));
    for (let i = 0; i < 900; i++) { step(a); step(c); }
    expect(hashWorld(c)).toBe(hashWorld(a));
  });
});

describe('march guide (4B.5)', () => {
  const line = (): ReturnType<typeof makeGraph> => makeGraph(Array.from({ length: 11 }, (_, i) => [i * 10 * KM, 0] as [number, number]), Array.from({ length: 10 }, (_, i) => ({ a: i, b: i + 1, speed: 100 })));
  it('reports the edges left and an arrival time that shrinks as the unit drives', () => {
    const w = createWorld(1); withNav(w, line());
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: 1 }); step(w);
    enqueue(w, { type: 'moveTo', unit: 0, node: 10 }); step(w);
    const a = snapshot(w, 0);
    expect(a.rtOff[1]! - a.rtOff[0]!).toBe(10);
    expect(Math.abs(a.eta[0]! - 2.5 * 3600)).toBeLessThan(60);
    for (let i = 0; i < 3000; i++) step(w);
    const b = snapshot(w, 0);
    expect(b.eta[0]!).toBeLessThan(a.eta[0]! - 1000);
    expect(b.rtOff[1]! - b.rtOff[0]!).toBeLessThan(10);
  });
  it('an idle unit has no guide', () => {
    const w = createWorld(1); withNav(w, line());
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: 1 }); step(w);
    const a = snapshot(w, 0);
    expect(a.eta[0]).toBe(0); expect(a.rtOff[1]).toBe(0); expect(Number.isNaN(a.goal[0])).toBe(true);
  });
});
