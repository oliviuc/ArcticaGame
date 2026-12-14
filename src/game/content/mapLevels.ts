import type { Superellipse } from "@/game/core/math/superellipse";
import type { Point } from "@/game/core/math/vec2";
import type { ResourceId } from "./resources";

/** An axis-aligned rectangle on the ground. */
export interface Rect {
    readonly minX: number;
    readonly maxX: number;
    readonly minZ: number;
    readonly maxZ: number;
}

/** Where a gate sits: the middle of that side of the settlement (the south one at MAP.gate.x). */
export type GateSide = "south" | "west" | "north" | "east";

/** Trees filling the world outside the fence. */
export interface ForestDef {
    /** Fixed seed, so the forest is the same in every game. */
    readonly seed: number;
    /** One tree per square of this size, placed at random inside it. */
    readonly spacing: number;
    /** Share of squares left empty, for small clearings. */
    readonly emptyShare: number;
    /** Tree size multiplier, [min, max] (1 = a 4.8 m snowy pine). */
    readonly size: readonly [number, number];
    /** A tree is solid out to this radius at size 1 (its lowest branches reach 1.5 m). */
    readonly trunkRadius: number;
    /** Free ground beyond the fence's walking clearance, so the player can walk all round it. */
    readonly clearing: number;
    /** Paths from each side gate straight out to the edge of the world are this wide. */
    readonly pathWidth: number;
    /** No trees this close to the world's edge (the rock walls). */
    readonly edgeMargin: number;
}

/**
 * The village square (scenery only: nothing on it is solid): a round cobbled plaza with a
 * fire pit in the middle, a bench on each northern diagonal facing it, a notice board on its
 * south rim and a planter of berry bushes on every diagonal, set along the rim, their middle facing the fire. Offsets and
 * distances are from `center`.
 */
export interface PlazaDef {
    readonly center: Point;
    /** The paving's radius. */
    readonly radius: number;
    /** The fire pit's ring of stones. */
    readonly fireRadius: number;
    /** One north-west and one north-east of the fire, turned 45° to face it. */
    readonly bench: {
        readonly distance: number;
        readonly halfLength: number;
        readonly halfDepth: number;
    };
    /** South of the fire, facing the camera. */
    readonly board: {
        readonly offsetZ: number;
        readonly halfWidth: number;
        readonly halfDepth: number;
    };
    /** One on each diagonal, its length along the rim (behind the benches in the north). */
    readonly planter: {
        readonly distance: number;
        readonly halfWidth: number;
        readonly halfDepth: number;
    };
    /**
     * Salespeople walk round the square, never across it, between it and the house: between
     * the fish basket and the market by `passBasket`, between the log crib and the market by
     * the two `passNorth` points (west one first).
     */
    readonly passBasket: Point;
    readonly passNorth: readonly [Point, Point];
}

export interface MapLevelDef {
    /**
     * The fenced settlement: a rounded box (exponent 4: gently curving sides and wide round
     * corners). The fence follows its outline just outside it (MAP.fence.offset).
     */
    readonly settlement: Superellipse;
    /** Everywhere the player can walk, inside and outside the fence. Rock walls stand around it. */
    readonly world: Rect;
    /** Openings in the fence. Each is MAP.gate.halfWidth either side of its middle. */
    readonly gates: readonly GateSide[];
    /**
     * The house, a solid box. Its front (+z) is at the door: new employees walk out of `door`,
     * just in front of it, and its paths start there.
     */
    readonly house: {
        readonly center: Point;
        readonly door: Point;
        readonly halfWidth: number;
        readonly halfDepth: number;
    };
    readonly forest: ForestDef | null;
    /** What the settlement trades: the storage keeps these and the market's counters sell them. */
    readonly goods: readonly ResourceId[];
    /**
     * How far from its level-1 place the whole market stands: the stall and its counters, its
     * cash pile, the plates beside it and the customers' queues and lanes (`atMarket`).
     */
    readonly marketShift: Point;
    /**
     * Where customers wait while every counter's queue is full: one line back along their way in
     * (`MAP.customerRoad`), from its first place through each turn after it, then down the road
     * to where they appear. Its first place is on the way in to every counter, as close to the
     * queues as the lanes leave room for.
     */
    readonly customerLine: readonly Point[];
    readonly plaza: PlazaDef | null;
}

