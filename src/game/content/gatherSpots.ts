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
}

/**
 * Four docks along the pond's north-east shore, 3 m apart, nearest the market first. Each is
 * a fisherman's place (workers.ts); until that fisherman is hired, the player can fish there
 * too. Fishing never depletes them.
 */
export const GATHER_SPOTS = {
    dock_1: {
        resource: "fish",
        position: { x: -12.4, z: 4.6 },
        source: { x: -13.75, z: 6.94 },
        radius: 1.3,
    },
    dock_2: {
        resource: "fish",
        position: { x: -15, z: 3.1 },
        source: { x: -16.35, z: 5.44 },
        radius: 1.3,
    },
    dock_3: {
        resource: "fish",
        position: { x: -17.6, z: 1.6 },
        source: { x: -18.95, z: 3.94 },
        radius: 1.3,
    },
    dock_4: {
        resource: "fish",
        position: { x: -20.2, z: 0.1 },
        source: { x: -21.55, z: 2.44 },
        radius: 1.3,
    },
} as const satisfies Record<string, GatherSpotDef>;

export type GatherSpotId = keyof typeof GATHER_SPOTS;
export const GATHER_SPOT_IDS = keysOf(GATHER_SPOTS);
