// Full pilot pack from OpenStreetMap, run in CI where Geofabrik is reachable (see .github/workflows/map-pack.yml):
//   tsx build-osm.ts <dir with *.geojsonseq from osmium export> <output dir>
import { readdirSync } from 'node:fs';
import { loadRegion } from './region.ts';
import { loadDem } from './terrain.ts';
import { OsmReader, readSeq } from './osm.ts';
import { assemble } from './assemble.ts';

const [dir, out] = process.argv.slice(2);
if (!dir || !out) throw new Error('usage: build-osm.ts <geojsonseq dir> <output dir>');
const region = await loadRegion();
const dem = await loadDem(region.bounds);
console.log(`elevation mosaic ${dem.w}x${dem.h}`);
const reader = new OsmReader(region.stateAt);
for (const f of readdirSync(dir).filter((x) => x.endsWith('.geojsonseq')).sort()) {
  let n = 0;
  for await (const feat of readSeq(`${dir}/${f}`)) { reader.add(feat); n++; }
  console.log(`${f}: ${n} features, total lines ${reader.data.lines.length}, sites ${reader.data.sites.length}, named passes ${reader.data.passes.length}`);
}
reader.finish();
const { lines, sites, passes, minor } = reader.data;
await assemble({
  region, dem, lines, sites, minorSites: minor, namedPasses: passes, out: out.endsWith('/') ? out : out + '/', quant: 2, snap: 0,
  source: 'OpenStreetMap via Geofabrik (roads, places, airports, ports, passes) + Terrarium elevation z7',
  extract: process.env['OSM_EXTRACT'] ?? 'geofabrik-latest',
  attribution: '© OpenStreetMap contributors (ODbL). Elevation: Mapzen terrain tiles from SRTM and USGS 3DEP (public domain).',
});
