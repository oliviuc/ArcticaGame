import {
    BoxGeometry,
    CircleGeometry,
    ConeGeometry,
    CylinderGeometry,
    DodecahedronGeometry,
    Euler,
    Matrix4,
    Quaternion,
    RingGeometry,
    TorusGeometry,
    Vector3,
    type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MAP } from "@/game/content/map";
import type { Point } from "@/game/core/math/vec2";
import { AXE_MODEL } from "@/game/core/render/characters/axeModel";
import { getLogMesh, LOG_MODEL } from "@/game/core/render/models/logModel";
import type { PropPiece } from "@/game/core/render/models/MergedProps";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";

const { center, restSpots } = MAP.lumberCamp;

/**
 * Where everything stands, in metres from the campfire (the camp's origin). The seats come from
 * the rest spots; everything else keeps off the lumberjacks' ways between them and the yard's
 * exit, so it all stands west of the fire, round the picnic table and the chopping block.
 */
const CAMP_LAYOUT = {
    stumps: [
        { x: -2.17, z: -0.38 },
        { x: -1.62, z: -1.62 },
    ],
    /** Its long side runs north-south. */
    table: { x: -4.3, z: -0.3 },
    choppingBlock: { x: -2.55, z: -3.7 },
    /** A neat stack of split wood, its sawn faces to the camera. */
    woodRick: { x: -3.95, z: -4.3 },
    basket: { x: -1.45, z: -4.35 },
    /** Seats with a plaid blanket over them (indexes into the rest spots). */
    blanketSeats: [0, 2],
} as const;

/** Kenney props round the camp: lanterns at its north corners, a water barrel and a bucket. */
export const CAMP_PROPS: readonly PropPiece[] = [
    { id: "lantern", x: -4.9, z: -4.6 },
    { id: "lantern", x: 1.75, z: -5 },
    { id: "barrel-open", x: -4.6, z: -2.65 },
    { id: "bucket", x: 1.45, z: -1.2, scale: 1.3, rotation: 0.4 },
];

const COLORS = {
    bark: "#7a4a2c",
    barkDark: "#5e3920",
    split: "#e7bd84",
    table: "#b77b4f",
    tableAlt: "#a26a42",
    tableLeg: "#7d4f33",
    stone: ["#8c8f96", "#a3a6ad", "#767980"],
    ash: "#3b302b",
    char: "#2b211c",
    ember: "#ff6a1a",
    emberHot: "#ffb347",
    lanternFrame: "#38383d",
    lanternGlass: "#ffc044",
    basket: "#c89456",
    basketBand: "#9a6b3c",
    basketInside: "#5a3a22",
    chip: "#f0cd96",
    mugs: ["#c8453a", "#efe6d2", "#3f6fa8"],
    coffee: "#4a2e1f",
} as const;

/** A seat log: thicker and longer than a carried one. */
const SEAT_SCALE = new Vector3(1.4, 1.4, MAP.lumberCamp.seatLength / LOG_MODEL.length);
const SEAT_RADIUS = LOG_MODEL.radius * SEAT_SCALE.x;
/**
 * How far a resting lumberjack is lifted: onto their seat log. The `sit` animation sits on
 * the ground with the hips a little behind the character's origin, so each log lies that far
 * behind its rest spot.
 */
export const CAMP_SEAT_LIFT = SEAT_RADIUS * 2 - 0.04;
const HIPS_BEHIND = 0.14;

