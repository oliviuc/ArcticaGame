import type { Mover } from "@/game/core/movement/mover";

export function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
}

/** Interpolates angles along the shortest way round. */
export function lerpAngle(a: number, b: number, t: number): number {
    let delta = (b - a) % (Math.PI * 2);
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    return a + delta * t;
}

/** Frame-rate independent exponential smoothing factor. */
export function damp(lambda: number, delta: number): number {
    return 1 - Math.exp(-lambda * delta);
}

export interface GroundPose {
    x: number;
    z: number;
    heading: number;
}

/** Where a simulated mover is right now, between its last two steps. Writes into `out`. */
export function interpolateMover(mover: Mover, alpha: number, out: GroundPose): GroundPose {
    out.x = lerp(mover.prevX, mover.x, alpha);
    out.z = lerp(mover.prevZ, mover.z, alpha);
    out.heading = lerpAngle(mover.prevHeading, mover.heading, alpha);
    return out;
}
