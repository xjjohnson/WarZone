/** The test tool (Place units, in the ⋯ menu): pure helpers for the sheet in `main.ts`. Test builds only; it changes no game rules. */
import { KINDS } from '@frontline/sim';

export interface Arm { id: string; name: string; kinds: number[] }
/** Unit kinds by arm, so a tester finds a unit in two taps. Kind 42 (one past the table) is the depot. */
export const DEPOT_KIND = KINDS.length;
export const ARMS: Arm[] = [
  { id: 'inf', name: 'Infantry', kinds: [2, 17, 22, 23, 25] },
  { id: 'arm', name: 'Armour', kinds: [1, 33, 34, 24, 35, 36, 4] },
  { id: 'air', name: 'Air', kinds: [7, 31, 32, 8, 30, 6, 16, 28, 13] },
  { id: 'nav', name: 'Naval', kinds: [10, 37, 38, 11, 39, 12] },
  { id: 'def', name: 'Defence', kinds: [9, 26, 40, 41] },
  { id: 'sen', name: 'Sensors', kinds: [3, 14, 27, 15, 29, 18, 21] },
  { id: 'sup', name: 'Support', kinds: [0, 5, 19, 20, DEPOT_KIND] },
];
export const unitName = (k: number): string => (k === DEPOT_KIND ? 'Depot' : KINDS[k]?.name ?? `Unit ${k}`);
export const armOf = (k: number): Arm => ARMS.find((a) => a.kinds.includes(k)) ?? (ARMS[0] as Arm);
export const COUNTS = [1, 5, 10] as const;
/** Units matching a search (any arm), or the chosen arm's units when the search is empty. */
export function unitsFor(arm: string, query: string): number[] {
  const q = query.trim().toLowerCase();
  if (!q) return (ARMS.find((a) => a.id === arm) ?? (ARMS[0] as Arm)).kinds;
  return ARMS.flatMap((a) => a.kinds).filter((k) => unitName(k).toLowerCase().includes(q) || (ARMS.find((a) => a.kinds.includes(k))?.name ?? '').toLowerCase().includes(q));
}
/** Air, ships and missiles appear at any point; everything else needs a road junction or a place. */
export const SKIP = [{ label: '+1 hour', ticks: 600 }, { label: '+6 hours', ticks: 3600 }, { label: '+1 day', ticks: 14400 }] as const;
/** The worker takes at most 2000 ticks per advance message. */
export function skipChunks(ticks: number): number[] { const out: number[] = []; for (let t = ticks; t > 0; t -= 2000) out.push(Math.min(2000, t)); return out; }

/** One batch of units in a scenario. `where` A is the anchor place, B a second junction 1.5 to 3.5 km away (for contact), `out` an offset (dx, dy metres) from A for aircraft and ships. */
export interface Spec { owner: 0 | 1; kind: number; n: number; where: 'A' | 'B' | 'out'; dx?: number; dy?: number; order?: 'raid' | 'toA' | 'scout' }
export interface Preset { id: string; name: string; note: string; anchor: 'place' | 'port'; reveal: boolean; specs: Spec[] }
const S = (owner: 0 | 1, kind: number, n: number, where: Spec['where'], extra: Partial<Spec> = {}): Spec => ({ owner, kind, n, where, ...extra });
export const PRESETS: Preset[] = [
  { id: 'battle', name: 'Battle at nearest town', anchor: 'place', reveal: true, note: 'Two small armies meet 2 to 3 km apart in the middle of the map. A round lands every 15 game minutes: watch the health bars at 60:1.',
    specs: [S(0, 1, 3, 'A'), S(0, 2, 2, 'A'), S(1, 1, 3, 'B'), S(1, 2, 2, 'B')] },
  { id: 'siege', name: 'Siege a city', anchor: 'place', reveal: true, note: 'You hold the town with a small garrison. Six enemy units drive in from 6 km out. Check the place card for integrity and assault.',
    specs: [S(0, 2, 2, 'A'), S(0, 1, 1, 'A'), S(1, 1, 4, 'out', { dx: 6000, dy: 0, order: 'toA' }), S(1, 2, 2, 'out', { dx: 6000, dy: 500, order: 'toA' })] },
  { id: 'fleet', name: 'Fleet off the coast', anchor: 'port', reveal: true, note: 'Your fleet leaves the nearest port. An enemy submarine and two corvettes sit 5 km off. Ships fight within 12 km.',
    specs: [S(0, 11, 1, 'A'), S(0, 38, 1, 'A', { dx: 800 }), S(0, 10, 1, 'A', { dx: -800 }), S(1, 12, 1, 'out', { dx: 5000, dy: 0 }), S(1, 37, 2, 'out', { dx: 5000, dy: 1500 })] },
  { id: 'air', name: 'Air raid', anchor: 'place', reveal: true, note: 'A SAM battery, radar and a fighter defend the town. Three enemy bombers and a fighter fly in from 80 km. Look at the air war and the radar contacts.',
    specs: [S(0, 9, 1, 'A'), S(0, 14, 1, 'A', { dx: 300 }), S(0, 7, 1, 'out', { dx: 0, dy: 1500 }), S(1, 8, 3, 'out', { dx: 80000, dy: 0, order: 'raid' }), S(1, 31, 1, 'out', { dx: 80000, dy: 3000, order: 'raid' })] },
  { id: 'recon', name: 'Recon sweep', anchor: 'place', reveal: false, note: 'Two recon vehicles and a drone start at the town. Dark ground hides an armoured column and a decoy 3 km off. Reveal all is left off so fog works.',
    specs: [S(0, 3, 2, 'A', { order: 'scout' }), S(0, 28, 1, 'out', { dx: 0, dy: 800 }), S(1, 1, 1, 'B'), S(1, 4, 1, 'B')] },
  { id: 'army', name: 'Big army (55 units)', anchor: 'place', reveal: false, note: 'Forty foot patrols, ten armoured columns and five trucks at one place, ungrouped. Use it to test Group, Form battalion and Tidy up.',
    specs: [S(0, 2, 40, 'A'), S(0, 1, 10, 'A'), S(0, 0, 5, 'A')] },
];

export interface Placed { owner: number; kind: number; n: number; depot?: boolean }
/** The ledger of batches placed with the tool, newest last, so Undo last and Clear all know what to take back. Depots cannot be taken back. */
export function undoable(ledger: Placed[]): Placed[] { return ledger.filter((p) => !p.depot); }
export function placeSummary(side: 0 | 1, kind: number, n: number): string { return `${n} × ${unitName(kind)} for ${side ? 'the enemy' : 'you'}`; }
export interface Step { owner: 0 | 1; kind: number; n: number; node: number; x: number; y: number; order?: Spec['order']; point: boolean; out: boolean }
/** Turns a scenario into placements: `a` and `b` are the anchor place and the contact junction (both with node and metre position). */
export function expand(p: Preset, a: { node: number; x: number; y: number }, b: { node: number; x: number; y: number }): Step[] {
  return p.specs.map((s) => {
    const base = s.where === 'B' ? b : a, cat = KINDS[s.kind]?.cat;
    return { owner: s.owner, kind: s.kind, n: s.n, node: base.node, x: base.x + (s.dx ?? 0), y: base.y + (s.dy ?? 0), order: s.order, point: cat === 'air' || cat === 'naval' || cat === 'missile', out: s.where === 'out' };
  });
}
