// County raster for the pack: Natural Earth admin-2 counties of the pilot states, rasterised to a 3 km grid.
import { naturalEarth } from './sources.ts';
import { toMerc, polysOf } from './geo.ts';
import { makeCounties, fillCounty, type CountyGrid } from '@frontline/data';

export const COUNTY_CELL_M = 3000;

/** `states` are postal codes in pack order; `bounds` mercator metres [minX, minY, maxX, maxY]; `origin` the pack origin. */
export async function countyGrid(states: string[], bounds: [number, number, number, number], origin: [number, number]): Promise<CountyGrid> {
  const [minX, minY, maxX, maxY] = bounds;
  const w = Math.ceil((maxX - minX) / COUNTY_CELL_M), h = Math.ceil((maxY - minY) / COUNTY_CELL_M);
  const feats = (await naturalEarth('10m_cultural', 'ne_10m_admin_2_counties')).filter((f) => f.properties['ISO_A2'] === 'US' && states.includes(String(f.properties['REGION'])))
    .sort((a, b) => String(a.properties['FIPS']).localeCompare(String(b.properties['FIPS'])));
  const names = feats.map((f) => `${String(f.properties['NAME_ALT'] || f.properties['NAME'])}, ${String(f.properties['REGION'])}`), st = feats.map((f) => states.indexOf(String(f.properties['REGION'])));
  const g = makeCounties(w, h, COUNTY_CELL_M, minX - origin[0], maxY - origin[1], names, st);
  feats.forEach((f, k) => {
    for (const poly of polysOf(f.geometry)) {
      const rings = poly.rings.map((ring) => ring.map(([lon, lat]) => { const [x, y] = toMerc(lon, lat); return [x - origin[0], y - origin[1]] as [number, number]; }));
      fillCounty(g, k + 1, rings);
    }
  });
  return g;
}
