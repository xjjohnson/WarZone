/** Messages between the UI and the worker-hosted simulation. The UI never mutates sim state. */
export type Command =
  | { type: 'spawn'; owner: number; x: number; y: number }
  | { type: 'move'; unit: number; x: number; y: number };

export interface Snapshot {
  /** Sim ticks elapsed since game start. */
  tick: number;
  /** Game seconds elapsed (tick * TICK_SECONDS). */
  seconds: number;
  count: number;
  /** Positions x0,y0,x1,y1,... (copied, transferable). */
  pos: Float32Array;
  owner: Int32Array;
  hash: string;
}

export type ToWorker =
  | { kind: 'init'; seed: number; saved?: Uint8Array }
  | { kind: 'command'; command: Command }
  | { kind: 'speed'; ratio: number } // 0 = paused; 1 = true real time
  | { kind: 'save' };

export type FromWorker =
  | { kind: 'snapshot'; snapshot: Snapshot; ratio: number; behind: boolean }
  | { kind: 'saved'; data: Uint8Array };
