// Water mask (design 4.3): a coarse grid of ocean cells over the pack region. Ships may only be where it says water,
// and find their way around coasts with a grid A*. Coordinates are map metres relative to the pack origin.

export interface SeaGrid { w: number; h: number; cell: number; x0: number; y1: number; bits: Uint8Array }

const MAGIC = 0x4153454c; // "LESA"

export function encodeSea(g: SeaGrid): Uint8Array {
  const out = new Uint8Array(28 + g.bits.length), dv = new DataView(out.buffer);
  dv.setUint32(0, MAGIC, true); dv.setUint32(4, g.w, true); dv.setUint32(8, g.h, true);
  dv.setFloat64(12, g.cell, true); dv.setFloat32(20, g.x0, true); dv.setFloat32(24, g.y1, true);
  out.set(g.bits, 28);
  return out;
}
export function decodeSea(b: Uint8Array): SeaGrid {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getUint32(0, true) !== MAGIC) throw new Error('not a sea grid');
  const w = dv.getUint32(4, true), h = dv.getUint32(8, true);
  return { w, h, cell: dv.getFloat64(12, true), x0: dv.getFloat32(20, true), y1: dv.getFloat32(24, true), bits: b.slice(28, 28 + Math.ceil((w * h) / 8)) };
}
export const makeSea = (w: number, h: number, cell: number, x0: number, y1: number): SeaGrid => ({ w, h, cell, x0, y1, bits: new Uint8Array(Math.ceil((w * h) / 8)) });
export function setWater(g: SeaGrid, i: number, j: number): void { const k = j * g.w + i; g.bits[k >> 3] = (g.bits[k >> 3] as number) | (1 << (k & 7)); }
const cellWater = (g: SeaGrid, i: number, j: number): boolean => i >= 0 && j >= 0 && i < g.w && j < g.h && ((g.bits[(j * g.w + i) >> 3] as number) >> ((j * g.w + i) & 7) & 1) === 1;
const cellOf = (g: SeaGrid, x: number, y: number): [number, number] => [Math.floor((x - g.x0) / g.cell), Math.floor((g.y1 - y) / g.cell)];
export const isWater = (g: SeaGrid, x: number, y: number): boolean => { const [i, j] = cellOf(g, x, y); return cellWater(g, i, j); };
const centre = (g: SeaGrid, i: number, j: number): [number, number] => [g.x0 + (i + 0.5) * g.cell, g.y1 - (j + 0.5) * g.cell];

/** Centre of the nearest water cell within maxM metres (a port sits on land beside the water), or null. */
export function nearestWater(g: SeaGrid, x: number, y: number, maxM = 20000): [number, number] | null {
  const [ci, cj] = cellOf(g, x, y), r = Math.ceil(maxM / g.cell);
  let best: [number, number] | null = null, bd = Infinity;
  for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
    if (!cellWater(g, i, j)) continue;
    const c = centre(g, i, j), d = Math.hypot(c[0] - x, c[1] - y);
    if (d < bd && d <= maxM) { bd = d; best = c; }
  }
  return best;
}

/** True when the straight segment, and a margin of 0.3 cells either side of it, crosses only water cells. */
export function clearLine(g: SeaGrid, x0: number, y0: number, x1: number, y1: number): boolean {
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / (g.cell * 0.25)));
  const px = d ? (-(y1 - y0) / d) * g.cell * 0.3 : 0, py = d ? ((x1 - x0) / d) * g.cell * 0.3 : 0;
  for (let k = 0; k <= n; k++) {
    const x = x0 + ((x1 - x0) * k) / n, y = y0 + ((y1 - y0) * k) / n;
    if (!isWater(g, x, y) || !isWater(g, x + px, y + py) || !isWater(g, x - px, y - py)) return false;
  }
  return true;
}

/**
 * Shortest sea route between two points as waypoints (the end points included), or null when either end is not on
 * water or no water path joins them. 8-neighbour A* with no corner cutting, then straightened over open water.
 */
export function seaRoute(g: SeaGrid, x0: number, y0: number, x1: number, y1: number): [number, number][] | null {
  if (!isWater(g, x0, y0) || !isWater(g, x1, y1)) return null;
  if (clearLine(g, x0, y0, x1, y1)) return [[x0, y0], [x1, y1]];
  const [si, sj] = cellOf(g, x0, y0), [ti, tj] = cellOf(g, x1, y1), W = g.w;
  const cost = new Float32Array(g.w * g.h).fill(Infinity), from = new Int32Array(g.w * g.h).fill(-1), done = new Uint8Array(g.w * g.h);
  // binary heap of [f, index], ties broken by index so the route is deterministic
  const heap: [number, number][] = [];
  const less = (a: [number, number], b: [number, number]): boolean => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  const push = (e: [number, number]): void => { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (!less(heap[i] as [number, number], heap[p] as [number, number])) break; [heap[i], heap[p]] = [heap[p] as [number, number], heap[i] as [number, number]]; i = p; } };
  const pop = (): [number, number] => { const top = heap[0] as [number, number], last = heap.pop() as [number, number]; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && less(heap[l] as [number, number], heap[m] as [number, number])) m = l; if (r < heap.length && less(heap[r] as [number, number], heap[m] as [number, number])) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m] as [number, number], heap[i] as [number, number]]; i = m; } } return top; };
  const h = (i: number, j: number): number => Math.hypot(i - ti, j - tj);
  const s = sj * W + si; cost[s] = 0; push([h(si, sj), s]);
  while (heap.length) {
    const [, k] = pop();
    if (done[k]) continue; done[k] = 1;
    const i = k % W, j = (k - i) / W;
    if (i === ti && j === tj) break;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj;
      if (!cellWater(g, ni, nj) || (di && dj && (!cellWater(g, i + di, j) || !cellWater(g, i, j + dj)))) continue;
      const nk = nj * W + ni, c = (cost[k] as number) + (di && dj ? Math.SQRT2 : 1);
      if (c < (cost[nk] as number)) { cost[nk] = c; from[nk] = k; push([c + h(ni, nj), nk]); }
    }
  }
  const t = tj * W + ti;
  if (from[t] === -1 && t !== s) return null;
  const cells: [number, number][] = [];
  for (let k = t; k !== -1; k = from[k] as number) cells.push(centre(g, k % W, Math.floor(k / W)));
  cells.reverse();
  cells[0] = [x0, y0]; cells[cells.length - 1] = [x1, y1];
  // string-pull: from each anchor jump to the farthest waypoint still joined by open water
  const out: [number, number][] = [cells[0] as [number, number]];
  let a = 0;
  while (a < cells.length - 1) {
    let b = cells.length - 1;
    while (b > a + 1 && !clearLine(g, (cells[a] as [number, number])[0], (cells[a] as [number, number])[1], (cells[b] as [number, number])[0], (cells[b] as [number, number])[1])) b--;
    out.push(cells[b] as [number, number]); a = b;
  }
  return out;
}
