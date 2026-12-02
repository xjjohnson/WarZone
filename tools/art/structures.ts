// First real art for the compound scene (design 16.7, chunk 4B.6): original vector sprites for the 22 structures, drawn in code as
// isometric blocks with details (windows, doors, roofs, masts, dishes). Same tile geometry as the scene: a 64 x 32 diamond tile, the
// sprite anchored at the south corner of its footprint. Everything is a pure function of the structure index, so the pack is reproducible.
// Original work for this project; no outside art is used (see ledger.json).

export const TW = 64, TH = 32;
/** Footprint [w, h] in tiles per structure (same as the sim's FOOT). */
export const FOOT: [number, number][] = [
  [3, 2], [3, 3], [4, 3], [4, 3], [3, 3], [3, 2], [2, 2], [2, 2], [3, 3], [1, 1], [2, 1], [2, 2], [1, 1], [3, 2], [2, 2], [2, 2], [3, 3], [3, 3], [2, 2], [2, 2], [2, 2], [2, 2],
];
export const NAMES = ['Barracks', 'Motor pool', 'Air base', 'Shipyard', 'Missile works', 'Factory', 'Finance centre', 'Research lab', 'Command post', 'Guard tower', 'Bunker', 'Anti-air site', 'Radar post', 'Depot', 'Recruiting office', 'Reconstruction yard', 'Strategic command', 'National university', 'Embassy', 'Intelligence agency', 'Strategic silo', 'Oil well'];
/** Sprites are drawn at this multiple of the tile size so they stay sharp when the scene zooms in. */
export const RES = 2;
const ROOM = 46; // headroom above the roof for masts, chimneys and dishes

interface Look { c: string; h: number }
const LOOKS: Look[] = [
  { c: '#6f7d5a', h: 22 }, { c: '#7b7466', h: 26 }, { c: '#8a8f99', h: 24 }, { c: '#5f7f99', h: 22 }, { c: '#8f6a5a', h: 28 }, { c: '#9a8a55', h: 24 }, { c: '#4f8f78', h: 40 }, { c: '#6a74a8', h: 24 },
  { c: '#a05a50', h: 34 }, { c: '#80775f', h: 44 }, { c: '#6b6b63', h: 10 }, { c: '#4f7a5a', h: 8 }, { c: '#8c7a4f', h: 10 }, { c: '#6f8a5a', h: 8 }, { c: '#9a7a4a', h: 16 }, { c: '#a04a4a', h: 20 },
  { c: '#5a6fa8', h: 30 }, { c: '#5f9a9a', h: 32 }, { c: '#a8a07a', h: 22 }, { c: '#4a4a55', h: 26 }, { c: '#555a66', h: 4 }, { c: '#7a7a58', h: 4 },
];

