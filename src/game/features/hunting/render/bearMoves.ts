import { BALANCE } from "@/game/content/balance";

const { bearScale } = BALANCE.hunting;

/**
 * How a knocked-out bear leaves: launched away from the blow in a backwards somersault, then a
 * bounce in the snow as it shrinks away (seconds, metres). Shared by the bears and their dust.
 */
export const KNOCKOUT = {
    seconds: 1.05,
    flight: 0.66,
    distance: 3.6,
    height: 2.2,
    turns: 1.5,
    bounce: 0.3,
} as const;

/** A pounce: the leap from where it reared up to where it lands, as drawn (seconds, metres). */
export const POUNCE = { seconds: 0.2, height: 0.75 } as const;

/** Heights on a bear as drawn (the model's own, times its scale): its middle, a blow, its bar. */
export const BEAR_HEIGHTS = {
    middle: 0.93 * bearScale,
    hit: 1.03 * bearScale,
    bar: 2.02 * bearScale + 0.2,
    /** Its hips, behind its middle: what it rears up about. */
    hipsBack: 0.64 * bearScale,
} as const;

/** Where a bear knocked out at (`x`, `z`) by a blow from (`fromX`, `fromZ`) comes down. */
export function knockoutLanding<T extends { x: number; z: number }>(
    x: number,
    z: number,
    fromX: number,
    fromZ: number,
    out: T,
): T {
    const away = Math.hypot(x - fromX, z - fromZ) || 1;
    out.x = x + ((x - fromX) / away) * KNOCKOUT.distance;
    out.z = z + ((z - fromZ) / away) * KNOCKOUT.distance;
    return out;
}
