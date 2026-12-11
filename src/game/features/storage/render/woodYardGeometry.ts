import { BoxGeometry, CylinderGeometry, type BufferGeometry } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { MAP } from "@/game/content/map";
import { mergeParts, placePart } from "@/game/core/render/paintGeometry";

const { halfWidth, halfDepth } = MAP.woodYard;

/** Kenney palette wood tones, as the sawmill and the market stall. */
const YARD_COLORS = {
    deck: "#9c6b45",
    deckAlt: "#8d603e",
    post: "#7a4c32",
    rail: "#b77b4f",
    snow: "#ffffff",
} as const;

/** The fence: post height, rail heights, and the spacing posts keep at most. */
export const YARD_FENCE = { height: 1, rails: [0.4, 0.82], postGap: 1.05, inset: 0.08 } as const;

/** A straight run of fence from (x1, z1) to (x2, z2): posts with snowy caps and two rails. */
function addFenceRun(parts: BufferGeometry[], x1: number, z1: number, x2: number, z2: number) {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const posts = Math.ceil(length / YARD_FENCE.postGap);
    for (let i = 0; i <= posts; i++) {
        const t = i / posts;
        const x = x1 + (x2 - x1) * t;
        const z = z1 + (z2 - z1) * t;
        const post = new CylinderGeometry(0.07, 0.08, YARD_FENCE.height, 6);
        parts.push(placePart(post, YARD_COLORS.post, x, YARD_FENCE.height / 2, z));
        const cap = new RoundedBoxGeometry(0.2, 0.08, 0.2, 2, 0.035);
        parts.push(placePart(cap, YARD_COLORS.snow, x, YARD_FENCE.height + 0.03, z));
    }
    const angle = Math.atan2(z2 - z1, x2 - x1);
    for (const y of YARD_FENCE.rails) {
        const rail = new BoxGeometry(length, 0.1, 0.06);
        parts.push(placePart(rail, YARD_COLORS.rail, (x1 + x2) / 2, y, (z1 + z2) / 2, 0, -angle));
    }
    // Snow along the top rail.
    const snow = new RoundedBoxGeometry(length, 0.05, 0.1, 1, 0.02);
    parts.push(
        placePart(
            snow,
            YARD_COLORS.snow,
            (x1 + x2) / 2,
            (YARD_FENCE.rails[1] ?? 0) + 0.07,
            (z1 + z2) / 2,
            0,
            -angle,
        ),
    );
}

/**
 * The wood yard in its local space (its centre at the origin, its front towards +z): a board
 * floor inside a low fenced square, split down the middle by a fence into the log half (west)
 * and the plank half (east).
 */
export function createWoodYardGeometry(): BufferGeometry {
    const parts: BufferGeometry[] = [];
    const boards = 8;
    const width = (halfWidth * 2) / boards;
    for (let i = 0; i < boards; i++) {
        const board = new BoxGeometry(width - 0.03, 0.05, halfDepth * 2);
        const color = i % 2 === 0 ? YARD_COLORS.deck : YARD_COLORS.deckAlt;
        parts.push(placePart(board, color, -halfWidth + width * (i + 0.5), 0.025, 0));
    }
    const x = halfWidth - YARD_FENCE.inset;
    const z = halfDepth - YARD_FENCE.inset;
    addFenceRun(parts, -x, -z, x, -z);
    addFenceRun(parts, -x, z, x, z);
    addFenceRun(parts, -x, -z, -x, z);
    addFenceRun(parts, x, -z, x, z);
    addFenceRun(parts, 0, -z, 0, z);
    return mergeParts(parts);
}
