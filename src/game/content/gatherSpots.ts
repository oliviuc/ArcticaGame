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
 * Three docks along the pond's north-east shore, 3 m apart, nearest the market first, up the
 * shore from the fish basket (`MAP.storage`), which stands at its south-east end. Each is
 * a fisherman's place (workers.ts); until that fisherman is hired, the player can fish there
 * too. Fishing never depletes them.
 */
export const GATHER_SPOTS = {
    dock_1: {
        resource: "fish",
        position: { x: -14.09, z: 3.62 },
        source: { x: -15.44, z: 5.96 },
        radius: 1.3,
        chair: { x: -12.91, z: 3.19 },
    },
    dock_2: {
        resource: "fish",
        position: { x: -16.69, z: 2.11 },
        source: { x: -18.04, z: 4.45 },
        radius: 1.3,
        chair: { x: -15.51, z: 1.68 },
    },
    dock_3: {
        resource: "fish",
        position: { x: -19.29, z: 0.61 },
        source: { x: -20.64, z: 2.95 },
        radius: 1.3,
        chair: { x: -18.11, z: 0.18 },
    },
    /** The cannery adds a player-only pier on the west bank, even with every fisherman hired. */
    pier: {
        resource: "fish",
        position: { x: -28.4, z: 5.65 },
        source: { x: -25.7, z: 5.65 },
        radius: 1.3,
        chair: { x: -28.9, z: 4.45 },
    },
} as const satisfies Record<string, GatherSpotDef>;

export type GatherSpotId = keyof typeof GATHER_SPOTS;
export const GATHER_SPOT_IDS = keysOf(GATHER_SPOTS);
