import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import {
  createWorld, enqueue, step, attachNav, snapshot, hashWorld, toSave, fromSave, encodeSave, decodeSave, thinkTick, THINK_TICKS, atWar, pairOf, evaluate, knowledgeOf, perceive,
  COLD, TENSION, MOBILIZATION, ULTIMATUM, WAR, MIN_DWELL, N_WAR, N_TENSION, N_STANDDOWN, makePersonality, thresholdOf, type World, type Knowledge,
} from './index.js';
import { advance, newPair } from './ai/ladder.js';
import { tablesOf } from './ai/knowledge.js';

const KM = 1000, ARMOUR = 1;
/** A 75 km road. The player (nation 0) holds the first half with a core city at node 5; the AI (nation 1) the second, core city at node 25. */
function duel(seed: number, arch = 1, aiArmour = 14, peaceHours = 0): World {
  const g = makeGraph(Array.from({ length: 31 }, (_, i) => [i * 2.5 * KM, 0] as [number, number]), Array.from({ length: 30 }, (_, i) => ({ a: i, b: i + 1 })));
  for (let i = 0; i < 31; i++) g.nodeState[i] = i <= 14 ? 1 : 2;
  for (const n of [5, 25]) { g.nodeKind[n] = 1; g.nodePop[n] = 600000; }
  const adj = buildAdjacency(g), w = createWorld(seed);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl), stateAt: (x: number) => (x <= 36 * KM ? 1 : 2) }));
  enqueue(w, { type: 'hold', owner: 0, state: 1, held: true }); enqueue(w, { type: 'hold', owner: 1, state: 2, held: true });
  enqueue(w, { type: 'funds', owner: 0, value: 500 }); enqueue(w, { type: 'funds', owner: 1, value: 500 });
  enqueue(w, { type: 'peace', hours: peaceHours }); enqueue(w, { type: 'nation', nation: 1, archetype: arch });
  for (let k = 0; k < aiArmour; k++) enqueue(w, { type: 'spawnAt', owner: 1, node: 25, kind: ARMOUR });
  for (let k = 0; k < 8; k++) enqueue(w, { type: 'spawnAt', owner: 0, node: 5, kind: ARMOUR });
  step(w);
  return w;
}
/** Make the AI see the player's eight armoured columns (what its sensors would report), refreshed at every think. */
const show = (w: World): void => {
  const book = w.contacts.get(1) ?? new Map(); w.contacts.set(1, book);
  for (let i = 0; i < w.count; i++) if (w.owner[i] === 0) book.set(i, { unit: i, x: w.x[i] as number, y: w.y[i] as number, t: w.tick, level: 3, cat: 1, kind: ARMOUR, owner: 0 });
};
/** Think-by-think run (units stay put): returns the first tick of war, or -1. */
function thinks(w: World, days: number, visible: boolean): number {
  w.tick = Math.ceil(w.tick / THINK_TICKS) * THINK_TICKS;
  for (let t = 0; t < days * 48 && !atWar(w, 0, 1); t++) { w.tick += THINK_TICKS; if (visible) show(w); thinkTick(w); }
  return atWar(w, 0, 1) ? w.wars.get(0 * 65536 + 1) ?? -1 : -1;
}

