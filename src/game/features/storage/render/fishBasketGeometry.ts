import {
    BoxGeometry,
    CircleGeometry,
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

/** Where the stock label floats: above the basket and its heaped fish. */
export const FISH_BASKET_LABEL_Y = 3;

/** The basket, its handles and snow round its foot, as one geometry. */
export function createFishBasketGeometry(): BufferGeometry {
    const parts: BufferGeometry[] = [];
    addWalls(parts);
    addHandles(parts);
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
