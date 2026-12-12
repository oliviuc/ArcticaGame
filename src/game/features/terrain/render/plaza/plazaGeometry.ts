import {
    BoxGeometry,
    ConeGeometry,
    CylinderGeometry,
    DodecahedronGeometry,
    IcosahedronGeometry,
    PlaneGeometry,
    SphereGeometry,
    type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { PlazaDef } from "@/game/content/mapLevels";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";

const COLORS = {
    kerb: "#dcd8d2",
    kerbAlt: "#c8c3bd",
    stone: "#a9adb5",
    stoneAlt: "#8f949c",
    wood: "#a8683a",
    woodAlt: "#96592f",
    woodDark: "#6e4228",
    firewood: "#7a4c32",
    paper: "#f6ead0",
    paperAlt: "#eadcb8",
    ink: "#8a6a4a",
    leaf: "#4f8a4a",
    leafAlt: "#5f9c52",
    berry: "#d8432f",
    iron: "#3a3836",
    ironLight: "#55524f",
    banner: "#3f6fd1",
    bannerTrim: "#2f56a8",
    glass: "#ffd98a",
    coal: "#ff8a3a",
    coalAlt: "#ffb04a",
    snow: "#ffffff",
} as const;

/** The two lamp posts: on the north rim, either side, beyond the planters. */
const LAMP = { x: 3.25, z: -0.3, height: 2.7, glassY: 2.48 } as const;

/** The middle of each lamp's glass, from the plaza's centre. */
export const PLAZA_LAMPS: readonly (readonly [number, number, number])[] = [
    [-LAMP.x, LAMP.glassY, LAMP.z],
    [LAMP.x, LAMP.glassY, LAMP.z],
];

/** A ring of `count` flat stones of alternating shades at `radius`, each turned along the ring. */
function addStoneRing(
    parts: BufferGeometry[],
    radius: number,
    count: number,
    height: number,
    depth: number,
    colors: readonly [string, string],
): void {
    const length = ((Math.PI * 2 * radius) / count) * 0.9;
    for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        const stone = new RoundedBoxGeometry(length, height, depth, 2, Math.min(0.06, height / 3));
        parts.push(
            placePart(
                stone,
                colors[i % 2 === 0 ? 0 : 1],
                Math.cos(angle) * radius,
                height / 2 - 0.01,
                Math.sin(angle) * radius,
                0,
                Math.PI / 2 - angle,
            ),
        );
    }
}

/** The fire pit: a ring of chunky stones with firewood stood up in a cone inside it. */
function addFirePit(parts: BufferGeometry[], glow: BufferGeometry[], radius: number): void {
    addStoneRing(parts, radius - 0.17, 9, 0.38, 0.36, [COLORS.stone, COLORS.stoneAlt]);
    for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2 + 0.3;
        const log = new CylinderGeometry(0.06, 0.07, 0.75, 6);
        // Leaning in over the middle.
        log.rotateZ(0.75);
        log.rotateY(-angle);
        log.translate(Math.cos(angle) * 0.24, 0.26, Math.sin(angle) * 0.24);
        parts.push(placePart(log, COLORS.firewood, 0, 0, 0));
    }
    for (let i = 0; i < 7; i++) {
        const angle = i * 2.4;
        const coal = new DodecahedronGeometry(0.06 + (i % 2) * 0.02, 0);
        const color = i % 2 === 0 ? COLORS.coal : COLORS.coalAlt;
        glow.push(placePart(coal, color, Math.cos(angle) * 0.3, 0.05, Math.sin(angle) * 0.3));
    }
}

/**
 * A bench at (x, 0), its length running north–south, facing the fire: `facing` is 1 when it
 * looks east (the west bench) and -1 when it looks west. Plank seat and back, snow on the back.
 */
