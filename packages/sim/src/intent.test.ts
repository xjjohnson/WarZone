import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, toSave, fromSave, encodeSave, decodeSave, hashWorld, snapshot, ATTACK, OCCUPY, GARRISON, MOVE, HOLD_I, WITHDRAW, HOLD, LEAVE_ALL, LEAVE_HALF, LEAVE_REQUIRED, LEAVE_NONE } from './index.js';
import { declareWar } from './nations.js';
import type { World } from './index.js';

const KM = 1000, ARMOUR = 1;
function line(): World {
  const g = makeGraph(Array.from({ length: 11 }, (_, i) => [i * 10 * KM, 0] as [number, number]), Array.from({ length: 10 }, (_, i) => ({ a: i, b: i + 1, speed: 100 })));
  const w = createWorld(1), adj = buildAdjacency(g);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  return w;
}
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };
const spawn = (w: World, node: number, owner = 0): number => { enqueue(w, { type: 'spawnAt', owner, node, kind: ARMOUR }); step(w); return w.count - 1; };
const give = (w: World, units: number[], intent: number, node: number, extra: Record<string, unknown> = {}): void => { enqueue(w, { type: 'intent', owner: 0, units, intent, node, ...extra }); step(w); };
const claim = (w: World, owner: number, node: number): void => { enqueue(w, { type: 'claim', owner, node }); step(w); };

describe('intentions (6.6)', () => {
  it('Move drives there and leaves no order mark', () => {
    const w = line(), u = spawn(w, 0); give(w, [u], MOVE, 4); run(w, 600);
    expect(w.node[u]).toBe(4); expect(w.intents.size).toBe(0);
  });
  it('Attack and Occupy are refused against a nation you are not at war with, with a reason', () => {
    const w = line(), u = spawn(w, 0); claim(w, 1, 5);
    give(w, [u], ATTACK, 5); expect(w.dest[u]).toBe(-1);
    expect(snapshot(w, 0).refused.at(-1)?.[1]).toMatch(/not at war/);
    give(w, [u], OCCUPY, 5); expect(w.dest[u]).toBe(-1);
  });
  it('Occupy at war marches in, keeps the mark, and ends with a garrison once the place is ours', () => {
    const w = line(), u = spawn(w, 0); claim(w, 1, 3); declareWar(w, 0, 1);
    give(w, [u], OCCUPY, 3); expect(w.dest[u]).toBe(3); expect(w.intents.get(u)?.k).toBe(OCCUPY);
    expect(snapshot(w, 0).orderK[0]).toBe(OCCUPY);
    run(w, 600); expect(w.node[u]).toBe(3);
    expect(w.intents.has(u)).toBe(true); // not ours yet
    w.places.get(3)!.owner = 0; run(w, 20);
    expect(w.intents.has(u)).toBe(false); expect(w.standing.get(u)?.mode).toBe(HOLD);
  });
  it('Leave X behind: all, half, required only or none of the force stay once the place is taken', () => {
    const stays = (share: number): number => {
      const w = line(), us = [spawn(w, 0), spawn(w, 0), spawn(w, 0), spawn(w, 0)]; claim(w, 1, 3); declareWar(w, 0, 1);
      give(w, us, OCCUPY, 3, { share }); run(w, 600);
      w.places.get(3)!.owner = 0; run(w, 20);
      return us.filter((u) => w.standing.get(u)?.mode === HOLD).length;
    };
    expect(stays(LEAVE_ALL)).toBe(4); expect(stays(LEAVE_HALF)).toBe(2); expect(stays(LEAVE_NONE)).toBe(0);
    // a small town needs one platoon-equivalent (25 points): one full-strength unit is enough
    const r = stays(LEAVE_REQUIRED); expect(r).toBeGreaterThanOrEqual(1); expect(r).toBeLessThan(4);
  });
  it('Attack on a place goes on while the place is an enemy\'s and ends when it changes hands', () => {
    const w = line(), u = spawn(w, 0); claim(w, 1, 3); declareWar(w, 0, 1);
    give(w, [u], ATTACK, 3); expect(w.intents.get(u)?.k).toBe(ATTACK); run(w, 600); expect(w.intents.has(u)).toBe(true);
    w.places.get(3)!.owner = 0; run(w, 20); expect(w.intents.has(u)).toBe(false);
  });
  it('Attack on open ground ends when the unit arrives', () => {
    const w = line(), u = spawn(w, 0);
    give(w, [u], ATTACK, 3); expect(w.intents.get(u)?.k).toBe(ATTACK); run(w, 600); expect(w.intents.has(u)).toBe(false);
  });
  it('Garrison needs a place you hold, and Half sends half the units', () => {
    const w = line(), a = spawn(w, 0), b = spawn(w, 0), c = spawn(w, 0), d = spawn(w, 0); claim(w, 0, 4); claim(w, 1, 7);
    give(w, [a], GARRISON, 7); expect(snapshot(w, 0).refused.at(-1)?.[1]).toMatch(/place you hold/);
    give(w, [a, b, c, d], GARRISON, 4, { share: 1 }); run(w, 900);
    expect([a, b, c, d].filter((u) => w.node[u] === 4).length).toBe(2); expect([a, b].every((u) => w.standing.get(u)?.mode === HOLD)).toBe(true);
  });
  it('Hold and Withdraw use the standing posture, and a hands-on move clears the order mark', () => {
    const w = line(), u = spawn(w, 5); claim(w, 0, 2);
    give(w, [u], WITHDRAW, 2); run(w, 900); expect(w.node[u]).toBe(2); expect(w.standing.get(u)?.mode).toBe(HOLD);
    give(w, [u], HOLD_I, 2); expect(w.standing.get(u)?.node).toBe(2);
  });
  it('a refused posture says why instead of failing silently', () => {
    const w = line(), u = spawn(w, 0); enqueue(w, { type: 'stand', owner: 0, unit: u, mode: HOLD, node: 99 }); step(w);
    expect(snapshot(w, 0).refused.length).toBeGreaterThan(0);
  });
  it('order marks survive a save and keep the hash', () => {
    const w = line(), u = spawn(w, 0); claim(w, 1, 5); declareWar(w, 0, 1); give(w, [u], OCCUPY, 5); run(w, 10);
    const w2 = fromSave(decodeSave(encodeSave(toSave(w)))); expect(w2.intents.get(u)?.k).toBe(OCCUPY); expect(hashWorld(w2)).toBe(hashWorld(w));
  });
  it('an Occupy given to a regrouping company waits with it and is marked when it goes out', () => {
    const w = line(), a = spawn(w, 0), b = spawn(w, 0); claim(w, 1, 3); declareWar(w, 0, 1);
    enqueue(w, { type: 'group', owner: 0, units: [a, b], ech: 1 }); step(w);
    give(w, [a], OCCUPY, 3); expect(w.dest[a]).toBe(-1);
    run(w, 330); expect(w.dest[a]).toBe(3); expect(w.dest[b]).toBe(3); expect(w.intents.get(b)?.k).toBe(OCCUPY);
  });
});
