import type { PropPiece } from "./MergedProps";

/**
 * Groups props by square of `size` metres on the ground, so each square can be merged into its
 * own meshes and culled off screen (and out of the shadow map) on its own.
 */
export function chunkPieces(pieces: readonly PropPiece[], size: number): PropPiece[][] {
    const chunks = new Map<string, PropPiece[]>();
    for (const piece of pieces) {
        const key = `${Math.floor(piece.x / size)},${Math.floor(piece.z / size)}`;
        const chunk = chunks.get(key);
        if (chunk) chunk.push(piece);
        else chunks.set(key, [piece]);
    }
    return [...chunks.values()];
}
