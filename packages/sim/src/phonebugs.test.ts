import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, snapshot, capitalOf, type World } from './index.js';

const KM = 1000, SAM = 9, RADAR = 14, ARMOUR = 1;
/** A chain of nodes 50 km apart with the state of node k set by `states`; the first three are core cities. */
function chain(n: number, states: number[]): World {
  const g = makeGraph(Array.from({ length: n }, (_, k) => [k * 50 * KM, 0] as [number, number]), Array.from({ length: n - 1 }, (_, k) => ({ a: k, b: k + 1, speed: 80 })));
  for (let k = 0; k < n; k++) { (g.nodeKind as Uint8Array)[k] = 1; (g.nodePop as Uint32Array)[k] = k < 3 ? 600000 : 20000; (g.nodeState as Uint8Array)[k] = states[k] as number; }
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  return w;
}

describe('phone test bugs (2026-12-02)', () => {
  it('a SAM battery or radar ordered to move stays put with finite coordinates (it used to turn into NaN and freeze the map drawing)', () => {
    const w = chain(6, [0, 0, 0, 1, 1, 1]);
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: SAM });
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: RADAR });
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR });
    step(w);
    for (const u of [0, 1, 2]) { enqueue(w, { type: 'moveTo', unit: u, node: 5 }); enqueue(w, { type: 'move', unit: u, x: 9e5, y: 0 }); }
    for (let i = 0; i < 6000; i++) step(w); // ten game hours, across the state border at node 2 to 3
    const s = snapshot(w, 0);
    for (let i = 0; i < s.count; i++) {
      expect(Number.isFinite(s.pos[i * 2] as number)).toBe(true);
      expect(Number.isFinite(s.pos[i * 2 + 1] as number)).toBe(true);
      expect(Number.isFinite(s.sight[i] as number)).toBe(true);
    }
    expect(s.pos[0]).toBe(0); expect(s.pos[2]).toBe(0); // the SAM and the radar did not leave node 0
    expect((s.pos[4] as number)).toBeGreaterThan(0); // the armoured column did drive
  });

  it('a column driving across a state border keeps finite positions, with a second nation holding the far state', () => {
    const w = chain(6, [0, 0, 0, 1, 1, 1]);
    enqueue(w, { type: 'hold', owner: 0, state: 0, held: true });
    enqueue(w, { type: 'hold', owner: 1, state: 1, held: true });
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR });
    enqueue(w, { type: 'spawnAt', owner: 1, node: 4, kind: ARMOUR });
    step(w);
    enqueue(w, { type: 'moveTo', unit: 0, node: 5 });
    for (let i = 0; i < 4000; i++) step(w);
    const s = snapshot(w, 0);
    for (let i = 0; i < s.count; i++) expect(Number.isFinite(s.pos[i * 2] as number)).toBe(true);
  });

  it('holding a state gives you a national capital at once, not an hour later', () => {
    const w = chain(6, [0, 0, 0, 1, 1, 1]);
    for (let i = 0; i < 5; i++) step(w); // game already running: the hourly tick is not about to fire
    enqueue(w, { type: 'hold', owner: 0, state: 0, held: true });
    step(w);
    expect(capitalOf(w, 0)).toBeDefined();
    expect(w.places.get(capitalOf(w, 0) as number)!.cmp).toBe(1); // and it has a compound to enter
  });
});
