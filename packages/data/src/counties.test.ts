import { describe, it, expect } from 'vitest';
import { makeCounties, fillCounty, countyAtPoint, encodeCounties, decodeCounties, countyEdges } from './counties.js';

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

describe('county edges', () => {
  it('finds the line between two counties and nothing at a coast', () => {
    const g = makeCounties(4, 2, 1000, 0, 2000, ['A', 'B'], [0, 0]);
    fillCounty(g, 1, [[[0, 2000], [2000, 2000], [2000, 0], [0, 0]]]); fillCounty(g, 2, [[[2000, 2000], [4000, 2000], [4000, 0], [2000, 0]]]);
    const e = countyEdges(g);
    expect(e.a.length).toBe(1); expect([...e.seg]).toEqual([2000, 2000, 2000, 0]); expect([e.a[0], e.b[0]]).toEqual([1, 2]);
  });
});
