// Tuning tables (units, structures, techs, personalities) live here as versioned JSON, plus the map pack formats.
import pilot from './pilot.json';
export const PILOT_REGION: { id: string; name: string; states: string[] } = pilot;
export * from './graph.js';
export * from './route.js';
export * from './testgraph.js';
export * from './horizon.js';
export * from './sea.js';
export * from './terrain.js';
export * from './stategrid.js';
export * from './counties.js';
