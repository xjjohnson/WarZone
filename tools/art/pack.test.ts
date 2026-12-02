import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildPack, OUT } from './pack.js';
import { FOOT } from './structures.js';

describe('art pack', () => {
  const a = buildPack();
  it('is deterministic', () => expect(buildPack()).toEqual(a));
  it('has a valid SVG for every structure and a manifest naming each', () => {
    const m = JSON.parse(a['manifest.json'] as string);
    expect(Object.keys(m.structures)).toHaveLength(FOOT.length);
    for (const [k, v] of Object.entries(m.structures) as [string, { image: string; anchor: number[]; res: number }][]) {
      const svg = a[v.image] as string; expect(svg, k).toMatch(/^<svg [^>]*xmlns/); expect(svg.trim().endsWith('</svg>')).toBe(true);
      expect(v.anchor.every((n) => n > 0 && n <= 1)).toBe(true); expect(v.res).toBe(2);
    }
  });
  it('is original: every file is covered by the licence ledger', () => {
    const led = JSON.parse(readFileSync(join(OUT, '../../../../../tools/art/ledger.json'), 'utf8')).entries as { path: string; licence: string }[];
    for (const p of Object.keys(a)) expect(led.some((e) => e.path === p || (e.path.endsWith('*.svg') && p.startsWith(e.path.slice(0, -5)) && p.endsWith('.svg'))), p).toBe(true);
    expect(led.every((e) => /original work|CC0/.test(e.licence))).toBe(true);
  });
  it('stays small', () => expect(Object.values(a).reduce((t, x) => t + x.length, 0)).toBeLessThan(2_000_000));
  it('matches the committed pack in apps/web/public/packs/art', () => {
    for (const [p, t] of Object.entries(a)) expect(readFileSync(join(OUT, p), 'utf8'), p).toBe(t);
  });
});
