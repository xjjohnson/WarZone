import { describe, expect, it } from 'vitest';
import { makeGraph } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, snapshot, toSave, fromSave, encodeSave, decodeSave, divisionUnits, type World } from './index.js';
import { formOf } from './formations.js';

const INF = 2, ARM = 1;
function world(): World {
  const g = makeGraph([[0, 0], [50000, 0]], [{ a: 0, b: 1, speed: 80 }]), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj: { start: new Uint32Array(3), edge: new Uint32Array(0) }, route: () => null }) as never);
  return w;
}
const spawn = (w: World, kind: number, owner = 0): number => { enqueue(w, { type: 'spawnAt', owner, node: 0, kind }); step(w); return w.count - 1; };
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };

describe('divisions', () => {
  it('every unit joins a division by arm; a new one starts when it is full', () => {
    const w = world(); const inf = Array.from({ length: 16 }, () => spawn(w, INF)), tank = spawn(w, ARM); run(w, 12);
    const s = snapshot(w, 0);
    expect(s.divs.length).toBe(3);
    expect(s.divs.map((d) => d.name)).toEqual(expect.arrayContaining(['1st Infantry Division', '2nd Infantry Division', '1st Armoured Division']));
    expect(s.unitDiv[inf[0]!]).not.toBe(s.unitDiv[inf[15]!]); expect(s.unitDiv[tank]).toBeGreaterThanOrEqual(0);
  });
  it('renames, moves a unit with its whole company, and saves', () => {
    const w = world(); const a = spawn(w, INF), b = spawn(w, INF), c = spawn(w, ARM); run(w, 12);
    enqueue(w, { type: 'group', owner: 0, units: [a, b], ech: 1 }); step(w); expect(formOf(w, a)).toBeDefined();
    const armDiv = snapshot(w, 0).unitDiv[c] as number;
    enqueue(w, { type: 'divMove', owner: 0, units: [a], div: armDiv }); step(w);
    expect(divisionUnits(w, armDiv).sort()).toEqual([a, b, c]); // the company went along
    enqueue(w, { type: 'divName', owner: 0, div: armDiv, name: ' Border <b>Division ' }); step(w);
    const r = fromSave(decodeSave(encodeSave(toSave(w))));
    expect(snapshot(r, 0).divs.find((d) => d.id === armDiv)!.name).toBe('Border bDivision');
    expect(divisionUnits(r, armDiv).length).toBe(3);
  });
  it('refuses a division that is not yours', () => {
    const w = world(); const a = spawn(w, INF), e = spawn(w, INF, 1); run(w, 12);
    const enemyDiv = snapshot(w, 1).unitDiv[e] as number;
    enqueue(w, { type: 'divMove', owner: 0, units: [a], div: enemyDiv }); step(w);
    expect(snapshot(w, 0).refused.length).toBeGreaterThan(0);
  });
});
