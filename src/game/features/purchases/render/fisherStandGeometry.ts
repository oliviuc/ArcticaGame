import { BoxGeometry, IcosahedronGeometry, OctahedronGeometry, type BufferGeometry } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { getFishMesh } from "@/game/core/render/models/fishModel";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";

const STAND_COLORS = {
    post: "#7d4f33",
    beam: "#8a5736",
    board: "#d39a5f",
    rim: "#7c4a26",
    rope: "#d9b77c",
    lampBase: "#3f2c1f",
    snow: "#ffffff",
} as const;

/** The stand's sizes, in metres. The lamps sit on top of the beam. */
export const STAND = {
    postX: 1.05,
    beamY: 2.3,
    board: { width: 1.65, height: 0.9, y: 1.55 },
    lampY: 2.6,
    lampX: [-0.7, 0, 0.7],
} as const;

/**
 * The fishermen's hire stand, built in code (no pack in use has one): two posts with snow round
 * their feet, a beam capped with snow and, hung from it, a board with a big fish on it. Origin
 * on the ground between the posts, facing +z.
 */
export function createFisherStandGeometry(): BufferGeometry {
    const { postX, beamY, board, lampX } = STAND;
    const c = STAND_COLORS;
    const parts: BufferGeometry[] = [];
    const add = (part: BufferGeometry, color: string, x: number, y: number, z = 0) =>
        parts.push(placePart(part, color, x, y, z));
    const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);
    for (const side of [-1, 1]) {
        add(box(0.17, beamY, 0.17), c.post, side * postX, beamY / 2);
        const mound = new IcosahedronGeometry(0.27, 0).scale(1, 0.45, 1);
        add(mound, c.snow, side * postX, 0.06);
        // The ropes the board hangs on.
        add(box(0.05, 0.3, 0.05), c.rope, side * board.width * 0.36, beamY - 0.2);
    }
    add(box(postX * 2 + 0.5, 0.18, 0.24), c.beam, 0, beamY);
    for (const [x, length] of [
        [-0.55, 0.95],
        [0.72, 0.6],
    ] as const) {
        add(new RoundedBoxGeometry(length, 0.1, 0.3, 2, 0.045), c.snow, x, beamY + 0.12);
    }
    for (const x of lampX) add(box(0.2, 0.09, 0.2), c.lampBase, x, beamY + 0.2);
    add(new RoundedBoxGeometry(board.width, board.height, 0.1, 2, 0.045), c.board, 0, board.y);
    for (const side of [-1, 1]) {
        const y = board.y + (side * board.height) / 2;
        add(box(board.width + 0.06, 0.09, 0.13), c.rim, 0, y);
    }
    // The catch, swimming upright across the board (its model lies on its side).
    const fish = getFishMesh().geometry.clone();
    fish.rotateX(Math.PI / 2).scale(0.98, 0.98, 0.55);
    fish.translate(0.02, board.y, 0.13);
    parts.push(fish);
    return mergeParts(parts);
}

/** One lamp, lit when its fisherman is hired. */
export function createLampGeometry(): BufferGeometry {
    return new OctahedronGeometry(0.17, 0).scale(1, 1.25, 1);
}
