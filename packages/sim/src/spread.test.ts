import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, snapshot, ENGAGE_M, type World } from './index.js';
import { spreadOf, GROUP_SPREAD } from './spread.js';
import { sightOf } from './comms.js';

const KM = 1000, INF = 2, RECON = 3;
function world(): World {
  const g = makeGraph([0, 50 * KM, 100 * KM].map((x) => [x, 0] as [number, number]), [0, 1].map((k) => ({ a: k, b: k + 1, speed: 80 })));
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  return w;
}
const spawn = (w: World, kind: number, node = 0, owner = 0): number => { enqueue(w, { type: 'spawnAt', owner, node, kind }); step(w); return w.count - 1; };

describe('group spread', () => {
  it('a lone unit gets nothing; each member close by adds sight and reach, capped', () => {
    const w = world(); const a = spawn(w, INF), base = sightOf(w, a);
    expect(spreadOf(w, a).sight).toBe(1);
    const more = [spawn(w, INF), spawn(w, INF), spawn(w, INF)];
    enqueue(w, { type: 'group', owner: 0, units: [a, ...more], ech: 1 }); step(w);
    const s = spreadOf(w, a); expect(s.n).toBe(4); expect(s.sight).toBeCloseTo(1 + 3 * GROUP_SPREAD.sightPerUnit); expect(s.reach).toBeCloseTo(1 + 3 * GROUP_SPREAD.reachPerUnit);
    expect(sightOf(w, a)).toBeCloseTo(base * s.sight);
    const snap = snapshot(w, 0), q = snap.id.indexOf(a); expect(snap.spread[q * 3]).toBe(4); expect(snap.spread[q * 3 + 2]).toBeCloseTo(s.reach);
  });
  it('a recon unit in the group buffs every member on top', () => {
    const w = world(); const a = spawn(w, INF), b = spawn(w, INF), r = spawn(w, RECON);
    enqueue(w, { type: 'group', owner: 0, units: [a, b, r], ech: 1 }); step(w);
    const s = spreadOf(w, a); expect(s.sensor).toBe(true);
    expect(s.sight).toBeCloseTo((1 + 2 * GROUP_SPREAD.sightPerUnit) * GROUP_SPREAD.sensorSight);
  });
  it('a bigger group reaches an enemy a lone unit cannot', () => {
    const fight = (n: number): number => {
      const w = world(); const ids = Array.from({ length: n }, () => spawn(w, INF));
      if (n > 1) { enqueue(w, { type: 'group', owner: 0, units: ids, ech: 1 }); step(w); }
      const e = spawn(w, INF, 0, 1); w.x[e] = (w.x[ids[0] as number] as number) + ENGAGE_M * 1.08; w.tx[e] = w.x[e] as number; w.y[e] = 0; w.ty[e] = 0; w.node[e] = -1;
      for (let k = 0; k < 300; k++) step(w);
      return 100 - (w.str[e] as number);
    };
    expect(fight(1)).toBe(0); expect(fight(4)).toBeGreaterThan(0);
  });
});
