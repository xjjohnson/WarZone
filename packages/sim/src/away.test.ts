import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, thinkTick, THINK_TICKS, atWar, setAway, awayTicks, catchUp, lookahead, alertKeys, toSave, fromSave, encodeSave, decodeSave, snapshot, type World } from './index.js';

const KM = 1000, ARMOUR = 1;
function duel(seed: number, aiArmour = 14, arch = 0): World {
  const g = makeGraph(Array.from({ length: 31 }, (_, i) => [i * 2.5 * KM, 0] as [number, number]), Array.from({ length: 30 }, (_, i) => ({ a: i, b: i + 1 })));
  for (let i = 0; i < 31; i++) g.nodeState[i] = i <= 14 ? 1 : 2;
  for (const n of [5, 25]) { g.nodeKind[n] = 1; g.nodePop[n] = 600000; }
  const adj = buildAdjacency(g), w = createWorld(seed);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl), stateAt: (x: number) => (x <= 36 * KM ? 1 : 2) }));
  enqueue(w, { type: 'hold', owner: 0, state: 1, held: true }); enqueue(w, { type: 'hold', owner: 1, state: 2, held: true });
  enqueue(w, { type: 'funds', owner: 0, value: 500 }); enqueue(w, { type: 'funds', owner: 1, value: 500 });
  enqueue(w, { type: 'peace', hours: 0 }); enqueue(w, { type: 'nation', nation: 1, archetype: arch });
  for (let k = 0; k < aiArmour; k++) enqueue(w, { type: 'spawnAt', owner: 1, node: 25, kind: ARMOUR });
  for (let k = 0; k < 8; k++) enqueue(w, { type: 'spawnAt', owner: 0, node: 5, kind: ARMOUR });
  step(w);
  return w;
}
const show = (w: World): void => {
  const book = w.contacts.get(1) ?? new Map(); w.contacts.set(1, book);
  for (let i = 0; i < w.count; i++) if (w.owner[i] === 0) book.set(i, { unit: i, x: w.x[i] as number, y: w.y[i] as number, t: w.tick, level: 3, cat: 1, kind: ARMOUR, owner: 0 });
};
function thinks(w: World, days: number): void {
  w.tick = Math.ceil(w.tick / THINK_TICKS) * THINK_TICKS;
  for (let t = 0; t < days * 48 && !atWar(w, 0, 1); t++) { w.tick += THINK_TICKS; show(w); thinkTick(w); }
}

/** The first seed where the hawk goes to war within a few days when nobody holds it back. */
const SEED = (() => { for (let s = 1; s <= 40; s++) { const w = duel(s); thinks(w, 6); if (atWar(w, 0, 1)) return s; } return 1; })();

describe('Away mode', () => {
  it('turns time away into ticks within the cap, and none when the clock pauses while closed', () => {
    expect(awayTicks(3600000, 12, true)).toBe(600);
    expect(awayTicks(30 * 3600000, 12, true)).toBe(12 * 600);
    expect(awayTicks(3600000, 12, false)).toBe(0);
    expect(awayTicks(-5, 12, true)).toBe(0);
  });
  it('a hawk that would attack holds its fire while you are away, once per pair, and attacks when you are back', () => {
    const w = duel(SEED); setAway(w, true); thinks(w, 12);
    expect(atWar(w, 0, 1)).toBe(false); expect(w.heldFire).toBeGreaterThan(0); expect(w.heldFire).toBeLessThanOrEqual(1);
    setAway(w, false); thinks(w, 12); expect(atWar(w, 0, 1)).toBe(true);
  });
  it('with the setting on, attacks can land while you are away', () => {
    const w = duel(SEED); enqueue(w, { type: 'awayRule', attacks: true }); step(w); setAway(w, true); thinks(w, 12);
    expect(atWar(w, 0, 1)).toBe(true); expect(w.heldFire).toBe(0); expect(snapshot(w, 0).attacksAway).toBe(true);
  });
  it('catchUp runs the ticks and always leaves Away mode', () => {
    const w = duel(3); const t0 = w.tick; let slices = 0;
    catchUp(w, 600, 200, () => { slices++; expect(w.away).toBe(true); });
    expect(w.tick - t0).toBe(600); expect(slices).toBe(3); expect(w.away).toBe(false);
  });
  it('the lookahead copy never touches the real world and finds what the real catch-up then produces', () => {
    const w = duel(SEED, 20); for (let k = 0; k < 6; k++) enqueue(w, { type: 'spawnAt', owner: 0, node: 20, kind: ARMOUR }); step(w); w.tick = Math.ceil(w.tick / THINK_TICKS) * THINK_TICKS; // think-aligned, so slices match
    const before = encodeSave(toSave(w)).length, key0 = [...alertKeys(w, 0).keys()].join();
    const found = lookahead(w, 0, 20000, 30);
    expect(w.tick % THINK_TICKS).toBe(0); expect(encodeSave(toSave(w)).length).toBe(before); expect([...alertKeys(w, 0).keys()].join()).toBe(key0);
    const real = fromSave(decodeSave(encodeSave(toSave(w)))); if (w.nav) real.nav = w.nav;
    const seen = new Set<string>(); catchUp(real, 20000, 30, () => { for (const k of alertKeys(real, 0).keys()) seen.add(k); });
    expect(found.length).toBeGreaterThan(0);
    for (const a of found) expect(seen.has(`${a.kind}:${a.node}:${a.nation}`)).toBe(true);
    expect(found.map((a) => a.tick)).toEqual([...found.map((a) => a.tick)].sort((x, y) => x - y));
  });
});
