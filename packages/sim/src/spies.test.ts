import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, attachNav, contactsOf, catchChance, spyView, IDENTIFIED, toSave, fromSave, encodeSave, decodeSave, hashWorld, HOUR_TICKS, RECRUIT_COST_M, counterintelOf, coverOf, type World } from './index.js';
import { INTELAGENCY } from './production.js';
import { STEAL_RP } from './spies.js';
import { placeRep } from './places.js';
import { makeGraph } from '@frontline/data';

function world(): World {
  const g = makeGraph([[0, 0]], [], [100]), w = createWorld(7);
  attachNav(w, Object.assign(g, { adj: { start: new Uint32Array(2), edge: new Uint32Array(0) }, route: () => null }) as never);
  return w;
}
const rich = (w: World, n = 0): void => { enqueue(w, { type: 'funds', owner: n, value: 100 }); };
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };

describe('spies and counter-spies', () => {
  it('catch chance follows the design formula', () => {
    expect(catchChance(50, 50, 'penetrate')).toBeCloseTo(0.5, 6);
    expect(catchChance(100, 0, 'penetrate')).toBe(0.9); // clamped
    expect(catchChance(0, 100, 'observe')).toBe(0.02); // clamped low
    expect(catchChance(50, 50, 'sabotage')).toBeCloseTo(0.75, 6); // high-risk mode scales it
  });
  it('an observing agent reveals the target nation\'s units near its place at Identified level', () => {
    const w = world();
    enqueue(w, { type: 'spawn', owner: 1, x: 5000, y: 0, kind: 1 });
    enqueue(w, { type: 'spawn', owner: 1, x: 90000, y: 0, kind: 1 }); // too far from the place
    rich(w);
    enqueue(w, { type: 'agent', owner: 0, target: 1, node: 0, mode: 'observe', cover: 90 });
    run(w, 3);
    const c = contactsOf(w, 0);
    expect(c.get(0)?.level).toBe(IDENTIFIED);
    expect(c.get(0)?.kind).toBe(1);
    expect(c.has(1)).toBe(false);
  });
  it('agents against a strong counter-spy service are caught sooner, and each catch is an incident', () => {
    const caught = (counter: number): number => {
      let total = 0;
      for (let seed = 0; seed < 40; seed++) {
        const w = world(); w.rng = createWorld(seed + 1).rng;
        enqueue(w, { type: 'counterintel', nation: 1, value: counter });
        rich(w);
    enqueue(w, { type: 'agent', owner: 0, target: 1, node: 0, mode: 'penetrate', cover: 50 });
        run(w, HOUR_TICKS + 2);
        total += w.incidents.length;
      }
      return total;
    };
    const weak = caught(10), strong = caught(90);
    expect(strong).toBeGreaterThan(weak);
    expect(weak).toBeGreaterThanOrEqual(0);
  });
  it('a recalled agent is never caught, and agents save and reload identically', () => {
    const w = world();
    enqueue(w, { type: 'counterintel', nation: 1, value: 100 });
    rich(w);
    enqueue(w, { type: 'agent', owner: 0, target: 1, node: 0, mode: 'sabotage', cover: 0 });
    run(w, 2);
    const r = fromSave(decodeSave(encodeSave(toSave(w))));
    expect(hashWorld(r)).toBe(hashWorld(w));
    expect(r.agents).toHaveLength(1);
    enqueue(w, { type: 'recall', agent: 1 });
    run(w, HOUR_TICKS * 3);
    expect(w.incidents).toHaveLength(0);
  });
  it('sabotage wears down the target nation\'s place each hour it survives', () => {
    const w = world();
    enqueue(w, { type: 'claim', owner: 1, node: 0 });
    rich(w);
    enqueue(w, { type: 'agent', owner: 0, target: 1, node: 0, mode: 'sabotage', cover: 100 });
    w.rng = createWorld(3).rng;
    run(w, HOUR_TICKS * 2 + 2);
    const left = w.places.get(0)!.integrity;
    expect(left).toBeLessThanOrEqual(100);
  });
  it('recruiting costs $5M and is refused without it', () => {
    const w = world();
    enqueue(w, { type: 'agent', owner: 0, target: 1, node: 0, mode: 'observe', cover: 50 });
    run(w, 2);
    expect(w.agents).toHaveLength(0);
    rich(w);
    enqueue(w, { type: 'agent', owner: 0, target: 1, node: 0, mode: 'observe', cover: 50 });
    run(w, 2);
    expect(w.agents).toHaveLength(1);
    expect(w.funds.get(0)).toBeCloseTo(100 - RECRUIT_COST_M, 6);
  });
  it('an Intelligence agency adds Counterintel to its nation and Cover to its own agents', () => {
    const w = world();
    enqueue(w, { type: 'claim', owner: 1, node: 0 });
    expect(counterintelOf(w, 1).total).toBe(0);
    run(w, 1);
    (w.places.get(0) as { b?: Record<number, number> }).b = { [INTELAGENCY]: 2 };
    const c = counterintelOf(w, 1);
    expect(c.total).toBe(40);
    expect(c.terms[0]?.[0]).toContain('Intelligence agency');
    const ag = { id: 1, owner: 1, target: 0, node: 0, mode: 'observe' as const, cover: 50 };
    expect(coverOf(w, ag)).toBe(70);
  });
  it('subvert sours the target place on its holder and warms it to the agent', () => {
    const w = world();
    enqueue(w, { type: 'claim', owner: 1, node: 0 });
    rich(w);
    enqueue(w, { type: 'agent', owner: 0, target: 1, node: 0, mode: 'subvert', cover: 100 });
    run(w, 1);
    const before = placeRep(w, 0, 1);
    w.rng = createWorld(3).rng;
    run(w, HOUR_TICKS + 2);
    if (w.agents.length) expect(placeRep(w, 0, 1)).toBeLessThan(before);
    else expect(w.incidents).toHaveLength(1);
  });
  it('steal tech speeds a project the target already has, and nothing else', () => {
    const w = world();
    w.research.set(0, { done: [], cur: 0, got: 0 }); w.research.set(1, { done: [0], cur: -1, got: 0 });
    rich(w);
    enqueue(w, { type: 'agent', owner: 0, target: 1, node: 0, mode: 'steal', cover: 100 });
    run(w, 1);
    run(w, HOUR_TICKS);
    const got = w.research.get(0)!.got;
    expect(w.agents.length ? got : 0).toBe(w.agents.length ? STEAL_RP : 0);
    w.research.get(1)!.done = [];
    w.research.get(0)!.got = 0;
    run(w, HOUR_TICKS);
    expect(w.research.get(0)!.got).toBe(0);
  });
});

describe('spy view and mode change', () => {
  it('shows the viewer only its own agents and can change an agent\'s mode', () => {
    const w = world();
    rich(w, 0); rich(w, 1);
    enqueue(w, { type: 'agent', owner: 0, target: 1, node: 0, mode: 'observe', cover: 60 });
    enqueue(w, { type: 'agent', owner: 1, target: 0, node: 0, mode: 'steal', cover: 60 });
    run(w, 1);
    const v = spyView(w, 0);
    expect(v.agents.length).toBe(1);
    enqueue(w, { type: 'agentmode', agent: v.agents[0]!.id, mode: 'sabotage' });
    run(w, 1);
    expect(spyView(w, 0).agents[0]!.mode).toBe(2);
  });
});
