import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, toSave, fromSave, encodeSave, decodeSave, hashWorld, snapshot, HOLD, DEFEND, PATROL, FREE } from './index.js';
import type { World } from './index.js';

const KM = 1000, ARMOUR = 1, AIRCRAFT = 7;
function line(): World {
  const g = makeGraph(Array.from({ length: 11 }, (_, i) => [i * 10 * KM, 0] as [number, number]), Array.from({ length: 10 }, (_, i) => ({ a: i, b: i + 1, speed: 100 })));
  const w = createWorld(1), adj = buildAdjacency(g);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  return w;
}
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };
const spawn = (w: World, node: number, owner = 0): number => { enqueue(w, { type: 'spawnAt', owner, node, kind: ARMOUR }); step(w); return w.count - 1; };
const stand = (w: World, unit: number, mode: number, extra: Record<string, unknown> = {}): void => { enqueue(w, { type: 'stand', owner: 0, unit, mode, ...extra }); step(w); };
const contactAt = (w: World, x: number): void => { w.contacts.set(0, new Map([[99, { unit: 99, x, y: 0, t: w.tick, level: 3, cat: 0, kind: 1, owner: -1 }]])); };

describe('standing postures', () => {
  it('Hold drives a displaced unit back to its post, and a hands-on move clears the posture', () => {
    const w = line(), u = spawn(w, 0);
    stand(w, u, HOLD, { node: 3 }); run(w, 1000);
    expect(w.node[u]).toBe(3); expect(w.routes[u]).toBeNull();
    enqueue(w, { type: 'moveTo', unit: u, node: 6 }); run(w, 1000);
    expect(w.node[u]).toBe(6); expect(w.standing.has(u)).toBe(false);
  });
  it('Defend answers a hostile contact inside the sector and goes home when it is gone', () => {
    const w = line(), u = spawn(w, 2);
    stand(w, u, DEFEND, { radius: 25000 }); for (let i = 0; i < 700; i++) { contactAt(w, 40 * KM); step(w); }
    expect(w.node[u]).toBe(4); expect(snapshot(w, 0).standOut[0]).toBe(1);
    w.contacts.get(0)?.clear(); run(w, 1200);
    expect(w.node[u]).toBe(2); expect(snapshot(w, 0).standOut[0]).toBe(0);
  });
  it('Defend ignores contacts outside its sector and stale ones', () => {
    const w = line(), u = spawn(w, 2);
    stand(w, u, DEFEND, { radius: 10000 }); contactAt(w, 60 * KM); run(w, 200); expect(w.node[u]).toBe(2);
    for (let i = 0; i < 150; i++) { contactAt(w, 50 * KM); step(w); } expect(w.node[u]).toBe(2); // 50 km from the post is outside a 10 km sector
    contactAt(w, 30 * KM); run(w, 150); expect(w.node[u]).toBe(2); // the contact is 15 minutes old by now: stale
  });
  it('Patrol walks its loop for ever', () => {
    const w = line(), u = spawn(w, 0);
    stand(w, u, PATROL, { points: [0, 3] }); const seen = new Set<number>();
    for (let i = 0; i < 6000; i++) { step(w); seen.add(w.node[u] as number); }
    expect(seen.has(3)).toBe(true); expect(seen.has(0)).toBe(true); expect(w.standing.get(u)?.mode).toBe(PATROL);
  });
  it('refuses aircraft, other nations\' units and a patrol with one waypoint', () => {
    const w = line(), u = spawn(w, 0); enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: AIRCRAFT }); step(w);
    stand(w, w.count - 1, HOLD); expect(w.standing.size).toBe(0);
    enqueue(w, { type: 'stand', owner: 1, unit: u, mode: HOLD }); step(w); expect(w.standing.size).toBe(0);
    stand(w, u, PATROL, { points: [0] }); expect(w.standing.size).toBe(0);
    stand(w, u, HOLD); expect(w.standing.get(u)?.node).toBe(0); stand(w, u, FREE); expect(w.standing.size).toBe(0);
  });
  it('a posture is saved, loaded and part of the hash', () => {
    const w = line(), u = spawn(w, 0); stand(w, u, PATROL, { points: [0, 2, 4] }); run(w, 50);
    const h = hashWorld(w), w2 = fromSave(decodeSave(encodeSave(toSave(w))));
    expect(w2.standing.get(u)?.pts).toEqual([0, 2, 4]);
    stand(w, u, HOLD); expect(hashWorld(w)).not.toBe(h);
  });
  it('the whole company gets the posture when one member is ordered', () => {
    const w = line(), a = spawn(w, 0), b = spawn(w, 0);
    enqueue(w, { type: 'group', owner: 0, units: [a, b], ech: 1 }); step(w); expect(w.forms.size).toBe(1);
    stand(w, a, HOLD, { node: 2 }); expect(w.standing.has(b)).toBe(true);
  });
});
