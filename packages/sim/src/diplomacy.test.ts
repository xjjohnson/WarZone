import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, snapshot, hashWorld, toSave, fromSave, encodeSave, decodeSave, atWar, declareWar, REASONS, treatyOf, NAP, ALLIANCE, PEACE, evalProposal, opinion } from './index.js';
import { makePersonality } from './ai/personality.js';
import type { Diplo } from './ai/diplomacy.js';
import type { World } from './world.js';

const KM = 1000;
function duel(seed: number, arch: number): World {
  const g = makeGraph(Array.from({ length: 31 }, (_, i) => [i * 2.5 * KM, 0] as [number, number]), Array.from({ length: 30 }, (_, i) => ({ a: i, b: i + 1 })));
  for (let i = 0; i < 31; i++) g.nodeState[i] = i <= 14 ? 1 : 2;
  for (const n of [5, 25]) { g.nodeKind[n] = 1; g.nodePop[n] = 600000; }
  const adj = buildAdjacency(g), w = createWorld(seed);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl), stateAt: (x: number) => (x <= 36 * KM ? 1 : 2) }));
  enqueue(w, { type: 'hold', owner: 0, state: 1, held: true }); enqueue(w, { type: 'hold', owner: 1, state: 2, held: true });
  enqueue(w, { type: 'peace', hours: 0 }); enqueue(w, { type: 'nation', nation: 1, archetype: arch });
  step(w);
  return w;
}
const empty = (tick = 0): Diplo => ({ treaties: [], wars: [], grudge: new Map(), breakers: new Map(), step: new Map(), lastDeal: new Map(), gap: new Map(), ratio: new Map(), tick });

describe('diplomacy', () => {
  it('every proposal to a computer nation gets an answer with a reason, and a yes makes the treaty', () => {
    for (const arch of [0, 1, 2, 3, 4, 5]) {
      const w = duel(3, arch);
      w.tick += 20000; enqueue(w, { type: 'propose', owner: 0, to: 1, kind: NAP }); step(w);
      const a = w.answers.at(-1)!;
      expect(a).toMatchObject({ by: 0, with: 1, kind: NAP });
      expect(REASONS[a.reason]).toBeTruthy();
      expect(treatyOf(empty(), 0, 1) === 0 && (w.treaties.size === 1) === a.ok).toBe(true);
    }
  });
  it('a Diplomat accepts a pact that a Hawk with the edge refuses', () => {
    const dip = makePersonality(1, 1, 3).slice(), hawk = makePersonality(1, 1, 0).slice();
    const d = empty(100000); d.ratio.set(0, 1.5);
    expect(evalProposal(d, dip, 1, 0, NAP)[0]).toBe(true);
    expect(evalProposal(d, hawk, 1, 0, NAP)[0]).toBe(false);
  });
  it('an alliance needs an older pact, and known breakers are refused', () => {
    const t = makePersonality(1, 1, 3), d = empty(10 * 14400);
    expect(evalProposal(d, t, 1, 0, ALLIANCE)[1]).toBeGreaterThan(0);
    d.treaties.push([0, 1, NAP, d.tick - 100]);
    expect(evalProposal(d, t, 1, 0, ALLIANCE)[0]).toBe(false);
    const e = empty(10 * 14400); e.breakers.set(0, e.tick - 10);
    expect(evalProposal(e, t, 1, 0, NAP)[0]).toBe(false);
  });
  it('opinion explains itself: the terms sum to the total', () => {
    const t = makePersonality(1, 1, 1), d = empty(); d.wars.push([0, 1, 0]); d.grudge.set(0, 0.5);
    const o = opinion(d, t, 1, 0);
    expect(o.terms.reduce((s, x) => s + x[1], 0)).toBe(o.total);
    expect(o.terms.map((x) => x[0])).toEqual(expect.arrayContaining([2, 3]));
  });
  it('a ceasefire ends a war that is old enough and a treaty is broken by war', () => {
    const w = duel(5, 3);
    enqueue(w, { type: 'propose', owner: 0, to: 1, kind: NAP }); w.tick += 20000; step(w);
    if (w.treaties.size) { declareWar(w, 0, 1); expect(w.treaties.size).toBe(0); expect(w.breakers.has(0)).toBe(true); }
    else declareWar(w, 0, 1);
    expect(atWar(w, 0, 1)).toBe(true);
    w.tick += 14400 * 11; enqueue(w, { type: 'propose', owner: 0, to: 1, kind: PEACE }); step(w);
    expect(atWar(w, 0, 1)).toBe(false);
  });
  it('treaties survive a save, a v22 save migrates, and the hash is deterministic', () => {
    const run = (): World => { const w = duel(7, 3); w.tick += 20000; enqueue(w, { type: 'propose', owner: 0, to: 1, kind: NAP }); step(w); step(w); return w; };
    const a = run(), b = run();
    expect(hashWorld(a)).toBe(hashWorld(b));
    const back = fromSave(decodeSave(encodeSave(toSave(a))), a.nav);
    expect(hashWorld(back)).toBe(hashWorld(a));
    const old = JSON.parse(JSON.stringify(toSave(a))); old.v = 22; delete old.treaties; delete old.proposals; delete old.breakers; delete old.deals;
    expect(() => fromSave(decodeSave(encodeSave(old)), a.nav)).not.toThrow();
    expect(snapshot(a, 0).treaties).toBeDefined();
  });
});
