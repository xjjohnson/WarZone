import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, snapshot, toSave, fromSave, encodeSave, decodeSave, hashWorld, KINDS, OFFROAD_K, TICK_SECONDS, MIGRATE } from './index.js';

const ARMOUR = 1, FOOT = 2, FIGHTER = 7;

describe('battlefield orders', () => {
  it('a ground unit moves across country at a share of its road speed', () => {
    const w = createWorld(3);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: ARMOUR }); step(w);
    enqueue(w, { type: 'maneuver', unit: 0, x: 100000, y: 0 });
    for (let t = 0; t < 100; t++) step(w);
    const v = (KINDS[ARMOUR].kmh / 3.6) * OFFROAD_K * TICK_SECONDS * 100;
    expect(w.x[0]).toBeCloseTo(v, -1);
    expect(snapshot(w, 0).state[0]).toBe(1);
  });
  it('aircraft cannot be given a ground manoeuvre', () => {
    const w = createWorld(3);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: FIGHTER }); step(w);
    enqueue(w, { type: 'maneuver', unit: 0, x: 5000, y: 0 }); step(w);
    expect(w.xc[0]).toBe(0); expect(w.tx[0]).toBe(0);
  });
  it('stop halts a unit where it is', () => {
    const w = createWorld(3);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: FOOT }); step(w);
    enqueue(w, { type: 'maneuver', unit: 0, x: 5000, y: 0 });
    for (let t = 0; t < 10; t++) step(w);
    const x = w.x[0] as number;
    enqueue(w, { type: 'stop', unit: 0 });
    for (let t = 0; t < 10; t++) step(w);
    expect(w.x[0]).toBe(x); expect(x).toBeGreaterThan(0);
  });
  it('the snapshot carries strength, morale and entrenchment of own units only', () => {
    const w = createWorld(3);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: FOOT });
    enqueue(w, { type: 'spawn', owner: 1, x: 2000, y: 0, kind: FOOT });
    for (let t = 0; t < 200; t++) step(w);
    const s = snapshot(w, 0);
    expect(s.count).toBe(1);
    expect(s.str[0]).toBeLessThan(100); expect(s.mor[0]).toBeLessThan(100); expect(s.dug[0]).toBeGreaterThan(1);
  });
  it('cross-country orders survive a save and a version 8 save loads', () => {
    const w = createWorld(5);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: ARMOUR }); step(w);
    enqueue(w, { type: 'maneuver', unit: 0, x: 50000, y: 0 }); step(w);
    const r = fromSave(decodeSave(encodeSave(toSave(w))));
    for (let t = 0; t < 50; t++) { step(w); step(r); }
    expect(hashWorld(r)).toBe(hashWorld(w));
    const old = { ...toSave(w), v: 8 } as ReturnType<typeof toSave>; delete (old as { xc?: number[] }).xc;
    expect(MIGRATE[8]?.(old).xc).toEqual([0]);
  });
});
