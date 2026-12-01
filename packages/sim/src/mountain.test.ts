import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, contactsOf, attachNav, edgeSpeedMs } from './index.js';
import { makeGraph } from '@frontline/data';

const RECON = 3, TRUCK = 0;
/** Recon on node 0, a truck on node 1 five kilometres east. `los` plays the horizon table. */
function contact(los: ((n: number, dx: number, dy: number, h: number) => boolean) | undefined, elev: number[]): boolean {
  const g = makeGraph([[0, 0], [5000, 0]], [{ a: 0, b: 1 }], elev);
  const w = createWorld(1);
  attachNav(w, Object.assign(g, { adj: { start: new Uint32Array([0, 1, 2]), edge: new Uint32Array([0, 0]) }, los, route: () => null }) as never);
  enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: RECON });
  enqueue(w, { type: 'spawnAt', owner: 1, node: 1, kind: TRUCK });
  step(w);
  return contactsOf(w, 0).has(1);
}

describe('mountain warfare: horizon masks', () => {
  it('sees the truck in open country', () => expect(contact(undefined, [1000, 1000])).toBe(true));
  it('a ridge in that direction hides a truck in the valley', () => {
    const calls: number[][] = [];
    const los = (n: number, dx: number, dy: number, h: number): boolean => { calls.push([n, dx, dy, h]); return h > 300; };
    expect(contact(los, [2500, 1800])).toBe(false);
    expect(calls[0]).toEqual([0, 5000, 0, -700]);
  });
  it('the same truck on a peak above the ridge line is visible', () => expect(contact((_n, _dx, _dy, h) => h > 300, [1000, 1800])).toBe(true));
});

describe('mountain warfare: canyons and high roads', () => {
  const RECON2 = 3, ARMOUR = 1, FOOT = 2;
  it('a unit standing still in a canyon is harder to see', () => {
    const run = (rugged: number): boolean => {
      const g = makeGraph([[0, 0], [5000, 0]], [{ a: 0, b: 1 }], [1000, 1000]);
      const w = createWorld(1);
      attachNav(w, Object.assign(g, { adj: { start: new Uint32Array([0, 1, 2]), edge: new Uint32Array([0, 0]) }, rugged: () => rugged, route: () => null }) as never);
      enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: RECON2 });
      enqueue(w, { type: 'spawnAt', owner: 1, node: 1, kind: TRUCK });
      step(w);
      return contactsOf(w, 0).has(1);
    };
    expect(run(0)).toBe(true); // 5 km is inside a recon's 6 km still-unit range
    expect(run(1)).toBe(false); // the canyon shrinks it to 3.6 km
  });
  it('armour slows on a high road but foot troops do not', () => {
    const g = makeGraph([[0, 0], [10000, 0]], [{ a: 0, b: 1, speed: 60 }], [3000, 3200]);
    const lo = makeGraph([[0, 0], [10000, 0]], [{ a: 0, b: 1, speed: 60 }], [1000, 1200]);
    expect(edgeSpeedMs(g as never, 0, ARMOUR)).toBeCloseTo(edgeSpeedMs(lo as never, 0, ARMOUR) * 0.75, 6);
    expect(edgeSpeedMs(g as never, 0, FOOT)).toBeCloseTo(edgeSpeedMs(lo as never, 0, FOOT), 6);
  });
});
