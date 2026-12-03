import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, toSave, fromSave, snapshot, catchUp, type World } from './index.js';
import { BARRACKS, buildHours } from './production.js';
import { F_BUILT, F_TRAINED, F_GAINED, F_LOST, FEED_MAX, postFeed } from './feed.js';

const KM = 1000, HOUR = 600, FOOT = 2;
function world(): World {
  const g = makeGraph([0, 1, 2].map((k) => [k * 50 * KM, 0] as [number, number]), [0, 1].map((k) => ({ a: k, b: k + 1, speed: 80 })));
  (g.nodeKind as Uint8Array)[0] = 1; (g.nodePop as Uint32Array)[0] = 100000;
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  enqueue(w, { type: 'claim', owner: 0, node: 0 }); enqueue(w, { type: 'funds', owner: 0, value: 1000 }); step(w);
  return w;
}

describe('news feed log', () => {
  it('logs a finished structure and a trained unit, also through away catch-up', () => {
    const w = world(); step(w);
    enqueue(w, { type: 'build', owner: 0, node: 0, structure: BARRACKS }); step(w);
    catchUp(w, buildHours(BARRACKS, 1) * HOUR + 50);
    const built = w.feed.filter((f) => f.kind === F_BUILT);
    expect(built.length).toBe(1); expect(built[0]).toMatchObject({ owner: 0, node: 0, a: BARRACKS, b: 1 });
    enqueue(w, { type: 'train', owner: 0, node: 0, kind: FOOT }); step(w);
    catchUp(w, 30 * HOUR);
    expect(w.feed.some((f) => f.kind === F_TRAINED && f.a === FOOT)).toBe(true);
  });
  it('logs a place changing hands for both sides, and only the viewer sees their own lines', () => {
    const w = world(); step(w); step(w);
    const n0 = w.feed.length;
    w.places.get(0)!.owner = 1; step(w);
    expect(w.feed.slice(n0).map((f) => [f.kind, f.owner])).toEqual([[F_GAINED, 1], [F_LOST, 0]]);
    const s = snapshot(w, 0);
    expect(s.feed.every((f) => f.owner === 0)).toBe(true); expect(s.feed.some((f) => f.kind === F_LOST)).toBe(true);
  });
  it('is kept in a save, an old save starts empty, and the log is capped', () => {
    const w = world(); postFeed(w, F_BUILT, 0, 0, 1, 1);
    expect(fromSave(toSave(w)).feed.length).toBe(1);
    const old = toSave(w) as unknown as { feed?: unknown }; delete old.feed;
    expect(fromSave(old as never).feed).toEqual([]);
    for (let i = 0; i < FEED_MAX + 20; i++) postFeed(w, F_BUILT, 0, 0, 1, 1);
    expect(w.feed.length).toBe(FEED_MAX);
  });
});