function addBench(
    parts: BufferGeometry[],
    x: number,
    facing: number,
    halfLength: number,
    halfDepth: number,
): void {
    const length = halfLength * 2;
    const back = x - facing * halfDepth;
    for (const z of [-halfLength + 0.16, halfLength - 0.16]) {
        const frontLeg = new BoxGeometry(0.1, 0.42, 0.12);
        parts.push(placePart(frontLeg, COLORS.woodDark, x + facing * (halfDepth - 0.08), 0.21, z));
        const backLeg = new BoxGeometry(0.1, 1.0, 0.12);
        parts.push(placePart(backLeg, COLORS.woodDark, back + facing * 0.05, 0.5, z));
        const arm = new BoxGeometry(halfDepth * 2, 0.07, 0.12);
        parts.push(placePart(arm, COLORS.woodDark, x, 0.68, z));
    }
    for (let i = 0; i < 3; i++) {
        const plank = new BoxGeometry(0.19, 0.07, length);
        const color = i % 2 === 0 ? COLORS.wood : COLORS.woodAlt;
        parts.push(placePart(plank, color, x + (i - 1) * 0.21, 0.45, 0));
    }
    for (let i = 0; i < 2; i++) {
        const plank = new BoxGeometry(0.06, 0.2, length);
        const color = i % 2 === 0 ? COLORS.woodAlt : COLORS.wood;
        parts.push(placePart(plank, color, back + facing * 0.09, 0.68 + i * 0.25, 0));
    }
    const snow = new RoundedBoxGeometry(0.16, 0.09, length - 0.3, 2, 0.04);
    parts.push(placePart(snow, COLORS.snow, back + facing * 0.08, 1.07, 0));
}

/**
 * The notice board at (0, z), facing the camera and leaning back a little so it reads from
 * above: two posts, a framed panel with notes pinned to it and a snowy little roof.
 */
function addNoticeBoard(parts: BufferGeometry[], z: number, halfWidth: number): void {
    const board: BufferGeometry[] = [];
    const width = halfWidth * 2;
    for (const side of [-1, 1]) {
        const post = new BoxGeometry(0.13, 1.75, 0.13);
        board.push(placePart(post, COLORS.woodDark, side * (halfWidth - 0.07), 0.875, 0));
    }
    board.push(placePart(new BoxGeometry(width - 0.2, 0.95, 0.07), COLORS.wood, 0, 1.08, 0.02));
    for (const y of [0.58, 1.58]) {
        board.push(placePart(new BoxGeometry(width, 0.1, 0.13), COLORS.woodDark, 0, y, 0.02));
    }
    // Notes: [x, y, width, height].
    const notes: readonly (readonly [number, number, number, number])[] = [
        [-0.42, 1.12, 0.5, 0.62],
        [0.12, 1.24, 0.34, 0.36],
        [0.5, 1.02, 0.36, 0.56],
        [0.1, 0.86, 0.3, 0.26],
    ];
    notes.forEach(([x, y, w, h], i) => {
        const color = i % 2 === 0 ? COLORS.paper : COLORS.paperAlt;
        board.push(placePart(new BoxGeometry(w, h, 0.02), color, x, y, 0.07));
        for (let line = 0; line < 2; line++) {
            const stroke = new BoxGeometry(w * 0.6, 0.03, 0.01);
            board.push(placePart(stroke, COLORS.ink, x, y + h * (0.18 - line * 0.3), 0.085));
        }
    });
    board.push(placePart(new BoxGeometry(width + 0.3, 0.09, 0.5), COLORS.woodDark, 0, 1.8, 0));
    const snow = new RoundedBoxGeometry(width + 0.36, 0.14, 0.56, 2, 0.06);
    board.push(placePart(snow, COLORS.snow, 0, 1.9, 0));
    const merged = mergeParts(board);
    merged.rotateX(-0.3);
    merged.translate(0, 0, z);
    parts.push(merged);
}

