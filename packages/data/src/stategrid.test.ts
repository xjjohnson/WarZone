import { describe, expect, it } from 'vitest';
import { makeStateGrid, NO_STATE } from './stategrid.js';

describe('state grid', () => {
  it('finds the state of a node cell and of the ground between nodes', () => {
    const g = makeStateGrid(Float32Array.of(0, 20000, 100000), Float32Array.of(0, 0, 0), Uint8Array.of(3, 3, 7));
    expect(g.at(1000, 1000)).toBe(3);
    expect(g.at(10000, 0)).toBe(3);
    expect(g.at(99000, 0)).toBe(7);
    expect(g.at(-50000, 0)).toBe(NO_STATE);
  });
});
