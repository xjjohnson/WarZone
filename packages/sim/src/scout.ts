// Scouting enemy places (Justin, 2026-12-03): what a place has built is not free information. You learn it with the
// same sensor rules as contacts: an observer (a unit with eyes, a recon unit or drone, a held place's eyes, a radar post)
// sees a place as detected, classified or identified by how close it is against its range, and an agent working in the
// place knows everything. Only an identified place gives its structure list; a classified one gives only how much is built.
import { CLASSIFIED, IDENTIFIED, RES_EYES, RES_RADAR, SURFACE_SHARE_UNIT, levelAt, resolutionOf, scaleRes } from './sense.js';
import { sightOf, RADAR } from './comms.js';
import { eyesOf } from './vision.js';
import { fxOf } from './research.js';
import type { World } from './world.js';

/** One enemy place the viewer has scouted this sweep: how well (2 classified, 3 identified), who holds it, how many structure levels it has built and, when identified, the level of each structure kind. */
export interface Scouted { node: number; level: number; owner: number; total: number; levels: number[] }

/** Places of other nations that the viewer's observers and agents make out right now, in node order. */
export function scoutView(w: World, viewer: number): Scouted[] {
  const nav = w.nav; if (!nav) return [];
  // observers: [x, y, range, resolution] from units, held places and radar posts
  const obs: { x: number; y: number; r: number; cls: number; id: number }[] = [];
  for (let i = 0; i < w.count; i++) {
    if (w.owner[i] !== viewer || (w.str[i] as number) <= 0 || (w.carrier[i] as number) >= 0) continue;
    const k = w.kind[i] as number, r = sightOf(w, i); if (r <= 0) continue;
    const res = scaleRes(resolutionOf(k), RADAR.has(k) ? fxOf(w, viewer, 'resolve') : 1);
    // a ground radar reaches the surface at a third of its range; every other kind looks at the ground at full sight
    obs.push({ x: w.x[i] as number, y: w.y[i] as number, r: RADAR.has(k) ? r * SURFACE_SHARE_UNIT : r, cls: res.cls, id: res.id });
  }
  for (const e of eyesOf(w)) {
    if (e.owner !== viewer) continue;
    if (e.bubble > 0) obs.push({ x: e.x, y: e.y, r: e.bubble, cls: RES_EYES.cls, id: RES_EYES.id });
    if (e.radar > 0) { const rr = RES_RADAR[Math.max(1, e.rl)] as { cls: number; id: number }; obs.push({ x: e.x, y: e.y, r: e.radar * 0.35, cls: rr.cls, id: rr.id }); }
  }
  const agents = new Set(w.agents.filter((a) => a.owner === viewer).map((a) => a.node));
  const out: Scouted[] = [];
  for (const [node, p] of [...w.places].sort((a, b) => a[0] - b[0])) {
    if (p.owner === viewer || p.owner < 0) continue;
    const px = nav.nodeX[node] as number, py = nav.nodeY[node] as number;
    let level = agents.has(node) ? IDENTIFIED : 0;
    for (const o of obs) {
      if (level >= IDENTIFIED) break;
      const d = Math.hypot(px - o.x, py - o.y); if (d > o.cls * o.r) continue;
      level = Math.max(level, levelAt(d, o.r, { cls: o.cls, id: o.id }));
    }
    if (level < CLASSIFIED) continue;
    const levels = Array.from({ length: 22 }, (_, k) => p.b?.[k] ?? 0), total = levels.reduce((a, b) => a + b, 0);
    out.push({ node, level, owner: p.owner, total, levels: level >= IDENTIFIED ? levels : [] });
  }
  return out;
}
