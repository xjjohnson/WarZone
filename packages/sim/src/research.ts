// Economy, part 3 (design 8.7): research. Five branches, one project at a time. Research points come from core cities and
// research labs. A finished tech unlocks units or gives a percentage bonus. Tier 1 is the starting kit and needs no research.
import { placeTier, CORE } from './places.js';
import type { World } from './world.js';
import { postFeed, F_RESEARCHED } from './feed.js';

const HOUR = 600;
export const BRANCHES = ['Ground', 'Air', 'Sea', 'Missiles and air defence', 'Intelligence and economy'] as const;
export interface Tech {
  name: string; branch: number; tier: number; cost: number; req?: number;
  /** Unit kinds it unlocks. */
  unlocks?: number[];
  /** Bonus keys: fuel, speed, sight, build and upkeep are multipliers, tax is a multiplier on income. */
  fx?: Partial<Record<'fuel' | 'speed' | 'sight' | 'build' | 'upkeep' | 'tax' | 'radar' | 'resolve', number>>;
  why: string;
}
// unit kinds (nav.ts KINDS): 8 bomber, 9 SAM, 11 destroyer, 12 submarine, 13 cruise missile, 14 ground radar, 15 AWACS, 16 transport aircraft, 17 special forces, 21 EW team
export const TECHS: Tech[] = [
  { name: 'Logistics doctrine', branch: 0, tier: 2, cost: 60, fx: { fuel: 0.85 }, why: 'Fuel use 15 % lower for every unit.' },
  { name: 'Mechanised drive', branch: 0, tier: 3, cost: 150, req: 0, fx: { speed: 1.1 }, why: 'Ground units move 10 % faster.' },
  { name: 'Special operations', branch: 0, tier: 3, cost: 150, unlocks: [17], why: 'Unlocks special forces teams.' },
  { name: 'Heavy lift', branch: 1, tier: 2, cost: 60, unlocks: [16, 28], why: 'Unlocks transport aircraft and the recon drone.' },
  { name: 'Strategic aviation', branch: 1, tier: 3, cost: 150, req: 3, unlocks: [8], why: 'Unlocks bombers.' },
  { name: 'Airborne early warning', branch: 1, tier: 4, cost: 300, req: 4, unlocks: [15, 29], why: 'Unlocks AWACS and the surveillance aircraft.' },
  { name: 'Blue-water navy', branch: 2, tier: 2, cost: 60, unlocks: [11], why: 'Unlocks destroyers.' },
  { name: 'Silent service', branch: 2, tier: 3, cost: 150, req: 6, unlocks: [12], why: 'Unlocks submarines.' },
  { name: 'Air defence', branch: 3, tier: 2, cost: 60, unlocks: [9, 14, 26, 27], why: 'Unlocks SAM batteries, ground radar, the mobile radar and the mobile anti-air gun.' },
  { name: 'Guided missiles', branch: 3, tier: 3, cost: 150, req: 8, unlocks: [13], why: 'Unlocks cruise missiles.' },
  { name: 'Industrial efficiency', branch: 4, tier: 2, cost: 60, fx: { build: 0.85 }, why: 'Units build 15 % faster.' },
  { name: 'Leaner forces', branch: 4, tier: 3, cost: 150, req: 10, fx: { upkeep: 0.9 }, why: 'Unit upkeep 10 % lower.' },
  { name: 'Tax administration', branch: 4, tier: 3, cost: 150, fx: { tax: 1.1 }, why: 'Taxes 10 % higher.' },
  { name: 'Electronic warfare', branch: 4, tier: 2, cost: 60, unlocks: [21], why: 'Unlocks electronic warfare teams.' },
  { name: 'Signals intelligence', branch: 4, tier: 3, cost: 150, req: 13, fx: { sight: 1.1 }, why: 'Every unit sees 10 % farther.' },
  { name: 'Phased-array radar', branch: 3, tier: 3, cost: 150, req: 8, fx: { radar: 1.2 }, why: 'Every radar (posts, ground radar, SAM, AWACS) reaches 20 % farther, and radar posts can reach level 3.' },
  { name: 'Over-the-horizon radar', branch: 3, tier: 4, cost: 300, req: 15, fx: { radar: 1.25 }, why: 'Every radar reaches another 25 % farther. Louder too: enemy receivers hear it from as far as it sees.' },
  { name: 'Signal processing', branch: 3, tier: 3, cost: 150, req: 15, fx: { resolve: 1.15 }, why: 'Every radar tells category and exact type from 15 % farther out (a share of its range, so it stacks with range upgrades).' },
  { name: 'Wide-area surveillance radar', branch: 3, tier: 4, cost: 400, req: 16, fx: { radar: 1.5 }, why: 'Every radar reaches another 50 % farther. Ground radar and radar post level 3 reach about 180 km. Louder: enemy receivers hear it.' },
  { name: 'Target recognition', branch: 3, tier: 4, cost: 300, req: 17, fx: { resolve: 1.2 }, why: 'Radars identify exact types another 20 % farther out. Never goes past 90 % for a category or 60 % for the exact type.' },
  { name: 'Strategic early warning', branch: 3, tier: 5, cost: 600, req: 18, fx: { radar: 1.4 }, why: 'Every radar reaches another 40 % farther: ground radar and post level 3 about 250 km. Airborne radars stop at 500 km.' },
  { name: 'Attack aviation', branch: 1, tier: 2, cost: 60, unlocks: [30, 32], why: 'Unlocks attack helicopters and close air support jets.' },
  { name: 'Multirole aircraft', branch: 1, tier: 3, cost: 150, req: 21, unlocks: [31], why: 'Unlocks multirole fighters.' },
  { name: 'Heavy armour', branch: 0, tier: 3, cost: 150, req: 1, unlocks: [34], why: 'Unlocks heavy tanks.' },
  { name: 'Long-range fires', branch: 0, tier: 3, cost: 150, unlocks: [35, 36], why: 'Unlocks self-propelled howitzers and rocket artillery.' },
  { name: 'Surface escorts', branch: 2, tier: 3, cost: 150, req: 6, unlocks: [38], why: 'Unlocks frigates.' },
  { name: 'Heavy surface ships', branch: 2, tier: 4, cost: 300, req: 25, unlocks: [39], why: 'Unlocks cruisers.' },
  { name: 'Missile defence', branch: 3, tier: 3, cost: 150, req: 8, unlocks: [40], why: 'Unlocks anti-missile batteries.' },
  { name: 'Coastal defence', branch: 2, tier: 3, cost: 150, req: 6, unlocks: [41], why: 'Unlocks coastal missiles.' },
];
/** Tech index that lets a radar post reach level 3. */
export const PHASED_ARRAY = 15;
const LOCKED = new Map<number, number>();
TECHS.forEach((t, i) => { for (const k of t.unlocks ?? []) LOCKED.set(k, i); });

