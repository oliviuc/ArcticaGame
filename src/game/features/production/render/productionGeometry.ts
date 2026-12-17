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

/** Open timber stalls. The shallow canopy leaves the cooking and pressing animations in view. */
function stall(building: ProductionId) {
    const grill = building === "grill";
    const height = grill ? 2.82 : 3.32;
    const paint = grill ? "#f04123" : "#087cc6";
    const trim = "#ffebc8";
    const wood = "#6a3b2d";
    const width = MAP[building].halfWidth * 2;
    const pieces: BufferGeometry[] = [];
    function plank(
        w: number,
        h: number,
        d: number,
        color: string,
        x: number,
        y: number,
        z: number,
        angle = 0,
    ) {
        const part = placePart(new BoxGeometry(w, h, d), color, x, y, z, angle);
        pieces.push(part);
        return part;
    }
    // The stalls sit on a continuous wood deck, with a painted front rail.
    for (let i = 0; i < 15; i++) {
        plank(
            width / 15 - 0.018,
            0.09,
            2.12,
            i % 2 ? "#af6332" : "#c07846",
            ((i - 7) * width) / 15,
            -0.019,
            0,
        );
    }
    plank(width, 0.105, 0.12, paint, 0, 0.009, 1.02);
    plank(width, 0.28, 0.16, wood, 0, height - 0.07, -0.97);
    for (const side of [-1, 1]) {
        const x = (width / 2 - 0.18) * side;
        plank(0.21, height, 0.23, wood, x, height / 2, -0.91);
        plank(0.34, 0.33, 0.36, "#49435a", x, 0.17, -0.91);
        plank(0.12, 0.13, 1.24, wood, x, height - 0.14, -0.85);
        plank(0.12, 0.11, 0.87, wood, x, height - 0.47, -0.62, -0.79);
    }
    const stripe = (width + 0.35) / 13;
    for (let i = -6; i <= 6; i++) {
        const x = i * stripe;
        const color = i % 2 === 0 ? paint : trim;
        plank(stripe, 0.11, 1.28, color, x, height + 0.19, -0.88, 0.36);
        plank(stripe, 0.22, 0.1, color, x, height - 0.12, -0.292);
        if (i % 2 === 0) {
            const bulb = plank(0.121, 0.135, 0.12, "#ffd456", x, height - 0.28, -0.31);
            const colors = bulb.getAttribute("color");
            for (let j = 0; j < colors.count; j++) colors.setXYZ(j, 6, 2.3, 0.26);
        }
    }
    plank(width + 0.39, 0.16, 0.63, "#f3faff", 0, height + 0.45, -1.19, 0.36);
    for (let i = 0; i < 7; i++) {
        const d = 0.18 + 0.16 * Math.cos(i * 35) ** 2;
        plank(
            stripe * 1.9,
            0.12,
            d,
            "#f3faff",
            (i - 3) * stripe * 1.9,
            height + 0.327 - d * 0.18,
            -0.92 + d * 0.46,
            0.36,
        );
    }
    return pieces;
}

export function createBuildingGeometry(building: ProductionId): BufferGeometry {
    const machine = building === "grill" ? createGrillGeometry() : createCanneryGeometry();
    return mergeParts([machine, ...stall(building)]);
}
