import './style.css';
import { TICK_SECONDS, createRng } from '@frontline/sim';
import { PILOT_REGION } from '@frontline/data';

const app = document.getElementById('app');
if (app) {
  const roll = createRng(1).int(1000);
  app.innerHTML = `
  <main>
    <h1>Frontline</h1>
    <p class="muted">V2 is being rebuilt from scratch: a real-time military simulator where deterrence is the smart play.</p>
    <div class="card">
      <strong>Status: foundations (Phase 0)</strong>
      <p class="muted">Pilot region: ${PILOT_REGION.states.join(', ')}.<br>
      Sim tick: ${TICK_SECONDS} game seconds. Seeded check value: ${roll}.</p>
    </div>
    <a class="btn" href="./classic/">Play Frontline USA (Classic)</a>
  </main>`;
}
