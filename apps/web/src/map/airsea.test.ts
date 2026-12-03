import { describe, expect, it } from 'vitest';
import type { Snapshot } from '@frontline/sim';
import { airSeaRows, airSeaActs, baseRows, sortieNote } from './airsea';

const snap = (kind: number, air: Partial<Snapshot['air']>, extra: Partial<Snapshot> = {}): Snapshot => ({
  kind: Uint8Array.of(kind), fuel: Float32Array.of(60),
  air: { st: Uint8Array.of(0), home: Int32Array.of(3), m: Uint8Array.of(0), band: Uint8Array.of(1), passes: Uint8Array.of(3), bingo: Float32Array.of(20), naval: Uint8Array.of(0), navalNode: Int32Array.of(-1), docked: Int32Array.of(-1), ...air },
  bases: [], sortieLog: [], ...extra,
}) as unknown as Snapshot;
const name = (n: number): string => `Place ${n}`;

describe('air and naval parts of the map screen', () => {
  it('a parked fighter shows its base, sortie state and the order buttons', () => {
    const s = snap(7, {});
    expect(airSeaRows(s, 0, name)).toContain('Place 3'); expect(airSeaRows(s, 0, name)).toContain('Parked');
    const a = airSeaActs(s, 0, null); expect(a).toContain('data-air="patrol"'); expect(a).toContain('data-air="strike"'); expect(a).not.toContain('data-air="rtb"');
    expect(a).toContain('data-air="band:0"');
  });
  it('an aircraft out on a mission shows fuel against its Bingo line and a Return button', () => {
    const s = snap(8, { st: Uint8Array.of(2), m: Uint8Array.of(2) });
    expect(airSeaRows(s, 0, name)).toContain('heads home at 20 %'); expect(airSeaActs(s, 0, 'strike')).toContain('Tap a target'); expect(airSeaActs(s, 0, null)).toContain('data-air="rtb"');
  });
  it('an aircraft with no base says how to get one', () => { expect(airSeaRows(snap(7, { st: Uint8Array.of(255) }), 0, name)).toContain('None yet'); expect(airSeaActs(snap(7, { st: Uint8Array.of(255) }), 0, null)).toBe(''); });
  it('a ship shows its harbour, reach and naval orders', () => {
    const s = snap(39, { docked: Int32Array.of(5) });
    const r = airSeaRows(s, 0, name); expect(r).toContain('Docked at Place 5'); expect(r).toContain('100 km'); expect(r).toContain('Needs harbour level</td><td>3');
    expect(airSeaActs(s, 0, null)).toContain('data-air="bombard"'); expect(airSeaActs(s, 0, null)).not.toContain('data-air="port"');
    expect(airSeaActs(snap(12, {}), 0, null)).not.toContain('bombard'); // a submarine has no guns for the shore
  });
  it('a place card shows the air base and harbour lines', () => {
    const s = snap(7, {}, { bases: [9, 4, 6, 0.5, 2, 8, 1, 0] });
    const r = baseRows(s, 9); expect(r).toContain('6 aircraft based'); expect(r).toContain('crowded'); expect(r).toContain('twice as long'); expect(r).toContain('Level 2, 1 of 8'); expect(baseRows(s, 1)).toBe('');
  });
  it('a sortie report reads as one Inbox line', () => { expect(sortieNote({ tick: 1, unit: 0, kind: 8, m: 2, text: 'Bombing run on a place.', dmg: 5, lost: false })).toBe('Bomber: Bombing run on a place.'); });
});