const SETTLEMENT_1 = {
    center: { x: -6.75, z: 3.75 },
    halfWidth: 22.75,
    halfDepth: 14.75,
    exponent: 4,
} as const satisfies Superellipse;

/**
 * Map levels. Level 1 is just the fenced settlement around a small hut. Upgrading the house
 * (a purchase) to level 2 turns the hut into a log cabin, widens the settlement to the sides and
 * the north, opens gates west, north and east, and grows the world about 4.5 times, filled with
 * forest. The south edge and the customers' road never move; the market moves into the
 * south-east corner (`marketShift`) and a village square takes the middle.
 */
export const MAP_LEVELS = {
    1: {
        settlement: SETTLEMENT_1,
        world: {
            minX: SETTLEMENT_1.center.x - SETTLEMENT_1.halfWidth,
            maxX: SETTLEMENT_1.center.x + SETTLEMENT_1.halfWidth,
            minZ: SETTLEMENT_1.center.z - SETTLEMENT_1.halfDepth,
            maxZ: SETTLEMENT_1.center.z + SETTLEMENT_1.halfDepth,
        },
        gates: ["south"],
        // One tile deep: a 5 x 2.5 m hut, its front where the cabin's will be.
        house: {
            center: { x: 1.2, z: -2.55 },
            door: { x: 2.45, z: -0.8 },
            halfWidth: 2.6,
            halfDepth: 1.35,
        },
        forest: null,
        goods: ["fish"],
        marketShift: { x: 0, z: 0 },
        // Just inside the gate: the second counter's queue and the leaving customers' lane
        // leave no room nearer the counters.
        customerLine: [{ x: -0.7, z: 18.2 }],
        plaza: null,
    },
    2: {
        settlement: {
            center: { x: -4.875, z: -0.5 },
            halfWidth: 28.125,
            halfDepth: 19,
            exponent: 4,
        },
        world: { minX: -56, maxX: 42, minZ: -44, maxZ: 18.5 },
        gates: ["south", "west", "north", "east"],
        // Two tiles deep: the 5 x 5 m log cabin, set back north of the hut's front by 1.6 m,
        // with a deck and a few steps to its door.
        house: {
            center: { x: 1.2, z: -5.4 },
            door: { x: 2.45, z: -2.4 },
            halfWidth: 2.6,
            halfDepth: 2.6,
        },
        forest: {
            seed: 20261211,
            spacing: 3.6,
            emptyShare: 0.12,
            size: [0.8, 1.25],
            trunkRadius: 1,
            clearing: 2.5,
            pathWidth: 5,
            edgeMargin: 1,
        },
        goods: ["fish", "log"],
        // The market moves to the south-east corner, leaving the middle to the village square.
        marketShift: { x: 14.5, z: -4 },
        // On the enter lane just short of the first counter's queue, back along it to the road.
        customerLine: [
            { x: 7, z: 11.9 },
            { x: -0.7, z: 11.9 },
        ],
        plaza: {
            center: { x: -0.2, z: 6.3 },
            radius: 4.3,
            fireRadius: 1.1,
            bench: { distance: 2.45, halfLength: 1, halfDepth: 0.38 },
            board: { offsetZ: 3.3, halfWidth: 1.1, halfDepth: 0.25 },
            planter: { distance: 3.55, halfWidth: 0.85, halfDepth: 0.42 },
            passBasket: { x: 0, z: 1.2 },
            passNorth: [
                { x: -2.4, z: -1.7 },
                { x: 3.6, z: -0.9 },
            ],
        },
    },
} as const satisfies Record<number, MapLevelDef>;

export type MapLevel = keyof typeof MAP_LEVELS;

/** In order, lowest first. */
export const MAP_LEVEL_IDS: readonly MapLevel[] = [1, 2];

export function isMapLevel(level: number): level is MapLevel {
    return MAP_LEVEL_IDS.some((known) => known === level);
}

/** Where something that stands with the market (given by its level-1 place) is at `level`. */
export function atMarket(level: MapLevel, point: Point): Point {
    const { x, z } = MAP_LEVELS[level].marketShift;
    return { x: point.x + x, z: point.z + z };
}

export function getMapLevelDef(level: MapLevel): MapLevelDef {
    return MAP_LEVELS[level];
}
