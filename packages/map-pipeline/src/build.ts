// Builds the pilot region pack: npm run build:pack -w @frontline/map-pipeline. Output goes to apps/web/public/packs/pilot/.
// Sources: Natural Earth (roads, places, ports, airports, states) and Terrarium elevation tiles. Both are public domain.
// The OSM stage (design 18.2) replaces the roads and adds bridges, tunnels, named passes; the pack format stays the same.
import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'fflate';
import { PILOT_REGION, encodeGraph, NODE_KIND, EDGE_CLASS, EDGE_FLAG, NODE_FLAG, buildAdjacency, decodeGraph, type GraphInput } from '@frontline/data';
import { naturalEarth, type Feature } from './sources.ts';
import { toMerc, fromMerc, polysOf, inPoly, type Pt, type Poly } from './geo.ts';
import { loadDem, downsample } from './terrain.ts';

const OUT = new URL('../../../apps/web/public/packs/pilot/', import.meta.url).pathname;
const STATES = PILOT_REGION.states;
const QUANT = 400, SNAP = 2500, STEP = 1000;

// ---------- states ----------
const admin1 = await naturalEarth('10m_cultural', 'ne_10m_admin_1_states_provinces');
const statePolys: Poly[][] = STATES.map((s) => polysOf((admin1.find((f) => f.properties['iso_a2'] === 'US' && f.properties['postal'] === s) as Feature).geometry));
const stateNames = STATES.map((s) => String((admin1.find((f) => f.properties['iso_a2'] === 'US' && f.properties['postal'] === s) as Feature).properties['name']));
function stateAt(lon: number, lat: number): number {
  for (let i = 0; i < STATES.length; i++) for (const p of statePolys[i] as Poly[]) if (inPoly(lon, lat, p)) return i;
  return 255;
}
let lx0 = 1e9, ly0 = 1e9, lx1 = -1e9, ly1 = -1e9;
for (const ps of statePolys) for (const p of ps) { lx0 = Math.min(lx0, p.bbox[0]); ly0 = Math.min(ly0, p.bbox[1]); lx1 = Math.max(lx1, p.bbox[2]); ly1 = Math.max(ly1, p.bbox[3]); }
const [mx0, my0] = toMerc(lx0 - 0.3, ly0 - 0.3), [mx1, my1] = toMerc(lx1 + 0.3, ly1 + 0.3);
console.log(`region ${lx0.toFixed(1)},${ly0.toFixed(1)} to ${lx1.toFixed(1)},${ly1.toFixed(1)}`);

// ---------- elevation ----------
const dem = await loadDem([mx0, my0, mx1, my1]);
console.log(`elevation mosaic ${dem.w}x${dem.h}`);
const cosAt = (y: number): number => 1 / Math.cosh(y / 6378137); // ground metres per mercator metre
const dist = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]) * cosAt((a[1] + b[1]) / 2);

// ---------- road lines ----------
interface Line { pts: Pt[]; tag: ({ kind: number; name: string } | null)[]; name: string; cls: number }
const roadFeatures = (await naturalEarth('10m_cultural', 'ne_10m_roads')).filter((f) => f.properties['sov_a3'] === 'USA' && f.properties['type'] !== 'Unknown');
const inRegion = (x: number, y: number): boolean => { const [lon, lat] = fromMerc(x, y); return stateAt(lon, lat) !== 255; };
const lines: Line[] = [];
for (const f of roadFeatures) {
  const p = f.properties;
  const level = String(p['level']), ferry = p['type'] === 'Ferry Route';
  const cls = ferry ? EDGE_CLASS.ferry : level === 'Interstate' ? EDGE_CLASS.interstate : level === 'Federal' ? EDGE_CLASS.highway : EDGE_CLASS.state;
  const num = p['name'] ? String(p['name']) : '';
  const name = !num ? '' : level === 'Interstate' ? `I-${num}` : level === 'Federal' ? `US ${num}` : `Route ${num}`;
  const parts = f.geometry.type === 'LineString' ? [f.geometry.coordinates as number[][]] : (f.geometry.coordinates as number[][][]);
  for (const part of parts) {
    let cur: Pt[] = [];
    const flush = (): void => { if (cur.length >= 2) lines.push({ pts: cur, tag: cur.map(() => null), name, cls }); cur = []; };
    for (const c of part) { const m = toMerc(c[0] as number, c[1] as number); if (inRegion(m[0], m[1])) cur.push(m); else flush(); }
    flush();
  }
}
console.log(`road lines ${lines.length}`);

