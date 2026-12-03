/** The News feed (Phase 6.1 follow-up): routine events in plain words, kept apart from the Inbox bell, which is only for what needs you. Pure parts, so they can be tested without a browser. */
import { F_BUILT, F_TRAINED, F_RESEARCHED, F_MISSION, F_GAINED, F_LOST, F_BATTLE, STRUCTURES, KINDS, TECHS, type FeedItem } from '@frontline/sim';

export type NewsCat = 'progress' | 'places' | 'fights' | 'world';
/** The filter chips: label and the categories each one shows (an empty list shows all). */
export const NEWS_FILTERS: { name: string; cats: NewsCat[] }[] = [{ name: 'All', cats: [] }, { name: 'Progress', cats: ['progress'] }, { name: 'Places', cats: ['places'] }, { name: 'Fights', cats: ['fights'] }, { name: 'World', cats: ['world'] }];
export interface NewsRow { tick: number; cat: NewsCat; text: string; /** Place to show on the map, or -1. */ node: number; /** Map position for a fight (metres), when there is one. */ x?: number; y?: number }
const CAT_OF: Record<number, NewsCat> = { [F_BUILT]: 'progress', [F_TRAINED]: 'progress', [F_RESEARCHED]: 'progress', [F_MISSION]: 'progress', [F_GAINED]: 'places', [F_LOST]: 'places', [F_BATTLE]: 'fights' };
const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 's'}`;
const money = (v: number): string => '$' + (v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString()) + 'M';

/** One feed item in plain words. */
export function feedText(f: FeedItem, place: (n: number) => string, nation: (n: number) => string): string {
  const where = f.node >= 0 ? place(f.node) : '';
  switch (f.kind) {
    case F_BUILT: return `${STRUCTURES[f.a]?.name ?? 'A structure'} ${f.b > 1 ? 'upgraded to level ' + f.b : 'built'}${where ? ' at ' + where : ''}`;
    case F_TRAINED: return `${KINDS[f.a]?.name ?? 'A unit'} trained${where ? ' at ' + where : ''}`;
    case F_RESEARCHED: return `Research finished: ${TECHS[f.a]?.name ?? 'a technology'}`;
    case F_MISSION: return `Mission done: ${money(f.a)} paid`;
    case F_GAINED: return `${where || 'A place'} is yours${f.a >= 0 ? ' (from ' + nation(f.a) + ')' : ''}`;
    case F_LOST: return `${where || 'A place'} was lost${f.a >= 0 ? ' to ' + nation(f.a) : ''}`;
    case F_BATTLE: return `Fight ${f.a > 0 ? 'won' : f.a < 0 ? 'lost' : 'ended in a draw'} after ${plural(f.b, 'round')}`;
    default: return 'Something happened';
  }
}

/** Everything the News screen lists, newest first: your own feed plus the world news (diplomacy). `world` maps a snapshot news item to its text. */
export function newsRows(feed: FeedItem[], world: { tick: number; text: string }[], place: (n: number) => string, nation: (n: number) => string, filter = 0): NewsRow[] {
  const cats = NEWS_FILTERS[filter]?.cats ?? [];
  const rows: NewsRow[] = [];
  for (const f of feed) { const cat = CAT_OF[f.kind] ?? 'progress'; const r: NewsRow = { tick: f.tick, cat, text: feedText(f, place, nation), node: f.node }; if (f.x !== undefined && f.y !== undefined) { r.x = f.x; r.y = f.y; } rows.push(r); }
  for (const n of world) if (n.text) rows.push({ tick: n.tick, cat: 'world', text: n.text, node: -1 });
  return rows.filter((r) => !cats.length || cats.includes(r.cat)).sort((a, b) => b.tick - a.tick);
}

/** How many rows are newer than the last time the player looked. */
export const unseen = (rows: { tick: number }[], seen: number): number => rows.filter((r) => r.tick > seen).length;

/** The away summary: what the standing orders and production got done while the app was closed, as label and text rows (empty rows left out). */
export function awaySummary(feed: FeedItem[], place: (n: number) => string): [string, string][] {
  const out: [string, string][] = [];
  const names = (ids: number[], table: readonly { name: string }[]): string => { const c = new Map<number, number>(); for (const i of ids) c.set(i, (c.get(i) ?? 0) + 1); return [...c].sort((a, b) => a[0] - b[0]).map(([i, n]) => (n > 1 ? n + ' x ' : '') + (table[i]?.name ?? '?')).join(', '); };
  const of = (k: number): FeedItem[] => feed.filter((f) => f.kind === k);
  const built = of(F_BUILT), trained = of(F_TRAINED), tech = of(F_RESEARCHED), mis = of(F_MISSION), gain = of(F_GAINED), lost = of(F_LOST), btl = of(F_BATTLE);
  if (built.length) out.push(['Built', `${plural(built.length, 'structure job')} finished: ${names(built.map((f) => f.a), STRUCTURES)}`]);
  if (trained.length) out.push(['Trained', `${plural(trained.length, 'unit')}: ${names(trained.map((f) => f.a), KINDS)}`]);
  if (tech.length) out.push(['Research', tech.map((f) => TECHS[f.a]?.name ?? 'a technology').join(', ')]);
  if (mis.length) out.push(['Missions', `${plural(mis.length, 'mission')} done, ${money(mis.reduce((s, f) => s + f.a, 0))} paid`]);
  if (gain.length) out.push(['Places gained', gain.map((f) => place(f.node)).join(', ')]);
  if (lost.length) out.push(['Places lost', lost.map((f) => place(f.node)).join(', ')]);
  if (btl.length) { const won = btl.filter((f) => f.a > 0).length, bad = btl.filter((f) => f.a < 0).length; out.push(['Fights', `${plural(btl.length, 'fight')}: ${won} won, ${bad} lost, ${btl.length - won - bad} drawn`]); }
  return out;
}
