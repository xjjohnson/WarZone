import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, contactsOf, attachNav, snapshot, toSave, fromSave, encodeSave, decodeSave, hashWorld, TRANSPORT_HELI, FIGHTER, BOMBER, SAM } from './index.js';
import { makeGraph } from '@frontline/data';

const nav = (g: ReturnType<typeof makeGraph>, los?: (n: number, dx: number, dy: number, h: number) => boolean): never =>
  Object.assign(g, { adj: { start: new Uint32Array(g.nodeX.length + 1), edge: new Uint32Array(0) }, los, route: () => null }) as never;
const run = (w: ReturnType<typeof createWorld>, ticks: number): void => { for (let i = 0; i < ticks; i++) step(w); };

describe('air movement', () => {
  it('a fighter flies a straight line at its cruise speed', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: FIGHTER });
    enqueue(w, { type: 'fly', unit: 0, x: 90000, y: 0, alt: 9000 });
    run(w, 1);
    expect(snapshot(w).state[0]).toBe(1);
    run(w, 600); // 600 ticks of 6 s = 1 hour at 900 km/h is 900 km; the leg is only 90 km so it has landed
    expect(w.x[0]).toBe(90000);
    expect(snapshot(w).alt[0]).toBe(9000);
    expect(snapshot(w).state[0]).toBe(0);
  });
  it('takes 6 minutes for 90 km at 900 km/h', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: FIGHTER });
    enqueue(w, { type: 'fly', unit: 0, x: 90000, y: 0, alt: 9000 });
    run(w, 59); expect(w.x[0]).toBeLessThan(90000); // 59 ticks = 5 min 54 s
    run(w, 2); expect(w.x[0]).toBe(90000);
  });
  it('refuses an altitude above the ceiling', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: TRANSPORT_HELI });
    enqueue(w, { type: 'fly', unit: 0, x: 5000, y: 0, alt: 6000 });
    run(w, 5);
    expect(w.x[0]).toBe(0);
  });
  it('a transport helicopter cannot lift off or land on ground above its hover ceiling', () => {
    const g = makeGraph([[0, 0], [20000, 0], [40000, 0]], [], [1500, 3200, 1500]);
    const lift = (to: [number, number]): number => {
      const w = createWorld(1); attachNav(w, nav(g));
      enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: TRANSPORT_HELI });
      enqueue(w, { type: 'fly', unit: 0, x: to[0], y: to[1], alt: 2000 });
      run(w, 600); return w.x[0] as number;
    };
    expect(lift([40000, 0])).toBe(40000); // low to low: fine
    expect(lift([20000, 0])).toBe(0); // landing on a 3,200 m plateau: refused
    const w = createWorld(1); attachNav(w, nav(g));
    enqueue(w, { type: 'spawn', owner: 0, x: 20000, y: 0, kind: TRANSPORT_HELI });
    enqueue(w, { type: 'fly', unit: 0, x: 0, y: 0, alt: 2000 });
    run(w, 100);
    expect(w.x[0]).toBe(20000); // lifting off from it: refused
  });
  it('saves and reloads with altitude and the same hash', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: BOMBER });
    enqueue(w, { type: 'fly', unit: 0, x: 50000, y: 0, alt: 300 });
    run(w, 10);
    const r = fromSave(decodeSave(encodeSave(toSave(w))));
    expect(hashWorld(r)).toBe(hashWorld(w));
    expect(r.alt[0]).toBe(300);
  });
});

describe('SAM radar and terrain masks', () => {
  // SAM site on node 0 (elevation 1000 m); a ridge to the east hides anything lower than 2,500 m above the site's ground in the valley beyond.
  const ridge = (_n: number, _dx: number, _dy: number, h: number): boolean => h > 1500;
  const track = (alt: number, kind = BOMBER, owner = 1): boolean => {
    const g = makeGraph([[0, 0]], [], [1000]);
    const w = createWorld(1); attachNav(w, nav(g, ridge));
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: SAM });
    enqueue(w, { type: 'spawn', owner, x: 40000, y: 0, kind });
    enqueue(w, { type: 'fly', unit: 1, x: 40000, y: 20000, alt });
    run(w, 6);
    return contactsOf(w, 0).has(1);
  };
  it('a bomber low in the valley is not seen, the same bomber high over the ridge is', () => {
    expect(track(1500)).toBe(false); // 500 m above the site: behind the ridge
    expect(track(9000)).toBe(true);
  });
  it('a SAM battery sees aircraft, not ground units', () => {
    const g = makeGraph([[0, 0], [30000, 0]], [{ a: 0, b: 1 }], [1000, 1000]);
    const w = createWorld(1); attachNav(w, nav(g));
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: SAM });
    enqueue(w, { type: 'spawnAt', owner: 1, node: 1, kind: 0 }); // a truck column 30 km away
    run(w, 6);
    expect(contactsOf(w, 0).size).toBe(0);
  });
  it('a SAM battery sees a high aircraft at 50 km', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: SAM });
    enqueue(w, { type: 'spawn', owner: 1, x: 50000, y: 0, kind: BOMBER });
    run(w, 6);
    expect(contactsOf(w, 0).get(1)?.level).toBeGreaterThanOrEqual(1);
  });
});

