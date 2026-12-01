// What a unit looks like in each zoom band of the battle view (design 16.4 and open question 22).

export type Band = 'symbols' | 'counters' | 'figures';
/** Zoom bands by screen pixels per metre: below 0.07 small map symbols, below 0.32 counters with echelon marks, above that individual figures. */
export const BAND_COUNTERS = 0.07, BAND_FIGURES = 0.32;
export const bandOf = (pxPerM: number): Band => (pxPerM < BAND_COUNTERS ? 'symbols' : pxPerM < BAND_FIGURES ? 'counters' : 'figures');

/** Echelon of each sim unit kind (by KINDS index) and its NATO-style mark drawn above the counter. */
export const ECHELON: Record<number, { name: string; mark: string }> = {
  0: { name: 'Section', mark: '••' }, 1: { name: 'Company', mark: 'I' }, 2: { name: 'Platoon', mark: '•••' }, 3: { name: 'Platoon', mark: '•••' },
  4: { name: 'Company', mark: 'I' }, 5: { name: 'Section', mark: '••' }, 9: { name: 'Battery', mark: 'I' }, 14: { name: 'Section', mark: '••' },
};

type Draw = (c: CanvasRenderingContext2D, size: number, fill: string, ink: string) => void;
/** Drawn facing up (north) at the origin; the caller rotates to the heading. */
const tank: Draw = (c, s, f, k) => {
  c.fillStyle = k; c.fillRect(-s * 0.36, -s * 0.5, s * 0.72, s); // tracks
  c.fillStyle = f; c.fillRect(-s * 0.26, -s * 0.44, s * 0.52, s * 0.88);
  c.fillStyle = k; c.beginPath(); c.arc(0, s * 0.05, s * 0.2, 0, Math.PI * 2); c.fill();
  c.fillRect(-s * 0.04, -s * 0.78, s * 0.08, s * 0.7); // gun
};
const soldier: Draw = (c, s, f, k) => {
  c.fillStyle = k; c.beginPath(); c.arc(0, 0, s * 0.42, 0, Math.PI * 2); c.fill();
  c.fillStyle = f; c.beginPath(); c.arc(0, 0, s * 0.3, 0, Math.PI * 2); c.fill();
  c.fillStyle = k; c.fillRect(s * 0.12, -s * 0.75, s * 0.1, s * 0.55); // rifle
};
const truck: Draw = (c, s, f, k) => {
  c.fillStyle = k; c.fillRect(-s * 0.3, -s * 0.5, s * 0.6, s);
  c.fillStyle = f; c.fillRect(-s * 0.24, -s * 0.2, s * 0.48, s * 0.66);
  c.fillStyle = '#d8e4ee'; c.fillRect(-s * 0.2, -s * 0.44, s * 0.4, s * 0.16);
};
const scout: Draw = (c, s, f, k) => {
  c.fillStyle = k; c.beginPath(); c.roundRect(-s * 0.3, -s * 0.5, s * 0.6, s, s * 0.15); c.fill();
  c.fillStyle = f; c.beginPath(); c.roundRect(-s * 0.22, -s * 0.4, s * 0.44, s * 0.8, s * 0.1); c.fill();
  c.strokeStyle = k; c.lineWidth = Math.max(1, s * 0.06); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -s * 0.75); c.stroke(); // mast
};

/** Figures per unit: how many, real length in metres, smallest size on screen, spacing in metres, drawing. */
export const FIGURES: Record<number, { n: number; len: number; minPx: number; gap: number; draw: Draw }> = {
  0: { n: 6, len: 9, minPx: 11, gap: 45, draw: truck }, 1: { n: 10, len: 10, minPx: 13, gap: 60, draw: tank }, 2: { n: 9, len: 2, minPx: 8, gap: 25, draw: soldier },
  3: { n: 4, len: 7, minPx: 12, gap: 50, draw: scout }, 4: { n: 10, len: 10, minPx: 13, gap: 60, draw: tank }, 5: { n: 6, len: 9, minPx: 11, gap: 45, draw: truck },
};

/** Figures still standing for a strength of 0 to 100 (rounded up, so a unit with any strength shows at least one). */
export const figureCount = (n: number, str: number): number => (str <= 0 ? 0 : Math.min(n, Math.ceil((str / 100) * n - 1e-9)));

/** Offsets in metres for n figures in a wedge of rows behind the leader, rotated to heading hd (radians, 0 = east). */
export function formation(n: number, gap: number, hd: number): [number, number][] {
  const out: [number, number][] = [];
  let row = 0;
  while (out.length < n) {
    const inRow = Math.min(row + 1, 4, n - out.length);
    for (let k = 0; k < inRow; k++) {
      const across = (k - (inRow - 1) / 2) * gap, back = -row * gap * 0.9; // forward is +along the heading
      out.push([Math.cos(hd) * back - Math.sin(hd) * across, Math.sin(hd) * back + Math.cos(hd) * across]);
    }
    row++;
  }
  // centre the wedge on the unit's position
  const mx = out.reduce((a, p) => a + p[0], 0) / n, my = out.reduce((a, p) => a + p[1], 0) / n;
  return out.map(([x, y]) => [x - mx, y - my]);
}