export interface Research { done: number[]; cur: number; got: number }
/** Research points per game hour: each core city, plus each research lab level (structure index 7). */
export const CORE_RP = 1.5, LAB_RP = 2, LAB = 7;
/** National university (production.ts index 17, a literal here to avoid an import cycle): points an hour per level, at the capital only. */
const UNI_RP = 6;

const fxCache = new WeakMap<Research, Record<string, number>>();
export function fxOf(w: World, owner: number, key: 'fuel' | 'speed' | 'sight' | 'build' | 'upkeep' | 'tax' | 'radar' | 'resolve'): number {
  const r = w.research.get(owner); if (!r || !r.done.length) return 1;
  let m = fxCache.get(r);
  if (!m || (m as { n?: number }).n !== r.done.length) {
    m = { n: r.done.length } as Record<string, number>;
    for (const i of r.done) for (const [k, v] of Object.entries((TECHS[i] as Tech).fx ?? {})) m[k] = (m[k] ?? 1) * (v as number);
    fxCache.set(r, m);
  }
  return m[key] ?? 1;
}
/** A unit kind a nation may build: tier 1 kit, or unlocked by a finished tech. */
export const kindUnlocked = (done: readonly number[], kind: number): boolean => !LOCKED.has(kind) || done.includes(LOCKED.get(kind) as number);
export const unlockedFor = (w: World, owner: number, kind: number): boolean => kindUnlocked(w.research.get(owner)?.done ?? [], kind);

export function researchWhy(w: World, owner: number, tech: number): string | null {
  const t = TECHS[tech]; if (!t) return 'No such technology.';
  const r = w.research.get(owner);
  if (r?.done.includes(tech)) return 'Already researched.';
  if (r && r.cur >= 0) return 'Another project is under way: one at a time.';
  if (t.req !== undefined && !r?.done.includes(t.req)) return `Needs ${(TECHS[t.req] as Tech).name} first.`;
  return null;
}
export function startResearch(w: World, owner: number, tech: number): void {
  const r = w.research.get(owner) ?? { done: [], cur: -1, got: 0 };
  r.cur = tech; r.got = 0; w.research.set(owner, r);
}
/** Points per game hour a nation earns now: working core cities and labs, nothing at places under occupation or still Unsettled. */
export function researchRate(w: World, owner: number): number {
  const nav = w.nav; if (!nav) return 0;
  let rp = 0;
  for (const [node, p] of w.places) {
    if (p.owner !== owner || p.occ > 0) continue;
    // 6.7: a core city or lab still Unsettled adds nothing until it is Secured
    if (p.un !== undefined) continue;
    if (placeTier(nav, node) === CORE) rp += CORE_RP;
    rp += LAB_RP * (p.b?.[LAB] ?? 0) + UNI_RP * (p.cap === owner + 1 ? (p.b?.[17] ?? 0) : 0);
  }
  return rp;
}
/** Every game hour: the current project gains the nation's points; a finished one is added to `done`. Nations that are broke earn nothing. */
export function researchTick(w: World): void {
  if (w.tick % HOUR !== 0 || w.tick === 0) return;
  for (const [owner, r] of [...w.research].sort((a, b) => a[0] - b[0])) {
    if (r.cur < 0 || (w.broke.get(owner) ?? 0) > 0) continue;
    r.got += researchRate(w, owner);
    const t = TECHS[r.cur] as Tech;
    if (r.got >= t.cost) { postFeed(w, F_RESEARCHED, owner, -1, r.cur); r.done.push(r.cur); r.cur = -1; r.got = 0; }
  }
}
