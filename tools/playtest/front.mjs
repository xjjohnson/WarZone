// County front line: two-colour line where neighbouring counties are held by different nations.
import { open, begin, S } from './lib.mjs';
const T = await open({ path: '/map.html' });
await T.settle(2000); await begin(T, { mode: 'Standard' }); await T.settle(2500);
await T.advance(30);
const n = await S(T, () => { const s = window.__dbg.snap(); return s.counties.length / 5; });
console.log('counties with holders', n);
await T.page.evaluate(() => document.querySelectorAll('.x').forEach((b) => b.click()));
const cap = await S(T, () => { const s = window.__dbg.snap(); for (let k = 0; k + 5 < s.places.length; k += 6) if (s.places[k+1] === 0) return s.places[k]; return -1; });
await S(T, (n) => window.__dbg.look(n, window.__dbg.camera().fitScale * 5), cap); await T.settle(800);
await T.page.screenshot({ path: '/tmp/claude-0/-home-user/4d8f7d19-2bb5-56d8-a8cd-f21c82d93ae1/scratchpad/front.png' });
console.log('errors', T.errors); await T.done();
