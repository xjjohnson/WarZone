/** What the simulation needs from the road graph. A decoded graph pack satisfies it; `route` comes from the host so the sim stays small. */
export interface Nav {
  nodeX: Float32Array; nodeY: Float32Array;
  edgeA: Uint32Array; edgeB: Uint32Array; edgeLen: Uint32Array; edgeSpeed: Uint8Array; edgeUp: Uint16Array;
  edgeShapeStart: Uint32Array; shapeX: Float32Array; shapeY: Float32Array;
  /** Optional road attributes: bridge, tunnel and pass flags, and node heights (metres). */
  edgeFlags?: Uint8Array; nodeElev?: Int16Array;
  /** Optional node kinds (city, town, port, airfield...) from the pack; transport aircraft load only at airfields. */
  nodeKind?: Uint8Array;
  /** Optional population and flags (1 = state capital) of each node; they set a place's tier (design 6.0c). */
  nodePop?: Uint32Array; nodeFlag?: Uint8Array;
  /** Optional state index of each node (255 none), and the state under any point; home awareness covers held states. */
  nodeState?: Uint8Array;
  stateAt?(x: number, y: number): number;
  /** Optional county layer (design 16.7): county id (1 and up, 0 none) under a point, and each county's name and state. */
  countyAt?(x: number, y: number): number;
  counties?: { names: string[]; state: number[] };
  /** Neighbour lists (CSR), built by the host. */
  adj: { start: Uint32Array; edge: Uint32Array };
  /** Optional terrain mask (design 6.3): can a sensor on site `node` see a point (dx, dy) metres away that stands `heightAbove` metres above the site? */
  /** Optional water mask for ships. */
  sea?: SeaNav;
  los?(node: number, dx: number, dy: number, heightAbove: number): boolean;
  /** Optional: how enclosed a site is, 0 (open) to 1 (deep canyon), from its horizon table. Enclosed sites hide units standing still (design 6.4). */
  rugged?(node: number): number;
  /** Optional: ground height, mean height around and roughness (metres) under a point, from the pack's elevation grid. */
  terrain?(x: number, y: number): { elev: number; around: number; relief: number } | null;
  route(from: number, to: number, blocked: ReadonlySet<number>): { nodes: number[]; edges: number[] } | null;
}

/**
 * Ship ranges in one table (Justin 2026-12-03: starting guesses, to be felt out and tuned in testing). `sight`: what the ship's own
 * eyes and radar see (an AWACS sees 300 km, so a fleet still wants air or radar cover to see far); `sea`: reach of its guns and
 * missiles against other ships; `shore`: reach of its guns against land targets and places. All in metres.
 */
