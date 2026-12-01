import { createRng } from '@frontline/sim';

export const W = 1000, H = 600;
export interface BenchData {
  markers: Float32Array; // x,y pairs
  owner: Uint8Array;
  edges: Float32Array; // x0,y0,x1,y1 per edge
  fog: Uint8Array; // FOG_W*FOG_H visibility 0..255
}
export const FOG_W = 100, FOG_H = 60;
export const MARKERS = 2000, EDGES = 20000;

/** Synthetic, seeded data of the sizes in the design pass criteria (2,000 markers, 20,000 road edges, a fog mask). */
export function makeData(seed = 1): BenchData {
  const r = createRng(seed);
  const markers = new Float32Array(MARKERS * 2), owner = new Uint8Array(MARKERS);
  for (let i = 0; i < MARKERS; i++) { markers[i * 2] = r.next() * W; markers[i * 2 + 1] = r.next() * H; owner[i] = r.int(6); }
  const edges = new Float32Array(EDGES * 4);
  for (let i = 0; i < EDGES; i++) {
    const a = r.int(MARKERS);
    const x0 = markers[a * 2] as number, y0 = markers[a * 2 + 1] as number;
    // a short road segment near a marker, like a contracted road chain
    const ang = r.next() * Math.PI * 2, len = 4 + r.next() * 14;
    edges.set([x0, y0, x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len], i * 4);
  }
  const fog = new Uint8Array(FOG_W * FOG_H);
  for (let y = 0; y < FOG_H; y++) for (let x = 0; x < FOG_W; x++) {
    const v = Math.sin(x * 0.13) * Math.cos(y * 0.2) + Math.sin((x + y) * 0.07);
    fog[y * FOG_W + x] = v > 0.2 ? 255 : v > -0.4 ? 110 : 0;
  }
  return { markers, owner, edges, fog };
}
export const OWNER_RGB: [number, number, number][] = [[0.9, 0.3, 0.25], [0.25, 0.55, 0.9], [0.95, 0.75, 0.2], [0.35, 0.75, 0.4], [0.7, 0.4, 0.85], [0.9, 0.55, 0.2]];

/** Camera path used by the automatic benchmark: a slow loop of pans and zooms. */
export function autoCam(tSec: number): { cx: number; cy: number; zoom: number } {
  return { cx: W / 2 + Math.sin(tSec * 0.6) * 260, cy: H / 2 + Math.cos(tSec * 0.45) * 140, zoom: 1.6 + Math.sin(tSec * 0.5) * 0.9 };
}
