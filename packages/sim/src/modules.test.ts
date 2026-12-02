import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, hashWorld, toSave, fromSave, encodeSave, decodeSave, MIGRATE, type World, type SaveData } from './index.js';
import { ARMOUR_KIT, BRIDGING, JAMMER, NONE, MODULES, fitWhy, has, upkeepOf, LOADOUTS } from './modules.js';
import { ledgerOf } from './economy.js';
import { sightOf, linkStates, LINK_JAMMED, ACTIVE } from './comms.js';

const KM = 1000, ARMOUR = 1, FOOT = 2, RECON = 3, FIGHTER = 7, HQ = 19, HOUR = 600;
const run = (w: World, ticks: number): void => { for (let i = 0; i < ticks; i++) step(w); };
/** A straight road, nodes every 50 km; node 0 is a big city, node 8 an airfield. */
function road(): World {
  const g = makeGraph([...Array(9).keys()].map((k) => [k * 50 * KM, 0] as [number, number]), [...Array(8).keys()].map((k) => ({ a: k, b: k + 1, speed: 80 })));
  (g.nodeKind as Uint8Array)[0] = 1; (g.nodePop as Uint32Array)[0] = 600000; (g.nodeKind as Uint8Array)[8] = 4;
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  enqueue(w, { type: 'claim', owner: 0, node: 0 }); enqueue(w, { type: 'funds', owner: 0, value: 100 });
  return w;
}

