import { MAP } from "@/game/content/map";
import { MAP_LEVELS, type MapLevel } from "@/game/content/mapLevels";
import type { Point } from "@/game/core/math/vec2";
import { hashNoise } from "@/game/core/random/hashNoise";
import type { PropPiece } from "@/game/core/render/models/MergedProps";
import { chunkPieces } from "@/game/core/render/models/propChunks";
import { FENCE_OUTER_EDGE } from "@/game/features/terrain/render/fence/fenceLayout";

/** Deterministic noise so decoration is identical on every load. */
function hash(n: number): number {
    return hashNoise(n, 127.1, 311.7);
}

type RockId = "rocks-large" | "rocks-small";

/** Half extents of each rock model at scale 1: along its x axis and across (z). */
const ROCK_SIZE: Readonly<Record<RockId, { halfLength: number; halfDepth: number }>> = {
    "rocks-large": { halfLength: 3.9, halfDepth: 3.36 },
    "rocks-small": { halfLength: 1.9, halfDepth: 1.77 },
};

/** One row of rocks along a side of the map. Scales are [min, max]. */
interface WallRow {
    readonly rock: RockId;
    /** Gap between the fence's outer side and the row's inner face, in metres. */
    readonly offset: number;
    /** Distance between rocks along the row (they overlap, so there are no holes). */
    readonly spacing: number;
    readonly length: readonly [number, number];
    readonly height: readonly [number, number];
    readonly depth: readonly [number, number];
}

/**
 * Snowy cliffs behind the base, rising row by row until they fill the view, so nothing but
 * rock is ever seen past the edge. The camera looks north, so the north side needs the most.
 */
const CLIFFS: readonly WallRow[] = [
    {
        rock: "rocks-large",
        offset: 0.3,
        spacing: 5.4,
        length: [1.15, 1.45],
        height: [1.5, 2],
        depth: [1.05, 1.3],
    },
    {
        rock: "rocks-large",
        offset: 5.5,
        spacing: 6.2,
        length: [1.3, 1.6],
        height: [2.1, 2.7],
        depth: [1.1, 1.3],
    },
    {
        rock: "rocks-large",
        offset: 11,
        spacing: 7.4,
        length: [1.6, 1.9],
        height: [2.6, 3.2],
        depth: [1.3, 1.5],
    },
    {
        rock: "rocks-large",
        offset: 17.5,
        spacing: 8.8,
        length: [1.9, 2.3],
        height: [3, 3.6],
        depth: [1.5, 1.8],
    },
];
/** The west and east edges are seen side-on, so fewer rows fill the view there. */
const SIDE_CLIFFS = CLIFFS.slice(0, 3);
/**
 * The bottom edge is between the camera and the player: each row stays below the line of
 * sight from the player to the camera (about 1.4 m of height per metre of distance), so the
 * rocks rise away from the road without ever hiding anyone on it.
 */
const SOUTH_ROCKS: readonly WallRow[] = [
    {
        rock: "rocks-small",
        offset: 1.6,
        spacing: 2.9,
        length: [0.9, 1.2],
        height: [0.6, 0.85],
        depth: [0.8, 1],
    },
    {
        rock: "rocks-large",
        offset: 4.6,
        spacing: 5.4,
        length: [1.1, 1.4],
        height: [0.9, 1.3],
        depth: [1, 1.2],
    },
    {
        rock: "rocks-large",
        offset: 10,
        spacing: 7.4,
        length: [1.6, 1.9],
        height: [1.8, 2.4],
        depth: [1.2, 1.4],
    },
];
/** How far the north and south walls run past the corners, to close them off. */
const CORNER_REACH = 16;
/** The road leaves the gate through a gap this wide in the south rocks. */
const ROAD_GAP_HALF_WIDTH = MAP.gate.halfWidth + 1.4;

interface WallSide {
    /** Start and end of the side, on the playable edge. */
    readonly from: Point;
    readonly to: Point;
    /** Unit vector pointing out of the map. */
    readonly outX: number;
    readonly outZ: number;
    readonly rows: readonly WallRow[];
}

/**
 * The map's limit: walls of rock just outside the world's edge (at level 1, just outside the
 * fence), built from the world so they move when the map grows. The customers' road leaves the
 * south gate through a gap in the south rocks.
 */
