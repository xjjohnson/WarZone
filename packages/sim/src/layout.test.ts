import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, hashWorld, toSave, fromSave, encodeSave, decodeSave, snapshot, type World } from './index.js';
import { STRUCTURES, BARRACKS, TOWER, DEPOT, RECRUIT, OILWELL, buildWhy, buildHours, unitTicks, MOVE_COST } from './production.js';
import { compoundTick } from './places.js';
import { FOOT, MULTI, sizeOf, fitsAt, instances, hitArea, adjacent, stored, OIL_PER_H, OIL_STORE } from './layout.js';

const KM = 1000, HOUR = 600, FOOT_U = 2;
const run = (w: World, ticks: number): void => { for (let i = 0; i < ticks; i++) step(w); };
function world(funds = 5000): World {
  const g = makeGraph([0, 1, 2].map((k) => [k * 50 * KM, 0] as [number, number]), [0, 1].map((k) => ({ a: k, b: k + 1, speed: 80 })));
  for (let k = 0; k < 2; k++) { (g.nodeKind as Uint8Array)[k] = 1; (g.nodePop as Uint32Array)[k] = 600000 + k; }
  (g.nodeFlag as Uint8Array)[0] = 1;
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  for (let k = 0; k < 2; k++) enqueue(w, { type: 'claim', owner: 0, node: k });
  enqueue(w, { type: 'funds', owner: 0, value: funds }); step(w);
  // a basic set and a layout
  for (const n of [0, 1]) w.places.get(n)!.b = [1, 1, 0, 0, 0, 1, 1];
  compoundTick(w); step(w);
  return w;
}
const lvl = (w: World, n: number, s: number): number => w.places.get(n)!.b?.[s] ?? 0;

