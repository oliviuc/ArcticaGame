import {
    BoxGeometry,
    ConeGeometry,
    CylinderGeometry,
    Euler,
    Matrix4,
    QuadraticBezierCurve3,
    Quaternion,
    Shape,
    ShapeGeometry,
    SphereGeometry,
    TorusGeometry,
    TubeGeometry,
    Vector3,
    type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MAP } from "@/game/content/map";
import type { Point } from "@/game/core/math/vec2";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";

const { site } = MAP.lumberYard;

/**
 * The lumber yard's plot while it is being built, in metres from its centre (the front, towards
 * the camera and the build plate, is +z): a rounded patch of flattened earth in soft snowbanks,
 * fenced by short, thick snow-capped posts with golden rope wrapped round each, a small entrance
 * at the front, A-frame barriers round it, a lantern on the front-right corner post, a big BUILD
 * sign in the middle with the build plate right in front of it, and the logs brought so far
 * piling up between stakes to its left.
 */
export const YARD_SITE = {
    halfWidth: site.halfWidth,
    halfDepth: site.halfDepth,
    cornerRadius: site.cornerRadius,
    /** Where the logs brought pile up, from the plot's centre: rows of five, logs end on. */
    pile: { x: site.pile.x - site.center.x, z: site.pile.z - site.center.z },
    pileStakes: { out: 1.17, apart: 0.42, height: 1.05 },
    /** The entrance in the fence at the front, over the build plate (metres across). */
    entrance: 2.6,
    /** Fence posts stand about this far apart. */
    postSpacing: 1.9,
    post: { radius: 0.15, height: 0.85 },
    rope: { y: 0.66, radius: 0.045, sag: 0.16 },
    /** The sign: its middle, its board and its lean back (so it faces the camera more). */
    sign: { x: 0, z: -0.2, width: 2.3, height: 2, y: 1.6, tilt: -0.3 },
    /** A-frame barriers just outside the rope: each side of the entrance, then round the plot. */
    barriers: [
        { x: -2.2, z: 5.05, yaw: 0 },
        { x: 2.2, z: 5.05, yaw: 0 },
        { x: -7.05, z: 0.6, yaw: Math.PI / 2 },
        { x: 3.6, z: -5.05, yaw: 0 },
    ],
    /** The lantern on the front-right corner post: how much taller that post is, and its glass. */
    lantern: { postExtra: 0.75, size: 0.3 },
} as const;

const COLORS = {
    snow: "#f7fbff",
    snowShade: "#e6eef6",
    post: "#8b5733",
    rope: "#d7a75c",
    barrierLeg: "#8a5a36",
    signPost: "#7d4f2f",
    signFrame: "#a8723f",
    lanternFrame: "#3c3633",
    glass: "#ffc45a",
} as const;

/** The rounded rectangle the fence runs round, `grow` metres out. */
function outline(grow = 0): Shape {
    const hw = YARD_SITE.halfWidth + grow;
    const hd = YARD_SITE.halfDepth + grow;
    const r = YARD_SITE.cornerRadius + grow;
    const shape = new Shape();
    shape.moveTo(-hw + r, -hd);
    shape.lineTo(hw - r, -hd);
    shape.absarc(hw - r, -hd + r, r, -Math.PI / 2, 0, false);
    shape.lineTo(hw, hd - r);
    shape.absarc(hw - r, hd - r, r, 0, Math.PI / 2, false);
    shape.lineTo(-hw + r, hd);
    shape.absarc(-hw + r, hd - r, r, Math.PI / 2, Math.PI, false);
    shape.lineTo(-hw, -hd + r);
    shape.absarc(-hw + r, -hd + r, r, Math.PI, Math.PI * 1.5, false);
    return shape;
}

/**
 * Points every `spacing` metres round the fence line (`grow` metres out), clockwise from above,
 * starting at the entrance's left edge and ending at its right edge. Shapes are drawn in x/y;
 * on the ground y is z.
 */
