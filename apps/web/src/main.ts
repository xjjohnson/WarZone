import './style.css';
import { PILOT_REGION } from '@frontline/data';
import type { FromWorker, ToWorker } from '@frontline/sim';
import { Saves } from './saves.js';

const app = document.getElementById('app');
if (app) {
  app.innerHTML = `
  <main>
    <h1>Frontline</h1>
    <p class="muted">V2 is being rebuilt from scratch: a real-time military simulator where deterrence is the smart play.</p>
    <div class="card">
      <strong>Status: foundations (Phase 0)</strong>
      <p class="muted">Pilot region: ${PILOT_REGION.states.join(', ')}.</p>
      <p>Sim clock: <span id="clk">starting</span><br><span class="muted" id="hash"></span></p>
      <p><button data-r="0">Pause</button> <button data-r="1">1:1</button> <button data-r="60">60:1</button> <button data-r="240">240:1</button></p>
    </div>
    <a class="btn" href="./map.html" style="margin-bottom:10px">Pilot map preview</a>
    <a class="btn" href="./battle.html" style="margin-bottom:10px">Battle view (practice range)</a>
    <a class="btn" href="./bench.html" style="background:var(--card);color:var(--fg);border:1px solid var(--line);margin-bottom:10px">Render benchmark (run on your phone)</a>
    <a class="btn" href="./classic/">Play Frontline USA (Classic)</a>
  </main>`;
  const worker = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' });
  const send = (m: ToWorker): void => worker.postMessage(m);
  const clk = document.getElementById('clk') as HTMLElement, hash = document.getElementById('hash') as HTMLElement;
  worker.onmessage = (e: MessageEvent<FromWorker>): void => {
    if (e.data.kind !== 'snapshot') return;
    const s = e.data.snapshot, d = Math.floor(s.seconds / 86400), h = Math.floor((s.seconds % 86400) / 3600), m = Math.floor((s.seconds % 3600) / 60);
    clk.textContent = `day ${d + 1}, ${h}h ${m}m at ${e.data.ratio}:1${e.data.behind ? " (sim can't keep up)" : ''}`;
    hash.textContent = `state hash ${s.hash}`;
  };
  send({ kind: 'init', seed: 1 });
  app.querySelectorAll<HTMLButtonElement>('button[data-r]').forEach((b) => b.addEventListener('click', () => send({ kind: 'speed', ratio: Number(b.dataset['r']) })));
  void Saves.open('dev').catch(() => undefined);
}
