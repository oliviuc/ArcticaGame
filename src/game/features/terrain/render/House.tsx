"use client";

import { MAP_LEVELS, type MapLevel } from "@/game/content/mapLevels";
import { MergedProps, type PropPiece } from "@/game/core/render/MergedProps";

/** Holiday-kit tiles are 2.5 m after normalisation. */
const TILE = 2.5;

type Piece = readonly [id: string, tileX: number, tileZ: number, rotation: number];

/** A half-gable triangle (tall on its local -x edge), optionally mirrored. */
type Gable = readonly [tileX: number, tileZ: number, rotation: number, mirror: boolean];

/**
 * A house built from cabin tiles. Wall pieces sit on a tile's +z edge, so each is rotated to face
 * out (pi: north, -pi/2: west, pi/2: east). A roof slope piece has its ridge on its local -x
 * edge, so the west half is turned around. The front (+z) faces the market.
 */
interface HouseDesign {
    readonly walls: readonly Piece[];
    readonly roof: readonly Piece[];
    readonly gables: readonly Gable[];
    /** The boards in front of the door. */
    readonly porch: PropPiece;
}

/**
 * Level 1: a plain 2 x 1 tile hut. No windows, no chimney, an old plank doorstep. Its front is
 * where the cabin's will be, so the door never moves.
 */
const HUT: HouseDesign = {
    walls: [
        ["cabin-doorway", 0.5, 0, 0],
        ["cabin-wall", -0.5, 0, 0],
        ["cabin-wall", -0.5, 0, Math.PI],
        ["cabin-wall", 0.5, 0, Math.PI],
        ["cabin-wall", -0.5, 0, -Math.PI / 2],
        ["cabin-wall", 0.5, 0, Math.PI / 2],
        ["cabin-corner", -0.5, 0, 0],
        ["cabin-corner", 0.5, 0, Math.PI / 2],
        ["cabin-corner", 0.5, 0, Math.PI],
        ["cabin-corner", -0.5, 0, -Math.PI / 2],
    ],
    roof: [
        ["cabin-roof-snow", -0.5, 0, Math.PI],
        ["cabin-roof-snow", 0.5, 0, 0],
    ],
    gables: [
        [0.5, 0, 0, false],
        [-0.5, 0, 0, true],
        [-0.5, 0, Math.PI, false],
        [0.5, 0, Math.PI, true],
    ],
    porch: { id: "floor-old", x: 0.5 * TILE, z: 0.75 * TILE, scale: [0.8, 1, 0.5] },
};

/** Level 2: a 2 x 2 tile log cabin with windows, a chimney and a snowy porch. */
const CABIN: HouseDesign = {
    walls: [
        ["cabin-doorway", 0.5, 0.5, 0],
        ["cabin-window-a", -0.5, 0.5, 0],
        ["cabin-wall", -0.5, -0.5, Math.PI],
        ["cabin-wall", 0.5, -0.5, Math.PI],
        ["cabin-window-a", -0.5, -0.5, -Math.PI / 2],
        ["cabin-wall", -0.5, 0.5, -Math.PI / 2],
        ["cabin-window-a", 0.5, 0.5, Math.PI / 2],
        ["cabin-wall", 0.5, -0.5, Math.PI / 2],
        ["cabin-corner", -0.5, 0.5, 0],
        ["cabin-corner", 0.5, 0.5, Math.PI / 2],
        ["cabin-corner", 0.5, -0.5, Math.PI],
        ["cabin-corner", -0.5, -0.5, -Math.PI / 2],
    ],
    roof: [
        ["cabin-roof-snow", -0.5, -0.5, Math.PI],
        ["cabin-roof-snow", -0.5, 0.5, Math.PI],
        ["cabin-roof-snow-chimney", 0.5, -0.5, 0],
        ["cabin-roof-snow", 0.5, 0.5, 0],
    ],
    gables: [
        [0.5, 0.5, 0, false],
        [-0.5, 0.5, 0, true],
        [-0.5, -0.5, Math.PI, false],
        [0.5, -0.5, Math.PI, true],
    ],
    porch: { id: "floor-wood-snow", x: 0.5 * TILE, z: 1.2 * TILE, scale: [1, 1, 0.6] },
};

const DESIGNS: { readonly [L in MapLevel]: HouseDesign } = { 1: HUT, 2: CABIN };

function buildHouse(level: MapLevel): PropPiece[] {
    const { center } = MAP_LEVELS[level].house;
    const design = DESIGNS[level];
    const at = ([id, tileX, tileZ, rotation]: Piece, y = 0): PropPiece => ({
        id,
        x: center.x + tileX * TILE,
        y,
        z: center.z + tileZ * TILE,
        rotation,
    });
    return [
        ...design.walls.map((piece) => at(piece)),
        ...design.gables.map(([tileX, tileZ, rotation, mirror]) => ({
            ...at(["cabin-wall-roof", tileX, tileZ, rotation], TILE),
            scale: [mirror ? -1 : 1, 1, 1] as const,
        })),
        ...design.roof.map((piece) => at(piece, TILE)),
        { ...design.porch, x: center.x + design.porch.x, z: center.z + design.porch.z },
    ];
}

const HOUSES: { readonly [L in MapLevel]: readonly PropPiece[] } = {
    1: buildHouse(1),
    2: buildHouse(2),
};

/**
 * The settlement's main building at the top of the map: a hut, upgraded to a log cabin with the
 * map. Merged into a few draw calls; see-through around the player when they walk behind it.
 */
export function House({ level }: { level: MapLevel }) {
    return <MergedProps pieces={HOUSES[level]} seeThrough />;
}
