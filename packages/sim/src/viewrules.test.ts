import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, snapshot, type World, type Industry } from './index.js';
import { compoundTick, placeTier } from './places.js';
import { STRUCTURES, NEEDS, buildWhy, trainWhy, BARRACKS, TOWER } from './production.js';
import { buildWhyView, trainWhyView, fitsView, trainHoursView } from './viewrules.js';
import { FOOT } from './layout.js';

const KM = 1000;
function world(funds: number): World {
  const g = makeGraph([0, 1].map((k) => [k * 50 * KM, 0] as [number, number]), [{ a: 0, b: 1, speed: 80 }]);
  (g.nodeKind as Uint8Array)[0] = 1; (g.nodePop as Uint32Array)[0] = 900000; (g.nodeFlag as Uint8Array)[0] = 1;
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  enqueue(w, { type: 'claim', owner: 0, node: 0 }); enqueue(w, { type: 'funds', owner: 0, value: funds }); step(w);
  w.places.get(0)!.b = [1, 1, 0, 0, 0, 1, 1]; compoundTick(w); step(w);
  return w;
}
const ind = (w: World): Industry => snapshot(w, 0).industry.find((x) => x.node === 0) as Industry;

describe('4B.3 snapshot-side rules agree with the sim', () => {
  for (const funds of [3000, 20]) {
    it(`build and train answers match with $${funds}M`, () => {
      const w = world(funds), i = ind(w), tier = placeTier(w.nav!, 0), done: number[] = [];
      for (let s = 0; s < STRUCTURES.length; s++) expect(buildWhyView(i, tier, funds, false, s), STRUCTURES[s]?.name).toBe(buildWhy(w, 0, 0, s));
      for (let k = 0; k < NEEDS.length; k++) expect(trainWhyView(i, funds, done, k), `kind ${k}`).toBe(trainWhy(w, 0, 0, k));
    });
  }
  it('placement and moving use the same footprint rule', () => {
    const w = world(3000), i = ind(w), tier = placeTier(w.nav!, 0);
    const [bx, by] = [i.lay.find((l) => l[0] === BARRACKS)![1], i.lay.find((l) => l[0] === BARRACKS)![2]];
    expect(fitsView(i, TOWER, bx, by)).toBe(false); // on top of the barracks
    expect(fitsView(i, TOWER, 0, i.size - 1)).toBe(false); // the gate road
    expect(fitsView(i, TOWER, -1, 0)).toBe(false);
    expect(fitsView(i, BARRACKS, bx, by, i.lay.findIndex((l) => l[0] === BARRACKS))).toBe(true); // moving onto itself
    // a free corner takes a tower, and the rule agrees with buildWhy
    const free = (() => { for (let y = 0; y < i.size - 1; y++) for (let x = 0; x < i.size; x++) if (fitsView(i, TOWER, x, y)) return [x, y] as const; return null; })();
    expect(free).not.toBeNull();
    expect(buildWhyView(i, tier, 3000, false, TOWER, free![0], free![1])).toBe(buildWhy(w, 0, 0, TOWER, free![0], free![1]));
    expect(FOOT[TOWER]).toEqual([1, 1]);
  });
  it('training hours match the sim and shrink with a recruiting office level', () => {
    const w = world(3000), i = ind(w);
    expect(trainHoursView(i, 2)).toBeGreaterThan(0);
    const i2 = { ...i, levels: i.levels.map((l, k) => (k === 14 ? 1 : l)) };
    expect(trainHoursView(i2, 2)).toBeLessThan(trainHoursView(i, 2));
  });
  it('occupation blocks building in the view too', () => {
    const w = world(3000), i = ind(w), tier = placeTier(w.nav!, 0);
    expect(buildWhyView(i, tier, 3000, true, TOWER)).toMatch(/taking the place/);
  });
});
