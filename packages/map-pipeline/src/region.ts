// The pilot states (polygons from Natural Earth admin-1) and the region bounds.
import { PILOT_REGION } from '@frontline/data';
import { naturalEarth, type Feature } from './sources.ts';
import { toMerc, polysOf, inPoly, type Poly } from './geo.ts';

export interface Region {
  states: string[]; stateNames: string[]; statePolys: Poly[][];
  stateAt(lon: number, lat: number): number;
  bounds: [number, number, number, number]; // mercator metres, with a margin
}

export async function loadRegion(): Promise<Region> {
  const STATES = PILOT_REGION.states;
  const admin1 = await naturalEarth('10m_cultural', 'ne_10m_admin_1_states_provinces');
  const find = (s: string): Feature => admin1.find((f) => f.properties['iso_a2'] === 'US' && f.properties['postal'] === s) as Feature;
  const statePolys: Poly[][] = STATES.map((s) => polysOf(find(s).geometry));
  const stateNames = STATES.map((s) => String(find(s).properties['name']));
  const stateAt = (lon: number, lat: number): number => {
    for (let i = 0; i < STATES.length; i++) for (const p of statePolys[i] as Poly[]) if (inPoly(lon, lat, p)) return i;
    return 255;
  };
  let lx0 = 1e9, ly0 = 1e9, lx1 = -1e9, ly1 = -1e9;
  for (const ps of statePolys) for (const p of ps) { lx0 = Math.min(lx0, p.bbox[0]); ly0 = Math.min(ly0, p.bbox[1]); lx1 = Math.max(lx1, p.bbox[2]); ly1 = Math.max(ly1, p.bbox[3]); }
  const [mx0, my0] = toMerc(lx0 - 0.3, ly0 - 0.3), [mx1, my1] = toMerc(lx1 + 0.3, ly1 + 0.3);
  return { states: STATES, stateNames, statePolys, stateAt, bounds: [mx0, my0, mx1, my1] };
}
