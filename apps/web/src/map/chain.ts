/** The chain of command of one unit, for the card: unit, company, battalion, brigade, division (design: army-management plan, group visibility). */
import type { Snapshot } from '@frontline/sim';
type Form = Snapshot['forms'][number];
export interface Rung { label: string; name: string; form: number; here: boolean }
/** Colours that tell groups apart on the map; a group keeps the one its id picks. */
export const GROUP_COLS = ['#ff9f43', '#2ee6c8', '#c77dff', '#ff6fa5', '#9ad94a', '#5aa9ff'];
export const groupCol = (formId: number): string => GROUP_COLS[Math.abs(formId) % GROUP_COLS.length] as string;
/** The rungs from the unit's smallest group up to the top group, in order. `name` is a function so the caller supplies its naming. */
export function chainOf(forms: readonly Form[], unitId: number, ech: readonly string[], nameOf: (f: Form) => string): Rung[] {
  let best: Form | undefined;
  for (const f of forms) if (f.units.includes(unitId) && (!best || f.ech < best.ech)) best = f;
  const out: Rung[] = [];
  for (let f = best; f; f = f.parent ? forms.find((x) => x.id === f?.parent) : undefined) out.push({ label: ech[f.ech] ?? '', name: nameOf(f), form: f.id, here: false });
  return out;
}
/** One sentence about where the unit stands in the chain. */
export function chainLine(rungs: readonly Rung[], forms: readonly Form[]): string {
  if (!rungs.length) return 'Not in a company yet.';
  const top = forms.find((f) => f.id === (rungs[rungs.length - 1] as Rung).form) as Form;
  const bat = rungs.find((r) => r.label === 'Battalion'), bde = rungs.find((r) => r.label === 'Brigade');
  if (bde) { const f = forms.find((x) => x.id === bde.form) as Form; return `Part of ${bde.name} (${f.subs.length} ${f.subs.length === 1 ? 'battalion' : 'battalions'}, ${f.units.length} units)`; }
  if (bat) { const f = forms.find((x) => x.id === bat.form) as Form; return `Part of ${bat.name} (${f.subs.length} ${f.subs.length === 1 ? 'company' : 'companies'})`; }
  return `Not linked to a battalion yet (${top.units.length} units in this company)`;
}
