"use client";

import { MAP } from "@/game/content/map";
import { MergedProps, type PropPiece } from "@/game/core/render/MergedProps";

/** Holiday-kit tiles are 2.5 m after normalisation. */
const TILE = 2.5;

type Piece = readonly [id: string, tileX: number, tileZ: number, rotation: number];

/**
 * 2 x 2 tile log cabin. Wall pieces sit on a tile's +z edge, so each is rotated to face out.
 * Front (+z) has the door, facing the market.
 */
const WALLS: readonly Piece[] = [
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
];

/**
 * Gable roof with its ridge running north-south through the middle. A roof slope piece has
 * its ridge on its local -x edge, so the west half is turned around.
 */
const ROOF: readonly Piece[] = [
    ["cabin-roof-snow", -0.5, -0.5, Math.PI],
    ["cabin-roof-snow", -0.5, 0.5, Math.PI],
    ["cabin-roof-snow-chimney", 0.5, -0.5, 0],
    ["cabin-roof-snow", 0.5, 0.5, 0],
];

/** Half-gable triangles (tall on their local -x edge) closing the north and south ends. */
const GABLES: readonly (readonly [
    tileX: number,
    tileZ: number,
    rotation: number,
    mirror: boolean,
])[] = [
    [0.5, 0.5, 0, false],
    [-0.5, 0.5, 0, true],
    [-0.5, -0.5, Math.PI, false],
    [0.5, -0.5, Math.PI, true],
];

const { center } = MAP.base;

const at = ([id, tileX, tileZ, rotation]: Piece, y = 0): PropPiece => ({
    id,
    x: center.x + tileX * TILE,
    y,
    z: center.z + tileZ * TILE,
    rotation,
});

const CABIN: readonly PropPiece[] = [
    ...WALLS.map((piece) => at(piece)),
    ...GABLES.map(([tileX, tileZ, rotation, mirror]) => ({
        ...at(["cabin-wall-roof", tileX, tileZ, rotation], TILE),
        scale: [mirror ? -1 : 1, 1, 1] as const,
    })),
    ...ROOF.map((piece) => at(piece, TILE)),
    {
        id: "floor-wood-snow",
        x: center.x + 0.5 * TILE,
        z: center.z + 1.2 * TILE,
        scale: [1, 1, 0.6],
    },
];

/**
 * The settlement's main building at the centre of the map, merged into a few draw calls.
 * See-through around the player, who often walks behind it on the way to the lake.
 */
export function BaseCabin() {
    return <MergedProps pieces={CABIN} seeThrough />;
}
