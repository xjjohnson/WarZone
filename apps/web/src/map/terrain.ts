import { gunzipSync } from 'fflate';

export interface TerrainMeta { file: string; w: number; h: number; cell: number; x0: number; y1: number; offset: number }

export async function loadTerrain(url: string, m: TerrainMeta): Promise<Uint16Array> {
  const r = await fetch(url + m.file);
  const bytes = gunzipSync(new Uint8Array(await r.arrayBuffer()));
  return new Uint16Array(bytes.buffer, bytes.byteOffset, m.w * m.h);
}

const STOPS: [number, number, number, number][] = [
  [0, 112, 146, 92], [200, 134, 156, 98], [600, 176, 168, 118], [1200, 170, 146, 108], [2000, 148, 124, 100], [3000, 176, 168, 160], [3800, 246, 246, 248],
];
// Stylised satellite look: elevation only for now, greener lowlands, dry browns and rock higher up (real imagery is a later art pack).
const STOPS_SAT: [number, number, number, number][] = [
  [0, 58, 92, 52], [150, 78, 108, 58], [500, 118, 124, 72], [900, 150, 130, 88], [1500, 128, 112, 84], [2300, 108, 98, 82], [3200, 138, 130, 118], [4000, 214, 214, 214], [4400, 240, 242, 246],
];
function rampSat(e: number): [number, number, number] { return rampOf(STOPS_SAT, e); }
function rampOf(stops: [number, number, number, number][], e: number): [number, number, number] {
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1] as number[], b = stops[i] as number[];
    if (e <= (b[0] as number)) { const t = Math.max(0, (e - (a[0] as number)) / ((b[0] as number) - (a[0] as number))); return [0, 1, 2].map((k) => (a[k + 1] as number) + ((b[k + 1] as number) - (a[k + 1] as number)) * t) as [number, number, number]; }
  }
  return [246, 246, 248];
}
function ramp(e: number): [number, number, number] {
  for (let i = 1; i < STOPS.length; i++) {
    const a = STOPS[i - 1] as number[], b = STOPS[i] as number[];
    if (e <= (b[0] as number)) { const t = Math.max(0, (e - (a[0] as number)) / ((b[0] as number) - (a[0] as number))); return [0, 1, 2].map((k) => (a[k + 1] as number) + ((b[k + 1] as number) - (a[k + 1] as number)) * t) as [number, number, number]; }
  }
  return [246, 246, 248];
}

/** Colour relief with hillshade, drawn once into a canvas. Elevation grid is mercator-aligned, top row first. */
export function paintRelief(m: TerrainMeta, g: Uint16Array, style: 'terrain' | 'sat' = 'terrain'): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = m.w; c.height = m.h;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D, img = ctx.createImageData(m.w, m.h);
  const z = 6; // vertical exaggeration
  const h = (x: number, y: number): number => (g[Math.max(0, Math.min(m.h - 1, y)) * m.w + Math.max(0, Math.min(m.w - 1, x))] as number) - m.offset;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const e = h(x, y), i = (y * m.w + x) * 4;
    const dzdx = (h(x + 1, y) - h(x - 1, y)) / (2 * m.cell * 0.8), dzdy = (h(x, y + 1) - h(x, y - 1)) / (2 * m.cell * 0.8);
    // light from the north-west
    const shade = Math.max(0.4, Math.min(1.45, 1 + z * (dzdx + dzdy) * 0.7));
    let r: number, gg: number, b: number;
    if (e <= 0) { r = 40; gg = 78; b = 118; const d = Math.min(1, -e / 1500); r -= 15 * d; gg -= 25 * d; b -= 30 * d; }
    else { [r, gg, b] = (style === 'sat' ? rampSat : ramp)(e); const sh = style === 'sat' ? Math.max(0.65, Math.min(1.2, 1 + (shade - 1) * 0.7)) : shade; r *= sh; gg *= sh; b *= sh; }
    img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
