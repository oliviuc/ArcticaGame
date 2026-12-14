import { MAP } from "@/game/content/map";
import { getMapLevelDef, type MapLevel } from "@/game/content/mapLevels";
import type { Point } from "@/game/core/math/vec2";

/** One place in the line waiting for room in the counters' queues. */
export interface LinePlace {
    readonly x: number;
    readonly z: number;
    /** The line's turns a newcomer walks through, from the road, to reach this place. */
    readonly route: readonly Point[];
}

/**
 * The line's places at a map level, first (nearest the counters) first: along its path
 * (`MapLevelDef.customerLine`, then down the road to `MAP.customerRoad.entrance`) one queue
 * spacing apart, as many as fit with room behind the last for a newcomer to appear.
 */
function linePlacesAt(level: MapLevel): readonly LinePlace[] {
    const path = [...getMapLevelDef(level).customerLine, MAP.customerRoad.entrance];
    const spacing = MAP.market.queueSpacing;
    let total = 0;
    for (let i = 1; i < path.length; i++) total += distance(path[i - 1], path[i]);
    const places: LinePlace[] = [];
    let start = 0;
    for (let i = 1; i < path.length; i++) {
        const a = path[i - 1];
        const b = path[i];
        if (!a || !b) continue;
        const length = distance(a, b);
        // Turns between this stretch and the road, in the order a newcomer reaches them.
        const route = path.slice(i, path.length - 1).reverse();
        for (let d = places.length * spacing; d < start + length; d = places.length * spacing) {
            if (d > total - spacing) return places;
            const t = (d - start) / length;
            places.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, route });
        }
        start += length;
    }
    return places;
}

function distance(a: Point | undefined, b: Point | undefined): number {
    return a && b ? Math.hypot(b.x - a.x, b.z - a.z) : 0;
}

const LINE_PLACES: { readonly [L in MapLevel]: readonly LinePlace[] } = {
    1: linePlacesAt(1),
    2: linePlacesAt(2),
};

/** The line's places at a map level; its length is how many customers can wait in it. */
export function getLinePlaces(level: MapLevel): readonly LinePlace[] {
    return LINE_PLACES[level];
}

/** How many customers can wait in the line at a map level before no more come. */
export function getLineCapacity(level: MapLevel): number {
    return LINE_PLACES[level].length;
}
