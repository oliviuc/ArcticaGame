import {
    CircleGeometry,
    CylinderGeometry,
    Matrix4,
    MeshStandardMaterial,
    RingGeometry,
    type BufferGeometry,
} from "three";
import type { PropMesh } from "./models";
import { mergeParts, placePart } from "./paintGeometry";

/**
 * The log every chopped tree gives: a clean, round, chunky log with warm bark and light sawn
 * ends showing a growth ring and the heart, so a pile or a tower of them reads as timber from
 * the camera. Built in code: no pack in use has a log in this rounded, cut-end style.
 */
export const LOG_MODEL = {
    /** 1.35 m long and 0.38 m thick (oversized like every carried good, so it reads from afar). */
    length: 1.35,
    radius: 0.19,
    // The crib can draw 156 logs together, including both ends in the shadow pass.
    segments: 10,
    colors: {
        bark: "#a8653a",
        end: "#f2cd92",
        ring: "#d9a065",
        heart: "#c58a52",
    },
} as const;

function createLogGeometry(): BufferGeometry {
    const { length, radius, segments, colors } = LOG_MODEL;
    const parts: BufferGeometry[] = [];
    // Bark: lying along z, resting on the ground (origin at the bottom centre, like the props).
    const bark = new CylinderGeometry(radius, radius, length, segments, 1, true);
    parts.push(placePart(bark, colors.bark, 0, radius, 0, Math.PI / 2));
    // Each sawn end: the light face, one growth ring and the darker heart, just proud of it.
    for (const side of [1, -1]) {
        const z = (side * length) / 2;
        const turn = side === 1 ? 0 : Math.PI;
        const face = new CircleGeometry(radius, segments);
        parts.push(placePart(face, colors.end, 0, radius, z, 0, turn));
        const ring = new RingGeometry(radius * 0.52, radius * 0.62, segments);
        parts.push(placePart(ring, colors.ring, 0, radius, z + side * 0.002, 0, turn));
        const heart = new CircleGeometry(radius * 0.16, 6);
        parts.push(placePart(heart, colors.heart, 0, radius, z + side * 0.003, 0, turn));
    }
    return mergeParts(parts);
}

let log: PropMesh | null = null;

/** Geometry and material of one log (along z, bottom centre at the origin), built once. */
export function getLogMesh(): PropMesh {
    log ??= {
        geometry: createLogGeometry(),
        material: new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
        matrix: new Matrix4(),
    };
    return log;
}