function wallSides(level: MapLevel): WallSide[] {
    const bounds = MAP_LEVELS[level].world;
    const { gate } = MAP;
    return [
        {
            from: { x: bounds.minX - CORNER_REACH, z: bounds.minZ },
            to: { x: bounds.maxX + CORNER_REACH, z: bounds.minZ },
            outX: 0,
            outZ: -1,
            rows: CLIFFS,
        },
        {
            from: { x: bounds.minX, z: bounds.minZ - 2 },
            to: { x: bounds.minX, z: bounds.maxZ },
            outX: -1,
            outZ: 0,
            rows: SIDE_CLIFFS,
        },
        {
            from: { x: bounds.maxX, z: bounds.minZ - 2 },
            to: { x: bounds.maxX, z: bounds.maxZ },
            outX: 1,
            outZ: 0,
            rows: SIDE_CLIFFS,
        },
        {
            from: { x: bounds.minX - CORNER_REACH, z: bounds.maxZ },
            to: { x: gate.x - ROAD_GAP_HALF_WIDTH, z: bounds.maxZ },
            outX: 0,
            outZ: 1,
            rows: SOUTH_ROCKS,
        },
        {
            from: { x: gate.x + ROAD_GAP_HALF_WIDTH, z: bounds.maxZ },
            to: { x: bounds.maxX + CORNER_REACH, z: bounds.maxZ },
            outX: 0,
            outZ: 1,
            rows: SOUTH_ROCKS,
        },
    ];
}

function between([min, max]: readonly [number, number], t: number): number {
    return min + (max - min) * t;
}

function boundaryWalls(level: MapLevel): PropPiece[] {
    const pieces: PropPiece[] = [];
    let seed = 1000;
    for (const side of wallSides(level)) {
        const sideLength = Math.hypot(side.to.x - side.from.x, side.to.z - side.from.z);
        const alongX = (side.to.x - side.from.x) / sideLength;
        const alongZ = (side.to.z - side.from.z) / sideLength;
        // Rotation that turns the rock's depth (local z) to face out of the map.
        const facing = Math.atan2(side.outX, side.outZ);
        for (const row of side.rows) {
            const size = ROCK_SIZE[row.rock];
            // Spread evenly so the end rocks finish flush with the ends of the side.
            const half = size.halfLength * row.length[1];
            const usable = Math.max(sideLength - 2 * half, 0);
            const count = Math.ceil(usable / row.spacing) + 1;
            const step = usable / Math.max(count - 1, 1);
            for (let i = 0; i < count; i++) {
                seed++;
                const depth = between(row.depth, hash(seed + 1));
                const out = FENCE_OUTER_EDGE + row.offset + size.halfDepth * depth;
                const t = half + step * i + (hash(seed + 2) - 0.5) * step * 0.3;
                pieces.push({
                    id: row.rock,
                    x: side.from.x + alongX * t + side.outX * out,
                    z: side.from.z + alongZ * t + side.outZ * out,
                    // Either way round (the rocks are nearly symmetric), slightly askew.
                    rotation:
                        facing +
                        (hash(seed + 3) < 0.5 ? 0 : Math.PI) +
                        (hash(seed + 4) - 0.5) * 0.3,
                    scale: [
                        between(row.length, hash(seed + 5)),
                        between(row.height, hash(seed + 6)),
                        depth,
                    ],
                });
            }
        }
    }
    return pieces;
}

/** Walls are merged in squares this big, so the ones off screen are not drawn. */
const WALL_CHUNK_SIZE = 36;

/** Every rock of each level's walls (for the reveal, which moves them one by one). */
export const WALL_ROCKS: { readonly [L in MapLevel]: readonly PropPiece[] } = {
    1: boundaryWalls(1),
    2: boundaryWalls(2),
};

/**
 * Nothing grows past the walls: they are the edge of the world at each map level. Grouped by
 * square: as one mesh, level 2's 213 rocks were drawn whole, twice with the shadow pass (340k
 * triangles in view at the start instead of 205k).
 */
export const BOUNDARY_WALLS: { readonly [L in MapLevel]: readonly (readonly PropPiece[])[] } = {
    1: chunkPieces(WALL_ROCKS[1], WALL_CHUNK_SIZE),
    2: chunkPieces(WALL_ROCKS[2], WALL_CHUNK_SIZE),
};

/**
 * Decoration only the first settlement has: where the bigger one's market and village square
 * stand, and north of the pond, where its cannery's hiring plates lie.
 */
