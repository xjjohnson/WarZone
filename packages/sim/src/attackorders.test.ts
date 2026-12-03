import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, snapshot, ATTACK, ROUND_TICKS, HOWITZER, type World } from './index.js';
import { declareWar } from './nations.js';
import { compoundTick } from './places.js';
import { stopRange } from './reach.js';

const KM = 1000, ARMOUR = 1;
function line(): World {
  const g = makeGraph(Array.from({ length: 11 }, (_, i) => [i * 10 * KM, 0] as [number, number]), Array.from({ length: 10 }, (_, i) => ({ a: i, b: i + 1, speed: 100 })));
  const w = createWorld(1), adj = buildAdjacency(g);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  return w;
}
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };
const spawn = (w: World, node: number, owner = 0, kind = ARMOUR): number => { enqueue(w, { type: 'spawnAt', owner, node, kind }); step(w); return w.count - 1; };
const claim = (w: World, owner: number, node: number): void => { enqueue(w, { type: 'claim', owner, node }); step(w); };
const dist = (w: World, u: number, node: number): number => Math.hypot((w.x[u] as number) - node * 10 * KM, w.y[u] as number);

describe('attack orders on places (Justin 2026-12-03)', () => {
  it('a tank sent at an enemy town stops in reach, shoots its integrity down and holds the order until the town changes hands', () => {
    const w = line(), a = spawn(w, 0); claim(w, 1, 6); declareWar(w, 0, 1);
    enqueue(w, { type: 'intent', owner: 0, units: [a], intent: ATTACK, node: 6 }); run(w, 1000);
    expect(dist(w, a, 6)).toBeLessThanOrEqual(stopRange(ARMOUR) + 500); expect(dist(w, a, 6)).toBeGreaterThan(500); // it did not drive on into the middle of town
    const p = w.places.get(6)!; expect(p.integrity).toBeLessThan(100); expect(w.intents.get(a)?.k).toBe(ATTACK);
    expect(w.ammo[a]).toBeLessThan(100);
    const i0 = p.integrity; run(w, 200); expect(p.integrity).toBeLessThan(i0);
    p.owner = 0; run(w, 20); expect(w.intents.has(a)).toBe(false);
  });
  it('a tank that holds a town long enough takes it, and the order ends', () => {
    const w = line(), a = spawn(w, 0); claim(w, 1, 6); declareWar(w, 0, 1);
    enqueue(w, { type: 'intent', owner: 0, units: [a], intent: ATTACK, node: 6 }); run(w, 3000);
    expect(w.places.get(6)!.owner).toBe(0); expect(w.intents.has(a)).toBe(false);
  });
  it('no fire without a war, or from a unit on Hold fire', () => {
    const w = line(), a = spawn(w, 5); claim(w, 1, 6); // peace
    enqueue(w, { type: 'orderMark', unit: a, k: ATTACK, node: 6 }); run(w, 600); expect(w.places.get(6)!.integrity).toBe(100);
    declareWar(w, 0, 1); enqueue(w, { type: 'roe', owner: 0, units: [a], rule: 0 } as never); run(w, 600);
    const held = w.places.get(6)!.integrity; run(w, 600); expect(w.places.get(6)!.integrity).toBe(held);
  });
  it('a howitzer stops at long range and shells a place only while a friendly unit is close enough to spot', () => {
    const w = line(), g = spawn(w, 0, 0, HOWITZER), s = spawn(w, 3); claim(w, 1, 6); declareWar(w, 0, 1);
    enqueue(w, { type: 'intent', owner: 0, units: [g], intent: ATTACK, node: 6 }); run(w, 3000);
    expect(dist(w, g, 6)).toBeGreaterThan(10 * KM); expect(dist(w, g, 6)).toBeLessThanOrEqual(stopRange(HOWITZER) + 1500);
    expect(w.places.get(6)!.integrity).toBe(100); // nobody near the town to see where the shells fall
    w.x[s] = 54000; w.y[s] = 0; w.node[s] = -1; run(w, 1500);
    const hit = w.places.get(6)!.integrity; expect(hit).toBeLessThan(100);
    w.str[s] = 0; run(w, 600); expect(w.places.get(6)!.integrity).toBeGreaterThanOrEqual(hit); // the spotter is gone: the shelling stops
  });
  it('a compound under direct fire loses structures as well as integrity', () => {
    const w = line(); claim(w, 1, 6);
    enqueue(w, { type: 'funds', owner: 1, value: 5000 }); step(w);
    const p = w.places.get(6)!; p.cmp = 1; p.b = [1, 1, 0, 0, 0, 1, 1]; compoundTick(w); step(w);
    expect(p.lay!.length).toBeGreaterThan(0); const hp0 = p.lay!.reduce((s, i) => s + i.hp, 0);
    const a = spawn(w, 5); declareWar(w, 0, 1); enqueue(w, { type: 'intent', owner: 0, units: [a], intent: ATTACK, node: 6 }); run(w, 4000);
    expect(p.lay!.reduce((s, i) => s + i.hp, 0)).toBeLessThan(hp0); expect(p.integrity).toBeLessThan(100);
  });
});

