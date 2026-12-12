import {
    BoxGeometry,
    CylinderGeometry,
    MeshStandardMaterial,
    type BufferGeometry,
    type Material,
} from "three";
import { mergeParts, placePart } from "./paintGeometry";

/**
 * The axe the player and the lumberjacks chop with: a wooden handle and a steel head with a
 * bright edge, chunky enough to read from the camera (oversized like every carried good).
 * Built in code: no pack in use has an axe. Origin at the grip, the handle along +y and the
 * blade facing +z.
 */
export const AXE_MODEL = {
    handle: { radius: 0.055, from: -0.12, to: 0.95, color: "#9a5f34" },
    head: { y: 0.8, height: 0.3, thickness: 0.11, back: -0.11, front: 0.38, color: "#8f9aa3" },
    edge: { depth: 0.08, color: "#f2f5f7" },
} as const;

function createAxeGeometry(): BufferGeometry {
    const { handle, head, edge } = AXE_MODEL;
    const length = handle.to - handle.from;
    const parts = [
        placePart(
            new CylinderGeometry(handle.radius, handle.radius * 1.15, length, 8),
            handle.color,
            0,
            handle.from + length / 2,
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
