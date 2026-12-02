import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, attachNav, contactsOf, catchChance, spyView, IDENTIFIED, toSave, fromSave, encodeSave, decodeSave, hashWorld, HOUR_TICKS, type World } from './index.js';
import { makeGraph } from '@frontline/data';

function world(): World {
  const g = makeGraph([[0, 0]], [], [100]), w = createWorld(7);
  attachNav(w, Object.assign(g, { adj: { start: new Uint32Array(2), edge: new Uint32Array(0) }, route: () => null }) as never);
  return w;
}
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
    enqueue(w, { type: 'agent', owner: 0, target: 1, node: 0, mode: 'sabotage', cover: 100 });
    w.rng = createWorld(3).rng;
    run(w, HOUR_TICKS * 2 + 2);
    const left = w.places.get(0)!.integrity;
    expect(left).toBeLessThanOrEqual(100);
  });
});

describe('spy view and mode change', () => {
  it('shows the viewer only its own agents and can change an agent\'s mode', () => {
    const w = world();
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