describe('a group fights as one', () => {
  /** Three platoons grouped at node 0 and an enemy tank 1.5 km west of them; then two members are moved east so only the first is in the enemy's reach. */
  const grouped = (join: boolean, spread = true): { w: World; us: number[]; e: number } => {
    const w = line(), us = [spawn(w, 0), spawn(w, 0), spawn(w, 0)].map((u) => u);
    if (join) { enqueue(w, { type: 'group', owner: 0, units: us, ech: 1 }); step(w); }
    enqueue(w, { type: 'spawn', owner: 1, x: -1500, y: 0, kind: ARMOUR }); step(w); declareWar(w, 0, 1);
    for (const u of us) w.fallback[u] = 0;
    if (spread) { w.x[us[1] as number] = 2000; w.x[us[2] as number] = 3500; }
    return { w, us, e: w.count - 1 };
  };
  it('damage taken is shared across the members, not taken by the one in front', () => {
    const solo = grouped(false); run(solo.w, ROUND_TICKS + 10);
    const sa = solo.us.map((u) => solo.w.str[u] as number); expect(sa[0]).toBeLessThan(sa[2] as number - 0.5); // only the front one is in the enemy's reach: it alone takes the hits
    const grp = grouped(true); run(grp.w, ROUND_TICKS + 10);
    const ga = grp.us.map((u) => grp.w.str[u] as number); expect(Math.max(...ga) - Math.min(...ga)).toBeLessThan(0.01);
    expect(ga[0]).toBeGreaterThan(sa[0] as number);
    const soloLost = 100 - (sa[0] as number), grpLost = ga.reduce((a, v) => a + (100 - v), 0); expect(grpLost).toBeGreaterThan(soloLost * 0.9); expect(grpLost).toBeLessThan(soloLost * 1.1); // the group takes the same hits, spread out (joining the fight does not triple them)
  });
  it('the firepower of the members adds up', () => {
    const solo = grouped(false), grp = grouped(true); run(solo.w, ROUND_TICKS * 3 + 10); run(grp.w, ROUND_TICKS * 3 + 10);
    expect(grp.w.str[grp.e] as number).toBeLessThan(solo.w.str[solo.e] as number);
  });
  it('a member that has gone away from the group is on its own', () => {
    const { w, us } = grouped(true); w.x[us[2] as number] = 20000; run(w, ROUND_TICKS + 10);
    expect(w.str[us[2] as number]).toBe(100);
  });
  it('a weak member takes only what it has and the others make up the rest', () => {
    const { w, us } = grouped(true, false); w.str[us[0] as number] = 1; run(w, ROUND_TICKS + 10);
    expect(w.str[us[0] as number]).toBe(0); expect(w.str[us[1] as number]).toBeLessThan(100); expect(w.str[us[1] as number]).toBe(w.str[us[2] as number]);
  });
  it('the snapshot lists the group', () => { const { w } = grouped(true); expect(snapshot(w, 0).forms.length).toBe(1); });
});
