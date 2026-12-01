// Frontline V2 simulation core. Pure TypeScript: no DOM, no Node-only APIs, deterministic, runs in a worker.
// Chunk 0.3 builds the kernel here (fixed-step loop, typed-array state, commands and snapshots).
export { createRng } from './rng.js';
export type { Rng } from './rng.js';

/** Game seconds per sim tick (design section 4). */
export const TICK_SECONDS = 6;
