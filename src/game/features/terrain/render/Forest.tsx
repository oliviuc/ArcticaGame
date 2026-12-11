"use client";

import type { MapLevel } from "@/game/content/mapLevels";
import { MergedProps, type PropPiece } from "@/game/core/render/MergedProps";
import { chunkPieces } from "@/game/core/render/propChunks";
import { hashNoise } from "@/game/core/random/hashNoise";
import { MAP_SHAPES } from "../mapShapes";

const TREE_MODELS = ["tree-snow-a", "tree-snow-b", "tree-snow-c"] as const;

/**
 * Trees are merged in squares this big: each square is culled off screen on its own, and has
 * its own see-through cut, so only the trees hiding the player open up.
 */
const CHUNK_SIZE = 16;

function hash(n: number): number {
    return hashNoise(n, 41.3, 289.1);
}

/** The level's trees (mapShapes.ts) as props. */
function forestTrees(level: MapLevel): PropPiece[] {
    return MAP_SHAPES[level].trees.map((tree, i): PropPiece => ({
        id: TREE_MODELS[Math.floor(hash(i) * TREE_MODELS.length)] ?? TREE_MODELS[0],
        x: tree.x,
        z: tree.z,
        rotation: hash(i + 0.5) * Math.PI * 2,
        scale: tree.size,
    }));
}

/** Every tree of each level (for the reveal, which pops them up one by one). */
export const FOREST_TREES: { readonly [L in MapLevel]: readonly PropPiece[] } = {
    1: forestTrees(1),
    2: forestTrees(2),
};

const FOREST_CHUNKS: { readonly [L in MapLevel]: readonly (readonly PropPiece[])[] } = {
    1: chunkPieces(FOREST_TREES[1], CHUNK_SIZE),
    2: chunkPieces(FOREST_TREES[2], CHUNK_SIZE),
};

/** The forest outside the fence (none at level 1). */
export function Forest({ level }: { level: MapLevel }) {
    const chunks = FOREST_CHUNKS[level];
    return (
        <group>
            {chunks.map((pieces, i) => (
                <MergedProps key={`${level}-${i}`} pieces={pieces} seeThrough />
            ))}
        </group>
    );
}
