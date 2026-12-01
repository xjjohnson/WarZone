import type { Graph } from './graph.js';

export interface SimpleEdge { a: number; b: number; speed?: number; cls?: number; flags?: number; len?: number; up?: number }

/** Build a small straight-edged graph in memory (coordinates in metres). Used by scenario tests and demos. */
export function makeGraph(points: [number, number][], edges: SimpleEdge[], elev?: number[]): Graph {
  const n = points.length, m = edges.length;
  const shapeX: number[] = [], shapeY: number[] = [], start = [0];
  const g: Graph = {
    header: { v: 1, source: 'synthetic', extract: '', origin: [0, 0], nodes: n, edges: m, shape: 2 * m, names: [''], states: [], checksum: '' },
    nodeX: Float32Array.from(points, (p) => p[0]), nodeY: Float32Array.from(points, (p) => p[1]), nodeElev: Int16Array.from(points, (_, i) => elev?.[i] ?? 0),
    nodeKind: new Uint8Array(n), nodeFlag: new Uint8Array(n), nodeState: new Uint8Array(n).fill(255), nodePop: new Uint32Array(n), nodeName: new Uint32Array(n),
    edgeA: Uint32Array.from(edges, (e) => e.a), edgeB: Uint32Array.from(edges, (e) => e.b),
    edgeLen: Uint32Array.from(edges, (e) => e.len ?? Math.round(Math.hypot((points[e.a] as [number, number])[0] - (points[e.b] as [number, number])[0], (points[e.a] as [number, number])[1] - (points[e.b] as [number, number])[1]))),
    edgeClass: Uint8Array.from(edges, (e) => e.cls ?? 2), edgeSpeed: Uint8Array.from(edges, (e) => e.speed ?? 80), edgeFlags: Uint8Array.from(edges, (e) => e.flags ?? 0),
    edgeUp: Uint16Array.from(edges, (e) => e.up ?? 0), edgeDown: new Uint16Array(m), edgeGrade: new Uint8Array(m),
    edgeShapeStart: new Uint32Array(m + 1), shapeX: new Float32Array(2 * m), shapeY: new Float32Array(2 * m),
  };
  edges.forEach((e, i) => {
    const a = points[e.a] as [number, number], b = points[e.b] as [number, number];
    shapeX.push(a[0], b[0]); shapeY.push(a[1], b[1]); start.push(shapeX.length);
    void i;
  });
  g.edgeShapeStart = Uint32Array.from(start); g.shapeX = Float32Array.from(shapeX); g.shapeY = Float32Array.from(shapeY);
  return g;
}
