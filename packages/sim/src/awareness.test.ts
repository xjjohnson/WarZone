import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, contactsOf, toSave, fromSave, encodeSave, decodeSave, hashWorld, MIGRATE, snapshot, IDENTIFIED, CLASSIFIED, DETECTED, SPECIAL_FORCES, SENSOR_TEAM, SUBMARINE, DESTROYER, type World } from './index.js';

const ARMOUR = 1, FOOT = 2, KM = 1000;
/** Two states side by side: nodes 0-5 (x 0 to 50 km) are state 1, nodes 6-10 (60 to 100 km) are state 2. */
function twoStates(w: World): void {
  const g = makeGraph(Array.from({ length: 11 }, (_, i) => [i * 10 * KM, 0] as [number, number]), Array.from({ length: 10 }, (_, i) => ({ a: i, b: i + 1 })));
  for (let i = 0; i < 11; i++) g.nodeState[i] = i <= 5 ? 1 : 2;
  const adj = buildAdjacency(g);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl), stateAt: (x: number) => (x < 55 * KM ? 1 : 2) }));
}
const run = (w: World, n: number): void => { for (let t = 0; t < n; t++) step(w); };
const levelOf = (w: World, nation: number, unit: number): number => contactsOf(w, nation).get(unit)?.level ?? 0;

describe('home awareness, local intel and stealth', () => {
  it('a nation sees every enemy unit in a state it holds, with no unit of its own nearby', () => {
    const w = createWorld(1); twoStates(w);
    enqueue(w, { type: 'hold', owner: 0, state: 1, held: true });
    enqueue(w, { type: 'spawnAt', owner: 1, node: 3, kind: ARMOUR }); enqueue(w, { type: 'spawnAt', owner: 1, node: 9, kind: ARMOUR });
    run(w, 6);
    expect(levelOf(w, 0, 0)).toBe(IDENTIFIED);
    expect(levelOf(w, 0, 1)).toBe(0); // abroad: nothing without own sensors
    expect(snapshot(w, 0).held).toEqual([1]);
  });
  it('detail at home falls with the locals’ reputation, and friendly locals abroad report blips', () => {
    const w = createWorld(1); twoStates(w);
    enqueue(w, { type: 'hold', owner: 0, state: 1, held: true }); enqueue(w, { type: 'reputation', nation: 0, state: 1, value: 45 });
    enqueue(w, { type: 'reputation', nation: 0, state: 2, value: 75 });
    enqueue(w, { type: 'spawnAt', owner: 1, node: 3, kind: ARMOUR }); enqueue(w, { type: 'spawnAt', owner: 1, node: 9, kind: ARMOUR }); enqueue(w, { type: 'spawnAt', owner: 1, node: 3, kind: ARMOUR });
    run(w, 6);
    expect(levelOf(w, 0, 0)).toBe(CLASSIFIED); // reputation 45: two armoured columns together are too big to hide, but only the kind is told
    expect(levelOf(w, 0, 1)).toBe(DETECTED);
    const w2 = createWorld(1); twoStates(w2);
    enqueue(w2, { type: 'hold', owner: 0, state: 1, held: true }); enqueue(w2, { type: 'reputation', nation: 0, state: 1, value: 10 });
    for (let k = 0; k < 3; k++) enqueue(w2, { type: 'spawnAt', owner: 1, node: 3, kind: ARMOUR });
    enqueue(w2, { type: 'spawnAt', owner: 1, node: 0, kind: ARMOUR }); run(w2, 6);
    expect(levelOf(w2, 0, 3)).toBe(0); // reputation 10: the locals hide a lone armoured column
    expect(levelOf(w2, 0, 0)).toBe(DETECTED);
    // at low reputation the locals pass on rumours: near the truth but not on it
    const c = contactsOf(w2, 0).get(0) as { x: number; y: number };
    const off = Math.hypot(c.x - (w2.x[0] as number), c.y - (w2.y[0] as number));
    expect(off).toBeGreaterThan(0); expect(off).toBeLessThanOrEqual(6000);
  });
  it('at a fair reputation small movements slip by while armour is always spotted', () => {
    const w = createWorld(1); twoStates(w);
    enqueue(w, { type: 'hold', owner: 0, state: 1, held: true }); enqueue(w, { type: 'reputation', nation: 0, state: 1, value: 60 });
    enqueue(w, { type: 'spawnAt', owner: 1, node: 1, kind: FOOT }); enqueue(w, { type: 'spawnAt', owner: 1, node: 4, kind: ARMOUR });
    run(w, 6);
    expect(levelOf(w, 0, 0)).toBe(0); expect(levelOf(w, 0, 1)).toBe(IDENTIFIED);
  });
  it('special forces stay unseen at home until a sensor team comes within 8 km', () => {
    const w = createWorld(1); twoStates(w);
    enqueue(w, { type: 'hold', owner: 0, state: 1, held: true });
    enqueue(w, { type: 'spawn', owner: 1, x: 17 * KM, y: 0, kind: SPECIAL_FORCES });
    enqueue(w, { type: 'spawnAt', owner: 0, node: 1, kind: FOOT }); // 7 km away: plain sight cannot find it
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: SENSOR_TEAM }); // 17 km away, out of reach
    run(w, 6);
    expect(levelOf(w, 0, 0)).toBe(0);
    enqueue(w, { type: 'moveTo', unit: 2, node: 1 }); run(w, 200);
    expect(levelOf(w, 0, 0)).toBeGreaterThanOrEqual(DETECTED); // 7 km: near the edge of its reach, a blip
  });
  it('any unit finds a stealth unit it walks into, and warships find submarines close by', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 1, x: 0, y: 0, kind: SPECIAL_FORCES }); enqueue(w, { type: 'spawn', owner: 0, x: 400, y: 0, kind: FOOT });
    enqueue(w, { type: 'spawn', owner: 1, x: 100 * KM, y: 0, kind: SUBMARINE }); enqueue(w, { type: 'spawn', owner: 0, x: 108 * KM, y: 0, kind: DESTROYER });
    run(w, 6);
    expect(levelOf(w, 0, 0)).toBeGreaterThanOrEqual(CLASSIFIED);
    expect(levelOf(w, 0, 2)).toBeGreaterThanOrEqual(DETECTED);
  });
  it('held states and reputation survive a save, and old saves load with none', () => {
    const w = createWorld(1); twoStates(w);
    enqueue(w, { type: 'hold', owner: 0, state: 1, held: true }); enqueue(w, { type: 'reputation', nation: 0, state: 2, value: 65 }); run(w, 2);
    const back = fromSave(decodeSave(encodeSave(toSave(w)))); twoStates(back);
    expect(hashWorld(back)).toBe(hashWorld(w));
    expect(back.held.get(0)?.has(1)).toBe(true);
    const old = (MIGRATE[10] as (x: never) => { held: unknown[] })({ ...toSave(w), v: 10 } as never);
    expect(old.held).toEqual([]);
  });
});
