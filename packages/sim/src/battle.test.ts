import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, snapshot, toSave, fromSave, encodeSave, decodeSave, hashWorld, KINDS, OFFROAD_K, TICK_SECONDS, MIGRATE, attachNav, contactsOf, XC_VEHICLE, XC_FOOT, LIFT_MAX, type Nav } from './index.js';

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

describe('terrain effects', () => {
  // a tiny road graph: two junctions 20 km apart; terrain: flat plains west of x = 0, mountains east, a 400 m knoll at (5000, 50000)
  const nav = (): Nav => {
    const nodeX = new Float32Array([-20000, 0]), nodeY = new Float32Array([0, 0]);
    return {
      nodeX, nodeY, nodeElev: new Int16Array([1000, 1000]), edgeA: new Uint32Array([0]), edgeB: new Uint32Array([1]), edgeLen: new Uint32Array([20000]), edgeSpeed: new Uint8Array([90]), edgeUp: new Uint16Array([0]),
      edgeShapeStart: new Uint32Array([0, 2]), shapeX: new Float32Array([-20000, 0]), shapeY: new Float32Array([0, 0]),
      adj: { start: new Uint32Array([0, 1, 2]), edge: new Uint32Array([0, 0]) },
      route: (a, b) => (a === b ? { nodes: [a], edges: [] } : { nodes: [a, b], edges: [0] }),
      terrain: (x, y) => (Math.hypot(x - 5000, y - 50000) < 2000 ? { elev: 1400, around: 1000, relief: 400 } : x < 0 ? { elev: 1000, around: 1000, relief: 20 } : { elev: 2500, around: 2400, relief: 1200 }),
    };
  };
  const drive = (x: number, kind: number): number => {
    const w = createWorld(1); attachNav(w, nav());
    enqueue(w, { type: 'spawn', owner: 0, x, y: 10000, kind }); step(w);
    enqueue(w, { type: 'maneuver', unit: 0, x: x + 100000, y: 10000 });
    for (let t = 0; t < 10; t++) step(w);
    return (w.x[0] as number) - x;
  };
  it('open plains are faster and mountains slower across country, less so on foot', () => {
    const plain = drive(-90000, ARMOUR), mtn = drive(10000, ARMOUR);
    expect(plain / mtn).toBeCloseTo(XC_VEHICLE[1]! / XC_VEHICLE[4]!, 1);
    expect(drive(-90000, FOOT) / drive(10000, FOOT)).toBeCloseTo(XC_FOOT[1]! / XC_FOOT[4]!, 1);
  });
  it('a unit on high ground sees farther', () => {
    const sees = (ox: number, oy: number): boolean => {
      const w = createWorld(1); attachNav(w, nav());
      enqueue(w, { type: 'spawn', owner: 0, x: ox, y: oy, kind: FOOT });
      enqueue(w, { type: 'spawn', owner: 1, x: ox + 1700, y: oy, kind: ARMOUR }); // foot sight 2 km x 0.6 for a target standing still = 1.2 km; +50% on high ground = 1.8 km
      for (let t = 0; t < 6; t++) step(w);
      return contactsOf(w, 0).has(1);
    };
    expect(sees(-50000, 0)).toBe(false); // flat plain: 1.7 km is beyond 1.2 km
    expect(sees(5000, 50000)).toBe(true); // on the knoll, 400 m above the land around: +50% sight
    const w = createWorld(1); attachNav(w, nav()); enqueue(w, { type: 'spawn', owner: 0, x: 5000, y: 50000, kind: FOOT }); step(w);
    const s = snapshot(w, 0); expect(s.lift[0]).toBeCloseTo(1 + LIFT_MAX, 5); expect(s.env[0]).toBe(3);
  });
  it('an off-road unit given a road order drives to the nearest junction, then takes the road', () => {
    const w = createWorld(1); attachNav(w, nav());
    enqueue(w, { type: 'spawn', owner: 0, x: -21000, y: 1000, kind: ARMOUR }); step(w);
    enqueue(w, { type: 'maneuver', unit: 0, x: -21000, y: 1500 }); step(w);
    enqueue(w, { type: 'moveTo', unit: 0, node: 1 });
    for (let t = 0; t < 400; t++) step(w);
    expect(w.xc[0]).toBe(0); expect(w.node[0]).toBe(1); expect(w.x[0]).toBe(0);
  });
});