function aroundFence(spacing: number, grow = 0): Point[] {
    const raw = outline(grow).getSpacedPoints(400);
    // Start from the middle of the front (the shape starts at the back left corner).
    const front = raw.reduce((best, p, i) => {
        const b = raw[best];
        return b &&
            Math.abs(p.x) + (YARD_SITE.halfDepth - p.y) <
                Math.abs(b.x) + (YARD_SITE.halfDepth - b.y)
            ? i
            : best;
    }, 0);
    const ring = [...raw.slice(front), ...raw.slice(0, front)].map((p) => ({ x: p.x, z: p.y }));
    const half = YARD_SITE.entrance / 2;
    // From the entrance's edge on one side, all the way round to its edge on the other.
    const path = ring.filter((p) => !(p.z > 0 && Math.abs(p.x) < half));
    const lengths = [0];
    for (let i = 1; i < path.length; i++) {
        const a = path[i - 1];
        const b = path[i];
        if (a && b) lengths.push((lengths[i - 1] ?? 0) + Math.hypot(b.x - a.x, b.z - a.z));
    }
    const total = lengths[lengths.length - 1] ?? 0;
    const count = Math.max(2, Math.round(total / spacing));
    const spots: Point[] = [];
    for (let i = 0, j = 0; i <= count; i++) {
        const at = (total * i) / count;
        while (j < lengths.length - 1 && (lengths[j + 1] ?? 0) < at) j++;
        const point = path[j];
        if (point) spots.push(point);
    }
    return spots;
}

/** The fence posts, and which of them (nearest the front-right corner) carries the lantern. */
function fencePosts(): { posts: Point[]; lanternPost: number } {
    const posts = aroundFence(YARD_SITE.postSpacing);
    const corner = { x: YARD_SITE.halfWidth, z: YARD_SITE.halfDepth };
    let lanternPost = 0;
    let best = Number.POSITIVE_INFINITY;
    posts.forEach((p, i) => {
        const d = Math.hypot(p.x - corner.x, p.z - corner.z);
        if (d < best) {
            best = d;
            lanternPost = i;
        }
    });
    return { posts, lanternPost };
}

/** Where the corner post's lantern glass is, from the plot's centre. */
export function getLanternSpot(): { x: number; y: number; z: number } {
    const { posts, lanternPost } = fencePosts();
    const post = posts[lanternPost] ?? { x: 0, z: 0 };
    const { height } = YARD_SITE.post;
    return { x: post.x, y: height + YARD_SITE.lantern.postExtra + 0.2, z: post.z };
}

function addPost(parts: BufferGeometry[], { x, z }: Point, extra: number): void {
    const { radius } = YARD_SITE.post;
    const height = YARD_SITE.post.height + extra;
    parts.push(
        placePart(
            new CylinderGeometry(radius * 0.92, radius, height, 9),
            COLORS.post,
            x,
            height / 2,
            z,
        ),
    );
    // A rounded dome of snow on top (the lantern post carries its lantern there instead).
    if (extra === 0) {
        const cap = new SphereGeometry(radius * 1.2, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2);
        cap.scale(1, 0.85, 1);
        parts.push(placePart(cap, COLORS.snow, x, height - 0.02, z));
    }
    // The rope wraps round it twice.
    const { y, radius: rope } = YARD_SITE.rope;
    for (const dy of [-0.05, 0.05]) {
        const wrap = new TorusGeometry(radius * 1.02, rope * 0.9, 5, 12);
        parts.push(placePart(wrap, COLORS.rope, x, y + dy, z, Math.PI / 2));
    }
}

