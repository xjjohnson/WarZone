import { describe, expect, it } from 'vitest';
import { NODE_KIND } from '@frontline/data';
import { joinStranded } from './assemble.ts';

const J = NODE_KIND.junction, CITY = NODE_KIND.city;
describe('stranded road pieces', () => {
  it('joins an island town to the main network by a bridge, and leaves far islands alone', () => {
    // main network: a line of 5 junctions 1 km apart; an island town 3 km off its end; a far island 50 km away
    const nodes: { p: [number, number]; kind: number }[] = [0, 1, 2, 3, 4].map((k) => ({ p: [k * 1000, 0], kind: J }));
    nodes.push({ p: [7000, 0], kind: CITY }, { p: [7500, 0], kind: J }, { p: [60000, 0], kind: CITY }, { p: [60500, 0], kind: J });
    const edges = [0, 1, 2, 3].map((k) => ({ a: k, b: k + 1, pts: [], cls: 2, flags: 0 }));
    edges.push({ a: 5, b: 6, pts: [], cls: 2, flags: 0 }, { a: 7, b: 8, pts: [], cls: 2, flags: 0 });
    expect(joinStranded(nodes, edges)).toBe(1);
    const e = edges[edges.length - 1]!;
    expect([e.a, e.b].sort()).toEqual([4, 5]);
  });
});
