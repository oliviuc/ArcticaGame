import {
    BoxGeometry,
    ConeGeometry,
    CylinderGeometry,
    Euler,
    Matrix4,
    Quaternion,
    Vector3,
    type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { paintGeometry } from "@/game/core/render/models/paintGeometry";
import type { MapLevel } from "@/game/content/mapLevels";
import {
    FENCE,
    FENCE_LAYOUTS,
    type FenceGate,
    type FenceLayout,
    type FencePost,
    type FenceRail,
} from "./fenceLayout";

/** Kenney palette colours, so the fence sits with the cabin and docks. */
export const FENCE_COLORS = {
    stake: "#b06041",
    stakeAlt: "#a35c41",
    tip: "#f2bf99",
    rail: "#905741",
    lanternFrame: "#38383d",
    lanternLight: "#ffc044",
    snow: "#ffffff",
    banner: "#6794d9",
    bannerTrim: "#ffc044",
} as const;

/** How far the open gate doors swing past square to the fence, outwards. */
const DOOR_SWING = 0.2;
const DOOR_PLANKS = 5;
/** Banners hang on the outside of the fence, this far beside each gate post. */
const BANNER_GAP = 1.3;

const scratch = {
    matrix: new Matrix4(),
    position: new Vector3(),
    quaternion: new Quaternion(),
    euler: new Euler(),
    scale: new Vector3(1, 1, 1),
};

function setTransform(x: number, y: number, z: number, rotY: number, rotZ = 0): Matrix4 {
    const { matrix, position, quaternion, euler, scale } = scratch;
    quaternion.setFromEuler(euler.set(0, rotY, rotZ));
    return matrix.compose(position.set(x, y, z), quaternion, scale);
}

/** Moves a part into place and paints it. */
function place(
    part: BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    rotY = 0,
    rotZ = 0,
): BufferGeometry {
    return paintGeometry(part.applyMatrix4(setTransform(x, y, z, rotY, rotZ)), color);
}

/** Rotation around Y that turns local +x along a direction on the ground. */
function headingOf(dx: number, dz: number): number {
    return Math.atan2(-dz, dx);
}

function addStakes(wood: BufferGeometry[], layout: FenceLayout): void {
    const { radius, tip } = FENCE.stake;
    layout.stakes.forEach((stake, i) => {
        const body = new CylinderGeometry(radius, radius, stake.height, 6, 1, true);
        const color = i % 3 === 0 ? FENCE_COLORS.stakeAlt : FENCE_COLORS.stake;
        wood.push(place(body, color, stake.x, stake.height / 2, stake.z, stake.turn));
        const point = new ConeGeometry(radius, tip, 6, 1, true);
        wood.push(
            place(point, FENCE_COLORS.tip, stake.x, stake.height + tip / 2, stake.z, stake.turn),
        );
    });
}

/** Two rails along each straight piece, a little longer so the joints on curves close up. */
function addRails(wood: BufferGeometry[], rail: FenceRail): void {
    const { heights, size } = FENCE.rail;
    const dx = rail.to.x - rail.from.x;
    const dz = rail.to.z - rail.from.z;
    const length = Math.hypot(dx, dz) + size;
    const x = (rail.from.x + rail.to.x) / 2;
    const z = (rail.from.z + rail.to.z) / 2;
    for (const y of heights) {
        const box = new BoxGeometry(length, size, size);
        wood.push(place(box, FENCE_COLORS.rail, x, y, z, headingOf(dx, dz)));
    }
}

/**
 * A log post with a lantern on top: dark base, glowing box, roof with snow on it. The lantern
 * is sized in post radii, so the gate's thicker posts carry bigger ones.
 */
function addPost(wood: BufferGeometry[], glow: BufferGeometry[], post: FencePost): void {
    const { x, z, radius: r, height } = post;
    const body = new CylinderGeometry(r * 0.95, r, height, 7, 1, true);
    wood.push(place(body, FENCE_COLORS.rail, x, height / 2, z));
    const base = new BoxGeometry(r * 2, r * 0.3, r * 2);
    wood.push(place(base, FENCE_COLORS.lanternFrame, x, height + r * 0.15, z));
    // Tall glass under a small roof, so the light shows from the steep camera.
    const light = new BoxGeometry(r * 1.4, r * 1.9, r * 1.4);
    glow.push(light.applyMatrix4(setTransform(x, height + r * 1.25, z, 0)));
    const roofY = height + r * 2.2;
    const roof = new ConeGeometry(r * 1.35, r * 0.8, 4, 1);
    wood.push(place(roof, FENCE_COLORS.lanternFrame, x, roofY + r * 0.4, z, Math.PI / 4));
    // A smaller pyramid of the same slope over the roof's tip.
    const snow = new ConeGeometry(r * 0.8, r * 0.47, 4, 1);
    wood.push(place(snow, FENCE_COLORS.snow, x, roofY + r * 0.6, z, Math.PI / 4));
}

/**
 * A gate: a log across the top of its two posts and two plank doors swung wide open outwards,
 * with a banner on the outside of the fence each side.
 */
function addGate(wood: BufferGeometry[], gate: FenceGate): void {
    const { from, to } = gate;
    const width = Math.hypot(to.x - from.x, to.z - from.z);
    // Along the gate and out of the settlement, square to it (the south gate: west to east).
    const alongX = (to.x - from.x) / width;
    const alongZ = (to.z - from.z) / width;
    const outX = -alongZ;
    const outZ = alongX;
    const turn = headingOf(alongX, alongZ);
    const { radius: postRadius, height: postHeight } = FENCE.gatePost;
    const midX = (from.x + to.x) / 2;
    const midZ = (from.z + to.z) / 2;
    const span = width + postRadius * 3;
    const beamY = postHeight - 0.3;
    const beam = new CylinderGeometry(0.18, 0.18, span, 7, 1);
    wood.push(place(beam, FENCE_COLORS.rail, midX, beamY, midZ, turn, Math.PI / 2));
    const beamSnow = new BoxGeometry(span, 0.06, 0.26);
    wood.push(place(beamSnow, FENCE_COLORS.snow, midX, beamY + 0.18, midZ, turn));

    const doorWidth = width / 2 - postRadius - 0.05;
    for (const side of [-1, 1] as const) {
        const post = side < 0 ? from : to;
        const hingeX = post.x - side * alongX * postRadius;
        const hingeZ = post.z - side * alongZ * postRadius;
        // Opened outwards and a little past square, away from the road.
        const swingX = outX * Math.cos(DOOR_SWING) + side * alongX * Math.sin(DOOR_SWING);
        const swingZ = outZ * Math.cos(DOOR_SWING) + side * alongZ * Math.sin(DOOR_SWING);
        const doorTurn = headingOf(swingX, swingZ);
        const plank = doorWidth / DOOR_PLANKS;
        for (let i = 0; i < DOOR_PLANKS; i++) {
            const along = plank * (i + 0.5);
            const height = 1.55 - (i % 2) * 0.08;
            const part = new BoxGeometry(plank * 0.92, height, 0.1).translate(along, height / 2, 0);
            wood.push(place(part, FENCE_COLORS.stake, hingeX, 0, hingeZ, doorTurn));
        }
        for (const y of [0.35, 1.1]) {
            const brace = new BoxGeometry(doorWidth, 0.13, 0.06).translate(doorWidth / 2, y, 0.08);
            wood.push(place(brace, FENCE_COLORS.rail, hingeX, 0, hingeZ, doorTurn));
        }

        // On the outside of the fence, facing the camera.
        const out = FENCE.stake.radius + 0.03;
        const bannerX = post.x + side * alongX * BANNER_GAP + outX * out;
        const bannerZ = post.z + side * alongZ * BANNER_GAP + outZ * out;
        const cloth = new BoxGeometry(0.75, 1, 0.04);
        wood.push(place(cloth, FENCE_COLORS.banner, bannerX, 0.85, bannerZ, turn));
        const trim = new BoxGeometry(0.9, 0.07, 0.07);
        wood.push(place(trim, FENCE_COLORS.bannerTrim, bannerX, 1.36, bannerZ, turn));
        // A diamond in the middle.
        const emblem = new BoxGeometry(0.26, 0.26, 0.02);
        const front = 0.03;
        wood.push(
            place(
                emblem,
                FENCE_COLORS.snow,
                bannerX + outX * front,
                0.9,
                bannerZ + outZ * front,
                turn,
                Math.PI / 4,
            ),
        );
    }
}

function merge(parts: BufferGeometry[]): BufferGeometry {
    const merged = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    if (!merged) throw new Error("fence parts have mismatched attributes");
    return merged;
}

export interface FenceGeometry {
    /** Everything solid, coloured per vertex. */
    readonly wood: BufferGeometry;
    /** The lanterns' lit glass, drawn unlit so it glows. */
    readonly glow: BufferGeometry;
}

/** The whole fence at `level` as two merged meshes (two draw calls, plus the wood's shadow). */
export function buildFenceGeometry(level: MapLevel): FenceGeometry {
    const layout = FENCE_LAYOUTS[level];
    const wood: BufferGeometry[] = [];
    const glow: BufferGeometry[] = [];
    addStakes(wood, layout);
    for (const rail of layout.rails) addRails(wood, rail);
    for (const post of layout.posts) addPost(wood, glow, post);
    for (const gate of layout.gates) addGate(wood, gate);
    return { wood: merge(wood), glow: merge(glow) };
}