describe('the escalation ladder', () => {
  const t = makePersonality(1, 1, 1);
  const terms = (u: number) => ({ rho: 2, pwin: 0.8, gain: 1, revenge: 0, cost: 0.2, fear: 0, utility: u, threshold: 0.3, blocker: 1, reasons: [0] });
  it('climbs only after two thinks above the bar and then one step per dwell, never skipping a step', () => {
    const p = newPair(); let tick = 0; const steps: number[] = [];
    for (let k = 0; k < 80; k++) { tick += THINK_TICKS; advance(p, terms(0.6), t, tick, 0, 0.6); steps.push(p.step); }
    expect(steps[0]).toBe(COLD); expect(steps[1]).toBe(TENSION);
    for (let k = 1; k < steps.length; k++) expect(steps[k]! - steps[k - 1]!).toBeLessThanOrEqual(1);
    expect(p.step).toBe(ULTIMATUM); // waits on the ultimatum: nobody answered and the deadline never came
  });
  it('is quiet before the opening peace ends', () => {
    const p = newPair();
    for (let k = 1; k < 30; k++) advance(p, terms(0.9), t, k * THINK_TICKS, 100 * THINK_TICKS, 0.9);
    expect(p.step).toBe(COLD);
  });
  it('falls back when the utility drops, and a fall from Mobilization is a ledger event', () => {
    const p = newPair(); p.step = MOBILIZATION; p.since = 0;
    const ev = advance(p, terms(0.05), t, THINK_TICKS, 0, 0.1);
    expect(p.step).toBe(TENSION);
    expect(ev[0]).toMatchObject({ kind: 'down', from: MOBILIZATION, to: TENSION, blocker: 1 });
  });
  it('a cold nation that wanted the prize but was held back by costs records a near-miss, at most once a day', () => {
    const p = newPair(); const evs: string[] = [];
    for (let k = 1; k <= 60; k++) for (const e of advance(p, terms(0.1), t, k * THINK_TICKS, 0, 0.6)) evs.push(e.kind);
    expect(evs.filter((e) => e === 'nearmiss').length).toBeGreaterThanOrEqual(2);
    expect(evs.filter((e) => e === 'nearmiss').length).toBeLessThanOrEqual(3);
  });
  it('the bar rises with caution and falls with aggression', () => {
    expect(thresholdOf(makePersonality(1, 1, 2))).toBeGreaterThan(thresholdOf(makePersonality(1, 1, 0)) + 0.15);
  });
});

describe('utility reads only what the nation knows', () => {
  it('showing strength lowers the win chance and the utility; hiding it leaves a cheap guess', () => {
    const a = duel(3), b = duel(3); show(b);
    const ka: Knowledge = knowledgeOf(a, 1), kb: Knowledge = knowledgeOf(b, 1), pers = a.nations.get(1)!.t;
    expect(perceive(kb, 0, 0.5).seen).toBe(8); expect(perceive(ka, 0, 0.5).seen).toBe(0);
    const hidden = evaluate(ka, 0, pers, 0), shown = evaluate(kb, 0, pers, 0);
    expect(shown.pwin).toBeLessThan(hidden.pwin); expect(shown.utility).toBeLessThan(hidden.utility);
    expect(shown.blocker).toBeDefined();
  });
});

describe('deterrence (design 20, the key acceptance test)', () => {
  it('an Opportunist attacks a player who hides his strength far more often than one who shows it', () => {
    let vis = 0, hid = 0; const N = 30;
    for (let s = 1; s <= N; s++) { if (thinks(duel(s), 4, true) >= 0) vis++; if (thinks(duel(s), 4, false) >= 0) hid++; }
    expect(vis / N).toBeLessThan(0.1);
    expect(hid / N).toBeGreaterThanOrEqual(0.5);
  });
  it('a Fortress rarely attacks either way', () => {
    let n = 0; for (let s = 1; s <= 20; s++) if (thinks(duel(s, 2), 4, false) >= 0) n++;
    expect(n / 20).toBeLessThan(0.3);
  });
  it('every war is preceded by at least 12 game hours of visible warning, and the steps appear in order', () => {
    let wars = 0;
    for (let s = 1; s <= 30; s++) {
      const w = duel(s, s % 2 ? 0 : 1); if (thinks(w, 4, false) < 0) continue;
      wars++;
      const tension = w.news.find((n) => n.kind === N_TENSION && n.b === 0)!, war = w.news.find((n) => n.kind === N_WAR)!;
      const kinds = w.news.filter((n) => n.a === 1).map((n) => n.kind);
      // a rare surprise attack (Justin, 2026-12-03) skips the ultimatum, but Tension and Mobilization still come first
      if (kinds.includes(14)) { expect(kinds.slice(0, 2)).toEqual([0, 1]); expect(kinds.indexOf(14)).toBe(2); continue; }
      expect(war.tick - tension.tick).toBeGreaterThanOrEqual(12 * 600);
      expect(kinds.slice(0, 5)).toEqual([0, 1, 2, 3, 4]);
    }
    expect(wars).toBeGreaterThan(5);
  });
  it('showing strength after mobilisation makes the AI back down, with a ledger line naming the blocker', () => {
    let seen = 0;
    for (let s = 1; s <= 30 && !seen; s++) {
      const w = duel(s);
      // climb unseen to Mobilization, then show the force
      w.tick = Math.ceil(w.tick / THINK_TICKS) * THINK_TICKS;
      for (let t = 0; t < 200 && pairOf(w, 1, 0).step < MOBILIZATION; t++) { w.tick += THINK_TICKS; thinkTick(w); }
      if (pairOf(w, 1, 0).step !== MOBILIZATION) continue;
      for (let t = 0; t < 40 && !atWar(w, 0, 1); t++) { w.tick += THINK_TICKS; show(w); thinkTick(w); }
      if (atWar(w, 0, 1)) continue;
      expect(pairOf(w, 1, 0).step).toBeLessThan(MOBILIZATION);
      expect(w.news.some((n) => n.kind === N_STANDDOWN)).toBe(true);
      const sn = snapshot(w, 0);
      expect(sn.deterred.length).toBeGreaterThan(0); expect(sn.deterred[0]!.nation).toBe(1);
      seen = 1;
    }
    expect(seen).toBe(1);
  });
});

