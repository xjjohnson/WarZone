// Divisions (6.5, Justin 2026-12-02): every unit belongs to a division from the moment it exists. A division is an
// administrative tag for giving one order to a whole group; it never moves units together by itself. Assignment is
// automatic by arm (a new division starts when the last one holds DIV_MAX units); you can rename a division and move
// units between divisions at any time, anywhere, for free.
import { KINDS } from './nav.js';
import { topOf, ordinal } from './formations.js';
import { applyUnit } from './policy.js';
import type { World } from './world.js';

export interface Division { id: number; owner: number; /** Arm group (index into DIV_ARMS). */ arm: number; ord: number; name: string }
/** Arm groups by the sim's unit category, and the name each gives its divisions. */
export const DIV_ARMS = ['Support', 'Armoured', 'Infantry', 'Reconnaissance', 'Aviation', 'Air defence', 'Fleet', 'Missile'] as const;
const CAT_ARM: Record<string, number> = { logistics: 0, armour: 1, infantry: 2, recon: 3, air: 4, defence: 5, naval: 6, missile: 7 };
export const DIV_MAX = 15, DIV_NAME_MAX = 32;
export const armOfKind = (kind: number): number => CAT_ARM[(KINDS[kind] as { cat: string } | undefined)?.cat ?? 'logistics'] ?? 0;
export const divName = (d: Division): string => d.name || `${ordinal(d.ord)} ${DIV_ARMS[d.arm]} Division`;
const clean = (s: string): string => s.replace(/[^\p{L}\p{N} ,.'#-]/gu, '').trim().slice(0, DIV_NAME_MAX);

/** Give every unit that has no division one (run every 10 ticks; stable unit order, so replays agree). */
export function divTick(w: World): void {
  const counts = new Map<number, number>(); for (const d of w.divOf.values()) counts.set(d, (counts.get(d) ?? 0) + 1);
  for (let u = 0; u < w.count; u++) {
    if ((w.str[u] as number) <= 0 || w.divOf.has(u)) continue;
    const owner = w.owner[u] as number, arm = armOfKind(w.kind[u] as number);
    let pick: Division | undefined, top = 0;
    for (const d of [...w.divs.values()].sort((a, b) => a.id - b.id)) { if (d.owner === owner && d.arm === arm) { top = Math.max(top, d.ord); if (!pick && (counts.get(d.id) ?? 0) < DIV_MAX) pick = d; } }
    if (!pick) { pick = { id: w.divNext++, owner, arm, ord: top + 1, name: '' }; w.divs.set(pick.id, pick); }
    w.divOf.set(u, pick.id); counts.set(pick.id, (counts.get(pick.id) ?? 0) + 1);
    if (w.policy.size) applyUnit(w, u);
  }
  for (const u of [...w.divOf.keys()]) if (u >= w.count || (w.str[u] as number) <= 0) w.divOf.delete(u);
}

export function renameDivision(w: World, owner: number, id: number, name: string): void { const d = w.divs.get(id); if (d && d.owner === owner) d.name = clean(name); }

/**
 * Move units to a division. A unit inside a company or battalion moves with its whole top formation (the sheet says so);
 * take it out first to move it alone. Returns why not, or null. Instant, free, any time.
 */
export function moveToDivision(w: World, owner: number, units: number[], to: number): string | null {
  const d = w.divs.get(to); if (!d || d.owner !== owner) return 'Pick one of your divisions.';
  const all = new Set<number>();
  for (const u of units) {
    if (!(u >= 0 && u < w.count) || w.owner[u] !== owner || (w.str[u] as number) <= 0) return 'Pick only your own units.';
    for (const m of topOf(w, u)?.units ?? [u]) all.add(m);
  }
  for (const u of [...all].sort((a, b) => a - b)) { w.divOf.set(u, to); if (w.policy.size) applyUnit(w, u); }
  return null;
}
/** Units of a division, in unit order. */
export const divisionUnits = (w: World, id: number): number[] => { const out: number[] = []; for (const [u, d] of [...w.divOf].sort((a, b) => a[0] - b[0])) if (d === id && u < w.count && (w.str[u] as number) > 0) out.push(u); return out; };
