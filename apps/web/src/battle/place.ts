// A real place for the battle view: roads and relief from the map pack around a point of the real map.
// The practice range is 10 km by 14 km with y growing southwards; the real point is put on its enemy side,
// so the world position of local (lx, ly) is (ox + lx, oy - ly).
import { decodeGraph, EDGE_CLASS } from '@frontline/data';
import { hasSaved, loadPack, maybeGunzip } from '../packs.js';

export interface PlaceTerrain { canvas: HTMLCanvasElement; ox: number; oy: number }
export interface Window { x0: number; x1: number; y0: number; y1: number }
const OSM = './packs/pilot-osm/';

/** Where the contact sits on the range, in local metres. */
export const CONTACT_AT = { x: 0, y: -2500 };
export const originFor = (x: number, y: number): [number, number] => [x - CONTACT_AT.x, y + CONTACT_AT.y];
const ROAD_COL = ['#f2d27a', '#e8c26a', '#d9c9a0', '#6b8fb0', '#cdbf9c'], ROAD_W = [5, 4, 3.4, 3, 2];

/** Metres to the cell-grid elevation, bilinear, so a coarse grid still shades smoothly. */
export function sampler(m: { w: number; h: number; cell: number; x0: number; y1: number; offset: number }, grid: Uint16Array): (x: number, y: number) => number {
  return (x, y) => {
    const fx = Math.max(0, Math.min(m.w - 1.001, (x - m.x0) / m.cell)), fy = Math.max(0, Math.min(m.h - 1.001, (m.y1 - y) / m.cell)), i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
    const h = (a: number, b: number): number => (grid[b * m.w + a] as number) - m.offset;
    return (h(i, j) * (1 - tx) + h(i + 1, j) * tx) * (1 - ty) + (h(i, j + 1) * (1 - tx) + h(i + 1, j + 1) * tx) * ty;
  };
}
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** A soft land colour by height: lowlands green, then dry, then rock and snow. */
export function land(e: number): [number, number, number] {
  const S: [number, number, number, number][] = [[0, 110, 138, 84], [300, 128, 150, 92], [900, 168, 160, 112], [1600, 150, 134, 104], [2600, 142, 130, 118], [3500, 236, 236, 240]];
  for (let i = 1; i < S.length; i++) { const a = S[i - 1] as number[], b = S[i] as number[]; if (e <= (b[0] as number)) { const t = Math.max(0, (e - (a[0] as number)) / ((b[0] as number) - (a[0] as number))); return [lerp(a[1] as number, b[1] as number, t), lerp(a[2] as number, b[2] as number, t), lerp(a[3] as number, b[3] as number, t)]; } }
  return [236, 236, 240];
}

export async function loadPlace(wx: number, wy: number, w: number, h: number, px: number): Promise<PlaceTerrain | null> {
  try {
    const base = (await fetch(OSM + 'pack.json', { method: 'HEAD' }).then((r) => r.ok && !(r.headers.get('content-type') ?? '').includes('text/html'), () => false)) || (await hasSaved(OSM)) ? OSM : './packs/pilot/';
    const pack = await loadPack(base);
    const g = decodeGraph(pack.graph), m = pack.manifest.terrain, bytes = maybeGunzip(pack.terrainGz), grid = new Uint16Array(bytes.buffer, bytes.byteOffset, m.w * m.h);
    const [ox, oy] = originFor(wx, wy), el = sampler(m, grid), cw = Math.round(w / px), ch = Math.round(h / px);
    const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
    const c = canvas.getContext('2d') as CanvasRenderingContext2D, img = c.createImageData(cw, ch), x0 = -w / 2, y0 = -7000;
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      const lx = x0 + i * px, ly = y0 + j * px, X = ox + lx, Y = oy - ly, e = el(X, Y), sh = Math.max(0.65, Math.min(1.35, 1 + (el(X - 60, Y + 60) - el(X + 60, Y - 60)) * 0.006)), [r, gg, b] = land(e), k = (j * cw + i) * 4;
      img.data[k] = r * sh; img.data[k + 1] = gg * sh; img.data[k + 2] = b * sh; img.data[k + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    // roads inside the window, minor first so the big ones sit on top
    const T = (X: number): number => (X - ox - x0) / px, U = (Y: number): number => (-(Y - oy) - y0) / px, win = { x0: ox + x0 - 300, x1: ox - x0 + 300, y0: oy - (y0 + h) - 300, y1: oy - y0 + 300 };
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (const cls of [EDGE_CLASS.access, EDGE_CLASS.state, EDGE_CLASS.highway, EDGE_CLASS.interstate, EDGE_CLASS.ferry]) {
      c.strokeStyle = ROAD_COL[cls] as string; c.lineWidth = ROAD_W[cls] as number; c.beginPath();
      for (let e = 0; e < g.header.edges; e++) {
        if (g.edgeClass[e] !== cls) continue;
        const s = g.edgeShapeStart[e] as number, t = g.edgeShapeStart[e + 1] as number, sx = g.shapeX[s] as number, sy = g.shapeY[s] as number;
        if (sx < win.x0 - 20000 || sx > win.x1 + 20000 || sy < win.y0 - 20000 || sy > win.y1 + 20000) continue; // cheap reject, then draw only what falls in the window
        let drawn = false;
        for (let q = s; q < t; q++) { const X = g.shapeX[q] as number, Y = g.shapeY[q] as number; if (X < win.x0 || X > win.x1 || Y < win.y0 || Y > win.y1) { drawn = false; continue; } if (drawn) c.lineTo(T(X), U(Y)); else { c.moveTo(T(X), U(Y)); drawn = true; } }
      }
      c.stroke();
    }
    return { canvas, ox, oy };
  } catch (e) { console.warn("battle place", e); return null; }
}
