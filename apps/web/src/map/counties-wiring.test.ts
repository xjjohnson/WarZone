import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Guards the Counties layer against being lost in a merge: the button, the shading call, the pack loader and the card rows must stay wired.
const main = readFileSync(new URL('./main.ts', import.meta.url), 'utf8'), html = readFileSync(new URL('../../map.html', import.meta.url), 'utf8'), packs = readFileSync(new URL('../packs.ts', import.meta.url), 'utf8');
describe('counties wiring', () => {
  it('has the button, the shading call and the card rows', () => {
    expect(html).toContain('id="counties"');
    expect(main).toContain("if (showCounties) { drawCounties(snap); drawCountyLines(); }");
    expect(main).toContain("$('counties').addEventListener('click'");
    expect(main).toContain('countyRows(');
    expect(main).toContain('drawCountyLines()');
    expect(main).toContain('countyTap(sx, sy)');
  });
  it('loads the county raster from the pack manifest', () => {
    expect(packs).toContain('m.counties?.file');
    expect(main).toContain('decodeCounties(pack.counties)');
  });
});
