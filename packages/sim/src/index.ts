// Frontline V2 simulation core. Pure TypeScript: no DOM, no Node-only APIs, deterministic, runs in a worker.
export { createRng } from './rng.js';
export type { Rng } from './rng.js';
export { TICK_SECONDS, createWorld, enqueue, step, hashWorld, snapshot, attachNav, unitPos } from './world.js';
export { sense, contactsOf, DETECTED, CLASSIFIED, IDENTIFIED, SENSE_EVERY, FORGET_TICKS, STILL_SIGNATURE } from './sense.js';
export type { Contact } from './sense.js';
export { KINDS, CATS, AIR, isAir, groundNear, MISSILE, GROUND_RADAR, AWACS, TRANSPORT_HELI, FIGHTER, BOMBER, SAM, PATROL_BOAT, DESTROYER, SUBMARINE, isShip, gradeFactor, edgeSpeedMs, pointOnEdge } from './nav.js';
export type { Nav, SeaNav } from './nav.js';
export type { World } from './world.js';
export { newClock, ticksDue } from './clock.js';
export type { Clock } from './clock.js';
export { SAVE_V, MIGRATE, toSave, fromSave, saveWhy, encodeSave, decodeSave } from './save.js';
export type { SaveData } from './save.js';
export type { Command, Snapshot, ToWorker, FromWorker } from './protocol.js';
export { SUPPLY_KM, SUPPLY_EVERY, PASS_CLOSE_M, WORK_TICKS, ENGINEER, dayOfYear, winter, inSupply, burnPerM } from './supply.js';
export type { BattleEvent } from './combat.js';
export { BLAST_M, BLAST_DAMAGE, MISSILE_STRENGTH, detonate, NAVAL_ENGAGE_M, SAM_RANGE_M, SAM_DAMAGE, samFire, engage, ENGAGE_M, RATE, BROKEN, ENTRENCH_TICKS, ENTRENCH_MAX, alive, broken, dugIn } from './combat.js';
export { placeAt, CAPTURE_TICKS, REVOLT_TICKS, NEAR_M } from './places.js';
export type { Place } from './places.js';
