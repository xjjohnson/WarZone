// Structures at a glance (Justin, 2026-12-03): a small row of chips under each of your places on the world map.
// The chip data is pure so it can be tested; the drawing helper takes a 2D context and screen coordinates.
import { STRUCTURES, buildHours, COMMAND, type Industry } from '@frontline/sim';

/** One chip per structure kind the place has: the glyph, how many levels or instances, and its family colour. */
export interface Chip { s: number; ch: string; n: number; col: string }
/** What is being built, as a progress ring (0 to 1) beside the chips, plus how many more jobs wait. */
export interface Digging { s: number; ch: string; frac: number; more: number }

const PROD = '#3a9d5d', DEF = '#c0453a', SENSE = '#2f7fc1', ECON = '#c99a1f', NAT = '#8a5bc4';
/** Glyph and family per structure index (same order as `STRUCTURES`). Production first so the key chips survive when the row is cut short. */
const LOOK: [string, string][] = [
  ['B', PROD], ['M', PROD], ['A', PROD], ['S', PROD], ['W', PROD], // barracks, motor pool, air base, shipyard, missile works
  ['F', ECON], ['$', ECON], ['L', SENSE], ['C', ECON], // factory, finance, research lab, command post (never drawn: its level is on the nameplate)
  ['T', DEF], ['K', DEF], ['Y', DEF], ['R', SENSE], ['D', ECON], ['J', PROD], ['Q', ECON], // tower, bunker, anti-air, radar, depot, recruiting, reconstruction
  ['H', NAT], ['U', NAT], ['E', NAT], ['I', NAT], ['X', NAT], ['O', ECON], // strategic command, university, embassy, intel agency, silo, oil well
];
/** Drawing order: units first, then defence and sensors, then economy and national. */
const ORDER = [0, 1, 2, 3, 4, 11, 12, 9, 10, 5, 7, 13, 14, 15, 6, 21, 16, 17, 18, 19, 20];

/** The chips for a place: its built structures in drawing order (the command post is left out), no empty ones. */
export function chipsOf(ind: Pick<Industry, 'levels'>): Chip[] {
  const out: Chip[] = [];
  for (const s of ORDER) {
    if (s === COMMAND) continue;
    const n = ind.levels[s] ?? 0;
    if (n > 0) { const [ch, col] = LOOK[s] as [string, string]; out.push({ s, ch, n, col }); }
  }
  return out;
}
/** The build under way: how far along it is (from the hours left against the full time of that level) and how many jobs wait behind it. */
export function diggingOf(ind: Pick<Industry, 'levels' | 'building' | 'waiting'>): Digging | null {
  if (!ind.building) return null;
  const [s, left] = ind.building, have = ind.levels[s] ?? 0, total = buildHours(s, have + 1) || 1;
  return { s, ch: (LOOK[s] as [string, string] | undefined)?.[0] ?? '?', frac: Math.max(0, Math.min(1, 1 - left / total)), more: ind.waiting.length };
}
/** How the row looks at a zoom: `none` when zoomed far out, `count` (one pill), `few` (up to 4 chips and a +n), or `all`. */
export type Mode = 'none' | 'count' | 'few' | 'all';
export function modeAt(z: number): Mode { return z < 0.9 ? 'none' : z < 1.6 ? 'count' : z < 3 ? 'few' : 'all'; }
/** Things to say about a place in words (tooltips and tests): "Barracks 2, Radar post 1; building Motor pool". */
export function summary(ind: Pick<Industry, 'levels' | 'building' | 'waiting'>): string {
  const have = chipsOf(ind).map((c) => `${(STRUCTURES[c.s] as { name: string }).name} ${c.n}`), d = diggingOf(ind);
  return (have.join(', ') || 'Nothing built') + (d ? `; building ${(STRUCTURES[d.s] as { name: string }).name}` : '');
}