describe('SAM interception', () => {
  const ridge = (_n: number, _dx: number, _dy: number, h: number): boolean => h > 1500;
  const pass = (alt: number): number => {
    const g = makeGraph([[0, 0]], [], [1000]);
    const w = createWorld(1); attachNav(w, nav(g, ridge));
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: SAM });
    enqueue(w, { type: 'spawn', owner: 1, x: -55000, y: 8000, kind: BOMBER });
    enqueue(w, { type: 'fly', unit: 1, x: 55000, y: 8000, alt });
    run(w, 1000);
    return w.str[1] as number;
  };
  it('a bomber flying high over the battery is shot down', () => expect(pass(9000)).toBe(0));
  it('the same bomber flying low behind the ridge line gets through untouched', () => expect(pass(1400)).toBe(100));
});

describe('cruise missiles', () => {
  const MISSILE = 13, MISSILE_STRENGTH_T = 10;
  it('blasts the units at the target point and the place beside it, and is spent', () => {
    const g = makeGraph([[40000, 0]], [], [100]);
    const w = createWorld(1); attachNav(w, nav(g));
    enqueue(w, { type: 'claim', owner: 1, node: 0 });
    enqueue(w, { type: 'spawn', owner: 1, x: 40500, y: 0, kind: 2 }); // foot patrol 500 m from the aim point
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: MISSILE });
    enqueue(w, { type: 'fly', unit: 1, x: 40000, y: 0, alt: 200 });
    run(w, 120); // 40 km at 850 km/h takes about 3 minutes
    expect(w.str[1]).toBe(0); // missile spent
    expect(w.str[0]).toBe(55);
    expect(w.places.get(0)!.integrity).toBeLessThan(90);
  });
  it('waits on its launcher until it is given a target', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 1, x: 300, y: 0, kind: 2 });
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: MISSILE });
    run(w, 30);
    expect(w.str[1]).toBe(MISSILE_STRENGTH_T); expect(w.str[0]).toBe(100);
    enqueue(w, { type: 'fly', unit: 1, x: 300, y: 0, alt: 200 });
    run(w, 5);
    expect(w.str[1]).toBe(0); expect(w.str[0]).toBe(55);
  });
  it('a SAM battery can shoot it down on the way', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 1, x: 0, y: 0, kind: SAM });
    enqueue(w, { type: 'spawn', owner: 1, x: 40500, y: 0, kind: 2 });
    enqueue(w, { type: 'spawn', owner: 0, x: -50000, y: 0, kind: MISSILE });
    enqueue(w, { type: 'fly', unit: 2, x: 40000, y: 0, alt: 200 });
    run(w, 400);
    expect(w.str[2]).toBe(0);
    expect(w.str[1]).toBe(100); // the target was spared
  });
});

describe('ground radar and AWACS', () => {
  const GROUND_RADAR = 14, AWACS = 15;
  const sees = (obs: number, dist: number, tgtKind: number): boolean => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: obs });
    enqueue(w, { type: 'spawn', owner: 1, x: dist, y: 0, kind: tgtKind });
    run(w, 6);
    return contactsOf(w, 0).has(1);
  };
  it('a ground radar sees aircraft out to 80 km and the ground only at 35 percent of that', () => {
    expect(sees(GROUND_RADAR, 70000, BOMBER)).toBe(true);
    expect(sees(GROUND_RADAR, 90000, BOMBER)).toBe(false);
    expect(sees(GROUND_RADAR, 10000, 2)).toBe(true);
    expect(sees(GROUND_RADAR, 40000, 2)).toBe(false);
  });
  it('an AWACS sees aircraft out to 300 km, far beyond any ground radar', () => {
    expect(sees(AWACS, 250000, BOMBER)).toBe(true);
    expect(sees(AWACS, 350000, BOMBER)).toBe(false);
  });
});
