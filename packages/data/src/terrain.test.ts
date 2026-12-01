import { describe, expect, it } from 'vitest';
import { makeTerrainSampler } from './terrain.js';

describe('terrain sampler', () => {
  it('reports height, the height around and roughness', () => {
    // 10 x 10 cells of 1 km, flat at 1000 m with one 1600 m peak cell in the middle
    const m = { w: 10, h: 10, cell: 1000, x0: 0, y1: 10000, offset: 500 };
    const g = new Uint16Array(100).fill(1500); g[5 * 10 + 5] = 2100;
    const t = makeTerrainSampler(m, g);
    const peak = t.at(5500, 4500)!, plain = t.at(500, 9500)!;
    expect(peak.elev).toBe(1600); expect(peak.relief).toBe(600); expect(peak.around).toBeCloseTo(1024, 0);
    expect(plain.elev).toBe(1000); expect(plain.relief).toBe(0);
    expect(t.at(-1, 0)).toBeNull();
  });
});
