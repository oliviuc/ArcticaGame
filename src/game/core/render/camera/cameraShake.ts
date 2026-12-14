import type { Vector3 } from "three";

/**
 * A short camera shake for nearby impacts. Whoever wants one calls
 * `shakeCamera`; the camera rig adds `stepCameraShake`'s offset every frame. Presentation only.
 */
const SHAKE = {
    /** Largest offset, in metres, at full trauma. */
    maxOffset: 1,
    /** Trauma lost per second. */
    decay: 3.2,
    /** How fast the shake wobbles. */
    frequency: 31,
} as const;

const state = { trauma: 0, time: 0 };

/** Keep the strongest impact (0..1) so a whole grove lands as gently as one tree. */
export function shakeCamera(amount: number): void {
    state.trauma = Math.max(state.trauma, Math.min(1, amount));
}

/** Advances the shake and writes this frame's camera offset into `out` (zero when still). */
export function stepCameraShake(delta: number, out: Vector3): Vector3 {
    state.time += delta;
    state.trauma = Math.max(0, state.trauma - SHAKE.decay * delta);
    // Squared, so small knocks stay gentle and big ones jolt.
    const strength = state.trauma * state.trauma * SHAKE.maxOffset;
    if (strength === 0) return out.set(0, 0, 0);
    const t = state.time * SHAKE.frequency;
    return out.set(
        strength * (Math.sin(t) + 0.5 * Math.sin(t * 2.3 + 1.7)),
        strength * 0.6 * Math.sin(t * 1.7 + 0.4),
        strength * (Math.sin(t * 1.3 + 2.1) + 0.5 * Math.sin(t * 2.9)),
    );
}
