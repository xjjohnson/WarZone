import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, hashWorld, toSave, fromSave, encodeSave, decodeSave, MIGRATE, type World, type SaveData } from './index.js';
import { MOBILITY, WEAPONS, COMMS, SENSORS, REPAIR_TICKS, BLIND_M, systemsOf, isOut, hit, repairTick } from './systems.js';
import { HQ, linkStates, sightOf, LINK_DOWN } from './comms.js';
import { ATK } from './combat.js';

const KM = 1000, ARMOUR = 1, FOOT = 2, RECON = 3, DECOY = 4, JET = 7;
const run = (w: World, ticks: number): void => { for (let i = 0; i < ticks; i++) step(w); };
const road = (): ReturnType<typeof makeGraph> => makeGraph([...Array(9).keys()].map((k) => [k * 50 * KM, 0] as [number, number]), [...Array(8).keys()].map((k) => ({ a: k, b: k + 1, speed: 80 })));
function withNav(w: World, g: ReturnType<typeof makeGraph>): void {
  const adj = buildAdjacency(g);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
}

describe('disabled systems', () => {
  it('only knocks out systems a unit has', () => {
    expect(systemsOf(JET, 0)).not.toContain(MOBILITY); // it would fall out of the sky
    expect(systemsOf(DECOY, 0)).toEqual([MOBILITY]);
    expect(systemsOf(ARMOUR, ATK[ARMOUR] as number)).toEqual([SENSORS, WEAPONS, MOBILITY, COMMS]);
  });
  it('heavy fighting knocks systems out and the battle report names them', () => {
    const w = createWorld(3);
    for (let i = 0; i < 8; i++) { enqueue(w, { type: 'spawn', owner: 0, x: 0, y: i * 20, kind: FOOT }); enqueue(w, { type: 'spawn', owner: 1, x: 1000, y: i * 20, kind: FOOT }); }
    step(w); run(w, 3000);
    const r = w.reports.filter((e) => e.reason === 'disabled');
    expect(r.length).toBeGreaterThan(0);
    expect(typeof r[0]?.system).toBe('number');
  });
  it('a mobility hit stops a column until it is repaired', () => {
    const w = createWorld(1); withNav(w, road());
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); step(w);
    w.dis[0 * 4 + MOBILITY] = REPAIR_TICKS; w.fallback[0] = 0;
    enqueue(w, { type: 'moveTo', unit: 0, node: 4 }); run(w, 300);
    expect(w.x[0]).toBe(0);
    run(w, REPAIR_TICKS);
    expect(isOut(w, 0, MOBILITY)).toBe(false);
    expect(w.x[0]).toBeGreaterThan(0);
  });
  it('a comms hit drops its link and a sensors hit blinds it', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: HQ }); enqueue(w, { type: 'spawn', owner: 0, x: 10 * KM, y: 0, kind: RECON }); step(w);
    w.dis[1 * 4 + COMMS] = REPAIR_TICKS; w.dis[1 * 4 + SENSORS] = REPAIR_TICKS;
    expect(linkStates(w)[1]).toBe(LINK_DOWN);
    expect(sightOf(w, 1)).toBe(BLIND_M);
  });
  it('a disabled weapon does not fire', () => {
    const dealt = (out: boolean): number => {
      const w = createWorld(1);
      enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: FOOT }); enqueue(w, { type: 'spawn', owner: 1, x: 1000, y: 0, kind: FOOT }); step(w);
      if (out) w.dis[0 * 4 + WEAPONS] = REPAIR_TICKS;
      w.str[0] = 100; w.str[1] = 100; w.mor[1] = 100;
      run(w, 150); // one round lands
      return 100 - (w.str[1] as number);
    };
    expect(dealt(false)).toBeGreaterThan(0); expect(dealt(true)).toBe(0);
  });
  it('repairs need Parts and go twice as fast near a place the nation holds', () => {
    const w = createWorld(1); withNav(w, road());
    enqueue(w, { type: 'claim', owner: 0, node: 0 });
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); enqueue(w, { type: 'spawnAt', owner: 0, node: 8, kind: ARMOUR }); enqueue(w, { type: 'spawnAt', owner: 0, node: 4, kind: ARMOUR }); step(w);
    for (const u of [0, 1, 2]) w.dis[u * 4 + WEAPONS] = REPAIR_TICKS;
    w.parts[2] = 0;
    repairTick(w, 600);
    expect(w.dis[0 * 4 + WEAPONS]).toBe(REPAIR_TICKS - 1200);
    expect(w.dis[1 * 4 + WEAPONS]).toBe(REPAIR_TICKS - 600);
    expect(w.dis[2 * 4 + WEAPONS]).toBe(REPAIR_TICKS);
    expect(w.parts[0]).toBeLessThan(100);
  });
  it('the roll is seeded, so a replay gives the same hits', () => {
    const a = createWorld(9), b = createWorld(9);
    for (const w of [a, b]) { enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: FOOT }); step(w); }
    expect([hit(a, 0, 10, 1), hit(a, 0, 10, 1)]).toEqual([hit(b, 0, 10, 1), hit(b, 0, 10, 1)]);
  });
  it('damage survives a save, and an old save has none', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: FOOT }); step(w);
    w.dis[0 * 4 + COMMS] = 500;
    const r = fromSave(decodeSave(encodeSave(toSave(w))));
    expect(r.dis[3]).toBe(500); expect(hashWorld(r)).toBe(hashWorld(w));
    const old = { ...toSave(w), v: 14 } as Partial<SaveData>; delete old.dis;
    expect((MIGRATE[14] as (s: SaveData) => SaveData)(old as SaveData).dis).toEqual([]);
  });
});
