import { describe, expect, it } from 'vitest';
import { NODE_KIND, makeCounties, fillCounty } from '@frontline/data';
import { countySeats } from './seats.ts';
import type { Site } from './assemble.ts';

// three 10 km counties side by side on a 1 km grid; origin at 0,0
const grid = () => {
  const g = makeCounties(30, 10, 1000, 0, 10000, ['Aye County, TX', 'Bee County, TX', 'Cee County, TX'], [0, 0, 0]);
  [0, 1, 2].forEach((k) => fillCounty(g, k + 1, [[[k * 10000, 0], [k * 10000 + 10000, 0], [k * 10000 + 10000, 10000], [k * 10000, 10000]]]));
  return g;
};
const site = (x: number, y: number, name: string, pop: number, kind: number = NODE_KIND.town): Site => ({ p: [x, y], kind, name, pop, flag: 0, state: 0 });

describe('county seats', () => {
  it('leaves covered counties alone, picks the biggest small place, and falls back to the middle', () => {
    const sites = [site(5000, 5000, 'Aye Town', 8000), site(15000, 5000, 'Bee Airfield', 0, NODE_KIND.airfield)];
    const minor = [site(12000, 2000, 'Small', 600), site(18000, 8000, 'Bigger', 1500), site(2000, 2000, 'Ignored', 900)];
    const { added, report } = countySeats(sites, minor, grid(), [0, 0]);
    expect(report).toEqual({ empty: 2, fromOsm: 1, synthetic: 1 });
    expect(added.map((s) => s.name)).toEqual(['Bigger', 'Cee County seat']);
    expect(added.every((s) => s.kind === NODE_KIND.town)).toBe(true);
    const cee = added[1] as Site;
    expect(cee.p[0]).toBeGreaterThan(20000); expect(cee.p[0]).toBeLessThan(30000);
  });
});
