// Orders must show at once at 1:1, not at the next 6 game second tick.
import { open, begin, S } from './lib.mjs';
const T = await open({ path: '/map.html' });
await T.settle(2000); await begin(T, { mode: 'Standard' }); await T.settle(1500);
const rate0 = await S(T, () => window.__dbg.snap().taxRate);
const ms = await S(T, async (r0) => {
  const want = r0 === 1.5 ? 0.5 : 1.5, t0 = performance.now();
  window.__dbg.cmd({ type: 'taxRate', owner: 0, rate: want });
  while (performance.now() - t0 < 8000) { await new Promise((r) => setTimeout(r, 20)); if (window.__dbg.snap().taxRate !== r0) return Math.round(performance.now() - t0); }
  return -1;
}, rate0);
console.log('tax rate before', rate0, 'order shown after', ms, 'ms (was up to 6000)');
if (ms < 0 || ms > 1500) { console.log('FAIL'); process.exitCode = 1; }
console.log(T.errors); await T.done();
