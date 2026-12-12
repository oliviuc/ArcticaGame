import {
    BoxGeometry,
    CircleGeometry,
    CylinderGeometry,
    LatheGeometry,
    TorusGeometry,
    Vector2,
    type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { MAP } from "@/game/content/map";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";

/** Straw and willow tones close to the Kenney wood palette. */
const BASKET_COLORS = {
    weave: "#e0b26c",
    weaveAlt: "#c4894a",
    rod: "#a8713d",
    inside: "#b47a43",
    insideAlt: "#9a6334",
    rim: "#9c6b45",
    handle: "#8a5a3c",
    rope: "#d9b77c",
    snow: "#ffffff",
} as const;

/**
 * The fish basket in its local space, its centre at the origin: a big round woven basket, wider
 * at the top, its floor a little above the ground.
 */
export const FISH_BASKET_SHAPE = {
    /** Outer radius at the top (the rim) and at the bottom, and the height of the rim. */
    topRadius: MAP.storage.halfWidth,
    bottomRadius: MAP.storage.halfWidth - 0.22,
    height: 0.85,
    /** Wall thickness and the height of the inside floor the fish lie on. */
    wall: 0.09,
    floorY: 0.14,
    /** Woven bands up the side, and the sides of the round. */
    bands: 7,
    segments: 18,
} as const;

/**
 * The stock sign standing behind the basket (north, clear of everyone's way to it) on two posts,
 * leaning back to face the camera above the heaped fish. Its posts are part of the basket; its
 * board is a mesh of its own (`createFishSignBoardGeometry`), which `FishBasketSign` paints a
 * face on and bumps when the count changes.
 */
export const FISH_BASKET_SIGN = {
    /** The board: a little wider than the basket, so its count reads at the game's zoom. */
    width: 2.75,
    height: 1,
    depth: 0.1,
    /** The board's colour, which the face is painted on. */
    wood: "#a8683a",
    /** The board's centre, and how far it leans back. */
    y: 2.15,
    z: -0.62,
    tilt: 0.7,
    /** How far each post stands from the middle. */
    postX: 1.03,
} as const;

/** The basket, its handles, its sign's posts and snow round its foot, as one geometry. */
export function createFishBasketGeometry(): BufferGeometry {
    const parts: BufferGeometry[] = [];
    addWalls(parts);
    addHandles(parts);
    addSignPosts(parts);
    addSnow(parts);
    return mergeParts(parts);
}

const radiusAt = (y: number) => {
    const { topRadius, bottomRadius, height } = FISH_BASKET_SHAPE;
    return bottomRadius + ((topRadius - bottomRadius) * y) / height;
};

/**
 * Woven willow: bands of alternating straw up the outside, each turned half a side from the last
 * so the facets zigzag, a rounded rod between bands and upright stakes over them; the same
 * bands inside, rings of rods on the floor and a thick rolled rim.
 */
function addWalls(parts: BufferGeometry[]): void {
    const { height, wall, floorY, bands, segments, topRadius, bottomRadius } = FISH_BASKET_SHAPE;
    const step = (Math.PI * 2) / segments;
    for (let i = 0; i < bands; i++) {
        const y0 = (height * i) / bands;
        const y1 = (height * (i + 1)) / bands;
        const even = i % 2 === 0;
        const outside = [new Vector2(radiusAt(y0), y0), new Vector2(radiusAt(y1), y1)];
        const band = new LatheGeometry(outside, segments, (i % 2) * (step / 2));
        parts.push(placePart(band, even ? BASKET_COLORS.weave : BASKET_COLORS.weaveAlt, 0, 0, 0));
        // Inside, drawn top to bottom so it faces the middle; only above the floor.
        const top = Math.max(y1, floorY);
        const bottom = Math.max(y0, floorY);
        if (top > bottom) {
            const inside = [
                new Vector2(radiusAt(top) - wall, top),
                new Vector2(radiusAt(bottom) - wall, bottom),
            ];
            const color = even ? BASKET_COLORS.inside : BASKET_COLORS.insideAlt;
            parts.push(placePart(new LatheGeometry(inside, segments), color, 0, 0, 0));
        }
        if (i > 0) {
            const rod = new TorusGeometry(radiusAt(y0) + 0.01, 0.035, 4, segments * 2);
            parts.push(placePart(rod, BASKET_COLORS.rod, 0, y0, 0, Math.PI / 2));
        }
    }
    // Upright stakes on the outside, leaning out with the wall.
    const lean = Math.atan2(topRadius - bottomRadius, height);
    const stakeLength = Math.hypot(topRadius - bottomRadius, height);
    const middle = radiusAt(height / 2) + 0.025;
    for (let k = 0; k < segments; k++) {
        const angle = (k + 0.5) * step;
        const stake = new BoxGeometry(0.05, stakeLength, 0.05);
        const x = Math.cos(angle) * middle;
        const z = Math.sin(angle) * middle;
        parts.push(placePart(stake, BASKET_COLORS.rod, x, height / 2, z, 0, -angle, -lean));
    }
    const floorRadius = radiusAt(floorY) - wall;
    const floor = new CircleGeometry(floorRadius, segments);
    parts.push(placePart(floor, BASKET_COLORS.insideAlt, 0, floorY, 0, -Math.PI / 2));
    for (const share of [0.3, 0.6, 0.88]) {
        const ring = new TorusGeometry(floorRadius * share, 0.03, 4, segments * 2);
        parts.push(placePart(ring, BASKET_COLORS.inside, 0, floorY + 0.005, 0, Math.PI / 2));
    }
    const rim = new TorusGeometry(topRadius - wall / 2, 0.085, 6, segments * 2);
    parts.push(placePart(rim, BASKET_COLORS.rim, 0, height, 0, Math.PI / 2));
    // A band of darker willow round the foot.
    const foot = new TorusGeometry(radiusAt(0.06), 0.06, 5, segments * 2);
    parts.push(placePart(foot, BASKET_COLORS.rim, 0, 0.06, 0, Math.PI / 2));
}

/** A rope loop on each side (east and west), sticking out from under the rim. */
function addHandles(parts: BufferGeometry[]): void {
    const { height, topRadius } = FISH_BASKET_SHAPE;
    for (const side of [-1, 1]) {
        const loop = new TorusGeometry(0.2, 0.05, 6, 10, Math.PI);
        const x = side * (topRadius + 0.01);
        parts.push(
            placePart(loop, BASKET_COLORS.handle, x, height - 0.22, 0, 0, 0, -side * (Math.PI / 2)),
        );
    }
}

/**
 * The sign's board in its own space (upright, facing +z, its centre at the origin): a rounded
 * plank with a rope knot over each post and snow lying on its top edge.
 */
export function createFishSignBoardGeometry(): BufferGeometry {
    const { width, height, depth, wood, postX } = FISH_BASKET_SIGN;
    const parts: BufferGeometry[] = [];
    parts.push(placePart(new RoundedBoxGeometry(width, height, depth, 3, 0.045), wood, 0, 0, 0));
    for (const side of [-1, 1]) {
        const knot = new RoundedBoxGeometry(0.2, 0.24, 0.1, 2, 0.045);
        parts.push(placePart(knot, BASKET_COLORS.rope, side * postX, height / 2 - 0.03, 0.03));
    }
    const drifts: readonly (readonly [number, number])[] = [
        [-0.4, 0.8],
        [0.65, 0.45],
    ];
    for (const [x, length] of drifts) {
        const snow = new RoundedBoxGeometry(length, 0.11, depth + 0.06, 2, 0.05);
        parts.push(placePart(snow, BASKET_COLORS.snow, x, height / 2 + 0.03, 0));
    }
    return mergeParts(parts);
}

/** The sign's two posts behind the basket, lashed with rope at the top and capped with snow. */
function addSignPosts(parts: BufferGeometry[]): void {
    const { height, depth, y, z, tilt, postX } = FISH_BASKET_SIGN;
    // The posts stand behind the board's top edge and rise a little over it.
    const postRadius = 0.09;
    const topY = y + (height / 2) * Math.cos(tilt);
    const postZ = z - (height / 2) * Math.sin(tilt) - depth / 2 - postRadius;
    const postHeight = topY + 0.16;
    for (const side of [-1, 1]) {
        const x = side * postX;
        const post = new CylinderGeometry(postRadius, postRadius * 1.15, postHeight, 7);
        parts.push(placePart(post, BASKET_COLORS.handle, x, postHeight / 2, postZ));
        for (const drop of [0.06, 0.13]) {
            const lashing = new TorusGeometry(postRadius + 0.02, 0.03, 5, 10);
            parts.push(placePart(lashing, BASKET_COLORS.rope, x, topY - drop, postZ, Math.PI / 2));
        }
        const cap = new RoundedBoxGeometry(0.28, 0.1, 0.28, 2, 0.045);
        parts.push(placePart(cap, BASKET_COLORS.snow, x, postHeight + 0.03, postZ));
    }
}

/** Snow drifted against the foot of the basket. */
function addSnow(parts: BufferGeometry[]): void {
    const { bottomRadius } = FISH_BASKET_SHAPE;
    const drifts: readonly (readonly [number, number])[] = [
        [0.3, 0.5],
        [1.4, 0.38],
        [2.6, 0.45],
        [3.9, 0.35],
        [5.1, 0.48],
    ];
    for (const [angle, size] of drifts) {
        const lump = new RoundedBoxGeometry(size, 0.16, size * 0.7, 2, 0.07);
        const r = bottomRadius + 0.06;
        parts.push(
            placePart(
                lump,
                BASKET_COLORS.snow,
                Math.cos(angle) * r,
                0.05,
                Math.sin(angle) * r,
                0,
                -angle,
            ),
        );
    }
}
