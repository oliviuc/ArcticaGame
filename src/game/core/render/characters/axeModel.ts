import {
    BoxGeometry,
    CylinderGeometry,
    MeshStandardMaterial,
    type BufferGeometry,
    type Material,
} from "three";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";

/**
 * The axe the player and the lumberjacks chop with: a wooden handle and a steel head with a
 * bright edge, chunky enough to read from the camera (oversized like every carried good).
 * Built in code: no pack in use has an axe. Origin at the grip, the handle along +y and the
 * blade facing +z.
 */
export const AXE_MODEL = {
    handle: { radius: 0.075, from: -0.16, to: 1.4, color: "#a8683a" },
    /** A dark leather wrap where the fist holds it. */
    grip: { radius: 0.088, from: -0.14, to: 0.2, color: "#5b3720" },
    head: { y: 1.17, height: 0.46, thickness: 0.17, back: -0.17, front: 0.56, color: "#8d99a3" },
    edge: { depth: 0.12, color: "#f4f7f9" },
} as const;

function createAxeGeometry(): BufferGeometry {
    const { handle, grip, head, edge } = AXE_MODEL;
    const length = handle.to - handle.from;
    const parts = [
        placePart(
            new CylinderGeometry(handle.radius, handle.radius * 1.15, length, 8),
            handle.color,
            0,
            handle.from + length / 2,
            0,
        ),
        placePart(
            new CylinderGeometry(grip.radius, grip.radius, grip.to - grip.from, 8),
            grip.color,
            0,
            (grip.from + grip.to) / 2,
            0,
        ),
    ];
    // The head: a steel block through the handle's top, and the bright edge at its front.
    const steel = head.front - edge.depth - head.back;
    parts.push(
        placePart(
            new BoxGeometry(head.thickness, head.height, steel),
            head.color,
            0,
            head.y,
            head.back + steel / 2,
        ),
        placePart(
            new BoxGeometry(head.thickness * 0.7, head.height * 1.25, edge.depth),
            edge.color,
            0,
            head.y,
            head.front - edge.depth / 2,
        ),
    );
    return mergeParts(parts);
}

let axe: { geometry: BufferGeometry; material: Material } | null = null;

/** Geometry and material of the axe, built once and shared by every hand that holds one. */
export function getAxeMesh(): { geometry: BufferGeometry; material: Material } {
    axe ??= {
        geometry: createAxeGeometry(),
        material: new MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.6,
            flatShading: true,
        }),
    };
    return axe;
}
