import {
    BoxGeometry,
    CircleGeometry,
    CylinderGeometry,
    PlaneGeometry,
    RingGeometry,
    SphereGeometry,
    type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { MAP } from "@/game/content/map";
import { LOG_MODEL } from "@/game/core/render/models/logModel";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";
import type { StockSignShape } from "./stockSignGeometry";

const { halfWidth } = MAP.woodYard;

/**
 * The log shed in its local space (its centre at the origin, its open front towards +z, the
 * camera): a board floor on sleepers, square posts, a planked back, round rails along the sides
 * and a snowy gable roof whose ridge runs front to back, so its gable faces the camera.
 */
export const CRIB = {
    /** The corner posts' centres. */
    postX: halfWidth - 0.1,
    postZ: 1.45,
    /** Square posts up to the eaves, the front two on stone footings. */
    post: { size: 0.26, height: 2.7 },
    rail: { radius: 0.1, heights: [0.45, 0.93, 1.41], overhang: 0.24 },
    /** The top of the floor, where the bottom layer of logs lies. */
    floorY: 0.19,
    boards: 10,
    roof: {
        /** How far the ridge rises over the eaves, and how far the roof juts past the posts. */
        rise: 0.8,
        overhangX: 0.5,
        overhangZ: 0.3,
        boards: 0.1,
        snow: 0.24,
    },
    colors: {
        sleeper: "#6b4329",
        board: "#9c6b45",
        boardAlt: "#8d603e",
        post: "#8a5230",
        beam: "#9a5d34",
        rail: "#a8653a",
        wall: "#6e4228",
        wallAlt: "#633a23",
        roof: "#5e3822",
        fascia: "#b06f3d",
        stone: "#8f949c",
        stoneAlt: "#757a82",
        iron: "#3a3432",
        hoop: "#4a4340",
        barrel: "#9a5d34",
        glass: "#ffd98a",
        snow: "#ffffff",
    },
} as const;

/** The front edge of the roof. */
const CRIB_ROOF_FRONT = CRIB.postZ + CRIB.roof.overhangZ;

/**
 * The stock sign (a `StockSign`) standing on the front of the roof on two short posts, leaning
 * back to face the camera: its board's size and centre.
 */
export const CRIB_SIGN = {
    width: 3.1,
    height: 1.12,
    depth: 0.1,
    y: CRIB.post.height + CRIB.roof.rise + 0.6,
    z: CRIB_ROOF_FRONT - 0.55,
    tilt: 0.65,
    postX: 1.15,
} as const satisfies StockSignShape & Record<string, number>;

/**
 * The glowing lanterns: one hanging on each front post and one standing by the barrel. Each is
 * the middle of its glass.
 */
export const CRIB_LANTERNS: readonly (readonly [number, number, number])[] = [
    [-CRIB.postX, 1.85, CRIB.postZ + 0.36],
    [CRIB.postX, 1.85, CRIB.postZ + 0.36],
    [-CRIB.postX - 0.45, 0.3, CRIB.postZ + 0.55],
];
const LANTERN = { width: 0.2, height: 0.26 } as const;

/** A sawn end facing along `turn` (around y): the light face and a growth ring. */
function addSawnEnd(
    parts: BufferGeometry[],
    radius: number,
    x: number,
    y: number,
    z: number,
    turn: number,
) {
    const { end, ring } = LOG_MODEL.colors;
    const nx = Math.sin(turn) * 0.002;
    const nz = Math.cos(turn) * 0.002;
    parts.push(placePart(new CircleGeometry(radius, 10), end, x, y, z, 0, turn));
    parts.push(
        placePart(
            new RingGeometry(radius * 0.5, radius * 0.62, 10),
            ring,
            x + nx,
            y,
            z + nz,
            0,
            turn,
        ),
    );
}

/** A round rail along x (`alongX`) or z, through (x, y, z), with sawn ends. */
function addRail(
    parts: BufferGeometry[],
    alongX: boolean,
    length: number,
    x: number,
    y: number,
    z: number,
) {
    const { radius } = CRIB.rail;
    const rail = new CylinderGeometry(radius, radius, length, 8, 1, true);
    parts.push(
        placePart(
            rail,
            CRIB.colors.rail,
            x,
            y,
            z,
            alongX ? 0 : Math.PI / 2,
            0,
            alongX ? Math.PI / 2 : 0,
        ),
    );
    for (const side of [1, -1]) {
        const ex = alongX ? x + (side * length) / 2 : x;
        const ez = alongX ? z : z + (side * length) / 2;
        const turn = alongX ? (side * Math.PI) / 2 : side === 1 ? 0 : Math.PI;
        addSawnEnd(parts, radius, ex, y, ez, turn);
    }
}

/** A soft drift of snow banked against the crib. */
function addDrift(parts: BufferGeometry[], x: number, z: number, size: number) {
    const drift = new SphereGeometry(size, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2);
    drift.scale(1.3, 0.38, 0.85);
    parts.push(placePart(drift, CRIB.colors.snow, x, 0, z));
}

/** The floor: boards from front to back on sleepers whose ends show at the sides. */
function addFloor(parts: BufferGeometry[]): void {
    const { postX, postZ, floorY, boards, colors } = CRIB;
    for (const z of [-1.1, 0, 1.1]) {
        const sleeper = new BoxGeometry(postX * 2 + 0.3, 0.12, 0.24);
        parts.push(placePart(sleeper, colors.sleeper, 0, 0.06, z));
    }
    const width = (postX * 2) / boards;
    for (let i = 0; i < boards; i++) {
        const board = new BoxGeometry(width - 0.03, 0.07, postZ * 2 + 0.1);
        const color = i % 2 === 0 ? colors.board : colors.boardAlt;
        parts.push(placePart(board, color, -postX + width * (i + 0.5), floorY - 0.035, 0));
    }
}

/**
 * The frame: posts (the front two on snowy stone footings), beams round their tops, a brace in
 * each front corner, the planked back and the round rails along the sides.
 */
function addFrame(parts: BufferGeometry[]): void {
    const { postX, postZ, post, rail, floorY, colors } = CRIB;
    const back = -postZ;
    for (const [x, z] of [
        [-postX, back],
        [-postX / 3, back],
        [postX / 3, back],
        [postX, back],
        [-postX, postZ],
        [postX, postZ],
    ] as const) {
        const timber = new BoxGeometry(post.size, post.height, post.size);
        parts.push(placePart(timber, colors.post, x, post.height / 2, z));
    }
    for (const side of [-1, 1]) {
        const x = side * postX;
        const footing = new RoundedBoxGeometry(0.56, 0.42, 0.56, 1, 0.1);
        parts.push(placePart(footing, colors.stone, x, 0.21, postZ));
        const stone = new RoundedBoxGeometry(0.3, 0.24, 0.3, 1, 0.08);
        parts.push(placePart(stone, colors.stoneAlt, x + side * 0.3, 0.12, postZ + 0.22));
        const snow = new RoundedBoxGeometry(0.34, 0.1, 0.2, 1, 0.045);
        parts.push(placePart(snow, colors.snow, x + side * 0.12, 0.44, postZ + 0.16));
        // The brace from the post up to the front beam.
        const brace = new BoxGeometry(0.14, 1, 0.14);
        parts.push(
            placePart(
                brace,
                colors.beam,
                x - side * 0.42,
                post.height - 0.5,
                postZ,
                0,
                0,
                (side * Math.PI) / 4,
            ),
        );
        const plate = new BoxGeometry(0.2, 0.2, postZ * 2 + 0.3);
        parts.push(placePart(plate, colors.beam, x, post.height - 0.1, 0));
        rail.heights.forEach((y) => {
            addRail(parts, false, postZ * 2 + rail.overhang * 2, x, y, 0);
        });
    }
    for (const z of [back, postZ]) {
        const beam = new BoxGeometry(postX * 2 + 0.5, 0.26, 0.24);
        parts.push(placePart(beam, colors.beam, 0, post.height - 0.13, z));
    }
    // The back wall: planks from the floor to the beam.
    const planks = 8;
    const plankHeight = (post.height - 0.26 - floorY) / planks;
    for (let i = 0; i < planks; i++) {
        const plank = new BoxGeometry(postX * 2, plankHeight - 0.02, 0.07);
        const color = i % 2 === 0 ? colors.wall : colors.wallAlt;
        parts.push(placePart(plank, color, 0, floorY + plankHeight * (i + 0.5), back - 0.05));
    }
}

/**
 * The gable roof: boards and a thick coat of snow on each slope (the boards show all round
 * it), more snow along the ridge and lumps of it on the front edge; under the front edge the bargeboards and the planked gable.
 */
function addRoof(parts: BufferGeometry[]): void {
    const { postX, postZ, post, roof, colors } = CRIB;
    const halfSpan = postX + roof.overhangX;
    const slope = Math.atan2(roof.rise, halfSpan);
    const length = Math.hypot(halfSpan, roof.rise);
    const depth = CRIB_ROOF_FRONT * 2;
    const eaveY = post.height - 0.04;
    const up = Math.cos(slope);
    for (const side of [-1, 1]) {
        // The middle of this slope, and its normal (out and up).
        const x = (side * halfSpan) / 2;
        const y = eaveY + roof.rise / 2;
        const nx = side * Math.sin(slope);
        const turn = -side * slope;
        const boards = new BoxGeometry(length, roof.boards, depth);
        parts.push(placePart(boards, colors.roof, x, y, 0, 0, 0, turn));
        const lift = roof.boards / 2 + roof.snow / 2 - 0.03;
        const snow = new RoundedBoxGeometry(length - 0.36, roof.snow, depth - 0.36, 2, 0.11);
        parts.push(placePart(snow, colors.snow, x + nx * lift, y + up * lift, 0, 0, 0, turn));
        const drop = roof.boards / 2 + 0.07;
        const barge = new BoxGeometry(length - 0.1, 0.24, 0.1);
        parts.push(
            placePart(
                barge,
                colors.fascia,
                x - nx * drop,
                y - up * drop,
                CRIB_ROOF_FRONT - 0.06,
                0,
                0,
                turn,
            ),
        );
        // Snow bulging over the front edge and hanging off the eave.
        for (const [along, size] of [
            [0.22, 0.42],
            [0.55, 0.34],
            [0.86, 0.46],
        ] as const) {
            const lump = new SphereGeometry(size, 8, 5);
            lump.scale(1.25, 0.42, 0.6);
            const lx = side * halfSpan * along;
            const ly = eaveY + roof.rise * (1 - along) + roof.snow * 0.7;
            parts.push(placePart(lump, colors.snow, lx, ly, CRIB_ROOF_FRONT - 0.05, 0, 0, turn));
        }
        const eave = new SphereGeometry(0.4, 8, 5);
        eave.scale(0.6, 0.45, 1.6);
        parts.push(placePart(eave, colors.snow, side * (halfSpan - 0.12), eaveY + 0.12, 0.4));
    }
    const ridge = new RoundedBoxGeometry(0.8, 0.3, depth - 0.3, 2, 0.14);
    parts.push(placePart(ridge, colors.snow, 0, eaveY + roof.rise + 0.07, 0));
    // The gable: upright planks under the front of the roof, cut to its slope.
    const planks = 12;
    const width = (postX * 2) / planks;
    for (let i = 0; i < planks; i++) {
        const x = -postX + width * (i + 0.5);
        const height = roof.rise * (1 - Math.abs(x) / halfSpan) - 0.04;
        const plank = new BoxGeometry(width - 0.02, height, 0.07);
        const color = i % 2 === 0 ? colors.wall : colors.wallAlt;
        parts.push(placePart(plank, color, x, post.height + height / 2, postZ));
    }
}

/** The sign's two posts, from the roof up behind the board's top edge, capped with snow. */
function addSignPosts(parts: BufferGeometry[]): void {
    const { height, depth, y, z, tilt, postX } = CRIB_SIGN;
    const { post, roof, postX: shedX, colors } = CRIB;
    const radius = 0.09;
    const foot = post.height + roof.rise * (1 - postX / (shedX + roof.overhangX));
    const top = y + (height / 2) * Math.cos(tilt) + 0.16;
    const postZ = z - (height / 2) * Math.sin(tilt) - depth / 2 - radius;
    for (const side of [-1, 1]) {
        const timber = new CylinderGeometry(radius, radius * 1.15, top - foot, 7);
        parts.push(placePart(timber, colors.post, side * postX, (top + foot) / 2, postZ));
        const cap = new RoundedBoxGeometry(0.28, 0.1, 0.28, 1, 0.045);
        parts.push(placePart(cap, colors.snow, side * postX, top + 0.03, postZ));
    }
}

/** The dark frames of the lanterns, and the iron arms the two on the posts hang from. */
function addLanternFrames(parts: BufferGeometry[]): void {
    const { colors, postZ, post } = CRIB;
    const { width, height } = LANTERN;
    CRIB_LANTERNS.forEach(([x, y, z], i) => {
        for (const end of [-1, 1]) {
            const plate = new BoxGeometry(width + 0.07, 0.05, width + 0.07);
            parts.push(placePart(plate, colors.iron, x, y + end * (height / 2 + 0.025), z));
        }
        const cap = new CylinderGeometry(0.03, 0.13, 0.1, 4);
        parts.push(placePart(cap, colors.iron, x, y + height / 2 + 0.1, z, 0, Math.PI / 4));
        for (const [cx, cz] of [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
        ] as const) {
            const bar = new BoxGeometry(0.03, height, 0.03);
            parts.push(placePart(bar, colors.iron, x + (cx * width) / 2, y, z + (cz * width) / 2));
        }
        // The first two hang from an arm on a front post.
        if (i > 1) return;
        const armY = y + height / 2 + 0.24;
        const reach = z - postZ + 0.06;
        const arm = new BoxGeometry(0.05, 0.05, reach);
        parts.push(placePart(arm, colors.iron, x, armY, postZ + post.size / 2 + reach / 2 - 0.06));
        const chain = new BoxGeometry(0.025, 0.12, 0.025);
        parts.push(placePart(chain, colors.iron, x, armY - 0.07, z));
    });
}

/** A snow-topped barrel standing by the front west corner. */
function addBarrel(parts: BufferGeometry[]): void {
    const { colors, postX, postZ } = CRIB;
    const x = -postX - 0.75;
    const z = postZ - 0.35;
    for (const [y, bottom, top] of [
        [0.24, 0.36, 0.44],
        [0.72, 0.44, 0.38],
    ] as const) {
        const half = new CylinderGeometry(top, bottom, 0.48, 10);
        parts.push(placePart(half, colors.barrel, x, y, z));
    }
    for (const [y, radius] of [
        [0.14, 0.4],
        [0.48, 0.45],
        [0.82, 0.41],
    ] as const) {
        const hoop = new CylinderGeometry(radius, radius, 0.06, 10, 1, true);
        parts.push(placePart(hoop, colors.hoop, x, y, z));
    }
    const snow = new SphereGeometry(0.37, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2);
    snow.scale(1, 0.4, 1);
    parts.push(placePart(snow, colors.snow, x, 0.95, z));
}

/**
 * The log shed the storage keeps its logs in: everything but the logs, the sign and the
 * lanterns' light, as one mesh. Its roof is high enough for a full stack.
 */
export function createWoodYardGeometry(): BufferGeometry {
    const { postX, postZ } = CRIB;
    const parts: BufferGeometry[] = [];
    addFloor(parts);
    addFrame(parts);
    addRoof(parts);
    addSignPosts(parts);
    addLanternFrames(parts);
    addBarrel(parts);
    // Snow banked against the back corners and the sides.
    addDrift(parts, -postX - 0.25, -postZ - 0.3, 0.55);
    addDrift(parts, postX + 0.3, -postZ - 0.2, 0.5);
    addDrift(parts, 0.6, -postZ - 0.35, 0.45);
    addDrift(parts, -postX - 0.35, -0.4, 0.4);
    return mergeParts(parts);
}

/** The lanterns' glowing glass, as one unlit mesh. */
export function createWoodYardGlass(): BufferGeometry {
    const { width, height } = LANTERN;
    return mergeParts(
        CRIB_LANTERNS.map(([x, y, z]) =>
            placePart(new BoxGeometry(width, height, width), CRIB.colors.glass, x, y, z),
        ),
    );
}

/**
 * The lanterns' halos as one mesh: a square round each lantern, leaning back to face the
 * camera, for a glow texture drawn additively.
 */
export function createWoodYardHalos(size: number): BufferGeometry {
    return mergeParts(
        CRIB_LANTERNS.map(([x, y, z]) => {
            const halo = new PlaneGeometry(size, size);
            halo.rotateX(-Math.PI / 4);
            halo.translate(x, y + 0.1, z + 0.12);
            return halo;
        }),
    );
}