describe('4B.1 compound layout', () => {
  it('the catalogue and the layout table agree', () => {
    expect(FOOT.length).toBe(STRUCTURES.length);
    STRUCTURES.forEach((s, i) => expect(MULTI.has(i)).toBe(!!s.multi));
  });
  it('existing structures get a layout inside the walls, none overlapping, and the capital is the bigger grid', () => {
    const w = world(); const p = w.places.get(0)!;
    expect(sizeOf(p)).toBe(12);
    expect(p.lay!.length).toBe(4);
    for (const [i, a] of p.lay!.entries()) expect(fitsAt(p, a.s, a.x, a.y, i)).toBe(true);
    for (const s of [0, 1, 5, 6]) expect(p.lay!.filter((i) => i.s === s).length).toBe(instances(p, s));
  });
  it('a build at a chosen tile lands there; a bad tile is refused', () => {
    const w = world(); const p = w.places.get(0)!;
    expect(buildWhy(w, 0, 0, TOWER, 99, 0)).toMatch(/does not fit/);
    const taken = p.lay![0]!; expect(buildWhy(w, 0, 0, TOWER, taken.x, taken.y)).toMatch(/does not fit/);
    expect(buildWhy(w, 0, 0, TOWER, 0, 10)).toBeNull();
    enqueue(w, { type: 'build', owner: 0, node: 0, structure: TOWER, x: 0, y: 10 }); step(w);
    expect(buildWhy(w, 0, 0, TOWER, 0, 10)).toMatch(/one at a time/);
    run(w, buildHours(TOWER, 1) * HOUR + 40);
    expect(lvl(w, 0, TOWER)).toBe(1);
    expect(p.lay!.some((i) => i.s === TOWER && i.x === 0 && i.y === 10)).toBe(true);
  });
  it('move and demolish obey footprints, cost and refund', () => {
    const w = world(); const p = w.places.get(0)!, f0 = w.funds.get(0)!;
    const b = p.lay!.find((i) => i.s === BARRACKS)!, [bw] = FOOT[BARRACKS]!;
    enqueue(w, { type: 'moveStruct', owner: 0, node: 0, structure: BARRACKS, index: 0, x: 11, y: 0 }); step(w); // runs off the right wall
    expect(b.x === 11).toBe(false); expect(w.funds.get(0)).toBe(f0);
    const spot = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((y) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((x) => [x, y] as const)).find(([x, y]) => fitsAt(p, BARRACKS, x, y, p.lay!.indexOf(b)))!;
    enqueue(w, { type: 'moveStruct', owner: 0, node: 0, structure: BARRACKS, index: 0, x: spot[0], y: spot[1] }); step(w);
    expect([b.x, b.y]).toEqual([spot[0], spot[1]]); expect(w.funds.get(0)).toBeCloseTo(f0 - MOVE_COST, 0); expect(bw).toBe(3);
    const f1 = w.funds.get(0)!;
    enqueue(w, { type: 'demolish', owner: 0, node: 0, structure: 6, index: 0 }); step(w);
    expect(lvl(w, 0, 6)).toBe(0); expect(p.lay!.some((i) => i.s === 6)).toBe(false); expect(w.funds.get(0)).toBeGreaterThan(f1);
  });
  it('a shell on a known tile damages exactly the structures in its area, and depots blow up their neighbours', () => {
    const w = world(); const p = w.places.get(0)!;
    p.lay = [{ s: TOWER, x: 0, y: 0, hp: 100 }, { s: TOWER, x: 1, y: 0, hp: 100 }, { s: TOWER, x: 8, y: 8, hp: 100 }, { s: DEPOT, x: 4, y: 4, hp: 100 }, { s: 12, x: 10, y: 4, hp: 100 }, { s: TOWER, x: 7, y: 4, hp: 100 }];
    p.b = [0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0, 0, 1, 1];
    hitArea(p, 0, 0, 1, 40);
    expect(p.lay.map((i) => Math.round(i.hp))).toEqual([60, 80, 100, 100, 100, 100]); // the far ones are untouched, the nearer one hurt more
    hitArea(p, 4, 4, 0, 200); // the depot is destroyed and its neighbour within 2 tiles of it takes the blast
    expect(p.lay.some((i) => i.s === DEPOT)).toBe(false); expect(p.b[DEPOT]).toBe(0);
    expect(p.lay.find((i) => i.x === 7)!.hp).toBe(70); // next to the depot: the blast takes 30
    expect(p.lay.find((i) => i.s === 12)!.hp).toBe(100); // the radar post is 4 tiles from the depot's edge: out of range
    expect(p.lay.find((i) => i.x === 8)!.hp).toBe(100);
  });
  it('wells fill their store by the hour and Collect banks it', () => {
    const w = world(); const p = w.places.get(1)!;
    p.b![OILWELL] = 2; compoundTick(w); expect(p.lay!.filter((i) => i.s === OILWELL).length).toBe(2);
    const f = w.funds.get(0)!; run(w, 3 * HOUR);
    expect(stored(p)).toBeCloseTo(2 * 4 * OIL_PER_H, 1); // three hours of the run plus the hour of the manual tick above
    enqueue(w, { type: 'collect', owner: 0, node: 1 }); step(w);
    expect(stored(p)).toBe(0); expect(w.funds.get(0)!).toBeGreaterThan(f + 2);
    run(w, 80 * HOUR); expect(stored(p)).toBeLessThanOrEqual(2 * OIL_STORE);
    const before = w.funds.get(0)!; enqueue(w, { type: 'collectAll', owner: 0 }); step(w); expect(w.funds.get(0)!).toBeGreaterThan(before + 20);
  });
  it('barracks next to a recruiting office train faster', () => {
    const w = world(); const p = w.places.get(1)!;
    p.b![RECRUIT] = 1; compoundTick(w);
    const bar = p.lay!.find((i) => i.s === BARRACKS)!, rec = p.lay!.find((i) => i.s === RECRUIT)!;
    rec.x = bar.x + FOOT[BARRACKS]![0] + 5; rec.y = 0; bar.x = 0; bar.y = 0; rec.x = 6; rec.y = 0; expect(adjacent(p, BARRACKS, RECRUIT)).toBe(false);
    const apart = unitTicks(p, FOOT_U); rec.x = 3; rec.y = 0; expect(adjacent(p, BARRACKS, RECRUIT)).toBe(true);
    expect(unitTicks(p, FOOT_U) / apart).toBeCloseTo(0.9, 2);
  });
  it('snapshot carries the layout and a save restores it', () => {
    const w = world(); enqueue(w, { type: 'build', owner: 0, node: 0, structure: TOWER, x: 0, y: 10 }); run(w, 10);
    const ind = snapshot(w, 0).industry.find((x) => x.node === 0)!;
    expect(ind.size).toBe(12); expect(ind.lay.length).toBe(4); expect(ind.site).toEqual([TOWER, 0, 10]);
    const w2 = fromSave(decodeSave(encodeSave(toSave(w, 'test')))); w2.nav = w.nav;
    expect(hashWorld(w2)).toBe(hashWorld(w)); run(w, 2000); run(w2, 2000); expect(hashWorld(w2)).toBe(hashWorld(w));
    expect(w2.places.get(0)!.lay).toEqual(w.places.get(0)!.lay);
  });
});
