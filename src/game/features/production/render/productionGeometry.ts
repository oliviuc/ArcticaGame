import { BoxGeometry, CircleGeometry, type BufferGeometry } from "three";
import type { ProductionId } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";
import { createCanneryGeometry } from "./canneryGeometry";
import { createGrillGeometry } from "./grillGeometry";

/** The ghost of a building on its plot before it is built: its block as a flat outline. */
export function createFootprintGeometry(building: ProductionId): BufferGeometry {
    const { halfWidth, halfDepth } = MAP[building];
    const parts = [];
    const edge = 0.09;
    for (const [x, z, sx, sz] of [
        [0, halfDepth, halfWidth * 2, edge],
        [0, -halfDepth, halfWidth * 2, edge],
        [halfWidth, 0, edge, halfDepth * 2],
        [-halfWidth, 0, edge, halfDepth * 2],
    ] as const) {
        parts.push(placePart(new BoxGeometry(sx, 0.02, sz), "#ffffff", x, 0.03, z));
    }
    for (const x of [-halfWidth, halfWidth]) {
        for (const z of [-halfDepth, halfDepth]) {
            parts.push(
                placePart(new CircleGeometry(0.14, 10), "#ffffff", x, 0.045, z, -Math.PI / 2),
            );
        }
    }
    return mergeParts(parts);
}

/** Each building's body, by id. */
export function createBuildingGeometry(building: ProductionId): BufferGeometry {
    return building === "grill" ? createGrillGeometry() : createCanneryGeometry();
}