export const SHIP_RANGES: Record<number, { sight: number; sea: number; shore: number }> = {
  10: { sight: 25000, sea: 40000, shore: 4000 }, // patrol boat
  11: { sight: 40000, sea: 70000, shore: 20000 }, // destroyer
  12: { sight: 10000, sea: 20000, shore: 0 }, // submarine: torpedoes, short and quiet
  37: { sight: 30000, sea: 50000, shore: 12000 }, // corvette
  38: { sight: 40000, sea: 70000, shore: 25000 }, // frigate
  39: { sight: 60000, sea: 100000, shore: 40000 }, // cruiser
};
const shipSight = (k: number): number => (SHIP_RANGES[k] as { sight: number }).sight;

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
  { name: 'Transport helicopter', kmh: 250, sight: 5000, cat: 'air', decoy: false, rangeKm: 500 },
  { name: 'Fighter jet', kmh: 900, sight: 20000, cat: 'air', decoy: false, rangeKm: 1500 },
  { name: 'Bomber', kmh: 800, sight: 8000, cat: 'air', decoy: false, rangeKm: 3000 },
  { name: 'SAM battery', kmh: 0, sight: 60000, cat: 'defence', decoy: false, rangeKm: 0 },
  { name: 'Patrol boat', kmh: 55, sight: shipSight(10), cat: 'naval', decoy: false, rangeKm: 800 },
  { name: 'Destroyer', kmh: 60, sight: shipSight(11), cat: 'naval', decoy: false, rangeKm: 6000 },
  { name: 'Submarine', kmh: 35, sight: shipSight(12), cat: 'naval', decoy: false, rangeKm: 12000 },
  { name: 'Cruise missile', kmh: 850, sight: 0, cat: 'missile', decoy: false, rangeKm: 1500 },
  { name: 'Ground radar', kmh: 0, sight: 80000, cat: 'defence', decoy: false, rangeKm: 0 },
  { name: 'AWACS', kmh: 750, sight: 300000, cat: 'air', decoy: false, rangeKm: 6000 },
  { name: 'Transport aircraft', kmh: 800, sight: 8000, cat: 'air', decoy: false, rangeKm: 8000 },
  { name: 'Special forces team', kmh: 6, sight: 3000, cat: 'infantry', decoy: false, rangeKm: Infinity },
  { name: 'Sensor team', kmh: 50, sight: 8000, cat: 'recon', decoy: false, rangeKm: 500 },
  { name: 'HQ unit', kmh: 60, sight: 3000, cat: 'logistics', decoy: false, rangeKm: 500 },
  { name: 'Radio relay', kmh: 60, sight: 2000, cat: 'logistics', decoy: false, rangeKm: 500 },
  { name: 'EW team', kmh: 60, sight: 4000, cat: 'recon', decoy: false, rangeKm: 500 },
  { name: 'Anti-tank team', kmh: 5, sight: 2000, cat: 'infantry', decoy: false, rangeKm: Infinity },
  { name: 'Mortar team', kmh: 5, sight: 2000, cat: 'infantry', decoy: false, rangeKm: Infinity },
  { name: 'Towed howitzer', kmh: 25, sight: 2000, cat: 'armour', decoy: false, rangeKm: 300 },
  { name: 'MANPADS team', kmh: 5, sight: 3000, cat: 'infantry', decoy: false, rangeKm: Infinity },
  { name: 'Mobile AA gun', kmh: 45, sight: 5000, cat: 'defence', decoy: false, rangeKm: 300 },
  { name: 'Mobile radar', kmh: 40, sight: 50000, cat: 'defence', decoy: false, rangeKm: 400 },
  { name: 'Recon drone', kmh: 150, sight: 12000, cat: 'air', decoy: false, rangeKm: 600 },
  { name: 'Surveillance aircraft', kmh: 550, sight: 120000, cat: 'air', decoy: false, rangeKm: 4000 },
  { name: 'Attack helicopter', kmh: 250, sight: 8000, cat: 'air', decoy: false, rangeKm: 500 },
  { name: 'Multirole fighter', kmh: 1000, sight: 20000, cat: 'air', decoy: false, rangeKm: 1800 },
  { name: 'Close air support jet', kmh: 700, sight: 12000, cat: 'air', decoy: false, rangeKm: 1000 },
  { name: 'Light tank', kmh: 50, sight: 3000, cat: 'armour', decoy: false, rangeKm: 300 },
  { name: 'Heavy tank', kmh: 40, sight: 3000, cat: 'armour', decoy: false, rangeKm: 250 },
  { name: 'Self-propelled howitzer', kmh: 40, sight: 3000, cat: 'armour', decoy: false, rangeKm: 300 },
  { name: 'Rocket artillery', kmh: 45, sight: 3000, cat: 'armour', decoy: false, rangeKm: 300 },
  { name: 'Corvette', kmh: 55, sight: shipSight(37), cat: 'naval', decoy: false, rangeKm: 1500 },
  { name: 'Frigate', kmh: 55, sight: shipSight(38), cat: 'naval', decoy: false, rangeKm: 4000 },
  { name: 'Cruiser', kmh: 50, sight: shipSight(39), cat: 'naval', decoy: false, rangeKm: 6000 },
  { name: 'Anti-missile battery', kmh: 40, sight: 12000, cat: 'defence', decoy: false, rangeKm: 300 },
  { name: 'Coastal missiles', kmh: 35, sight: 6000, cat: 'defence', decoy: false, rangeKm: 300 },
] as const;
export const CATS = ['logistics', 'armour', 'infantry', 'recon', 'air', 'defence', 'naval', 'missile'] as const;

