import { describe, expect, it } from 'vitest';
import { contactAt, contactCard, seenBy, type CardCtx } from './contact';
import type { Contact } from '@frontline/sim';

const base: Contact = { unit: 5, x: 1000, y: 1000, t: 100, level: 3, cat: 1, kind: 1, owner: 1, vx: 0, vy: 100, n: 3, by: 3 };
const ctx = (over: Partial<CardCtx> = {}): CardCtx => ({ seconds: 600, tick: 100, placeName: (n) => `Place ${n}`, places: [[7, 1000, 31000]], ownerName: () => 'Enemy', recon: null, attackers: 0, ...over });

describe('enemy detail card', () => {
  it('offers Attack with the units that were picked, and says how to get them when none were', () => {
    const on = contactCard(base, ctx({ attackers: 3 }));
    expect(on.acts).toContain('data-cattack="5"'); expect(on.acts).toContain('Attack with 3 units');
    const off = contactCard(base, ctx());
    expect(off.acts).not.toContain('data-cattack'); expect(off.html).toContain('pick your ground units first');
  });
  it('hits the nearest contact within reach of a tap', () => {
    const cs: Contact[] = [base, { ...base, unit: 6, x: 1010, y: 1000 }];
    expect(contactAt(cs, 1008, 1000, (x) => x, (y) => y)?.unit).toBe(6);
    expect(contactAt(cs, 1500, 1000, (x) => x, (y) => y)).toBeNull();
  });
  it('shows identity, speed, heading and the destination guess for an identified mover', () => {
    const c = contactCard(base, ctx());
    expect(c.html).toContain('Armoured column');
    expect(c.html).toContain('north at about 60 km/h');
    expect(c.html).toContain('Place 7, 30 km away, in about 30 min');
    expect(c.html).toContain('Seen by');
  });
  it('shows less for a blip: no type, no destination, and says why', () => {
    const c = contactCard({ ...base, level: 1, cat: -1, kind: -1, owner: -1 }, ctx());
    expect(c.html).toContain('Unknown contact');
    expect(c.html).not.toContain('Place 7');
    expect(c.html).toContain('something is there and that is all');
  });
  it('says a single sighting has no heading, offers a recon unit, and names the source', () => {
    const c = contactCard({ ...base, vx: undefined, vy: undefined, n: undefined, by: -2 }, ctx({ recon: { id: 3, name: 'Recon vehicle', distM: 12000 } }));
    expect(c.html).toContain('not known');
    expect(c.acts).toContain('data-crecon="3:5"');
    expect(seenBy({ ...base, by: 3 })).toBe('your recon vehicle');
    expect(seenBy({ ...base, by: -2 })).toBe('the locals (rough reports)');
  });
  it('shows the could-be-anywhere ring distance once the sighting is old', () => {
    expect(contactCard(base, ctx({ seconds: 6000, tick: 1000 })).html).toContain('Could be anywhere within');
  });
});
