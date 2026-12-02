// World-map presentation (design chunk 4B.5): march paths with arrival times, place nameplates, hexagonal army banners and close-zoom figures.
// The drawing helpers take a 2D context and screen coordinates; the geometry helpers are pure so they can be tested.
import type { Graph } from '@frontline/data';
import { COMMAND, STRUCTURES, type Industry, type Snapshot } from '@frontline/sim';
import { FIGURES, figureCount, formation } from '../battle/units';

/** Walk the route a unit still has ahead, as world points from its position to its goal (empty when it is not moving). */
export function marchPoints(g: Graph, s: Snapshot, i: number): [number, number][] {
  const out: [number, number][] = [[s.pos[i * 2] as number, s.pos[i * 2 + 1] as number]];
  const a = s.rtOff[i] as number, b = s.rtOff[i + 1] as number;
  if (b > a) {
    for (let k = a; k < b; k++) {
      const e = s.rtEdges[k] as number, from = g.edgeShapeStart[e] as number, to = (g.edgeShapeStart[e + 1] as number) - 1;
      // which end does the unit leave by? for the first edge, the end it shares with the next edge (or the destination); later, the nearer end
      let forward: boolean;
      if (k === a) {
        const exit = b - a > 1 ? sharedNode(g, e, s.rtEdges[k + 1] as number) : (s.dest[i] as number);
        forward = exit < 0 ? true : g.edgeB[e] === exit;
      } else {
        const last = out[out.length - 1] as [number, number];
        forward = Math.hypot((g.shapeX[from] as number) - last[0], (g.shapeY[from] as number) - last[1]) <= Math.hypot((g.shapeX[to] as number) - last[0], (g.shapeY[to] as number) - last[1]);
      }
      // on the first edge the unit is part-way along: start at the end of the segment it is on, not at the edge's far end
      let seg = -1;
      if (k === a) {
        const ux = out[0]![0], uy = out[0]![1]; let bd = Infinity;
        for (let p = from; p < to; p++) {
          const ax = g.shapeX[p] as number, ay = g.shapeY[p] as number, vx = (g.shapeX[p + 1] as number) - ax, vy = (g.shapeY[p + 1] as number) - ay, L2 = vx * vx + vy * vy || 1;
          const t = Math.max(0, Math.min(1, ((ux - ax) * vx + (uy - ay) * vy) / L2)), d = Math.hypot(ux - (ax + vx * t), uy - (ay + vy * t));
          if (d < bd) { bd = d; seg = p; }
        }
      }
      if (forward) for (let p = seg >= 0 ? seg + 1 : from; p <= to; p++) out.push([g.shapeX[p] as number, g.shapeY[p] as number]);
      else for (let p = seg >= 0 ? seg : to; p >= from; p--) out.push([g.shapeX[p] as number, g.shapeY[p] as number]);
    }
  } else {
    const gx = s.goal[i * 2] as number, gy = s.goal[i * 2 + 1] as number;
    if (!Number.isNaN(gx)) out.push([gx, gy]);
  }
  return out.length > 1 ? out : [];
}
function sharedNode(g: Graph, e: number, f: number): number {
  for (const n of [g.edgeA[e] as number, g.edgeB[e] as number]) if (n === g.edgeA[f] || n === g.edgeB[f]) return n;
  return -1;
}

