import { describe, expect, it } from 'vitest';
import { Inbox, MAX_NOTES, autoSlowTo, clockText, inboxRows, dayLabel } from './inbox';

describe('inbox', () => {
  it('keeps newest first, counts unread and caps its length', () => {
    const b = new Inbox(); b.add(10, 'info', 'a'); b.add(20, 'battle', 'b', 5, 6);
    expect(b.notes[0]?.text).toBe('b'); expect(b.notes[0]?.x).toBe(5); expect(b.unread()).toBe(2);
    b.markRead(); expect(b.unread()).toBe(0);
    for (let i = 0; i < MAX_NOTES + 10; i++) b.add(i, 'info', 'x'); expect(b.notes.length).toBe(MAX_NOTES);
  });
  it('slows time only when it is faster than the alert allows, and never un-pauses', () => {
    expect(autoSlowTo(240, 'contact')).toBe(15); expect(autoSlowTo(15, 'contact')).toBeNull();
    expect(autoSlowTo(60, 'battle')).toBe(4); expect(autoSlowTo(4, 'battle')).toBeNull();
    expect(autoSlowTo(15, 'assault')).toBe(1); expect(autoSlowTo(0, 'capital')).toBeNull(); expect(autoSlowTo(240, 'info')).toBeNull();
  });
  it('counts only unread notes that can need you, and lists by tab and kind', () => {
    const b = new Inbox(); const a = b.add(1, 'info', 'a'); const c = b.add(2, 'assault', 'c'); b.add(3, 'contact', 'd');
    expect(b.needs().length).toBe(2); b.markOne(c.id); expect(b.needs().length).toBe(1); expect(a.read).toBe(false);
    expect(inboxRows(b.notes, 'needs').map((n) => n.text)).toEqual(['d']);
    expect(inboxRows(b.notes, 'all', 1).map((n) => n.text)).toEqual(['c']); expect(inboxRows(b.notes, 'all', 0).length).toBe(3);
  });
  it('names days', () => { expect(dayLabel(100, 200)).toBe('Today'); expect(dayLabel(100, 86400 + 5)).toBe('Yesterday'); expect(dayLabel(100, 3 * 86400)).toBe('Day 1'); });
  it('formats game time', () => { expect(clockText(3600 * 2 + 36 * 60)).toBe('02:36'); });
});
