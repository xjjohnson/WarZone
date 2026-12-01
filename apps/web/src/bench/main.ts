import '../style.css';
import './bench.css';
import type { Scene } from './scene.js';
import { GlMap } from './glmap.js';
import { CityScene } from './city.js';
import { CrossFade } from './crossfade.js';
import { MapLibreScene } from './mapl.js';
import { MARKERS, EDGES } from './data.js';

const RUN_MS = 8000, WARM_MS = 1000;
interface Result { name: string; setupMs: number; fps: number; p95: number; worst: number; slow: number; jsMs: number; info: string; error?: string }

const scenes: { id: string; make: () => Scene }[] = [
  { id: 'gl-flat', make: () => new GlMap(0) },
  { id: 'gl-tilt', make: () => new GlMap(45) },
  { id: 'ml-flat', make: () => new MapLibreScene(0) },
  { id: 'ml-tilt', make: () => new MapLibreScene(45) },
  { id: 'city', make: () => new CityScene() },
  { id: 'fade', make: () => new CrossFade() },
];

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const results: Result[] = [];
let busy = false;

function deviceInfo(): string {
  const n = navigator as Navigator & { deviceMemory?: number };
  return `${navigator.userAgent}\nscreen ${screen.width}x${screen.height}, devicePixelRatio ${devicePixelRatio}, cores ${navigator.hardwareConcurrency ?? '?'}, memory ${n.deviceMemory ?? '?'} GB`;
}

async function run(def: { id: string; make: () => Scene }): Promise<Result> {
  const stage = $('stage'); stage.innerHTML = '';
  const w = stage.clientWidth, h = stage.clientHeight, dpr = devicePixelRatio;
  const scene = def.make();
  const t0 = performance.now();
  try { await scene.start(stage, w, h, dpr); } catch (e) {
    return { name: scene.name, setupMs: 0, fps: 0, p95: 0, worst: 0, slow: 0, jsMs: 0, info: '', error: String(e) };
  }
  const setupMs = performance.now() - t0;
  const frames: number[] = []; let jsTotal = 0, jsN = 0;
  await new Promise<void>((done) => {
    let last = performance.now(); const start = last;
    const tick = (now: number): void => {
      const dt = now - last; last = now;
      const el = now - start;
      const j0 = performance.now(); scene.frame(el / 1000, dt); const js = performance.now() - j0;
      if (el > WARM_MS) { frames.push(dt); jsTotal += js; jsN++; }
      $('prog').textContent = `${scene.name}: ${Math.min(100, Math.round((el / RUN_MS) * 100))}%`;
      if (el < RUN_MS) requestAnimationFrame(tick); else done();
    };
    requestAnimationFrame(tick);
  });
  const sorted = [...frames].sort((a, b) => a - b);
  const total = frames.reduce((a, b) => a + b, 0);
  const r: Result = {
    name: scene.name, setupMs: Math.round(setupMs), fps: Math.round((frames.length / total) * 10000) / 10,
    p95: Math.round(sorted[Math.floor(sorted.length * 0.95)] as number), worst: Math.round(sorted[sorted.length - 1] as number),
    slow: frames.filter((d) => d > 25).length, jsMs: Math.round((jsTotal / Math.max(1, jsN)) * 100) / 100, info: scene.info?.() ?? '',
  };
  scene.stop(); stage.innerHTML = '';
  return r;
}

function render(): void {
  const rows = results.map((r) => r.error
    ? `<tr><td>${r.name}</td><td colspan="5" class="bad">${r.error}</td></tr>`
    : `<tr><td>${r.name}</td><td class="${r.fps >= 55 ? 'ok' : r.fps >= 30 ? 'mid' : 'bad'}">${r.fps}</td><td>${r.p95}</td><td>${r.worst}</td><td>${r.slow}</td><td>${r.jsMs}</td></tr>`).join('');
  $('out').innerHTML = results.length ? `<table><thead><tr><th>Scene</th><th>fps</th><th>p95 ms</th><th>worst ms</th><th>frames &gt;25ms</th><th>JS ms</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="muted">No results yet.</p>';
  $('report').textContent = report();
}
function report(): string {
  const mem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  return [`Frontline render benchmark (${new Date().toISOString()})`, deviceInfo(), `GPU: ${results.find((r) => r.info)?.info ?? '?'}`, mem ? `JS heap ${(mem.usedJSHeapSize / 1048576).toFixed(0)} MB` : '',
    `Load: ${MARKERS} markers, ${EDGES} road edges, fog mask, terrain shader; ${RUN_MS / 1000}s per scene`, '',
    ...results.map((r) => r.error ? `${r.name}: ERROR ${r.error}` : `${r.name}: ${r.fps} fps, p95 ${r.p95} ms, worst ${r.worst} ms, ${r.slow} slow frames, JS ${r.jsMs} ms/frame, setup ${r.setupMs} ms`)].filter((l) => l !== '' || true).join('\n');
}

async function go(ids: string[]): Promise<void> {
  if (busy) return; busy = true;
  document.querySelectorAll('button').forEach((b) => ((b as HTMLButtonElement).disabled = true));
  for (const id of ids) {
    const def = scenes.find((s) => s.id === id) as { id: string; make: () => Scene };
    const r = await run(def);
    const i = results.findIndex((x) => x.name === r.name); if (i >= 0) results[i] = r; else results.push(r);
    render();
  }
  $('prog').textContent = 'Done.';
  document.querySelectorAll('button').forEach((b) => ((b as HTMLButtonElement).disabled = false));
  busy = false;
}

$('dev').textContent = deviceInfo();
$('coldstart').textContent = `Page ready in ${Math.round(performance.now())} ms`;
document.querySelectorAll<HTMLButtonElement>('button[data-s]').forEach((b) => b.addEventListener('click', () => void go([b.dataset['s'] as string])));
$('all').addEventListener('click', () => void go(scenes.map((s) => s.id)));
$('copy').addEventListener('click', () => { void navigator.clipboard?.writeText(report()).then(() => { $('prog').textContent = 'Copied.'; }, () => { $('prog').textContent = 'Copy blocked: select the text below.'; }); });
render();
