/** FNV-1a over bytes, as 8 hex digits. Used for deterministic-replay checks. */
export function fnv1a(bytes: Uint8Array, h = 0x811c9dc5): number {
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i] as number;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
export const hex = (n: number): string => n.toString(16).padStart(8, '0');
