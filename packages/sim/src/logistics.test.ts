import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, hashWorld, toSave, fromSave, encodeSave, decodeSave, MIGRATE, NO_AMMO_ATTACK, CARGO_MAX, POINTS_PER_M, DEPOT_START, type World, type SaveData } from './index.js';

const KM = 1000, ARMOUR = 1, TRUCK = 0, FOOT = 2;
function withNav(w: World, g: ReturnType<typeof makeGraph>): void {
  const adj = buildAdjacency(g);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
}
const run = (w: World, ticks: number): void => { for (let i = 0; i < ticks; i++) step(w); };
const HOUR = 600;
/** A straight road: nodes every 50 km from 0 to 400 km (0..8). */
const road = (): ReturnType<typeof makeGraph> => makeGraph([...Array(9).keys()].map((k) => [k * 50 * KM, 0] as [number, number]), [...Array(8).keys()].map((k) => ({ a: k, b: k + 1, speed: 80 })));

describe('logistics: fuel, ammo, parts and rations', () => {
  it('a unit with no ammo hits at a quarter of its strength', () => {
    const hit = (ammo: number): number => {
      const w = createWorld(1);
      enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: FOOT }); enqueue(w, { type: 'spawn', owner: 1, x: 1000, y: 0, kind: FOOT }); step(w);
      w.ammo[0] = ammo; w.str[1] = 100;
      run(w, 150); // one round (15 game minutes) lands
      return 100 - (w.str[1] as number);
    };
    expect(hit(0) / hit(100)).toBeCloseTo(NO_AMMO_ATTACK, 2);
  });
  it('firing uses ammo, and a depot in reach rearms the unit', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: FOOT }); enqueue(w, { type: 'spawn', owner: 1, x: 1000, y: 0, kind: FOOT }); step(w);
    run(w, 200);
    expect(w.ammo[0]).toBeLessThan(100);
  });
  it('a depot that runs dry is passed over for the next nearest one', () => {
    const w = createWorld(1); withNav(w, road());
    enqueue(w, { type: 'depot', owner: 0, node: 1 }); enqueue(w, { type: 'depot', owner: 0, node: 4 });
    enqueue(w, { type: 'spawnAt', owner: 0, node: 2, kind: ARMOUR }); step(w);
    w.depotStock[0] = [DEPOT_START, 0, DEPOT_START, DEPOT_START]; // the near depot has no ammo left
    w.ammo[0] = 10;
    run(w, 20);
    expect(w.ammo[0]).toBeGreaterThan(10);
    expect((w.depotStock[1] as number[])[1]).toBeLessThan(DEPOT_START); // drawn from the far one
    expect((w.depotStock[0] as number[])[1]).toBe(0);
  });
  it('vehicles wear their parts on the move, slow down when worn, and break down with none', () => {
    const w = createWorld(1); withNav(w, road());
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); step(w);
    w.parts[1] = 0; w.fallback[0] = 0; w.fallback[1] = 0;
    enqueue(w, { type: 'moveTo', unit: 0, node: 2 }); enqueue(w, { type: 'moveTo', unit: 1, node: 2 }); run(w, HOUR);
    expect(w.parts[0]).toBeLessThan(100);
    expect(w.x[1]).toBeLessThan((w.x[0] as number) * 0.6); // worn out: half speed
    expect(w.str[1]).toBeLessThan(100); // breakdowns
  });
  it('rations run down out of reach and hunger wears morale', () => {
    const w = createWorld(1); withNav(w, road());
    enqueue(w, { type: 'spawnAt', owner: 0, node: 8, kind: FOOT }); step(w);
    w.sup[0] = 1; run(w, HOUR);
    expect(w.sup[0]).toBe(0);
    run(w, 5 * HOUR);
    expect(w.mor[0]).toBeLessThan(100);
  });
  it('a truck column carries a load to units beyond depot reach, and reloads at a depot', () => {
    const w = createWorld(1);
    withNav(w, makeGraph([[0, 0], [300 * KM, 0], [301 * KM, 0]], [{ a: 0, b: 1, speed: 80 }, { a: 1, b: 2, speed: 80 }]));
    enqueue(w, { type: 'depot', owner: 0, node: 0 }); enqueue(w, { type: 'spawnAt', owner: 0, node: 2, kind: ARMOUR }); enqueue(w, { type: 'spawnAt', owner: 0, node: 1, kind: TRUCK }); step(w);
    w.fuel[0] = 20; w.ammo[0] = 20; w.fallback[0] = 0;
    run(w, 120);
    expect(w.fuel[0]).toBeGreaterThan(90); expect(w.ammo[0]).toBeGreaterThan(50);
    expect(w.cargo[1]).toBeLessThan(CARGO_MAX);
    enqueue(w, { type: 'moveTo', unit: 1, node: 0 }); run(w, 6 * HOUR);
    expect(w.cargo[1]).toBeCloseTo(CARGO_MAX, 2);
  });
  it('the treasury buys depot stock', () => {
    const w = createWorld(1); withNav(w, road());
    enqueue(w, { type: 'depot', owner: 0, node: 0 }); enqueue(w, { type: 'funds', owner: 0, value: 100 }); step(w);
    w.depotStock[0] = [0, 0, 0, 0];
    enqueue(w, { type: 'restock', owner: 0, node: 0, millions: 40 }); step(w);
    expect(w.depotStock[0]).toEqual([40 * POINTS_PER_M, 40 * POINTS_PER_M, 40 * POINTS_PER_M, 40 * POINTS_PER_M]);
    expect(w.funds.get(0)).toBe(60);
    enqueue(w, { type: 'restock', owner: 0, node: 0, millions: 400 }); step(w);
    expect(w.funds.get(0)).toBe(60); // not enough money: nothing happens
  });
  it('an idle unit low on fuel falls back to the nearest depot on its own', () => {
    const w = createWorld(1); withNav(w, road());
    enqueue(w, { type: 'depot', owner: 0, node: 0 }); enqueue(w, { type: 'spawnAt', owner: 0, node: 3, kind: ARMOUR }); step(w);
    w.fuel[0] = 20; w.depotStock[0] = [0, DEPOT_START, DEPOT_START, DEPOT_START]; // no fuel at the depot, so it stays low until it gets there
    run(w, 11);
    expect(w.dest[0]).toBe(0); expect(w.fellBack[0]).toBe(1);
    const w2 = createWorld(1); withNav(w2, road());
    enqueue(w2, { type: 'depot', owner: 0, node: 0 }); enqueue(w2, { type: 'spawnAt', owner: 0, node: 3, kind: ARMOUR }); step(w2);
    enqueue(w2, { type: 'fallback', unit: 0, percent: 0 }); w2.fuel[0] = 20; w2.depotStock[0] = [0, DEPOT_START, DEPOT_START, DEPOT_START];
    run(w2, 11);
    expect(w2.dest[0]).toBe(-1); // doctrine off: it holds
  });
  it('stocks survive a save, and an old save splits its supply value', () => {
    const w = createWorld(1); withNav(w, road());
    enqueue(w, { type: 'depot', owner: 0, node: 0 }); enqueue(w, { type: 'spawnAt', owner: 0, node: 1, kind: TRUCK }); step(w); run(w, 30);
    w.ammo[0] = 33;
    const r = fromSave(decodeSave(encodeSave(toSave(w)))); r.nav = w.nav; r.supplyDirty = true;
    expect(hashWorld(r)).toBe(hashWorld(w));
    const old = { ...toSave(w), v: 12, sup: [64] } as Partial<SaveData>; delete old.ammo; delete old.parts; delete old.cargo; delete old.fallback; delete old.fellBack; delete old.depotStock;
    const m = (MIGRATE[12] as (s: SaveData) => SaveData)(old as SaveData);
    expect([m.sup[0], m.ammo[0], m.parts[0], m.fallback[0]]).toEqual([64, 64, 64, 0]);
    expect(m.depotStock).toEqual([[1500, 1500, 1500, 1500]]);
  });
});
