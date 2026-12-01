import { createWorld, type World } from './world.js';
import { createRng } from './rng.js';

/** Current save schema. Bump it when the layout changes and add MIGRATE[old] that upgrades one step. */
export const SAVE_V = 1;
export const MIGRATE: Record<number, (s: SaveData) => SaveData> = {};

export interface SaveData {
  v: number;
  build: string;
  seed: number;
  tick: number;
  rng: number;
  count: number;
  x: number[]; y: number[]; tx: number[]; ty: number[]; owner: number[];
}

export function toSave(w: World, build = 'dev'): SaveData {
  const f = (a: Float32Array | Int32Array): number[] => Array.from(a.subarray(0, w.count));
  return { v: SAVE_V, build, seed: w.seed, tick: w.tick, rng: w.rng.state(), count: w.count, x: f(w.x), y: f(w.y), tx: f(w.tx), ty: f(w.ty), owner: f(w.owner) };
}

/** Why a save cannot load, or null. */
export function saveWhy(s: { v?: number }): string | null {
  if (typeof s.v !== 'number') return 'not a Frontline save';
  if (s.v > SAVE_V) return 'saved by a newer version';
  for (let v = s.v; v < SAVE_V; v++) if (!MIGRATE[v]) return `no migration from version ${v}`;
  return null;
}

export function fromSave(s: SaveData): World {
  const why = saveWhy(s);
  if (why) throw new Error(why);
  let d = s;
  while (d.v < SAVE_V) d = (MIGRATE[d.v] as (s: SaveData) => SaveData)(d);
  const w = createWorld(d.seed);
  w.tick = d.tick; w.rng = createRng(d.rng); w.count = d.count;
  w.x.set(d.x); w.y.set(d.y); w.tx.set(d.tx); w.ty.set(d.ty); w.owner.set(d.owner);
  return w;
}

// TextEncoder/TextDecoder exist in every host (browsers, workers, Node); declared here because the sim compiles without DOM or Node types.
declare const TextEncoder: new () => { encode(s: string): Uint8Array };
declare const TextDecoder: new () => { decode(b: Uint8Array): string };
export const encodeSave = (s: SaveData): Uint8Array => new TextEncoder().encode(JSON.stringify(s));
export const decodeSave = (b: Uint8Array): SaveData => JSON.parse(new TextDecoder().decode(b)) as SaveData;
