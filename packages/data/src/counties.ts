// County raster (design 5.1 and 16.7, Justin 2026-12-02: counties are a mood and vision layer). A coarse grid over the pack
// region where each cell holds the county that covers its centre (0 = none, ids from 1). Coordinates are map metres
// relative to the pack origin, like the water mask.

export interface CountyGrid { w: number; h: number; cell: number; x0: number; y1: number; ids: Uint16Array; names: string[]; state: Uint8Array }

const MAGIC = 0x434e5459; // "YTNC"

/** `names[k]` and `state[k]` describe county id k + 1. */
export const makeCounties = (w: number, h: number, cell: number, x0: number, y1: number, names: string[], state: number[]): CountyGrid => ({ w, h, cell, x0, y1, ids: new Uint16Array(w * h), names, state: Uint8Array.from(state) });

export function encodeCounties(g: CountyGrid): Uint8Array {
  const meta = new TextEncoder().encode(JSON.stringify({ names: g.names, state: [...g.state] }));
  const head = 32, out = new Uint8Array(head + g.ids.length * 2 + meta.length), dv = new DataView(out.buffer);
  dv.setUint32(0, MAGIC, true); dv.setUint32(4, g.w, true); dv.setUint32(8, g.h, true);
  dv.setFloat64(12, g.cell, true); dv.setFloat32(20, g.x0, true); dv.setFloat32(24, g.y1, true); dv.setUint32(28, meta.length, true);
  out.set(new Uint8Array(g.ids.buffer, g.ids.byteOffset, g.ids.byteLength), head);
  out.set(meta, head + g.ids.length * 2);
  return out;
}
export function decodeCounties(b: Uint8Array): CountyGrid {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getUint32(0, true) !== MAGIC) throw new Error('not a county grid');
  const w = dv.getUint32(4, true), h = dv.getUint32(8, true), ml = dv.getUint32(28, true), n = w * h;
  const ids = new Uint16Array(b.slice(32, 32 + n * 2).buffer);
  const meta = JSON.parse(new TextDecoder().decode(b.subarray(32 + n * 2, 32 + n * 2 + ml))) as { names: string[]; state: number[] };
  return { w, h, cell: dv.getFloat64(12, true), x0: dv.getFloat32(20, true), y1: dv.getFloat32(24, true), ids, names: meta.names, state: Uint8Array.from(meta.state) };
}
/** County id (1 and up) under a point, or 0 outside every county (open water, outside the pack). */
export function countyAtPoint(g: CountyGrid, x: number, y: number): number {
  const i = Math.floor((x - g.x0) / g.cell), j = Math.floor((g.y1 - y) / g.cell);
  return i < 0 || j < 0 || i >= g.w || j >= g.h ? 0 : (g.ids[j * g.w + i] as number);
}
/** Paint a polygon outline (rings in map metres, even-odd) with a county id, by scanline. */
export function fillCounty(g: CountyGrid, id: number, rings: [number, number][][]): void {
  let lo = Infinity, hi = -Infinity;
  for (const r of rings) for (const [, y] of r) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
  const r0 = Math.max(0, Math.ceil((g.y1 - hi) / g.cell - 0.5)), r1 = Math.min(g.h - 1, Math.ceil((g.y1 - lo) / g.cell - 0.5) - 1);
  for (let r = r0; r <= r1; r++) {
    const y = g.y1 - (r + 0.5) * g.cell, xs: number[] = [];
    for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [x0, y0] = ring[j] as [number, number], [x1, y1] = ring[i] as [number, number];
      if (y0 === y1 || y < Math.min(y0, y1) || y >= Math.max(y0, y1)) continue;
      xs.push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const a = Math.max(0, Math.ceil(((xs[k] as number) - g.x0) / g.cell - 0.5)), b = Math.min(g.w - 1, Math.ceil(((xs[k + 1] as number) - g.x0) / g.cell - 0.5) - 1);
      for (let c = a; c <= b; c++) g.ids[r * g.w + c] = id;
    }
  }
}

/** County borders as straight runs along cell edges: `seg` holds x0, y0, x1, y1 in map metres per run; `a` and `b` are the two counties either side (both above 0). */
export interface CountyEdges { seg: Float32Array; a: Uint16Array; b: Uint16Array }
export function countyEdges(g: CountyGrid): CountyEdges {
  const seg: number[] = [], A: number[] = [], B: number[] = [];
  const at = (i: number, j: number): number => (i < 0 || j < 0 || i >= g.w || j >= g.h ? 0 : (g.ids[j * g.w + i] as number));
  const X = (i: number): number => g.x0 + i * g.cell, Y = (j: number): number => g.y1 - j * g.cell;
  // horizontal runs: the line between row j - 1 and row j
  for (let j = 1; j < g.h; j++) {
    let s = -1, pa = 0, pb = 0;
    for (let i = 0; i <= g.w; i++) {
      const a = i < g.w ? at(i, j - 1) : 0, b = i < g.w ? at(i, j) : 0, on = a > 0 && b > 0 && a !== b;
      if (s >= 0 && (!on || a !== pa || b !== pb)) { seg.push(X(s), Y(j), X(i), Y(j)); A.push(pa); B.push(pb); s = -1; }
      if (on && s < 0) { s = i; pa = a; pb = b; }
    }
  }
  // vertical runs: the line between column i - 1 and column i
  for (let i = 1; i < g.w; i++) {
    let s = -1, pa = 0, pb = 0;
    for (let j = 0; j <= g.h; j++) {
      const a = j < g.h ? at(i - 1, j) : 0, b = j < g.h ? at(i, j) : 0, on = a > 0 && b > 0 && a !== b;
      if (s >= 0 && (!on || a !== pa || b !== pb)) { seg.push(X(i), Y(s), X(i), Y(j)); A.push(pa); B.push(pb); s = -1; }
      if (on && s < 0) { s = j; pa = a; pb = b; }
    }
  }
  return { seg: Float32Array.from(seg), a: Uint16Array.from(A), b: Uint16Array.from(B) };
}
