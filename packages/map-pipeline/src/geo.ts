// Web Mercator helpers and point-in-polygon. Coordinates are lon/lat degrees unless named otherwise.
const R = 6378137;
export type Pt = [number, number];
export const toMerc = (lon: number, lat: number): Pt => [(lon * Math.PI * R) / 180, R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))];
export const fromMerc = (x: number, y: number): Pt => [(x / R) * (180 / Math.PI), (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * (180 / Math.PI)];

export function haversine(a: Pt, b: Pt): number {
  const rad = Math.PI / 180, dLat = (b[1] - a[1]) * rad, dLon = (b[0] - a[0]) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(s));
}

export type Ring = Pt[];
export interface Poly { rings: Ring[]; bbox: [number, number, number, number] }

export function polysOf(geom: { type: string; coordinates: unknown }): Poly[] {
  const polys = geom.type === 'Polygon' ? [geom.coordinates as number[][][]] : geom.type === 'MultiPolygon' ? (geom.coordinates as number[][][][]) : [];
  return polys.map((rings) => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [x, y] of rings[0] as number[][]) { x0 = Math.min(x0, x as number); x1 = Math.max(x1, x as number); y0 = Math.min(y0, y as number); y1 = Math.max(y1, y as number); }
    return { rings: rings as unknown as Ring[], bbox: [x0, y0, x1, y1] };
  });
}

function inRing(x: number, y: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i] as Pt, [xj, yj] = ring[j] as Pt;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export function inPoly(x: number, y: number, p: Poly): boolean {
  const b = p.bbox;
  if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) return false;
  if (!inRing(x, y, p.rings[0] as Ring)) return false;
  for (let i = 1; i < p.rings.length; i++) if (inRing(x, y, p.rings[i] as Ring)) return false;
  return true;
}
