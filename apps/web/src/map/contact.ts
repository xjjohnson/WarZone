// The enemy detail card (sensors S1, `docs/SENSORS-AND-COUNTERS.md` section 5): tap a contact on the map to see what your
// sensors know about it, how sure they are, where it is heading and what it could have done since. Only contacts are
// used here, never the true unit.
import { KINDS, trackOf, compassOf, IDENTIFIED, CLASSIFIED, type Contact, type Track } from '@frontline/sim';

export const CAT_NAMES = ['Supply or support', 'Armour', 'Infantry', 'Recon', 'Aircraft', 'Air defence or radar', 'Ships', 'Missile'] as const;
const ago = (s: number): string => (s < 90 ? 'just now' : s < 5400 ? `${Math.round(s / 60)} min ago` : `${(s / 3600).toFixed(1)} h ago`);
const km = (m: number): string => (m >= 10000 ? `${Math.round(m / 1000)} km` : `${(m / 1000).toFixed(1)} km`);
const eta = (s: number): string => (s < 5400 ? `${Math.max(1, Math.round(s / 60))} min` : `${(s / 3600).toFixed(1)} h`);

/** What your sensors call a contact: its type once identified, its category once classified, else Unknown contact. */
export const contactName = (c: Contact): string => (c.level >= IDENTIFIED ? (KINDS[c.kind]?.name ?? 'Enemy unit') : c.level >= CLASSIFIED ? (CAT_NAMES[c.cat] ?? 'Enemy contact') : 'Unknown contact');

/** The nearest contact within `maxPx` of a tap, or null. `X` and `Y` map game metres to screen pixels. */
export function contactAt(cs: readonly Contact[], sx: number, sy: number, X: (x: number) => number, Y: (y: number) => number, maxPx = 28): Contact | null {
  let best: Contact | null = null, bd = maxPx;
  for (const c of cs) { const d = Math.hypot(X(c.x) - sx, Y(c.y) - sy); if (d < bd) { bd = d; best = c; } }
  return best;
}

/** What made the last sighting, in the player's words. */
export function seenBy(c: Contact): string {
  const b = c.by;
  if (b === undefined) return 'your sensors';
  if (b >= 0) return `your ${(KINDS[b]?.name ?? 'unit').toLowerCase()}`;
  return b === -1 ? 'a place of yours (its eyes or radar)' : b === -2 ? 'the locals (rough reports)' : b === -3 ? 'your listening gear (it heard the radio or radar)' : 'a county report (vague)';
}
export function qualityWhy(level: number): string {
  return level >= IDENTIFIED ? 'Identified: close enough to tell the exact type.' : level >= CLASSIFIED ? 'Classified: it is a kind of thing, but the type is not clear yet. Move a recon unit closer.' : 'Detected: something is there and that is all. A better or closer sensor tells you more.';
}
export interface CardCtx {
  seconds: number; tick: number;
  placeName: (node: number) => string;
  /** Candidate destinations [node, x, y]: named places. */
  places: Iterable<readonly [number, number, number]>;
  ownerName: (n: number) => string;
  /** Your nearest free recon unit, if any: id, name and its distance in metres. */
  recon?: { id: number; name: string; distM: number } | null;
  /** How many of your ground units were picked before the contact was tapped (they are who Attack sends). */
  attackers: number;
  /** Artillery among the picked units: the Target button aims them at this contact. */
  guns?: number;
}
export function contactTrack(c: Contact, o: Pick<CardCtx, 'tick' | 'places'>): Track | null { return trackOf(c, o.tick, o.places); }

export function contactCard(c: Contact, o: CardCtx): { html: string; acts: string } {
  const row = (k: string, v: string): string => `<tr><td class="k">${k}</td><td>${v}</td></tr>`;
  const age = Math.max(0, o.seconds - c.t * 6), tr = contactTrack(c, o);
  const title = contactName(c);
  const rows: string[] = [row('Last seen', ago(age)), row('Seen by', seenBy(c)), row('Quality', ['', 'Detected', 'Classified', 'Identified'][c.level] ?? '')];
  if (c.level >= IDENTIFIED && c.owner >= 0) rows.push(row('Belongs to', o.ownerName(c.owner)));
  if (tr) {
    rows.push(row('Moving', tr.moving ? `${compassOf(tr.heading)} at about ${tr.kmh} km/h` : 'not moving'));
    if (tr.dest) rows.push(row('Probably heading to', `${o.placeName(tr.dest.node)}, ${km(tr.dest.distM)} away, in about ${eta(tr.dest.etaS)}`));
    else if (tr.moving) rows.push(row('Probably heading to', c.level >= IDENTIFIED ? 'no place in line, it may be crossing country' : 'not known: only an identified contact gives a guess'));
    if (age >= 90) rows.push(row('Could be anywhere within', km(tr.reachM)));
  } else rows.push(row('Moving', 'not known: it needs two sightings a little apart. Reports from the locals give no heading.'));
  const why = `${qualityWhy(c.level)} ${age >= 90 ? 'This is where it was; it has moved on since, and the dashed ring shows how far it could have got. ' : ''}${tr?.dest ? 'The destination is a guess from its heading, not an order you can read.' : ''}`;
  const tgt = (o.guns ?? 0) > 0 ? `<button class="blow" data-ctarget="${c.unit}">Target with ${o.guns} gun${o.guns === 1 ? '' : 's'}</button> ` : '';
  const atk = o.attackers > 0 ? `<button class="blow" data-cattack="${c.unit}">Attack with ${o.attackers} unit${o.attackers === 1 ? '' : 's'}</button> ` : '';
  const acts = tgt + atk + (o.recon ? `<button class="blow" data-crecon="${o.recon.id}:${c.unit}">Send ${o.recon.name} (${km(o.recon.distM)} away)</button>` : '');
  return { html: `<h3>${title}</h3><table>${rows.join('')}</table><span class="k">${why}${o.recon ? '' : ' You have no free recon unit to send.'}${o.attackers > 0 ? ' Attack sends the units you had picked: they follow where it was last seen and fight when they meet it.' : ' To attack it, pick your ground units first, then tap the contact.'}${(o.guns ?? 0) > 0 ? ' Target makes the artillery you picked shoot this one from where it stands, whenever a spotter holds it in reach.' : ''}</span>`, acts };
}

/** On the map: a ring on the selected contact, an arrow along its heading, a dashed line to a guessed destination and the could-be-anywhere ring. */
export function drawContactSel(ctx: CanvasRenderingContext2D, x: number, y: number, tr: Track | null, scale: number, dest: { x: number; y: number } | null): void {
  ctx.save();
  ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 18, 0, 7); ctx.stroke();
  if (tr && tr.reachM > 0) { const r = Math.min(tr.reachM * scale, 4000); if (r > 22) { ctx.setLineDash([5, 5]); ctx.strokeStyle = '#ff5a4daa'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); } }
  if (tr?.moving) {
    const a = (tr.heading * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a);
    ctx.setLineDash([]); ctx.strokeStyle = '#ff5a4d'; ctx.fillStyle = '#ff5a4d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x + dx * 20, y + dy * 20); ctx.lineTo(x + dx * 46, y + dy * 46); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + dx * 54, y + dy * 54); ctx.lineTo(x + dx * 42 - dy * 6, y + dy * 42 + dx * 6); ctx.lineTo(x + dx * 42 + dy * 6, y + dy * 42 - dx * 6); ctx.closePath(); ctx.fill();
    if (dest) { ctx.setLineDash([8, 6]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(dest.x, dest.y); ctx.stroke(); }
  }
  ctx.restore();
}
