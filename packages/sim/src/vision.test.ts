import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, contactsOf, snapshot, toSave, fromSave, encodeSave, decodeSave, FIGHTER, SPECIAL_FORCES, EW, type World } from './index.js';
import { buildWhy, RADARPOST } from './production.js';
import { BUBBLE_M, FADE_TICKS, radarRange } from './vision.js';

const KM = 1000, ARMOUR = 1;
/** Node 0 a core city, 1 a mid city, 2 a town, far apart (200 km) so each only sees its own surroundings. */
function world(): World {
  const g = makeGraph([0, 1, 2].map((k) => [k * 200 * KM, 0] as [number, number]), [0, 1].map((k) => ({ a: k, b: k + 1, speed: 80 })));
  (g.nodeKind as Uint8Array)[0] = 1; (g.nodePop as Uint32Array)[0] = 600000; (g.nodeKind as Uint8Array)[1] = 1; (g.nodePop as Uint32Array)[1] = 100000; (g.nodeKind as Uint8Array)[2] = 2; (g.nodePop as Uint32Array)[2] = 8000;
  g.nodeState.fill(1); const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  for (const n of [0, 1, 2]) enqueue(w, { type: 'claim', owner: 0, node: n });
  enqueue(w, { type: 'hold', owner: 0, state: 1, held: true }); enqueue(w, { type: 'funds', owner: 0, value: 1000 }); step(w);
  return w;
}
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };
const spawn = (w: World, x: number, kind = ARMOUR, owner = 1): number => { enqueue(w, { type: 'spawn', owner, x, y: 0, kind }); step(w); return w.count - 1; };
const sees = (w: World, u: number): number => { run(w, 6); return contactsOf(w, 0).get(u)?.level ?? 0; };

describe('held-place sight', () => {
  it('a place sees as far as its tier allows (a standing unit shows 60 %)', () => {
    const w = world();
    // core: 25 km eyes, standing unit shows 15 km; mid: 15 km eyes, 9 km; town: 6 km, 3.6 km
    const a = spawn(w, 14 * KM), b = spawn(w, 16 * KM), c = spawn(w, 200 * KM + 8 * KM), d = spawn(w, 200 * KM + 10 * KM), e = spawn(w, 400 * KM + 3 * KM), f = spawn(w, 400 * KM + 5 * KM);
    run(w, 6);
    const lv = (u: number): number => contactsOf(w, 0).get(u)?.level ?? 0;
    expect([lv(a) > 0, lv(b) > 0, lv(c) > 0, lv(d) > 0, lv(e) > 0, lv(f) > 0]).toEqual([true, false, true, false, true, false]);
    expect(BUBBLE_M[0]).toBe(25000);
  });
  it('shrinks with damage and with ill will, and a ruin sees nothing', () => {
    const w = world(); const u = spawn(w, 12 * KM); // 12 km is inside 15 km at full range
    expect(sees(w, u)).toBeGreaterThan(0);
    contactsOf(w, 0).clear(); w.places.get(0)!.integrity = 40; // 25 + 75 * 0.4 = 55 % of 25 km: about 13.8 km, standing unit 8 km
    expect(sees(w, u)).toBe(0);
    contactsOf(w, 0).clear(); w.places.get(0)!.integrity = 10;
    expect(sees(w, spawn(w, 1 * KM))).toBe(0);
  });
  it('never shows a stealth unit', () => {
    const w = world(); const u = spawn(w, 2 * KM, SPECIAL_FORCES);
    expect(sees(w, u)).toBe(0);
  });
  it('a lost city keeps showing the old owner its surroundings, fading to nothing', () => {
    const w = world(); const u = spawn(w, 3 * KM, ARMOUR, 1);
    run(w, 6); expect(contactsOf(w, 0).get(u)).toBeDefined();
    w.places.get(0)!.owner = 1; run(w, 6);
    contactsOf(w, 0).clear(); run(w, 6); expect(contactsOf(w, 0).get(u)).toBeDefined(); // still fading
    const eyes = snapshot(w, 0).eyes; expect(eyes.length % 7).toBe(0);
    run(w, FADE_TICKS + 20); contactsOf(w, 0).clear(); run(w, 6);
    expect(contactsOf(w, 0).get(u)).toBeUndefined();
  });
});

describe('radar posts', () => {
  const air = (w: World, km: number): number => spawn(w, km * KM, FIGHTER);
  it('levels reach 40, 60 and 80 km for aircraft, and level 3 needs the research', () => {
    const w = world(); const p = w.places.get(0)!; p.b = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1];
    expect(radarRange(w, 0)).toBe(40000);
    const a = air(w, 38);
    expect(sees(w, a)).toBeGreaterThan(0);
    const b = air(w, 55); expect(sees(w, b)).toBe(0);
    p.b[RADARPOST] = 2; expect(sees(w, b)).toBeGreaterThan(0);
    expect(buildWhy(w, 0, 0, RADARPOST)).toMatch(/Phased-array/);
    w.research.set(0, { done: [15], cur: -1, got: 0 });
    expect(buildWhy(w, 0, 0, RADARPOST)).toBeNull();
    expect(radarRange(w, 0)).toBe(60000 * 1.2);
  });
  it('sees ground units at a third of the range', () => {
    const w = world(); w.places.get(0)!.b = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3];
    expect(sees(w, spawn(w, 16 * KM))).toBeGreaterThan(0); // eyes reach 15 km of a standing unit, the level 3 radar 28 km x 0.6 = 16.8
    expect(sees(w, spawn(w, 18 * KM))).toBe(0);
    expect(radarRange(w, 0)).toBe(80000);
  });
  it('an enemy EW team hears the post from as far as it sees; own units do not', () => {
    const w = world(); w.places.get(0)!.b = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2];
    spawn(w, 50 * KM, EW, 1); // nation 1 listens
    expect(snapshot(w, 1).heard).toEqual([0, 0, 60000]);
    expect(snapshot(w, 0).heard).toEqual([]);
  });
  it('saves and loads with the fade marks intact', () => {
    const w = world(); w.places.get(0)!.owner = 1; run(w, 6);
    const r = fromSave(decodeSave(encodeSave(toSave(w))));
    expect(r.places.get(0)!.fd).toEqual(w.places.get(0)!.fd);
  });
});

describe('radar resolution (Justin 2026-12-02)', () => {
  const air = (w: World, km: number): number => spawn(w, km * KM, FIGHTER);
  const lv = (w: World, u: number): number => sees(w, u);
  it('a radar post blips at full range, classifies and identifies nearer, and levels widen both', () => {
    const w = world(); w.places.get(0)!.b = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3];
    // level 3 reaches 80 km: a category inside 70 percent (56 km), the exact type inside 40 percent (32 km)
    expect([lv(w, air(w, 75)), lv(w, air(w, 50)), lv(w, air(w, 30))]).toEqual([1, 2, 3]);
    const v = world(); v.places.get(0)!.b = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1];
    // level 1 reaches 40 km: a category inside 50 percent (20 km), the type inside 20 percent (8 km)
    expect([lv(v, air(v, 38)), lv(v, air(v, 18)), lv(v, air(v, 7))]).toEqual([1, 2, 3]);
  });
  it('a radar identifies ground units at close range, and eyes still do better right under the place', () => {
    const w = world(); w.places.get(0)!.b = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3];
    expect(lv(w, spawn(w, 16 * KM))).toBe(1);
    expect(lv(w, spawn(w, 6 * KM))).toBe(3);
  });
});
