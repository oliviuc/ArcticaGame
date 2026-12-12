import {
    BoxGeometry,
    CircleGeometry,
    CylinderGeometry,
    RingGeometry,
    SphereGeometry,
    type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { MAP } from "@/game/content/map";
import { LOG_MODEL } from "@/game/core/render/models/logModel";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";

const { halfWidth } = MAP.woodYard;

/**
 * The log crib's frame, in its local space (its centre at the origin, its open front towards
 * +z, the camera): round posts at the corners and along the back and sides, round rails
 * between them whose sawn ends cross past the corners like a log cabin's, all on a board
 * floor raised on sleepers.
 */
export const CRIB = {
    /** The corner posts' centres. */
    postX: halfWidth - 0.1,
    postZ: 1.45,
    post: { radius: 0.14, height: 1.75 },
    rail: { radius: 0.1, heights: [0.45, 0.93, 1.41], overhang: 0.24 },
    /** The top of the floor, where the bottom layer of logs lies. */
    floorY: 0.19,
    boards: 10,
    colors: {
        sleeper: "#6b4329",
        board: "#9c6b45",
        boardAlt: "#8d603e",
        post: "#7a4c32",
        rail: "#a8653a",
        snow: "#ffffff",
    },
} as const;

/** A sawn end facing along `turn` (around y): the light face and a growth ring. */
function addSawnEnd(
    parts: BufferGeometry[],
    radius: number,
    x: number,
    y: number,
    z: number,
    turn: number,
) {
    const { end, ring } = LOG_MODEL.colors;
    const nx = Math.sin(turn) * 0.002;
    const nz = Math.cos(turn) * 0.002;
    parts.push(placePart(new CircleGeometry(radius, 10), end, x, y, z, 0, turn));
    parts.push(
        placePart(
            new RingGeometry(radius * 0.5, radius * 0.62, 10),
            ring,
            x + nx,
            y,
            z + nz,
            0,
            turn,
        ),
    );
}

/** A round rail along x (`alongX`) or z, through (x, y, z), with sawn ends and snow if topmost. */
function addRail(
    parts: BufferGeometry[],
    alongX: boolean,
    length: number,
    x: number,
    y: number,
    z: number,
    snowy: boolean,
) {
    const { radius } = CRIB.rail;
    const rail = new CylinderGeometry(radius, radius, length, 8, 1, true);
    parts.push(
        placePart(
            rail,
            CRIB.colors.rail,
            x,
            y,
            z,
            alongX ? 0 : Math.PI / 2,
            0,
            alongX ? Math.PI / 2 : 0,
        ),
    );
    for (const side of [1, -1]) {
        const ex = alongX ? x + (side * length) / 2 : x;
        const ez = alongX ? z : z + (side * length) / 2;
        const turn = alongX ? (side * Math.PI) / 2 : side === 1 ? 0 : Math.PI;
        addSawnEnd(parts, radius, ex, y, ez, turn);
    }
    if (!snowy) return;
    const snow = new RoundedBoxGeometry(
        alongX ? length - 0.5 : 0.15,
        0.06,
        alongX ? 0.15 : length - 0.5,
        1,
        0.03,
    );
    parts.push(placePart(snow, CRIB.colors.snow, x, y + radius, z));
}

/** A round post standing at (x, z) with a dome of snow on top. */
function addPost(parts: BufferGeometry[], x: number, z: number) {
    const { radius, height } = CRIB.post;
    const post = new CylinderGeometry(radius, radius * 1.12, height, 8);
    parts.push(placePart(post, CRIB.colors.post, x, height / 2, z));
    const cap = new SphereGeometry(radius * 1.25, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2);
    cap.scale(1, 0.55, 1);
    parts.push(placePart(cap, CRIB.colors.snow, x, height - 0.01, z));
}

/** A soft drift of snow banked against the crib. */
function addDrift(parts: BufferGeometry[], x: number, z: number, size: number) {
    const drift = new SphereGeometry(size, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2);
    drift.scale(1.3, 0.38, 0.85);
    parts.push(placePart(drift, CRIB.colors.snow, x, 0, z));
}

/**
 * The open log crib the storage keeps its logs in: everything but the logs, as one mesh.
 * Low enough at the back and sides that a full stack heaps up over its rails.
 */
export function createWoodYardGeometry(): BufferGeometry {
    const { postX, postZ, rail, floorY, boards, colors } = CRIB;
    const parts: BufferGeometry[] = [];
    // Sleepers under the floor, their ends showing at the sides.
    for (const z of [-1.1, 0, 1.1]) {
        const sleeper = new BoxGeometry(postX * 2 + 0.3, 0.12, 0.24);
        parts.push(placePart(sleeper, colors.sleeper, 0, 0.06, z));
    }
    // The floor: boards from front to back.
    const width = (postX * 2) / boards;
    for (let i = 0; i < boards; i++) {
        const board = new BoxGeometry(width - 0.03, 0.07, postZ * 2 + 0.1);
        const color = i % 2 === 0 ? colors.board : colors.boardAlt;
        parts.push(placePart(board, color, -postX + width * (i + 0.5), floorY - 0.035, 0));
    }
    // Posts: the four corners, two along the back and one in each side.
    const back = -postZ;
    for (const [x, z] of [
        [-postX, back],
        [-postX / 3, back],
        [postX / 3, back],
        [postX, back],
        [-postX, 0],
        [postX, 0],
        [-postX, postZ],
        [postX, postZ],
    ] as const) {
        addPost(parts, x, z);
    }
    // Rails: along the back, and along each side out past the open front.
    const top = rail.heights.length - 1;
    rail.heights.forEach((y, i) => {
        const snowy = i === top;
        addRail(parts, true, postX * 2 + rail.overhang * 2, 0, y, back, snowy);
        for (const x of [-postX, postX]) {
            addRail(parts, false, postZ * 2 + rail.overhang * 2, x, y, 0, snowy);
        }
    });
    // Snow banked against the back corners and the sides.
    addDrift(parts, -postX - 0.25, back - 0.3, 0.55);
    addDrift(parts, postX + 0.3, back - 0.2, 0.5);
    addDrift(parts, 0.6, back - 0.35, 0.45);
    addDrift(parts, -postX - 0.35, 0.7, 0.4);
    return mergeParts(parts);
}
