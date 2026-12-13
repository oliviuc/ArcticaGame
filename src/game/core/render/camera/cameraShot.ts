/**
 * A cinematic framing the game camera eases out to, holds and eases back from, such as the
 * pull-back that shows the whole map after it grows. Whoever wants one calls `playCameraShot`;
 * the camera rig reads it every frame with `stepCameraShot`. Presentation only: the simulation
 * never waits for it.
 */
export interface CameraShot {
    /** Middle of the ground to show. */
    readonly x: number;
    readonly z: number;
    /**
     * Ground to fit from the screen's top to its bottom (north to south), in metres. Phones are
     * portrait, so what is wider than the screen runs off its sides.
     */
    readonly depth: number;
    /** Seconds easing out to the shot, holding it, and easing back to the player. */
    readonly easeIn: number;
    readonly hold: number;
    readonly easeOut: number;
    /** False: plays to the end, whatever the player does (the map growing). Default true. */
    readonly skippable?: boolean;
}

const current: { shot: CameraShot | null; age: number } = { shot: null, age: 0 };

/** Starts `shot`, replacing any shot still playing. */
export function playCameraShot(shot: CameraShot): void {
    current.shot = shot;
    current.age = 0;
}

/** The shot playing, or null. */
export function getCameraShot(): CameraShot | null {
    return current.shot;
}

function smootherstep(t: number): number {
    const x = Math.min(Math.max(t, 0), 1);
    return x * x * x * (x * (x * 6 - 15) + 10);
}

/**
 * Advances the shot by `delta` seconds and returns how far the camera is into it: 0 (on the
 * player) to 1 (the shot's framing). `cut` (the player started walking) skips to easing back
 * from wherever it is, so the camera never keeps them waiting, unless the shot is not
 * `skippable`.
 */
export function stepCameraShot(delta: number, cut: boolean): number {
    const { shot } = current;
    if (!shot) return 0;
    const leaving = shot.easeIn + shot.hold;
    if (cut && shot.skippable !== false && current.age < leaving) {
        // Ease back from the current weight instead of jumping.
        const weight = current.age < shot.easeIn ? smootherstep(current.age / shot.easeIn) : 1;
        current.age = leaving + (1 - weight) * shot.easeOut;
    }
    current.age += delta;
    const { age } = current;
    if (age < shot.easeIn) return smootherstep(age / shot.easeIn);
    if (age < leaving) return 1;
    if (age < leaving + shot.easeOut) return 1 - smootherstep((age - leaving) / shot.easeOut);
    current.shot = null;
    return 0;
}
