import { describe, it, expect } from 'vitest';
import { createWorld, enqueue, step, type World } from './world.js';
import { contactsOf, DETECTED } from './sense.js';
import { MOBILE_RADAR, DEPLOY_TICKS, deployLeft, emitReach } from './index.js';

const FIGHTER = 7, ARMOUR = 1;
const mk = (): World => { const w = createWorld(1); enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: MOBILE_RADAR }); step(w); return w; };

describe('mobile radar (design S3)', () => {
  it('is blind and quiet until it has stood still for 15 minutes, then sees aircraft at 50 km', () => {
    const w = mk();
    enqueue(w, { type: 'spawn', owner: 1, x: 40000, y: 0, kind: FIGHTER }); step(w);
    expect(deployLeft(w, 0)).toBeGreaterThan(0);
    expect(emitReach(w, 0)).toBe(0);
    for (let i = 0; i < 10; i++) step(w);
    expect(contactsOf(w, 0).get(1)).toBeUndefined();
    for (let i = 0; i < DEPLOY_TICKS + 10; i++) step(w);
    expect(deployLeft(w, 0)).toBe(0);
    expect(emitReach(w, 0)).toBeGreaterThan(0);
    expect(contactsOf(w, 0).get(1)?.level).toBeGreaterThanOrEqual(DETECTED);
  });
  it('sees ground units out to 20 km and not beyond, and moving it packs it up again', () => {
    const w = mk();
    enqueue(w, { type: 'spawn', owner: 1, x: 12000, y: 0, kind: ARMOUR });
    enqueue(w, { type: 'spawn', owner: 1, x: 30000, y: 0, kind: ARMOUR });
    for (let i = 0; i < DEPLOY_TICKS + 20; i++) step(w);
    expect(contactsOf(w, 0).get(1)).toBeDefined();
    expect(contactsOf(w, 0).get(2)).toBeUndefined();
    enqueue(w, { type: 'maneuver', unit: 0, x: 0, y: 5000 });
    for (let i = 0; i < 10; i++) step(w);
    expect(deployLeft(w, 0)).toBeGreaterThan(0);
  });
});
