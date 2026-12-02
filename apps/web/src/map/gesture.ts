/** A tap is a touch that stayed within a fingertip of where it began (a thumb rolls a few pixels) and ended within a second. */
export const TAP_SLOP_PX = 14, TAP_MAX_MS = 900;
/** Whether a touch from (x0, y0) to (x1, y1) lasting `ms` counts as a tap rather than a drag or a long press. */
export const isTap = (x0: number, y0: number, x1: number, y1: number, ms: number): boolean => Math.hypot(x1 - x0, y1 - y0) < TAP_SLOP_PX && ms < TAP_MAX_MS;
/** Whether a finger that went down at (x0, y0) is now far enough away to start panning the map. */
export const startsPan = (x0: number, y0: number, x1: number, y1: number): boolean => Math.hypot(x1 - x0, y1 - y0) >= TAP_SLOP_PX;
