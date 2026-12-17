/**
 * A hit stop: on a heavy blow of the player's own (the axe biting, the club landing) the whole
 * game holds still for a few hundredths of a second, which is what makes the blow feel heavy.
 * Whoever wants one calls `hitStop`; the canvas passes every frame's time through `stepHitStop`
 * before the simulation gets it. Presentation only: the simulation just starts its next step a
 * moment later, and effects that run on real frame time (particles, the camera shake) carry on.
 */
const LIMITS = {
    /** No stop is longer than this, whatever is asked for. */
    longest: 0.09,
    /** After one ends, another can't start for this long, so a run of hits never turns into slow motion. */
    rest: 0.14,
} as const;

const state = { left: 0, sinceEnd: Infinity };

/** Holds the game still for `seconds` (capped). Ignored right after another stop. */
export function hitStop(seconds: number): void {
    if (state.left === 0 && state.sinceEnd < LIMITS.rest) return;
    state.left = Math.max(state.left, Math.min(seconds, LIMITS.longest));
}

/** Takes a frame's real seconds and returns those the simulation may advance by. */
export function stepHitStop(delta: number): number {
    if (state.left === 0) {
        state.sinceEnd += delta;
        return delta;
    }
    const held = Math.min(state.left, delta);
    state.left -= held;
    if (state.left === 0) state.sinceEnd = 0;
    return delta - held;
}
