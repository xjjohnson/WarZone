import { describe, expect, it, vi } from 'vitest';
import { loadAway, saveAway, alertText, dueTimes, PageScheduler, briefingHtml, AWAY_DEFAULTS } from './away';

const mem = (): { getItem(k: string): string | null; setItem(k: string, v: string): void } => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; };
const place = (n: number): string => 'Place' + n, nation = (n: number): string => 'Nation' + n;

describe('Away settings', () => {
  it('start Live with a 12 hour cap and alerts off, round trip, and survive junk or blocked storage', () => {
    const s = mem(); expect(loadAway(s)).toEqual(AWAY_DEFAULTS);
    saveAway({ live: false, capHours: 24, alerts: true }, s); expect(loadAway(s)).toEqual({ live: false, capHours: 24, alerts: true });
    s.setItem('frontline_away', '{"capHours":5}'); expect(loadAway(s).capHours).toBe(12);
    s.setItem('frontline_away', 'junk'); expect(loadAway(s)).toEqual(AWAY_DEFAULTS);
    expect(loadAway(null)).toEqual(AWAY_DEFAULTS); expect(() => saveAway(AWAY_DEFAULTS, null)).not.toThrow();
  });
});
describe('alerts', () => {
  it('names the place and the nation', () => {
    expect(alertText({ tick: 5, kind: 'assault', node: 3, nation: 1 }, place, nation)).toBe('Your base is under assault: Place3.');
    expect(alertText({ tick: 5, kind: 'ultimatum', node: -1, nation: 2 }, place, nation)).toBe('An ultimatum has been sent to you (Nation2).');
  });
  it('times alerts at 1:1 from now, drops contacts, and keeps them in order', () => {
    const due = dueTimes(1000, 100, [{ tick: 700, kind: 'war', node: -1, nation: 1 }, { tick: 110, kind: 'contact', node: -1, nation: 1 }, { tick: 160, kind: 'mobilize', node: -1, nation: 1 }], (a) => a.kind);
    expect(due.map((d) => d.text)).toEqual(['mobilize', 'war']); expect(due[0]?.atMs).toBe(1000 + 60 * 6000); expect(due[1]?.atMs).toBe(1000 + 600 * 6000);
  });
  it('the page scheduler fires each alert once, skips the past, and cancels', () => {
    vi.useFakeTimers(); const shown: string[] = []; const now = 0; const sch = new PageScheduler((t) => shown.push(t), () => now + Date.now());
    const mk = (atMs: number, text: string) => ({ atMs, item: { tick: 1, kind: 'war' as const, node: -1, nation: 1 }, text });
    const t0 = Date.now();
    sch.schedule([mk(t0 + 1000, 'a'), mk(t0 + 5000, 'b'), mk(t0 - 5, 'old')]);
    expect(sch.pending).toBe(2); vi.advanceTimersByTime(1000); expect(shown).toEqual(['a']);
    sch.cancel(); vi.advanceTimersByTime(10000); expect(shown).toEqual(['a']); vi.useRealTimers();
  });
});
describe('briefing', () => {
  it('says what passed and what held', () => {
    const h = briefingHtml({ ticks: 7200, items: [{ tick: 9, kind: 'assault', node: 4, nation: 1 }], heldFire: 1, units: [10, 8], funds: [100, 140] }, place, nation, true);
    expect(h).toContain('12.0 hours'); expect(h).toContain('10 → 8 (2 lost)'); expect(h).toContain('+$40M'); expect(h).toContain('Attacks held back'); expect(h).toContain('under assault: Place4');
    expect(briefingHtml({ ticks: 30, items: [], heldFire: 0, units: [1, 1], funds: [0, 0] }, place, nation, false)).toContain('Nothing needed you');
  });
  it('adds what got done while away to the briefing', () => {
    const h = briefingHtml({ ticks: 600, items: [], heldFire: 0, units: [1, 1], funds: [0, 0], summary: [['Built', '2 structure jobs finished'], ['Trained', '3 units']] }, (n) => 'P' + n, (n) => 'N' + n, false);
    expect(h).toContain('<td>Built</td><td>2 structure jobs finished</td>'); expect(h).toContain('data-opennews');
  });
});
