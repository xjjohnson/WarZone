// Touch checks on the real page with a throttled CPU (default 4x slower, about a mid-range phone): pinch zoom, box select by long press,
// then a random-touch monkey run over every screen with screenshots in light and dark.
import { open, begin, S } from './lib.mjs';
import fs from 'node:fs';
const results = [];
const check = (n, ok, d = '') => { results.push(ok); console.log((ok ? 'ok   ' : 'FAIL ') + n + (d ? '  ' + d : '')); };
const THROTTLE = Number(process.env.PT_CPU ?? 4), MONKEY = Number(process.env.PT_MONKEY ?? 150), OUT = process.env.PT_OUT ?? '/tmp/claude-0/shots';
fs.mkdirSync(OUT, { recursive: true });
for (const dark of [false, true]) {
  const T = await open({ path: '/map.html', dark });
  const p = T.page;
  const cdp = await T.ctx.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  await T.settle(1500); await begin(T, { mode: 'Standard' }); await T.settle(1000);
  const tag = dark ? 'dark' : 'light';
  if (!dark) {
    const cap = await S(T, () => window.__dbg.snap().industry.find((i) => i.cap).node);
    await S(T, (n) => window.__dbg.look(n, 0.0009), cap); await T.settle(500);
    for (let i = 0; i < 4; i++) await T.cmd({ type: 'spawnAt', owner: 0, node: cap, kind: 2 });
    await T.advance(5);
    const z0 = await S(T, () => window.__dbg.camera().scale);
    await touch('touchStart', [[150, 400], [240, 400]]);
    for (let k = 1; k <= 8; k++) await touch('touchMove', [[150 - k * 10, 400], [240 + k * 10, 400]]);
    await touch('touchEnd', []); await T.settle(400);
    const z1 = await S(T, () => window.__dbg.camera().scale);
    check('pinch out zooms in', z1 > z0 * 1.4, `scale ${z0.toFixed(5)} -> ${z1.toFixed(5)}`);
    await touch('touchStart', [[60, 400], [330, 400]]);
    for (let k = 1; k <= 8; k++) await touch('touchMove', [[60 + k * 12, 400], [330 - k * 12, 400]]);
    await touch('touchEnd', []); await T.settle(400);
    const z2 = await S(T, () => window.__dbg.camera().scale);
    check('pinch in zooms out', z2 < z1 * 0.8, `scale ${z1.toFixed(5)} -> ${z2.toFixed(5)}`);
    await S(T, (n) => window.__dbg.look(n, 0.0025), cap); await T.settle(500);
    const here = await S(T, (n) => window.__dbg.screen(n), cap);
    const a = [Math.max(10, here[0] - 120), Math.max(120, here[1] - 120)], b = [Math.min(380, here[0] + 120), Math.min(700, here[1] + 120)];
    await touch('touchStart', [a]); await T.settle(650);
    for (let k = 1; k <= 6; k++) await touch('touchMove', [[a[0] + (b[0] - a[0]) * k / 6, a[1] + (b[1] - a[1]) * k / 6]]);
    await touch('touchEnd', []); await T.settle(500);
    const card = await S(T, () => (document.querySelector('#card')?.hidden === false ? document.querySelector('#card').innerText.slice(0, 160) : ''));
    check('box select by long press picks the units inside', /unit|select|company|group/i.test(card), `card: ${JSON.stringify(card)}`);
    await p.screenshot({ path: `${OUT}/boxselect.png` });
  }
  let seed = 12345;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  for (let i = 0; i < MONKEY; i++) {
    const r = rnd();
    try {
      if (r < 0.45) { const btns = await p.$$('button:visible'); if (btns.length) await btns[Math.floor(rnd() * btns.length)].tap({ timeout: 1500, force: true }).catch(() => {}); }
      else if (r < 0.85) await p.touchscreen.tap(10 + rnd() * 370, 60 + rnd() * 720);
      else { const x = 40 + rnd() * 300, y = 150 + rnd() * 500; await touch('touchStart', [[x, y]]); for (let k = 1; k <= 4; k++) await touch('touchMove', [[x + k * 20 * (rnd() - 0.5), y + k * 20 * (rnd() - 0.5)]]); await touch('touchEnd', []); }
    } catch (e) { T.errors.push('monkey: ' + e.message); }
    if (i % 30 === 29) await p.screenshot({ path: `${OUT}/monkey-${tag}-${i + 1}.png` });
  }
  const alive = await S(T, () => !!window.__dbg.snap() && document.body.scrollWidth <= innerWidth + 1);
  check(`${tag}: after ${MONKEY} random touches the page still works with no sideways scroll`, alive);
  check(`${tag}: no console errors`, T.errors.length === 0, T.errors.slice(0, 3).join(' | '));
  await T.done();
}
process.exitCode = results.every(Boolean) ? 0 : 1;
