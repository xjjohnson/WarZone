import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, contactsOf, hashWorld, toSave, fromSave, encodeSave, decodeSave, MIGRATE, SENSE_EVERY, CLASSIFIED, type World, type SaveData } from './index.js';
import { HQ, EW, SILENT, ACTIVE, RELAY_DELAY, EYE_M, LINK_NOW, LINK_RELAY, LINK_CUT, LINK_JAMMED, LINK_SILENT, sightOf, linkStates } from './comms.js';

const KM = 1000, FOOT = 2, RECON = 3, RADAR = 14;
const run = (w: World, ticks: number): void => { for (let i = 0; i < ticks; i++) step(w); };
const spawn = (w: World, owner: number, x: number, kind: number, y = 0): void => enqueue(w, { type: 'spawn', owner, x: x * KM, y: y * KM, kind });
/** Steps until just after the next sensor sweep. */
const sweep = (w: World): void => { do step(w); while ((w.tick - 1) % SENSE_EVERY !== 0); };

describe('comms reach and emission posture', () => {
  it('a recon unit cut off from any link delivers its contacts only when it reconnects', () => {
    const w = createWorld(1);
    spawn(w, 0, 0, HQ); spawn(w, 0, 200, RECON); spawn(w, 1, 205, FOOT); step(w);
    sweep(w);
    expect(linkStates(w)[1]).toBe(LINK_CUT);
    expect(contactsOf(w, 0).has(2)).toBe(false);
    expect(w.outbox.get(1)?.has(2)).toBe(true);
    const seen = (w.outbox.get(1)?.get(2)?.t) as number;
    // the enemy moves on out of sight; the recon unit drives back into the HQ's reach
    w.x[2] = 400 * KM; w.tx[2] = 400 * KM; w.x[1] = 40 * KM; w.tx[1] = 40 * KM;
    sweep(w);
    expect(linkStates(w)[1]).toBe(LINK_RELAY);
    expect(w.outbox.has(1)).toBe(false);
    expect(contactsOf(w, 0).has(2)).toBe(false); // on its way up the chain
    run(w, RELAY_DELAY + SENSE_EVERY);
    const c = contactsOf(w, 0).get(2);
    expect(c?.t).toBe(seen); // the report keeps the time it was seen, so it shows its age
    expect(c?.x).toBe(205 * KM);
  });
  it('an AWACS or an owned town links at once', () => {
    const w = createWorld(1);
    spawn(w, 0, 0, 15); spawn(w, 0, 200, RECON); spawn(w, 1, 205, FOOT); step(w);
    sweep(w);
    expect(linkStates(w)[1]).toBe(LINK_NOW);
    expect(contactsOf(w, 0).has(2)).toBe(true);
    const g = makeGraph([[0, 0], [100 * KM, 0]], [{ a: 0, b: 1, speed: 80 }]), adj = buildAdjacency(g);
    const w2 = createWorld(1); attachNav(w2, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
    enqueue(w2, { type: 'claim', owner: 0, node: 1 }); spawn(w2, 0, 120, RECON); spawn(w2, 0, 300, RECON); step(w2);
    const l = linkStates(w2);
    expect([l[0], l[1]]).toEqual([LINK_NOW, LINK_CUT]);
  });
  it('a nation with no network yet reports directly', () => {
    const w = createWorld(1);
    spawn(w, 0, 200, RECON); spawn(w, 1, 205, FOOT); step(w); sweep(w);
    expect(contactsOf(w, 0).has(1)).toBe(true);
  });
  it('a jammer cuts the links inside its radius', () => {
    const w = createWorld(1);
    spawn(w, 0, 0, HQ); spawn(w, 0, 30, RECON); spawn(w, 1, 34, FOOT); spawn(w, 1, 50, EW); enqueue(w, { type: 'emit', unit: 3, posture: ACTIVE }); sweep(w);
    expect(linkStates(w)[1]).toBe(LINK_JAMMED);
    run(w, RELAY_DELAY + SENSE_EVERY);
    expect(contactsOf(w, 0).has(2)).toBe(false);
    enqueue(w, { type: 'emit', unit: 3, posture: 1 }); sweep(w); // jammer off: the held report goes through
    run(w, RELAY_DELAY + SENSE_EVERY);
    expect(contactsOf(w, 0).has(2)).toBe(true);
  });
  it('a Silent unit is seen at a shorter range, keeps radio silence and turns its radar off', () => {
    const seenAt = (posture: number): boolean => {
      const w = createWorld(1);
      spawn(w, 0, 0, RECON); spawn(w, 1, 5, FOOT); enqueue(w, { type: 'emit', unit: 1, posture }); sweep(w);
      return contactsOf(w, 0).has(1);
    };
    expect(seenAt(1)).toBe(true); expect(seenAt(SILENT)).toBe(false);
    const w = createWorld(1);
    spawn(w, 0, 0, RADAR); spawn(w, 0, 0, HQ); step(w);
    const full = sightOf(w, 0);
    enqueue(w, { type: 'emit', unit: 0, posture: SILENT }); enqueue(w, { type: 'emit', unit: 1, posture: SILENT }); step(w);
    expect(sightOf(w, 0)).toBe(EYE_M); expect(full).toBeGreaterThan(EYE_M);
    expect(linkStates(w)[1]).toBe(LINK_SILENT);
  });
  it('an EW team hears an enemy radar on Active from twice as far as on Normal', () => {
    const hears = (posture: number): boolean => {
      const w = createWorld(1);
      spawn(w, 0, 0, EW); spawn(w, 1, 150, RADAR); step(w); // the radar sees 80 km on Normal, 104 km on Active
      enqueue(w, { type: 'emit', unit: 1, posture }); sweep(w);
      return (contactsOf(w, 0).get(1)?.level ?? 0) >= CLASSIFIED;
    };
    expect(hears(1)).toBe(false); expect(hears(ACTIVE)).toBe(true);
  });
  it('postures and held reports survive a save, and an old save starts on Normal', () => {
    const w = createWorld(1);
    spawn(w, 0, 0, HQ); spawn(w, 0, 200, RECON); spawn(w, 1, 205, FOOT); step(w);
    enqueue(w, { type: 'emit', unit: 0, posture: ACTIVE }); sweep(w);
    w.x[1] = 40 * KM; w.tx[1] = 40 * KM; sweep(w); // one report on its way
    expect(w.pending.length).toBeGreaterThan(0);
    const r = fromSave(decodeSave(encodeSave(toSave(w))));
    expect(hashWorld(r)).toBe(hashWorld(w));
    run(w, 40); run(r, 40);
    expect(hashWorld(r)).toBe(hashWorld(w));
    const old = { ...toSave(w), v: 13 } as Partial<SaveData>; delete old.emit; delete old.pending; delete old.outbox;
    const m = (MIGRATE[13] as (s: SaveData) => SaveData)(old as SaveData);
    expect([m.emit[0], m.pending.length, m.outbox.length]).toEqual([1, 0, 0]);
  });
});
