import type { Point } from "@/game/core/math/vec2";
import { keysOf } from "@/game/core/records";
import type { MapLevel } from "./mapLevels";

/**
 * The wild places of the bigger map (map level 2): ore rocks mined for metal and the bears'
 * dens, hunted for meat. Both are fixed content, like the forest; their state (metal left, bears
 * about) is not saved, so a reload finds every rock whole and every bear back.
 */

/** A rock with ore veins: solid out to `radius`. Mining it with a pickaxe gives metal. */
export interface OreRockDef {
    readonly x: number;
    readonly z: number;
    /** 1 = a rock 1.3 m across and 0.9 m high. */
    readonly size: number;
}

/** Solid radius of an ore rock of size 1. */
export const ORE_ROCK_RADIUS = 0.76;

/**
 * A clearing in the forest where wild bears roam, each round its own spot in it. No trees grow
 * in it, so the way in from its gate is clear.
 */
export interface BearDenDef {
    readonly center: Point;
    /** The clearing's radius. */
    readonly radius: number;
    /** Each bear's spot, from the centre; it roams round it (`BALANCE.hunting.roam`). */
    readonly spots: readonly Point[];
    /**
     * Hunters' way from the grill's basket (`MAP.grill.supplierSlots`) to just inside the den's
     * gate, round the buildings and scenery between; the gate itself is added on.
     */
    readonly fromGrill: readonly Point[];
}

/** Four bears per den, spread round its middle. */
const DEN_SPOTS: readonly Point[] = [
    { x: -2, z: -1.4 },
    { x: 2.1, z: -1.2 },
    { x: -1.6, z: 1.9 },
    { x: 1.9, z: 1.7 },
];

/**
 * One den out along each side gate's path, where it is clear of trees all the way from the gate.
 * Hunters (workers.ts) each have their den.
 */
export const BEAR_DENS = {
    /** Straight from the basket to the east gate. */
    east: { center: { x: 36.6, z: -0.5 }, radius: 6.2, spots: DEN_SPOTS, fromGrill: [] },
    /**
     * Behind the grill, then west, north of the ore rock and the snow pile; far up the north
     * path, past the trees the lumberjacks fell first.
     */
    north: {
        center: { x: -4.9, z: -37.4 },
        radius: 5.8,
        spots: DEN_SPOTS,
        fromGrill: [
            { x: 17.6, z: -14 },
            { x: 8, z: -14.6 },
            { x: 4.6, z: -17.6 },
        ],
    },
    /** In front of the grill, past the house and along the west path. */
    west: {
        center: { x: -45.6, z: -0.5 },
        radius: 6.2,
        spots: DEN_SPOTS,
        fromGrill: [
            { x: 17.3, z: -10.6 },
            { x: 9.6, z: -8.8 },
            { x: 5.6, z: -5.4 },
            { x: 5.2, z: -1.2 },
            { x: -2.2, z: -1.6 },
            { x: -7.4, z: -3.4 },
            { x: -13.4, z: -4.4 },
            { x: -18.6, z: -4.1 },
            { x: -23.8, z: -3.2 },
        ],
    },
} as const satisfies Record<string, BearDenDef>;

export type BearDenId = keyof typeof BEAR_DENS;
export const BEAR_DEN_IDS = keysOf(BEAR_DENS);

/** One bear: its den and its spot there. Bears are numbered den by den. */
export interface BearDef {
    readonly den: BearDenId;
    readonly home: Point;
}

/**
 * The miners' quarry, out of the west gate just north of its path: five rocks close together in
 * a clearing of the forest. Miners (workers.ts) only mine the rocks within `radius` of its
 * centre: from the cannery's hopper (`MAP.cannery.supplierSlots`) along `way` to the west gate,
 * through it and on to `entry`, its edge by the path.
 */
export const QUARRY = {
    center: { x: -39.4, z: -9.4 },
    radius: 5,
    way: [
        { x: -17.2, z: -3.6 },
        { x: -24.2, z: -3.2 },
    ],
    entry: { x: -38.8, z: -4.6 },
} as const;

/**
 * Ore lies only out in the forest, past the fence: the quarry, a rock beside the north and the
 * east paths, and a couple at each den's edge (with the bears about).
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
    // At the dens' edges.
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

/** Every map level's ore rocks, dens and other glades (none in the starting village). */
export const WILDS: {
    readonly [L in MapLevel]: {
        readonly rocks: readonly OreRockDef[];
        readonly dens: readonly BearDenId[];
        readonly glades: readonly GladeDef[];
    };
} = {
    1: { rocks: [], dens: [], glades: [] },
    2: { rocks: ROCKS_LEVEL_2, dens: BEAR_DEN_IDS, glades: [QUARRY] },
};

function bearsOf(level: MapLevel): BearDef[] {
    const bears: BearDef[] = [];
    for (const den of WILDS[level].dens) {
        const { center, spots } = BEAR_DENS[den];
        for (const spot of spots) {
            bears.push({ den, home: { x: center.x + spot.x, z: center.z + spot.z } });
        }
    }
    return bears;
}

/** Every map level's bears, by index. */
export const BEARS: { readonly [L in MapLevel]: readonly BearDef[] } = {
    1: bearsOf(1),
    2: bearsOf(2),
};

/** Solid radius of an ore rock. */
export function oreRockRadius(rock: OreRockDef): number {
    return ORE_ROCK_RADIUS * rock.size;
}
