import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, applyCommands, hashWorld } from './index.js';

// A player order applied the moment it arrives gives exactly the same world as the same order waiting for the next step.
describe('instant orders', () => {
  it('applying the queue early equals applying it inside the next step', () => {
    const a = createWorld(7), b = createWorld(7);
    for (const w of [a, b]) { enqueue(w, { type: 'funds', owner: 0, value: 500 }); step(w); }
    enqueue(a, { type: 'taxRate', owner: 0, rate: 20 }); enqueue(a, { type: 'funds', owner: 0, value: 900 });
    enqueue(b, { type: 'taxRate', owner: 0, rate: 20 }); enqueue(b, { type: 'funds', owner: 0, value: 900 });
    applyCommands(a);
    expect(a.queue.length).toBe(0);
    expect(a.funds.get(0)).toBe(900); // visible at once
    expect(b.funds.get(0)).toBe(500); // not yet
    for (let i = 0; i < 20; i++) { step(a); step(b); }
    expect(hashWorld(a)).toBe(hashWorld(b));
  });
});
