import { describe, it, expect } from 'vitest';
import { makeCounties, fillCounty, countyAtPoint, encodeCounties, decodeCounties } from './counties.js';

describe('county grid', () => {
  const g = makeCounties(10, 10, 1000, -5000, 5000, ['Alpha', 'Beta'], [0, 1]);
  fillCounty(g, 1, [[[-5000, 5000], [0, 5000], [0, -5000], [-5000, -5000]]]);
  fillCounty(g, 2, [[[0, 5000], [5000, 5000], [5000, -5000], [0, -5000]]]);
  it('finds the county under a point and none outside', () => {
    expect(countyAtPoint(g, -2500, 0)).toBe(1); expect(countyAtPoint(g, 2500, 0)).toBe(2);
    expect(countyAtPoint(g, 9000, 0)).toBe(0); expect(countyAtPoint(g, 0, 9000)).toBe(0);
  });
  it('round trips through bytes', () => {
    const d = decodeCounties(encodeCounties(g));
    expect(d.names).toEqual(['Alpha', 'Beta']); expect([...d.state]).toEqual([0, 1]);
    expect(countyAtPoint(d, -2500, 0)).toBe(1); expect(countyAtPoint(d, 2500, -2500)).toBe(2);
  });
  it('leaves a hole empty', () => {
    const h = makeCounties(10, 10, 1000, -5000, 5000, ['Ring'], [0]);
    fillCounty(h, 1, [[[-5000, 5000], [5000, 5000], [5000, -5000], [-5000, -5000]], [[-2000, 2000], [2000, 2000], [2000, -2000], [-2000, -2000]]]);
    expect(countyAtPoint(h, 0, 0)).toBe(0); expect(countyAtPoint(h, -4000, 0)).toBe(1);
  });
});
