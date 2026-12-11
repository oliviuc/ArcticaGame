import {
    BoxGeometry,
    CircleGeometry,
    CylinderGeometry,
    Euler,
    IcosahedronGeometry,
    Matrix4,
    Quaternion,
    SphereGeometry,
    TorusGeometry,
    Vector3,
    type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { MARKET_SECTION_WIDTH } from "@/game/content/buildings";
import { paintGeometry } from "@/game/core/render/paintGeometry";

/** Kenney palette colours, so the stall sits with the cabin, docks and fence. */
export const STALL_COLORS = {
    deck: "#9c6b45",
    deckAlt: "#8d603e",
    post: "#8a5a3c",
    beam: "#7a4c32",
    panel: "#b77b4f",
    awningRed: "#e0473c",
    awningWhite: "#fbf1e4",
    snow: "#ffffff",
    bulb: "#ffd37a",
    signFrame: "#5e361f",
    counter: "#a86d43",
    counterTop: "#d39a63",
    counterTrim: "#7a4c32",
    wicker: "#d9a865",
    wickerDark: "#b8844b",
    wickerRim: "#8f5f34",
    ice: "#e6f4fb",
    iceChunk: "#cfe9f7",
} as const;

/**
 * One stall section around one counter, in its local space: the counter's centre at the origin,
 * the customers' side towards +z, the operator behind it (-z). The open back lets the operator
 * walk in; the awning slopes down towards the counter but ends behind the operator, so the
 * camera (south, above) always sees who is selling.
 */
export const STALL = {
    width: MARKET_SECTION_WIDTH,
    /** Back of the stall (under the sign) and the awning's low front edge. */
    backZ: -2.9,
    frontZ: -1.45,
    /** Heights of the awning's high back and low front edges. */
    awningTop: 2.85,
    awningLow: 2.4,
    stripes: 8,
    /** Low side walls, so each section reads as a booth. */
    panelHeight: 1.1,
    /** The wooden counter the stock sits on (its collision box is `MAP.market.counter*`). */
    counter: { width: 2.6, depth: 0.9, height: 0.92 },
    /** The sign over the stall: centre height, height, tilt back towards the camera. */
    sign: { y: 3.6, height: 0.95, depth: 0.12, tilt: -0.6, inset: 0.45 },
    /**
     * The wicker basket on the counter, lined with crushed ice, that the fish for sale lie in:
     * outer size, wall height and thickness, centre (z) and the top of its ice bed (y).
     */
    basket: { width: 2.05, depth: 0.95, wall: 0.28, thickness: 0.06, z: -0.05, bedTop: 1.11 },
} as const;

/** Top of the counter, where the basket stands. */
const COUNTER_TOP = STALL.counter.height + 0.07;

const scratch = {
    matrix: new Matrix4(),
    position: new Vector3(),
    quaternion: new Quaternion(),
    euler: new Euler(),
    scale: new Vector3(1, 1, 1),
};

/** Moves a part into place (turned around y, then tilted around x) and paints it. */
function place(
    part: BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    rotX = 0,
    rotY = 0,
): BufferGeometry {
    const { matrix, position, quaternion, euler, scale } = scratch;
    quaternion.setFromEuler(euler.set(rotX, rotY, 0));
    part.applyMatrix4(matrix.compose(position.set(x, y, z), quaternion, scale));
    // Merged parts must agree on attributes; flat shading needs no UVs.
    part.deleteAttribute("uv");
    return paintGeometry(part, color);
}

function merge(parts: BufferGeometry[]): BufferGeometry {
    const merged = mergeGeometries(parts.map((part) => part.toNonIndexed()));
    for (const part of parts) part.dispose();
    if (!merged) throw new Error("Stall parts could not be merged");
    return merged;
}

/** The awning's slope: its angle and the centre of a strip running down it. */
function awningSlope() {
    const drop = STALL.awningTop - STALL.awningLow;
    const run = STALL.frontZ - STALL.backZ;
    return {
        angle: Math.atan2(drop, run),
        length: Math.hypot(drop, run),
        y: (STALL.awningTop + STALL.awningLow) / 2,
        z: (STALL.backZ + STALL.frontZ) / 2,
    };
}

/**
 * The wooden counter, frame, deck, side walls and striped awning with its scalloped edge and
 * snow.
 */
export function createStallSectionGeometry(): BufferGeometry {
    const parts: BufferGeometry[] = [];
    const half = STALL.width / 2;
    const postX = half - 0.08;
    const depth = -0.45 - STALL.backZ;

    const planks = 6;
    for (let i = 0; i < planks; i++) {
        const plank = new BoxGeometry(STALL.width / planks - 0.02, 0.04, depth);
        const color = i % 2 === 0 ? STALL_COLORS.deck : STALL_COLORS.deckAlt;
        const x = -half + (STALL.width / planks) * (i + 0.5);
        parts.push(place(plank, color, x, 0.02, STALL.backZ + depth / 2));
    }
    for (const side of [-1, 1]) {
        const x = side * postX;
        const back = new CylinderGeometry(0.09, 0.1, STALL.awningTop, 6);
        parts.push(place(back, STALL_COLORS.post, x, STALL.awningTop / 2, STALL.backZ));
        const front = new CylinderGeometry(0.08, 0.09, STALL.awningLow, 6);
        parts.push(place(front, STALL_COLORS.post, x, STALL.awningLow / 2, STALL.frontZ));
        const run = STALL.frontZ - STALL.backZ;
        const panel = new BoxGeometry(0.07, STALL.panelHeight, run);
        parts.push(
            place(panel, STALL_COLORS.panel, x, STALL.panelHeight / 2, STALL.backZ + run / 2),
        );
    }
    const { width: cw, depth: cd, height: ch } = STALL.counter;
    parts.push(place(new BoxGeometry(cw, ch, cd), STALL_COLORS.counter, 0, ch / 2, 0));
    parts.push(
        place(new BoxGeometry(cw + 0.04, 0.1, cd + 0.04), STALL_COLORS.counterTrim, 0, 0.05, 0),
    );
    parts.push(
        place(
            new BoxGeometry(cw + 0.16, 0.07, cd + 0.14),
            STALL_COLORS.counterTop,
            0,
            COUNTER_TOP - 0.035,
            0,
        ),
    );
    addFishBasket(parts);
    // Planks on the customers' side.
    for (const x of [-cw / 4, 0, cw / 4]) {
        const seam = new BoxGeometry(0.035, ch - 0.2, 0.02);
        parts.push(place(seam, STALL_COLORS.counterTrim, x, ch / 2, cd / 2 + 0.01));
    }
    const beam = new BoxGeometry(STALL.width, 0.16, 0.16);
    parts.push(place(beam, STALL_COLORS.beam, 0, STALL.awningTop - 0.1, STALL.backZ));

    const slope = awningSlope();
    const stripe = STALL.width / STALL.stripes;
    for (let i = 0; i < STALL.stripes; i++) {
        const x = -half + stripe * (i + 0.5);
        const color = i % 2 === 0 ? STALL_COLORS.awningRed : STALL_COLORS.awningWhite;
        const sheet = new BoxGeometry(stripe, 0.05, slope.length + 0.12);
        parts.push(place(sheet, color, x, slope.y, slope.z, slope.angle));
        // The hanging edge: a band and a scallop below it, facing the customers.
        const band = new BoxGeometry(stripe, 0.16, 0.04);
        parts.push(place(band, color, x, STALL.awningLow - 0.06, STALL.frontZ + 0.06));
        const scallop = new CircleGeometry(stripe / 2, 8, Math.PI, Math.PI);
        parts.push(place(scallop, color, x, STALL.awningLow - 0.14, STALL.frontZ + 0.08));
    }
    // Snow along the top of the awning.
    const snow = new RoundedBoxGeometry(STALL.width + 0.06, 0.1, 0.6, 2, 0.04);
    const snowDown = 0.3;
    parts.push(
        place(
            snow,
            STALL_COLORS.snow,
            0,
            STALL.awningTop - Math.sin(slope.angle) * snowDown + 0.06,
            STALL.backZ + Math.cos(slope.angle) * snowDown,
            slope.angle,
        ),
    );
    return merge(parts);
}

/** Wicker courses woven around the basket's sides, in alternating tones. */
const BASKET_WEAVE = { courses: 3, longSegments: 8, shortSegments: 4 } as const;

/** Deterministic ice chunks on the bed (x, z as fractions of the bed's half size; radius). */
const ICE_CHUNKS = [
    [-0.8, -0.5, 0.08],
    [-0.45, 0.55, 0.07],
    [-0.1, -0.2, 0.09],
    [0.25, 0.5, 0.07],
    [0.5, -0.55, 0.08],
    [0.8, 0.25, 0.09],
    [-0.65, 0.05, 0.06],
    [0.05, 0.6, 0.06],
    [0.35, -0.05, 0.07],
] as const;

/**
 * The fish basket on the counter: woven wicker sides with a rim and two handles, and a bed of
 * crushed ice, so an empty counter still looks ready to sell and the fish lie in something.
 */
function addFishBasket(parts: BufferGeometry[]): void {
    const { width: w, depth: d, wall, thickness: t, z, bedTop } = STALL.basket;
    const course = wall / BASKET_WEAVE.courses;
    parts.push(
        place(new BoxGeometry(w, 0.04, d), STALL_COLORS.wickerDark, 0, COUNTER_TOP + 0.02, z),
    );
    for (let c = 0; c < BASKET_WEAVE.courses; c++) {
        const y = COUNTER_TOP + course * (c + 0.5);
        // Each course bulges slightly in or out, like strands woven over and under the ribs.
        const bulge = c % 2 === 0 ? 0 : 0.012;
        const long = BASKET_WEAVE.longSegments;
        for (let i = 0; i < long; i++) {
            const color = (i + c) % 2 === 0 ? STALL_COLORS.wicker : STALL_COLORS.wickerDark;
            const x = -w / 2 + (w / long) * (i + 0.5);
            for (const side of [-1, 1]) {
                const strand = new BoxGeometry(w / long, course, t + bulge);
                parts.push(place(strand, color, x, y, z + side * (d / 2 - t / 2)));
            }
        }
        const short = BASKET_WEAVE.shortSegments;
        const inner = d - t * 2;
        for (let i = 0; i < short; i++) {
            const color = (i + c + 1) % 2 === 0 ? STALL_COLORS.wicker : STALL_COLORS.wickerDark;
            const along = z - inner / 2 + (inner / short) * (i + 0.5);
            for (const side of [-1, 1]) {
                const strand = new BoxGeometry(t + bulge, course, inner / short);
                parts.push(place(strand, color, side * (w / 2 - t / 2), y, along));
            }
        }
    }
    const rimY = COUNTER_TOP + wall + 0.02;
    for (const side of [-1, 1]) {
        const front = new RoundedBoxGeometry(w + 0.04, 0.07, t + 0.05, 2, 0.025);
        parts.push(place(front, STALL_COLORS.wickerRim, 0, rimY, z + side * (d / 2 - t / 2)));
        const end = new RoundedBoxGeometry(t + 0.05, 0.07, d, 2, 0.025);
        parts.push(place(end, STALL_COLORS.wickerRim, side * (w / 2 - t / 2), rimY, z));
        const handle = new TorusGeometry(0.15, 0.03, 4, 10, Math.PI);
        parts.push(
            place(handle, STALL_COLORS.wickerRim, side * (w / 2 - t / 2), rimY, z, 0, Math.PI / 2),
        );
    }
    const bedW = w - t * 2;
    const bedD = d - t * 2;
    const bedHeight = bedTop - (COUNTER_TOP + 0.04);
    const bed = new BoxGeometry(bedW, bedHeight, bedD);
    parts.push(place(bed, STALL_COLORS.ice, 0, bedTop - bedHeight / 2, z));
    for (const [fx, fz, radius] of ICE_CHUNKS) {
        const chunk = new IcosahedronGeometry(radius, 0);
        const color = radius > 0.075 ? STALL_COLORS.snow : STALL_COLORS.iceChunk;
        parts.push(place(chunk, color, (fx * bedW) / 2, bedTop, z + (fz * bedD) / 2, fx, fz));
    }
}

/** Warm light bulbs strung along the awning's front edge (drawn glowing). */
export function createStallBulbsGeometry(): BufferGeometry {
    const parts: BufferGeometry[] = [];
    const stripe = STALL.width / STALL.stripes;
    for (let i = 0; i < STALL.stripes; i++) {
        const x = -STALL.width / 2 + stripe * (i + 0.5);
        const bulb = new SphereGeometry(0.075, 8, 6);
        parts.push(place(bulb, STALL_COLORS.bulb, x, STALL.awningLow + 0.06, STALL.frontZ + 0.1));
    }
    return merge(parts);
}

/** The sign's board (behind its painted face) with a cap of snow, `width` wide. */
export function createSignBoardGeometry(width: number): BufferGeometry {
    const { height, depth } = STALL.sign;
    const parts: BufferGeometry[] = [
        place(new BoxGeometry(width, height, depth), STALL_COLORS.signFrame, 0, 0, 0),
        place(
            new RoundedBoxGeometry(width + 0.12, 0.16, depth + 0.16, 2, 0.06),
            STALL_COLORS.snow,
            0,
            height / 2 + 0.05,
            0,
        ),
    ];
    return merge(parts);
}
