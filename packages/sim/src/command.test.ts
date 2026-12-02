import { describe, expect, it } from 'vitest';
import { makeGraph } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, snapshot, toSave, fromSave, encodeSave, decodeSave, type World } from './index.js';
import { compoundTick } from './places.js';
import { garrisonOf, defenceAt, DEFAULT_POSTS, STEP_TICKS, COUNTER_COST, RELOCATE_AUTO_TICKS } from './assault.js';
import { syncLayout } from './layout.js';

const ARMOUR = 1, HOUR = 600;
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };
function world(): World {
  const g = makeGraph([[0, 0], [60000, 0]], [{ a: 0, b: 1, speed: 80 }]);
  for (const k of [0, 1]) { (g.nodeKind as Uint8Array)[k] = 1; (g.nodePop as Uint32Array)[k] = 700000; }
  (g.nodeFlag as Uint8Array)[0] = 1;
  const w = createWorld(1);
  attachNav(w, Object.assign(g, { adj: { start: new Uint32Array(3), edge: new Uint32Array(0) }, route: () => null }) as never);
  enqueue(w, { type: 'claim', owner: 0, node: 0 }); enqueue(w, { type: 'claim', owner: 0, node: 1 }); enqueue(w, { type: 'funds', owner: 0, value: 5000 }); step(w);
  compoundTick(w);
  const p = w.places.get(0)!; p.b = [2, 1, 0, 0, 0, 1, 1, 0, 2, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; syncLayout(p);
  return w;
}
const attackers = (w: World, n: number): void => { for (let i = 0; i < n; i++) enqueue(w, { type: 'spawn', owner: 1, x: 1500, y: i * 30, kind: ARMOUR }); step(w); };
const total = (w: World): number => w.places.get(0)!.sq!.reduce((a, s) => a + s.n, 0);

describe('4B.8 take command', () => {
  it('switching on cuts the garrison into squads that match the posts, and off restores the shares', () => {
    const w = world(); const p = w.places.get(0)!;
    enqueue(w, { type: 'command', owner: 0, node: 0, on: true }); step(w);
    expect(p.sq!.length).toBeGreaterThan(4); expect(total(w)).toBeCloseTo(garrisonOf(p), 5);
    for (let k = 0; k < 5; k++) expect(p.post![k]).toBeCloseTo(DEFAULT_POSTS[k]!, 3);
    enqueue(w, { type: 'posts', owner: 0, node: 0, shares: [100, 0, 0, 0, 0] }); step(w); expect(p.post![0]).toBeCloseTo(40, 3); // Emergency posts are ignored while in command
    const i = p.sq!.findIndex((s) => s.at === 0); enqueue(w, { type: 'squad', owner: 0, node: 0, squad: i, to: 4 }); step(w);
    enqueue(w, { type: 'command', owner: 0, node: 0, on: false }); step(w);
    expect(p.sq).toBeUndefined(); expect(p.post!.reduce((a, b) => a + b, 0)).toBe(100); expect(p.post![4]).toBeGreaterThan(10);
  });
  it('a squad walks to its post and only then defends there', () => {
    const w = world(); const p = w.places.get(0)!; attackers(w, 2);
    enqueue(w, { type: 'command', owner: 0, node: 0, on: true }); step(w);
    const i = p.sq!.findIndex((s) => s.at === 0), before = defenceAt(p, 0), cmdBefore = defenceAt(p, 4);
    enqueue(w, { type: 'squad', owner: 0, node: 0, squad: i, to: 4 }); step(w);
    expect(defenceAt(p, 0)).toBeLessThan(before); expect(defenceAt(p, 4)).toBeCloseTo(cmdBefore, 5); // walking: defends nowhere
    run(w, 4 * STEP_TICKS + 20);
    expect(p.sq![i]!.at).toBe(4); expect(p.sq![i]!.to).toBe(-1); expect(defenceAt(p, 4)).toBeGreaterThan(cmdBefore);
    expect(snapshot(w, 0).assaults[0]?.cmd).toBe(1);
  });
  it('a counter-attack costs men for defence at its post until the phase ends', () => {
    const w = world(); const p = w.places.get(0)!; attackers(w, 3); run(w, 20);
    enqueue(w, { type: 'command', owner: 0, node: 0, on: true }); step(w);
    const i = p.sq!.findIndex((s) => s.at === 0), n = p.sq![i]!.n, d0 = defenceAt(p, 0), g0 = garrisonOf(p);
    enqueue(w, { type: 'squad', owner: 0, node: 0, squad: i, to: 0, counter: true }); step(w);
    expect(garrisonOf(p)).toBeLessThan(g0); expect(g0 - garrisonOf(p)).toBeGreaterThan(n * COUNTER_COST * 0.5);
    expect(p.sq![i]!.ctr).toBe(1); expect(defenceAt(p, 0)).toBeGreaterThan(d0 - n * COUNTER_COST * 2);
  });
  it('saves and loads squads, and a lost capital is replaced after a short delay', () => {
    const w = world(); enqueue(w, { type: 'command', owner: 0, node: 0, on: true }); step(w);
    const w2 = fromSave(decodeSave(encodeSave(toSave(w)))); expect(w2.places.get(0)!.sq!.length).toBe(w.places.get(0)!.sq!.length);
    expect(RELOCATE_AUTO_TICKS).toBeLessThanOrEqual(6 * HOUR);
  });
});
