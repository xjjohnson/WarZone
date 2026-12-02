/** Alerts and the inbox (Phase 6.1): a short list of what happened, with the place to look at, and the rule for slowing time when something needs you. */
export type NoteKind = 'battle' | 'contact' | 'assault' | 'capital' | 'info';
export interface Note { id: number; at: number; kind: NoteKind; text: string; x?: number; y?: number; read: boolean }
export const MAX_NOTES = 60;

export class Inbox {
  notes: Note[] = []; private next = 1;
  /** Add a note (newest first). `at` is game seconds. */
  add(at: number, kind: NoteKind, text: string, x?: number, y?: number): Note {
    const n: Note = { id: this.next++, at, kind, text, read: false }; if (x !== undefined && y !== undefined && Number.isFinite(x) && Number.isFinite(y)) { n.x = x; n.y = y; }
    this.notes.unshift(n); if (this.notes.length > MAX_NOTES) this.notes.length = MAX_NOTES; return n;
  }
  unread(): number { let c = 0; for (const n of this.notes) if (!n.read) c++; return c; }
  markRead(): void { for (const n of this.notes) n.read = true; }
}

/** The fastest speed each kind of alert allows before time is slowed: contacts 15:1, fights 4:1, an assault or a lost capital 1:1. */
export const SLOW_CAP: Record<NoteKind, number> = { contact: 15, battle: 4, assault: 1, capital: 1, info: Infinity };
/** The ratio to slow to when an alert of this kind arrives at `ratio` (0 is paused), or null when no change is needed. */
export function autoSlowTo(ratio: number, kind: NoteKind): number | null { const cap = SLOW_CAP[kind]; return ratio > cap ? cap : null; }
/** Clock text for a note: game time of day. */
export const clockText = (seconds: number): string => `${String(Math.floor((seconds % 86400) / 3600)).padStart(2, '0')}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')}`;
