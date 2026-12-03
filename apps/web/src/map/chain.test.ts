import { describe, expect, it } from 'vitest';
import type { Snapshot } from '@frontline/sim';
type Form = Snapshot['forms'][number];
import { chainOf, chainLine, groupCol } from './chain';
const F = (id: number, ech: number, units: number[], parent = 0, subs: number[] = []): Form => ({ id, ech, units, parent, subs, name: '', ord: id, at: 0, left: 0, pend: false, mixed: false } as unknown as Form);
const ECH = ['Platoon', 'Company', 'Battalion', 'Brigade'];
describe('chain of command', () => {
  it('walks company up to brigade', () => {
    const forms = [F(1, 1, [5, 6], 2), F(2, 2, [5, 6, 7, 8], 3, [1, 4]), F(3, 3, [5, 6, 7, 8], 0, [2]), F(4, 1, [7, 8], 2)];
    const r = chainOf(forms, 5, ECH, (f) => `G${f.id}`);
    expect(r.map((x) => x.label)).toEqual(['Company', 'Battalion', 'Brigade']);
    expect(chainLine(r, forms)).toContain('Part of G3');
  });
  it('says so when a company is not linked', () => {
    const forms = [F(1, 1, [5, 6])];
    expect(chainLine(chainOf(forms, 5, ECH, () => 'x'), forms)).toContain('Not linked to a battalion yet');
    expect(chainLine([], forms)).toContain('Not in a company');
  });
  it('gives groups stable colours', () => { expect(groupCol(1)).toBe(groupCol(7)); expect(groupCol(1)).not.toBe(groupCol(2)); });
});
