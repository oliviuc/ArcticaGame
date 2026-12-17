import type { MapLevel } from "@/game/content/mapLevels";
import type { PropPiece } from "@/game/core/render/models/MergedProps";
import { hashNoise } from "@/game/core/random/hashNoise";
import { MAP_SHAPES } from "@/game/features/terrain/mapShapes";

export const TREE_MODELS = ["tree-snow-a", "tree-snow-b", "tree-snow-c"] as const;

/** A fixed pseudo-random 0..1 per tree index (its model, its turn), the same every load. */
export function treeHash(n: number): number {
    return hashNoise(n, 41.3, 289.1);
}

/** The level's trees (mapShapes.ts) as props, by tree index. */
function forestTrees(level: MapLevel): PropPiece[] {
    return MAP_SHAPES[level].trees.map((tree, i): PropPiece => ({
        id: TREE_MODELS[Math.floor(treeHash(i) * TREE_MODELS.length)] ?? TREE_MODELS[0],
        x: tree.x,
        z: tree.z,
        rotation: treeHash(i + 0.5) * Math.PI * 2,
        scale: tree.size,
    }));
}

/** Every tree of each level (for the reveal, which pops them up one by one, and falling trees). */
export const FOREST_TREES: { readonly [L in MapLevel]: readonly PropPiece[] } = {
    1: forestTrees(1),
    2: forestTrees(2),
};

/** A tree of size 1 is this tall (the snowy pines), for things laid along a fallen one. */
export const TREE_HEIGHT = 4.8;

/**
 * A felled tree whips over away from whoever felled it (slowly at first, from the lean the axe
 * left it with, then fast), crashes down flat, bounces in the snow, then sinks into it.
 */
export const FALL = {
    seconds: 0.62,
    /** The lean it starts from (`LooseTreeViews` leaves a chopped tree about there). */
    lean: 0.17,
    angle: Math.PI / 2 - 0.06,
    /** How late the fall speeds up: higher hangs longer, then whips. */
    whip: 2.3,
    /** The bounce after it lands: how high it kicks back up (radians) and for how long. */
    bounce: 0.22,
    bounceSeconds: 0.36,
    /** It flattens as it hits the snow, springing back. */
    squash: 0.3,
    squashDamping: 9,
    /** Lies there a moment before sinking away. */
    restSeconds: 0.35,
    sinkSeconds: 0.5,
    sinkDepth: 1.4,
} as const;
