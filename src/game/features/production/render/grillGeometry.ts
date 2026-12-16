import {
    BoxGeometry,
    Color,
    CylinderGeometry,
    PlaneGeometry,
    SphereGeometry,
    type BufferGeometry,
} from "three";
import { MAP } from "@/game/content/map";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";

/**
 * The grill: a big cartoon stove and nothing else, built in code in the village's chunky toy
 * style. Raw meat dropped into its wicker basket hops on to the grate over the fire by itself
 * and comes off a steak on to the checkered table. Drawn round its block's middle
 * (`MAP.grill.center`), x along it, the basket at its east end and the table (the storage's
 * steaks) at its west end; +z (south) is its front, towards its plates and the camera.
 */
const GRILL = MAP.grill;

/** The stove's parts, the basket and the table, in the grill's frame (metres). */
export const GRILL_SHAPE = {
    /** The stove: a fat enamel box on gold feet. */
    body: { halfWidth: 1.35, height: 1.05, depth: 1.5, feet: 0.14 },
    /** The grate the meat lies on, and the fire under it. */
    grateY: 1.22,
    fireY: 1.1,
    /** Where the meat lies while it cooks. */
    cook: { x: 0, z: -0.05 },
    /** The oven door's window on the front, glowing with the fire (its own mesh). */
    window: { y: 0.5, width: 1.3, height: 0.42 },
    basket: {
        x: GRILL.hopper.x - GRILL.center.x,
        width: 1.35,
        depth: 1.55,
        height: 0.6,
        floor: 0.12,
    },
    table: {
        x: GRILL.output.x - GRILL.center.x,
        width: 1.55,
        depth: 1.55,
        top: GRILL.outputTop,
    },
    colors: {
        enamel: "#e8463c",
        enamelDark: "#b52f2a",
        trim: "#fff1d6",
        top: "#2c2a31",
        pit: "#1b1418",
        bar: "#4a4952",
        gold: "#ffc53a",
        door: "#3a2a2e",
        wicker: "#e0a55a",
        weave: "#b4762f",
        rim: "#8a5426",
        tableTop: "#c8925a",
        leg: "#7a4b29",
        checkRed: "#e2483b",
        checkWhite: "#fff7ee",
    },
} as const;

const box = (w: number, h: number, d: number, color: string, x: number, y: number, z: number) =>
    placePart(new BoxGeometry(w, h, d), color, x, y, z);

function stoveParts(): BufferGeometry[] {
    const { body, grateY, colors: c } = GRILL_SHAPE;
    const w = body.halfWidth * 2;
    const front = body.depth / 2;
    const tall = body.height - body.feet;
    const parts = [
        // The enamel body with a darker skirt, and a cream band round its top.
        box(w, tall, body.depth, c.enamel, 0, body.feet + tall / 2, 0),
        box(w + 0.04, 0.12, body.depth + 0.04, c.enamelDark, 0, body.feet + 0.06, 0),
        box(w + 0.06, 0.12, body.depth + 0.06, c.trim, 0, body.height - 0.1, 0),
        // The enamel cooktop, a gold rim round the fire pit in it, and the grate bars across it.
        box(w + 0.14, 0.09, body.depth + 0.14, c.enamelDark, 0, body.height + 0.045, 0),
        box(w - 0.3, 0.03, body.depth - 0.32, c.gold, 0, body.height + 0.1, 0),
        box(w - 0.46, 0.035, body.depth - 0.48, c.pit, 0, body.height + 0.11, 0),
        // The oven door round its window, and its gold handle.
        box(1.5, 0.62, 0.05, c.door, 0, GRILL_SHAPE.window.y, front + 0.02),
        box(1.0, 0.07, 0.07, c.gold, 0, 0.86, front + 0.09),
    ];
    for (const x of [-0.42, 0.42]) parts.push(box(0.07, 0.07, 0.1, c.gold, x, 0.86, front + 0.05));
    // Fat gold knobs along the cooktop's front edge, where the camera sees them.
    for (const x of [-0.9, -0.3, 0.3, 0.9]) {
        parts.push(
            placePart(
                new CylinderGeometry(0.1, 0.11, 0.09, 12),
                c.gold,
                x,
                body.height + 0.13,
                front + 0.02,
            ),
            placePart(
                new BoxGeometry(0.04, 0.03, 0.13),
                c.top,
                x,
                body.height + 0.18,
                front + 0.02,
            ),
        );
    }
    for (let i = 0; i < 8; i++) {
        const x = -w / 2 + 0.38 + (i * (w - 0.76)) / 7;
        parts.push(box(0.05, 0.05, body.depth - 0.5, c.bar, x, grateY, 0));
    }
    for (const z of [-1, 1]) {
        parts.push(box(w - 0.66, 0.05, 0.05, c.bar, 0, grateY, (z * (body.depth - 0.54)) / 2));
    }
    // Round gold feet.
    for (const x of [-1, 1]) {
        for (const z of [-1, 1]) {
            parts.push(
                placePart(
                    new SphereGeometry(0.13, 8, 6),
                    c.gold,
                    x * (body.halfWidth - 0.16),
                    body.feet * 0.6,
                    z * (front - 0.16),
                ),
            );
        }
    }
    return parts;
}

