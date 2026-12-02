/** The shared bottom sheet (interface redesign 3): one card pattern with three stops for units, groups, places and contacts. Pure helpers, so the stop rules are tested without a browser. */
export type Stop = 'peek' | 'half' | 'full';
/** A tap on the handle or the title goes up one stop, and from full back to peek. */
export const tapStop = (s: Stop): Stop => (s === 'peek' ? 'half' : s === 'half' ? 'full' : 'peek');
/** Pixels of drag (up is negative) that count as a deliberate move rather than a tap. */
export const DRAG_MIN = 28;
/** Where a drag of `dy` pixels leaves a sheet that was at `s`. A downward drag from peek closes it. */
export function dragStop(s: Stop, dy: number): Stop | 'close' {
  if (Math.abs(dy) < DRAG_MIN) return tapStop(s);
  const order: Stop[] = ['peek', 'half', 'full'], i = order.indexOf(s);
  if (dy < 0) return order[Math.min(2, i + (dy < -DRAG_MIN * 4 ? 2 : 1))] as Stop;
  return i === 0 ? 'close' : (order[Math.max(0, i - (dy > DRAG_MIN * 4 ? 2 : 1))] as Stop);
}
/** A new card about a thing on the map opens small so the map stays live; list-like cards (inbox, orders, intel) open at half. */
export const openStop = (about: 'thing' | 'list'): Stop => (about === 'thing' ? 'peek' : 'half');