/** The lantern on its post: a dark frame and roof round a glowing glass (drawn apart). */
function addLanternFrame(parts: BufferGeometry[]): void {
    const { x, y, z } = getLanternSpot();
    const { size } = YARD_SITE.lantern;
    parts.push(
        placePart(
            new BoxGeometry(size * 0.9, 0.05, size * 0.9),
            COLORS.lanternFrame,
            x,
            y - size / 2,
            z,
        ),
    );
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            parts.push(
                placePart(
                    new BoxGeometry(0.035, size, 0.035),
                    COLORS.lanternFrame,
                    x + sx * size * 0.42,
                    y,
                    z + sz * size * 0.42,
                ),
            );
        }
    }
    parts.push(
        placePart(
            new ConeGeometry(size * 0.72, size * 0.45, 4),
            COLORS.lanternFrame,
            x,
            y + size * 0.72,
            z,
            0,
            Math.PI / 4,
        ),
    );
    const cap = new SphereGeometry(size * 0.45, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2);
    cap.scale(1, 0.5, 1);
    parts.push(placePart(cap, COLORS.snow, x, y + size * 0.9, z));
}

/** The lantern's glowing glass, apart from the rest so it can glow. */
export function createLanternGlass(): BufferGeometry {
    const { x, y, z } = getLanternSpot();
    const { size } = YARD_SITE.lantern;
    return placePart(new BoxGeometry(size * 0.74, size * 0.9, size * 0.74), COLORS.glass, x, y, z);
}

const scratch = { a: new Vector3(), b: new Vector3(), mid: new Vector3() };

/** A thick length of rope sagging between two posts. */
function addRope(parts: BufferGeometry[], from: Point, to: Point): void {
    const { y, radius, sag } = YARD_SITE.rope;
    const { a, b, mid } = scratch;
    a.set(from.x, y, from.z);
    b.set(to.x, y, to.z);
    // A quadratic curve's middle sits halfway to its control point: twice the sag below.
    mid.addVectors(a, b).multiplyScalar(0.5);
    mid.y -= sag * 2;
    const curve = new QuadraticBezierCurve3(a.clone(), mid.clone(), b.clone());
    parts.push(placePart(new TubeGeometry(curve, 10, radius, 5, false), COLORS.rope, 0, 0, 0));
}

/** Soft snowbanks heaped round the outside of the fence. */
function addSnowbanks(parts: BufferGeometry[]): void {
    const spots = aroundFence(0.8, 0.45);
    spots.forEach(({ x, z }, i) => {
        // Uneven heaps: bigger and smaller in a fixed rhythm.
        const size = 0.42 + ((i * 7) % 5) * 0.06;
        const heap = new SphereGeometry(size, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2);
        heap.scale(1.3, 0.42, 1);
        const color = i % 3 === 0 ? COLORS.snowShade : COLORS.snow;
        parts.push(placePart(heap, color, x, 0, z, 0, i * 0.9));
    });
}

/** A-frame legs under each barrier board, along x, at (x, z) turned by `yaw`. */
function addBarrierLegs(parts: BufferGeometry[], x: number, z: number, yaw: number): void {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    for (const end of [-1, 1]) {
        for (const lean of [-1, 1]) {
            const lx = end * (BARRIER.length / 2 - 0.12);
            const lz = lean * 0.16;
            const leg = new BoxGeometry(0.08, 0.84, 0.08).rotateX(-lean * 0.38);
            parts.push(
                placePart(
                    leg,
                    COLORS.barrierLeg,
                    x + lx * cos + lz * sin,
                    0.4,
                    z - lx * sin + lz * cos,
                    0,
                    yaw,
                ),
            );
        }
    }
}

/** The striped board of every barrier. */
export const BARRIER = { length: 1.5, height: 0.3, depth: 0.08, y: 0.72 } as const;

const boardScratch = {
    matrix: new Matrix4(),
    position: new Vector3(),
    quaternion: new Quaternion(),
    euler: new Euler(),
    scale: new Vector3(1, 1, 1),
};

/**
 * The barriers' boards, one mesh drawn with a striped texture (their UVs kept, unlike the
 * flat-coloured parts).
 */
