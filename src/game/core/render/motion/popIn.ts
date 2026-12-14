/**
 * The springy pop things appear with (a market level, the map growing): shoots past full size,
 * sways back under it and settles. A damped cosine, so it starts fast and lands exactly on 1.
 * Things go away with `leaveScale`, its quick mirror image.
 */
export const POP_CURVE = {
    /** How quickly the wobble dies away. */
    damping: 5,
    /** Half-swings over the pop: 2.6 is one overshoot (~15%) and a small dip back. */
    swings: 2.6,
} as const;

/** 0 at `t` = 0, past 1 near t = 0.4, then settles to exactly 1 at t >= 1. */
export function popScale(t: number): number {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return 1 - Math.exp(-POP_CURVE.damping * t) * Math.cos(POP_CURVE.swings * Math.PI * t);
}

/** How far a piece leaving first bounces up past full size (`leaveScale`). */
export const LEAVE_CURVE = { anticipation: 1.70158 } as const;

/**
 * Going away: a small hop up past full size (about 10%), then down to nothing, faster and
 * faster. 1 at `t` <= 0, exactly 0 at t >= 1 (an ease-in "back" curve).
 */
export function leaveScale(t: number): number {
    if (t <= 0) return 1;
    if (t >= 1) return 0;
    const back = LEAVE_CURVE.anticipation;
    return 1 - t * t * ((back + 1) * t - back);
}

/** The same curves in GLSL, for shaders that pop many pieces of one mesh at once. */
export const POP_SCALE_GLSL = /* glsl */ `
float popScale(float t) {
    if (t <= 0.0) return 0.0;
    if (t >= 1.0) return 1.0;
    return 1.0 - exp(-${POP_CURVE.damping.toFixed(3)} * t) * cos(${(POP_CURVE.swings * Math.PI).toFixed(5)} * t);
}
float leaveScale(float t) {
    if (t <= 0.0) return 1.0;
    if (t >= 1.0) return 0.0;
    return 1.0 - t * t * (${(LEAVE_CURVE.anticipation + 1).toFixed(5)} * t - ${LEAVE_CURVE.anticipation.toFixed(5)});
}
`;