// ---------- mountain passes (elevation saddles along through roads) ----------
function cum(pts: Pt[]): number[] { const c = [0]; for (let i = 1; i < pts.length; i++) c.push((c[i - 1] as number) + dist(pts[i - 1] as Pt, pts[i] as Pt)); return c; }
function at(pts: Pt[], c: number[], d: number): { pt: Pt; seg: number; t: number } {
  let i = 1; while (i < c.length - 1 && (c[i] as number) < d) i++;
  const t = Math.max(0, Math.min(1, (d - (c[i - 1] as number)) / Math.max(1, (c[i] as number) - (c[i - 1] as number))));
  const a = pts[i - 1] as Pt, b = pts[i] as Pt;
  return { pt: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], seg: i - 1, t };
}
interface Cand { line: number; seg: number; t: number; pt: Pt; elev: number }
const cands: Cand[] = [];
lines.forEach((ln, li) => {
  if (ln.cls === EDGE_CLASS.ferry) return;
  const c = cum(ln.pts), total = c[c.length - 1] as number;
  if (total < 20000) return;
  const n = Math.floor(total / STEP), prof: number[] = [];
  for (let k = 0; k <= n; k++) { const p = at(ln.pts, c, k * STEP).pt; prof.push(dem.at(p[0], p[1])); }
  const W = 30, L = 5; // km windows
  for (let k = 1; k < n; k++) {
    const e = prof[k] as number;
    if (e < 1500) continue;
    let ok = true, minL = e, minR = e;
    for (let j = Math.max(0, k - L); j <= Math.min(n, k + L); j++) if ((prof[j] as number) > e) { ok = false; break; }
    if (!ok) continue;
    for (let j = Math.max(0, k - W); j < k; j++) minL = Math.min(minL, prof[j] as number);
    for (let j = k + 1; j <= Math.min(n, k + W); j++) minR = Math.min(minR, prof[j] as number);
    // a pass needs the road to rise to it on one side and fall away on the other, by at least 300 m
    if (Math.min(e - minL, e - minR) < 300 || k < 3 || k > n - 3) continue;
    const loc = at(ln.pts, c, k * STEP);
    cands.push({ line: li, seg: loc.seg, t: loc.t, pt: loc.pt, elev: e });
  }
});
cands.sort((a, b) => b.elev - a.elev);
const passes: Cand[] = [];
for (const c of cands) if (!passes.some((p) => Math.hypot(p.pt[0] - c.pt[0], p.pt[1] - c.pt[1]) * cosAt(c.pt[1]) < 12000)) passes.push(c);
console.log(`passes ${passes.length} (candidates ${cands.length})`);

