import { MAP_LEVELS, type MapLevel } from "@/game/content/mapLevels";
import { popScale } from "@/game/core/render/motion/popIn";

/**
 * Timing of the reveal when the map grows: the new house pops up at once, then a wave runs out
 * from it at `speed`. Where it passes, what the smaller map had there sinks away and what the
 * bigger one adds springs up. Presentation only; the bigger map is already playable.
 */
export const REVEAL = {
    /** Seconds before the wave sets off from the house (the house's own pop and puff). */
    start: 0.35,
    /** Metres per second. */
    speed: 24,
    /** Seconds one piece takes to spring up. */
    pop: 0.7,
    /** Seconds one piece takes to sink away; it starts `sinkLead` before the wave arrives. */
    sink: 0.3,
    sinkLead: 0.25,
    /** Seconds the house takes to spring up, squashed wide at first. */
    house: 0.9,
    /** How far the cliffs stand beyond the world's edge, in metres. */
    cliffs: 30,
} as const;

/** How the pieces move: "pop" grows whole from nothing; "rise" grows up out of the ground; "sink" goes back down. */
export type RevealMotion = "pop" | "rise" | "sink";

/** Seconds since the reveal began (IDLE once it ends), shared by everything that animates. */
export interface RevealClock {
    elapsed: number;
    originX: number;
    originZ: number;
}

/** Elapsed time when no reveal plays: everything shows at its full size. */
export const REVEAL_IDLE = 1e6;

export function createRevealClock(): RevealClock {
    return { elapsed: REVEAL_IDLE, originX: 0, originZ: 0 };
}

/** Starts the clock for a map grown to `level`. */
export function startReveal(clock: RevealClock, level: MapLevel): void {
    const origin = revealOrigin(level);
    clock.elapsed = 0;
    clock.originX = origin.x;
    clock.originZ = origin.z;
}

/** Moves the clock on; returns false (and stops it) once `seconds` have passed. */
export function advanceReveal(clock: RevealClock, delta: number, seconds: number): boolean {
    clock.elapsed += delta;
    if (clock.elapsed <= seconds) return true;
    clock.elapsed = REVEAL_IDLE;
    return false;
}

/** Where the wave starts: the middle of the house at `level`. */
export function revealOrigin(level: MapLevel): { x: number; z: number } {
    return MAP_LEVELS[level].house.center;
}

/** When the wave reaches a point `distance` metres from its origin. */
export function revealArrival(distance: number): number {
    return REVEAL.start + distance / REVEAL.speed;
}

/** Size (0..~1.15) of a piece `distance` metres from the origin, `elapsed` seconds in. */
export function revealScale(motion: RevealMotion, elapsed: number, distance: number): number {
    const arrival = revealArrival(distance);
    if (motion === "sink") {
        const t = Math.min(Math.max((elapsed - arrival + REVEAL.sinkLead) / REVEAL.sink, 0), 1);
        return 1 - t * t * (3 - 2 * t);
    }
    return popScale((elapsed - arrival) / REVEAL.pop);
}

/** Seconds until everything of `level` within `reach` metres of the origin has settled. */
export function revealSeconds(reach: number): number {
    return revealArrival(reach) + REVEAL.pop;
}

/** How far from the wave's origin anything of the level stands (cliffs included), in metres. */
export function revealReach(level: MapLevel): number {
    const { world } = MAP_LEVELS[level];
    const origin = revealOrigin(level);
    const dx = Math.max(origin.x - world.minX, world.maxX - origin.x);
    const dz = Math.max(origin.z - world.minZ, world.maxZ - origin.z);
    return Math.hypot(dx, dz) + REVEAL.cliffs;
}
