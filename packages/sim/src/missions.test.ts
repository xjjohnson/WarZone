import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, snapshot, hashWorld, toSave, fromSave, encodeSave, decodeSave, type World } from './index.js';
import { MISSION_MAX } from './missions.js';

const HOUR = 600;
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };
function world(): World {
  const g = makeGraph([0, 1, 2].map((k) => [k * 50000, 0] as [number, number]), [0, 1].map((k) => ({ a: k, b: k + 1, speed: 80 })));
  (g.nodeKind as Uint8Array)[0] = 1; (g.nodePop as Uint32Array)[0] = 100000;
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  enqueue(w, { type: 'claim', owner: 0, node: 0 }); enqueue(w, { type: 'funds', owner: 0, value: 100 }); run(w, 20);
  return w;
}
describe('missions', () => {
  it('three missions are offered, each with progress and a money reward', () => {
    const w = world(); const m = snapshot(w, 0).missions;
    expect(m.length).toBe(MISSION_MAX);
    expect(new Set(m.map((x) => x.kind)).size).toBe(MISSION_MAX);
    for (const x of m) { expect(x.have).toBe(0); expect(x.reward).toBeGreaterThan(0); }
  });
  it('finishing one pays its reward and a new one comes after an hour', () => {
    const w = world(); const before = w.funds.get(0)!;
    const fieldKind = snapshot(w, 0).missions.find((x) => x.kind === 1)!;
    for (let i = 0; i < fieldKind.need; i++) enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: 2 });
    run(w, 30);
    expect(w.funds.get(0)!).toBeGreaterThan(before + fieldKind.reward - 1); // minus nothing: upkeep is hourly
    expect(snapshot(w, 0).missions.length).toBe(MISSION_MAX - 1);
    run(w, HOUR + 30);
    expect(snapshot(w, 0).missions.length).toBe(MISSION_MAX);
  });
  it('skipping drops a mission, nations without a treasury get none, and saves round-trip', () => {
    const w = world(); enqueue(w, { type: 'skipMission', owner: 0, index: 0 }); run(w, 3);
    expect(snapshot(w, 0).missions.length).toBe(MISSION_MAX - 1);
    expect(snapshot(w, 1).missions.length).toBe(0);
    const r = fromSave(decodeSave(encodeSave(toSave(w)))); r.nav = w.nav; expect(hashWorld(r)).toBe(hashWorld(w));
  });
});
