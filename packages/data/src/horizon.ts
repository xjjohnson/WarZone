// Horizon tables (design sections 5.1 and 6.3): for a set of sites (places, airfields, ports, passes) the highest
// elevation angle of the terrain in each of 16 compass directions, out to 80 km. A sensor on a site cannot see a
// target whose angle above the site is lower than the horizon angle in that direction.

export const HORIZON_AZ = 16;
export const HORIZON_RANGE_M = 80000;
const MAGIC = 0x525a4f48; // "HOZR"
/** Stored as tenths of a degree above -5 degrees. */
const toByte = (deg: number): number => Math.max(0, Math.min(255, Math.round((deg + 5) * 10)));
const fromByte = (b: number): number => b / 10 - 5;
/** Effective earth radius with standard refraction (4/3 of the real one). */
const R_EFF = 8.5e6;

export interface Horizon {
  /** Node ids that have a table, ascending. */
  nodes: Uint32Array;
  /** `nodes.length * HORIZON_AZ` bytes. */
  deg: Uint8Array;
  row(node: number): number;
}

export function makeHorizon(nodes: Uint32Array, deg: Uint8Array): Horizon {
  const index = new Map<number, number>();
  nodes.forEach((n, i) => index.set(n, i));
  return { nodes, deg, row: (n) => index.get(n) ?? -1 };
}

export function encodeHorizon(nodes: Uint32Array, deg: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + nodes.length * 4 + deg.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, MAGIC, true); dv.setUint32(4, nodes.length, true);
  nodes.forEach((n, i) => dv.setUint32(8 + i * 4, n, true));
  out.set(deg, 8 + nodes.length * 4);
  return out;
}

export function decodeHorizon(b: Uint8Array): Horizon {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getUint32(0, true) !== MAGIC) throw new Error('not a horizon table');
  const n = dv.getUint32(4, true), nodes = new Uint32Array(n);
  for (let i = 0; i < n; i++) nodes[i] = dv.getUint32(8 + i * 4, true);
  return makeHorizon(nodes, b.slice(8 + n * 4, 8 + n * 4 + n * HORIZON_AZ));
}

/** Compass bin (0 = north, clockwise) for a vector in map metres. */
export const azimuthBin = (dx: number, dy: number): number => {
  const a = Math.atan2(dx, dy), t = a < 0 ? a + 2 * Math.PI : a;
  return Math.round(t / (2 * Math.PI) * HORIZON_AZ) % HORIZON_AZ;
};

export function horizonDeg(h: Horizon, row: number, bin: number): number {
  return fromByte(h.deg[row * HORIZON_AZ + bin] as number);
}
export const encodeAngle = toByte;

/**
 * Can a sensor on a site with table row `row` see a point `dist` metres away (vector dx,dy) whose ground is `heightAbove`
 * metres above the sensor's ground? Anything closer than 1 km is always visible.
 */
export function visibleFrom(h: Horizon, row: number, dx: number, dy: number, heightAbove: number): boolean {
  const d = Math.hypot(dx, dy);
  if (d < 1000 || row < 0) return true;
  const angle = Math.atan2(heightAbove - (d * d) / (2 * R_EFF), d) * 180 / Math.PI;
  return angle >= horizonDeg(h, row, azimuthBin(dx, dy));
}

/**
 * Highest elevation angle (degrees) seen from a site at height h0 over rays toward `az` (radians clockwise from north).
 * `elevAt(dx, dy)` returns terrain height at that offset from the site in map metres; `scale` is mercator metres per ground metre.
 */
export function rayHorizon(elevAt: (dx: number, dy: number) => number, h0: number, az: number, scale: number, step = 1500): number {
  let best = -5;
  for (let d = step; d <= HORIZON_RANGE_M; d += d < 20000 ? step : step * 2) {
    const e = elevAt(Math.sin(az) * d * scale, Math.cos(az) * d * scale);
    const a = Math.atan2(e - h0 - (d * d) / (2 * R_EFF), d) * 180 / Math.PI;
    if (a > best) best = a;
  }
  return best;
}
