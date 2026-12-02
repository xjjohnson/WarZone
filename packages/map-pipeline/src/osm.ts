// Reads osmium GeoJSON sequences (one feature per line, optional RS prefix) and turns them into lines, sites and named passes.
// Pure functions plus a streaming reader, so the mapping can be unit tested with small fixtures.
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { NODE_KIND, EDGE_CLASS, EDGE_FLAG, NODE_FLAG } from '@frontline/data';
import { toMerc, fromMerc, type Pt } from './geo.ts';
import type { Line, Site, NamedPass } from './assemble.ts';

export interface OsmFeature { id?: string; properties?: Record<string, string>; geometry?: { type: string; coordinates: unknown } }

export async function* readSeq(file: string): AsyncGenerator<OsmFeature> {
  const rl = createInterface({ input: createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const raw of rl) {
    const line = (raw.charCodeAt(0) === 0x1e ? raw.slice(1) : raw).trim();
    if (!line) continue;
    try { yield JSON.parse(line) as OsmFeature; } catch { /* a truncated line at the end of a file */ }
  }
}

const ROAD_CLASS: Record<string, number> = { motorway: EDGE_CLASS.highway, motorway_link: EDGE_CLASS.highway, trunk: EDGE_CLASS.highway, trunk_link: EDGE_CLASS.highway, primary: EDGE_CLASS.highway, primary_link: EDGE_CLASS.highway, secondary: EDGE_CLASS.state, secondary_link: EDGE_CLASS.state };

/** First reference of a way, tidied: "I 70;US 40" becomes "I-70". */
export function roadName(t: Record<string, string>): string {
  const ref = (t['ref'] ?? '').split(';')[0]?.trim() ?? '';
  if (ref) return ref.replace(/^I\s*-?\s*/, 'I-').replace(/^US\s*-?\s*/, 'US ').replace(/\s+/g, ' ');
  return t['name'] ?? '';
}

export function classify(t: Record<string, string>): { cls: number; flags: number; name: string } | null {
  const hw = t['highway'];
  if (!hw) return null;
  let cls = ROAD_CLASS[hw];
  if (cls === undefined) return null;
  const name = roadName(t);
  if ((hw === 'motorway' || hw === 'motorway_link') && /^I-/.test(name)) cls = EDGE_CLASS.interstate;
  let flags = 0;
  if (t['bridge'] && t['bridge'] !== 'no') flags |= EDGE_FLAG.bridge;
  if (t['tunnel'] && t['tunnel'] !== 'no' && t['tunnel'] !== 'building_passage') flags |= EDGE_FLAG.tunnel;
  return { cls, flags, name };
}

/** `minor` holds the small places left out of `sites` (villages under 3000, hamlets): candidates for a county's seat (seats.ts). */
export interface OsmData { lines: Line[]; sites: Site[]; passes: NamedPass[]; minor: Site[] }

const centre = (g: { type: string; coordinates: unknown }): Pt | null => {
  if (g.type === 'Point') { const c = g.coordinates as number[]; return [c[0] as number, c[1] as number]; }
  const ring = g.type === 'Polygon' ? (g.coordinates as number[][][])[0] : g.type === 'MultiPolygon' ? (g.coordinates as number[][][][])[0]?.[0] : g.type === 'LineString' ? (g.coordinates as number[][]) : undefined;
  if (!ring || !ring.length) return null;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const c of ring) { x0 = Math.min(x0, c[0] as number); x1 = Math.max(x1, c[0] as number); y0 = Math.min(y0, c[1] as number); y1 = Math.max(y1, c[1] as number); }
  return [(x0 + x1) / 2, (y0 + y1) / 2];
};

/** Accumulates features from one or more extracts; ways that cross a state border appear in both extracts and are counted once. */
export class OsmReader {
  data: OsmData = { lines: [], sites: [], passes: [], minor: [] };
  private seen = new Set<string>();
  private milAir = new Set<Site>();
  private stateAt: (lon: number, lat: number) => number;
  constructor(stateAt: (lon: number, lat: number) => number) { this.stateAt = stateAt; }

