import type { Point } from "@/game/core/math/vec2";

/** A cottage: a solid box of walls about (`x`, `z`), its front door in the middle of its front. */
export interface CottageDef extends Point {
    readonly width: number;
    readonly depth: number;
    /** The z its door's path leads to. */
    readonly lane: number;
    /**
     * Radians its front is turned from due south towards the east (0: the door opens to the
     * south). Walls, footprint, lights and path all turn with it.
     */
    readonly turn: number;
}

/**
 * The inhabited parts of the second map. These dimensions drive the walls, footprints, paths and
 * village map together. The first, by the customers' road, is turned to face the south gate they
 * come in through.
 */
export const COTTAGES: readonly CottageDef[] = [
    { x: -6.45, z: 13.3, width: 4.3, depth: 3.1, lane: 16.5, turn: 0.4 },
    { x: -0.05, z: -14.55, width: 4.6, depth: 3.2, lane: -11.1, turn: 0 },
    { x: 6.35, z: -15.2, width: 4.1, depth: 3.4, lane: -11.1, turn: 0 },
    { x: 13.9, z: -14.65, width: 5.4, depth: 3.15, lane: -11.2, turn: 0 },
    { x: 21.1, z: -5.5, width: 4.35, depth: 3.75, lane: -0.4, turn: 0 },
];

/**
 * A point given in a cottage's own frame (`right` along its front, `front` out of its door, from
 * its centre) on the map.
 */
export function cottagePoint(home: CottageDef, right: number, front: number): Point {
    const cos = Math.cos(home.turn);
    const sin = Math.sin(home.turn);
    return { x: home.x + right * cos + front * sin, z: home.z - right * sin + front * cos };
}

/** The four corners of a cottage's walls on the map. */
export function cottageCorners(home: CottageDef): Point[] {
    const w = home.width / 2;
    const d = home.depth / 2;
    return [
        cottagePoint(home, -w, -d),
        cottagePoint(home, w, -d),
        cottagePoint(home, w, d),
        cottagePoint(home, -w, d),
    ];
}
