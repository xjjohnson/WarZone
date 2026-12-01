// Frontline V2 simulation core. Pure TypeScript: no DOM, no Node-only APIs, deterministic, runs in a worker.
export { createRng } from './rng.js';
export type { Rng } from './rng.js';
export { TICK_SECONDS, createWorld, enqueue, step, hashWorld, snapshot } from './world.js';
export type { World } from './world.js';
export { newClock, ticksDue } from './clock.js';
export type { Clock } from './clock.js';
export { SAVE_V, MIGRATE, toSave, fromSave, saveWhy, encodeSave, decodeSave } from './save.js';
export type { SaveData } from './save.js';
export type { Command, Snapshot, ToWorker, FromWorker } from './protocol.js';
