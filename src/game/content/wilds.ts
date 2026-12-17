import type { Point } from "@/game/core/math/vec2";
import { keysOf } from "@/game/core/records";
import type { MapLevel } from "./mapLevels";

/** A rock with ore veins: solid out to `radius`. Mining it with a pickaxe gives metal. */
export interface OreRockDef {
    readonly x: number;
    readonly z: number;
    /** 1 = a rock 1.3 m across and 0.9 m high. */
    readonly size: number;
}

/** Solid radius of an ore rock of size 1. */
export const ORE_ROCK_RADIUS = 0.76;

/** Routes are for staff only. Wildlife walks among the trees, without reserved clearings. */
export const HUNTER_ROUTES = {
    // Follow the apron south to the east road, clear of the cottage at the bend.
    east: { center: { x: 32, z: -0.5 }, fromGrill: [{ x: 18.25, z: -1.35 }] },
    north: {
        center: { x: -4.9, z: -26 },
        fromGrill: [
            { x: 18, z: -11.4 },
            { x: 5, z: -10.9 },
            { x: -3.8, z: -11.4 },
        ],
    },
    /** In front of the grill, past the house and along the west path. */
    west: {
        center: { x: -39, z: -0.5 },
        fromGrill: [
            { x: 17.6, z: -6.6 },
            { x: 9.6, z: -6.4 },
            { x: 5.6, z: -5.4 },
            { x: 5.2, z: -1.2 },
            { x: -2.2, z: -1.6 },
            { x: -7.4, z: -3.4 },
            { x: -13.4, z: -4.4 },
            { x: -18.6, z: -4.1 },
            { x: -23.8, z: -3.2 },
        ],
    },
} as const;
export type HunterRouteId = keyof typeof HUNTER_ROUTES;
export const HUNTER_ROUTE_IDS = keysOf(HUNTER_ROUTES);

export interface BearDef {
    readonly route: HunterRouteId;
    readonly home: Point;
    readonly angle: number;
}

function trail(route: HunterRouteId, x: number, z: number, angle: number): BearDef {
    return { route, home: { x, z }, angle };
}

export const BEARS: Record<MapLevel, readonly BearDef[]> = {
    1: [],
    2: [
        trail("east", 34, -0.5, 0),
        trail("east", 39, -8, 1.2),
        trail("east", 37, 8, 0.8),
        trail("east", 30, 14, -0.4),
        trail("east", 31, -15, 1.2),
        trail("east", 38, -23, 1.9),
        trail("east", 33, -35, 0.3),
        trail("north", 21, -28, 0.6),
        trail("north", 16, -39, 0.1),
        trail("north", 7, -31, 2.4),
        trail("north", -4.8, -28, 1.57),
        trail("north", -5, -39, -0.25),
        trail("north", -17, -30, 0.6),
        trail("north", -25, -38, -0.4),
        trail("north", -29, -25, 0.35),
        trail("west", -41, -36, 0.5),
        trail("west", -49, -26, 1.2),
        trail("west", -39, -19, -0.9),
        trail("west", -51, -11, 0.3),
        trail("west", -41, -0.5, 0),
        trail("west", -50, 5, 1.6),
        trail("west", -38, 12, -0.4),
    ],
};

/**
 * The miners' quarry, out of the west gate just north of its path: five rocks close together in
 * a clearing of the forest. Miners (workers.ts) only mine the rocks within `radius` of its
 * centre: from the cannery's hopper (`MAP.cannery.supplierSlots`) along `way` to the west gate,
 * through it and on to `entry`, its edge by the path.
 */
export const QUARRY = {
    center: { x: -39.4, z: -9.4 },
    radius: 5,
    way: [{ x: -30.8, z: -2.3 }],
    entry: { x: -38.8, z: -4.6 },
} as const;

/**
 * Ore lies only out in the forest, past the fence: the quarry, a rock beside the north and the
 * east paths, and a couple at the forest edges.
 */
const ROCKS_LEVEL_2: readonly OreRockDef[] = [
    // The quarry.
    { x: -41.2, z: -9.8, size: 1.2 },
    { x: -38.2, z: -11.6, size: 1.05 },
    { x: -37.4, z: -7.8, size: 1.1 },
    { x: -40.4, z: -6.4, size: 1 },
    { x: -40.5, z: -13, size: 1.1 },
    // Beside the north and the east paths.
    { x: -9.4, z: -26.8, size: 1.1 },
    { x: 31.6, z: 4.2, size: 1.05 },
    // Deeper in the woods.
    { x: 41, z: 4.2, size: 1.2 },
    { x: 33.4, z: -5.2, size: 1 },
    { x: 0.4, z: -39.6, size: 1.1 },
    { x: -10.2, z: -34.6, size: 1 },
    { x: -49.8, z: -4.8, size: 1.15 },
    { x: -42.2, z: 4, size: 1 },
];

/** Open ground in the forest: no tree grows within `radius` of `center`. */
export interface GladeDef {
    readonly center: Point;
    readonly radius: number;
}

/** Every map level's ore rocks and glades (none in the starting village). */
export const WILDS: {
    readonly [L in MapLevel]: {
        readonly rocks: readonly OreRockDef[];
        readonly glades: readonly GladeDef[];
    };
} = {
    1: { rocks: [], glades: [] },
    2: { rocks: ROCKS_LEVEL_2, glades: [QUARRY] },
};

/** Solid radius of an ore rock. */
export function oreRockRadius(rock: OreRockDef): number {
    return ORE_ROCK_RADIUS * rock.size;
}
