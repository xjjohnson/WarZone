import { describe, expect, it } from 'vitest';
import { plan, type Posture, type Order } from './ai/operations.js';
import { tablesOf } from './ai/knowledge.js';
import type { Knowledge, OwnUnit, Sighting } from './ai/perception.js';

const ARMOUR = 1, RECON = 3, CORE = 0;
const place = (node: number, x: number) => ({ node, x, y: 0, tier: CORE, levels: [1, 1, 1, 1, 0, 0, 1, 1], building: false, queued: 0, integrity: 100 });
const unit = (id: number, kind: number, x: number, over: Partial<OwnUnit> = {}): OwnUnit => ({ id, kind, x, y: 0, node: id, str: 100, moving: false, fallback: 30, ...over });
const sight = (x: number, over: Partial<Sighting> = {}): Sighting => ({ x, y: 0, age: 0, level: 3, cat: -1, kind: ARMOUR, nation: 1, ...over });
function know(units: OwnUnit[], sightings: Sighting[]): Knowledge {
  return {
    me: 0, tick: 0, nations: [0, 1], mine: [], ownPower: 400, sightings, tables: tablesOf(), allyPower: new Map(), show: undefined,
    places: [{ node: 900, x: 400000, y: 0, owner: 1, worth: 30, tier: CORE }, { node: 100, x: 0, y: 0, owner: 0, worth: 30, tier: CORE }],
    own: { units, places: [place(100, 0)], funds: 0, depots: [100], techOptions: [], researching: true, taxRate: 1, broke: false },
    diplo: { treaties: [], wars: [], grudge: new Map(), breakers: new Map(), step: new Map(), lastDeal: new Map(), gap: new Map(), ratio: new Map(), tick: 0 },
  };
}
const war: Posture = { target: 1, war: true, mobilized: true, enemies: [1] };
const moves = (o: Order[], unitId: number): number[] => o.filter((x) => x.t === 'move' && x.unit === unitId).map((x) => (x as { node: number }).node);
const tank = (id: number, x: number, over: Partial<OwnUnit> = {}): OwnUnit => unit(id, ARMOUR, x, over);

describe('computer nation behaviour in the field', () => {
  it('sends recon toward the enemy before the army marches when it has no contact', () => {
    const k = know([unit(10, RECON, 0), tank(11, 0), tank(12, 0), tank(13, 0), tank(14, 0)], []);
    const o = plan(k, [0.6, 0.4, 0.5, 0.5, 0.5, 0.5], war, 1);
    expect(moves(o, 10)).toEqual([900]);
    for (const id of [11, 12, 13, 14]) expect(moves(o, id)).not.toContain(900);
  });
  it('marches once it has contact on the target', () => {
    const k = know([unit(10, RECON, 0), tank(11, 0), tank(12, 0), tank(13, 0), tank(14, 0)], [sight(300000, { kind: RECON })]);
    k.ownPower = 4000;
    const o = plan(k, [0.9, 0.2, 0.5, 0.5, 0.5, 0.5], war, 1);
    expect(moves(o, 11)).toEqual([900]);
  });
  it('pulls the field army home when enemy contacts stand near its capital', () => {
    const k = know([tank(11, 50000, { node: 5 }), tank(12, 80000, { node: 6 })], [sight(30000)]);
    const o = plan(k, [0.6, 0.4, 0.5, 0.5, 0.5, 0.5], war, 1);
    expect(moves(o, 11)).toEqual([100]); expect(moves(o, 12)).toEqual([100]);
    expect(o.some((x) => x.t === 'move' && x.node === 900)).toBe(false);
  });
  it('falls back to the rally point when a column sees far more than it has', () => {
    const k = know([tank(11, 150000, { node: 5 })], [sight(152000), sight(153000), sight(154000), sight(151000)]);
    const o = plan(k, [0.6, 0.4, 0.5, 0.5, 0.5, 0.5], war, 1);
    expect(moves(o, 11)).toEqual([100]);
  });
});

import { createWorld, enqueue, step } from './index.js';
import { sneakChance, sneaks, SNEAK_MAX } from './nations.js';
import { makePersonality } from './ai/personality.js';

