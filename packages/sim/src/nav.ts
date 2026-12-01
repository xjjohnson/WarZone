/** What the simulation needs from the road graph. A decoded graph pack satisfies it; `route` comes from the host so the sim stays small. */
export interface Nav {
  nodeX: Float32Array; nodeY: Float32Array;
  edgeA: Uint32Array; edgeB: Uint32Array; edgeLen: Uint32Array; edgeSpeed: Uint8Array; edgeUp: Uint16Array;
  edgeShapeStart: Uint32Array; shapeX: Float32Array; shapeY: Float32Array;
  /** Optional road attributes: bridge, tunnel and pass flags, and node heights (metres). */
  edgeFlags?: Uint8Array; nodeElev?: Int16Array;
  /** Neighbour lists (CSR), built by the host. */
  adj: { start: Uint32Array; edge: Uint32Array };
  /** Optional terrain mask (design 6.3): can a sensor on site `node` see a point (dx, dy) metres away that stands `heightAbove` metres above the site? */
  los?(node: number, dx: number, dy: number, heightAbove: number): boolean;
  /** Optional: how enclosed a site is, 0 (open) to 1 (deep canyon), from its horizon table. Enclosed sites hide units standing still (design 6.4). */
  rugged?(node: number): number;
  route(from: number, to: number, blocked: ReadonlySet<number>): { nodes: number[]; edges: number[] } | null;
}

/**
 * Unit kinds: cruise speed cap in km/h on roads, own sight radius in metres and fuel range in km on a full tank (design sections 4 and 6.2).
 * `cat` is what an observer learns at Classified level; `decoy` units look like their `cat` until a close recon pass exposes them.
 */
export const KINDS = [
  { name: 'Truck column', kmh: 70, sight: 3000, cat: 'logistics', decoy: false, rangeKm: 600 },
  { name: 'Armoured column', kmh: 40, sight: 4000, cat: 'armour', decoy: false, rangeKm: 300 },
  { name: 'Foot patrol', kmh: 5, sight: 2000, cat: 'infantry', decoy: false, rangeKm: Infinity },
  { name: 'Recon vehicle', kmh: 80, sight: 10000, cat: 'recon', decoy: false, rangeKm: 700 },
  { name: 'Decoy column', kmh: 40, sight: 0, cat: 'armour', decoy: true, rangeKm: Infinity },
  { name: 'Engineer team', kmh: 50, sight: 2000, cat: 'logistics', decoy: false, rangeKm: 500 },
] as const;
export const CATS = ['logistics', 'armour', 'infantry', 'recon'] as const;

/** Slowdown on climbs: metres of ascent per km, 0.4% slower per metre, at most 60% (same rule the route tool uses). */
export function gradeFactor(up: number, len: number): number {
  const climb = (up / Math.max(1, len)) * 1000;
  return 1 / (1 + Math.min(0.6, climb * 0.004));
}

/** Heavy vehicles slow down on high roads (thin air, ice, tight bends): armour loses a quarter above 2,500 m. Foot troops are unaffected, so they cross a snowed-up pass the column cannot. */
export const HIGH_ROAD_M = 2500;
export function highGround(n: Nav, e: number, kind: number): number {
  if (!n.nodeElev || (KINDS[kind] ?? KINDS[0]).cat !== 'armour') return 1;
  return Math.max(n.nodeElev[n.edgeA[e] as number] as number, n.nodeElev[n.edgeB[e] as number] as number) >= HIGH_ROAD_M ? 0.75 : 1;
}

/** Metres per second a unit of this kind makes on this edge. */
export function edgeSpeedMs(n: Nav, e: number, kind: number): number {
  const kmh = Math.min((KINDS[kind] ?? KINDS[0]).kmh, n.edgeSpeed[e] as number);
  return (kmh / 3.6) * gradeFactor(n.edgeUp[e] as number, n.edgeLen[e] as number) * highGround(n, e, kind);
}

/** Point `along` metres from the start of node `from` over edge e, following its shape. */
export function pointOnEdge(n: Nav, e: number, from: number, along: number): [number, number] {
  const s = n.edgeShapeStart[e] as number, t = n.edgeShapeStart[e + 1] as number;
  const fwd = n.edgeA[e] === from;
  let total = 0;
  for (let k = s; k + 1 < t; k++) total += Math.hypot((n.shapeX[k + 1] as number) - (n.shapeX[k] as number), (n.shapeY[k + 1] as number) - (n.shapeY[k] as number));
  let want = Math.max(0, Math.min(1, along / Math.max(1, n.edgeLen[e] as number))) * total;
  if (!fwd) want = total - want;
  for (let k = s; k + 1 < t; k++) {
    const dx = (n.shapeX[k + 1] as number) - (n.shapeX[k] as number), dy = (n.shapeY[k + 1] as number) - (n.shapeY[k] as number), l = Math.hypot(dx, dy);
    if (want <= l || k + 2 === t) { const f = l ? Math.min(1, want / l) : 0; return [(n.shapeX[k] as number) + dx * f, (n.shapeY[k] as number) + dy * f]; }
    want -= l;
  }
  return [n.shapeX[s] as number, n.shapeY[s] as number];
}
