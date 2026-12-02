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

describe('recon drone and surveillance aircraft (design S6)', () => {
  const DRONE = 28, SURV = 29, DECOY = 4;
  const spawn = (w: World, owner: number, x: number, kind: number, alt = 0): number => { enqueue(w, { type: 'spawn', owner, x, y: 0, kind }); step(w); const id = w.count - 1; if (alt) w.alt[id] = alt; return id; };
  it('a drone identifies an armoured column close up and exposes a decoy', () => {
    const w = createWorld(1);
    spawn(w, 0, 0, DRONE, 2000); const t = spawn(w, 1, 2000, DECOY); void t;
    for (let i = 0; i < 12; i++) step(w);
    expect(contactsOf(w, 0).get(1)?.kind).toBe(4);
  });
  it('a surveillance aircraft sees a fighter at 100 km and a moving armoured column at 12 km, never a standing one', () => {
    const w = createWorld(1);
    spawn(w, 0, 0, SURV, 6000);
    const f = spawn(w, 1, 100000, 7, 5000);
    const a = spawn(w, 1, 12000, ARMOUR);
    enqueue(w, { type: 'maneuver', unit: a, x: 12000, y: 10000 });
    const s = spawn(w, 1, 9000, ARMOUR);
    for (let i = 0; i < 12; i++) step(w);
    expect(contactsOf(w, 0).get(f)).toBeDefined();
    expect(contactsOf(w, 0).get(a)).toBeDefined();
    expect(contactsOf(w, 0).get(s)).toBeUndefined();
  });
});
