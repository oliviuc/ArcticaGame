import { BoxGeometry, Matrix4, MeshStandardMaterial, type BufferGeometry } from "three";
import type { PropMesh } from "./models";
import { mergeParts, placePart } from "./paintGeometry";

/**
 * The plank the sawmill cuts: one plain, clean, chunky board with darker sides, a lighter top and
 * light sawn ends framed by the sides like the log's, so a stack reads board by board. Built in code, like the log.
 */
export const PLANK_MODEL = {
    /** 1.3 m long, 0.42 m wide and 0.18 m thick (oversized like every carried good). */
    length: 1.3,
    width: 0.42,
    thickness: 0.18,
    colors: {
        side: "#a5653a",
        top: "#dc9f62",
        end: "#efc488",
        /** The shadowed seam along the bottom of each long side, between stacked boards. */
        seam: "#5e3520",
    },
} as const;

function createPlankGeometry(): BufferGeometry {
    const { length, width, thickness, colors } = PLANK_MODEL;
    const parts: BufferGeometry[] = [];
    // Lying along z, resting on the ground (origin at the bottom centre, like the props).
    const body = new BoxGeometry(width, thickness, length);
    parts.push(placePart(body, colors.side, 0, thickness / 2, 0));
    const top = new BoxGeometry(width - 0.02, 0.006, length - 0.02);
    parts.push(placePart(top, colors.top, 0, thickness + 0.003, 0));
    for (const side of [1, -1]) {
        const seam = new BoxGeometry(0.006, 0.035, length);
        parts.push(placePart(seam, colors.seam, (side * (width + 0.006)) / 2, 0.0175, 0));
        // Inset, so the darker sides frame each light end and stacked planks stand apart.
        const end = new BoxGeometry(width - 0.06, thickness - 0.06, 0.006);
        parts.push(placePart(end, colors.end, 0, thickness / 2, (side * (length + 0.006)) / 2));
    }
    return mergeParts(parts);
}

let plank: PropMesh | null = null;

/** Geometry and material of one plank (along z, bottom centre at the origin), built once. */
export function getPlankMesh(): PropMesh {
    plank ??= {
        geometry: createPlankGeometry(),
        material: new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
        matrix: new Matrix4(),
    };
    return plank;
}
