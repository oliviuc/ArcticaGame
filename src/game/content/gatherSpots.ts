import type { Point } from "@/game/core/math/vec2";
import { keysOf } from "@/game/core/records";
import type { ResourceId } from "./resources";

export interface GatherSpotDef {
    readonly resource: ResourceId;
    /** Where the gatherer stands: the shore end of a dock. */
    readonly position: Point;
    /** Where the line goes in (the ice hole off the end of the dock). Gatherers face it. */
    readonly source: Point;
    /** The player gathers while standing within this radius. */
    readonly radius: number;
    /**
     * The gatherer's chair on the shore just east of where they stand to fish, turned to face
     * it: seen side-on from the camera, they sit there while the storage has no room for their
     * catch.
     */
    readonly chair: Point;
}

/**
 * Three docks along the pond's north-east shore, 3.8 m apart, nearest the market first. Each is
 * a fisherman's place (workers.ts); until that fisherman is hired, the player can fish there
 * too. Fishing never depletes them.
 */
export const GATHER_SPOTS = {
    dock_1: {
        resource: "fish",
        position: { x: -12.4, z: 4.6 },
        source: { x: -13.75, z: 6.94 },
        radius: 1.3,
        chair: { x: -11.22, z: 4.17 },
    },
    dock_2: {
        resource: "fish",
        position: { x: -15.69, z: 2.7 },
        source: { x: -17.04, z: 5.04 },
        radius: 1.3,
        chair: { x: -14.52, z: 2.27 },
    },
    dock_3: {
        resource: "fish",
        position: { x: -18.98, z: 0.8 },
        source: { x: -20.33, z: 3.14 },
        radius: 1.3,
        chair: { x: -17.81, z: 0.37 },
    },
} as const satisfies Record<string, GatherSpotDef>;

export type GatherSpotId = keyof typeof GATHER_SPOTS;
export const GATHER_SPOT_IDS = keysOf(GATHER_SPOTS);