/** The fire's flames and sparks (animated in `LumberCamp`), above the crossed firewood. */
export const FIRE = {
    flameY: 0.16,
    /**
     * Each tongue of flame: offset from the middle, radius, height, colour and flicker phase. A
     * tall one in the middle, lower ones round it and a yellow heart in front, towards the
     * camera.
     */
    flames: [
        { x: 0, z: 0, radius: 0.27, height: 1.05, color: "#ff7a22", phase: 0 },
        { x: -0.17, z: 0.02, radius: 0.18, height: 0.7, color: "#ff5a1c", phase: 1.7 },
        { x: 0.17, z: -0.04, radius: 0.18, height: 0.76, color: "#ff8f2a", phase: 3.1 },
        { x: 0, z: -0.17, radius: 0.15, height: 0.6, color: "#ffa431", phase: 5.2 },
        { x: 0.02, z: 0.17, radius: 0.14, height: 0.52, color: "#ffd84a", phase: 4.4 },
    ],
    /** Height wobble: amount and speed (rad/s) of two mixed waves. */
    flicker: { amount: 0.18, speedA: 11, speedB: 17 },
    sparks: { count: 14, rise: 2.1, seconds: 1.6, size: 0.07, spread: 0.3, color: "#ffc24a" },
    /** The warm light the fire throws on the cobbles: a soft disc, pulsing with the flames. */
    glow: { radius: 2.8, opacity: 0.55, pulse: 0.12 },
    /** A soft halo round the flames. */
    halo: { y: 0.6, size: 2, opacity: 0.4 },
} as const;

const BLOCK_TOP = 0.52;

/**
 * The axe left stuck in the chopping block: its blade down in the middle of the block's top,
 * its handle leaning up and back (`AXE_MODEL`: grip at the origin, handle along +y, blade
 * along +z). `grip` is where its origin goes, in the block's frame turned by `yaw`.
 */
export const CAMP_AXE = (() => {
    const tilt = Math.PI / 2 + 0.6;
    const scale = 0.6;
    const sink = 0.05;
    const { head } = AXE_MODEL;
    // Where the blade's edge ends up from the grip once tilted: along the handle to the head,
    // then along the blade to its edge.
    const edgeY = head.y * Math.cos(tilt) - head.front * Math.sin(tilt);
    const edgeZ = head.y * Math.sin(tilt) + head.front * Math.cos(tilt);
    return {
        x: CAMP_LAYOUT.choppingBlock.x,
        z: CAMP_LAYOUT.choppingBlock.z,
        yaw: 0.75,
        tilt,
        scale,
        grip: { y: BLOCK_TOP - sink - edgeY * scale, z: -edgeZ * scale },
    };
})();

const scratch = {
    matrix: new Matrix4(),
    quaternion: new Quaternion(),
    euler: new Euler(),
    position: new Vector3(),
};

function seatOffset(spot: Point): { x: number; z: number; yaw: number } {
    const dx = spot.x - center.x;
    const dz = spot.z - center.z;
    const length = Math.hypot(dx, dz) || 1;
    return {
        x: dx + (dx / length) * HIPS_BEHIND,
        z: dz + (dz / length) * HIPS_BEHIND,
        // Logs lie along z; turned across the way to the fire.
        yaw: Math.atan2(-dz, dx),
    };
}

/** A copy of the log model scaled, turned around y and set down at (x, y, z). */
function placedLog(scale: Vector3, x: number, y: number, z: number, yaw: number): BufferGeometry {
    const { matrix, quaternion, euler, position } = scratch;
    quaternion.setFromEuler(euler.set(0, yaw, 0));
    return getLogMesh()
        .geometry.clone()
        .applyMatrix4(matrix.compose(position.set(x, y, z), quaternion, scale));
}

/** A sawn stump, bark round the side and a light top with a ring. */
function addStump(parts: BufferGeometry[], x: number, z: number, radius: number, height: number) {
    parts.push(
        placePart(
            new CylinderGeometry(radius, radius * 1.15, height, 10),
            COLORS.bark,
            x,
            height / 2,
            z,
        ),
    );
    parts.push(
        placePart(
            new CircleGeometry(radius * 0.94, 12),
            LOG_MODEL.colors.end,
            x,
            height + 0.002,
            z,
            -Math.PI / 2,
        ),
    );
    parts.push(
        placePart(
            new RingGeometry(radius * 0.45, radius * 0.55, 12),
            LOG_MODEL.colors.ring,
            x,
            height + 0.004,
            z,
            -Math.PI / 2,
        ),
    );
}

