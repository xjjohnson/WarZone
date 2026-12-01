import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, hashWorld, toSave, fromSave, encodeSave, decodeSave, newClock, ticksDue, TICK_SECONDS, saveWhy, SAVE_V } from './index.js';
import type { World } from './index.js';

const DAY_TICKS = (24 * 3600) / TICK_SECONDS;

function scenario(w: World, tick: number): void {
  if (tick === 0) for (let i = 0; i < 50; i++) enqueue(w, { type: 'spawn', owner: i % 3, x: w.rng.next() * 2e6, y: w.rng.next() * 2e6 });
  if (tick % 997 === 0 && w.count) enqueue(w, { type: 'move', unit: w.rng.int(w.count), x: w.rng.next() * 2e6, y: w.rng.next() * 2e6 });
}
function run(w: World, ticks: number): void { for (let t = 0; t < ticks; t++) { scenario(w, w.tick); step(w); } }

describe('kernel', () => {
  it('10 game days twice from one seed give identical hashes', () => {
    const a = createWorld(7), b = createWorld(7);
    run(a, 10 * DAY_TICKS); run(b, 10 * DAY_TICKS);
    expect(hashWorld(a)).toBe(hashWorld(b));
    expect(hashWorld(createWorld(8))).not.toBe(hashWorld(a));
  }, 30000); // a long run: 288,000 steps
  it('save, reload and continue equals an uninterrupted run', () => {
    const a = createWorld(3), b = createWorld(3);
    run(a, 5 * DAY_TICKS);
    run(b, 2 * DAY_TICKS);
    const b2 = fromSave(decodeSave(encodeSave(toSave(b))));
    expect(hashWorld(b2)).toBe(hashWorld(b));
    run(b2, 3 * DAY_TICKS);
    expect(hashWorld(b2)).toBe(hashWorld(a));
  }, 30000);
  it('speed never changes the outcome', () => {
    const total = 3 * DAY_TICKS * TICK_SECONDS * 1000; // real ms at 1:1 for 3 days
    const results = [1, 4, 15, 60, 240].map((ratio) => {
      const w = createWorld(11), c = newClock();
      const frame = 16; let realMs = 0; const target = total / ratio;
      while (realMs < target) { const dt = Math.min(frame, target - realMs); realMs += dt; const { ticks } = ticksDue(c, dt, ratio, 1e9); for (let i = 0; i < ticks; i++) { scenario(w, w.tick); step(w); } }
      return w.tick === 3 * DAY_TICKS ? hashWorld(w) : `ticks:${w.tick}`;
    });
    expect(new Set(results).size).toBe(1);
  }, 30000);
  it('ticksDue obeys pause and the frame budget', () => {
    const c = newClock();
    expect(ticksDue(c, 1000, 0, 100).ticks).toBe(0);
    const r = ticksDue(c, 1000, 240, 10);
    expect(r).toEqual({ ticks: 10, behind: true });
  });
  it('rejects saves from the future and non-saves', () => {
    expect(saveWhy({ v: SAVE_V + 1 })).toMatch(/newer/);
    expect(saveWhy({})).toMatch(/not a Frontline/);
    expect(saveWhy({ v: SAVE_V })).toBeNull();
  });
});
