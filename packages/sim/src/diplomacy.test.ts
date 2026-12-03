import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, snapshot, hashWorld, toSave, fromSave, encodeSave, decodeSave, atWar, declareWar, REASONS, treatyOf, NAP, ALLIANCE, PEACE, evalProposal, opinion, influenceOf, UNION_AT, knowledgeOf, perceive, thinkTick, THINK_TICKS, PARADE_TICKS } from './index.js';
import { helpAnswer, R_NOALLY, R_ASKED, R_OK, HELP } from './ai/diplomacy.js';
import { setNation, trustOf, dropTrust, diploView } from './nations.js';
import { TRUST_REFUSE } from './ai/diplomacy.js';
import { warKey } from './pairs.js';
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
  it('aid buys influence, which warms the nation and fades; no union without an alliance', () => {
    const w = duel(9, 3);
    w.funds.set(0, 500); w.funds.set(1, 100);
    const before = influenceOf(w, 0, 1).total;
    enqueue(w, { type: 'aid', owner: 0, to: 1, amount: 50 }); step(w);
    expect(influenceOf(w, 0, 1).total).toBeGreaterThan(before);
    expect(w.funds.get(0)).toBeLessThan(500);
    enqueue(w, { type: 'aid', owner: 0, to: 1, amount: 7 }); step(w); // not a listed amount
    expect(w.funds.get(0)).toBeCloseTo(450, 0);
    w.held.get(1)?.add(3);
    enqueue(w, { type: 'unite', owner: 0, nation: 1, state: 2 }); step(w);
    expect(w.held.get(1)?.has(2)).toBe(true); // refused: no alliance
    expect(UNION_AT).toBeGreaterThan(0);
  });
  it('a state joins an allied nation with high influence, and keeps its places', () => {
    const w = duel(9, 3);
    w.held.get(1)?.add(3);
    w.treaties.set(0 * 65536 + 1, { kind: ALLIANCE, since: w.tick - 14400 * 12 });
    w.aid.set(0 * 65536 + 1, 60);
    expect(influenceOf(w, 0, 1).total).toBeGreaterThanOrEqual(UNION_AT);
    enqueue(w, { type: 'unite', owner: 0, nation: 1, state: 2 }); step(w);
    expect(w.held.get(0)?.has(2)).toBe(true);
    expect(w.places.get(25)?.owner).toBe(0);
  });
  it('a runaway power draws allies: nations with a common cause in the hegemon accept alliances', () => {
    const t = makePersonality(1, 1, 3), d = empty(10 * 14400);
    d.treaties.push([0, 1, NAP, d.tick - 4 * 14400]); d.pull = new Map([[0, 80]]); d.trust = new Map([[0, 70]]);
    const without = evalProposal(d, t, 1, 0, ALLIANCE)[0];
    d.hegemon = 2;
    const withHeg = evalProposal(d, t, 1, 0, ALLIANCE)[0];
    expect(withHeg).toBe(true);
    expect(without).toBe(false);
    d.hegemon = 0; // the proposer itself is the great power: it is disliked
    expect(opinion(d, t, 1, 0).terms.map((x) => x[0])).toContain(9);
  });
  it('aid survives a save and a v23 save migrates', () => {
    const w = duel(4, 3); w.funds.set(0, 300); enqueue(w, { type: 'aid', owner: 0, to: 1, amount: 25 }); step(w);
    const back = fromSave(decodeSave(encodeSave(toSave(w))), w.nav);
    expect(hashWorld(back)).toBe(hashWorld(w));
    const old = JSON.parse(JSON.stringify(toSave(w))); old.v = 23; delete old.aid;
    expect(() => fromSave(decodeSave(encodeSave(old)), w.nav)).not.toThrow();
  });
  it('a parade the other side can see makes you look stronger, then fades', () => {
    const w = duel(6, 1);
    for (let k = 0; k < 6; k++) enqueue(w, { type: 'spawnAt', owner: 0, node: 5, kind: 1 });
    w.funds.set(0, 100); step(w);
    const book = new Map(); w.contacts.set(1, book);
    for (let i = 0; i < w.count; i++) if (w.owner[i] === 0) book.set(i, { unit: i, x: w.x[i] as number, y: w.y[i] as number, t: w.tick, level: 3, cat: 1, kind: 1, owner: 0 });
    const plain = perceive(knowledgeOf(w, 1), 0, 0.5).perceived;
    enqueue(w, { type: 'parade', owner: 0, node: 5 }); step(w);
    expect(w.funds.get(0)).toBeLessThan(100);
    const shown = perceive(knowledgeOf(w, 1), 0, 0.5).perceived;
    expect(shown).toBeGreaterThan(plain * 1.2);
    w.tick += PARADE_TICKS + 10; thinkTick(w);
    for (const c of book.values()) (c as { t: number }).t = w.tick;
    expect(w.parades.length).toBe(0);
    expect(perceive(knowledgeOf(w, 1), 0, 0.5).perceived).toBeCloseTo(plain, 3);
  });
  it('alert levels set readiness for every awake unit', () => {
    const w = duel(6, 1);
    for (let k = 0; k < 3; k++) enqueue(w, { type: 'spawnAt', owner: 0, node: 5, kind: 1 });
    step(w);
    w.ready[0] = 0; // one unit in Reserve stays so
    enqueue(w, { type: 'alert', owner: 0, level: 2 }); step(w);
    expect([w.ready[0], w.ready[1], w.ready[2]]).toEqual([0, 3, 3]);
    enqueue(w, { type: 'alert', owner: 0, level: 0 }); step(w);
    expect(w.ready[1]).toBe(1);
    expect(snapshot(w, 0).alert).toBe(0);
  });
  it('an exposed decoy makes a computer nation hold your word hollow, and the opinion says so', () => {
    const w = duel(6, 3);
    const book = new Map(); w.contacts.set(1, book);
    book.set(99, { unit: 99, x: 1000, y: 0, t: w.tick, level: 3, cat: 1, kind: 4, owner: 0 });
    w.tick = Math.ceil(w.tick / THINK_TICKS) * THINK_TICKS + THINK_TICKS; thinkTick(w);
    expect(w.hollow.has(0 * 65536 + 1) || w.hollow.has(1 * 65536 + 0)).toBe(true);
    const d = knowledgeOf(w, 1).diplo;
    expect(opinion(d, w.nations.get(1)!.t, 1, 0).terms.map((x) => x[0])).toContain(10);
  });
  it('parades, alerts and hollow memory survive a save and a v24 save migrates', () => {
    const w = duel(6, 3); for (let k = 0; k < 2; k++) enqueue(w, { type: 'spawnAt', owner: 0, node: 5, kind: 1 });
    w.funds.set(0, 50); step(w); enqueue(w, { type: 'parade', owner: 0, node: 5 }); enqueue(w, { type: 'alert', owner: 0, level: 1 }); step(w);
    const back = fromSave(decodeSave(encodeSave(toSave(w))), w.nav);
    expect(hashWorld(back)).toBe(hashWorld(w));
    expect(back.parades.length).toBe(1);
    const old = JSON.parse(JSON.stringify(toSave(w))); old.v = 24; delete old.parades; delete old.alert; delete old.hollow;
    expect(() => fromSave(decodeSave(encodeSave(old)), w.nav)).not.toThrow();
  });
  it('breaking a treaty drops trust with every nation, the victim most, a close friend of the breaker least', () => {
    const w = duel(7, 3); setNation(w, 2, 0); setNation(w, 3, 3);
    w.treaties.set(warKey(0, 1), { kind: NAP, since: 0 }); w.treaties.set(warKey(0, 3), { kind: ALLIANCE, since: 0 });
    expect([1, 2, 3].map((n) => trustOf(w, n, 0))).toEqual([50, 50, 50]);
    enqueue(w, { type: 'breakTreaty', owner: 0, with: 1 }); step(w);
    const [v, stranger, friend] = [trustOf(w, 1, 0), trustOf(w, 2, 0), trustOf(w, 3, 0)];
    expect(v).toBeLessThan(stranger);
    expect(stranger).toBeLessThan(50);
    expect(friend).toBeLessThan(50);
    expect(friend).toBeGreaterThan(stranger);
    expect(50 - friend).toBeLessThan((50 - stranger) / 2);
  });
  it('a nation with low trust refuses new treaties, and an alliance needs high trust', () => {
    const t = makePersonality(1, 1, 3), d = empty(10 * 14400);
    d.trust = new Map([[0, TRUST_REFUSE - 1]]);
    expect(evalProposal(d, t, 1, 0, NAP)).toEqual([false, 10]);
    d.trust = new Map([[0, 55]]); d.treaties.push([0, 1, NAP, d.tick - 4 * 14400]); d.hegemon = 2; d.pull = new Map([[0, 80]]);
    expect(evalProposal(d, t, 1, 0, ALLIANCE)[0]).toBe(false);
    d.trust = new Map([[0, 70]]);
    expect(evalProposal(d, t, 1, 0, ALLIANCE)[0]).toBe(true);
    expect(opinion(d, t, 1, 0).terms.map((x) => x[0])).toContain(12);
  });
  it('trust grows while a treaty is kept and drifts back toward 50 without one', () => {
    const w = duel(8, 3); w.treaties.set(warKey(0, 1), { kind: NAP, since: 0 });
    for (let k = 1; k <= 10; k++) { w.tick = k * THINK_TICKS; thinkTick(w); }
    expect(trustOf(w, 1, 0)).toBeGreaterThan(51);
    const w2 = duel(8, 3); w2.trust.set(1 * 65536 + 0, 20);
    for (let k = 1; k <= 10; k++) { w2.tick = k * THINK_TICKS; thinkTick(w2); }
    expect(trustOf(w2, 1, 0)).toBeGreaterThan(20); expect(trustOf(w2, 1, 0)).toBeLessThan(25);
  });
  it('alliances are public: the player sees an alliance between two other nations, and trust survives a save', () => {
    const w = duel(9, 3); setNation(w, 2, 3);
    w.treaties.set(warKey(1, 2), { kind: ALLIANCE, since: 7 });
    expect(diploView(w, 0).alliances).toEqual([[1, 2, 7]]);
    dropTrust(w, 0, 1, NAP); const before = trustOf(w, 2, 0);
    const back = fromSave(decodeSave(encodeSave(toSave(w))), w.nav);
    expect(trustOf(back, 2, 0)).toBe(before);
    expect(hashWorld(back)).toBe(hashWorld(w));
  });
  it('an ally weighs a call for help: it must be an ally, may refuse when the war is your fault, and a gift or persuasion can tip it', () => {
    const t = makePersonality(1, 2, 2), d = empty(10 * 14400);
    d.wars.push([0, 1, 0]);
    expect(helpAnswer(d, t, 2, 0, 1, { bribe: 0, persuade: -1, fault: 0 })[1]).toBe(R_NOALLY);
    d.treaties.push([0, 2, ALLIANCE, 0]); d.trust = new Map([[0, 60]]);
    const plain = helpAnswer(d, t, 2, 0, 1, { bribe: 0, persuade: -1, fault: 1 });
    expect(plain[0]).toBe(false); expect(plain[2]).toBeLessThan(20);
    expect(plain[1]).not.toBe(R_NOALLY);
    expect(helpAnswer(d, t, 2, 0, 1, { bribe: 50, persuade: -1, fault: 1 })[2]).toBeGreaterThan(plain[2] + 25);
    const opp = makePersonality(1, 2, 1); d.trust = new Map([[0, 80]]);
    expect(helpAnswer(d, opp, 2, 0, 1, { bribe: 50, persuade: -1, fault: 1 })[0]).toBe(true);
    expect(helpAnswer(d, opp, 2, 0, 1, { bribe: 0, persuade: -1, fault: 1 })[0]).toBe(false);
    expect(helpAnswer(d, t, 2, 0, 1, { bribe: 0, persuade: 90, fault: 1 })[2]).toBeGreaterThan(plain[2]);
    // if you were attacked, the ally is far more willing
    expect(helpAnswer(d, t, 2, 0, 1, { bribe: 0, persuade: -1, fault: -1 })[2]).toBeGreaterThan(plain[2] + 35);
    // every term adds up to the score
    const full = helpAnswer(d, t, 2, 0, 1, { bribe: 25, persuade: 40, fault: 0 });
    expect(full[3].reduce((a, x) => a + x[1], 0)).toBe(full[2]);
  });
  it('asking an ally to join a war: a gift is paid only if it joins, and you cannot ask again too soon', () => {
    const w = duel(11, 3); setNation(w, 2, 0); w.nations.get(2)!.t[3] = 0.2;
    w.treaties.set(warKey(0, 2), { kind: ALLIANCE, since: 0 }); w.trust.set(2 * 65536 + 0, 80);
    declareWar(w, 1, 0); // the AI attacked you
    w.funds.set(0, 100);
    enqueue(w, { type: 'askAlly', owner: 0, ally: 2, target: 1, mode: 1, amount: 25 }); step(w);
    const a = w.answers.at(-1)!;
    expect(a).toMatchObject({ by: 0, with: 2, kind: HELP, ok: true, reason: R_OK });
    expect(atWar(w, 2, 1)).toBe(true);
    expect(w.funds.get(0)).toBe(75);
    enqueue(w, { type: 'askAlly', owner: 0, ally: 2, target: 1, mode: 0, amount: 0 }); step(w);
    expect(w.answers.at(-1)).toMatchObject({ ok: false, reason: R_ASKED });
    const back = fromSave(decodeSave(encodeSave(toSave(w))), w.nav);
    expect(hashWorld(back)).toBe(hashWorld(w));
  });
  it('an ally that refuses keeps your gift', () => {
    const w = duel(12, 3); setNation(w, 2, 2);
    w.treaties.set(warKey(0, 2), { kind: ALLIANCE, since: 0 }); w.trust.set(2 * 65536 + 0, 30);
    declareWar(w, 0, 1); // you started it
    w.funds.set(0, 100);
    enqueue(w, { type: 'askAlly', owner: 0, ally: 2, target: 1, mode: 1, amount: 10 }); step(w);
    expect(w.answers.at(-1)).toMatchObject({ ok: false });
    expect(w.funds.get(0)).toBe(100);
    expect(atWar(w, 2, 1)).toBe(false);
  });
});
