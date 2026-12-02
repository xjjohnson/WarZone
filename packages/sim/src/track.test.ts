import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, contactsOf, trackOf, compassOf, IDENTIFIED, CLASSIFIED, DETECTED, TICK_SECONDS } from './index.js';
import { merge } from './comms.js';
import type { Contact } from './index.js';

const sight = (unit: number, x: number, y: number, t: number, level = IDENTIFIED): Contact => ({ unit, x, y, t, level, cat: 1, kind: 1, owner: 1 });

describe('contact tracks', () => {
  it('gives no track from a single sighting', () => {
    const book = new Map<number, Contact>(); merge(book, sight(1, 0, 0, 0), CLASSIFIED, IDENTIFIED);
    expect(book.get(1)?.vx).toBeUndefined();
    expect(trackOf(book.get(1) as Contact, 0, [])).toBeNull();
  });
  it('gets a velocity from two sightings a sweep apart and smooths over more', () => {
    const book = new Map<number, Contact>();
    merge(book, sight(1, 0, 0, 0), CLASSIFIED, IDENTIFIED);
    merge(book, sight(1, 100, 0, 5), CLASSIFIED, IDENTIFIED);
    expect(book.get(1)?.vx).toBe(20);
    merge(book, sight(1, 300, 0, 10), CLASSIFIED, IDENTIFIED);
    expect(book.get(1)?.vx).toBe(30); // (20 + 40) / 2
    expect(book.get(1)?.n).toBe(3);
  });
  it('drops the track after a long gap and calls a tiny move standing still', () => {
    const book = new Map<number, Contact>();
    merge(book, sight(1, 0, 0, 0), CLASSIFIED, IDENTIFIED); merge(book, sight(1, 100, 0, 5), CLASSIFIED, IDENTIFIED);
    merge(book, sight(1, 5000, 0, 500), CLASSIFIED, IDENTIFIED);
    expect(book.get(1)?.vx).toBeUndefined();
    merge(book, sight(1, 5002, 0, 505), CLASSIFIED, IDENTIFIED);
    expect(book.get(1)?.vx).toBe(0);
  });
  it('reports speed, compass heading, and the place ahead only at Identified', () => {
    const c = sight(1, 0, 0, 0); c.vx = 0; c.vy = 100 / TICK_SECONDS * TICK_SECONDS; // 100 m per tick north = 16.7 m/s = 60 km/h
    const places: [number, number, number][] = [[7, 100, 30000], [8, 30000, 100], [9, 0, -20000], [10, 20000, 20000]];
    const t = trackOf(c, 0, places);
    expect(t).toMatchObject({ kmh: 60, heading: 0, moving: true });
    expect(t?.dest).toMatchObject({ node: 7, distM: 30000 });
    expect(t?.dest?.etaS).toBe(Math.round(30000 / (100 / TICK_SECONDS)));
    expect(trackOf({ ...c, level: CLASSIFIED }, 0, places)?.dest).toBeUndefined();
    expect(compassOf(t?.heading ?? 0)).toBe('north');
    expect(compassOf(225)).toBe('south-west');
  });
  it('says not moving under 3 km/h and grows the could-be-anywhere circle with age', () => {
    const c = sight(1, 0, 0, 0); c.vx = 0; c.vy = 0;
    expect(trackOf(c, 0, [])).toMatchObject({ moving: false, reachM: 0 });
    expect(trackOf(c, 100, [])?.reachM).toBe(Math.round(100 * TICK_SECONDS * 12)); // armour, 12 m/s
  });
  it('builds a track end to end from a recon unit watching a column drive past', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: 3 });
    enqueue(w, { type: 'spawn', owner: 1, x: 0, y: 2000, kind: 1 });
    step(w);
    enqueue(w, { type: 'maneuver', unit: 1, x: 6000, y: 2000 });
    for (let i = 0; i < 40; i++) step(w);
    const c = contactsOf(w, 0).get(1);
    expect(c?.level).toBeGreaterThanOrEqual(DETECTED);
    expect(c?.vx).toBeGreaterThan(0);
    expect(Math.abs(c?.vy ?? 9)).toBeLessThan(1);
    expect(trackOf(c as Contact, w.tick, [])?.heading).toBe(90);
  });
});

describe('tracks in saves and sources', () => {
  it('survive a save and load, and a rough local report clears the track', async () => {
    const { toSave, fromSave } = await import('./index.js');
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: 3 });
    enqueue(w, { type: 'spawn', owner: 1, x: 0, y: 2000, kind: 1 });
    step(w); enqueue(w, { type: 'maneuver', unit: 1, x: 6000, y: 2000 });
    for (let i = 0; i < 40; i++) step(w);
    const c = contactsOf(w, 0).get(1);
    expect(c?.by).toBe(3);
    const w2 = fromSave(toSave(w, 'test'));
    expect(contactsOf(w2, 0).get(1)).toMatchObject({ vx: c?.vx, vy: c?.vy, n: c?.n, by: 3 });
    const book = new Map<number, Contact>();
    merge(book, { ...sight(1, 0, 0, 0), by: 3 }, CLASSIFIED, IDENTIFIED); merge(book, { ...sight(1, 100, 0, 5), by: 3 }, CLASSIFIED, IDENTIFIED);
    merge(book, { ...sight(1, 2000, 0, 10), by: -2 }, CLASSIFIED, IDENTIFIED);
    expect(book.get(1)?.vx).toBeUndefined();
  });
});
