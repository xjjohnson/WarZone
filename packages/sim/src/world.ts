import { createRng, type Rng } from './rng.js';
import type { Command, Snapshot } from './protocol.js';
import { fnv1a, hex } from './hash.js';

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
  queue: Command[];
}

export function createWorld(seed: number): World {
  return {
    seed, tick: 0, rng: createRng(seed), count: 0,
    x: new Float32Array(CAP), y: new Float32Array(CAP), tx: new Float32Array(CAP), ty: new Float32Array(CAP),
    owner: new Int32Array(CAP), queue: [],
  };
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
    }
  }
  w.queue.length = 0;
  const d = SPEED * TICK_SECONDS;
  for (let i = 0; i < w.count; i++) {
    const dx = (w.tx[i] as number) - (w.x[i] as number), dy = (w.ty[i] as number) - (w.y[i] as number);
    const len = Math.hypot(dx, dy);
    if (len <= d) { w.x[i] = w.tx[i] as number; w.y[i] = w.ty[i] as number; }
    else { w.x[i] = (w.x[i] as number) + (dx / len) * d; w.y[i] = (w.y[i] as number) + (dy / len) * d; }
  }
  w.tick++;
}

export function hashWorld(w: World): string {
  const head = new Int32Array([w.tick, w.count, w.rng.state() | 0, w.queue.length]);
  let h = fnv1a(new Uint8Array(head.buffer));
  for (const a of [w.x, w.y, w.tx, w.ty, w.owner]) h = fnv1a(new Uint8Array(a.buffer, 0, w.count * 4), h);
  return hex(h);
}

export function snapshot(w: World): Snapshot {
  return {
    tick: w.tick, seconds: w.tick * TICK_SECONDS, count: w.count,
    pos: Float32Array.from({ length: w.count * 2 }, (_, k) => (k % 2 ? w.y : w.x)[k >> 1] as number),
    owner: w.owner.slice(0, w.count), hash: hashWorld(w),
  };
}
