import { describe, expect, it } from 'vitest';
import { clearLine, decodeSea, encodeSea, isWater, makeSea, nearestWater, seaRoute, setWater } from './sea.js';

/** 20x10 cells of 1 km: water everywhere except a land wall at column 10 with a gap at row 8. */
function bay() {
  const g = makeSea(20, 10, 1000, 0, 10000);
  for (let j = 0; j < 10; j++) for (let i = 0; i < 20; i++) if (i !== 10 || j >= 8) setWater(g, i, j);
  return g;
}

describe('sea grid', () => {
  it('round-trips and answers point queries', () => {
    const g = decodeSea(encodeSea(bay()));
    expect(isWater(g, 5500, 5500)).toBe(true);
    expect(isWater(g, 10500, 5500)).toBe(false); // the wall
    expect(isWater(g, -5, 5500)).toBe(false); // off the grid
  });
  it('a ship goes around a headland through the gap, never over land', () => {
    const g = bay();
    const route = seaRoute(g, 2500, 5500, 17500, 5500) as [number, number][];
    expect(route.length).toBeGreaterThanOrEqual(3);
    for (let i = 0; i + 1 < route.length; i++) expect(clearLine(g, (route[i] as number[])[0] as number, (route[i] as number[])[1] as number, (route[i + 1] as number[])[0] as number, (route[i + 1] as number[])[1] as number)).toBe(true);
    expect(route.some(([, y]) => y < 2500)).toBe(true); // passed the gap in the low rows
  });
  it('no route to a landlocked point or across a closed sea', () => {
    const g = bay();
    expect(seaRoute(g, 2500, 5500, 10500, 5500)).toBeNull();
    const closed = makeSea(20, 10, 1000, 0, 10000);
    for (let j = 0; j < 10; j++) for (let i = 0; i < 20; i++) if (i !== 10) setWater(closed, i, j);
    expect(seaRoute(closed, 2500, 5500, 17500, 5500)).toBeNull();
  });
  it('finds the water beside a port on land', () => {
    expect(nearestWater(bay(), 10500, 5500, 3000)).not.toBeNull();
    expect(nearestWater(bay(), 10500, 5500, 500)).toBeNull();
  });
});
