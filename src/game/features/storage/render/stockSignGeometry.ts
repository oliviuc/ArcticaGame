import type { BufferGeometry } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";

/** A stock sign's board: its size, and how far from the middle each post behind it stands. */
export interface StockSignShape {
    readonly width: number;
    readonly height: number;
    readonly depth: number;
    readonly postX: number;
}

export const STOCK_SIGN_COLORS = {
    /** The board, which the face is painted on. */
    wood: "#a8683a",
    rope: "#d9b77c",
    snow: "#ffffff",
} as const;

/**
 * A stock sign's board in its own space (upright, facing +z, its centre at the origin): a
 * rounded plank with a rope knot over each post and snow lying on its top edge.
 */
export function createStockSignBoardGeometry(shape: StockSignShape): BufferGeometry {
    const { width, height, depth, postX } = shape;
    const { wood, rope, snow } = STOCK_SIGN_COLORS;
    const parts: BufferGeometry[] = [];
    parts.push(placePart(new RoundedBoxGeometry(width, height, depth, 3, 0.045), wood, 0, 0, 0));
    for (const side of [-1, 1]) {
        const knot = new RoundedBoxGeometry(0.2, 0.24, 0.1, 2, 0.045);
        parts.push(placePart(knot, rope, side * postX, height / 2 - 0.03, 0.03));
    }
    for (const [x, length] of [
        [-0.15, 0.29],
        [0.24, 0.16],
    ] as const) {
        const drift = new RoundedBoxGeometry(width * length, 0.11, depth + 0.06, 2, 0.05);
        parts.push(placePart(drift, snow, width * x, height / 2 + 0.03, 0));
    }
    return mergeParts(parts);
}
