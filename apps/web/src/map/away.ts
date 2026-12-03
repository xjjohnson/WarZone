/** Away mode on the web (Phase 6.1, design 4 and 7.3): settings, the briefing on return, and alert timing. Pure parts, so they can be tested without a browser. */
import { AWAY_CAPS_H, AWAY_CAP_DEFAULT_H, TICK_SECONDS, type AlertItem } from '@frontline/sim';

export interface AwaySettings {
  /** Live: the world keeps running while the app is closed, up to the cap. Paused: it waits for you. */
  live: boolean;
  capHours: number;
  /** Phone alerts: a notification when something needs you. */
  alerts: boolean;
}
export const AWAY_DEFAULTS: AwaySettings = { live: true, capHours: AWAY_CAP_DEFAULT_H, alerts: false };
const KEY = 'frontline_away';

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const store = (): Store | null => { try { return localStorage; } catch { return null; } };
export function loadAway(s: Store | null = store()): AwaySettings {
  try {
    const o = JSON.parse(s?.getItem(KEY) ?? 'null') as Partial<AwaySettings> | null;
    if (!o) return { ...AWAY_DEFAULTS };
    return { live: o.live !== false, capHours: (AWAY_CAPS_H as readonly number[]).includes(o.capHours as number) ? (o.capHours as number) : AWAY_DEFAULTS.capHours, alerts: !!o.alerts };
  } catch { return { ...AWAY_DEFAULTS }; }
}
export function saveAway(a: AwaySettings, s: Store | null = store()): void { try { s?.setItem(KEY, JSON.stringify(a)); } catch { /* storage blocked: the setting lasts this visit only */ } }

const WORDS: Record<AlertItem['kind'], string> = {
  assault: 'Your base is under assault',
  lost: 'You lost a place',
  ultimatum: 'An ultimatum has been sent to you',
  mobilize: 'A neighbour is mobilizing against you',
  war: 'War has been declared on you',
  contact: 'Enemy forces have been seen',
};
/** Plain words for one alert moment, e.g. "Your base is under assault: Lampasas". */
export function alertText(a: AlertItem, place: (node: number) => string, nation: (n: number) => string): string {
  const where = a.node >= 0 ? ': ' + place(a.node) : '', who = a.nation >= 0 && a.kind !== 'assault' ? ' (' + nation(a.nation) + ')' : '';
  return WORDS[a.kind] + where + who + '.';
}
/** Alert kinds that are worth a phone notification (contacts stay in the inbox). */
export const NOTIFY_KINDS: readonly AlertItem['kind'][] = ['assault', 'lost', 'ultimatum', 'mobilize', 'war'];

export interface Due { atMs: number; item: AlertItem; text: string }
/** When each looked-ahead alert would fire in real time at 1:1 (the Away clock). `fromTick` is the tick the lookahead began at. */
export function dueTimes(nowMs: number, fromTick: number, items: AlertItem[], text: (a: AlertItem) => string): Due[] {
  return items.filter((a) => NOTIFY_KINDS.includes(a.kind)).map((a) => ({ atMs: nowMs + (a.tick - fromTick) * TICK_SECONDS * 1000, item: a, text: text(a) })).sort((x, y) => x.atMs - y.atMs);
}

/** Something that can show a notification at a time. The page version works while this page is alive in the background; the Android app will schedule real alarms from the same list. */
export interface Scheduler { schedule(due: Due[]): void; cancel(): void }
export class PageScheduler implements Scheduler {
  private timers: ReturnType<typeof setTimeout>[] = [];
  constructor(private show: (text: string) => void, private now: () => number = Date.now) {}
  schedule(due: Due[]): void {
    this.cancel();
    for (const d of due) { const wait = d.atMs - this.now(); if (wait >= 0 && wait < 2 ** 31 - 1) this.timers.push(setTimeout(() => this.show(d.text), wait)); }
  }
  cancel(): void { for (const t of this.timers) clearTimeout(t); this.timers = []; }
  get pending(): number { return this.timers.length; }
}

/** What the web page cannot do with the app closed, shown plainly in the Away card. */
export const ANDROID_NOTE = 'A web page cannot wake your phone once it is closed. Alerts here arrive only while this page is open in the background. Closed-app alerts are planned for the Android app, which will schedule exact local notifications from this same look-ahead list.';

export interface Brief { ticks: number; items: AlertItem[]; heldFire: number; units: [number, number]; funds: [number, number]; /** What got done meanwhile (label, text), from the News feed. */ summary?: [string, string][] }
const hrs = (ticks: number): string => { const h = (ticks * TICK_SECONDS) / 3600; return h >= 48 ? (h / 24).toFixed(1) + ' days' : h >= 1 ? h.toFixed(1) + ' hours' : Math.round(h * 60) + ' minutes'; };
/** The "While you were away" card: what passed, what was seen, and what held. */
export function briefingHtml(b: Brief, place: (node: number) => string, nation: (n: number) => string, capped: boolean): string {
  const lines = b.items.map((a) => '<div class="note ' + (a.kind === 'contact' ? 'contact' : 'assault') + '">' + alertText(a, place, nation) + '</div>').join('');
  const du = b.units[1] - b.units[0], df = Math.round(b.funds[1] - b.funds[0]);
  const rows = '<tr><td>Time passed</td><td>' + hrs(b.ticks) + (capped ? ' (the most Away mode runs)' : '') + '</td></tr>'
    + '<tr><td>Your units</td><td>' + b.units[0] + ' → ' + b.units[1] + (du < 0 ? ' (' + -du + ' lost)' : '') + '</td></tr>'
    + '<tr><td>Treasury</td><td>' + (df >= 0 ? '+' : '-') + '$' + Math.abs(df).toLocaleString() + 'M</td></tr>'
    + (b.summary ?? []).map(([k, v]) => '<tr><td>' + k + '</td><td>' + v + '</td></tr>').join('')
    + (b.heldFire ? '<tr><td>Attacks held back</td><td>' + b.heldFire + ' (Away rule: no attacks while you are away)</td></tr>' : '');
  return '<h3>While you were away</h3><table>' + rows + '</table>' + (lines || '<span class="k">Nothing needed you: your standing orders held and nobody moved against you.</span>') + '<p><button class="blow" data-opennews>Open the News</button></p>';
}