/** A piece of split wood: a triangular stick, along z unless turned. */
function splitPiece(x: number, y: number, z: number, yaw = 0, roll = 0): BufferGeometry {
    const piece = new CylinderGeometry(0.11, 0.11, 0.55, 3);
    return placePart(piece, COLORS.split, x, y, z, Math.PI / 2, yaw, roll);
}

/**
 * Stones in a ring round the ash bed, no more than 0.9 m from the middle: the way from the
 * south-south-west seat to the exit passes 1.2 m from it.
 */
function addFirePit(parts: BufferGeometry[]) {
    const ring = 0.7;
    parts.push(
        placePart(new CircleGeometry(ring - 0.1, 16), COLORS.ash, 0, 0.012, 0, -Math.PI / 2),
    );
    const stones = 10;
    for (let i = 0; i < stones; i++) {
        const angle = (i / stones) * Math.PI * 2;
        const stone = new DodecahedronGeometry(0.17, 0);
        stone.scale(1.25, 0.72, 1);
        const color = COLORS.stone[i % COLORS.stone.length] ?? COLORS.stone[0];
        parts.push(
            placePart(
                stone,
                color,
                Math.cos(angle) * ring,
                0.08,
                Math.sin(angle) * ring,
                0,
                -angle + i * 0.3,
            ),
        );
    }
}

/** The picnic table: three top boards, a bench each side and two A-frames, along z. */
function addTable(parts: BufferGeometry[], x: number, z: number) {
    const length = 1.7;
    for (const [i, dx] of [-0.28, 0, 0.28].entries()) {
        const color = i % 2 === 0 ? COLORS.table : COLORS.tableAlt;
        parts.push(placePart(new BoxGeometry(0.27, 0.06, length), color, x + dx, 0.78, z));
    }
    for (const side of [-1, 1]) {
        parts.push(
            placePart(new BoxGeometry(0.3, 0.06, length), COLORS.table, x + side * 0.74, 0.45, z),
        );
    }
    for (const end of [-0.58, 0.58]) {
        // The crossbar under the benches, and the legs from it up to the top.
        parts.push(placePart(new BoxGeometry(1.75, 0.07, 0.09), COLORS.tableLeg, x, 0.38, z + end));
        for (const side of [-1, 1]) {
            parts.push(
                placePart(
                    new BoxGeometry(0.09, 0.95, 0.09),
                    COLORS.tableLeg,
                    x + side * 0.27,
                    0.37,
                    z + end,
                    0,
                    0,
                    side * 0.42,
                ),
            );
        }
    }
}

/** A tin mug with a handle and coffee in it. */
function addMug(parts: BufferGeometry[], x: number, z: number, color: string, turn: number) {
    const y = 0.81;
    parts.push(placePart(new CylinderGeometry(0.06, 0.055, 0.13, 10), color, x, y + 0.065, z));
    parts.push(
        placePart(new CircleGeometry(0.05, 10), COLORS.coffee, x, y + 0.122, z, -Math.PI / 2),
    );
    const handle = new TorusGeometry(0.035, 0.012, 4, 8);
    parts.push(
        placePart(
            handle,
            color,
            x + Math.cos(turn) * 0.065,
            y + 0.065,
            z - Math.sin(turn) * 0.065,
            0,
            turn,
        ),
    );
}

