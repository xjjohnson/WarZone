import { describe, expect, it } from 'vitest';
import { F_BUILT, F_TRAINED, F_GAINED, F_LOST, F_BATTLE, F_MISSION, F_RESEARCHED, type FeedItem } from '@frontline/sim';
import { awaySummary, feedText, newsRows, unseen } from './news';

const place = (n: number): string => 'Place' + n, nation = (n: number): string => 'Nation' + n;
const fi = (kind: number, tick: number, node = -1, a = 0, b = 0): FeedItem => ({ tick, kind, owner: 0, node, a, b });

describe('news feed', () => {
  it('words each kind and names the place', () => {
    expect(feedText(fi(F_BUILT, 1, 4, 0, 1), place, nation)).toMatch(/built at Place4/);
    expect(feedText(fi(F_BUILT, 1, 4, 0, 3), place, nation)).toMatch(/upgraded to level 3/);
    expect(feedText(fi(F_TRAINED, 1, 4, 0), place, nation)).toMatch(/trained at Place4/);
    expect(feedText(fi(F_GAINED, 1, 4, 2), place, nation)).toBe('Place4 is yours (from Nation2)');
    expect(feedText(fi(F_LOST, 1, 4, 2), place, nation)).toBe('Place4 was lost to Nation2');
    expect(feedText(fi(F_BATTLE, 1, -1, -1, 3), place, nation)).toBe('Fight lost after 3 rounds');
    expect(feedText(fi(F_MISSION, 1, -1, 25), place, nation)).toBe('Mission done: $25M paid');
  });
  it('lists newest first, merges world news and filters by category', () => {
    const feed = [fi(F_BUILT, 10, 1), fi(F_LOST, 30, 2, 1), fi(F_BATTLE, 20, -1, 1, 2)];
    const rows = newsRows(feed, [{ tick: 25, text: 'A and B are at war' }, { tick: 5, text: '' }], place, nation);
    expect(rows.map((r) => r.tick)).toEqual([30, 25, 20, 10]);
    expect(newsRows(feed, [{ tick: 25, text: 'x' }], place, nation, 3).map((r) => r.cat)).toEqual(['fights']);
    expect(newsRows(feed, [{ tick: 25, text: 'x' }], place, nation, 4).map((r) => r.cat)).toEqual(['world']);
    expect(unseen(rows, 20)).toBe(2);
  });
  it('sums up what happened while away and leaves out what did not', () => {
    const feed = [fi(F_BUILT, 1, 1, 0, 1), fi(F_BUILT, 2, 1, 0, 2), fi(F_TRAINED, 3, 1, 0), fi(F_TRAINED, 4, 1, 0), fi(F_RESEARCHED, 5, -1, 0), fi(F_MISSION, 6, -1, 30), fi(F_GAINED, 7, 9, 3), fi(F_BATTLE, 8, -1, 1, 4)];
    const s = Object.fromEntries(awaySummary(feed, place));
    expect(s['Built']).toMatch(/^2 structure jobs finished/); expect(s['Trained']).toMatch(/^2 units: 2 x /); expect(s['Missions']).toMatch(/\$30M/);
    expect(s['Places gained']).toBe('Place9'); expect(s['Fights']).toBe('1 fight: 1 won, 0 lost, 0 drawn'); expect(s['Places lost']).toBeUndefined();
    expect(awaySummary([], place)).toEqual([]);
  });
});
