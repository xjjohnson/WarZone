// Every county gets at least one town (Justin 2026-12-02): counties are held through their places, so a county with no city or
// town could never be held, seen or felt. For each county that has none, the biggest small place OSM has in it becomes its
// town (the county seat in most cases); a county with no named place at all gets a seat on its middle, named after the county.
import { NODE_KIND, countyAtPoint, type CountyGrid } from '@frontline/data';
import type { Site } from './assemble.ts';

export const SEAT_MIN_POP = 500, SEAT_SYNTH_POP = 1000;

export interface SeatReport { empty: number; fromOsm: number; synthetic: number }

/** `origin` is the pack origin the county grid is relative to; sites and `minor` use absolute mercator metres. Returns the sites to add. */
export function countySeats(sites: Site[], minor: Site[], g: CountyGrid, origin: [number, number]): { added: Site[]; report: SeatReport } {
  const at = (p: [number, number]): number => countyAtPoint(g, p[0] - origin[0], p[1] - origin[1]);
  const covered = new Set<number>();
  for (const s of sites) if (s.kind === NODE_KIND.city || s.kind === NODE_KIND.town) { const c = at(s.p); if (c) covered.add(c); }
  // each county's middle: the mean of its cells, then the cell of the county nearest to that mean
  const n = g.names.length, sx = new Float64Array(n + 1), sy = new Float64Array(n + 1), cnt = new Uint32Array(n + 1);
  for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) { const c = g.ids[j * g.w + i] as number; if (c) { sx[c] = (sx[c] as number) + i; sy[c] = (sy[c] as number) + j; cnt[c] = (cnt[c] as number) + 1; } }
  const mid = new Float64Array((n + 1) * 2).fill(NaN), best = new Float64Array(n + 1).fill(Infinity);
  for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) {
    const c = g.ids[j * g.w + i] as number; if (!c) continue;
    const d = Math.hypot(i - (sx[c] as number) / (cnt[c] as number), j - (sy[c] as number) / (cnt[c] as number));
    if (d < (best[c] as number)) { best[c] = d; mid[c * 2] = g.x0 + (i + 0.5) * g.cell + origin[0]; mid[c * 2 + 1] = g.y1 - (j + 0.5) * g.cell + origin[1]; }
  }
  const pick = new Map<number, Site>();
  for (const m of minor) {
    const c = at(m.p); if (!c || covered.has(c)) continue;
    const old = pick.get(c), dm = Math.hypot(m.p[0] - (mid[c * 2] as number), m.p[1] - (mid[c * 2 + 1] as number));
    if (!old || m.pop > old.pop || (m.pop === old.pop && dm < Math.hypot(old.p[0] - (mid[c * 2] as number), old.p[1] - (mid[c * 2 + 1] as number)))) pick.set(c, m);
  }
  const added: Site[] = []; let fromOsm = 0, synthetic = 0, empty = 0;
  for (let c = 1; c <= n; c++) {
    if (covered.has(c) || !cnt[c]) continue;
    empty++;
    const m = pick.get(c);
    if (m) { added.push({ ...m, kind: NODE_KIND.town, pop: Math.max(SEAT_MIN_POP, m.pop), flag: 0 }); fromOsm++; continue; }
    const county = (g.names[c - 1] as string).split(',')[0]?.replace(/ County$/, '') ?? 'County';
    added.push({ p: [mid[c * 2] as number, mid[c * 2 + 1] as number], kind: NODE_KIND.town, name: `${county} County seat`, pop: SEAT_SYNTH_POP, flag: 0, state: g.state[c - 1] as number });
    synthetic++;
  }
  return { added, report: { empty, fromOsm, synthetic } };
}
