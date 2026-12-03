import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, snapshot } from './index.js';

describe('removeTest', () => {
  it('removes the newest live units of one owner and kind', () => {
    const w = createWorld(1);
    for (let i = 0; i < 4; i++) enqueue(w, { type: 'spawn', owner: 0, x: i * 100, y: 0, kind: 2 });
    enqueue(w, { type: 'spawn', owner: 1, x: 0, y: 0, kind: 2 });
    step(w);
    enqueue(w, { type: 'removeTest', owner: 0, kind: 2, n: 3 });
    step(w);
    const s = snapshot(w);
    expect(s.count).toBe(1);
  });
});
