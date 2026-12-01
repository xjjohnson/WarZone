import { describe, expect, it } from 'vitest';
import { createRng } from './rng.js';

describe('createRng', () => {
  it('is deterministic for a seed', () => {
    const a = createRng(42), b = createRng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });
  it('differs between seeds and stays in [0,1)', () => {
    const a = createRng(1), b = createRng(2);
    expect(a.next()).not.toBe(b.next());
    const c = createRng(7);
    for (let i = 0; i < 1000; i++) { const x = c.next(); expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1); }
  });
  it('resumes from saved state', () => {
    const a = createRng(5);
    a.next(); a.next();
    const b = createRng(a.state());
    expect(b.next()).toBe(a.next());
  });
});
