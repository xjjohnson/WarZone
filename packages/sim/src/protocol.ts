/** Messages between the UI and the worker-hosted simulation. The UI never mutates sim state. */
export type Command =
  | { type: 'spawn'; owner: number; x: number; y: number }
  | { type: 'move'; unit: number; x: number; y: number }
  /** A unit on the road graph: appears at a node. kind indexes KINDS. */
  | { type: 'spawnAt'; owner: number; node: number; kind: number }
  /** Order a road unit to a node; it takes the fastest route and reroutes if a bridge on it is blown. */
  | { type: 'moveTo'; unit: number; node: number }
  /** Demolish a bridge, tunnel or road segment: no unit can use the edge. */
  | { type: 'blow'; edge: number };

export interface Snapshot {
  /** Sim ticks elapsed since game start. */
  tick: number;
  /** Game seconds elapsed (tick * TICK_SECONDS). */
  seconds: number;
  count: number;
  /** Positions x0,y0,x1,y1,... (copied, transferable). */
  pos: Float32Array;
  owner: Int32Array;
  /** Per unit: kind index, destination node (-1 none) and state (0 idle, 1 moving, 2 blocked: no route). */
  kind: Uint8Array; dest: Int32Array; state: Uint8Array;
  /** Current graph node of each road unit (the last one passed while moving), -1 for free-moving demo units. */
  node: Int32Array;
  /** Edges blown so far. */
  blown: number[];
  hash: string;
}

export type ToWorker =
  | { kind: 'init'; seed: number; saved?: Uint8Array }
  | { kind: 'command'; command: Command }
  | { kind: 'graph'; bytes: Uint8Array } // the map pack's graph; the worker decodes it and attaches the road network
  | { kind: 'speed'; ratio: number } // 0 = paused; 1 = true real time
  | { kind: 'save' };

export type FromWorker =
  | { kind: 'snapshot'; snapshot: Snapshot; ratio: number; behind: boolean }
  | { kind: 'saved'; data: Uint8Array };