describe('surprise attacks', () => {
  it('are rare and belong to bold nations that keep their word least', () => {
    const hawk = makePersonality(1, 1, 0), diplomat = makePersonality(1, 1, 3);
    expect(sneakChance(hawk)).toBeGreaterThan(sneakChance(diplomat) * 5);
    expect(sneakChance(hawk)).toBeLessThanOrEqual(SNEAK_MAX);
  });
  it('happen on a share of climbs for a hawk, never inside the provoked-only mode, never against a treaty partner', () => {
    const w = createWorld(3);
    enqueue(w, { type: 'nation', nation: 1, archetype: 0 }); step(w);
    let hits = 0; const N = 400;
    for (let i = 0; i < N; i++) { w.tick = i * 3600; if (sneaks(w, 1, 0)) hits++; }
    expect(hits).toBeGreaterThan(N * 0.05); expect(hits).toBeLessThan(N * SNEAK_MAX + 40);
    w.scn = { provoked: true } as never;
    for (let i = 0; i < N; i++) { w.tick = i * 3600; expect(sneaks(w, 1, 0)).toBe(false); }
    w.scn = null; w.treaties.set(0 * 65536 + 1, { kind: 1, since: 0 });
    for (let i = 0; i < N; i++) { w.tick = i * 3600; expect(sneaks(w, 1, 0)).toBe(false); }
  });
});

import { thinkTick, THINK_TICKS, replyTo, atWar, trustOf, declareWar } from './index.js';
import { warKey } from './pairs.js';
import { attachNav } from './index.js';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';

function duel(arch: number) {
  const KM = 1000;
  const g = makeGraph(Array.from({ length: 31 }, (_, i) => [i * 2.5 * KM, 0] as [number, number]), Array.from({ length: 30 }, (_, i) => ({ a: i, b: i + 1 })));
  for (let i = 0; i < 31; i++) g.nodeState[i] = i <= 14 ? 1 : 2;
  for (const n of [5, 25]) { g.nodeKind[n] = 1; g.nodePop[n] = 600000; }
  const adj = buildAdjacency(g), w = createWorld(3);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl), stateAt: (x: number) => (x <= 36 * KM ? 1 : 2) }));
  enqueue(w, { type: 'hold', owner: 0, state: 1, held: true }); enqueue(w, { type: 'hold', owner: 1, state: 2, held: true });
  enqueue(w, { type: 'peace', hours: 0 }); enqueue(w, { type: 'nation', nation: 1, archetype: arch }); enqueue(w, { type: 'funds', owner: 0, value: 500 }); enqueue(w, { type: 'funds', owner: 1, value: 500 });
  enqueue(w, { type: 'depot', owner: 0, node: 5 });
  step(w);
  return w;
}

describe('calls for help and supply offers', () => {
  it('a computer ally calls you to its war: joining declares war and earns trust, refusing costs a little', () => {
    const w = duel(3);
    w.treaties.set(warKey(0, 1), { kind: 3, since: 0 }); declareWar(w, 1, 2);
    const before = trustOf(w, 1, 0);
    w.proposals.push({ from: 1, to: 0, kind: 5, tick: w.tick, target: 2 });
    replyTo(w, 0, 1, 5, false);
    expect(trustOf(w, 1, 0)).toBeLessThan(before); expect(atWar(w, 0, 2)).toBe(false);
    w.proposals.push({ from: 1, to: 0, kind: 5, tick: w.tick, target: 2 });
    replyTo(w, 0, 1, 5, true);
    expect(atWar(w, 0, 2)).toBe(true); expect(trustOf(w, 1, 0)).toBeGreaterThan(before - 6);
  });
  it('a trading nation offers you stock; accepting pays it and fills your depot, and a poor player is refused', () => {
    const w = duel(4);
    for (let i = 0; i < 400 && !w.proposals.some((p) => p.kind === 6); i++) { w.tick = (i + 1) * THINK_TICKS; thinkTick(w); }
    const o = w.proposals.find((p) => p.kind === 6);
    expect(o?.goods).toBeTruthy();
    const g = o!.goods!, stock = (w.depotStock[0] as number[])[g.res] as number, mine = w.funds.get(0)!, theirs = w.funds.get(1)!;
    w.funds.set(0, g.price - 1); replyTo(w, 0, 1, 6, true);
    expect((w.depotStock[0] as number[])[g.res]).toBe(stock);
    w.proposals.push(o!); w.funds.set(0, mine); replyTo(w, 0, 1, 6, true);
    expect((w.depotStock[0] as number[])[g.res]).toBe(stock + g.qty);
    expect(w.funds.get(0)).toBeCloseTo(mine - g.price, 5); expect(w.funds.get(1)).toBeCloseTo(theirs + g.price, 5);
  });
  it('a warlike nation never offers supplies', () => {
    const w = duel(0);
    for (let i = 0; i < 300; i++) { w.tick = (i + 1) * THINK_TICKS; thinkTick(w); }
    expect(w.proposals.some((p) => p.kind === 6)).toBe(false);
  });
});
