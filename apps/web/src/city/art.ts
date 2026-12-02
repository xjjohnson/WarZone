import { Texture } from 'pixi.js';

// Art for the compound scene (design 16.7, 17.5a). Everything is drawn procedurally as extruded blocks until a manifest
// names real images; changing the manifest swaps the art with no code change (4B.6 fills it). Tiles are TW x TH diamonds.
export const TW = 64, TH = 32;

/** Footprint in tiles of each structure (same order as the sim's `FOOT`, copied so the art loads without the sim). */
export interface Look { color: string; height: number; accent?: 'dish' | 'stripe' | 'tank' | 'tower' | 'well' | 'hangar' | 'cross' | 'bunker' }
/** Placeholder look per structure index (production.ts order). Height is in pixels at scale 1. */
export const LOOKS: Look[] = [
  { color: '#6f7d5a', height: 22, accent: 'stripe' }, { color: '#7b7466', height: 26, accent: 'hangar' }, { color: '#8a8f99', height: 24, accent: 'hangar' }, { color: '#5f7f99', height: 22, accent: 'hangar' },
  { color: '#8f6a5a', height: 28, accent: 'tank' }, { color: '#9a8a55', height: 30, accent: 'stripe' }, { color: '#4f8f78', height: 34, accent: 'cross' }, { color: '#6a74a8', height: 26, accent: 'dish' },
  { color: '#a05a50', height: 32, accent: 'cross' }, { color: '#80775f', height: 40, accent: 'tower' }, { color: '#6b6b63', height: 12, accent: 'bunker' }, { color: '#4f7a5a', height: 18, accent: 'dish' }, { color: '#7a7f8c', height: 36, accent: 'dish' },
  { color: '#8c7a4f', height: 16, accent: 'tank' }, { color: '#6f8a5a', height: 22, accent: 'stripe' }, { color: '#9a7a4a', height: 20, accent: 'stripe' }, { color: '#a04a4a', height: 34, accent: 'cross' },
  { color: '#5a6fa8', height: 34, accent: 'dish' }, { color: '#5f9a9a', height: 24, accent: 'stripe' }, { color: '#4a4a55', height: 26, accent: 'dish' }, { color: '#555a66', height: 14, accent: 'bunker' }, { color: '#2a2a2a', height: 18, accent: 'well' },
];
const FOOT: [number, number][] = [
  [3, 2], [3, 3], [4, 3], [4, 3], [3, 3], [3, 2], [2, 2], [2, 2], [3, 3], [1, 1], [2, 1], [2, 2], [1, 1], [3, 2], [2, 2], [2, 2], [3, 3], [3, 3], [2, 2], [2, 2], [2, 2], [2, 2],
];
export const footOf = (s: number): [number, number] => FOOT[s] ?? [2, 2];

