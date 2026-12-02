import { describe, expect, it } from 'vitest';
import { makeGraph } from '@frontline/data';
import type { Snapshot } from '@frontline/sim';
import { etaText, marchPoints, placeCardBody, placeLevel } from './present';

const KM = 1000;
const g = makeGraph([[0, 0], [10 * KM, 0], [20 * KM, 0], [30 * KM, 0]], [{ a: 0, b: 1, speed: 80 }, { a: 1, b: 2, speed: 80 }, { a: 2, b: 3, speed: 80 }]);
const snap = (over: Partial<Snapshot>): Snapshot => ({ pos: Float32Array.from([4 * KM, 0]), dest: Int32Array.from([3]), rtOff: Int32Array.from([0, 3]), rtEdges: Int32Array.from([0, 1, 2]), goal: Float32Array.from([NaN, NaN]), ...over }) as unknown as Snapshot;

describe('march presentation', () => {
  it('a road march runs from the unit through the remaining edges to the destination', () => {
    const p = marchPoints(g, snap({}), 0);
    expect(p[0]).toEqual([4 * KM, 0]);
    expect(p[p.length - 1]).toEqual([30 * KM, 0]);
    // never doubles back: x only grows
    for (let k = 1; k < p.length; k++) expect(p[k]![0]).toBeGreaterThanOrEqual(p[k - 1]![0]);
  });
  it('a march in the other direction is walked backwards', () => {
    const s = snap({ pos: Float32Array.from([26 * KM, 0]), dest: Int32Array.from([0]), rtEdges: Int32Array.from([2, 1, 0]) });
    const p = marchPoints(g, s, 0);
    expect(p[p.length - 1]).toEqual([0, 0]);
    for (let k = 1; k < p.length; k++) expect(p[k]![0]).toBeLessThanOrEqual(p[k - 1]![0]);
  });
  it('a free mover draws a straight line to its goal and an idle unit draws nothing', () => {
    expect(marchPoints(g, snap({ rtOff: Int32Array.from([0, 0]), goal: Float32Array.from([9 * KM, 5 * KM]) }), 0)).toEqual([[4 * KM, 0], [9 * KM, 5 * KM]]);
    expect(marchPoints(g, snap({ rtOff: Int32Array.from([0, 0]) }), 0)).toEqual([]);
  });
  it('writes arrival times plainly', () => {
    expect(etaText(20)).toBe('<1 min'); expect(etaText(25 * 60)).toBe('25 min'); expect(etaText(3 * 3600 + 5 * 60)).toBe('3 h 05 min'); expect(etaText(50 * 3600)).toBe('2 d 2 h');
  });
  it('level comes from the command post, else the best ordinary structure', () => {
    expect(placeLevel(undefined)).toBe(0);
    const lv = Array(22).fill(0); lv[0] = 2;
    expect(placeLevel({ levels: lv } as never)).toBe(2);
    lv[8] = 3; expect(placeLevel({ levels: lv } as never)).toBe(3);
  });
});

describe('place card', () => {
  it('puts Enter compound before the long table so it stays on screen', () => {
    const html = placeCardBody('Austin', '<button data-enter="1">Enter compound</button>', '<tr><td>x</td></tr>'.repeat(30), 'notes');
    expect(html.indexOf('data-enter')).toBeLessThan(html.indexOf('<table>'));
    expect(placeCardBody('Elgin', '', '', 'n')).not.toContain('class="pri"');
  });
});
