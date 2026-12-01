// Prototype pack from Natural Earth (public domain): npm run build:pack -w @frontline/map-pipeline
// Output goes to apps/web/public/packs/pilot/. The OSM stage (build-osm.ts) builds the full pack in CI.
import { NODE_KIND, EDGE_CLASS, NODE_FLAG } from '@frontline/data';
import { naturalEarth } from './sources.ts';
import { toMerc, fromMerc, type Pt } from './geo.ts';
import { loadDem } from './terrain.ts';
import { loadRegion } from './region.ts';
import { assemble, type Line, type Site } from './assemble.ts';

const OUT = new URL('../../../apps/web/public/packs/pilot/', import.meta.url).pathname;
const region = await loadRegion();
const dem = await loadDem(region.bounds);
console.log(`elevation mosaic ${dem.w}x${dem.h}`);

const lines: Line[] = [];
const inRegion = (x: number, y: number): boolean => { const [lon, lat] = fromMerc(x, y); return region.stateAt(lon, lat) !== 255; };
for (const f of (await naturalEarth('10m_cultural', 'ne_10m_roads')).filter((f) => f.properties['sov_a3'] === 'USA' && f.properties['type'] !== 'Unknown')) {
  const p = f.properties;
  const level = String(p['level']), ferry = p['type'] === 'Ferry Route';
  const cls = ferry ? EDGE_CLASS.ferry : level === 'Interstate' ? EDGE_CLASS.interstate : level === 'Federal' ? EDGE_CLASS.highway : EDGE_CLASS.state;
  const num = p['name'] ? String(p['name']) : '';
  const name = !num ? '' : level === 'Interstate' ? `I-${num}` : level === 'Federal' ? `US ${num}` : `Route ${num}`;
  const parts = f.geometry.type === 'LineString' ? [f.geometry.coordinates as number[][]] : (f.geometry.coordinates as number[][][]);
  for (const part of parts) {
    let cur: Pt[] = [];
    const flush = (): void => { if (cur.length >= 2) lines.push({ pts: cur, tag: cur.map(() => null), name, cls }); cur = []; };
    for (const c of part) { const m = toMerc(c[0] as number, c[1] as number); if (inRegion(m[0], m[1])) cur.push(m); else flush(); }
    flush();
  }
}
console.log(`road lines ${lines.length}`);

const sites: Site[] = [];
for (const f of await naturalEarth('10m_cultural', 'ne_10m_populated_places')) {
  const q = f.properties;
  if (q['ADM0_A3'] !== 'USA') continue;
  const lon = q['LONGITUDE'] as number, lat = q['LATITUDE'] as number, st = region.stateAt(lon, lat);
  if (st === 255) continue;
  const pop = Number(q['POP_MAX']) || 0, fc = String(q['FEATURECLA']);
  sites.push({ p: toMerc(lon, lat), kind: pop >= 100000 ? NODE_KIND.city : NODE_KIND.town, name: String(q['NAME']), pop, flag: fc.includes('Admin-1 capital') || fc.includes('Admin-0 capital') ? NODE_FLAG.capital : 0, state: st });
}
for (const [file, kind] of [['ne_10m_ports', NODE_KIND.port], ['ne_10m_airports', NODE_KIND.airfield]] as const) {
  for (const f of await naturalEarth('10m_cultural', file)) {
    const c = f.geometry.coordinates as number[], st = region.stateAt(c[0] as number, c[1] as number);
    if (st !== 255) sites.push({ p: toMerc(c[0] as number, c[1] as number), kind, name: String(f.properties['name']), pop: 0, flag: 0, state: st });
  }
}
await assemble({
  region, dem, lines, sites, out: OUT, quant: 400, snap: 2500,
  source: 'Natural Earth 5 (roads, places, ports, airports, states) + Terrarium elevation z7', extract: 'natural-earth-5.1',
  attribution: 'Natural Earth (public domain). Elevation: Mapzen terrain tiles from SRTM and USGS 3DEP (public domain).',
});