const CW = 13, GAP = 2, PERROW = 6;
function chip(c: CanvasRenderingContext2D, x: number, y: number, ch: string, col: string, n: number, dark: boolean): void {
  c.beginPath(); c.roundRect(x, y, CW, CW, 3); c.fillStyle = col; c.fill(); c.lineWidth = 1; c.strokeStyle = dark ? '#000a' : '#fffc'; c.stroke();
  c.fillStyle = '#fff'; c.font = '700 9px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, x + CW / 2, y + CW / 2 + 0.5);
  if (n > 1) { c.font = '700 8px ui-monospace, monospace'; c.fillStyle = '#fff'; c.strokeStyle = '#000c'; c.lineWidth = 2.5; c.textAlign = 'right'; c.strokeText(String(n), x + CW + 2, y + CW - 1); c.fillText(String(n), x + CW + 2, y + CW - 1); c.textAlign = 'center'; }
}
/** The row under a place at (x, y). Returns the pixel box it covered ([left, top, right, bottom]) so labels can keep clear, or null when it drew nothing. */
export function drawStructs(c: CanvasRenderingContext2D, x: number, y: number, ind: Pick<Industry, 'levels' | 'building' | 'waiting'> | undefined, mode: Mode, dark: boolean): [number, number, number, number] | null {
  if (mode === 'none') return null;
  const chips = ind ? chipsOf(ind) : [], dig = ind ? diggingOf(ind) : null;
  c.save();
  try {
    if (!chips.length && !dig) { // an empty plot: a faint dashed square, only once zoomed in a little
      if (mode === 'count') return null;
      c.setLineDash([2.5, 2.5]); c.strokeStyle = dark ? '#ffffff88' : '#00000077'; c.lineWidth = 1.2; c.strokeRect(x - 6, y + 9, 12, 12); return [x - 7, y + 8, x + 7, y + 22];
    }
    if (mode === 'count') { // one pill: the number of structures and a ring when something is being built
      const total = chips.reduce((a, k) => a + k.n, 0), t = String(total);
      c.font = '700 10px ui-monospace, monospace'; const w = Math.max(18, c.measureText(t).width + 10), y0 = y + 8;
      c.beginPath(); c.roundRect(x - w / 2, y0, w, 14, 7); c.fillStyle = dark ? '#101820ee' : '#fffffff0'; c.fill(); c.strokeStyle = PROD; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = dark ? '#fff' : '#12202e'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y0 + 7.5);
      if (dig) { ring(c, x + w / 2 + 6, y0 + 7, 5, dig.frac); }
      return [x - w / 2, y0, x + w / 2 + (dig ? 12 : 0), y0 + 14];
    }
    const shown = mode === 'few' ? chips.slice(0, 4) : chips, extra = chips.length - shown.length, cells = shown.length + (extra > 0 ? 1 : 0) + (dig ? 1 : 0);
    const cols = Math.min(PERROW, cells), rows = Math.ceil(cells / PERROW), w = cols * (CW + GAP) - GAP, x0 = x - w / 2, y0 = y + 9;
    let k = 0;
    const at = (): [number, number] => { const r = Math.floor(k / PERROW), n = Math.min(PERROW, cells - r * PERROW); const cx = x - (n * (CW + GAP) - GAP) / 2 + (k % PERROW) * (CW + GAP); k++; return [cx, y0 + r * (CW + GAP + 1)]; };
    for (const ch of shown) { const [cx, cy] = at(); chip(c, cx, cy, ch.ch, ch.col, ch.n, dark); }
    if (extra > 0) { const [cx, cy] = at(); c.beginPath(); c.roundRect(cx, cy, CW, CW, 3); c.fillStyle = dark ? '#2b3644' : '#dde3ea'; c.fill(); c.fillStyle = dark ? '#fff' : '#12202e'; c.font = '700 8px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`+${extra}`, cx + CW / 2, cy + CW / 2 + 0.5); }
    if (dig) { // the build under way: a progress ring around its glyph, and +n when more jobs wait
      const [cx, cy] = at(), mx = cx + CW / 2, my = cy + CW / 2;
      c.beginPath(); c.arc(mx, my, CW / 2 + 1, 0, 7); c.fillStyle = dark ? '#101820ee' : '#fffffff0'; c.fill();
      ring(c, mx, my, CW / 2 + 1, dig.frac);
      c.fillStyle = dark ? '#fff' : '#12202e'; c.font = '700 8px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(dig.ch, mx, my + 0.5);
      if (dig.more > 0) { c.font = '700 8px ui-monospace, monospace'; c.fillStyle = '#ffd24a'; c.strokeStyle = '#000c'; c.lineWidth = 2.5; c.textAlign = 'left'; c.strokeText(`+${dig.more}`, mx + 7, my - 5); c.fillText(`+${dig.more}`, mx + 7, my - 5); }
    }
    return [x0 - 2, y0, x0 + w + 4, y0 + rows * (CW + GAP + 1)];
  } finally { c.restore(); }
}
function ring(c: CanvasRenderingContext2D, x: number, y: number, r: number, frac: number): void {
  c.lineWidth = 2.4; c.strokeStyle = '#8886'; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
  c.strokeStyle = '#ffd24a'; c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * Math.max(0.04, frac)); c.stroke();
}

/** What you have scouted of an enemy place. `now` is false when it is a memory (the sensor has moved on); `age` is game seconds since it was seen. */
export interface Seen { level: number; levels: number[]; total: number; seen: number }
/** A scouted enemy place: identified shows its chips (dimmed and dashed-edged when only remembered); classified shows a "?" pill with how much is built. */
export function drawSeen(c: CanvasRenderingContext2D, x: number, y: number, s: Seen, now: boolean, mode: Mode, dark: boolean): void {
  if (mode === 'none') return;
  c.save(); if (!now) c.globalAlpha = 0.55;
  if (s.level >= 3 && s.levels.length) { drawStructs(c, x, y, { levels: s.levels, building: null, waiting: [] }, mode === 'count' ? 'count' : mode, dark); }
  else {
    const t = s.total > 0 ? `?${s.total}` : '?'; c.font = '700 10px ui-monospace, monospace'; const w = Math.max(18, c.measureText(t).width + 10), y0 = y + 8;
    c.beginPath(); c.roundRect(x - w / 2, y0, w, 14, 7); c.fillStyle = dark ? '#101820ee' : '#fffffff0'; c.fill(); c.strokeStyle = '#c0453a'; c.lineWidth = 1.5; c.setLineDash([3, 2]); c.stroke(); c.setLineDash([]);
    c.fillStyle = dark ? '#fff' : '#12202e'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y0 + 7.5);
  }
  c.restore();
}
/** A line for a place card: what you know of an enemy place and how fresh it is. */
export function seenLine(s: Seen, nowSec: number, now: boolean): string {
  const age = Math.max(0, nowSec - s.seen), when = now ? 'in view now' : age < 5400 ? `seen ${Math.round(age / 60)} min ago` : age < 172800 ? `seen ${Math.round(age / 3600)} h ago` : `seen ${Math.round(age / 86400)} d ago`;
  if (s.level < 3 || !s.levels.length) return `Rough look (${when}): about ${s.total} levels built. Get a recon unit, drone or agent closer for the list.`;
  const ch = chipsOf({ levels: s.levels }).map((c) => `${(STRUCTURES[c.s] as { name: string }).name} ${c.n}`);
  return `${ch.length ? ch.join(', ') : 'Nothing built'} (${when}).`;
}