/** "12 min", "3 h 05 min" or "2 d 4 h": a march time in game seconds, shown at the destination. */
export function etaText(sec: number): string {
  const m = Math.round(sec / 60);
  if (m < 1) return '<1 min';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ${String(m % 60).padStart(2, '0')} min`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}

/** The level on a nameplate: the command post when there is one, else the highest structure level. */
export function placeLevel(ind: Industry | undefined): number {
  if (!ind) return 0;
  return ind.levels[COMMAND] || Math.max(0, ...ind.levels.filter((_, k) => !STRUCTURES[k]?.multi));
}

/** A nameplate: owner colour edge, name, level chip, a star on the national capital. Returns its width. */
export function drawPlate(c: CanvasRenderingContext2D, x: number, y: number, name: string, level: number, capital: boolean, col: string, dark: boolean): number {
  c.font = '600 12px "Barlow Semi Condensed", system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
  const tw = c.measureText(name).width, lv = level > 0 ? `Lv ${level}` : '', lw = lv ? c.measureText(lv).width + 8 : 0, star = capital ? 12 : 0, w = tw + lw + star + 14, h = 18, x0 = x - w / 2, y0 = y - h / 2;
  c.fillStyle = dark ? 'rgba(14,20,28,.88)' : 'rgba(255,255,255,.92)'; c.strokeStyle = col; c.lineWidth = 1.5;
  c.beginPath(); c.roundRect(x0, y0, w, h, 4); c.fill(); c.stroke();
  c.fillStyle = col; c.fillRect(x0, y0 + 2, 3.5, h - 4);
  let cx = x0 + 8;
  if (capital) { c.fillStyle = '#ffb81c'; c.fillText('★', cx, y); cx += star; }
  c.fillStyle = dark ? '#fff' : '#12202e'; c.fillText(name, cx, y); cx += tw + 5;
  if (lv) { c.fillStyle = col; c.beginPath(); c.roundRect(cx, y - 7, lw - 2, 14, 3); c.fill(); c.fillStyle = '#fff'; c.font = '700 10px system-ui, sans-serif'; c.fillText(lv, cx + 4, y + 0.5); }
  c.textAlign = 'center';
  return w;
}

const HEX = (c: CanvasRenderingContext2D, x: number, y: number, r: number): void => { c.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + (k * Math.PI) / 3; c[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); };
export interface BannerLook { col: string; edge: string; letter: string; str: number; fuel: number; broken: boolean; moving: boolean; known: boolean; ghost: boolean }
/** A hexagonal banner: owner colour, kind letter as the portrait, strength as a ring and fuel as three pips. Hostile contacts use the same shape in grey or their colour, dashed when only last known. */
export function drawBanner(c: CanvasRenderingContext2D, x: number, y: number, b: BannerLook, r = 11): void {
  c.save();
  HEX(c, x, y, r); c.fillStyle = b.col; c.fill();
  c.setLineDash(b.ghost ? [3, 3] : []); c.lineWidth = b.edge === '#fff' ? 2.2 : 3; c.strokeStyle = b.edge; c.stroke(); c.setLineDash([]);
  if (b.known && b.str < 99.5) { c.strokeStyle = b.str > 50 ? '#3ccf6e' : b.str > 25 ? '#f2b631' : '#ef4b3c'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r + 3.5, -Math.PI / 2, -Math.PI / 2 + (2 * Math.PI * b.str) / 100); c.stroke(); }
  c.fillStyle = '#fff'; c.font = '700 11px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(b.letter, x, y + 0.5);
  if (b.known) {
    const lit = b.fuel > 66 ? 3 : b.fuel > 33 ? 2 : b.fuel > 0 ? 1 : 0;
    for (let k = 0; k < 3; k++) { c.fillStyle = k < lit ? (lit === 1 ? '#ef4b3c' : '#ffd24a') : 'rgba(0,0,0,.45)'; c.fillRect(x - 7 + k * 5.2, y + r + 2, 4, 3); }
    if (b.broken) { c.strokeStyle = '#111'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 7, y - 7); c.lineTo(x + 7, y + 7); c.stroke(); }
  }
  c.restore();
}

/** NATO-style echelon marks above a banner: one bar for a company, two for a battalion, a cross for a brigade or more. */
export function drawEchelon(c: CanvasRenderingContext2D, x: number, y: number, ech: number, r = 11): void {
  c.save(); c.fillStyle = '#fff'; c.strokeStyle = '#000c'; c.lineWidth = 1;
  if (ech >= 3) { c.lineWidth = 3.4; c.strokeStyle = '#000c'; c.beginPath(); c.moveTo(x - 6, y - r - 9); c.lineTo(x + 6, y - r - 1); c.moveTo(x + 6, y - r - 9); c.lineTo(x - 6, y - r - 1); c.stroke(); c.lineWidth = 1.8; c.strokeStyle = '#fff'; c.stroke(); c.restore(); return; }
  for (let k = 0; k < ech; k++) { const bx = x + (k - (ech - 1) / 2) * 5 - 1.5; c.fillRect(bx, y - r - 8, 3, 6); c.strokeRect(bx, y - r - 8, 3, 6); }
  c.restore();
}
/** A small count chip on a banner's upper right: "55" platoons in a group, "+9" loose units in a stack. */
export function drawChip(c: CanvasRenderingContext2D, x: number, y: number, text: string, r = 11): void {
  c.save(); c.font = '700 10px ui-monospace, monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = c.measureText(text).width + 9, cx = x + r + 1, cy = y - r - 2;
  c.beginPath(); c.roundRect(cx - w / 2, cy - 7, w, 14, 7); c.fillStyle = '#101a15'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1; c.stroke();
  c.fillStyle = '#fff'; c.fillText(text, cx, cy + 0.5); c.restore();
}
/** How wide the figure wedge may be on screen: figures appear once the map is zoomed in this far. */
export const FIGURE_ZOOM = 20;
/** Figures that open from a banner when zoomed in close: the unit's own figure set (design 16.4), count by strength, in a wedge behind the heading. */
export function drawFigures(c: CanvasRenderingContext2D, x: number, y: number, kind: number, str: number, heading: number, fill: string, ink: string): number {
  const f = FIGURES[kind]; if (!f) return 0;
  const n = figureCount(f.n, str), size = 13, gap = 17;
  const at = formation(n, gap, heading);
  c.save(); c.globalAlpha = 0.95;
  for (const [dx, dy] of at) {
    // the wedge trails behind the banner so the banner stays on top and tappable
    c.save(); c.translate(x + dx - Math.cos(heading) * 30, y - dy + Math.sin(heading) * 30); c.rotate(Math.PI / 2 - heading); f.draw(c, size, fill, ink); c.restore();
  }
  c.restore();
  return n;
}

/** A place card's body: the way into the compound sits right under the name, so a long card never pushes it off the screen. */
export function placeCardBody(name: string, enter: string, table: string, notes: string): string {
  return `<h3>${name}</h3>${enter ? `<div class="pri">${enter}</div>` : ''}<table>${table}</table><span class="k">${notes}</span>`;
}
