import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, hashWorld, toSave, fromSave, encodeSave, decodeSave, type World } from './index.js';
import { signatureOf } from './comms.js';
import { READY_SIGNATURE, ledgerOf, upkeepKind, READY_UPKEEP, placeTax, ALERT, RESERVE, COMBAT } from './economy.js';

const KM = 1000, ARMOUR = 1, FOOT = 2, HOUR = 600;
const run = (w: World, ticks: number): void => { for (let i = 0; i < ticks; i++) step(w); };
/** Road with a 100,000 city at node 0 (tax 0.02 per thousand people = 2 a day at full integrity and rep 100). */
function world(funds = 100): World {
  const g = makeGraph([...Array(5).keys()].map((k) => [k * 50 * KM, 0] as [number, number]), [...Array(4).keys()].map((k) => ({ a: k, b: k + 1, speed: 80 })));
  (g.nodeKind as Uint8Array)[0] = 1; (g.nodePop as Uint32Array)[0] = 100000;
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  enqueue(w, { type: 'claim', owner: 0, node: 0 }); enqueue(w, { type: 'funds', owner: 0, value: funds });
  return w;
}
const city = (w: World): void => { w.places.get(0)!.rep = { 0: 100 }; };

describe('budget and upkeep', () => {
  it('the daily ledger matches a hand calculation', () => {
    const w = world(); step(w); city(w);
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: FOOT }); step(w);
    const l = ledgerOf(w, 0);
    expect(placeTax(w, 0)).toBeCloseTo(2, 5); // 100 thousand x 0.02
    expect(l.tax).toBeCloseTo(2, 5);
    expect(l.units).toBeCloseTo(upkeepKind(ARMOUR) + upkeepKind(FOOT), 5); // 1.5 + 0.3
    expect(l.net).toBeCloseTo(2 - (upkeepKind(ARMOUR) + upkeepKind(FOOT)), 5);
    const before = w.funds.get(0) as number;
    run(w, 24 * HOUR);
    expect(w.funds.get(0)).toBeCloseTo(before + l.net, 1);
  });
  it('readiness scales upkeep, and Reserve will not move until it has woken', () => {
    const w = world(); step(w); city(w);
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); step(w);
    for (const [lvl, f] of [[ALERT, READY_UPKEEP[2]], [COMBAT, READY_UPKEEP[3]], [RESERVE, READY_UPKEEP[0]]] as const) {
      enqueue(w, { type: 'readiness', unit: 0, level: lvl }); step(w);
      expect(ledgerOf(w, 0).units).toBeCloseTo(1.5 * f, 5);
    }
    enqueue(w, { type: 'moveTo', unit: 0, node: 4 }); run(w, 100);
    expect(w.x[0]).toBe(0); // dormant
    enqueue(w, { type: 'readiness', unit: 0, level: 1 }); run(w, 4 * HOUR - 5);
    expect(w.x[0]).toBe(0); // still waking
    run(w, 200);
    expect(w.x[0]).toBeGreaterThan(0);
  });
  it('readiness changes how visible a unit is', () => {
    const w = world(); step(w);
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); step(w);
    const base = signatureOf(w, 0);
    enqueue(w, { type: 'readiness', unit: 0, level: COMBAT }); step(w);
    expect(signatureOf(w, 0)).toBeCloseTo(base * READY_SIGNATURE[3], 5);
    enqueue(w, { type: 'readiness', unit: 0, level: RESERVE }); step(w);
    expect(signatureOf(w, 0)).toBeCloseTo(base * READY_SIGNATURE[0], 5);
  });
  it('a nation that cannot pay goes broke: Alert is cancelled, morale falls, and paying again recovers', () => {
    const w = world(0.2); step(w); w.places.get(0)!.integrity = 0; // no tax at all
    w.missions.set(0, { list: [], wait: 1e9, done: 0 }); // no mission money to rescue it
    for (let k = 0; k < 3; k++) enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR });
    step(w);
    enqueue(w, { type: 'readiness', unit: 0, level: ALERT }); step(w);
    expect(w.ready[0]).toBe(ALERT);
    run(w, 3 * HOUR);
    expect(w.funds.get(0)).toBe(0);
    expect(w.broke.get(0)).toBeGreaterThan(0);
    expect(w.ready[0]).toBe(1); // stood down
    expect(w.mor[0]).toBeLessThan(100);
    enqueue(w, { type: 'readiness', unit: 1, level: ALERT }); step(w);
    expect(w.ready[1]).toBe(1); // refused while broke
    enqueue(w, { type: 'funds', owner: 0, value: 500 }); run(w, HOUR);
    expect(w.broke.has(0)).toBe(false);
  });
  it('nations without a treasury are not on the books', () => {
    const w = world(); step(w);
    enqueue(w, { type: 'spawnAt', owner: 1, node: 0, kind: ARMOUR }); run(w, 3 * HOUR);
    expect(w.broke.size).toBe(0); expect(w.mor[0]).toBe(100);
  });
  it('a high tax rate raises income and sours the locals; a low one does the opposite', () => {
    const lo = world(), hi = world();
    for (const w of [lo, hi]) { step(w); city(w); w.places.get(0)!.rep = { 0: 80 }; }
    enqueue(hi, { type: 'taxRate', owner: 0, rate: 1.5 }); enqueue(lo, { type: 'taxRate', owner: 0, rate: 0.5 }); step(hi); step(lo);
    expect(ledgerOf(hi, 0).tax).toBeGreaterThan(ledgerOf(lo, 0).tax * 2);
    run(hi, 10 * HOUR); run(lo, 10 * HOUR);
    expect((hi.places.get(0)!.rep as Record<number, number>)[0]).toBeLessThan(80);
    expect((lo.places.get(0)!.rep as Record<number, number>)[0]).toBeGreaterThan(80);
  });
  it('saves round-trip the economy and v16 saves migrate', () => {
    const w = world(); step(w);
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); enqueue(w, { type: 'readiness', unit: 0, level: ALERT }); enqueue(w, { type: 'taxRate', owner: 0, rate: 1.25 }); run(w, 5);
    const r = fromSave(decodeSave(encodeSave(toSave(w)))); r.nav = w.nav;
    expect(hashWorld(r)).toBe(hashWorld(w));
    expect(r.ready[0]).toBe(ALERT); expect(r.taxRate.get(0)).toBe(1.25);
    const old = toSave(w) as unknown as Record<string, unknown>; old.v = 16; for (const k of ['ready', 'wake', 'taxRate', 'broke']) delete old[k];
    const m = fromSave(old as never); expect(m.ready[0]).toBe(1);
  });
});
