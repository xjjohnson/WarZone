import { describe, expect, it } from 'vitest';
import { newPicker, pickerCard, summary } from './orders';

const nm = (n: number): string => 'P' + n;
describe('standing orders card', () => {
  it('summarises postures', () => {
    expect(summary([], [], 25000, nm)).toBe('Free'); expect(summary([1], [4], 25000, nm)).toBe('Hold at P4');
    expect(summary([2, 2], [4, 4], 25000, nm)).toBe('Defend (25 km) at P4'); expect(summary([2, 1], [4, 4], 25000, nm)).toBe('Mixed'); expect(summary([3], [4], 25000, nm)).toBe('Patrol');
  });
  it('offers the three postures and the sector sizes, and a patrol needs two points', () => {
    const c = pickerCard(newPicker(), 3, 'Free');
    for (const k of ['m:1', 'm:2', 'pat', 'm:0', 'r:10000', 'r:25000', 'r:50000']) expect(c.acts).toContain('data-stand="' + k + '"');
    const p = newPicker(); p.pts = [5];
    expect(pickerCard(p, 1, '').acts).toMatch(/data-stand="patgo" disabled/); p.pts = [5, 9]; expect(pickerCard(p, 1, '').acts).not.toMatch(/patgo" disabled/);
  });
});