describe('ultimatums, the opening peace and saves', () => {
  it('the opening peace holds the AI at Cold, and paying an ultimatum moves the money and calms it', () => {
    const w = duel(1, 0, 14, 48); w.tick = Math.ceil(w.tick / THINK_TICKS) * THINK_TICKS;
    for (let t = 0; t < 90; t++) { w.tick += THINK_TICKS; thinkTick(w); }
    expect(pairOf(w, 1, 0).step).toBeLessThanOrEqual(COLD + 0);
    const w2 = duel(1, 0); w2.tick = Math.ceil(w2.tick / THINK_TICKS) * THINK_TICKS;
    for (let t = 0; t < 400 && pairOf(w2, 1, 0).step < ULTIMATUM; t++) { w2.tick += THINK_TICKS; thinkTick(w2); }
    if (pairOf(w2, 1, 0).step === ULTIMATUM) {
      const u = snapshot(w2, 0).intent.find((i) => i.nation === 1)!;
      expect(u.ultimatum).toBe(1); expect(u.demand).toBeGreaterThan(0);
      const before = w2.funds.get(0)!;
      enqueue(w2, { type: 'answer', owner: 0, from: 1, pay: true }); step(w2);
      expect(w2.funds.get(0)!).toBeCloseTo(before - u.demand, 0); expect(pairOf(w2, 1, 0).step).toBe(COLD);
      for (let t = 0; t < 30; t++) { w2.tick += THINK_TICKS; thinkTick(w2); }
      expect(pairOf(w2, 1, 0).step).toBe(COLD); // calm after the tribute
    }
  });
  it('is deterministic and saves round-trip the ladder, news and ledger; v21 saves migrate', () => {
    const mk = (): World => { const w = duel(4, 0); w.tick = THINK_TICKS; for (let t = 0; t < 120; t++) { w.tick += THINK_TICKS; thinkTick(w); } return w; };
    const a = mk(), b = mk(); step(a); step(b); // orders given at the last think are applied, leaving the queue empty as it is between ticks
    expect(hashWorld(a)).toBe(hashWorld(b));
    const r = fromSave(decodeSave(encodeSave(toSave(a)))); r.nav = a.nav;
    expect(hashWorld(r)).toBe(hashWorld(a)); expect(r.news.length).toBe(a.news.length);
    const old = toSave(a) as unknown as Record<string, unknown>; old.v = 21; for (const k of ['ladder', 'news', 'ledger', 'wars', 'peaceUntil']) delete old[k];
    expect(fromSave(old as never).ladder.size).toBe(0);
  });
  it('the snapshot shows steps publicly but reasons only with intelligence', () => {
    const w = duel(2, 0); w.tick = THINK_TICKS; for (let t = 0; t < 40 && pairOf(w, 1, 0).step < TENSION; t++) { w.tick += THINK_TICKS; thinkTick(w); }
    const i = snapshot(w, 0).intent.find((x) => x.nation === 1);
    if (i) { expect(i.reasons).toEqual([]); expect(i.meter).toBeGreaterThanOrEqual(25); }
    expect(MIN_DWELL).toBe(3600); expect(WAR).toBe(5); expect(tablesOf().value.length).toBeGreaterThan(5);
  });
});