const DECOR_LEVEL_1: readonly PropPiece[] = [
    { id: "snow-pile", x: 7.6, z: 3.4, rotation: 1.9 },
    { id: "snow-pile", x: 8.2, z: -6.6, rotation: 0.9 },
    { id: "snowman", x: 6.4, z: -2.9, rotation: -0.5 },
    { id: "lantern", x: -10.6, z: 11.6 },
    { id: "signpost", x: -9.4, z: 13.6, rotation: 0.3, scale: 1.6 },
    { id: "barrel", x: 4.6, z: -4.6 },
    { id: "box", x: 4.5, z: -3.6, rotation: 0.4 },
    // A campfire east of the house, with benches round it, a water barrel, a bucket and a crate.
    { id: "campfire-pit", x: 9.4, z: -3, scale: 1.7 },
    { id: "bench", x: 9.2, z: -5.4, rotation: 0.15 },
    { id: "bench", x: 12, z: -3.2, rotation: -Math.PI / 2 + 0.1 },
    { id: "barrel-open", x: 11.8, z: -5.6 },
    { id: "bucket", x: 11.2, z: -1.8, scale: 1.4 },
    { id: "box", x: 13.9, z: -3, rotation: 0.6 },

    // A windbreak of firs, clear of the walk from the cabin to the docks.
    { id: "tree-snow-a", x: -24, z: -3.6, scale: 1.15 },
    { id: "tree-snow-b", x: -21.4, z: -6.3, scale: 1.34 },
    { id: "tree-snow-c", x: -19, z: -4.9, scale: 0.82 },
    { id: "tree-snow-a", x: -16.4, z: -7.7, scale: 1.02 },
    { id: "tree-snow-b", x: -14.3, z: -5.4, scale: 1.23 },
    { id: "tree-snow-c", x: -15.9, z: -3.7, scale: 0.68 },
    { id: "tree-snow-a", x: -11.6, z: -9.2, scale: 0.91 },
    { id: "tree-snow-b", x: -5.6, z: -6.9, scale: 1.25 },
    { id: "tree-snow-a", x: -3.6, z: -5.2, scale: 0.78 },
    { id: "tree-snow-c", x: -1, z: -8, scale: 1.03 },
    { id: "tree-snow-c", x: 4.8, z: -8.05, scale: 1.15 },
    { id: "tree-snow-a", x: 7.2, z: -6.9, scale: 0.8 },
    { id: "tree-snow-b", x: -9.4, z: 9.1, scale: 0.74 },
    { id: "tree-snow-c", x: -9, z: 11.4, scale: 0.52 },
    { id: "snowman-hat", x: -6.6, z: -3.5, rotation: -0.4, scale: 1.1 },
    { id: "snow-pile", x: -20, z: -3.9, scale: 1.12 },
    { id: "signpost-single", x: -15.25, z: -1.38, rotation: -0.15, scale: 1.5 },
    { id: "lantern", x: -13.1, z: -2.55 },
    { id: "lantern", x: -4.6, z: -2.6 },
    // A rock: on the bigger map, rocks are ore rocks (mining's), so it stays in the village.
    { id: "rocks-small", x: -7.2, z: -9.8, rotation: 2.8 },
    // A sled with a crate and a bucket north of the pond, off the paths.
    { id: "sled-long", x: -9.4, z: -6.6, rotation: 0.9 },
    { id: "box", x: -8, z: -6.2, rotation: 0.4 },
    { id: "bucket", x: -11.6, z: -6.4, scale: 1.4 },
    { id: "snow-bunker", x: 12.5, z: 9.5, rotation: -0.4 },
    // East of the backpack plate, not in front of it: a post south of it hides its price.
    { id: "lantern", x: 7.3, z: 1.6 },
    { id: "bench", x: 9.6, z: 2.6, rotation: -Math.PI / 2 },
    { id: "snowman-hat", x: 13.2, z: 5.6, rotation: -0.3 },
    { id: "lantern", x: -3.4, z: 1.4 },
    { id: "lantern", x: 9.5, z: 10.8 },
    { id: "sled", x: 8.6, z: 6.4, rotation: 0.5 },
    { id: "chest", x: 9.9, z: 7.4, rotation: -0.4 },
];

/** Keep tall trees behind roofs and frame each approach with pines of different ages. */
const groves = [
    [-29.1, -9.25, 1.04],
    [-27.8, -10.7, 0.77],
    [-26.3, -11.8, 1.17],
    [-25, -14.3, 0.8],
    [-9.3, -15.7, 0.83],
    [-8.7, -13.6, 0.55],
    [-10.3, -7.4, 1.02],
    [-9.1, -8.6, 0.71],
    [-8.48, -6.64, 0.5],
    [-18.1, -1.4, 0.67],
    [-17, -1.8, 0.49],
    [-7.48, -1.05, 0.59],
    [-1.62, -9.24, 0.77],
    [4.8, -7.35, 0.88],
    [4.7, -5.66, 0.57],
    [3.25, -15.45, 0.68],
    [9.95, -15.45, 1.01],
    [10.1, -13.74, 0.53],
    [17.75, -14.7, 1.23],
    [19.2, -13.85, 0.79],
    [20.9, -12.42, 0.94],
    [21.15, -10.6, 0.58],
    [23.96, -6.42, 0.86],
    [14.36, -2.89, 0.55],
    [-9.47, 9.56, 0.72],
    [-8.58, 10.82, 0.49],
    [-3.41, 13.7, 0.84],
    [-3.13, 15.35, 0.47],
    [4.7, 10.76, 0.72],
    [5.9, 11.77, 0.5],
    [22.82, 9.36, 0.95],
    [23.72, 7.4, 0.6],
    [3.84, 16.85, 0.87],
    [5.31, 16.42, 0.57],
    [-29.46, 11.53, 0.69],
    [-30.1, 10, 0.55],
] as const;

