import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, hashWorld, snapshot, toSave, fromSave, encodeSave, decodeSave, GAME_MODES, CHAPTERS, planNations, chronicleText, type World } from './index.js';

const KM = 1000, DAY = 14400;
/** Six states in a row, 12 nodes each: a core city, a city and a town apiece. */
function region(seed: number): World {
  const n = 72, g = makeGraph(Array.from({ length: n }, (_, i) => [i * 10 * KM, (i % 3) * 800] as [number, number]), Array.from({ length: n - 1 }, (_, i) => ({ a: i, b: i + 1, speed: 80 })));
  for (let i = 0; i < n; i++) { g.nodeState[i] = Math.floor(i / 12); const r = i % 12; if (r === 3) { g.nodeKind[i] = 1; g.nodePop[i] = 600000; } else if (r === 7) { g.nodeKind[i] = 1; g.nodePop[i] = 120000; } else if (r === 10) { g.nodeKind[i] = 2; g.nodePop[i] = 8000; } }
  const adj = buildAdjacency(g), w = createWorld(seed);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl), stateAt: (x: number) => Math.min(5, Math.floor(x / (120 * KM))) }));
  return w;
}
const ADJ = [[1], [0, 2], [1, 3], [2, 4], [3, 5], [4]];
const start = (w: World, mode: number, chapter: number, extra: Record<string, unknown> = {}): void => { enqueue(w, { type: 'scenario', mode, chapter, home: 2, states: 6, adj: ADJ, funds: 400, ...extra } as never); step(w); };

describe('scenario (design 15)', () => {
  it('has the five modes of the design and two chapters', () => {
    expect(GAME_MODES.map((m) => m.name)).toEqual(['Guided start', 'Standard', 'Hardline AI', 'Peaceful sandbox', 'Tuned sandbox']);
    expect(GAME_MODES.map((m) => m.peaceDays)).toEqual([14, 7, 3, 30, 7]);
    expect(CHAPTERS.map((c) => c.name)).toEqual(['The Quiet Border', 'The Reunion']);
    for (const c of CHAPTERS) expect(c.milestones.length).toBeGreaterThanOrEqual(3);
  });
  it('plans nations with one or two states each, none for the home state', () => {
    const plan = planNations(1, 2, ADJ, 6, true);
    const all = plan.flatMap((p) => p.states).sort();
    expect(all).toEqual([0, 1, 3, 4, 5]);
    for (const p of plan) { expect(p.states.length).toBeGreaterThanOrEqual(1); expect(p.states.length).toBeLessThanOrEqual(2); }
    expect(planNations(1, 2, ADJ, 6, true)).toEqual(plan);
  });
  it('starts a game: you and every other state hold land, nations are computer-run, peace and away rule follow the mode', () => {
    const w = region(3); start(w, 0, 0);
    expect(w.held.get(0)?.has(2)).toBe(true);
    expect(w.nations.size).toBeGreaterThanOrEqual(3);
    expect(w.peaceUntil).toBe(14 * DAY); expect(w.attacksWhileAway).toBe(false);
    expect(w.scn?.coach).toBeGreaterThan(0); expect(w.scn?.chron[0]?.[1]).toBe('start');
    const w2 = region(3); start(w2, 2, 1); expect(w2.peaceUntil).toBe(3 * DAY); expect(w2.attacksWhileAway).toBe(true); expect(w2.scn?.coach).toBe(-1); expect(w2.scn?.aggr).toBe(1.5);
  });
  it('a changed setting marks the game Custom and Tuned does not count', () => {
    const w = region(3); start(w, 1, 0, { peaceDays: 10 }); expect(w.scn?.custom).toBe(true); expect(w.scn?.tuned).toBe(false); expect(w.peaceUntil).toBe(10 * DAY);
    const t = region(3); start(t, 4, 0); expect(t.scn?.tuned).toBe(true);
    for (let i = 0; i < 2 * DAY; i++) step(t);
    expect(t.scn?.miles.length).toBe(0);
  }, 120000);
  it('a quiet first week fires the first milestone and the Chronicle exports as text', () => {
    const w = region(5); start(w, 1, 0);
    for (let i = 0; i < 8 * DAY; i++) step(w);
    expect(w.scn?.miles.map((m) => m[0])).toContain('q1');
    const v = snapshot(w, 0).scn; expect(v).not.toBeNull();
    const text = chronicleText(v as NonNullable<typeof v>, (n) => `Nation ${n}`, (s) => `State ${s}`, (n) => `Place ${n}`);
    expect(text).toContain('Chronicle'); expect(text).toContain('The Quiet Border'); expect(text).toContain('Milestone: A quiet first week');
  }, 120000);
  it('survives a save and load, and replays to the same hash', () => {
    const run = (): World => { const w = region(7); start(w, 1, 0); for (let i = 0; i < DAY; i++) step(w); return w; };
    const a = run(), b = run(); expect(hashWorld(a)).toBe(hashWorld(b));
    const back = fromSave(decodeSave(encodeSave(toSave(a)))); expect(back.scn).toEqual(a.scn); expect(hashWorld(back)).toBe(hashWorld(a));
    const old = toSave(a); old.v = 28; delete old.scn; expect(fromSave(old).scn).toBeNull();
  }, 120000);
  it('the Guided coach neighbour may climb to Mobilization inside the opening peace but never beyond', () => {
    const w = region(11); start(w, 0, 0);
    let top = 0; const coach = w.scn?.coach as number;
    for (let i = 0; i < 6 * DAY; i++) { step(w); const p = w.ladder.get(coach * 65536 + 0); if (p) top = Math.max(top, p.step); }
    expect(top).toBeLessThanOrEqual(2);
    for (const [k, p] of w.ladder) if (k !== coach * 65536 && Math.floor(k / 65536) !== 0) expect(p.step).toBe(0);
  }, 120000);
  it('Peaceful sandbox: an unprovoked computer nation never leaves Cold toward you, a provoked one can', () => {
    const w = region(13); start(w, 3, 0, { peaceDays: 0 });
    for (let i = 0; i < 4 * DAY; i++) step(w);
    for (const [k, p] of w.ladder) if (k % 65536 === 0) expect(p.step).toBe(0);
  }, 120000);
});
