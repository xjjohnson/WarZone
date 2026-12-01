// Strategic graph pack format (design sections 5.1 and 18.2). A pack is one binary file: a magic, a JSON header,
// then typed-array sections, each 4-byte aligned, so the loader can create views without copying.
// Coordinates are Web Mercator metres relative to the pack origin (kept small so float32 stays exact to centimetres).

export const NODE_KIND = { junction: 0, city: 1, town: 2, port: 3, airfield: 4, pass: 5, base: 6 } as const;
export const EDGE_CLASS = { interstate: 0, highway: 1, state: 2, ferry: 3, access: 4 } as const;
export const EDGE_FLAG = { bridge: 1, tunnel: 2, ferry: 4, pass: 8 } as const;
export const NODE_FLAG = { capital: 1 } as const;

export interface GraphHeader {
  v: number;
  source: string;
  extract: string;
  origin: [number, number];
  nodes: number;
  edges: number;
  shape: number;
  names: string[];
  states: string[];
  checksum: string;
}

export interface Graph {
  header: GraphHeader;
  nodeX: Float32Array; nodeY: Float32Array; nodeElev: Int16Array;
  nodeKind: Uint8Array; nodeFlag: Uint8Array; nodeState: Uint8Array;
  nodePop: Uint32Array; nodeName: Uint32Array;
  edgeA: Uint32Array; edgeB: Uint32Array; edgeLen: Uint32Array;
  edgeClass: Uint8Array; edgeSpeed: Uint8Array; edgeFlags: Uint8Array;
  edgeUp: Uint16Array; edgeDown: Uint16Array; edgeGrade: Uint8Array;
  edgeShapeStart: Uint32Array; shapeX: Float32Array; shapeY: Float32Array;
}

const MAGIC = 0x52474c46; // "FLGR"

type Layout = [string, new (b: ArrayBuffer, o: number, n: number) => ArrayBufferView, 'n' | 'm' | 'm1' | 's'][];
const SECTIONS: Layout = [
  ['nodeX', Float32Array, 'n'], ['nodeY', Float32Array, 'n'], ['nodeElev', Int16Array, 'n'],
  ['nodeKind', Uint8Array, 'n'], ['nodeFlag', Uint8Array, 'n'], ['nodeState', Uint8Array, 'n'],
  ['nodePop', Uint32Array, 'n'], ['nodeName', Uint32Array, 'n'],
  ['edgeA', Uint32Array, 'm'], ['edgeB', Uint32Array, 'm'], ['edgeLen', Uint32Array, 'm'],
  ['edgeClass', Uint8Array, 'm'], ['edgeSpeed', Uint8Array, 'm'], ['edgeFlags', Uint8Array, 'm'],
  ['edgeUp', Uint16Array, 'm'], ['edgeDown', Uint16Array, 'm'], ['edgeGrade', Uint8Array, 'm'],
  ['edgeShapeStart', Uint32Array, 'm1'], ['shapeX', Float32Array, 's'], ['shapeY', Float32Array, 's'],
];

const count = (k: 'n' | 'm' | 'm1' | 's', h: { nodes: number; edges: number; shape: number }): number =>
  k === 'n' ? h.nodes : k === 'm' ? h.edges : k === 'm1' ? h.edges + 1 : h.shape;
const align4 = (n: number): number => (n + 3) & ~3;

function fnv(b: Uint8Array): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < b.length; i++) { h ^= b[i] as number; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

export type GraphInput = Omit<Graph, 'header'> & { header: Omit<GraphHeader, 'checksum'> };

export function encodeGraph(g: GraphInput): Uint8Array {
  const h = g.header;
  let bodyLen = 0;
  for (const [name, C, k] of SECTIONS) bodyLen += align4((g as unknown as Record<string, ArrayBufferView>)[name] ? count(k, h) * (C as unknown as { BYTES_PER_ELEMENT: number }).BYTES_PER_ELEMENT : 0);
  const body = new Uint8Array(bodyLen);
  let off = 0;
  for (const [name, , ] of SECTIONS) {
    const a = (g as unknown as Record<string, ArrayBufferView>)[name] as ArrayBufferView;
    body.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), off);
    off += align4(a.byteLength);
  }
  const header: GraphHeader = { ...h, checksum: fnv(body) };
  const hj = new TextEncoder().encode(JSON.stringify(header));
  const hl = align4(hj.length);
  const out = new Uint8Array(8 + hl + body.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, MAGIC, true); dv.setUint32(4, hl, true);
  out.set(hj, 8); out.set(body, 8 + hl);
  return out;
}

/** Decode a pack. Throws on a wrong magic or a checksum mismatch (integrity check, design section 19). */
export function decodeGraph(bytes: Uint8Array, verify = true): Graph {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== MAGIC) throw new Error('not a graph pack');
  const hl = dv.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + hl)).replace(/\0+$/, '').replace(/\s+$/, '')) as GraphHeader;
  const bodyStart = 8 + hl;
  if (verify && fnv(bytes.subarray(bodyStart)) !== header.checksum) throw new Error('graph pack checksum mismatch');
  // copy to an aligned buffer so typed array views are valid wherever the input sits
  const buf = bytes.slice(bodyStart).buffer;
  const g: Record<string, unknown> = { header };
  let off = 0;
  for (const [name, C, k] of SECTIONS) {
    const n = count(k, header);
    g[name] = new C(buf, off, n);
    off += align4(n * (C as unknown as { BYTES_PER_ELEMENT: number }).BYTES_PER_ELEMENT);
  }
  return g as unknown as Graph;
}

/** Neighbour lists in CSR form, built once after loading. */
export function buildAdjacency(g: Graph): { start: Uint32Array; edge: Uint32Array } {
  const n = g.header.nodes, m = g.header.edges;
  const start = new Uint32Array(n + 1);
  for (let e = 0; e < m; e++) { start[(g.edgeA[e] as number) + 1]!++; start[(g.edgeB[e] as number) + 1]!++; }
  for (let i = 0; i < n; i++) start[i + 1]! += start[i] as number;
  const fill = start.slice(0, n), edge = new Uint32Array(2 * m);
  for (let e = 0; e < m; e++) { edge[fill[g.edgeA[e] as number]!++] = e; edge[fill[g.edgeB[e] as number]!++] = e; }
  return { start, edge };
}
