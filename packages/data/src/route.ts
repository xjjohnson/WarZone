import { buildAdjacency, type Graph } from './graph.js';

export interface Route { nodes: number[]; edges: number[]; km: number; hours: number; ascent: number; highest: number }

/** Travel time on an edge in hours: length over class speed, slowed by climbing. Real-world values (design section 4). */
export function edgeHours(g: Graph, e: number): number {
  const km = (g.edgeLen[e] as number) / 1000;
  const climb = (g.edgeUp[e] as number) / Math.max(1, g.edgeLen[e] as number) * 1000; // metres of ascent per km
  return (km / (g.edgeSpeed[e] as number)) * (1 + Math.min(0.6, climb * 0.004));
}

/** Fastest road route by travel time. Edges in `blocked` (blown bridges, closed passes) cannot be used. */
export function findRoute(g: Graph, adj: ReturnType<typeof buildAdjacency>, from: number, to: number, blocked?: ReadonlySet<number>): Route | null {
  const n = g.header.nodes, best = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), pe = new Int32Array(n).fill(-1);
  const heap: [number, number][] = [[0, from]]; best[from] = 0;
  const push = (it: [number, number]): void => { heap.push(it); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if ((heap[p] as [number, number])[0] <= (heap[i] as [number, number])[0]) break; [heap[p], heap[i]] = [heap[i] as [number, number], heap[p] as [number, number]]; i = p; } };
  const pop = (): [number, number] => { const top = heap[0] as [number, number], last = heap.pop() as [number, number]; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && (heap[l] as [number, number])[0] < (heap[m] as [number, number])[0]) m = l; if (r < heap.length && (heap[r] as [number, number])[0] < (heap[m] as [number, number])[0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i] as [number, number], heap[m] as [number, number]]; i = m; } } return top; };
  while (heap.length) {
    const [d, u] = pop();
    if (d > (best[u] as number)) continue;
    if (u === to) break;
    for (let k = adj.start[u] as number; k < (adj.start[u + 1] as number); k++) {
      const e = adj.edge[k] as number; if (blocked?.has(e)) continue; const w = (g.edgeA[e] === u ? g.edgeB[e] : g.edgeA[e]) as number, nd = d + edgeHours(g, e);
      if (nd < (best[w] as number)) { best[w] = nd; prev[w] = u; pe[w] = e; push([nd, w]); }
    }
  }
  if (!isFinite(best[to] as number)) return null;
  const nodes = [to], edges: number[] = [];
  for (let v = to; v !== from; v = prev[v] as number) { edges.push(pe[v] as number); nodes.push(prev[v] as number); }
  nodes.reverse(); edges.reverse();
  let km = 0, ascent = 0, highest = -1e9;
  for (const e of edges) { km += (g.edgeLen[e] as number) / 1000; ascent += g.edgeUp[e] as number; }
  for (const v of nodes) highest = Math.max(highest, g.nodeElev[v] as number);
  return { nodes, edges, km, hours: best[to] as number, ascent, highest };
}

/** Road distance in metres from the start nodes to every node within `limitM`, skipping blocked edges (used for supply reach). */
export function reachFrom(g: Graph, adj: ReturnType<typeof buildAdjacency>, starts: number[], limitM: number, blocked?: ReadonlySet<number>): Map<number, number> {
  const dist = new Map<number, number>(), heap: [number, number][] = [];
  const push = (it: [number, number]): void => { heap.push(it); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if ((heap[p] as [number, number])[0] <= (heap[i] as [number, number])[0]) break; [heap[p], heap[i]] = [heap[i] as [number, number], heap[p] as [number, number]]; i = p; } };
  const pop = (): [number, number] => { const top = heap[0] as [number, number], last = heap.pop() as [number, number]; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && (heap[l] as [number, number])[0] < (heap[m] as [number, number])[0]) m = l; if (r < heap.length && (heap[r] as [number, number])[0] < (heap[m] as [number, number])[0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i] as [number, number], heap[m] as [number, number]]; i = m; } } return top; };
  for (const s of starts) { dist.set(s, 0); push([0, s]); }
  while (heap.length) {
    const [d, u] = pop();
    if (d > (dist.get(u) ?? Infinity)) continue;
    for (let k = adj.start[u] as number; k < (adj.start[u + 1] as number); k++) {
      const e = adj.edge[k] as number; if (blocked?.has(e)) continue;
      const v = (g.edgeA[e] === u ? g.edgeB[e] : g.edgeA[e]) as number, nd = d + (g.edgeLen[e] as number);
      if (nd <= limitM && nd < (dist.get(v) ?? Infinity)) { dist.set(v, nd); push([nd, v]); }
    }
  }
  return dist;
}