/** Ships (design 4.3) sail only on water. The host builds this from the pack's water mask. */
export interface SeaNav {
  isWater(x: number, y: number): boolean;
  /** Centre of the nearest water within maxM metres (a port sits on land beside the water), or null. */
  nearest(x: number, y: number, maxM?: number): [number, number] | null;
  /** Waypoints from start to end through water only, or null. */
  route(x0: number, y0: number, x1: number, y1: number): [number, number][] | null;
}
export const PATROL_BOAT = 10, DESTROYER = 11, SUBMARINE = 12, SPECIAL_FORCES = 17, SENSOR_TEAM = 18;
/** Troops on foot (they cross open ground at foot speed and board transports as one slot). */
export const isFoot = (kind: number): boolean => kind === 2 || kind === SPECIAL_FORCES || kind === 22 || kind === 23 || kind === 25;
export const CORVETTE = 37, FRIGATE = 38, CRUISER = 39, ANTI_MISSILE = 40, COASTAL_MISSILES = 41;
export const isShip = (kind: number): boolean => (kind >= PATROL_BOAT && kind <= SUBMARINE) || (kind >= CORVETTE && kind <= CRUISER);
/** Ports reach water from up to this far inland. */
export const PORT_REACH_M = 20000;

/** Aircraft (design 2.4): they fly straight lines at the altitude they were ordered to (metres above sea level) and never use roads. */
export const MISSILE = 13, GROUND_RADAR = 14, AWACS = 15, MOBILE_RADAR = 27, RECON_DRONE = 28, SURVEILLANCE = 29;
export const LIGHT_TANK = 33, HEAVY_TANK = 34, SP_HOWITZER = 35, ROCKET_ARTY = 36;
export const ATTACK_HELI = 30, MULTIROLE = 31, CAS_JET = 32;
export const TRANSPORT_HELI = 6, FIGHTER = 7, BOMBER = 8, SAM = 9, TRANSPORT_AIR = 16;
export const AIR: Record<number, { ceilingM: number; hoverM: number }> = {
  [TRANSPORT_HELI]: { ceilingM: 4500, hoverM: 2800 }, // cannot lift off or land above the hover ceiling, thin air
  [FIGHTER]: { ceilingM: 15000, hoverM: Infinity },
  [BOMBER]: { ceilingM: 12000, hoverM: Infinity },
  [MISSILE]: { ceilingM: 3000, hoverM: Infinity },
  [AWACS]: { ceilingM: 12000, hoverM: Infinity },
  [RECON_DRONE]: { ceilingM: 5000, hoverM: Infinity },
  [SURVEILLANCE]: { ceilingM: 10000, hoverM: Infinity },
  [TRANSPORT_AIR]: { ceilingM: 12000, hoverM: Infinity },
  [30]: { ceilingM: 4500, hoverM: 2800 }, // attack helicopter: same thin-air limits as the transport
  [31]: { ceilingM: 15000, hoverM: Infinity }, // multirole fighter
  [32]: { ceilingM: 10000, hoverM: Infinity }, // close air support jet
};
export const isAir = (kind: number): boolean => kind in AIR;
/** Radars that only look for aircraft: they see nothing on the ground. */
export const AIR_RADAR = new Set<number>([SAM, GROUND_RADAR, AWACS, SURVEILLANCE]);
/** Elevation of the nearest graph node within `maxM` metres, 0 when there is none (open ground: used for lift-off checks). */
export function groundNear(n: Nav, x: number, y: number, maxM = 15000): number {
  if (!n.nodeElev) return 0;
  let best = maxM * maxM, h = 0;
  for (let i = 0; i < n.nodeX.length; i++) { const dx = (n.nodeX[i] as number) - x, dy = (n.nodeY[i] as number) - y, d = dx * dx + dy * dy; if (d < best) { best = d; h = n.nodeElev[i] as number; } }
  return h;
}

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