// ---------- insertions: passes and T-junction snaps ----------
interface Ins { seg: number; t: number; pt: Pt; tag: { kind: number; name: string } | null }
const ins = new Map<number, Ins[]>();
const addIns = (li: number, i: Ins): void => { const a = ins.get(li) ?? []; a.push(i); ins.set(li, a); };
for (const p of passes) {
  const ln = lines[p.line] as Line;
  addIns(p.line, { seg: p.seg, t: p.t, pt: p.pt, tag: { kind: NODE_KIND.pass, name: `${ln.name || 'Road'} pass` } });
}
// T-junction snapping: a free road end close to another road's segment joins it.
const CELL = 6000;
const segGrid = new Map<string, [number, number][]>();
lines.forEach((ln, li) => ln.pts.forEach((_, i) => {
  if (i === 0) return;
  const a = ln.pts[i - 1] as Pt, b = ln.pts[i] as Pt;
  for (let cx = Math.floor(Math.min(a[0], b[0]) / CELL); cx <= Math.floor(Math.max(a[0], b[0]) / CELL); cx++) for (let cy = Math.floor(Math.min(a[1], b[1]) / CELL); cy <= Math.floor(Math.max(a[1], b[1]) / CELL); cy++) {
    const k = cx + ',' + cy; const arr = segGrid.get(k) ?? []; arr.push([li, i - 1]); segGrid.set(k, arr);
  }
}));
const qk = (p: Pt): string => Math.round(p[0] / QUANT) + ',' + Math.round(p[1] / QUANT);
const endUse = new Map<string, number>();
for (const ln of lines) for (const e of [ln.pts[0] as Pt, ln.pts[ln.pts.length - 1] as Pt]) endUse.set(qk(e), (endUse.get(qk(e)) ?? 0) + 1);
const extend: { li: number; atStart: boolean; pt: Pt }[] = [];
let snapped = 0;
lines.forEach((ln, li) => {
  if (ln.cls === EDGE_CLASS.ferry) return;
  for (const atStart of [true, false]) {
    const e = (atStart ? ln.pts[0] : ln.pts[ln.pts.length - 1]) as Pt;
    // only snap ends that no other line touches
    let touched = false;
    const cx = Math.floor(e[0] / CELL), cy = Math.floor(e[1] / CELL);
    let best = { d: SNAP / cosAt(e[1]), li: -1, seg: 0, t: 0, pt: [0, 0] as Pt, vertex: false };
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const [lj, sj] of segGrid.get((cx + dx) + ',' + (cy + dy)) ?? []) {
      if (lj === li) continue;
      const o = lines[lj] as Line, a = o.pts[sj] as Pt, b = o.pts[sj + 1] as Pt;
      const vx = b[0] - a[0], vy = b[1] - a[1], L2 = vx * vx + vy * vy || 1;
      const t = Math.max(0, Math.min(1, ((e[0] - a[0]) * vx + (e[1] - a[1]) * vy) / L2));
      const px = a[0] + vx * t, py = a[1] + vy * t, d = Math.hypot(e[0] - px, e[1] - py);
      if (d < QUANT) touched = true;
      if (d < best.d) best = { d, li: lj, seg: sj, t, pt: [px, py], vertex: t < 0.02 || t > 0.98 };
    }
    if (touched || best.li < 0) continue;
    let pt = best.pt; const seg = best.seg, t = best.t;
    if (best.vertex) { const o = lines[best.li] as Line; pt = (o.pts[t < 0.5 ? seg : seg + 1]) as Pt; extend.push({ li, atStart, pt }); continue; }
    addIns(best.li, { seg, t, pt, tag: null });
    extend.push({ li, atStart, pt });
    snapped++;
  }
});
console.log(`snapped road ends ${snapped}`);
for (const [li, list] of ins) {
  const ln = lines[li] as Line;
  list.sort((a, b) => b.seg - a.seg || b.t - a.t);
  for (const i of list) { ln.pts.splice(i.seg + 1, 0, i.pt); ln.tag.splice(i.seg + 1, 0, i.tag); }
}
for (const x of extend) { const ln = lines[x.li] as Line; if (x.atStart) { ln.pts.unshift(x.pt); ln.tag.unshift(null); } else { ln.pts.push(x.pt); ln.tag.push(null); } }

// ---------- vertices, nodes, edges ----------
interface V { p: Pt; use: number; end: boolean; kind: number; name: string; pop: number; flag: number; state: number }
const verts: V[] = [], vkey = new Map<string, number>();
const vid = (p: Pt): number => { const k = qk(p); let i = vkey.get(k); if (i === undefined) { i = verts.length; vkey.set(k, i); verts.push({ p, use: 0, end: false, kind: NODE_KIND.junction, name: '', pop: 0, flag: 0, state: 255 }); } return i; };
const lineV: number[][] = lines.map((ln) => {
  const ids: number[] = [];
  ln.pts.forEach((p, i) => {
    const id = vid(p);
    if (ids[ids.length - 1] === id) return;
    ids.push(id);
    const v = verts[id] as V; v.use++;
    const t = ln.tag[i]; if (t) { v.kind = t.kind; v.name = t.name; }
  });
  (verts[ids[0] as number] as V).end = true; (verts[ids[ids.length - 1] as number] as V).end = true;
  return ids;
});

