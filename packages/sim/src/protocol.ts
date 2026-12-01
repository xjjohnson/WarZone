/** Messages between the UI and the worker-hosted simulation. The UI never mutates sim state. */
export type Command =
  | { type: 'spawn'; owner: number; x: number; y: number; kind?: number }
  | { type: 'move'; unit: number; x: number; y: number }
  /** A unit on the road graph: appears at a node. kind indexes KINDS. */
  | { type: 'spawnAt'; owner: number; node: number; kind: number }
  /** Order a road unit to a node; it takes the fastest route and reroutes if a bridge on it is blown. */
  | { type: 'moveTo'; unit: number; node: number }
  /** Demolish a bridge, tunnel or road segment: no unit can use the edge. */
  | { type: 'blow'; edge: number }
  /** A supply depot: units within reach of it by road are in supply. */
  | { type: 'depot'; owner: number; node: number }
  /** Send an engineer team to clear snow from a closed pass or rebuild a blown road. */
  | { type: 'work'; unit: number; edge: number }
  /** Order an aircraft to fly straight to a point at an altitude in metres above sea level. Refused above its ceiling, or for a helicopter lifting off or landing too high. */
  /** Order a ship to a point on (or beside) the water; it sails around coasts and is refused when no water route exists. */
  /** Give a place (city, town, port, airfield) to a nation at the start: it can then be fought over. */
  | { type: 'claim'; owner: number; node: number }
  /** Plant an agent in a place of a target nation with a mode and a Cover value (0 to 100). */
  | { type: 'agent'; owner: number; target: number; node: number; mode: 'observe' | 'penetrate' | 'sabotage' | 'subvert' | 'steal'; cover: number }
  /** Pull an agent out before it is caught. */
  | { type: 'recall'; agent: number }
  /** Set a nation's Counterintel (from counter-spy offices and units). */
  | { type: 'counterintel'; nation: number; value: number }
  | { type: 'sail'; unit: number; x: number; y: number }
  | { type: 'fly'; unit: number; x: number; y: number; alt: number };

import type { Contact } from './sense.js';

export interface Snapshot {
  /** Sim ticks elapsed since game start. */
  tick: number;
  /** Game seconds elapsed (tick * TICK_SECONDS). */
  seconds: number;
  /** Number of units in this view; the arrays below have one entry per unit (own units, or every unit in the debug view). */
  count: number;
  /** Unit ids, the values commands use. */
  id: Int32Array;
  /** Sight radius in metres per unit (already reduced when standing still); the fog is drawn from these. */
  sight: Float32Array;
  /** Enemy units the viewer's sensors know about. */
  contacts: Contact[];
  /** Positions x0,y0,x1,y1,... (copied, transferable). */
  pos: Float32Array;
  owner: Int32Array;
  /** Per unit: kind index, destination node (-1 none) and state (0 idle, 1 moving, 2 blocked: no route). */
  kind: Uint8Array; dest: Int32Array; state: Uint8Array;
  /** Current graph node of each road unit (the last one passed while moving), -1 for free-moving demo units. */
  node: Int32Array;
  /** Fuel and supply stock per unit (percent) and the edge an engineer is working on (-1 none). */
  fuel: Float32Array; sup: Float32Array; work: Int32Array;
  /** Altitude in metres above sea level per unit (0 on the ground). */
  alt: Float32Array;
  /** Depot nodes of the viewer, edges closed by snow right now, and the day of the year (0 to 364). */
  depots: number[]; closed: number[]; day: number;
  /** Edges blown so far. */
  blown: number[];
  hash: string;
}

export type ToWorker =
  | { kind: 'init'; seed: number; saved?: Uint8Array }
  | { kind: 'command'; command: Command }
  | { kind: 'graph'; bytes: Uint8Array; horizon?: Uint8Array; sea?: Uint8Array } // the map pack's graph; the worker decodes it and attaches the road network
  | { kind: 'viewer'; nation: number } // whose view of the world to publish; -1 shows every unit (debug)
  | { kind: 'speed'; ratio: number } // 0 = paused; 1 = true real time
  | { kind: 'save' };

export type FromWorker =
  | { kind: 'snapshot'; snapshot: Snapshot; ratio: number; behind: boolean }
  | { kind: 'saved'; data: Uint8Array };