describe('equipment modules and loadouts', () => {
  it('fitting a module at a city takes its hours, costs money and then changes the unit', () => {
    const w = road();
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); step(w);
    enqueue(w, { type: 'fit', unit: 0, slot: 0, module: ARMOUR_KIT }); step(w);
    expect(w.funds.get(0)).toBe(75);
    run(w, (MODULES[ARMOUR_KIT]?.hours as number) * HOUR - 2);
    expect(has(w, 0, ARMOUR_KIT)).toBe(false);
    run(w, 2);
    expect(has(w, 0, ARMOUR_KIT)).toBe(true);
    expect(upkeepOf(w, 0)).toBeCloseTo(0.3, 5);
    const net = ledgerOf(w, 0).net, before = w.funds.get(0) as number;
    run(w, 24 * HOUR);
    expect(ledgerOf(w, 0).modules).toBeCloseTo(0.3, 5); // the module's upkeep is a line of the daily ledger
    expect(w.funds.get(0)).toBeCloseTo(before + net, 1);
  });
  it('extra armour slows the column and makes it harder to hurt', () => {
    const w = road();
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); step(w);
    w.mods[0] = ARMOUR_KIT; w.fallback[0] = 0; w.fallback[1] = 0;
    enqueue(w, { type: 'moveTo', unit: 0, node: 4 }); enqueue(w, { type: 'moveTo', unit: 1, node: 4 }); run(w, 300);
    expect((w.x[0] as number) / (w.x[1] as number)).toBeCloseTo(0.9, 1);
  });
  it('a module needs a city or base the nation holds, a free fit and the money', () => {
    const w = road();
    enqueue(w, { type: 'spawnAt', owner: 0, node: 3, kind: ARMOUR }); enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: FIGHTER }); step(w);
    expect(fitWhy(w, 0, 0, ARMOUR_KIT)).toMatch(/city or military base/);
    expect(fitWhy(w, 2, 0, ARMOUR_KIT)).toBe('no such slot'); // aircraft take loadouts, not modules
    w.funds.set(0, 10);
    expect(fitWhy(w, 1, 0, ARMOUR_KIT)).toBe('not enough money');
  });
  it('removing a module takes an hour and refunds half', () => {
    const w = road();
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); step(w);
    w.mods[0] = ARMOUR_KIT;
    enqueue(w, { type: 'fit', unit: 0, slot: 0, module: NONE }); run(w, HOUR + 1);
    expect(w.mods[0]).toBe(NONE); expect(w.funds.get(0)).toBeCloseTo(100 + 12.5, 0); // plus the hour's net income
  });
  it('a bridging kit crosses a blown bridge', () => {
    const w = road();
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); enqueue(w, { type: 'blow', edge: 1 }); step(w);
    w.mods[0] = BRIDGING; w.fallback[0] = 0; w.fallback[1] = 0;
    enqueue(w, { type: 'moveTo', unit: 0, node: 4 }); enqueue(w, { type: 'moveTo', unit: 1, node: 4 }); run(w, 12 * HOUR);
    expect(w.node[0]).toBe(4);
    expect(w.blocked[1]).toBe(1);
  });
  it('a jammer module on Active cuts enemy links within 15 km', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: HQ }); enqueue(w, { type: 'spawn', owner: 0, x: 20 * KM, y: 0, kind: RECON });
    enqueue(w, { type: 'spawn', owner: 1, x: 30 * KM, y: 0, kind: FOOT }); enqueue(w, { type: 'emit', unit: 2, posture: ACTIVE }); step(w);
    expect(linkStates(w)[1]).not.toBe(LINK_JAMMED);
    w.mods[2 * 2] = JAMMER;
    expect(linkStates(w)[1]).toBe(LINK_JAMMED);
  });
  it('an aircraft rearms at an airfield in the stated time, and the loadout changes it', () => {
    const w = road();
    enqueue(w, { type: 'spawnAt', owner: 0, node: 8, kind: FIGHTER }); enqueue(w, { type: 'spawnAt', owner: 0, node: 4, kind: FIGHTER }); step(w);
    const before = sightOf(w, 0);
    enqueue(w, { type: 'loadout', unit: 0, preset: 2 }); enqueue(w, { type: 'loadout', unit: 1, preset: 2 }); step(w);
    expect(w.fitLeft[1]).toBe(0); // not at an airfield
    run(w, HOUR - 2);
    expect(w.load[0]).toBe(0);
    run(w, 2);
    expect(LOADOUTS[FIGHTER]?.[w.load[0] as number]?.name).toBe('Recon pod');
    expect(sightOf(w, 0)).toBe(before * 2);
  });
  it('equipment survives a save, and an old save starts empty', () => {
    const w = road();
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); step(w);
    enqueue(w, { type: 'fit', unit: 0, slot: 1, module: ARMOUR_KIT }); step(w); w.mods[0] = JAMMER;
    const r = fromSave(decodeSave(encodeSave(toSave(w)))); r.nav = w.nav; r.supplyDirty = true;
    expect(hashWorld(r)).toBe(hashWorld(w));
    const old = { ...toSave(w), v: 15 } as Partial<SaveData>; delete old.mods; delete old.load; delete old.fitLeft; delete old.fitSlot; delete old.fitMod;
    const m = (MIGRATE[15] as (s: SaveData) => SaveData)(old as SaveData);
    expect([m.mods.length, m.load[0], m.fitLeft[0]]).toEqual([2, 0, 0]);
  });
});

describe('stat sheet and attack gear', () => {
  it('shows default stats and the fitted change', async () => {
    const { unitSheet } = await import('./sheet.js');
    const { HEAVY_WEAPONS, ENGINE_KIT, fits } = await import('./modules.js');
    const base = unitSheet(1, 0, 0), kit = unitSheet(1, HEAVY_WEAPONS, ENGINE_KIT);
    const f = (r: ReturnType<typeof unitSheet>, n: string) => r.find((x) => x.name === n)!;
    expect(f(kit, 'Firepower').fitted).toBeCloseTo(f(base, 'Firepower').base * 1.25, 5);
    expect(f(kit, 'Road speed').fitted).toBeCloseTo(40 * 1.15, 5);
    expect(fits(0, HEAVY_WEAPONS)).toBe(false); // a truck column has no gun to upgrade
  });
});
