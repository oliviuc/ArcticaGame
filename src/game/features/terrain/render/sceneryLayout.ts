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
 * Hand-placed decoration inside the settlement at every map level (never on paths or pads; not
 * solid): small scenes rather than scattered props, so the snow never looks empty. Lanterns
 * light the paths; the east side has a campfire with benches, a sled and a snowman.
 */
export const DECOR: readonly PropPiece[] = [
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
    // South-east: a snowman in a hat.
];

/**
 * Decoration only the first settlement has: where the bigger one's market and village square
 * stand, and north of the pond, where its cannery's hiring plates lie.
 */
const DECOR_LEVEL_1: readonly PropPiece[] = [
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
    { id: "snow-pile", x: -17.5, z: -3.4, scale: 1.12 },
    { id: "signpost-single", x: -13.5, z: -1, rotation: -0.15, scale: 1.5 },
    { id: "lantern", x: -12.7, z: -2.7 },
    { id: "lantern", x: -4.6, z: -2.6 },
    // A rock: on the bigger map, rocks are ore rocks (mining's), so it stays in the village.
    { id: "rocks-small", x: -7.2, z: -9.8, rotation: 2.8 },
    // A sled with a crate and a bucket north of the pond, off the paths.
    { id: "sled-long", x: -9.4, z: -6.6, rotation: 0.15 },
    { id: "box", x: -8, z: -6.2, rotation: 0.4 },
    { id: "bucket", x: -11.6, z: -6.4, scale: 1.4 },
    { id: "snow-bunker", x: 12.5, z: 9.5, rotation: -0.4 },
    { id: "lantern", x: 5, z: 2 },
    { id: "bench", x: 9.6, z: 2.6, rotation: -Math.PI / 2 },
    { id: "snowman-hat", x: 13.2, z: 5.6, rotation: -0.3 },
    { id: "lantern", x: -3.4, z: 1.4 },
    { id: "lantern", x: 9.5, z: 10.8 },
    { id: "sled", x: 8.6, z: 6.4, rotation: 0.5 },
    { id: "chest", x: 9.9, z: 7.4, rotation: -0.4 },
];

/**
 * Decoration only the bigger settlement has room for (map level 2), in the ground it adds:
 * lanterns at each side gate and at the bends of the paths to them, a signpost at each gate, a
 * sled camp in the east, odds and ends by the pond and a snowman where the first market stood.
 * The grill stands in the north-east; the rocks are ore rocks (mining's), not decoration.
 */
const DECOR_LEVEL_2: readonly PropPiece[] = [
    // North gate.
    { id: "lantern", x: -7.2, z: -17.4 },
    { id: "lantern", x: -2.6, z: -17.4 },
    { id: "signpost", x: -2.2, z: -14.2, rotation: -0.4, scale: 1.6 },
    { id: "snowman-hat", x: -10.4, z: -17.2, rotation: 0.4 },
    { id: "snow-pile", x: 7.4, z: -17.6, rotation: 2.4 },
    // A lantern on the way to the grill.
    { id: "lantern", x: 9.8, z: -9.8 },
    // East gate and the east side.
    { id: "lantern", x: 24.6, z: -2.8 },
    { id: "lantern", x: 24.6, z: 1.8 },
    { id: "signpost", x: 22.4, z: -3.2, rotation: 2.6, scale: 1.6 },
    { id: "lantern", x: 15.6, z: -2 },
    { id: "snow-bunker", x: 18.4, z: -6.4, rotation: 1.3 },
    { id: "sled-long", x: 19.8, z: -3.6, rotation: -0.4 },
    { id: "box", x: 12.4, z: -1.6, rotation: 0.3 },
    { id: "barrel", x: 10.2, z: -1.6 },
    { id: "snow-pile", x: 6.4, z: 14.8, rotation: 0.7 },
    // Where the first market stood, west of the customers' road.
    { id: "snowman", x: -5.4, z: 11.4, rotation: 0.4 },
    { id: "snow-pile", x: -7.2, z: 13.4, rotation: 1.2 },
    { id: "lantern", x: -4.6, z: 9.4 },
    { id: "lantern", x: 5.8, z: 0.9 },
    { id: "bench", x: 9.4, z: 1.5, rotation: 0 },
    // West gate, the road to the storage and the pond's west shore.
    { id: "lantern", x: -31.6, z: -2.6 },
    { id: "lantern", x: -31.6, z: 1.6 },
    { id: "signpost", x: -29.4, z: 1.2, rotation: 0.6, scale: 1.6 },
    { id: "lantern", x: -23.9, z: -1.9 },
    { id: "lantern", x: -15, z: -7.8 },
    { id: "snow-pile", x: -26, z: -0.6, rotation: 0.3 },
    { id: "box", x: -30.4, z: 4.4, rotation: 0.2 },
    { id: "bucket", x: -29.6, z: 5.1, scale: 1.4 },
];

export const DECOR_BY_LEVEL: { readonly [L in MapLevel]: readonly PropPiece[] } = {
    1: DECOR_LEVEL_1,
    2: DECOR_LEVEL_2,
};
