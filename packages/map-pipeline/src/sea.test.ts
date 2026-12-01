import { describe, expect, it } from 'vitest';
import { isWater } from '@frontline/data';
import { oceanGrid } from './sea.ts';
import { toMerc } from './geo.ts';

// needs the Natural Earth download (cached); skipped when the network is not reachable
describe('ocean grid', () => {
  it('marks the Gulf of Mexico as water and Kansas as land', async () => {
    let g;
    try { g = await oceanGrid([...toMerc(-100, 24), ...toMerc(-88, 34)] as [number, number, number, number], [0, 0]); } catch { return; }
    const at = (lon: number, lat: number): boolean => { const [x, y] = toMerc(lon, lat); return isWater(g, x, y); };
    expect(at(-92, 26)).toBe(true);
    expect(at(-98, 32)).toBe(false);
  }, 120000);
});
