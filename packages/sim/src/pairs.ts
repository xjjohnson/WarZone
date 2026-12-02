// Keys for pairs of nations (ordered for ladders, unordered for wars and treaties).
export const pairKey = (a: number, b: number): number => a * 65536 + b;
export const warKey = (a: number, b: number): number => (a < b ? a * 65536 + b : b * 65536 + a);