  /** Adds a base unless one installation already stands within BASE_MERGE_M; then the better name wins (a main base name, else the shorter). */
  private addBase(b: Site): void {
    const near = this.data.sites.findIndex((x) => x.kind === NODE_KIND.base && (x.name === b.name || baseStem(x.name) === baseStem(b.name) ? Math.hypot(x.p[0] - b.p[0], x.p[1] - b.p[1]) < SAME_BASE_M : Math.hypot(x.p[0] - b.p[0], x.p[1] - b.p[1]) < BASE_MERGE_M));
    if (near < 0) { this.data.sites.push(b); return; }
    const old = this.data.sites[near] as Site, rank = (n: string): number => (MAIN_BASE.test(n) ? 0 : 1);
    if (rank(b.name) < rank(old.name) || (rank(b.name) === rank(old.name) && b.name.length < old.name.length)) this.data.sites[near] = b;
  }
  /**
   * Call once after every feature is read (design 6.0c, Justin 2026-12-02: one base per installation). A military airfield,
   * or an airport named for the base, within AIR_ABSORB_M of a base belongs to it and is dropped as a separate place.
   */
  finish(): void {
    const bases = this.data.sites.filter((x) => x.kind === NODE_KIND.base);
    this.data.sites = this.data.sites.filter((a) => {
      if (a.kind !== NODE_KIND.airfield) return true;
      return !bases.some((b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) < AIR_ABSORB_M && (this.milAir.has(a) || a.name.toLowerCase().includes(baseStem(b.name))));
    });
  }
  add(f: OsmFeature): void {
    const t = f.properties ?? {}, g = f.geometry;
    if (!g) return;
    if (f.id) { if (this.seen.has(f.id)) return; this.seen.add(f.id); }
    if (g.type === 'LineString') {
      const c = classify(t);
      if (!c) return;
      let cur: Pt[] = [];
      const flush = (): void => { if (cur.length >= 2) this.data.lines.push({ pts: cur, tag: cur.map(() => null), name: c.name, cls: c.cls, flags: c.flags }); cur = []; };
      for (const p of g.coordinates as number[][]) {
        if (this.stateAt(p[0] as number, p[1] as number) !== 255) cur.push(toMerc(p[0] as number, p[1] as number)); else flush();
      }
      flush();
      return;
    }
    const at = centre(g);
    if (!at) return;
    const st = this.stateAt(at[0], at[1]);
    if (st === 255) return;
    const name = t['name'];
    const p = toMerc(at[0], at[1]);
    if (t['mountain_pass'] === 'yes' && name && g.type === 'Point') { this.data.passes.push({ p, name }); return; }
    if (t['place'] && name && g.type === 'Point') {
      const pop = parseInt((t['population'] ?? '').replace(/[,\s]/g, ''), 10) || 0;
      const place = t['place'];
      const small = (): void => { this.data.minor.push({ p, kind: NODE_KIND.town, name, pop, flag: 0, state: st }); };
      if (place === 'hamlet') { small(); return; }
      if (place === 'village' && pop < 3000) { small(); return; }
      if (pop > 0 && pop < 2000) { small(); return; }
      if (place !== 'city' && place !== 'town' && place !== 'village') return;
      const size = pop || (place === 'city' ? 100000 : 5000);
      this.data.sites.push({ p, kind: place === 'city' || size >= 100000 ? NODE_KIND.city : NODE_KIND.town, name, pop: size, flag: t['capital'] === '4' ? NODE_FLAG.capital : 0, state: st });
      return;
    }
    if (t['aeroway'] === 'aerodrome' && name && (t['iata'] || t['military'] === 'airfield')) { const a: Site = { p, kind: NODE_KIND.airfield, name, pop: 0, flag: 0, state: st }; this.data.sites.push(a); if (t['military'] === 'airfield') this.milAir.add(a); return; }
    // military bases (design 6.0c: they can be bought): named installations, not armouries or offices
    if (name && (t['military'] === 'base' || t['military'] === 'barracks' || t['landuse'] === 'military' || t['boundary'] === 'military') && isBase(name, g.type !== 'Point')) { this.addBase({ p, kind: NODE_KIND.base, name, pop: 0, flag: 0, state: st }); return; }
    if (name && (t['harbour'] === 'yes' || t['landuse'] === 'port' || t['industrial'] === 'port' || t['military'] === 'naval_base')) this.data.sites.push({ p, kind: NODE_KIND.port, name, pop: 0, flag: 0, state: st });
  }
}

const BASE_NAME = /\b(Fort|Base|Camp|Army|AFB|Air Force|Naval|Navy|Marine|Arsenal|Depot|Proving Ground|Joint|Barracks|Range)\b/i;
/** Names that are clearly a whole installation: kept even when OSM has them only as a point. */
export const MAIN_BASE = /^(Fort|Camp) [A-Z]|\b(Air Force Base|Space Force Base|Air National Guard Base|Air Reserve Base|Naval Air Station|Air Force Station|Army Airfield|Arsenal|Proving Ground|Army Depot|Ammunition Plant|Maneuver Training Center|Joint Base|Chemical Depot)\b/;
/** Parts of a base, ranges, offices and things that only sound military. */
export const NOT_BASE = /Armory|Recruit|Reserve Center|Memorial|Museum|Cemetery|Park|Housing|School|Golf|Gate|Shooting|Police|Skeet|Pistol|Rifle|\bRange \d|Career Center|Terminal|Dock|Corps of Engineers|Observatory|Heliport|Drop Zone|Target|Spoke|Annex|Admin|Office|Hospital|Clinic|Chapel|Club|Exchange|Commissary|Fitness|Lodge|Hotel|Building|Barracks$|EOD|Response/i;
/** A named installation: a main base name, or an area with a military-sounding name. */
export const isBase = (name: string, area: boolean): boolean => !NOT_BASE.test(name) && (MAIN_BASE.test(name) || (area && BASE_NAME.test(name)));
/** Bases closer than this are one installation (its ranges, cantonment and airfield are mapped separately). */
export const BASE_MERGE_M = 10000;
/** Pieces that carry the same installation name (Main, North, Cantonment, a renamed post) are one base within this distance. */
export const SAME_BASE_M = 60000;
/** A military airfield this close to a base is part of it. */
export const AIR_ABSORB_M = 25000;
/** The installation a name stands for: direction and area words dropped, and the Hood and Cavazos names treated as one. */
export const baseStem = (name: string): string => {
  let n = name.toLowerCase().replace(/\b(north|south|east|west|main|upper|lower|cantonment|post|gate|annex)\b/g, ' ').replace(/\s+/g, ' ').trim();
  // an installation's parts all start with its name ("Fort Hood Ammunition Storage Area", "Fort Cavazos Shoothouse"): keep Fort or Camp plus one word
  const lead = /^(fort|camp) [a-z.']+/.exec(n);
  if (lead) n = lead[0];
  if (n === 'fort cavazos') n = 'fort hood';
  return n;
};

export { fromMerc };
