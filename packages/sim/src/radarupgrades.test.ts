import { describe, it, expect } from 'vitest';
import { createWorld, enqueue, step } from './world.js';
import { TECHS } from './research.js';
import { sightOf, AIRBORNE_CAP_M } from './comms.js';
import { contactsOf, IDENTIFIED, CLASSIFIED } from './sense.js';

const idx = (n: string): number => TECHS.findIndex((t) => t.name === n);
const GROUND_RADAR = 14, AWACS = 15, ARMOUR = 1;

describe('radar range and identify-range research (design S8)', () => {
  it('stacked radar techs push a ground radar toward 250 km and an AWACS stops at 500 km', () => {
    const w = createWorld(1);
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: GROUND_RADAR }); enqueue(w, { type: 'spawn', owner: 0, x: 1000, y: 0, kind: AWACS }); step(w);
    expect(sightOf(w, 0)).toBe(80000);
    w.research.set(0, { done: ['Phased-array radar', 'Over-the-horizon radar', 'Wide-area surveillance radar', 'Strategic early warning'].map(idx), cur: -1, got: 0 });
    expect(sightOf(w, 0)).toBeGreaterThan(250000);
    expect(sightOf(w, 1)).toBe(AIRBORNE_CAP_M);
  });
  it('signal processing and target recognition move the identify range outward', () => {
    const level = (done: string[], d: number): number | undefined => {
      const w = createWorld(1);
      enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 0, kind: GROUND_RADAR }); enqueue(w, { type: 'spawn', owner: 1, x: d, y: 0, kind: ARMOUR }); step(w);
      w.research.set(0, { done: done.map(idx), cur: -1, got: 0 });
      for (let i = 0; i < 12; i++) step(w);
      return contactsOf(w, 0).get(1)?.level;
    };
    // a ground radar sees a standing column to 80000 x 0.35 x 0.6 = 16.8 km; level 2 radar identifies inside 30 percent of that
    expect(level([], 8000)).toBe(CLASSIFIED);
    expect(level(["Phased-array radar", "Signal processing", "Target recognition"], 8000)).toBe(IDENTIFIED);
  });
});
