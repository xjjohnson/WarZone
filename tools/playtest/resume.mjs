// Away resume: close and reopen the page; the camera and the speed must be what the player left.
import { open, begin, S } from './lib.mjs';
const T = await open({ path: '/map.html' }); const p = T.page;
await T.settle(1500); await begin(T, { mode: 'Standard' }); await T.settle(1000);
const city = await T.find('Pueblo');
await S(T, (n) => window.__dbg.look(n, 0.002), city);
await p.locator('#sim button[data-r="15"]').first().click(); await T.settle(400);
const before = await S(T, () => ({ ...window.__dbg.camera(), r: document.querySelector('#sim button.on')?.dataset.r }));
await p.evaluate(() => window.__dbg.post({ kind: 'save' })); await T.settle(1500);
await p.reload(); await p.waitForFunction(() => window.__dbg && window.__map, null, { timeout: 90000 }); await T.settle(4000);
const after = await S(T, () => ({ ...window.__dbg.camera(), r: document.querySelector('#sim button.on')?.dataset.r }));
console.log('before', JSON.stringify(before)); console.log('after ', JSON.stringify(after));
const ok = Math.abs(after.cx - before.cx) < 1 && Math.abs(after.scale / before.scale - 1) < 0.05 && after.r === before.r;
console.log(ok ? 'ok   resume keeps camera and speed' : 'FAIL resume lost the view or speed', T.errors);
await T.done(); process.exitCode = ok ? 0 : 1;
