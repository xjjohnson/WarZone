import { terrainTile, TERRAIN_Z } from './sources.ts';

const R = 6378137, WORLD = 2 * Math.PI * R, N = 2 ** TERRAIN_Z, TILE_M = WORLD / N, PX_M = TILE_M / 256;

/** Elevation mosaic in Web Mercator at native tile resolution (about 1.2 km per cell in mercator metres). */
export interface Dem {
  x0: number; y1: number; // mercator metres of the top-left corner (y1 is the top edge)
  w: number; h: number; data: Float32Array;
  at(x: number, y: number): number;
}

export async function loadDem(bbox: [number, number, number, number]): Promise<Dem> {
  const [minX, minY, maxX, maxY] = bbox;
  const tx0 = Math.floor((minX + WORLD / 2) / TILE_M), tx1 = Math.floor((maxX + WORLD / 2) / TILE_M);
  const ty0 = Math.floor((WORLD / 2 - maxY) / TILE_M), ty1 = Math.floor((WORLD / 2 - minY) / TILE_M);
  const w = (tx1 - tx0 + 1) * 256, h = (ty1 - ty0 + 1) * 256, data = new Float32Array(w * h);
  const jobs: Promise<void>[] = [];
  let running = 0;
  const queue: (() => Promise<void>)[] = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    queue.push(async () => {
      const t = await terrainTile(TERRAIN_Z, tx, ty);
      for (let y = 0; y < 256; y++) data.set(t.subarray(y * 256, y * 256 + 256), ((ty - ty0) * 256 + y) * w + (tx - tx0) * 256);
    });
  }
  await new Promise<void>((done, fail) => {
    const pump = (): void => {
      while (running < 8 && queue.length) {
        running++;
        const j = (queue.shift() as () => Promise<void>)().then(() => { running--; pump(); }, fail);
        jobs.push(j);
      }
      if (!running && !queue.length) done();
    };
    pump();
  });
  const x0 = tx0 * TILE_M - WORLD / 2, y1 = WORLD / 2 - ty0 * TILE_M;
  const at = (x: number, y: number): number => {
    const fx = (x - x0) / PX_M - 0.5, fy = (y1 - y) / PX_M - 0.5;
    const ix = Math.max(0, Math.min(w - 2, Math.floor(fx))), iy = Math.max(0, Math.min(h - 2, Math.floor(fy)));
    const ax = Math.max(0, Math.min(1, fx - ix)), ay = Math.max(0, Math.min(1, fy - iy));
    const i = iy * w + ix;
    const a = data[i] as number, b = data[i + 1] as number, c = data[i + w] as number, d = data[i + w + 1] as number;
    return (a * (1 - ax) + b * ax) * (1 - ay) + (c * (1 - ax) + d * ax) * ay;
  };
  return { x0, y1, w, h, data, at };
}

/** Box-average the mosaic down by an integer factor into a Uint16 grid (elevation + 500 m), for the viewer. */
export function downsample(dem: Dem, f: number, bounds: [number, number, number, number]): { w: number; h: number; cell: number; x0: number; y1: number; data: Uint16Array } {
  const [minX, minY, maxX, maxY] = bounds, cell = PX_M * f;
  const w = Math.ceil((maxX - minX) / cell), h = Math.ceil((maxY - minY) / cell);
  const data = new Uint16Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let s = 0, n = 0;
    for (let b = 0; b < f; b++) for (let a = 0; a < f; a++) { s += dem.at(minX + (i * f + a + 0.5) * PX_M, maxY - (j * f + b + 0.5) * PX_M); n++; }
    data[j * w + i] = Math.max(0, Math.min(65535, Math.round(s / n + 500)));
  }
  return { w, h, cell, x0: minX, y1: maxY, data };
}
