import { createRng, type Rng } from './rng.js';
import type { Command, Snapshot } from './protocol.js';
import { fnv1a, hex } from './hash.js';
import { edgeSpeedMs, pointOnEdge, type Nav } from './nav.js';

/** Game seconds per sim tick (design section 4). */
export const TICK_SECONDS = 6;
/** Demo unit speed in map units per game second (placeholder until real movement lands in Phase 2). */
const SPEED = 0.01;
const CAP = 4096;

/**
 * Struct-of-arrays world state. Ids are indices. This is the kernel's placeholder content:
 * units that march to targets, enough to prove determinism, saves and speed independence.
 */
export interface World {
  seed: number;
  tick: number;
  rng: Rng;
  count: number;
  x: Float32Array;
  y: Float32Array;
  tx: Float32Array;
  ty: Float32Array;
  owner: Int32Array;
  /** Road units (design 2.1): current node (-1 = free-moving demo unit), route nodes and edges, leg index, metres done on the leg. */
  kind: Uint8Array;
  node: Int32Array;
  dest: Int32Array;
  leg: Int32Array;
  along: Float32Array;
  routes: ({ nodes: number[]; edges: number[] } | null)[];
  blocked: Uint8Array;
  /** Blown edges. Part of the saved state. */
  blown: Set<number>;
  /** The road graph, attached by the host (not saved; the pack checksum is). */
  nav: Nav | null;
  queue: Command[];
}

export function createWorld(seed: number): World {
  return {
    seed, tick: 0, rng: createRng(seed), count: 0,
    x: new Float32Array(CAP), y: new Float32Array(CAP), tx: new Float32Array(CAP), ty: new Float32Array(CAP),
    owner: new Int32Array(CAP), queue: [],
    kind: new Uint8Array(CAP), node: new Int32Array(CAP).fill(-1), dest: new Int32Array(CAP).fill(-1), leg: new Int32Array(CAP), along: new Float32Array(CAP),
    routes: new Array<{ nodes: number[]; edges: number[] } | null>(CAP).fill(null), blocked: new Uint8Array(CAP), blown: new Set(), nav: null,
  };
}

export function attachNav(w: World, nav: Nav): void { w.nav = nav; }

function plan(w: World, u: number, from: number): void {
  const nav = w.nav;
  if (!nav || w.dest[u] === from) { w.routes[u] = null; w.dest[u] = -1; w.blocked[u] = 0; return; }
  const r = nav.route(from, w.dest[u] as number, w.blown);
  w.routes[u] = r; w.leg[u] = 0; w.along[u] = 0; w.node[u] = from;
  w.blocked[u] = r ? 0 : 1;
}

/** Advance one road unit by dt seconds along its route. */
function drive(w: World, u: number, dt: number): void {
  const nav = w.nav as Nav;
  let rem = dt;
  while (rem > 0) {
    const r = w.routes[u];
    if (!r) return;
    const leg = w.leg[u] as number, e = r.edges[leg];
    if (e === undefined) { w.routes[u] = null; w.dest[u] = -1; w.node[u] = r.nodes[r.nodes.length - 1] as number; return; }
    if (w.blown.has(e)) { plan(w, u, r.nodes[leg] as number); continue; }
    const v = edgeSpeedMs(nav, e, w.kind[u] as number), left = (nav.edgeLen[e] as number) - (w.along[u] as number), need = left / v;
    if (need <= rem) { rem -= need; w.along[u] = 0; w.leg[u] = leg + 1; w.node[u] = r.nodes[leg + 1] as number; }
    else { w.along[u] = (w.along[u] as number) + v * rem; rem = 0; }
  }
}

/** Commands are applied at the start of the next tick, in arrival order. */
export function enqueue(w: World, c: Command): void { w.queue.push(c); }

