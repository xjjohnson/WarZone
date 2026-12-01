/// <reference lib="webworker" />
import { createWorld, enqueue, step, snapshot, newClock, ticksDue, toSave, fromSave, encodeSave, decodeSave } from '@frontline/sim';
import type { FromWorker, ToWorker, World } from '@frontline/sim';

// The worker owns the simulation. The host (UI) sends commands and a speed; the worker publishes snapshots.
const ctx = self as unknown as DedicatedWorkerGlobalScope;
let world: World = createWorld(1);
let ratio = 1;
let last = performance.now();
const clock = newClock();
const BUDGET_TICKS = 4000;
const post = (m: FromWorker, transfer: Transferable[] = []): void => ctx.postMessage(m, transfer);

ctx.onmessage = (e: MessageEvent<ToWorker>): void => {
  const m = e.data;
  if (m.kind === 'init') { world = m.saved ? fromSave(decodeSave(m.saved)) : createWorld(m.seed); last = performance.now(); }
  else if (m.kind === 'command') enqueue(world, m.command);
  else if (m.kind === 'speed') ratio = m.ratio;
  else if (m.kind === 'save') { const data = encodeSave(toSave(world)); post({ kind: 'saved', data }, [data.buffer]); }
};

setInterval(() => {
  const now = performance.now();
  const { ticks, behind } = ticksDue(clock, now - last, ratio, BUDGET_TICKS);
  last = now;
  for (let i = 0; i < ticks; i++) step(world);
  const s = snapshot(world);
  post({ kind: 'snapshot', snapshot: s, ratio, behind }, [s.pos.buffer, s.owner.buffer]);
}, 100);
