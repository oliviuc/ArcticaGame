import { BOOTH_IDS } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import { getMapLevelDef, type MapLevel } from "@/game/content/mapLevels";
import type { Point } from "@/game/core/math/vec2";
import { getBoothPoints } from "@/game/features/marketplace";

/** One place in the line waiting for room in the counters' queues. */
export interface LinePlace {
    readonly x: number;
    readonly z: number;
    /** The line's corner, for places a newcomer reaches round it; empty on the road. */
    readonly route: readonly Point[];
}

/** The z of the line's stretch from the counters to the road, at a map level. */
export function getLineZ(level: MapLevel): number {
    const { exitLaneZ, lineOffsetZ } = MAP.customerRoad;
    return exitLaneZ + getMapLevelDef(level).marketShift.z + lineOffsetZ;
}

/**
 * The line's places, first (at the counters) first, one queue spacing apart along it: from
 * midway between the built counters' queues (straight behind a lone one) to the corner by the
 * gate, then down the road, as many as fit with room behind the last for a newcomer to appear.
 */
function linePlaces(level: MapLevel, counters: number, turn: readonly Point[]): LinePlace[] {
    const { entrance } = MAP.customerRoad;
    const built = BOOTH_IDS.slice(0, counters);
    const headX =
        built.reduce((sum, booth) => sum + getBoothPoints(level, booth).front.x, 0) / built.length;
    const lineZ = getLineZ(level);
    const along = Math.abs(headX - entrance.x);
    const towardsHead = Math.sign(headX - entrance.x);
    const spacing = MAP.market.queueSpacing;
    const length = along + (entrance.z - lineZ);
    const places: LinePlace[] = [];
    for (let d = 0; d <= length - spacing; d += spacing) {
        places.push(
            d < along
                ? { x: headX - towardsHead * d, z: lineZ, route: turn }
                : { x: entrance.x, z: lineZ + d - along, route: [] },
        );
    }
    return places;
}

/**
 * Per map level and number of built counters. The corner's route is one array per level, so
 * a counter opening moves the line's head without sending anyone back round the corner.
 */
const linePlacesAt = (level: MapLevel): readonly (readonly LinePlace[])[] => {
    const turn = [{ x: MAP.customerRoad.entrance.x, z: getLineZ(level) }];
    return BOOTH_IDS.map((_, i) => linePlaces(level, i + 1, turn));
};
const LINE_PLACES: { readonly [L in MapLevel]: readonly (readonly LinePlace[])[] } = {
    1: linePlacesAt(1),
    2: linePlacesAt(2),
};

/** The line's places at a map level with so many counters built. */
export function getLinePlaces(level: MapLevel, counters: number): readonly LinePlace[] {
    return LINE_PLACES[level][counters - 1] ?? [];
}

/** How many customers can wait in the line before no more come. */
export function getLineCapacity(level: MapLevel, counters: number): number {
    return getLinePlaces(level, counters).length;
}
