// Terrain under a point (design 5.2), from the pack's elevation grid: ground height, the average height around it and
// how rough the land is. The simulation uses it for cross-country speed and for the view from high ground.

export interface TerrainGridMeta { w: number; h: number; cell: number; x0: number; y1: number; offset: number }
export interface TerrainSample { elev: number; around: number; relief: number }
export interface TerrainSampler { at(x: number, y: number): TerrainSample | null }

/**
 * Precompute, for every cell, the mean and the spread (highest minus lowest) of the 5 x 5 cells around it (about 18 km
 * across at the pilot pack's 3.7 km cells). `grid` is row-major, top row first, values are metres plus `offset`.
 */
export function makeTerrainSampler(m: TerrainGridMeta, grid: Uint16Array): TerrainSampler {
  const n = m.w * m.h, around = new Float32Array(n), relief = new Float32Array(n), R = 2;
  for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) {
    let sum = 0, k = 0, lo = Infinity, hi = -Infinity;
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= m.w || jj >= m.h) continue;
      const e = (grid[jj * m.w + ii] as number) - m.offset; sum += e; k++; if (e < lo) lo = e; if (e > hi) hi = e;
    }
    around[j * m.w + i] = sum / k; relief[j * m.w + i] = hi - lo;
  }
  return {
    at(x, y) {
      const i = Math.floor((x - m.x0) / m.cell), j = Math.floor((m.y1 - y) / m.cell);
      if (i < 0 || j < 0 || i >= m.w || j >= m.h) return null;
      const c = j * m.w + i;
      return { elev: (grid[c] as number) - m.offset, around: around[c] as number, relief: relief[c] as number };
    },
  };
}
