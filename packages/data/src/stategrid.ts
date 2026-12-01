// Which state a point lies in (design 6.1a: home awareness covers the states a nation holds). Built from the graph's
// nodes: every cell takes the state of a node inside it, and empty cells take the state of the nearest filled cell.

export interface StateGrid { at(x: number, y: number): number; /** Raw cells, row 0 at the lowest y. */ w: number; h: number; x0: number; y0: number; cell: number; grid: Uint8Array }
/** No state (open water, outside the pack). */
export const NO_STATE = 255;

export function makeStateGrid(nodeX: Float32Array, nodeY: Float32Array, nodeState: Uint8Array, cell = 4000, fill = 6): StateGrid {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < nodeX.length; i++) { const x = nodeX[i] as number, y = nodeY[i] as number; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (!isFinite(x0)) return { at: () => NO_STATE, w: 0, h: 0, x0: 0, y0: 0, cell, grid: new Uint8Array(0) };
  const w = Math.floor((x1 - x0) / cell) + 1, h = Math.floor((y1 - y0) / cell) + 1, grid = new Uint8Array(w * h).fill(NO_STATE);
  for (let i = 0; i < nodeX.length; i++) {
    const s = nodeState[i] as number; if (s === NO_STATE) continue;
    grid[Math.floor(((nodeY[i] as number) - y0) / cell) * w + Math.floor(((nodeX[i] as number) - x0) / cell)] = s;
  }
  // grow the filled cells outwards a few steps so points between roads still find their state
  for (let pass = 0; pass < fill; pass++) {
    const next = grid.slice();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (grid[j * w + i] !== NO_STATE) continue;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < w && jj < h && grid[jj * w + ii] !== NO_STATE) { next[j * w + i] = grid[jj * w + ii] as number; break; } }
    }
    grid.set(next);
  }
  return { w, h, x0, y0, cell, grid, at(x, y) { const i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell); return i < 0 || j < 0 || i >= w || j >= h ? NO_STATE : grid[j * w + i] as number; } };
}
