import { describe, expect, it } from 'vitest';
import { opinion, type Diplo } from './ai/diplomacy.js';
import { STRUCTURES, EMBASSY, SILO, STRATCOM, AASITE, OILWELL } from './index.js';
import { OIL_PER_H } from './layout.js';
import { TAX_PER_1000 } from './economy.js';

const diplo = (embassy: number[]): Diplo => ({ treaties: [], wars: [], grudge: new Map(), breakers: new Map(), step: new Map(), lastDeal: new Map(), tick: 0, gap: new Map(), ratio: new Map(), embassy: new Set(embassy) });
describe('structure jobs', () => {
  it('an embassy makes everyone like its owner more', () => {
    const t = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5];
    const a = opinion(diplo([]), t, 1, 0).total, b = opinion(diplo([0]), t, 1, 0).total;
    expect(b - a).toBe(8);
  });
  it('no structure still waits for a later update, and an oil well pays back in under a week but does not outrun a city\'s taxes', () => {
    for (const s of [EMBASSY, SILO, STRATCOM, AASITE]) expect(STRUCTURES[s]?.soon).toBeFalsy();
    const perDay = OIL_PER_H * 24, cost = STRUCTURES[OILWELL]?.cost as number;
    expect(cost / perDay).toBeGreaterThan(3); expect(cost / perDay).toBeLessThan(7);
    expect(perDay).toBeLessThan(600 * TAX_PER_1000); // less than a 600 000 person city pays
  });
});
