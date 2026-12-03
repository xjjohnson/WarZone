import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, snapshot, toSave, fromSave, encodeSave, decodeSave, hashWorld, ATTACK, ROUND_TICKS, engagedNow, type World } from './index.js';
import { declareWar } from './nations.js';
import { contactsOf } from './sense.js';

const KM = 1000, ARMOUR = 1, FOOT = 2;
function line(): World {
  const g = makeGraph(Array.from({ length: 11 }, (_, i) => [i * 10 * KM, 0] as [number, number]), Array.from({ length: 10 }, (_, i) => ({ a: i, b: i + 1, speed: 100 })));
  const w = createWorld(1), adj = buildAdjacency(g);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  return w;
}
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };
const spawn = (w: World, node: number, owner: number, kind = ARMOUR): number => { enqueue(w, { type: 'spawnAt', owner, node, kind }); step(w); return w.count - 1; };

describe('battles in rounds', () => {
  it('a marching unit stops when it meets an enemy, and goes on once the enemy is gone', () => {
    const w = line(), a = spawn(w, 0, 0), e = spawn(w, 5, 1);
    enqueue(w, { type: 'moveTo', unit: a, node: 9 }); run(w, 800);
    expect(engagedNow(w, a)).toBe(true); expect(engagedNow(w, e)).toBe(true);
    const x = w.x[a] as number; expect(x).toBeGreaterThan(40 * KM); expect(x).toBeLessThan(50 * KM); // held 3 km or so short of the enemy
    run(w, 60); expect(w.x[a]).toBe(x); // it does not creep on while fighting
    w.str[e] = 0; run(w, 20); expect(engagedNow(w, a)).toBe(false);
    run(w, 900); expect(w.node[a]).toBe(9);
  });
  it('hits land together once a round (15 game minutes), not every sweep', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: FOOT }); enqueue(w, { type: 'spawn', owner: 1, x: 1500, y: 0, kind: FOOT }); step(w);
    run(w, ROUND_TICKS - 5); expect(w.str[0]).toBe(100); expect(w.str[1]).toBe(100); // in contact, no round yet
    run(w, 10); expect(w.str[0]).toBeLessThan(100); expect(w.str[1]).toBeLessThan(100); // the first round lands 15 game minutes after contact
    const s = w.str[0] as number; run(w, ROUND_TICKS - 20); expect(w.str[0]).toBe(s); // nothing more until the next round
    run(w, 30); expect(w.str[0]).toBeLessThan(s);
  });
  it('a fight is a battle record with both sides, and a short report once it is over', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: ARMOUR }); enqueue(w, { type: 'spawn', owner: 1, x: 1500, y: 0, kind: FOOT }); step(w);
    run(w, ROUND_TICKS + 10);
    const s = snapshot(w, 0);
    expect(s.battles.length).toBe(1); expect(s.battles[0]?.mine[0]).toBe(1); expect(s.battles[0]?.foe[0]).toBe(1); expect(s.battles[0]?.rounds).toBe(1); expect(s.battles[0]?.next).toBeGreaterThan(0);
    expect(s.eng[0]).toBe(1);
    run(w, 6000);
    const e = snapshot(w, 0).ended; expect(e.length).toBeGreaterThan(0);
    const last = e[e.length - 1]!; expect(last.sides.map((q) => q.owner)).toEqual([0, 1]); expect(last.rounds).toBeGreaterThan(1);
    expect(last.sides[1]!.end).toBeLessThan(last.sides[1]!.start);
  });
  it('Withdraw breaks off the fight and drives to the nearest place or depot; a unit not in a battle refuses', () => {
    const w = line(); enqueue(w, { type: 'claim', owner: 0, node: 1 }); step(w);
    const a = spawn(w, 4, 0), e = spawn(w, 4, 1);
    run(w, 40); expect(engagedNow(w, a)).toBe(true);
    enqueue(w, { type: 'withdraw', owner: 0, unit: e }); step(w); // not its owner's: nothing happens
    expect(engagedNow(w, e)).toBe(true);
    enqueue(w, { type: 'withdraw', owner: 0, unit: a }); step(w);
    expect(engagedNow(w, a)).toBe(false); expect(w.dest[a]).toBe(1);
    run(w, 200); expect(w.node[a]).toBeLessThan(4);
    const b = spawn(w, 0, 0); enqueue(w, { type: 'withdraw', owner: 0, unit: b }); step(w);
    expect(snapshot(w, 0).refused.at(-1)?.[1]).toMatch(/not in a battle/);
  });
  it('a unit under its fall-back percent that is losing breaks off at the end of a round; the winner stays', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: FOOT }); enqueue(w, { type: 'spawn', owner: 1, x: 1500, y: 0, kind: ARMOUR }); step(w);
    run(w, ROUND_TICKS * 40);
    expect(engagedNow(w, 0)).toBe(false); expect(w.eng[0]).toBeLessThan(0); expect(w.str[0]).toBeGreaterThan(0); // got away alive
    expect(Math.abs((w.x[0] as number) - (w.x[1] as number))).toBeGreaterThan(3000);
  });
  it('Attack holds the mark and the unit in the fight until the target is clear, then finishes on arrival', () => {
    const w = line(), a = spawn(w, 0, 0), e = spawn(w, 5, 1); enqueue(w, { type: 'claim', owner: 1, node: 5 }); step(w); declareWar(w, 0, 1);
    enqueue(w, { type: 'intent', owner: 0, units: [a], intent: ATTACK, node: 5 }); run(w, 800);
    expect(engagedNow(w, a)).toBe(true); expect(w.intents.get(a)?.k).toBe(ATTACK); expect(w.node[a]).toBeLessThan(5);
    w.str[e] = 0; run(w, 900);
    expect(w.x[a]).toBeGreaterThan(40 * KM); expect(w.intents.get(a)?.k).toBe(ATTACK); // it stops in reach of the place and goes on shooting it
    w.places.get(5)!.owner = 0; run(w, 20); expect(w.intents.has(a)).toBe(false);
  });
  it('Attack on a contact you can see works on your own ground, follows it, and holds the fight', () => {
    const w = line(), a = spawn(w, 0, 0), e = spawn(w, 6, 1); for (const n of [3, 6]) enqueue(w, { type: 'claim', owner: 0, node: n }); step(w); declareWar(w, 0, 1);
    const see = (): void => { contactsOf(w, 0).set(e, { unit: e, x: w.x[e] as number, y: w.y[e] as number, t: w.tick, level: 3, cat: -1, kind: ARMOUR, owner: 1 }); };
    see(); enqueue(w, { type: 'intent', owner: 0, units: [a], intent: ATTACK, node: 6 }); step(w);
    expect(snapshot(w, 0).refused.at(-1)?.[1]).toMatch(/own ground/); // the plain Attack refuses ground you hold
    see(); enqueue(w, { type: 'intent', owner: 0, units: [a], intent: ATTACK, node: 6, hunt: e }); step(w);
    expect(w.intents.get(a)?.hunt).toBe(e); expect(w.dest[a]).toBe(6);
    w.tx[e] = w.x[e] as number; // it stands there: the unit drives up and fights it
    run(w, 1200); expect(engagedNow(w, a)).toBe(true); expect(w.intents.get(a)?.k).toBe(ATTACK);
    expect((w.x[e] as number) - (w.x[a] as number)).toBeLessThan(3500); expect(w.str[e]).toBeLessThan(100);
  });
  it('a contact you do not hold, or a nation you are not at war with, is refused', () => {
    const w = line(), a = spawn(w, 0, 0), e = spawn(w, 6, 1);
    enqueue(w, { type: 'intent', owner: 0, units: [a], intent: ATTACK, node: 6, hunt: e }); step(w);
    expect(snapshot(w, 0).refused.at(-1)?.[1]).toMatch(/no longer have that contact/);
    contactsOf(w, 0).set(e, { unit: e, x: 60000, y: 0, t: w.tick, level: 3, cat: -1, kind: ARMOUR, owner: 1 });
    enqueue(w, { type: 'intent', owner: 0, units: [a], intent: ATTACK, node: 6, hunt: e }); step(w);
    expect(snapshot(w, 0).refused.at(-1)?.[1]).toMatch(/not at war/);
  });
  it('a unit that falls is reported with where it stood, for the fading mark on the map', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: ARMOUR }); enqueue(w, { type: 'spawn', owner: 1, x: 1500, y: 0, kind: FOOT }); step(w);
    w.str[1] = 4; w.fallback[1] = 0; run(w, ROUND_TICKS * 3);
    const r = w.reports.find((q) => q.unit === 1 && q.reason === 'destroyed');
    expect(r).toBeTruthy(); expect(r?.x).toBe(1500); expect(r?.y).toBe(0);
  });
  it('saves keep who is in contact and the battle records', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: FOOT }); enqueue(w, { type: 'spawn', owner: 1, x: 1500, y: 0, kind: FOOT }); step(w);
    run(w, ROUND_TICKS + 20);
    const v = fromSave(decodeSave(encodeSave(toSave(w))) as ReturnType<typeof toSave>);
    expect(v.battles.length).toBe(1); expect(hashWorld(v)).toBe(hashWorld(w));
    run(w, 400); run(v, 400); expect(hashWorld(v)).toBe(hashWorld(w)); expect(JSON.stringify(v.battles)).toBe(JSON.stringify(w.battles));
  });
});
