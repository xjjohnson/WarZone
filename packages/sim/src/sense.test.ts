import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, snapshot, hashWorld, toSave, fromSave, encodeSave, decodeSave, contactsOf, SENSE_EVERY, FORGET_TICKS, DETECTED, CLASSIFIED, IDENTIFIED } from './index.js';
import type { World } from './index.js';

const RECON = 3, ARMOUR = 1, TRUCK = 0, DECOY = 4;
/** Observer (nation 0) at the origin; one idle target of nation 1 at distance d metres. Returns nation 0's contact on it. */
function seen(obsKind: number, tgtKind: number, d: number): ReturnType<typeof contactsOf> extends Map<number, infer C> ? C | undefined : never {
  const w = createWorld(1);
  enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: obsKind });
  enqueue(w, { type: 'spawn', owner: 1, x: d, y: 0, kind: tgtKind });
  step(w);
  return contactsOf(w, 0).get(1);
}

describe('AWACS', () => {
  const AWACS = 15, FIGHTER = 7;
  it('sees aircraft far off, moving ground units at a third of its range, never ones standing still', () => {
    expect(seen(AWACS, FIGHTER, 200000)).toBeDefined();
    expect(seen(AWACS, ARMOUR, 50000)).toBeUndefined(); // standing still
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: AWACS });
    enqueue(w, { type: 'spawn', owner: 1, x: 40000, y: 0, kind: ARMOUR });
    step(w);
    expect(contactsOf(w, 0).get(1)).toBeUndefined();
  });
});

describe('sensors and contacts', () => {
  // a recon vehicle sees 10 km; a unit standing still shows 60% of itself, so 6 km. Recon looks harder than eyes: a category inside 90 percent, the type inside 70.
  it('detects, classifies and identifies at the expected ranges', () => {
    expect(seen(RECON, TRUCK, 7000)).toBeUndefined();
    expect(seen(RECON, TRUCK, 5500)?.level).toBe(DETECTED);
    expect(seen(RECON, TRUCK, 4800)?.level).toBe(CLASSIFIED);
    expect(seen(RECON, TRUCK, 3500)?.level).toBe(IDENTIFIED);
  });
  it('ordinary eyes classify inside 80 percent of their range and identify inside 50', () => {
    // an armoured column sees 4 km, a standing truck shows 60 percent of itself: 2.4 km
    expect(seen(ARMOUR, TRUCK, 1800)?.level).toBe(CLASSIFIED);
    expect(seen(ARMOUR, TRUCK, 1000)?.level).toBe(IDENTIFIED);
  });
  it('reveals only as much as the level allows', () => {
    const d = seen(RECON, ARMOUR, 5800), c = seen(RECON, ARMOUR, 4800), i = seen(RECON, ARMOUR, 3500);
    expect([d?.cat, d?.kind, d?.owner]).toEqual([-1, -1, -1]);
    expect([c?.cat, c?.kind, c?.owner]).toEqual([1, -1, -1]);
    expect([i?.cat, i?.kind, i?.owner]).toEqual([1, ARMOUR, 1]);
  });
  it('a decoy and a real armoured column look the same at Classified, and a close recon pass exposes the decoy', () => {
    const a = seen(RECON, ARMOUR, 4800), b = seen(RECON, DECOY, 4800);
    expect({ ...a, unit: 0 }).toEqual({ ...b, unit: 0 });
    expect(seen(RECON, DECOY, 2500)?.kind).toBe(ARMOUR); // identified, but only as what it imitates
    expect(seen(RECON, DECOY, 1500)?.kind).toBe(DECOY); // very close: exposed
    expect(seen(ARMOUR, DECOY, 1000)?.kind).toBe(ARMOUR); // an ordinary unit is fooled even up close
  });
  it('contacts keep their position and age, and are forgotten after 12 hours', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: RECON });
    enqueue(w, { type: 'spawn', owner: 1, x: 2000, y: 0, kind: TRUCK });
    step(w);
    expect(contactsOf(w, 0).get(1)?.t).toBe(0);
    w.x[0] = 500000; // the observer is elsewhere now, out of sight
    for (let i = 0; i < 2000; i++) step(w);
    const c = contactsOf(w, 0).get(1);
    expect(c?.t).toBeLessThan(SENSE_EVERY * 3); // last seen near the start, so it is a stale ghost
    expect(c?.level).toBe(IDENTIFIED);
    for (let i = 0; i < FORGET_TICKS; i++) step(w);
    expect(contactsOf(w, 0).get(1)).toBeUndefined();
  });
  it('the player view holds own units and contacts only, not the enemy truth', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: ARMOUR });
    enqueue(w, { type: 'spawn', owner: 1, x: 50000, y: 0, kind: ARMOUR });
    step(w);
    const s = snapshot(w, 0);
    expect(s.count).toBe(1);
    expect(s.contacts).toHaveLength(0);
    expect(snapshot(w, -1).count).toBe(2);
  });
  it('contacts are part of the saved state', () => {
    const w: World = createWorld(2);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: RECON });
    enqueue(w, { type: 'spawn', owner: 1, x: 3000, y: 0, kind: ARMOUR });
    for (let i = 0; i < 30; i++) step(w);
    const r = fromSave(decodeSave(encodeSave(toSave(w))));
    expect(hashWorld(r)).toBe(hashWorld(w));
    expect(contactsOf(r, 0).size).toBe(1);
  });
});

describe('AWACS ground picture (Justin 2026-12-02: aircraft, ships and heavier ground units, not people)', () => {
  const AWACS = 15, FOOT = 2;
  const watch = (kind: number, d: number, move: boolean) => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: AWACS });
    enqueue(w, { type: 'spawn', owner: 1, x: d, y: 0, kind });
    step(w);
    if (move) enqueue(w, { type: 'maneuver', unit: 1, x: d, y: 20000 });
    for (let i = 0; i < 8; i++) step(w);
    return contactsOf(w, 0).get(1);
  };
  it('sees moving armour and trucks at a fifth of its range, never people on foot or units standing still', () => {
    expect(watch(ARMOUR, 35000, true)?.level).toBe(DETECTED);
    expect(watch(TRUCK, 35000, true)?.level).toBe(DETECTED);
    expect(watch(ARMOUR, 70000, true)).toBeUndefined(); // beyond 60 km
    expect(watch(FOOT, 10000, true)).toBeUndefined();
    expect(watch(ARMOUR, 50000, false)).toBeUndefined();
  });
  it('never identifies what it sees on the ground, even close in', () => {
    const c = watch(ARMOUR, 5000, true);
    expect(c?.level).toBe(CLASSIFIED);
    expect(c?.kind).toBe(-1);
  });
});

describe('radar does not see through a decoy', () => {
  it('a ground radar identifies a decoy column as the armour it imitates, and only recon exposes it', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: 14 });
    enqueue(w, { type: 'spawn', owner: 1, x: 2000, y: 0, kind: DECOY });
    step(w); for (let i = 0; i < 6; i++) step(w);
    expect(contactsOf(w, 0).get(1)).toMatchObject({ level: IDENTIFIED, kind: ARMOUR });
  });
});