/** A stone planter at (x, z) with a snowy berry hedge growing in it. */
function addPlanter(
    parts: BufferGeometry[],
    x: number,
    z: number,
    halfWidth: number,
    halfDepth: number,
): void {
    const box = new RoundedBoxGeometry(halfWidth * 2, 0.36, halfDepth * 2, 2, 0.07);
    parts.push(placePart(box, COLORS.stoneAlt, x, 0.18, z));
    const rim = new RoundedBoxGeometry(halfWidth * 2 + 0.08, 0.09, halfDepth * 2 + 0.08, 2, 0.04);
    parts.push(placePart(rim, COLORS.stone, x, 0.37, z));
    for (let i = 0; i < 3; i++) {
        const offset = (i - 1) * halfWidth * 0.62;
        const size = 0.36 + (i % 2) * 0.05;
        const bush = new IcosahedronGeometry(size, 1);
        bush.scale(1.1, 0.85, 0.95);
        parts.push(
            placePart(bush, i % 2 === 0 ? COLORS.leaf : COLORS.leafAlt, x + offset, 0.62, z),
        );
        const cap = new SphereGeometry(size * 0.8, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
        cap.scale(1.05, 0.5, 0.95);
        parts.push(placePart(cap, COLORS.snow, x + offset - 0.03, 0.78, z - 0.04));
        for (let berry = 0; berry < 3; berry++) {
            const angle = berry * 2.1 + i;
            const dot = new IcosahedronGeometry(0.05, 0);
            parts.push(
                placePart(
                    dot,
                    COLORS.berry,
                    x + offset + Math.cos(angle) * size * 0.75,
                    0.56 + (berry % 2) * 0.12,
                    z + size * 0.7 + Math.sin(angle) * 0.08,
                ),
            );
        }
    }
}

/**
 * A lamp post at (x, z): an iron pole on a block with a lantern on top, and a blue banner with
 * a snowflake hanging from an arm on its outer side (`side`: -1 west, 1 east), facing the camera.
 */
function addLamp(
    parts: BufferGeometry[],
    glow: BufferGeometry[],
    x: number,
    z: number,
    side: number,
): void {
    const { height, glassY } = LAMP;
    parts.push(placePart(new BoxGeometry(0.36, 0.3, 0.36), COLORS.iron, x, 0.15, z));
    parts.push(placePart(new BoxGeometry(0.26, 0.16, 0.26), COLORS.ironLight, x, 0.38, z));
    parts.push(
        placePart(new CylinderGeometry(0.06, 0.08, height - 0.6, 6), COLORS.iron, x, 1.4, z),
    );
    // The lantern: plates below and above the glass, bars at its corners, a pointed cap.
    for (const y of [glassY - 0.19, glassY + 0.19]) {
        parts.push(placePart(new BoxGeometry(0.36, 0.06, 0.36), COLORS.iron, x, y, z));
    }
    for (const [cx, cz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
    ] as const) {
        const bar = new BoxGeometry(0.04, 0.34, 0.04);
        parts.push(placePart(bar, COLORS.iron, x + cx * 0.14, glassY, z + cz * 0.14));
    }
    const cap = new ConeGeometry(0.28, 0.24, 4);
    parts.push(placePart(cap, COLORS.iron, x, glassY + 0.33, z, 0, Math.PI / 4));
    const snow = new SphereGeometry(0.1, 6, 4);
    parts.push(placePart(snow, COLORS.snow, x, glassY + 0.46, z));
    glow.push(placePart(new BoxGeometry(0.26, 0.32, 0.26), COLORS.glass, x, glassY, z));
    // The banner on its arm.
    const armY = 1.95;
    const reach = 0.72;
    const arm = new BoxGeometry(reach, 0.06, 0.06);
    parts.push(placePart(arm, COLORS.woodDark, x + (side * reach) / 2, armY, z));
    const bx = x + side * (reach / 2 + 0.06);
    parts.push(placePart(new BoxGeometry(0.5, 0.6, 0.03), COLORS.banner, bx, armY - 0.36, z));
    parts.push(placePart(new BoxGeometry(0.5, 0.08, 0.035), COLORS.bannerTrim, bx, armY - 0.1, z));
    const tip = new ConeGeometry(0.25, 0.22, 4, 1);
    tip.scale(1, 1, 0.06);
    parts.push(placePart(tip, COLORS.banner, bx, armY - 0.77, z, Math.PI, Math.PI / 4));
    for (let i = 0; i < 3; i++) {
        const stroke = new BoxGeometry(0.34, 0.045, 0.01);
        parts.push(
            placePart(stroke, COLORS.snow, bx, armY - 0.4, z + 0.02, 0, 0, (i * Math.PI) / 3),
        );
    }
}

/** `built` (made at the origin) as one part, turned by `turn` and set `distance` out at `angle`. */
function turnedOut(
    built: BufferGeometry[],
    angle: number,
    distance: number,
    turn: number,
): BufferGeometry {
    const merged = mergeParts(built);
    merged.rotateY(turn);
    merged.translate(Math.cos(angle) * distance, 0, Math.sin(angle) * distance);
    return merged;
}

/** The square is modelled for paving of this radius. */
const BASE_RADIUS = 3.6;

/** How much bigger than modelled the square is drawn: everything on it grows with its paving. */
export function plazaScale(plaza: PlazaDef): number {
    return plaza.radius / BASE_RADIUS;
}

/**
 * The village square at its modelled size (draw it scaled by `plazaScale`), in its local space (its centre at the origin, +z towards the camera): the
 * kerb round the paving and a ring of flagstones round the fire, the fire pit, a bench on each
 * northern diagonal facing it, the notice board, a planter across each diagonal and two lamp posts with banners. `parts` is
 * flat-shaded, `glow` unlit (the coals and the lamps' glass).
 */
export function createPlazaGeometry(plaza: PlazaDef): {
    parts: BufferGeometry;
    glow: BufferGeometry;
} {
    const parts: BufferGeometry[] = [];
    const glow: BufferGeometry[] = [];
    const s = plazaScale(plaza);
    const radius = plaza.radius / s;
    const fireRadius = plaza.fireRadius / s;
    const bench = {
        distance: plaza.bench.distance / s,
        halfLength: plaza.bench.halfLength / s,
        halfDepth: plaza.bench.halfDepth / s,
    };
    const board = { offsetZ: plaza.board.offsetZ / s, halfWidth: plaza.board.halfWidth / s };
    const planter = {
        distance: plaza.planter.distance / s,
        halfWidth: plaza.planter.halfWidth / s,
        halfDepth: plaza.planter.halfDepth / s,
    };
    addStoneRing(parts, radius - 0.2, 30, 0.1, 0.44, [COLORS.kerb, COLORS.kerbAlt]);
    addStoneRing(parts, fireRadius + 0.75, 14, 0.05, 0.4, [COLORS.kerbAlt, COLORS.kerb]);
    addFirePit(parts, glow, fireRadius);
    addNoticeBoard(parts, board.offsetZ, board.halfWidth);
    for (const side of [-1, 1]) {
        for (const end of [-1, 1]) {
            // Out from the fire along this diagonal.
            const angle = Math.atan2(end, side);
            if (end < 0) {
                const built: BufferGeometry[] = [];
                addBench(built, 0, 1, bench.halfLength, bench.halfDepth);
                parts.push(turnedOut(built, angle, bench.distance, Math.PI - angle));
            }
            const built: BufferGeometry[] = [];
            addPlanter(built, 0, 0, planter.halfWidth, planter.halfDepth);
            parts.push(turnedOut(built, angle, planter.distance, Math.PI / 2 - angle));
        }
        addLamp(parts, glow, side * LAMP.x, LAMP.z, side);
    }
    return { parts: mergeParts(parts), glow: mergeParts(glow) };
}

/** The lamps' halos as one mesh: a square round each, leaning back to face the camera. */
export function createPlazaHalos(size: number): BufferGeometry {
    return mergeParts(
        PLAZA_LAMPS.map(([x, y, z]) => {
            const halo = new PlaneGeometry(size, size);
            halo.rotateX(-Math.PI / 4);
            halo.translate(x, y + 0.1, z + 0.12);
            return halo;
        }),
    );
}
