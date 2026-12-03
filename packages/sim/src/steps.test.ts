import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, toSave, fromSave, hashWorld, snapshot, MOVE, HOLD_I, STEP_MAX } from './index.js';
import type { World } from './index.js';

const KM = 1000, ARMOUR = 1;
function line(): World {
  const g = makeGraph(Array.from({ length: 11 }, (_, i) => [i * 10 * KM, 0] as [number, number]), Array.from({ length: 10 }, (_, i) => ({ a: i, b: i + 1, speed: 100 })));
  const w = createWorld(1), adj = buildAdjacency(g);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  return w;
}
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };
const spawn = (w: World): number => { enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); step(w); return w.count - 1; };
const say = (w: World, c: Parameters<typeof enqueue>[1]): void => { enqueue(w, c); step(w); };

describe('Then steps', () => {
  it('a step goes out when the order before it is over', () => {
    const w = line(), u = spawn(w);
    say(w, { type: 'intent', owner: 0, units: [u], intent: MOVE, node: 3 });
    say(w, { type: 'then', owner: 0, units: [u], intent: MOVE, node: 6 });
    expect(snapshot(w, 0).steps).toEqual([{ unit: u, list: [[MOVE, 6]] }]);
    run(w, 40); expect(w.node[u]).not.toBe(6); expect(w.steps.has(u)).toBe(true);
    run(w, 1200); expect(w.node[u]).toBe(6); expect(w.steps.size).toBe(0);
  });
  it('steps run in order, can be reordered and dropped', () => {
    const w = line(), u = spawn(w);
    say(w, { type: 'intent', owner: 0, units: [u], intent: MOVE, node: 2 });
    say(w, { type: 'then', owner: 0, units: [u], intent: MOVE, node: 4 });
    say(w, { type: 'then', owner: 0, units: [u], intent: MOVE, node: 8 });
    say(w, { type: 'thenEdit', owner: 0, unit: u, index: 1, op: 1 });
    expect(w.steps.get(u)?.map((s) => s.node)).toEqual([8, 4]);
    say(w, { type: 'thenEdit', owner: 0, unit: u, index: 0, op: 0 });
    expect(w.steps.get(u)?.map((s) => s.node)).toEqual([4]);
    run(w, 2000); expect(w.node[u]).toBe(4);
  });
  it('a plain order or a Stop clears the queue', () => {
    const w = line(), u = spawn(w);
    say(w, { type: 'intent', owner: 0, units: [u], intent: MOVE, node: 2 });
    say(w, { type: 'then', owner: 0, units: [u], intent: MOVE, node: 6 });
    say(w, { type: 'intent', owner: 0, units: [u], intent: MOVE, node: 1 }); expect(w.steps.size).toBe(0);
    say(w, { type: 'then', owner: 0, units: [u], intent: MOVE, node: 6 });
    say(w, { type: 'stop', unit: u }); expect(w.steps.size).toBe(0);
  });
  it('refuses Defend steps, a fifth step and steps for another nation, with a reason', () => {
    const w = line(), u = spawn(w);
    say(w, { type: 'then', owner: 0, units: [u], intent: 4, node: 3 }); expect(snapshot(w, 0).refused.at(-1)?.[1]).toMatch(/never end/);
    for (let i = 0; i < STEP_MAX + 1; i++) say(w, { type: 'then', owner: 0, units: [u], intent: MOVE, node: 2 + i });
    expect(w.steps.get(u)?.length).toBe(STEP_MAX);
    say(w, { type: 'then', owner: 1, units: [u], intent: HOLD_I, node: 3 }); expect(w.steps.get(u)?.length).toBe(STEP_MAX);
  });
  it('saves and loads the queue, and the hash tells it apart', () => {
    const w = line(), u = spawn(w), h0 = hashWorld(w);
    say(w, { type: 'intent', owner: 0, units: [u], intent: MOVE, node: 2 });
    say(w, { type: 'then', owner: 0, units: [u], intent: MOVE, node: 6 });
    const w2 = fromSave(toSave(w, 'test') as never) as World; attachNav(w2, w.nav as never);
    expect(w2.steps.get(u)?.length).toBe(1); expect(hashWorld(w)).not.toBe(h0);
  });
});

describe('Escort', () => {
  const two = (): [World, number, number] => { const w = line(), a = spawn(w); const b = spawn(w); return [w, a, b]; };
  it('an escort follows its charge and keeps up as it moves on', () => {
    const [w, a, b] = two();
    say(w, { type: 'escort', owner: 0, unit: a, target: b }); expect(snapshot(w, 0).escort).toEqual([[a, b]]);
    say(w, { type: 'intent', owner: 0, units: [b], intent: MOVE, node: 5 }); run(w, 1500);
    expect(w.node[b]).toBe(5); expect(w.node[a]).toBe(5);
  });
  it('a plain order or Stop frees the escort; refuses foreign, own and air targets', () => {
    const [w, a, b] = two();
    say(w, { type: 'escort', owner: 0, unit: a, target: a }); expect(w.escort.size).toBe(0);
    say(w, { type: 'escort', owner: 1, unit: a, target: b }); expect(w.escort.size).toBe(0);
    say(w, { type: 'escort', owner: 0, unit: a, target: b }); say(w, { type: 'stop', unit: a }); expect(w.escort.size).toBe(0);
    say(w, { type: 'escort', owner: 0, unit: a, target: b }); say(w, { type: 'intent', owner: 0, units: [a], intent: MOVE, node: 2 }); expect(w.escort.size).toBe(0);
    say(w, { type: 'escort', owner: 0, unit: a, target: b }); say(w, { type: 'escort', owner: 0, unit: a, target: -1 }); expect(w.escort.size).toBe(0);
  });
  it('ends when the charge is gone, and is saved', () => {
    const [w, a, b] = two(); say(w, { type: 'escort', owner: 0, unit: a, target: b });
    const w2 = fromSave(toSave(w, 'test') as never) as World; expect(w2.escort.get(a)).toBe(b);
    w.str[b] = 0; run(w, 20); expect(w.escort.size).toBe(0);
  });
});
