import { describe, expect, it } from 'vitest';
import { parseManifest } from './art.js';

describe('art manifest', () => {
  it('reads res, hash and anchors, and ignores junk', () => {
    const m = parseManifest({ version: 1, hash: 'ab', structures: { '0': { image: 'a.svg', anchor: [0.5, 0.9], res: 2 }, x: { image: 'b.svg' }, '1': { image: 3 } } });
    expect(m).toEqual({ version: 1, hash: 'ab', structures: { '0': { image: 'a.svg', res: 2, anchor: [0.5, 0.9] } } });
    expect(parseManifest({})).toBeNull(); expect(parseManifest(null)).toBeNull();
  });
});
