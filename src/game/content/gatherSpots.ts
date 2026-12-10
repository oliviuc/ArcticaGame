import type { Point } from "@/game/core/math/vec2";
import type { ResourceId } from "./resources";

export interface GatherSpotDef {
    readonly resource: ResourceId;
    /** Where the gatherer stands. The source (ice hole, tree, rock) is just north of it. */
    readonly position: Point;
    /** The player gathers while standing within this radius. */
    readonly radius: number;
}

/** Fishing holes along the south shore of the lake. Fishing never depletes them. */
export const GATHER_SPOTS = {
    lake_1: { resource: "fish", position: { x: -2.5, z: -12 }, radius: 1.3 },
    lake_2: { resource: "fish", position: { x: 2.5, z: -12 }, radius: 1.3 },
    lake_3: { resource: "fish", position: { x: -7.2, z: -12 }, radius: 1.3 },
    lake_4: { resource: "fish", position: { x: 7.2, z: -12 }, radius: 1.3 },
} as const satisfies Record<string, GatherSpotDef>;

export type GatherSpotId = keyof typeof GATHER_SPOTS;

/** The spot reserved for the player. The others belong to fishermen (see workers.ts). */
export const PLAYER_GATHER_SPOT: GatherSpotId = "lake_1";