const DECOR_LEVEL_2: readonly PropPiece[] = [
    ...groves.map(([x, z, scale], i) => ({
        id: i % 3 === 0 ? "tree-snow-b" : i % 3 === 1 ? "tree-snow-a" : "tree-snow-c",
        x,
        z,
        scale,
        rotation: i * 2.4,
    })),
    { id: "lantern", x: -7.2, z: -17.4 },
    { id: "lantern", x: -2.6, z: -17.4 },
    { id: "signpost", x: -2.25, z: -12, rotation: -0.35, scale: 1.45 },
    { id: "lantern", x: -2.12, z: -8.2 },
    { id: "lantern", x: 5.7, z: -9.5 },
    { id: "lantern", x: 9.2, z: -7.8 },
    { id: "lantern", x: 18.1, z: -2 },
    { id: "lantern", x: 24.6, z: -2.8 },
    { id: "lantern", x: 24.6, z: 1.8 },
    { id: "signpost", x: 23, z: -2.25, rotation: 2.6, scale: 1.45 },
    { id: "snowman-hat", x: 7.84, z: -13.1, rotation: -0.32 },
    { id: "campfire-pit", x: 11.45, z: -3.54, scale: 1.45 },
    { id: "bench", x: 10.3, z: -1.66, rotation: Math.PI },
    { id: "bench", x: 13.48, z: -3.34, rotation: -Math.PI / 2 },
    { id: "barrel", x: 12.48, z: -1.94 },
    { id: "bucket", x: 12.92, z: -1.16 },
    { id: "lantern", x: 8.95, z: -2.18 },
    { id: "sled-long", x: 21.2, z: 11.16, rotation: -0.36 },
    { id: "chest", x: 19.55, z: 11.1 },
    { id: "snowman-hat", x: 18.56, z: 10.34, rotation: -0.6 },
    { id: "bench", x: 22.71, z: 4.17, rotation: -Math.PI / 2 },
    { id: "lantern", x: 22.65, z: 5.95 },
    { id: "barrel", x: 21.6, z: -2.53 },
    { id: "box", x: 22.51, z: -2.48, rotation: 0.32 },
    { id: "lantern", x: 7.4, z: 0.9 },
    { id: "snowman", x: 7.3, z: -2.9, rotation: -0.52 },
    { id: "lantern", x: -4.6, z: 9.6 },
    { id: "bench", x: -3.58, z: 11.6, rotation: -0.9 },
    { id: "sled", x: -9.2, z: 15.9, rotation: 0.9 },
    { id: "box", x: -10.1, z: 15.2, rotation: 0.4 },
    { id: "lantern", x: -31.6, z: -2.6 },
    { id: "lantern", x: -31.6, z: 1.6 },
    { id: "signpost", x: -29.4, z: 1.2, rotation: 0.6, scale: 1.6 },
    { id: "box", x: -30.4, z: 4.4, rotation: 0.2 },
    { id: "bucket", x: -29.6, z: 5.1, scale: 1.4 },
    { id: "lantern", x: -19.4, z: -2.35 },
    { id: "lantern", x: -13.4, z: -2.36 },
    { id: "lantern", x: -6.25, z: -5.88 },
    { id: "lantern", x: -5.77, z: 1.16 },
    { id: "barrel", x: -12.96, z: -0.69 },
    { id: "box", x: -12.96, z: 0.22, rotation: -0.3 },
    { id: "sled-long", x: -9.17, z: -10.55, rotation: -0.33 },
    { id: "lantern", x: 3.4, z: 12.35 },
    { id: "lantern", x: -2.24, z: 16.8 },
];

export const DECOR_BY_LEVEL: { readonly [L in MapLevel]: readonly PropPiece[] } = {
    1: DECOR_LEVEL_1,
    2: DECOR_LEVEL_2,
};

// Keep the reveal in one batch, then let the camera cull the four quarters independently.
export const DECOR_CHUNKS = {
    1: [DECOR_LEVEL_1],
    2: chunkPieces(DECOR_LEVEL_2, 32),
};