/** A lantern on the table: dark base and roof, its glass in the glow mesh. */
function addTableLantern(parts: BufferGeometry[], glow: BufferGeometry[], x: number, z: number) {
    const y = 0.81;
    parts.push(placePart(new BoxGeometry(0.18, 0.04, 0.18), COLORS.lanternFrame, x, y + 0.02, z));
    glow.push(placePart(new BoxGeometry(0.13, 0.18, 0.13), COLORS.lanternGlass, x, y + 0.13, z));
    parts.push(
        placePart(
            new ConeGeometry(0.14, 0.1, 4),
            COLORS.lanternFrame,
            x,
            y + 0.27,
            z,
            0,
            Math.PI / 4,
        ),
    );
    parts.push(
        placePart(new TorusGeometry(0.05, 0.012, 4, 10), COLORS.lanternFrame, x, y + 0.36, z),
    );
}

/** The chopping block, wood chips round it and a few split pieces lying where they fell. */
function addChoppingBlock(parts: BufferGeometry[]) {
    const { x, z } = CAMP_LAYOUT.choppingBlock;
    addStump(parts, x, z, 0.36, BLOCK_TOP);
    parts.push(splitPiece(x + 0.62, 0.09, z + 0.28, 0.9, 0.3));
    parts.push(splitPiece(x - 0.55, 0.09, z + 0.45, -0.5, 1.1));
    for (let i = 0; i < 7; i++) {
        const angle = i * 2.3;
        const r = 0.5 + (i % 3) * 0.12;
        const chip = new BoxGeometry(0.09, 0.02, 0.05);
        parts.push(
            placePart(
                chip,
                COLORS.chip,
                x + Math.cos(angle) * r,
                0.012,
                z + Math.sin(angle) * r,
                0,
                angle,
            ),
        );
    }
}

/** A neat rick of split wood, three layers on two bearers. */
function addWoodRick(parts: BufferGeometry[]) {
    const { x, z } = CAMP_LAYOUT.woodRick;
    for (const dz of [-0.18, 0.18]) {
        parts.push(placePart(new BoxGeometry(1.25, 0.08, 0.1), COLORS.barkDark, x, 0.04, z + dz));
    }
    const layers = [5, 4, 3];
    layers.forEach((count, layer) => {
        for (let i = 0; i < count; i++) {
            const px = x + (i - (count - 1) / 2) * 0.22;
            const flip = (i + layer) % 2 === 0 ? 0 : Math.PI;
            parts.push(splitPiece(px, 0.17 + layer * 0.17, z, 0, flip));
        }
    });
}

/** A woven basket heaped with kindling. */
function addBasket(parts: BufferGeometry[]) {
    const { x, z } = CAMP_LAYOUT.basket;
    const height = 0.38;
    parts.push(
        placePart(new CylinderGeometry(0.3, 0.24, height, 12), COLORS.basket, x, height / 2, z),
    );
    for (const y of [0.1, 0.22]) {
        parts.push(
            placePart(
                new TorusGeometry(0.28 - y * 0.12, 0.018, 4, 14),
                COLORS.basketBand,
                x,
                y,
                z,
                Math.PI / 2,
            ),
        );
    }
    parts.push(
        placePart(
            new TorusGeometry(0.3, 0.035, 5, 16),
            COLORS.basketBand,
            x,
            height,
            z,
            Math.PI / 2,
        ),
    );
    parts.push(
        placePart(
            new CircleGeometry(0.27, 12),
            COLORS.basketInside,
            x,
            height + 0.003,
            z,
            -Math.PI / 2,
        ),
    );
    parts.push(splitPiece(x - 0.06, height + 0.08, z, 0.3, 0.2));
    parts.push(splitPiece(x + 0.09, height + 0.12, z - 0.04, -0.4, 1.5));
    parts.push(splitPiece(x, height + 0.17, z + 0.06, 1.2, 0.8));
}

