import { describe, expect, it } from 'vitest';
import { makeGraph } from '@frontline/data';
import type { Snapshot } from '@frontline/sim';
import { etaText, marchPoints, placeCardBody, placeCardHtml, placeWord, placeLevel, hpColor, hpWord, drawHp, drawBattle, drawFallen, drawBanner, FALLEN_TICKS } from './present';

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

describe('health and battle marks', () => {
  it('colours and words follow one rule: green above half, amber above a quarter, red below', () => {
    expect([100, 51, 50, 26, 25, 3].map(hpColor)).toEqual(['#3ccf6e', '#3ccf6e', '#f2b631', '#f2b631', '#ef4b3c', '#ef4b3c']);
    expect([100, 70, 40, 10].map(hpWord)).toEqual(['Strong', 'Worn', 'Battered', 'Nearly gone']);
  });
  it('the drawing helpers paint without a font or image and fade a fallen mark out', () => {
    const calls: string[] = [], c = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? () => ({ width: 40 }) : (...a: unknown[]) => { calls.push(String(k)); return a; }), set: () => true }) as unknown as CanvasRenderingContext2D;
    drawHp(c, 10, 10, 60); drawBattle(c, 10, 10, { mine: [3, 220], foe: [2, 150], next: 900 }); drawBanner(c, 10, 10, { col: '#fff', edge: '#fff', letter: 'F', str: 40, fuel: 90, broken: false, moving: false, known: true, ghost: false, hp: 40, engaged: true });
    expect(calls.filter((k) => k === 'fillRect').length).toBeGreaterThan(3);
    calls.length = 0; drawFallen(c, 5, 5, FALLEN_TICKS, '#888'); expect(calls.length).toBe(0); // fully faded: nothing drawn
    drawFallen(c, 5, 5, 10, '#888'); expect(calls.length).toBeGreaterThan(0);
  });
  const parts = { name: 'Austin', enter: '<button data-enter="1">Enter compound</button>', integrity: 40, taking: true, holder: 'you' as const, holderText: 'Yours', role: 'Core city.', tab: 'info' as const, bars: [['Integrity', 40, '40 %']] as [string, number, string][], infoRows: '<tr><td>Kind</td></tr>', infoNote: 'info note', statusRows: '<tr><td>Queue</td></tr>', groups: [['Build', '<button data-struct="1:2">B</button>'], ['Cancel training', '']] as [string, string][], statusNote: 'status note' };
  it('restyled card: integrity bar, holder, role and Info / Status tabs like the unit card', () => {
    const info = placeCardHtml(parts);
    expect(info).toContain('data-ptab="info"'); expect(info).toContain('data-ptab="status"'); expect(info).toContain('Being taken'); expect(info).toContain('Badly damaged');
    expect(info.indexOf('data-enter')).toBeLessThan(info.indexOf('data-ptab'));
    expect(info).toContain('info note'); expect(info).not.toContain('data-struct');
    const st = placeCardHtml({ ...parts, tab: 'status' });
    expect(st).toContain('data-struct'); expect(st).toContain('status note'); expect(st).not.toContain('Cancel training'); expect(st).not.toContain('info note');
    expect(placeWord(100)).toBe('Whole'); expect(placeWord(10)).toBe('In ruins');
  });
});