export function createBarrierBoards(): BufferGeometry {
    const { matrix, position, quaternion, euler, scale } = boardScratch;
    const boards = YARD_SITE.barriers.map(({ x, z, yaw }) => {
        const board = new BoxGeometry(BARRIER.length, BARRIER.height, BARRIER.depth);
        quaternion.setFromEuler(euler.set(0, yaw, 0));
        return board.applyMatrix4(matrix.compose(position.set(x, BARRIER.y, z), quaternion, scale));
    });
    const merged = mergeGeometries(boards);
    for (const board of boards) board.dispose();
    if (!merged) throw new Error("Barrier boards could not be merged");
    return merged;
}

/**
 * The sign's two posts and the board behind its painted face (`YARD_SITE.sign`), all leaning
 * back together like an easel, the posts' feet in the ground, snow along its top.
 */
function addSignFrame(parts: BufferGeometry[]): void {
    const { x, z, width, height, y, tilt } = YARD_SITE.sign;
    const cos = Math.cos(tilt);
    const sin = Math.sin(tilt);
    // From the board's (untilted) frame to the plot's.
    const place = (part: BufferGeometry, color: string, lx: number, ly: number, lz: number) =>
        placePart(part, color, x + lx, y + ly * cos - lz * sin, z + ly * sin + lz * cos, tilt);
    const top = height / 2 + 0.08;
    const foot = -y / cos - 0.05;
    for (const side of [-1, 1]) {
        parts.push(
            place(
                new BoxGeometry(0.14, top - foot, 0.1),
                COLORS.signPost,
                side * (width / 2 - 0.25),
                (top + foot) / 2,
                -0.09,
            ),
        );
    }
    parts.push(
        place(new BoxGeometry(width + 0.16, height + 0.16, 0.08), COLORS.signFrame, 0, 0, 0),
    );
    const snow = new BoxGeometry(width + 0.12, 0.09, 0.16);
    parts.push(place(snow, COLORS.snow, 0, height / 2 + 0.12, 0));
}

/** The sign's painted face sits just in front of its board. */
export const SIGN_FACE_OFFSET = 0.045;

/** Stakes at each end of the log pile, holding it up. */
function addPileStakes(parts: BufferGeometry[]): void {
    const { pile, pileStakes } = YARD_SITE;
    for (const side of [-1, 1]) {
        for (const end of [-1, 1]) {
            parts.push(
                placePart(
                    new BoxGeometry(0.1, pileStakes.height, 0.1),
                    COLORS.post,
                    pile.x + side * pileStakes.out,
                    pileStakes.height / 2,
                    pile.z + end * pileStakes.apart,
                    0,
                    0,
                    -side * 0.05,
                ),
            );
        }
    }
}

/**
 * Everything flat-coloured standing on the plot (posts, rope, snowbanks, barrier legs, the
 * lantern's frame, the sign's frame, the pile's stakes): one mesh.
 */
export function createYardSiteGeometry(): BufferGeometry {
    const parts: BufferGeometry[] = [];
    const { posts, lanternPost } = fencePosts();
    posts.forEach((spot, i) => {
        addPost(parts, spot, i === lanternPost ? YARD_SITE.lantern.postExtra : 0);
        const next = posts[i + 1];
        if (next) addRope(parts, spot, next);
    });
    addLanternFrame(parts);
    addSnowbanks(parts);
    for (const { x, z, yaw } of YARD_SITE.barriers) addBarrierLegs(parts, x, z, yaw);
    addSignFrame(parts);
    addPileStakes(parts);
    return mergeParts(parts);
}

/**
 * The flattened earth: the fenced rounded rectangle, a little bigger, under the snowbanks. Its
 * UVs are in metres (a shape's own x/y), for the tiling dirt texture.
 */
export function createYardSiteGround(): BufferGeometry {
    return new ShapeGeometry(outline(0.35), 6).rotateX(-Math.PI / 2);
}