/** Two layers of firewood crossed in the pit, with glowing coals between them. */
function addFirewood(logs: BufferGeometry[], glow: BufferGeometry[]) {
    const scale = new Vector3(0.4, 0.4, 0.55);
    const r = LOG_MODEL.radius * scale.x;
    for (const side of [-1, 1]) {
        logs.push(placedLog(scale, side * 0.2, 0, 0, 0.1 * side));
        logs.push(placedLog(scale, 0, r * 1.7, side * 0.2, Math.PI / 2 + 0.1 * side));
    }
    for (let i = 0; i < 7; i++) {
        const angle = i * 2.1;
        const coal = new DodecahedronGeometry(0.055 + (i % 2) * 0.02, 0);
        const color = i % 3 === 0 ? COLORS.emberHot : COLORS.ember;
        glow.push(placePart(coal, color, Math.cos(angle) * 0.3, 0.04, Math.sin(angle) * 0.3));
    }
}

/** Seat logs, crossed firewood and the stumps' logs: the parts drawn smooth. */
function createLogs(glow: BufferGeometry[]): BufferGeometry {
    const logs: BufferGeometry[] = [];
    for (const spot of restSpots) {
        const seat = seatOffset(spot);
        logs.push(placedLog(SEAT_SCALE, seat.x, 0, seat.z, seat.yaw));
    }
    addFirewood(logs, glow);
    return mergeParts(logs);
}

/**
 * A plaid blanket thrown over each of the blanket seats: a curved sheet over the top of the
 * log, hanging down both sides (textured, so kept apart from the flat-coloured parts).
 */
function createBlankets(): BufferGeometry {
    const sheets: BufferGeometry[] = [];
    const { matrix, quaternion, euler, position } = scratch;
    const span = Math.PI * 1.3;
    for (const index of CAMP_LAYOUT.blanketSeats) {
        const spot = restSpots[index];
        if (!spot) continue;
        const seat = seatOffset(spot);
        const sheet = new CylinderGeometry(
            SEAT_RADIUS + 0.025,
            SEAT_RADIUS + 0.025,
            0.95,
            14,
            1,
            true,
            Math.PI / 2 - span / 2,
            span,
        );
        // Its axis along z (the log's), the middle of the arc on top, then turned like the seat.
        sheet.rotateX(Math.PI / 2);
        sheet.rotateZ(Math.PI / 2);
        quaternion.setFromEuler(euler.set(0, seat.yaw, 0));
        sheet.applyMatrix4(
            matrix.compose(
                position.set(seat.x, SEAT_RADIUS, seat.z),
                quaternion,
                new Vector3(1, 1, 1),
            ),
        );
        sheets.push(sheet.toNonIndexed());
        sheet.dispose();
    }
    const merged = mergeGeometries(sheets);
    for (const sheet of sheets) sheet.dispose();
    if (!merged) throw new Error("Blankets could not be merged");
    return merged;
}

interface CampGeometry {
    /** Stones, stumps, the table, block, rick and basket: flat-shaded, vertex-coloured. */
    readonly props: BufferGeometry;
    /** Seat logs and firewood: smooth, vertex-coloured. */
    readonly logs: BufferGeometry;
    /** Coals and the table lantern's glass: unlit. */
    readonly glow: BufferGeometry;
    /** The plaid blankets: textured. */
    readonly blankets: BufferGeometry;
}

/** Everything of the camp that stands still, built once. */
export function createCampGeometry(): CampGeometry {
    const props: BufferGeometry[] = [];
    const glow: BufferGeometry[] = [];
    addFirePit(props);
    for (const stump of CAMP_LAYOUT.stumps) addStump(props, stump.x, stump.z, 0.27, 0.44);
    const { table } = CAMP_LAYOUT;
    addTable(props, table.x, table.z);
    addTableLantern(props, glow, table.x - 0.05, table.z - 0.5);
    COLORS.mugs.forEach((color, i) => {
        addMug(props, table.x + (i - 1) * 0.2, table.z + 0.25 + (i % 2) * 0.18, color, i * 1.4);
    });
    addChoppingBlock(props);
    addWoodRick(props);
    addBasket(props);
    const logs = createLogs(glow);
    return {
        props: mergeParts(props),
        logs,
        glow: mergeParts(glow),
        blankets: createBlankets(),
    };
}
