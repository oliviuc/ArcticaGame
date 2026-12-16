import {
    BoxGeometry,
    Color,
    ConeGeometry,
    CylinderGeometry,
    IcosahedronGeometry,
    OctahedronGeometry,
    SphereGeometry,
    type BufferGeometry,
} from "three";
import { hashNoise } from "@/game/core/random/hashNoise";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";

/**
 * An ore rock, its ore and a miner's pickaxe, built in code (no pack in use has them): a chunky
 * grey boulder with a cap of snow and glinting crystals of ore stuck in it, one cluster
 * per metal it still holds, so every hit visibly takes one away.
 */
export const ORE_MODEL = {
    colors: {
        rockTop: "#7580b8",
        rockBottom: "#3f4273",
        snow: "#f5f9fc",
        ore: "#00d5ff",
        oreLight: "#ffe23b",
        oreDark: "#9843ff",
    },
    /** Each cluster's place on a rock of radius 1: angle round it (radians), height. */
    clusters: [
        [0.5, 0.86],
        [2.6, 0.74],
        [4.4, 0.95],
    ],
    /** Where a pickaxe lands on a rock of radius 1. */
    hitY: 0.62,
} as const;

/** A boulder of radius 1 sitting on the origin, lumpy, darker at its foot, with a snow cap. */
export function createOreRockGeometry(): BufferGeometry {
    const { rockTop, rockBottom, snow } = ORE_MODEL.colors;
    const rock = new IcosahedronGeometry(1, 1);
    const positions = rock.getAttribute("position");
    for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i);
        const y = positions.getY(i);
        const z = positions.getZ(i);
        // Lumps: push each corner in or out a little (the same for shared corners).
        const bump = 0.86 + 0.26 * hashNoise(x * 7.1 + y * 13.3 + z * 3.7, 12.9898, 2.3);
        positions.setXYZ(i, x * bump, Math.max(y * bump * 0.78, -0.55), z * bump);
    }
    rock.computeVertexNormals();
    // Its flat foot just under the ground.
    const top = placePart(rock, rockTop, 0, 0.5, 0);
    // Shade the foot darker, vertex by vertex.
    const colors = top.getAttribute("color");
    const placed = top.getAttribute("position");
    const light = new Color(rockTop);
    const shade = new Color(rockBottom);
    for (let i = 0; i < placed.count; i++) {
        const t = Math.min(Math.max(placed.getY(i) / 1.2, 0), 1);
        colors.setXYZ(
            i,
            shade.r + (light.r - shade.r) * t,
            shade.g + (light.g - shade.g) * t,
            shade.b + (light.b - shade.b) * t,
        );
    }
    const cap = new SphereGeometry(0.62, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.32);
    cap.scale(1, 0.55, 1);
    return mergeParts([top, placePart(cap, snow, 0.05, 0.95, -0.05)]);
}

/** One cluster of ore nuggets, about 0.4 m across, centred on the origin. */
export function createOreClusterGeometry(): BufferGeometry {
    const { ore, oreLight, oreDark } = ORE_MODEL.colors;
    return mergeParts([
        placePart(new CylinderGeometry(0.116, 0.148, 0.32, 5), ore, 0, 0.076, 0, 0.15, 0.4, -0.18),
        placePart(
            new ConeGeometry(0.117, 0.18, 5),
            "#8ffbff",
            0.045,
            0.323,
            0.037,
            0.15,
            0.4,
            -0.18,
        ),
        placePart(
            new OctahedronGeometry(0.142, 0).scale(1, 1.6, 1),
            oreLight,
            0.15,
            0.07,
            0.04,
            0.6,
            0.1,
            0.2,
        ),
        placePart(
            new OctahedronGeometry(0.14, 0).scale(1, 1.9, 1),
            oreDark,
            -0.13,
            -0.03,
            0.06,
            0.1,
            0.8,
            0.3,
        ),
        placePart(new OctahedronGeometry(0.08, 0), oreLight, 0.05, 0.12, -0.13, 0.4, 0.2, 0.6),
    ]);
}

/** The pickaxe: a long handle, the pick across it at `reach` up (+y from the grip). */
export const PICKAXE_MODEL = {
    reach: 0.95,
    colors: {
        handle: "#b9773f",
        grip: "#5b3720",
        steel: "#8fa0b0",
        tip: "#eef3f7",
        band: "#ffbc37",
    },
} as const;

export function createPickaxeGeometry(): BufferGeometry {
    const { reach, colors } = PICKAXE_MODEL;
    const parts = [
        placePart(new CylinderGeometry(0.055, 0.065, 1.12, 8), colors.handle, 0, 0.42, 0),
        placePart(new CylinderGeometry(0.075, 0.075, 0.22, 8), colors.grip, 0, 0, 0),
        placePart(new BoxGeometry(0.16, 0.2, 0.2), colors.band, 0, reach, 0),
    ];
    // The pick: a long point forwards (it strikes) and a shorter one back, slightly curved down.
    for (const [side, length] of [
        [1, 0.62],
        [-1, 0.42],
    ] as const) {
        const z = (side * length) / 2 + side * 0.08;
        parts.push(
            placePart(
                new ConeGeometry(0.085, length, 6),
                colors.steel,
                0,
                reach - 0.05,
                z,
                (side * Math.PI) / 2 + side * 0.18,
            ),
        );
        parts.push(
            placePart(
                new ConeGeometry(0.035, 0.12, 6),
                colors.tip,
                0,
                reach - 0.05 - 0.08 * Math.abs(side),
                side * (length + 0.06),
                (side * Math.PI) / 2 + side * 0.3,
            ),
        );
    }
    return mergeParts(parts);
}