// places, ports, airports attach to the nearest road vertex
interface Site { p: Pt; kind: number; name: string; pop: number; flag: number; state: number }
const sites: Site[] = [];
const places = await naturalEarth('10m_cultural', 'ne_10m_populated_places');
for (const f of places) {
  const q = f.properties;
  if (q['ADM0_A3'] !== 'USA') continue;
  const lon = q['LONGITUDE'] as number, lat = q['LATITUDE'] as number, st = stateAt(lon, lat);
  if (st === 255) continue;
  const pop = Number(q['POP_MAX']) || 0;
  sites.push({ p: toMerc(lon, lat), kind: pop >= 100000 ? NODE_KIND.city : NODE_KIND.town, name: String(q['NAME']), pop, flag: String(q['FEATURECLA']).includes('Admin-1 capital') || String(q['FEATURECLA']).includes('Admin-0 capital') ? NODE_FLAG.capital : 0, state: st });
}
for (const f of await naturalEarth('10m_cultural', 'ne_10m_ports')) {
  const c = f.geometry.coordinates as number[], st = stateAt(c[0] as number, c[1] as number);
  if (st !== 255) sites.push({ p: toMerc(c[0] as number, c[1] as number), kind: NODE_KIND.port, name: String(f.properties['name']), pop: 0, flag: 0, state: st });
}
for (const f of await naturalEarth('10m_cultural', 'ne_10m_airports')) {
  const c = f.geometry.coordinates as number[], st = stateAt(c[0] as number, c[1] as number);
  if (st !== 255) sites.push({ p: toMerc(c[0] as number, c[1] as number), kind: NODE_KIND.airfield, name: String(f.properties['name']), pop: 0, flag: 0, state: st });
}
console.log(`sites ${sites.length}`);
const vGrid = new Map<string, number[]>();
verts.forEach((v, i) => { const k = Math.floor(v.p[0] / CELL) + ',' + Math.floor(v.p[1] / CELL); const a = vGrid.get(k) ?? []; a.push(i); vGrid.set(k, a); });
const nearestVert = (p: Pt, maxM: number): { id: number; d: number } | null => {
  const r = Math.ceil(maxM / CELL / cosAt(p[1])) + 1, cx = Math.floor(p[0] / CELL), cy = Math.floor(p[1] / CELL);
  let best: { id: number; d: number } | null = null;
  for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (const i of vGrid.get((cx + dx) + ',' + (cy + dy)) ?? []) {
    const d = dist(p, (verts[i] as V).p); if (d <= maxM && (!best || d < best.d)) best = { id: i, d };
  }
  return best;
};
interface Access { site: number; vertex: number; d: number }
const access: Access[] = [];
const placeVert = new Map<number, number>(); // site index -> vertex index when merged
sites.forEach((s, si) => {
  const n = nearestVert(s.p, 60000);
  if (!n) return;
  const v = verts[n.id] as V;
  // merge into the road node when it is close and the node is not already a place, keeping the stronger one
  if (n.d < 2000 && (v.kind === NODE_KIND.junction || v.kind === NODE_KIND.pass) && s.kind !== NODE_KIND.airfield && s.kind !== NODE_KIND.port) {
    v.kind = s.kind; v.name = s.name; v.pop = s.pop; v.flag |= s.flag; v.state = s.state; placeVert.set(si, n.id); v.end = true;
  } else access.push({ site: si, vertex: n.id, d: n.d });
});
for (const a of access) (verts[a.vertex] as V).end = true;

// nodes: ends, shared vertices, tagged vertices
const nodeOfVert = new Map<number, number>();
const nodes: { p: Pt; kind: number; name: string; pop: number; flag: number; state: number }[] = [];
const addNode = (p: Pt, kind: number, name: string, pop: number, flag: number, state: number): number => { nodes.push({ p, kind, name, pop, flag, state }); return nodes.length - 1; };
verts.forEach((v, i) => {
  if (v.end || v.use >= 2 || v.kind !== NODE_KIND.junction) {
    const [lon, lat] = fromMerc(v.p[0], v.p[1]);
    nodeOfVert.set(i, addNode(v.p, v.kind, v.name, v.pop, v.flag, v.state !== 255 ? v.state : stateAt(lon, lat)));
  }
});
// pass elevation names: attach elevation later from the DEM
interface E { a: number; b: number; pts: Pt[]; cls: number; flags: number }
const edges: E[] = [];
lines.forEach((ln, li) => {
  const ids = lineV[li] as number[];
  let startI = 0;
  for (let i = 1; i < ids.length; i++) {
    const nid = nodeOfVert.get(ids[i] as number);
    if (nid === undefined) continue;
    const a = nodeOfVert.get(ids[startI] as number) as number;
    const pts = ids.slice(startI, i + 1).map((v) => (verts[v] as V).p);
    if (a !== nid) edges.push({ a, b: nid, pts, cls: ln.cls, flags: ln.cls === EDGE_CLASS.ferry ? EDGE_FLAG.ferry : 0 });
    startI = i;
  }
});
for (const a of access) {
  const s = sites[a.site] as Site;
  const sn = addNode(s.p, s.kind, s.name, s.pop, s.flag, s.state);
  const vn = nodeOfVert.get(a.vertex) as number;
  edges.push({ a: sn, b: vn, pts: [s.p, (verts[a.vertex] as V).p], cls: EDGE_CLASS.access, flags: 0 });
}
// sites that merged keep their state, but unmerged place states were set above; set state for any junction left at 255 by position
console.log(`nodes ${nodes.length}, edges ${edges.length}`);