/** One fixed step. Order: commands, AI intents (none yet), orders, movement. */
export function step(w: World): void {
  for (const c of w.queue) {
    if (c.type === 'spawn' && w.count < CAP) {
      const i = w.count++;
      w.x[i] = w.tx[i] = c.x; w.y[i] = w.ty[i] = c.y; w.owner[i] = c.owner;
    } else if (c.type === 'move' && c.unit >= 0 && c.unit < w.count) {
      w.tx[c.unit] = c.x; w.ty[c.unit] = c.y;
    } else if (c.type === 'spawnAt' && w.nav && w.count < CAP && c.node >= 0 && c.node < w.nav.nodeX.length) {
      const i = w.count++;
      w.node[i] = c.node; w.kind[i] = c.kind; w.owner[i] = c.owner; w.x[i] = w.tx[i] = w.nav.nodeX[c.node] as number; w.y[i] = w.ty[i] = w.nav.nodeY[c.node] as number;
    } else if (c.type === 'moveTo' && w.nav && c.unit >= 0 && c.unit < w.count && (w.node[c.unit] as number) >= 0) {
      const at = w.routes[c.unit] ? (w.routes[c.unit] as { nodes: number[] }).nodes[w.leg[c.unit] as number] as number : w.node[c.unit] as number;
      w.dest[c.unit] = c.node; plan(w, c.unit, at);
    } else if (c.type === 'blow' && w.nav && c.edge >= 0 && c.edge < w.nav.edgeA.length) {
      w.blown.add(c.edge);
    }
  }
  w.queue.length = 0;
  const d = SPEED * TICK_SECONDS;
  for (let i = 0; i < w.count; i++) {
    if ((w.node[i] as number) >= 0 && w.nav) {
      if (w.routes[i]) { drive(w, i, TICK_SECONDS); const p = unitPos(w, i); w.x[i] = p[0]; w.y[i] = p[1]; }
      continue;
    }
    const dx = (w.tx[i] as number) - (w.x[i] as number), dy = (w.ty[i] as number) - (w.y[i] as number);
    const len = Math.hypot(dx, dy);
    if (len <= d) { w.x[i] = w.tx[i] as number; w.y[i] = w.ty[i] as number; }
    else { w.x[i] = (w.x[i] as number) + (dx / len) * d; w.y[i] = (w.y[i] as number) + (dy / len) * d; }
  }
  w.tick++;
}

/** Where a road unit is: on its current edge, or at its node. */
export function unitPos(w: World, u: number): [number, number] {
  const nav = w.nav, r = w.routes[u];
  if (!nav) return [w.x[u] as number, w.y[u] as number];
  if (r) { const e = r.edges[w.leg[u] as number]; if (e !== undefined) return pointOnEdge(nav, e, r.nodes[w.leg[u] as number] as number, w.along[u] as number); }
  const n = w.node[u] as number; return [nav.nodeX[n] as number, nav.nodeY[n] as number];
}

export function hashWorld(w: World): string {
  const head = new Int32Array([w.tick, w.count, w.rng.state() | 0, w.queue.length]);
  let h = fnv1a(new Uint8Array(head.buffer));
  for (const a of [w.x, w.y, w.tx, w.ty, w.owner, w.node, w.dest, w.leg, w.along]) h = fnv1a(new Uint8Array(a.buffer, 0, w.count * 4), h);
  h = fnv1a(Uint8Array.from(w.kind.subarray(0, w.count)), h);
  if (w.blown.size) h = fnv1a(new Uint8Array(Int32Array.from([...w.blown].sort((a, b) => a - b)).buffer), h);
  return hex(h);
}

export function snapshot(w: World): Snapshot {
  return {
    tick: w.tick, seconds: w.tick * TICK_SECONDS, count: w.count,
    pos: Float32Array.from({ length: w.count * 2 }, (_, k) => (k % 2 ? w.y : w.x)[k >> 1] as number),
    owner: w.owner.slice(0, w.count), kind: w.kind.slice(0, w.count), dest: w.dest.slice(0, w.count), node: w.node.slice(0, w.count),
    state: Uint8Array.from({ length: w.count }, (_, i) => (w.blocked[i] ? 2 : w.routes[i] ? 1 : 0)),
    blown: [...w.blown].sort((a, b) => a - b), hash: hashWorld(w),
  };
}
