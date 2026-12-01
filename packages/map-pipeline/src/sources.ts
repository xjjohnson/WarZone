// Downloads and caches the public-domain source data. Natural Earth (cultural features) and the AWS terrain tiles
// (Mapzen Terrarium, built from SRTM and USGS 3DEP elevation) are reachable from every build host.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { PNG } from 'pngjs';
import * as shapefile from 'shapefile';

export const CACHE = new URL('../.cache/', import.meta.url).pathname;
const NE = 'https://naturalearth.s3.amazonaws.com/';

async function fetchBytes(url: string): Promise<Uint8Array> {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return new Uint8Array(await r.arrayBuffer());
    } catch (e) { if (attempt >= 3) throw e; await new Promise((res) => setTimeout(res, 500 * (attempt + 1))); }
  }
}

export interface Feature { properties: Record<string, unknown>; geometry: { type: string; coordinates: unknown } }

export async function naturalEarth(dir: string, name: string): Promise<Feature[]> {
  const base = `${CACHE}ne/${name}/`;
  if (!existsSync(base + name + '.shp')) {
    mkdirSync(base, { recursive: true });
    const files = unzipSync(await fetchBytes(`${NE}${dir}/${name}.zip`));
    for (const [f, data] of Object.entries(files)) writeFileSync(base + f, data);
  }
  const src = await shapefile.open(base + name + '.shp', base + name + '.dbf', { encoding: 'utf-8' });
  const out: Feature[] = [];
  for (;;) {
    const r = await src.read(); if (r.done) break;
    const f = r.value as unknown as Feature;
    // the dbf reader leaves NUL padding on text fields
    for (const [k, v] of Object.entries(f.properties)) if (typeof v === 'string') f.properties[k] = v.split(String.fromCharCode(0)).join('').trim();
    out.push(f);
  }
  return out;
}

export const TERRAIN_Z = 7;
/** Elevation tile (256x256 metres, Terrarium encoding), cached on disk. */
export async function terrainTile(z: number, x: number, y: number): Promise<Float32Array> {
  const f = `${CACHE}terrain/${z}-${x}-${y}.png`;
  let bytes: Uint8Array;
  if (existsSync(f)) bytes = readFileSync(f);
  else {
    bytes = await fetchBytes(`https://elevation-tiles-prod.s3.amazonaws.com/terrarium/${z}/${x}/${y}.png`);
    mkdirSync(`${CACHE}terrain/`, { recursive: true }); writeFileSync(f, bytes);
  }
  const png = PNG.sync.read(Buffer.from(bytes));
  const out = new Float32Array(256 * 256);
  for (let i = 0; i < 65536; i++) out[i] = (png.data[i * 4] as number) * 256 + (png.data[i * 4 + 1] as number) + (png.data[i * 4 + 2] as number) / 256 - 32768;
  return out;
}