// ---------- edge metrics ----------
const CLASS_SPEED = [105, 90, 75, 25, 40];
const eLen: number[] = [], eUp: number[] = [], eDown: number[] = [], eGrade: number[] = [];
for (const e of edges) {
  const c = cum(e.pts); let len = c[c.length - 1] as number;
  if (e.cls === EDGE_CLASS.access) len *= 1.3; // roads are never straight
  eLen.push(Math.max(1, Math.round(len)));
  const n = Math.max(1, Math.round((c[c.length - 1] as number) / STEP));
  let up = 0, down = 0, maxG = 0, prev = dem.at((e.pts[0] as Pt)[0], (e.pts[0] as Pt)[1]);
  for (let k = 1; k <= n; k++) {
    const p = at(e.pts, c, ((c[c.length - 1] as number) * k) / n).pt, h = dem.at(p[0], p[1]), d = h - prev;
    if (d > 1) up += d; else if (d < -1) down -= d;
    maxG = Math.max(maxG, Math.abs(d) / (((c[c.length - 1] as number) / n) || 1) * 100);
    prev = h;
  }
  eUp.push(Math.min(65535, Math.round(up))); eDown.push(Math.min(65535, Math.round(down))); eGrade.push(Math.min(255, Math.round(maxG * 10)));
  if (maxG > 0 && e.cls === EDGE_CLASS.access) e.flags |= 0;
}

// ---------- write the graph pack ----------
const ox = Math.round((mx0 + mx1) / 2), oy = Math.round((my0 + my1) / 2);
const names = [''], nameIdx = new Map<string, number>();
const nameOf = (s: string): number => { if (!s) return 0; let i = nameIdx.get(s); if (i === undefined) { i = names.length; names.push(s); nameIdx.set(s, i); } return i; };
const shapeStart = [0], sx: number[] = [], sy: number[] = [];
for (const e of edges) { for (const p of e.pts) { sx.push(p[0] - ox); sy.push(p[1] - oy); } shapeStart.push(sx.length); }
const nElev = nodes.map((n) => Math.round(dem.at(n.p[0], n.p[1])));
const graph: GraphInput = {
  header: { v: 1, source: 'Natural Earth 5 (roads, places, ports, airports, states) + Terrarium elevation z7', extract: 'natural-earth-5.1', origin: [ox, oy], nodes: nodes.length, edges: edges.length, shape: sx.length, names, states: STATES },
  nodeX: Float32Array.from(nodes, (n) => n.p[0] - ox), nodeY: Float32Array.from(nodes, (n) => n.p[1] - oy), nodeElev: Int16Array.from(nElev),
  nodeKind: Uint8Array.from(nodes, (n) => n.kind), nodeFlag: Uint8Array.from(nodes, (n) => n.flag), nodeState: Uint8Array.from(nodes, (n) => n.state),
  nodePop: Uint32Array.from(nodes, (n) => n.pop), nodeName: Uint32Array.from(nodes, (n) => nameOf(n.name)),
  edgeA: Uint32Array.from(edges, (e) => e.a), edgeB: Uint32Array.from(edges, (e) => e.b), edgeLen: Uint32Array.from(eLen),
  edgeClass: Uint8Array.from(edges, (e) => e.cls), edgeSpeed: Uint8Array.from(edges, (e) => CLASS_SPEED[e.cls] as number),
  edgeFlags: Uint8Array.from(edges, (e) => e.flags), edgeUp: Uint16Array.from(eUp), edgeDown: Uint16Array.from(eDown), edgeGrade: Uint8Array.from(eGrade),
  edgeShapeStart: Uint32Array.from(shapeStart), shapeX: Float32Array.from(sx), shapeY: Float32Array.from(sy),
};
// make pass edges carry the pass flag: any edge touching a pass node
graph.nodeKind.forEach((k, i) => { if (k === NODE_KIND.pass) edges.forEach((e, ei) => { if (e.a === i || e.b === i) (graph.edgeFlags as Uint8Array)[ei] = (graph.edgeFlags[ei] as number) | EDGE_FLAG.pass; }); });
const bytes = encodeGraph(graph);
mkdirSync(OUT, { recursive: true });
writeFileSync(OUT + 'graph.bin', bytes);

