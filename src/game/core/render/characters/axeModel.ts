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

export function createAxeGeometry(style: "camp" | "orbit"): BufferGeometry {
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
    // The spinning axes need more contrast against the snow. Flare the steel out to the
    // bright cutting edge and mark the pivot and grip with gold.
    const spinning = style === "orbit";
    const steel = head.front - edge.depth - head.back;
    const blade = new BoxGeometry(head.thickness, head.height, steel);
    if (spinning) {
        const positions = blade.getAttribute("position");
        for (let i = 0; i < positions.count; i++) {
            positions.setY(i, positions.getY(i) * (positions.getZ(i) > 0 ? 1.55 : 0.8));
        }
        parts.push(
            placePart(
                new CylinderGeometry(0.105, 0.105, 0.24, 8),
                "#ffbc37",
                0,
                head.y,
                0,
                0,
                0,
                Math.PI / 2,
            ),
            placePart(new CylinderGeometry(0.105, 0.105, 0.12, 8), "#ffb433", 0, grip.to, 0),
            placePart(new CylinderGeometry(0.105, 0.105, 0.15, 8), "#e34b27", 0, 0.84, 0),
        );
    }
    parts.push(
        placePart(blade, spinning ? "#395776" : head.color, 0, head.y, head.back + steel / 2),
        placePart(
            new BoxGeometry(
                head.thickness * 0.7,
                head.height * (spinning ? 1.7 : 1.25),
                edge.depth,
            ),
            edge.color,
            0,
            head.y,
            head.front - edge.depth / 2,
        ),
    );
    return mergeParts(parts);
}

let axe: { geometry: BufferGeometry; material: Material } | null = null;

/** The plain camp axe and the shared flat material for both styles. */
export function getAxeMesh(): { geometry: BufferGeometry; material: Material } {
    axe ??= {
        geometry: createAxeGeometry("camp"),
        material: new MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.6,
            flatShading: true,
        }),
    };
    return axe;
}
