import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, snapshot, toSave, fromSave, encodeSave, decodeSave, type World } from './index.js';
import { ordinal, nameOf, formOf, topOf, CAPS, tidyPlan } from './formations.js';

const KM = 1000, INF = 2, ARM = 1, TRUCK = 0, JET = 7;
function world(): World {
  const g = makeGraph([0, 50 * KM, 100 * KM].map((x) => [x, 0] as [number, number]), [0, 1].map((k) => ({ a: k, b: k + 1, speed: 80 })));
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  return w;
}
const spawn = (w: World, kind: number, node = 0, owner = 0): number => { enqueue(w, { type: 'spawnAt', owner, node, kind }); step(w); return w.count - 1; };
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };

describe('formations', () => {
  it('names are ordinals', () => { expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 112].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '112th']); });
  it('a company takes 2 to 4 ground units standing at one place', () => {
    const w = world(); const a = spawn(w, INF), b = spawn(w, INF), c = spawn(w, INF);
    enqueue(w, { type: 'group', owner: 0, units: [a], ech: 1 }); step(w); expect(w.forms.size).toBe(0);
    enqueue(w, { type: 'group', owner: 0, units: [a, b, c], ech: 1 }); step(w);
    expect(w.forms.size).toBe(1); const f = formOf(w, a)!; expect(nameOf(f, 'Fort Hood')).toBe('1st Company, Fort Hood');
    expect(f.mixed).toBe(false);
  });
  it('refuses units at different places, aircraft and enemy units', () => {
    const w = world(); const a = spawn(w, INF), b = spawn(w, INF, 1), j = spawn(w, JET), e = spawn(w, INF, 0, 1), c = spawn(w, INF);
    for (const units of [[a, b], [a, j], [a, e]]) { enqueue(w, { type: 'group', owner: 0, units, ech: 1 }); step(w); }
    expect(w.forms.size).toBe(0);
    enqueue(w, { type: 'group', owner: 0, units: [a, c], ech: 1 }); step(w); expect(w.forms.size).toBe(1);
  });
  it('an order to one member goes to all, after the regroup delay', () => {
    const w = world(); const a = spawn(w, INF), b = spawn(w, INF);
    enqueue(w, { type: 'group', owner: 0, units: [a, b], ech: 1 }); step(w);
    enqueue(w, { type: 'moveTo', unit: a, node: 2 }); step(w);
    expect(w.dest[a]).toBe(-1); expect(w.dest[b]).toBe(-1); // still regrouping
    run(w, 310);
    enqueue(w, { type: 'moveTo', unit: a, node: 2 }); step(w);
    expect(w.dest[a]).toBe(2); expect(w.dest[b]).toBe(2);
  });
  it('an order given while regrouping is kept and goes out by itself when the regroup ends (6.4)', () => {
    const w = world(); const a = spawn(w, INF), b = spawn(w, INF);
    enqueue(w, { type: 'group', owner: 0, units: [a, b], ech: 1 }); step(w);
    enqueue(w, { type: 'moveTo', unit: a, node: 2 }); step(w);
    expect(snapshot(w, 0).forms[0]!.pend).toBe(1); expect(w.dest[a]).toBe(-1);
    run(w, 330); // 300 ticks regroup, then the next formation check sends it
    expect(w.dest[a]).toBe(2); expect(w.dest[b]).toBe(2); expect(snapshot(w, 0).forms[0]!.pend).toBe(0);
  });
  it('a newer order replaces the waiting one and Stop cancels it (6.4)', () => {
    const w = world(); const a = spawn(w, INF), b = spawn(w, INF);
    enqueue(w, { type: 'group', owner: 0, units: [a, b], ech: 1 }); step(w);
    enqueue(w, { type: 'moveTo', unit: a, node: 1 }); step(w); enqueue(w, { type: 'moveTo', unit: a, node: 2 }); step(w);
    run(w, 330); expect(w.dest[a]).toBe(2);
    const w2 = world(); const c = spawn(w2, INF), d = spawn(w2, INF);
    enqueue(w2, { type: 'group', owner: 0, units: [c, d], ech: 1 }); step(w2);
    enqueue(w2, { type: 'moveTo', unit: c, node: 2 }); step(w2); enqueue(w2, { type: 'stop', unit: c }); step(w2);
    expect(snapshot(w2, 0).forms[0]!.pend).toBe(0); run(w2, 330); expect(w2.dest[c]).toBe(-1);
  });
  it('marches at the slowest member’s pace and a mixed formation is slower and flagged', () => {
    const w = world(); const a = spawn(w, INF), b = spawn(w, ARM), c = spawn(w, TRUCK);
    enqueue(w, { type: 'group', owner: 0, units: [a, b], ech: 1 }); step(w);
    expect(formOf(w, a)!.mixed).toBe(true);
    run(w, 310); enqueue(w, { type: 'moveTo', unit: b, node: 1 }); enqueue(w, { type: 'moveTo', unit: c, node: 1 }); run(w, 60);
    // the tank column is held to the foot patrol’s 5 km/h (times 0.9 for mixed arms), the loose truck is not
    expect((w.along[b] as number) + (w.leg[b] as number) * 1e6).toBeLessThan((w.along[c] as number) + (w.leg[c] as number) * 1e6);
    expect(Math.abs((w.along[a] as number) - (w.along[b] as number))).toBeLessThan(1);
  });
  it('drag-merge builds companies and battalions, split undoes them', () => {
    const w = world(); const u = [0, 1, 2, 3, 4, 5].map(() => spawn(w, INF));
    enqueue(w, { type: 'merge', owner: 0, a: u[0]!, b: u[1]! }); step(w); expect(formOf(w, u[0]!)!.ech).toBe(1);
    enqueue(w, { type: 'merge', owner: 0, a: u[2]!, b: u[0]! }); step(w); expect(formOf(w, u[0]!)!.units.length).toBe(3);
    run(w, 310);
    enqueue(w, { type: 'merge', owner: 0, a: u[3]!, b: u[4]! }); step(w); run(w, 310);
    enqueue(w, { type: 'merge', owner: 0, a: u[0]!, b: u[3]! }); step(w); // two companies make a battalion (minimum 2 elements)
    expect(topOf(w, u[0]!)!.ech).toBe(2); expect(topOf(w, u[0]!)!.subs.length).toBe(2);
    run(w, 910);
    const id = topOf(w, u[0]!)!.id; enqueue(w, { type: 'split', owner: 0, form: id }); step(w); expect(topOf(w, u[0]!)!.ech).toBe(1);
  });
  it('two battalions link into a brigade from different places, and it splits again', () => {
    const w = world(); const u = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => spawn(w, INF, k < 4 ? 0 : 2));
    for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7]] as [number, number][]) { enqueue(w, { type: 'merge', owner: 0, a: u[a]!, b: u[b]! }); step(w); }
    run(w, 310);
    enqueue(w, { type: 'merge', owner: 0, a: u[0]!, b: u[2]! }); step(w); enqueue(w, { type: 'merge', owner: 0, a: u[4]!, b: u[6]! }); step(w); run(w, 910);
    const b1 = topOf(w, u[0]!)!, b2 = topOf(w, u[4]!)!; expect([b1.ech, b2.ech]).toEqual([2, 2]);
    enqueue(w, { type: 'merge', owner: 0, a: u[0]!, b: u[4]! }); step(w); // apart: a brigade is only a command link
    const br = topOf(w, u[0]!)!; expect(br.ech).toBe(3); expect(br.units.length).toBe(8); expect(br.subs.sort()).toEqual([b1.id, b2.id].sort());
    expect(topOf(w, u[6]!)!.id).toBe(br.id); expect(formOf(w, u[0]!)!.ech).toBe(1);
    expect(snapshot(w, 0).forms.find((f) => f.ech === 3)!.left).toBe(0);
    // an order to one unit goes to all eight, at the pace of the slowest
    enqueue(w, { type: 'moveTo', unit: u[0]!, node: 1 }); step(w); expect([0, 1, 2, 3, 4, 5, 6, 7].every((k) => (w.dest[u[k]!] as number) === 1 || (w.routes[u[k]!] !== undefined && w.routes[u[k]!] !== null))).toBe(true);
    enqueue(w, { type: 'split', owner: 0, form: br.id }); step(w); expect(topOf(w, u[0]!)!.ech).toBe(2); expect(w.forms.get(b1.id)!.parent).toBe(0);
  });
  it('a company cannot join a brigade, and a refusal is shown', () => {
    const w = world(); const u = [0, 1, 2, 3].map(() => spawn(w, INF));
    enqueue(w, { type: 'group', owner: 0, units: [u[0]!, u[1]!], ech: 3 }); step(w);
    expect(w.forms.size).toBe(0); expect(snapshot(w, 0).refused.length).toBeGreaterThan(0);
  });
  it('forms a battalion at a place from idle units of one kind and counts the companies', () => {
    const w = world(); [0, 1, 2, 3].forEach(() => spawn(w, INF)); spawn(w, ARM);
    enqueue(w, { type: 'formBattalion', owner: 0, node: 0 }); step(w);
    const b = [...w.forms.values()].find((f) => f.ech === 2)!; expect(b.units.length).toBe(4); expect(b.mixed).toBe(false);
    expect(snapshot(w, 0).forms.some((f) => f.ech === 2 && f.left > 0)).toBe(true);
    expect(CAPS[2]![0]).toBe(2);
  });
  it('renames, and dissolves when members die, and saves and loads', () => {
    const w = world(); const a = spawn(w, INF), b = spawn(w, INF), c = spawn(w, INF);
    enqueue(w, { type: 'group', owner: 0, units: [a, b, c], ech: 1 }); step(w);
    const id = formOf(w, a)!.id; enqueue(w, { type: 'rename', owner: 0, form: id, name: ' Alpha <b>Co ' }); step(w);
    expect(w.forms.get(id)!.name).toBe('Alpha bCo');
    const w2 = fromSave(decodeSave(encodeSave(toSave(w)))); expect(w2.forms.get(id)!.name).toBe('Alpha bCo'); expect(w2.formNext).toBe(w.formNext);
    w.str[b] = 0; w.str[c] = 0; run(w, 12); expect(w.forms.size).toBe(0);
  });
  it('Swap trades two units between companies at one place, and refuses apart or regrouping ones', () => {
    const w = world(); const u = [0, 1, 2, 3, 4, 5].map(() => spawn(w, INF));
    enqueue(w, { type: 'group', owner: 0, units: [u[0]!, u[1]!, u[2]!], ech: 1 }); enqueue(w, { type: 'group', owner: 0, units: [u[3]!, u[4]!, u[5]!], ech: 1 }); step(w);
    enqueue(w, { type: 'swap', owner: 0, a: u[0]!, b: u[3]! }); step(w); expect(formOf(w, u[0]!)!.units).toContain(u[1]!); // still regrouping: refused
    run(w, 310);
    enqueue(w, { type: 'swap', owner: 0, a: u[0]!, b: u[3]! }); step(w);
    expect(formOf(w, u[0]!)!.units).toContain(u[4]!); expect(formOf(w, u[0]!)!.units).not.toContain(u[1]!); expect(formOf(w, u[3]!)!.units).toContain(u[1]!);
    expect(formOf(w, u[0]!)!.units.length).toBe(3); expect(formOf(w, u[3]!)!.ready).toBeGreaterThan(w.tick);
    run(w, 310); const far = spawn(w, INF, 2); enqueue(w, { type: 'group', owner: 0, units: [far, spawn(w, INF, 2)], ech: 1 }); step(w); run(w, 310);
    enqueue(w, { type: 'swap', owner: 0, a: u[1]!, b: far }); step(w); expect(formOf(w, u[1]!)!.units).not.toContain(far); // apart: refused
  });
  it('Organise moves a unit between companies, keeps the rules and undoes a refused move', () => {
    const w = world(); const u = [0, 1, 2, 3, 4].map(() => spawn(w, INF));
    enqueue(w, { type: 'group', owner: 0, units: [u[0]!, u[1]!, u[2]!], ech: 1 }); step(w);
    enqueue(w, { type: 'group', owner: 0, units: [u[3]!, u[4]!], ech: 1 }); step(w); run(w, 310);
    enqueue(w, { type: 'assign', owner: 0, unit: u[2]!, to: u[3]! }); step(w);
    expect(formOf(w, u[3]!)!.units.length).toBe(3); expect(formOf(w, u[0]!)!.units.length).toBe(2);
    run(w, 310);
    enqueue(w, { type: 'assign', owner: 0, unit: u[1]!, to: -1 }); step(w); // company of 2 loses one: dissolved
    expect(formOf(w, u[0]!)).toBeUndefined(); expect(formOf(w, u[1]!)).toBeUndefined();
    const before = w.forms.size;
    enqueue(w, { type: 'assign', owner: 0, unit: u[0]!, to: u[3]! }); step(w); // joins the 3rd: 4 units, allowed
    expect(formOf(w, u[3]!)!.units.length).toBe(4); run(w, 310);
    enqueue(w, { type: 'assign', owner: 0, unit: u[1]!, to: u[3]! }); step(w); // full: refused, nothing changes
    expect(formOf(w, u[3]!)!.units.length).toBe(4); expect(w.forms.size).toBe(before);
    expect(snapshot(w, 0).refused.length).toBeGreaterThan(0);
  });
  it('Tidy up turns 20 loose units into 5 companies, 2 battalions and 1 brigade, and keeps a lone unit loose', () => {
    expect(tidyPlan([['a', [1]]])).toEqual({ companies: [], battalions: [], brigades: [], loose: [1] });
    const w = world(); const u = Array.from({ length: 21 }, (_, k) => spawn(w, k < 20 ? INF : ARM));
    enqueue(w, { type: 'tidy', owner: 0, node: 0 }); step(w);
    const fs = [...w.forms.values()];
    expect(fs.filter((f) => f.ech === 1).length).toBe(5); expect(fs.filter((f) => f.ech === 2).length).toBe(2); expect(fs.filter((f) => f.ech === 3).length).toBe(1);
    expect(topOf(w, u[0]!)!.ech).toBe(3); expect(topOf(w, u[0]!)!.units.length).toBe(20); expect(formOf(w, u[20]!)).toBeUndefined();
    expect(topOf(w, u[0]!)!.mixed).toBe(false);
    enqueue(w, { type: 'tidy', owner: 0, node: 0 }); step(w); expect(snapshot(w, 0).refused.length).toBeGreaterThan(0);
  });
});