// ---------- checks ----------
const g = decodeGraph(bytes);
const adj = buildAdjacency(g);
const comp = new Int32Array(g.header.nodes).fill(-1); const sizes: number[] = [];
for (let s = 0; s < g.header.nodes; s++) {
  if (comp[s] !== -1) continue;
  const id = sizes.length; let n = 0; const stack = [s]; comp[s] = id;
  while (stack.length) { const u = stack.pop() as number; n++; for (let k = adj.start[u] as number; k < (adj.start[u + 1] as number); k++) { const e = adj.edge[k] as number; const w = (g.edgeA[e] === u ? g.edgeB[e] : g.edgeA[e]) as number; if (comp[w] === -1) { comp[w] = id; stack.push(w); } } }
  sizes.push(n);
}
const big = sizes.indexOf(Math.max(...sizes));
let cities = 0, cityIn = 0; const lost: string[] = [];
for (let i = 0; i < g.header.nodes; i++) if (g.nodeKind[i] === NODE_KIND.city || g.nodeKind[i] === NODE_KIND.town) { cities++; if (comp[i] === big) cityIn++; else if ((g.nodePop[i] as number) >= 50000) lost.push(names[g.nodeName[i] as number] as string); }
console.log(`components ${sizes.length}, largest ${sizes[big]} of ${g.header.nodes}; places connected ${cityIn}/${cities}; big places off the main network: ${lost.join(', ') || 'none'}`);
const passNodes = [...Array(g.header.nodes).keys()].filter((i) => g.nodeKind[i] === NODE_KIND.pass);
console.log(`pass nodes ${passNodes.length}; sample: ${passNodes.slice(0, 8).map((i) => `${names[g.nodeName[i] as number]} ${g.nodeElev[i]} m`).join('; ')}`);
console.log(`graph.bin ${(bytes.length / 1024).toFixed(0)} KB`);

// ---------- terrain grid and overlays ----------
const t = downsample(dem, 3, [mx0, my0, mx1, my1]);
const tb = gzipSync(new Uint8Array(t.data.buffer), { level: 9 });
writeFileSync(OUT + 'terrain.u16.gz', tb);
console.log(`terrain ${t.w}x${t.h} ${(tb.length / 1024).toFixed(0)} KB`);
const simplify = (pts: Pt[], tol: number): Pt[] => {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st: [number, number][] = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop() as [number, number]; let bi = -1, bd = tol;
    const [ax, ay] = pts[a] as Pt, [bx, by] = pts[b] as Pt, L = Math.hypot(bx - ax, by - ay) || 1;
    for (let i = a + 1; i < b; i++) { const [px, py] = pts[i] as Pt; const d = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / L; if (d > bd) { bd = d; bi = i; } }
    if (bi >= 0) { keep[bi] = 1; st.push([a, bi], [bi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
};
const borders: number[][] = [];
statePolys.forEach((ps) => { for (const p of ps) for (const ring of p.rings) borders.push(simplify(ring.map(([lon, lat]) => toMerc(lon, lat)), 1500).flatMap(([x, y]) => [Math.round(x - ox), Math.round(y - oy)])); });
const stateLabels = STATES.map((s, i) => { const big = (statePolys[i] as Poly[]).reduce((m, p) => ((p.bbox[2] - p.bbox[0]) * (p.bbox[3] - p.bbox[1]) > (m.bbox[2] - m.bbox[0]) * (m.bbox[3] - m.bbox[1]) ? p : m)); const [x, y] = toMerc((big.bbox[0] + big.bbox[2]) / 2, (big.bbox[1] + big.bbox[3]) / 2); return { postal: s, name: stateNames[i], x: Math.round(x - ox), y: Math.round(y - oy) }; });
writeFileSync(OUT + 'overlay.json', JSON.stringify({ borders, states: stateLabels }));
const manifest = {
  id: PILOT_REGION.id, name: PILOT_REGION.name, packVersion: 1, source: graph.header.source, states: STATES, origin: [ox, oy],
  bounds: [mx0 - ox, my0 - oy, mx1 - ox, my1 - oy],
  terrain: { file: 'terrain.u16.gz', w: t.w, h: t.h, cell: t.cell, x0: t.x0 - ox, y1: t.y1 - oy, offset: 500 },
  graph: { file: 'graph.bin', nodes: g.header.nodes, edges: g.header.edges, checksum: g.header.checksum },
  overlay: 'overlay.json',
  attribution: 'Natural Earth (public domain). Elevation: Mapzen terrain tiles from SRTM and USGS 3DEP (public domain).',
};
writeFileSync(OUT + 'pack.json', JSON.stringify(manifest, null, 1));
console.log('pack written to', OUT);