const mix = (hex: string, k: number): string => {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = (c: number): number => Math.max(0, Math.min(255, Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k))));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
};
/** A structure's sprite: the footprint as an extruded diamond block with a small accent. Anchor is the south corner of the footprint. */
export interface Sprite2 { texture: Texture; anchor: [number, number]; /** Display scale: 1 for placeholders, 1/res for images drawn at res times the tile size. */ scale?: number }
export function blockSprite(s: number): Sprite2 {
  const look = LOOKS[s] ?? { color: '#777777', height: 20 }, [w, h] = footOf(s), H = look.height;
  const pw = (w + h) * (TW / 2), ph = (w + h) * (TH / 2) + H + 6;
  const c = document.createElement('canvas'); c.width = Math.ceil(pw) + 4; c.height = Math.ceil(ph) + 4;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  // diamond corners relative to the west corner (0, h*TH/2 ... ) in sprite space; south corner is where the sprite anchors
  const ox = 2 + h * (TW / 2), oy = 2 + H; // north corner of the top face (x, y)
  const N: [number, number] = [ox, oy], E: [number, number] = [ox + w * (TW / 2), oy + w * (TH / 2)], S: [number, number] = [ox + (w - h) * (TW / 2), oy + (w + h) * (TH / 2)], W: [number, number] = [ox - h * (TW / 2), oy + h * (TH / 2)];
  const poly = (pts: [number, number][], fill: string): void => { g.fillStyle = fill; g.beginPath(); g.moveTo(pts[0]![0], pts[0]![1]); for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.closePath(); g.fill(); };
  const up = (p: [number, number]): [number, number] => [p[0], p[1] - H];
  poly([W, S, up(S), up(W)], mix(look.color, -0.35)); // left face
  poly([S, E, up(E), up(S)], mix(look.color, -0.55)); // right face
  poly([up(N), up(E), up(S), up(W)], mix(look.color, 0.08)); // roof
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(up(W)[0], up(W)[1]); g.lineTo(up(S)[0], up(S)[1]); g.lineTo(up(E)[0], up(E)[1]); g.stroke();
  const cx = (N[0] + S[0]) / 2, cy = (N[1] + S[1]) / 2 - H; // roof centre
  g.fillStyle = mix(look.color, 0.35); g.strokeStyle = 'rgba(0,0,0,0.5)';
  if (look.accent === 'dish') { g.beginPath(); g.ellipse(cx, cy - 6, 9, 5, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.moveTo(cx, cy - 6); g.lineTo(cx, cy); g.stroke(); }
  else if (look.accent === 'tower') { g.fillStyle = mix(look.color, 0.2); g.fillRect(cx - 5, cy - 14, 10, 14); g.fillStyle = 'rgba(20,20,20,0.7)'; g.fillRect(cx - 5, cy - 14, 10, 4); }
  else if (look.accent === 'tank') { g.beginPath(); g.ellipse(cx, cy - 3, 8, 4, 0, 0, 7); g.fill(); g.stroke(); }
  else if (look.accent === 'cross') { g.fillStyle = '#f2f2f2'; g.fillRect(cx - 7, cy - 2, 14, 4); g.fillRect(cx - 2, cy - 7, 4, 14); }
  else if (look.accent === 'stripe') { g.strokeStyle = mix(look.color, 0.45); g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 10, cy + 2); g.lineTo(cx + 10, cy - 2); g.stroke(); }
  else if (look.accent === 'hangar') { g.strokeStyle = mix(look.color, 0.4); g.lineWidth = 2; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(cx + k * 7 - 6, cy + 3); g.lineTo(cx + k * 7 + 6, cy - 3); g.stroke(); } }
  else if (look.accent === 'well') { g.fillStyle = '#111'; g.beginPath(); g.ellipse(cx, cy, 6, 3, 0, 0, 7); g.fill(); g.fillStyle = '#c8b050'; g.fillRect(cx - 1, cy - 12, 2, 12); }
  else if (look.accent === 'bunker') { g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(cx - 6, cy - 1, 12, 3); }
  return { texture: Texture.from(c), anchor: [S[0] / c.width, (S[1]) / c.height] };
}

/** An optional art manifest: images per structure, replacing the placeholder blocks without a code change. */
export interface Manifest { version: number; hash?: string; structures?: Record<string, { image: string; anchor?: [number, number]; res?: number }> }
export const parseManifest = (j: unknown): Manifest | null => {
  if (!j || typeof j !== 'object') return null;
  const m = j as Partial<Manifest>; if (typeof m.version !== 'number') return null;
  const st: NonNullable<Manifest['structures']> = {};
  for (const [k, v] of Object.entries(m.structures ?? {})) if (v && typeof v.image === 'string' && /^\d+$/.test(k)) st[k] = { image: v.image, ...(typeof v.res === 'number' && v.res >= 1 && v.res <= 8 ? { res: v.res } : {}), ...(Array.isArray(v.anchor) && v.anchor.length === 2 ? { anchor: [Number(v.anchor[0]), Number(v.anchor[1])] as [number, number] } : {}) };
  return { version: m.version, ...(typeof m.hash === 'string' ? { hash: m.hash } : {}), structures: st };
};
/** The art in use: image from the manifest when it names one, else the placeholder block. */
export class Art {
  private cache = new Map<number, Sprite2>();
  private images = new Map<number, Sprite2>();
  version = 0;
  /** Load `<base>/manifest.json` if it exists and fetch the images it names; any failure keeps the placeholders. */
  async load(base: string): Promise<void> {
    try {
      const r = await fetch(`${base}/manifest.json`, { cache: 'no-cache' }); if (!r.ok) return;
      const m = parseManifest(await r.json()); if (!m) return;
      this.version = m.version;
      for (const [k, v] of Object.entries(m.structures ?? {})) {
        try {
          const img = new Image(); img.src = `${base}/${v.image}?v=${m.hash ?? m.version}`; await img.decode();
          this.images.set(Number(k), { texture: Texture.from(img), anchor: v.anchor ?? [0.5, 1], scale: 1 / (v.res ?? 1) });
        } catch { /* this one stays a placeholder block */ }
      }
    } catch { /* no art pack: placeholders */ }
  }
  of(s: number): Sprite2 { let a = this.images.get(s) ?? this.cache.get(s); if (!a) { a = blockSprite(s); this.cache.set(s, a); } return a; }
}
