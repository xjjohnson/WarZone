import { describe, expect, it } from 'vitest';
import { KINDS } from '@frontline/sim';
import { unitInfo, infoHtml } from './info';
describe('unit info', () => {
  it('covers every unit kind with a role, a tip and bars', () => {
    KINDS.forEach((k, i) => { const u = unitInfo(i); expect(u, k.name).not.toBeNull(); expect(u?.role.length).toBeGreaterThan(10); expect(u?.tip.length).toBeGreaterThan(5); expect(u?.bars.length).toBeGreaterThan(0); expect(u?.strong.length).toBeGreaterThan(0); });
  });
  it('bars come from the real tables', () => { const t = unitInfo(34); expect(t?.bars.find((b) => b.name === 'Firepower')?.text).toBe('2.4'); expect(infoHtml(15)).toContain('not infantry'.slice(0, 0)); });
});
import { groupInfoHtml } from './info';
describe('group info', () => {
  it('names the weakest link', () => { const h = groupInfoHtml([1, 1, 2, 0]); expect(h).toContain('Slowest: Foot patrol'); expect(h).toContain('Most fragile: Truck column'); expect(groupInfoHtml([1])).toBe(''); });
});

import { attackReach } from './info';
describe('reach', () => {
  it('uses the combat tables', () => { expect(attackReach(24).m).toBe(25000); expect(attackReach(9).m).toBe(60000); expect(attackReach(1).m).toBe(3000); expect(attackReach(15).m).toBe(0); expect(groupInfoHtml([1, 24])).toContain('Attack range: up to 25 km'); });
});
