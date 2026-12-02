// Builds the art pack (design 16.7, chunk 4B.6): one SVG per structure plus a manifest, all generated from tools/art/structures.ts.
// `npx tsx tools/art/pack.ts` writes apps/web/public/packs/art/. The output is committed and a test checks it has not drifted.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FOOT, NAMES, RES, sprite } from './structures.js';

export interface PackFiles { [path: string]: string }
export const PACK_VERSION = 1;
/** The whole pack as path -> text. Deterministic: same code, same bytes. */
export function buildPack(): PackFiles {
  const files: PackFiles = {}, structures: Record<string, { image: string; anchor: [number, number]; res: number; name: string }> = {};
  for (let s = 0; s < FOOT.length; s++) {
    const sp = sprite(s), image = `structures/${s}.svg`;
    files[image] = sp.svg;
    structures[String(s)] = { image, anchor: [Math.round(sp.anchor[0] * 1e4) / 1e4, Math.round(sp.anchor[1] * 1e4) / 1e4], res: RES, name: NAMES[s] ?? `Structure ${s}` };
  }
  const hash = createHash('sha256'); for (const k of Object.keys(files).sort()) hash.update(k).update(files[k] as string);
  files['manifest.json'] = JSON.stringify({ version: PACK_VERSION, hash: hash.digest('hex').slice(0, 16), structures }, null, 1) + '\n';
  return files;
}
export const OUT = join(dirname(fileURLToPath(import.meta.url)), '../../apps/web/public/packs/art');
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const [p, t] of Object.entries(buildPack())) { const f = join(OUT, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, t); }
  console.log('art pack written to', OUT);
}
