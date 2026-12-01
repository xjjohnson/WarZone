// Horizon tables (design sections 5.1 and 6.3): for a set of sites (places, airfields, ports, passes) the highest
// elevation angle of the terrain in each of 16 compass directions, out to 80 km. A sensor on a site cannot see a
// target whose angle above the site is lower than the horizon angle in that direction.

export const HORIZON_AZ = 16;
export const HORIZON_RANGE_M = 80000;
/**
 * Distance bands (ground metres) of the version 2 table: for each direction it keeps the highest angle of the terrain
 * out to each of these distances, so a target 4 km away is only hidden by terrain within about 4 km, not by a mountain
 * range 60 km behind it. Version 1 tables have one band (80 km).
 */
export const HORIZON_BANDS = [2500, 5000, 10000, 20000, 40000, 80000];
const MAGIC = 0x525a4f48; // "HOZR", version 1: one band
const MAGIC2 = 0x325a4f48; // "HOZ2", version 2: bands and a per-site scale
/** Stored as tenths of a degree above -5 degrees. */
const toByte = (deg: number): number => Math.max(0, Math.min(255, Math.round((deg + 5) * 10)));
const fromByte = (b: number): number => b / 10 - 5;
/** Effective earth radius with standard refraction (4/3 of the real one). */
const R_EFF = 8.5e6;

export interface Horizon {
  /** Node ids that have a table, ascending. */
  nodes: Uint32Array;
  /** `nodes.length * HORIZON_AZ * bands.length` bytes: row, then direction, then band. */
  deg: Uint8Array;
  /** Band limits in ground metres, ascending. */
  bands: number[];
  /** Map metres per ground metre at each site (mercator stretch), 1 when unknown. */
  scale: Float32Array;
  row(node: number): number;
}

export function makeHorizon(nodes: Uint32Array, deg: Uint8Array, bands: number[] = [HORIZON_RANGE_M], scale?: Float32Array): Horizon {
  const index = new Map<number, number>();
  nodes.forEach((n, i) => index.set(n, i));
  return { nodes, deg, bands, scale: scale ?? new Float32Array(nodes.length).fill(1), row: (n) => index.get(n) ?? -1 };
}

/** Version 1 (one band) when only `deg` is given; version 2 with `bands` and `scale`. */
export function encodeHorizon(nodes: Uint32Array, deg: Uint8Array, bands?: number[], scale?: Float32Array): Uint8Array {
  if (!bands) {
    const out = new Uint8Array(8 + nodes.length * 4 + deg.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, MAGIC, true); dv.setUint32(4, nodes.length, true);
    nodes.forEach((n, i) => dv.setUint32(8 + i * 4, n, true));
    out.set(deg, 8 + nodes.length * 4);
    return out;
  }
  const head = 12 + bands.length * 4, out = new Uint8Array(head + nodes.length * 8 + deg.length), dv = new DataView(out.buffer);
  dv.setUint32(0, MAGIC2, true); dv.setUint32(4, nodes.length, true); dv.setUint32(8, bands.length, true);
  bands.forEach((b, i) => dv.setUint32(12 + i * 4, b, true));
  nodes.forEach((n, i) => { dv.setUint32(head + i * 4, n, true); dv.setFloat32(head + nodes.length * 4 + i * 4, scale?.[i] ?? 1, true); });
  out.set(deg, head + nodes.length * 8);
  return out;
}

export function decodeHorizon(b: Uint8Array): Horizon {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), magic = dv.getUint32(0, true), n = dv.getUint32(4, true);
  if (magic === MAGIC) {
    const nodes = new Uint32Array(n);
    for (let i = 0; i < n; i++) nodes[i] = dv.getUint32(8 + i * 4, true);
    return makeHorizon(nodes, b.slice(8 + n * 4, 8 + n * 4 + n * HORIZON_AZ));
  }
  if (magic !== MAGIC2) throw new Error('not a horizon table');
  const nb = dv.getUint32(8, true), bands: number[] = [], head = 12 + nb * 4, nodes = new Uint32Array(n), scale = new Float32Array(n);
  for (let i = 0; i < nb; i++) bands.push(dv.getUint32(12 + i * 4, true));
  for (let i = 0; i < n; i++) { nodes[i] = dv.getUint32(head + i * 4, true); scale[i] = dv.getFloat32(head + n * 4 + i * 4, true); }
  return makeHorizon(nodes, b.slice(head + n * 8, head + n * 8 + n * HORIZON_AZ * nb), bands, scale);
}

/** Compass bin (0 = north, clockwise) for a vector in map metres. */
export const azimuthBin = (dx: number, dy: number): number => {
  const a = Math.atan2(dx, dy), t = a < 0 ? a + 2 * Math.PI : a;
  return Math.round(t / (2 * Math.PI) * HORIZON_AZ) % HORIZON_AZ;
};

/** The horizon angle in a direction over the whole range (the last band): how enclosed a site is. */
export function horizonDeg(h: Horizon, row: number, bin: number, band = h.bands.length - 1): number {
  return fromByte(h.deg[(row * HORIZON_AZ + bin) * h.bands.length + band] as number);
}
export const encodeAngle = toByte;

/**
 * Can a sensor on a site with table row `row` see a point (dx, dy) map metres away whose ground is `heightAbove`
 * metres above the sensor's ground? Only terrain out to about the target's distance can hide it (the first band that
 * reaches it). Anything closer than 1 km is always visible.
 */
export function visibleFrom(h: Horizon, row: number, dx: number, dy: number, heightAbove: number): boolean {
  if (row < 0) return true;
  const d = Math.hypot(dx, dy) / (h.scale[row] as number);
  if (d < 1000) return true;
  let band = h.bands.findIndex((lim) => lim >= d);
  if (band < 0) band = h.bands.length - 1;
  const angle = Math.atan2(heightAbove - (d * d) / (2 * R_EFF), d) * 180 / Math.PI;
  return angle >= horizonDeg(h, row, azimuthBin(dx, dy), band);
}

/**
 * Highest elevation angle (degrees) seen from a site at height h0 over rays toward `az` (radians clockwise from north).
 * `elevAt(dx, dy)` returns terrain height at that offset from the site in map metres; `scale` is mercator metres per ground metre.
 */
export function rayHorizon(elevAt: (dx: number, dy: number) => number, h0: number, az: number, scale: number, step = 1500): number {
  return rayHorizonBands(elevAt, h0, az, scale, [HORIZON_RANGE_M], step)[0] as number;
}

/** Like rayHorizon, but the highest angle out to each band limit (cumulative), sampled every `step` metres. */
export function rayHorizonBands(elevAt: (dx: number, dy: number) => number, h0: number, az: number, scale: number, bands: number[], step = 500): number[] {
  const out: number[] = []; let best = -5, bi = 0;
  for (let d = step; d <= (bands[bands.length - 1] as number); d += d < 10000 ? step : d < 20000 ? step * 2 : step * 4) {
    while (bi < bands.length && d > (bands[bi] as number)) { out.push(best); bi++; }
    const e = elevAt(Math.sin(az) * d * scale, Math.cos(az) * d * scale);
    const a = Math.atan2(e - h0 - (d * d) / (2 * R_EFF), d) * 180 / Math.PI;
    if (a > best) best = a;
  }
  while (out.length < bands.length) out.push(best);
  return out;
}