function basketParts(): BufferGeometry[] {
    const { basket, colors: c } = GRILL_SHAPE;
    const halfW = basket.width / 2;
    const halfD = basket.depth / 2;
    const parts = [
        box(basket.width, basket.floor, basket.depth, c.weave, basket.x, basket.floor / 2, 0),
    ];
    for (const [dx, dz, sx, sz] of [
        [0, halfD - 0.05, basket.width, 0.1],
        [0, -halfD + 0.05, basket.width, 0.1],
        [halfW - 0.05, 0, 0.1, basket.depth],
        [-halfW + 0.05, 0, 0.1, basket.depth],
    ] as const) {
        parts.push(box(sx, basket.height, sz, c.wicker, basket.x + dx, basket.height / 2, dz));
        // Woven bands, and a fat rim.
        for (const y of [0.16, 0.36]) {
            parts.push(box(sx + 0.02, 0.07, sz + 0.02, c.weave, basket.x + dx, y, dz));
        }
        parts.push(box(sx + 0.05, 0.1, sz + 0.05, c.rim, basket.x + dx, basket.height, dz));
    }
    return parts;
}

function tableParts(): BufferGeometry[] {
    const { table, colors: c } = GRILL_SHAPE;
    const parts = [box(table.width, 0.09, table.depth, c.tableTop, table.x, table.top - 0.045, 0)];
    // A checkered cloth, four squares by four.
    const squares = 4;
    const sx = table.width / squares;
    const sz = table.depth / squares;
    for (let i = 0; i < squares; i++) {
        for (let j = 0; j < squares; j++) {
            parts.push(
                box(
                    sx,
                    0.014,
                    sz,
                    (i + j) % 2 === 0 ? c.checkRed : c.checkWhite,
                    table.x - table.width / 2 + sx * (i + 0.5),
                    table.top + 0.004,
                    -table.depth / 2 + sz * (j + 0.5),
                ),
            );
        }
    }
    for (const dx of [-1, 1]) {
        for (const dz of [-1, 1]) {
            parts.push(
                box(
                    0.1,
                    table.top - 0.09,
                    0.1,
                    c.leg,
                    table.x + dx * (table.width / 2 - 0.1),
                    (table.top - 0.09) / 2,
                    dz * (table.depth / 2 - 0.1),
                ),
            );
        }
    }
    return parts;
}

export function createGrillGeometry(): BufferGeometry {
    return mergeParts([...stoveParts(), ...basketParts(), ...tableParts()]);
}

/**
 * The oven window's glow, deep orange at the bottom to yellow at the top (its own mesh, so it
 * can flicker with the fire).
 */
export function createGrillGlowGeometry(): BufferGeometry {
    const { window, body } = GRILL_SHAPE;
    const glow = placePart(
        new PlaneGeometry(window.width, window.height),
        "#ffffff",
        0,
        window.y,
        body.depth / 2 + 0.05,
    );
    const bottom = new Color("#ff4a12");
    const top = new Color("#ffd23a");
    const positions = glow.getAttribute("position");
    const colors = glow.getAttribute("color");
    for (let i = 0; i < positions.count; i++) {
        const { r, g, b } = positions.getY(i) > window.y ? top : bottom;
        colors.setXYZ(i, r, g, b);
    }
    return glow;
}
