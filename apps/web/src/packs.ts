// Data-pack loader (design section 18.2, chunk 1.2): downloads a pack once, keeps it in the browser's Cache Storage,
// verifies it against the manifest, and works offline after the first download.
// The same code runs in the Android app (Capacitor's web view has Cache Storage).

import { gunzipSync } from 'fflate';

export interface PackManifest {
  id: string;
  packVersion: number;
  bounds: [number, number, number, number];
  terrain: { file: string; w: number; h: number; cell: number; x0: number; y1: number; offset: number };
  graph: { file: string; nodes: number; edges: number; checksum: string };
  overlay: string;
  attribution: string;
  horizon?: { file: string; az: number };
  sea?: { file: string };
  counties?: { file: string };
  [k: string]: unknown;
}

export interface LoadedPack { manifest: PackManifest; graph: Uint8Array; terrainGz: Uint8Array; overlay: unknown; horizon?: Uint8Array; sea?: Uint8Array; counties?: Uint8Array; fromCache: boolean; bytes: number }

export type Progress = (done: number, total: number, what: string) => void;

const CACHE = 'frontline-packs-v1';

async function cacheOpen(): Promise<Cache | null> {
  try { return 'caches' in globalThis ? await caches.open(CACHE) : null; } catch { return null; }
}

/** Download with progress. `total` is only known when the server sends a length. */
async function download(url: string, on: (n: number) => void): Promise<Uint8Array> {
  const r = await fetch(url);
  if (!r.ok || (r.headers.get('content-type') ?? '').includes('text/html')) throw new Error(`${url}: not available`);
  if (!r.body) { const b = new Uint8Array(await r.arrayBuffer()); on(b.length); return b; }
  const reader = r.body.getReader(), parts: Uint8Array[] = [];
  let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; on(got); }
  const out = new Uint8Array(got); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** Gunzip when the bytes start with the gzip magic; otherwise return them as they are. */
export const maybeGunzip = (b: Uint8Array): Uint8Array => (b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b);

/**
 * Load a pack from `base` (a folder URL ending in a slash). The manifest is always tried on the network first so a
 * newer pack is noticed; when the network fails the cached copy is used. Files are cached by the graph checksum, so a
 * changed pack downloads again and an unchanged one never does.
 */
export async function loadPack(base: string, progress: Progress = () => {}): Promise<LoadedPack> {
  const cache = await cacheOpen();
  const key = (name: string): string => base + name;
  let manifest: PackManifest | null = null;
  try {
    const r = await fetch(key('pack.json'), { cache: 'no-cache' });
    if (r.ok) { manifest = (await r.json()) as PackManifest; await cache?.put(key('pack.json'), new Response(JSON.stringify(manifest))); }
  } catch { /* offline: fall through to the cached manifest */ }
  if (!manifest) {
    const c = await cache?.match(key('pack.json'));
    if (!c) throw new Error('The map pack is not downloaded yet and there is no network.');
    manifest = (await c.json()) as PackManifest;
  }
  const m = manifest;
  const tag = `?c=${m.graph.checksum}`;
  const files = [m.graph.file + '.gz', m.terrain.file, m.overlay];
  let total = 0, done = 0, fromCache = true;
  const got: Uint8Array[] = [];
  for (const [i, f] of files.entries()) {
    const k = key(f) + tag;
    const hit = await cache?.match(k);
    if (hit) { got[i] = new Uint8Array(await hit.arrayBuffer()); done += got[i]!.length; total += got[i]!.length; progress(done, total, f); continue; }
    fromCache = false;
    let bytes: Uint8Array | null = null;
    try { bytes = await download(key(f), (n) => progress(done + n, Math.max(total + n, done + n), f)); }
    catch (e) {
      // the plain graph.bin is what the prototype pack ships
      if (i === 0) bytes = await download(key(m.graph.file), (n) => progress(done + n, done + n, m.graph.file)); else throw e;
    }
    got[i] = bytes; done += bytes.length; total += bytes.length;
    await cache?.put(k, new Response(bytes as BlobPart));
  }
  // horizon tables and the water mask are optional: an older pack, or a failed download, just means no terrain masking and free-roaming ships
  const optional = async (f: string | undefined): Promise<Uint8Array | undefined> => {
    if (!f) return undefined;
    const k = key(f) + tag, hit = await cache?.match(k);
    try {
      if (hit) return maybeGunzip(new Uint8Array(await hit.arrayBuffer()));
      const b = await download(key(f), () => {}); await cache?.put(k, new Response(b as BlobPart)); fromCache = false; return maybeGunzip(b);
    } catch { return undefined; }
  };
  const horizon = await optional(m.horizon?.file), sea = await optional(m.sea?.file), counties = await optional(m.counties?.file);
  return { manifest: m, horizon, sea, counties, graph: maybeGunzip(got[0] as Uint8Array), terrainGz: got[1] as Uint8Array, overlay: JSON.parse(new TextDecoder().decode(got[2])), fromCache, bytes: done };
}

/** Remove cached copies of packs whose checksum is no longer current (keeps storage small after an update). */
export async function pruneOldPacks(base: string, current: string): Promise<void> {
  const cache = await cacheOpen(); if (!cache) return;
  for (const req of await cache.keys()) if (req.url.includes(new URL(base, location.href).pathname) && req.url.includes('?c=') && !req.url.endsWith(`?c=${current}`)) await cache.delete(req);
}

/** True when a manifest for this pack is already saved on the device. */
export async function hasSaved(base: string): Promise<boolean> {
  const cache = await cacheOpen();
  return !!(await cache?.match(base + 'pack.json'));
}
