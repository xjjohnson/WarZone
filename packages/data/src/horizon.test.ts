import { describe, expect, it } from 'vitest';
import { azimuthBin, decodeHorizon, encodeAngle, encodeHorizon, rayHorizon, rayHorizonBands, visibleFrom, HORIZON_AZ, HORIZON_BANDS } from './horizon.js';

describe('horizon tables', () => {
  it('finds a ridge to the east and none to the west', () => {
    const elev = (dx: number): number => (dx > 20000 && dx < 24000 ? 3000 : 1000);
    const east = rayHorizon((dx, dy) => elev(dx + 0 * dy), 1000, Math.PI / 2, 1);
    const west = rayHorizon((dx, dy) => elev(dx + 0 * dy), 1000, -Math.PI / 2, 1);
    expect(east).toBeGreaterThan(4);
    expect(west).toBeLessThan(0);
  });
  it('round-trips and hides a valley target behind the ridge', () => {
    const deg = new Uint8Array(HORIZON_AZ).fill(encodeAngle(-1));
    deg[azimuthBin(1, 0)] = encodeAngle(5);
    const h = decodeHorizon(encodeHorizon(new Uint32Array([7]), deg));
    const row = h.row(7);
    expect(row).toBe(0);
    expect(h.row(8)).toBe(-1);
    expect(visibleFrom(h, row, 40000, 0, 200)).toBe(false); // 200 m up at 40 km is 0.3 degrees, ridge is at 5
    expect(visibleFrom(h, row, 40000, 0, 4000)).toBe(true); // a peak above the ridge line
    expect(visibleFrom(h, row, -40000, 0, 200)).toBe(true); // open to the west
    expect(visibleFrom(h, row, 500, 0, 0)).toBe(true); // too close to hide
  });
  it('version 2: a far mountain range does not hide a near target on the plain', () => {
    // flat plain at 1000 m, a 3000 m range 50 to 60 km east
    const elev = (dx: number): number => (dx > 50000 && dx < 60000 ? 3000 : 1000);
    const bands = rayHorizonBands((dx) => elev(dx), 1010, Math.PI / 2, 1, HORIZON_BANDS);
    expect(bands[0]).toBeLessThan(0); expect(bands[bands.length - 1]).toBeGreaterThan(1);
    const NB = HORIZON_BANDS.length, deg = new Uint8Array(HORIZON_AZ * NB).fill(encodeAngle(-1));
    bands.forEach((v, k) => { deg[azimuthBin(1, 0) * NB + k] = encodeAngle(v); });
    const h = decodeHorizon(encodeHorizon(new Uint32Array([3]), deg, HORIZON_BANDS, new Float32Array([1.25])));
    expect(h.bands).toEqual(HORIZON_BANDS);
    expect(visibleFrom(h, 0, 4000 * 1.25, 0, 0)).toBe(true); // 4 km out on the plain
    expect(visibleFrom(h, 0, 70000 * 1.25, 0, 0)).toBe(false); // behind the range
  });
});
