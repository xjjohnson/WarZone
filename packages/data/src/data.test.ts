import { expect, it } from 'vitest';
import { PILOT_REGION } from './index.js';
it('pilot region is the 11 agreed states', () => {
  expect(PILOT_REGION.states).toHaveLength(11);
  expect(PILOT_REGION.states).toContain('TX');
  expect(new Set(PILOT_REGION.states).size).toBe(11);
});
