// Water mask for the pack: rasterise the Natural Earth ocean polygon onto a coarse grid (even-odd scanline fill).
import { naturalEarth } from './sources.ts';
import { toMerc, polysOf } from './geo.ts';
import { makeSea, setWater, type SeaGrid } from '@frontline/data';

export const SEA_CELL_M = 3000;

/** `bounds` are mercator metres [minX, minY, maxX, maxY]; `origin` is the pack origin that map coordinates are relative to. */
export async function oceanGrid(bounds: [number, number, number, number], origin: [number, number]): Promise<SeaGrid> {
  const [minX, minY, maxX, maxY] = bounds;
  const w = Math.ceil((maxX - minX) / SEA_CELL_M), h = Math.ceil((maxY - minY) / SEA_CELL_M);
  const grid = makeSea(w, h, SEA_CELL_M, minX - origin[0], maxY - origin[1]);
  const xs: number[][] = Array.from({ length: h }, () => []);
  for (const f of await naturalEarth('10m_physical', 'ne_10m_ocean')) {
    for (const poly of polysOf(f.geometry)) for (const ring of poly.rings) {
      const pts = ring.map(([lon, lat]) => toMerc(lon, lat));
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [x0, y0] = pts[j] as [number, number], [x1, y1] = pts[i] as [number, number];
        if (y0 === y1) continue;
        const lo = Math.min(y0, y1), hi = Math.max(y0, y1);
        if (hi < minY || lo > maxY) continue;
        // rows whose centre line y = maxY - (r + 0.5) * cell lies in [lo, hi)
        const r0 = Math.max(0, Math.ceil((maxY - hi) / SEA_CELL_M - 0.5)), r1 = Math.min(h - 1, Math.ceil((maxY - lo) / SEA_CELL_M - 0.5) - 1);
        for (let r = r0; r <= r1; r++) { const y = maxY - (r + 0.5) * SEA_CELL_M; (xs[r] as number[]).push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0)); }
      }
    }
  }
  for (let r = 0; r < h; r++) {
    const row = (xs[r] as number[]).sort((a, b) => a - b);
    for (let k = 0; k + 1 < row.length; k += 2) {
      const a = Math.max(0, Math.ceil(((row[k] as number) - minX) / SEA_CELL_M - 0.5)), b = Math.min(w - 1, Math.ceil(((row[k + 1] as number) - minX) / SEA_CELL_M - 0.5) - 1);
      for (let c = a; c <= b; c++) setWater(grid, c, r);
    }
  }
  return grid;
}
