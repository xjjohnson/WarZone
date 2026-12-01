// Places: ownership, integrity, capture, rebuild and revolt (design 3.2). Only places that have been given an owner
// are tracked. Fighting near a place wears its Integrity down, a hostile ground unit that holds it unopposed
// takes it, damaged places rebuild slowly, and a captured place with no garrison for a day rises back to its first owner.
import { fights, alive, broken } from './combat.js';
import type { World } from './world.js';

export interface Place { owner: number; first: number; integrity: number; occ: number; empty: number }

export const NEAR_M = 2500, FIGHT_M = 3000;
/** Hours a hostile unit must hold a place unopposed, scaled by population (small towns fall sooner). */
export const CAPTURE_TICKS = 1200; // 2 hours
export const REVOLT_TICKS = 14400; // 24 hours without a garrison
/** Integrity points lost per strength point lost by units fighting within FIGHT_M, and rebuild per tick (about 5 per game day). */
export const DAMAGE_PER_STR = 0.12, REBUILD_PER_TICK = 5 / 14400;
/** Fraction of integrity a captured place keeps as it changes hands (the rest burned). */
export const CAPTURE_LOSS = 0.15;

export function placeAt(w: World, node: number): Place | undefined { return w.places.get(node); }

/** Called by engage() every ENGAGE_EVERY ticks with the strength each unit lost this sweep. */
export function placesTick(w: World, lost: Float32Array, every: number): void {
  const nav = w.nav; if (!nav) return;
  for (const [node, p] of w.places) {
    const px = nav.nodeX[node] as number, py = nav.nodeY[node] as number;
    let fought = 0, mine = 0, hostile = 0;
    for (let i = 0; i < w.count; i++) {
      if (!alive(w, i) || !fights(w.kind[i] as number) || (w.carrier[i] as number) >= 0) continue;
      const d = Math.hypot((w.x[i] as number) - px, (w.y[i] as number) - py);
      if (d <= FIGHT_M) fought += lost[i] as number;
      if (d <= NEAR_M && !broken(w, i)) { if (w.owner[i] === p.owner) mine++; else hostile++; }
    }
    p.integrity = Math.max(0, p.integrity - fought * DAMAGE_PER_STR);
    if (hostile > 0 && mine === 0) {
      p.occ += every; p.empty = 0;
      if (p.occ >= CAPTURE_TICKS) {
        // the occupier is the owner of the first hostile unit in range, in unit order
        for (let i = 0; i < w.count; i++) if (alive(w, i) && fights(w.kind[i] as number) && (w.carrier[i] as number) < 0 && w.owner[i] !== p.owner && Math.hypot((w.x[i] as number) - px, (w.y[i] as number) - py) <= NEAR_M && !broken(w, i)) { p.owner = w.owner[i] as number; break; }
        p.integrity *= 1 - CAPTURE_LOSS; p.occ = 0; p.empty = 0;
      }
    } else {
      p.occ = 0;
      if (mine > 0) p.empty = 0;
      else if (p.owner !== p.first) { p.empty += every; if (p.empty >= REVOLT_TICKS) { p.owner = p.first; p.empty = 0; } }
    }
    if (fought === 0 && p.integrity < 100) p.integrity = Math.min(100, p.integrity + REBUILD_PER_TICK * every);
  }
}