type P = [number, number];
const f = (n: number): string => (Math.round(n * 100) / 100).toString();
const pts = (a: P[]): string => a.map((p) => `${f(p[0])},${f(p[1])}`).join(' ');
const hex = (c: string): [number, number, number] => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
/** Lighten (k > 0) or darken (k < 0) a colour. */
export function shade(c: string, k: number): string {
  const q = (v: number): number => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  const [r, g, b] = hex(c); return '#' + [q(r), q(g), q(b)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

export interface Sprite { svg: string; width: number; height: number; anchor: [number, number] }
/** Build the SVG sprite of structure s. */
export function sprite(s: number): Sprite {
  const [w, h] = FOOT[s] as [number, number], L = LOOKS[s] as Look, H = L.h;
  const sw = (w + h) * (TW / 2) + 8, sh = (w + h) * (TH / 2) + H + ROOM + 8;
  const ox = 4 + h * (TW / 2), oy = 4 + ROOM + H;
  const N: P = [ox, oy], E: P = [ox + w * (TW / 2), oy + w * (TH / 2)], S: P = [ox + (w - h) * (TW / 2), oy + (w + h) * (TH / 2)], W: P = [ox - h * (TW / 2), oy + h * (TH / 2)];
  const up = (p: P, d = H): P => [p[0], p[1] - d];
  const defs: string[] = [], out: string[] = [];
  const grad = (id: string, c1: string, c2: string): string => { defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`); return `url(#${id})`; };
  const poly = (a: P[], fill: string, stroke = 'none', sw2 = 1): void => { out.push(`<polygon points="${pts(a)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw2}" stroke-linejoin="round"/>`); };
  const line = (a: P, b: P, col: string, wd = 1.5): void => { out.push(`<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="${col}" stroke-width="${wd}" stroke-linecap="round"/>`); };
  const circ = (c: P, r: number, fill: string, stroke = 'none'): void => { out.push(`<circle cx="${f(c[0])}" cy="${f(c[1])}" r="${f(r)}" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`); };
  const ell = (c: P, rx: number, ry: number, fill: string, stroke = 'none'): void => { out.push(`<ellipse cx="${f(c[0])}" cy="${f(c[1])}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`); };
  const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  /** A point on the left face (W to S) at u along it and v up from the base (0 to 1 of the wall height). */
  const lf = (u: number, v: number): P => { const p = lerp(W, S, u); return [p[0], p[1] - H * v]; };
  const rf = (u: number, v: number): P => { const p = lerp(S, E, u); return [p[0], p[1] - H * v]; };
  const quad = (face: (u: number, v: number) => P, u0: number, v0: number, u1: number, v1: number): P[] => [face(u0, v0), face(u1, v0), face(u1, v1), face(u0, v1)];
  const roofAt = (u: number, v: number): P => { const a = lerp(up(W), up(N), u), b = lerp(up(S), up(E), u); return lerp(a, b, v); }; // u along W-N, v toward S-E
  const base = L.c, edge = shade(base, -0.62);

  // ground shadow
  poly([W, N, E, S].map((p) => [p[0] + 3, p[1] + 3] as P), 'rgba(0,0,0,0.18)');
  const wallL = grad(`l${s}`, shade(base, -0.18), shade(base, -0.42)), wallR = grad(`r${s}`, shade(base, -0.38), shade(base, -0.6));
  const windows = (face: (u: number, v: number) => P, cols: number, rows: number, col: string, v0 = 0.18, v1 = 0.82): void => {
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const uu = (c + 0.2) / cols, u2 = (c + 0.8) / cols, vv = v0 + ((r + 0.15) / rows) * (v1 - v0), v2 = v0 + ((r + 0.7) / rows) * (v1 - v0);
      poly(quad(face, 0.04 + uu * 0.92, vv, 0.04 + u2 * 0.92, v2), col);
    }
  };
  const mast = (at: P, hgt: number, col = '#2c2f36'): void => { line(at, [at[0], at[1] - hgt], col, 2); };
  const dish = (at: P, r: number, col: string): void => { ell([at[0], at[1]], r, r * 0.55, col, shade(col, -0.5)); line([at[0], at[1]], [at[0] + r * 0.5, at[1] - r * 0.7], shade(col, -0.5), 1.4); };
  const roofC = roofAt(0.5, 0.5);

  if (s === 10) { // bunker: low dome with a firing slit and sandbag rim
    poly([W, S, E, N], shade(base, -0.1), edge); ell(roofC, (w + h) * 13, (w + h) * 8, shade(base, 0.1), edge); poly(quad(rf, 0.2, 0.3, 0.8, 0.6), '#14161a'); out.push(`<path d="M${f(roofC[0] - 22)},${f(roofC[1] + 2)} q22,-18 44,0" fill="none" stroke="#a89a6a" stroke-width="3"/>`);
  } else if (s === 20) { // silo: pad with a round hatch and two door leaves
    poly([W, S, E, N], shade(base, -0.05), edge); poly([up(W), up(S), up(E), up(N)], shade(base, 0.15), edge);
    ell(roofC, 26, 14, '#2a2e36', '#101216'); ell([roofC[0] - 1, roofC[1] - 2], 22, 11, '#4a505c'); line([roofC[0], roofC[1] - 13], [roofC[0], roofC[1] + 9], '#101216', 2); circ([roofC[0] + 24, roofC[1] - 8], 3, '#ffb020');
  } else if (s === 21) { // oil well: pump jack on a pad
    poly([W, S, E, N], '#6e6a54', edge); const c = roofAt(0.5, 0.5);
    ell([c[0], c[1] + 6], 15, 8, '#3a3a34'); line([c[0], c[1] + 4], [c[0], c[1] - 22], '#c8b050', 4); line([c[0] - 18, c[1] - 14], [c[0] + 14, c[1] - 26], '#b8472f', 5); line([c[0] - 18, c[1] - 14], [c[0] - 20, c[1] - 4], '#b8472f', 3); circ([c[0] + 14, c[1] - 26], 5, '#e0a030', '#6a4a10');
    ell([c[0] + 18, c[1] + 4], 7, 4, '#b8472f');
  } else if (s === 9) { // guard tower: thin shaft, cab, searchlight
    const t0 = lerp(W, E, 0.5), t1 = lerp(N, S, 0.5), c: P = [(t0[0] + t1[0]) / 2, (t0[1] + t1[1]) / 2 + 6];
    poly([[c[0] - 10, c[1]], [c[0] + 10, c[1]], [c[0] + 7, c[1] - H + 12], [c[0] - 7, c[1] - H + 12]], wallL, edge);
    poly([[c[0] - 14, c[1] - H + 12], [c[0] + 14, c[1] - H + 12], [c[0] + 14, c[1] - H + 1], [c[0] - 14, c[1] - H + 1]], shade(base, -0.1), edge);
    poly([[c[0] - 11, c[1] - H + 10], [c[0] + 11, c[1] - H + 10], [c[0] + 11, c[1] - H + 4], [c[0] - 11, c[1] - H + 4]], '#cfe6ff'); poly([[c[0] - 17, c[1] - H + 1], [c[0] + 17, c[1] - H + 1], [c[0] + 12, c[1] - H - 7], [c[0] - 12, c[1] - H - 7]], shade(base, -0.3), edge);
    circ([c[0] + 15, c[1] - H + 4], 3, '#fff3a0'); mast([c[0], c[1] - H - 7], 14);
  } else {
    // generic block: left wall, right wall, roof
    poly([W, S, up(S), up(W)], wallL, edge); poly([S, E, up(E), up(S)], wallR, edge); poly([up(N), up(E), up(S), up(W)], shade(base, 0.1), edge);
    const glass = '#cfe3f2', dark = '#1d2026';
    switch (s) {
      case 0: windows(lf, 6, 2, glass); windows(rf, 4, 2, glass); poly(quad(rf, 0.42, 0, 0.58, 0.5), dark); line(up(W), up(N), '#d8d8cc', 2); mast(roofAt(0.15, 0.3), 24, '#ccc'); poly([roofAt(0.15, 0.3), [roofAt(0.15, 0.3)[0] + 14, roofAt(0.15, 0.3)[1] - 22], [roofAt(0.15, 0.3)[0], roofAt(0.15, 0.3)[1] - 18]].map((p, i) => (i === 0 ? [p[0], p[1] - 24] : p) as P), '#c0392b'); break;
      case 1: for (let k = 0; k < 3; k++) poly(quad(rf, 0.08 + k * 0.3, 0, 0.32 + k * 0.3, 0.7), '#3d4249', dark); windows(lf, 5, 1, glass, 0.6, 0.85); break;
      case 2: poly(quad(rf, 0.12, 0, 0.88, 0.85), '#34383f', dark); out.push(`<path d="M${f(rf(0.12, 0.85)[0])},${f(rf(0.12, 0.85)[1])} Q${f(rf(0.5, 1.25)[0])},${f(rf(0.5, 1.25)[1])} ${f(rf(0.88, 0.85)[0])},${f(rf(0.88, 0.85)[1])}" fill="${shade(base, -0.2)}" stroke="${edge}"/>`); line(roofAt(0.2, 0.5), roofAt(0.85, 0.5), '#fff', 3); break;
      case 3: windows(lf, 4, 1, glass, 0.55, 0.85); line(roofAt(0.1, 0.1), roofAt(0.1, 0.9), '#d4aa2b', 4); line(roofAt(0.1, 0.1), up(roofAt(0.1, 0.1), 0), '#d4aa2b', 1); mast(roofAt(0.1, 0.1), 34, '#d4aa2b'); line([roofAt(0.1, 0.1)[0], roofAt(0.1, 0.1)[1] - 34], [roofAt(0.1, 0.9)[0], roofAt(0.1, 0.9)[1] - 34], '#d4aa2b', 3); poly([[S[0] + 2, S[1] + 4], [E[0] + 8, E[1] + 6], [E[0] + 22, E[1] + 12], [S[0] + 14, S[1] + 12]], 'rgba(60,110,160,0.55)'); break;
      case 4: windows(rf, 3, 1, glass, 0.5, 0.8); for (let k = 0; k < 2; k++) { const c = roofAt(0.3 + k * 0.4, 0.4); poly([[c[0] - 5, c[1]], [c[0] + 5, c[1]], [c[0] + 4, c[1] - 24], [c[0] - 4, c[1] - 24]], '#b8b8b0', edge); ell([c[0], c[1] - 25], 4, 2, '#555'); out.push(`<circle cx="${f(c[0])}" cy="${f(c[1] - 32)}" r="3" fill="rgba(200,200,200,0.5)"/>`); } break;
      case 5: for (let k = 0; k < 4; k++) { const a = roofAt(0.1 + k * 0.22, 0.1), b = roofAt(0.1 + k * 0.22, 0.9), c = roofAt(0.2 + k * 0.22, 0.1), d = roofAt(0.2 + k * 0.22, 0.9); poly([a, b, [d[0], d[1] - 9], [c[0], c[1] - 9]], shade(base, 0.05), edge); poly([c, d, [d[0], d[1] - 9], [c[0], c[1] - 9]], '#bfe0f0'); } windows(lf, 6, 1, glass, 0.4, 0.7); break;
      case 6: windows(lf, 5, 5, '#8fc8e8', 0.08, 0.92); windows(rf, 5, 5, '#6aa8d0', 0.08, 0.92); poly(quad(rf, 0.4, 0, 0.6, 0.18), dark); mast(roofC, 16, '#ccc'); break;
      case 7: windows(lf, 3, 2, glass); windows(rf, 3, 2, glass); dish([roofC[0], roofC[1] - 6], 11, '#dfe6f2'); mast([roofC[0], roofC[1]], 6); break;
      case 8: windows(lf, 4, 1, '#9fd0ff', 0.55, 0.8); poly(quad(rf, 0.38, 0, 0.62, 0.5), dark); mast(roofC, 40, '#2c2f36'); line([roofC[0] - 7, roofC[1] - 30], [roofC[0] + 7, roofC[1] - 30], '#2c2f36', 2); poly([[roofC[0], roofC[1] - 40], [roofC[0] + 16, roofC[1] - 35], [roofC[0], roofC[1] - 30]], '#c0392b'); dish([roofC[0] + 12, roofC[1] + 4], 7, '#cfd6e2'); break;
      case 11: { const c = roofAt(0.5, 0.5); for (const dx of [-8, 8]) { poly([[c[0] + dx - 3, c[1]], [c[0] + dx + 3, c[1]], [c[0] + dx + 11, c[1] - 22], [c[0] + dx + 5, c[1] - 22]], '#3a3f46', edge); } ell([c[0], c[1] + 2], 14, 7, '#2f3a30'); break; }
      case 12: mast(roofC, 22, '#2c2f36'); dish([roofC[0], roofC[1] - 22], 9, '#e6ecf4'); break;
      case 13: for (let k = 0; k < 3; k++) for (let r = 0; r < 2; r++) { const c = roofAt(0.2 + k * 0.28, 0.25 + r * 0.45), col = ['#b8472f', '#3f6fa0', '#d4aa2b'][(k + r) % 3] as string; poly([[c[0] - 12, c[1]], [c[0], c[1] + 6], [c[0] + 12, c[1]], [c[0], c[1] - 6]], shade(col, 0.1), edge); poly([[c[0] - 12, c[1]], [c[0], c[1] + 6], [c[0], c[1] + 14], [c[0] - 12, c[1] + 8]], shade(col, -0.2)); poly([[c[0], c[1] + 6], [c[0] + 12, c[1]], [c[0] + 12, c[1] + 8], [c[0], c[1] + 14]], shade(col, -0.4)); } break;
      case 14: windows(lf, 3, 1, glass, 0.35, 0.8); poly(quad(rf, 0.3, 0, 0.55, 0.6), '#7a5a34'); poly(quad(lf, 0.25, 0.8, 0.75, 1.1), '#e8e0c0', edge); break;
      case 15: windows(lf, 3, 1, glass, 0.4, 0.8); { const c = roofAt(0.7, 0.3); line([c[0], c[1]], [c[0], c[1] - 34], '#d4aa2b', 4); line([c[0], c[1] - 34], [c[0] - 26, c[1] - 24], '#d4aa2b', 3); line([c[0] - 26, c[1] - 24], [c[0] - 26, c[1] - 8], '#222', 1.5); } break;
      case 16: windows(lf, 5, 3, glass, 0.12, 0.88); windows(rf, 5, 3, glass, 0.12, 0.88); dish(roofAt(0.3, 0.3), 9, '#e6ecf4'); dish(roofAt(0.7, 0.6), 9, '#e6ecf4'); mast(roofC, 30); break;
      case 17: windows(lf, 6, 3, glass, 0.12, 0.88); windows(rf, 6, 3, glass, 0.12, 0.88); poly(quad(rf, 0.42, 0, 0.58, 0.3), '#e8e8e0', edge); { const c = roofAt(0.5, 0.5); poly([[c[0] - 8, c[1]], [c[0] + 8, c[1]], [c[0] + 8, c[1] - 16], [c[0] - 8, c[1] - 16]], shade(base, 0.2), edge); poly([[c[0] - 10, c[1] - 16], [c[0] + 10, c[1] - 16], [c[0], c[1] - 26]], '#c0392b'); } break;
      case 18: windows(lf, 4, 2, glass); poly(quad(rf, 0.38, 0, 0.62, 0.55), '#40342a'); mast(roofAt(0.2, 0.2), 38, '#ccc'); poly([[roofAt(0.2, 0.2)[0], roofAt(0.2, 0.2)[1] - 38], [roofAt(0.2, 0.2)[0] + 18, roofAt(0.2, 0.2)[1] - 33], [roofAt(0.2, 0.2)[0], roofAt(0.2, 0.2)[1] - 27]], '#3a6ac0'); break;
      case 19: windows(lf, 4, 1, '#3a4250', 0.5, 0.75); dish(roofAt(0.3, 0.4), 8, '#aab4c4'); dish(roofAt(0.65, 0.6), 6, '#aab4c4'); mast(roofAt(0.5, 0.2), 28, '#2c2f36'); break;
      default: break;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${sw * RES}" height="${sh * RES}" viewBox="0 0 ${f(sw)} ${f(sh)}"><defs>${defs.join('')}</defs>${out.join('')}</svg>\n`;
  return { svg, width: sw * RES, height: sh * RES, anchor: [S[0] / sw, S[1] / sh] };
}
