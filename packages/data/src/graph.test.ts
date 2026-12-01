import { expect, it } from 'vitest';
import { encodeGraph, decodeGraph, buildAdjacency, type GraphInput } from './graph.js';

function tiny(): GraphInput {
  return {
    header: { v: 1, source: 'test', extract: '2026-01-01', origin: [0, 0], nodes: 3, edges: 2, shape: 4, names: ['', 'Alpha'], states: ['TX'] },
    nodeX: Float32Array.of(0, 10, 20), nodeY: Float32Array.of(0, 5, 0), nodeElev: Int16Array.of(100, -5, 2000),
    nodeKind: Uint8Array.of(1, 0, 5), nodeFlag: Uint8Array.of(1, 0, 0), nodeState: Uint8Array.of(0, 0, 255),
    nodePop: Uint32Array.of(5000, 0, 0), nodeName: Uint32Array.of(1, 0, 0),
    edgeA: Uint32Array.of(0, 1), edgeB: Uint32Array.of(1, 2), edgeLen: Uint32Array.of(11, 11),
    edgeClass: Uint8Array.of(0, 2), edgeSpeed: Uint8Array.of(100, 80), edgeFlags: Uint8Array.of(0, 8),
    edgeUp: Uint16Array.of(0, 5), edgeDown: Uint16Array.of(3, 0), edgeGrade: Uint8Array.of(0, 42),
    edgeShapeStart: Uint32Array.of(0, 2, 4), shapeX: Float32Array.of(0, 10, 10, 20), shapeY: Float32Array.of(0, 5, 5, 0),
  };
}

it('round-trips a graph pack and verifies integrity', () => {
  const bytes = encodeGraph(tiny());
  const g = decodeGraph(bytes);
  expect(g.header.nodes).toBe(3);
  expect(Array.from(g.nodeElev)).toEqual([100, -5, 2000]);
  expect(Array.from(g.edgeShapeStart)).toEqual([0, 2, 4]);
  expect(g.header.names[1]).toBe('Alpha');
  const bad = bytes.slice(); bad[bad.length - 3] = (bad[bad.length - 3] as number) ^ 0xff;
  expect(() => decodeGraph(bad)).toThrow(/checksum/);
  const adj = buildAdjacency(g);
  expect(Array.from(adj.start)).toEqual([0, 1, 3, 4]);
});
