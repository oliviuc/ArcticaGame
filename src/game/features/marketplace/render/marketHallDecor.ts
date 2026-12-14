import {
    BoxGeometry,
    ConeGeometry,
    CylinderGeometry,
    OctahedronGeometry,
    PlaneGeometry,
    SphereGeometry,
    type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { BOOTHS } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";
import { HALL, HALL_COLORS as C } from "./marketHallStyle";
import {
    createParts,
    hallX,
    mergeHall,
    type Hall,
    type HallMeshes,
    type Parts,
} from "./marketHallParts";

/**
 * What stands round the market hall (lamp posts, planters, the porch and its ice sculpture) and,
 * at the gold level, on it: the clock tower and its weather vane.
 */

/** A lantern on an iron post: glowing glass in an iron frame, under a little pointed cap. */
function addLampPost(parts: Parts, x: number, z: number): void {
    const { height } = HALL.lamp;
    const size = 0.22;
    const glass = 0.3;
    const y = height + glass / 2;
    const top = y + glass / 2;
    const plate = () => new BoxGeometry(size + 0.08, 0.05, size + 0.08);
    parts.wood.push(
        placePart(new CylinderGeometry(0.16, 0.2, 0.14, 8), C.iron, x, 0.07, z),
        placePart(new CylinderGeometry(0.045, 0.055, height, 6), C.iron, x, height / 2, z),
        placePart(plate(), C.iron, x, height + 0.01, z),
        placePart(plate(), C.iron, x, top, z),
        placePart(new ConeGeometry(0.18, 0.18, 4), C.iron, x, top + 0.11, z, 0, Math.PI / 4),
        placePart(new ConeGeometry(0.1, 0.08, 4), C.snow, x, top + 0.17, z, 0, Math.PI / 4),
    );
    for (const [cx, cz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
    ] as const) {
        const bar = new BoxGeometry(0.03, glass, 0.03);
        parts.wood.push(placePart(bar, C.iron, x + (cx * size) / 2, y, z + (cz * size) / 2));
    }
    parts.glow.push(placePart(new BoxGeometry(size, glass, size), C.glass, x, y, z));
}

/** A planter with a little snowy pine; a gold star on top at the gold level. */
function addPlanter(parts: Parts, hall: Hall, x: number, z: number): void {
    parts.wood.push(
        placePart(new BoxGeometry(0.62, 0.42, 0.62), C.planter, x, 0.21, z),
        placePart(new BoxGeometry(0.7, 0.06, 0.7), C.trim, x, 0.44, z),
    );
    for (const [y, radius, height, color] of [
        [0.78, 0.34, 0.6, C.pine],
        [1.05, 0.26, 0.48, C.pineDark],
        [1.28, 0.16, 0.34, C.pine],
    ] as const) {
        const snow = new ConeGeometry(radius * 0.55, height * 0.4, 7);
        parts.wood.push(
            placePart(new ConeGeometry(radius, height, 7), color, x, y, z),
            placePart(snow, C.snow, x, y + height * 0.32, z),
        );
    }
    if (hall.style.gold) {
        parts.gold.push(placePart(new OctahedronGeometry(0.1, 0), C.gold, x, 1.52, z));
    }
}

/** A barrel with iron hoops and snow on top. */
function addBarrel(parts: Parts, x: number, z: number): void {
    for (const [y, bottom, top] of [
        [0.24, 0.36, 0.44],
        [0.72, 0.44, 0.38],
    ] as const) {
        parts.wood.push(placePart(new CylinderGeometry(top, bottom, 0.48, 10), C.barrel, x, y, z));
    }
    for (const [y, radius] of [
        [0.14, 0.39],
        [0.48, 0.45],
        [0.82, 0.41],
    ] as const) {
        parts.wood.push(placePart(new CylinderGeometry(radius, radius, 0.06, 10), C.hoop, x, y, z));
    }
    const snow = new SphereGeometry(0.37, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2);
    snow.scale(1, 0.4, 1);
    parts.wood.push(placePart(snow, C.snow, x, 0.95, z));
}

/** Crates stacked two and one, snow on the top one. */
function addCrates(parts: Parts, x: number, z: number): void {
    for (const [dx, y, turn] of [
        [-0.33, 0.28, 0.1],
        [0.33, 0.28, -0.08],
        [0, 0.84, 0.25],
    ] as const) {
        parts.wood.push(
            placePart(new BoxGeometry(0.56, 0.56, 0.56), C.crate, x + dx, y, z, 0, turn),
            placePart(new BoxGeometry(0.6, 0.08, 0.6), C.trim, x + dx, y + 0.18, z, 0, turn),
        );
    }
    const snow = new RoundedBoxGeometry(0.5, 0.08, 0.5, 2, 0.035);
    parts.wood.push(placePart(snow, C.snow, x, 1.15, z, 0, 0.25));
}

/** A fish of clear ice leaping out of a snowy stone plinth, glowing crystals round its foot. */
function addSculpture(parts: Parts, x: number, z: number): void {
    parts.wood.push(
        placePart(new BoxGeometry(0.9, 0.55, 0.9), C.stone, x, 0.275, z),
        placePart(new RoundedBoxGeometry(0.98, 0.1, 0.98, 2, 0.04), C.snow, x, 0.58, z),
    );
    const body = new SphereGeometry(0.42, 12, 8);
    body.scale(1.6, 0.8, 0.55);
    const tail = new ConeGeometry(0.3, 0.5, 4);
    tail.scale(1, 1, 0.3);
    const fin = new ConeGeometry(0.15, 0.36, 4);
    fin.scale(1, 1, 0.25);
    const leap = 0.55;
    const splash = new CylinderGeometry(0.07, 0.14, 0.55, 6);
    parts.wood.push(
        placePart(body, C.sculpture, x, 1.35, z, 0, 0, leap),
        placePart(tail, C.sculptureDeep, x - 0.76, 0.95, z, 0, 0, leap + Math.PI / 2),
        placePart(fin, C.sculptureDeep, x + 0.05, 1.74, z, 0, 0, leap - 0.4),
        placePart(splash, C.ice, x - 0.24, 0.85, z, 0, 0, 0.3),
    );
    for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const crystal = new OctahedronGeometry(0.07, 0);
        crystal.scale(0.7, 1.6, 0.7);
        const cx = x + Math.cos(angle) * 0.38;
        const cz = z + Math.sin(angle) * 0.38;
        parts.glow.push(placePart(crystal, C.ice, cx, 0.75, cz));
    }
}

/** The camera looks down this steeply (cameraView.ts), so halos lean back by as much. */
const HALO_TILT = -(55 * Math.PI) / 180;

/** A soft round glow, `size` across, facing the camera. */
function halo(size: number, x: number, y: number, z: number): BufferGeometry {
    const plane = new PlaneGeometry(size, size);
    plane.rotateX(HALO_TILT);
    return plane.translate(x, y, z);
}

/** What stands round the hall: lamp posts, planters, and the porch east of the counters. */
export function createDecor(hall: Hall, halos: BufferGeometry[]): HallMeshes {
    const parts = createParts();
    const { style, half } = hall;
    if (style.lanterns) {
        for (const side of [-1, 1]) {
            const x = side * (half - HALL.lamp.inset);
            addLampPost(parts, x, HALL.lamp.z);
            halos.push(halo(1.3, x, HALL.lamp.height + 0.15, HALL.lamp.z + 0.2));
        }
    }
    if (style.planters) {
        addPlanter(parts, hall, -half - 0.55, -0.2);
        addPlanter(parts, hall, half + 0.55, -0.2);
    }
    if (style.porch) {
        // East of the second counter, at the front of the deck: barrels, crates, the sculpture.
        const counterEnd = BOOTHS.booth_2.position.x + HALL.counter.width / 2 - MAP.market.westX;
        const from = hallX(hall, counterEnd) + 0.6;
        const to = half - 0.5;
        addBarrel(parts, to - 0.4, -0.1);
        addCrates(parts, to - 1.5, 0);
        if (style.sculpture) addSculpture(parts, (from + to - 2.1) / 2, 0.05);
        else {
            addBarrel(parts, from + 0.4, 0.05);
        }
    }
    return mergeHall(parts);
}

/** The clock tower, about its foot: lit clock face, gold trim, snowy spire. */
export function createTower(): HallMeshes {
    const parts = createParts();
    const body = 1;
    const height = 2.1;
    const front = body / 2;
    parts.wood.push(placePart(new BoxGeometry(body, height, body), C.wall, 0, height / 2, 0));
    for (const [cx, cz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
    ] as const) {
        const post = new BoxGeometry(0.14, height + 0.05, 0.14);
        parts.wood.push(placePart(post, C.beam, (cx * body) / 2, height / 2, (cz * body) / 2));
    }
    const cornice = new BoxGeometry(body + 0.14, 0.16, body + 0.14);
    parts.wood.push(placePart(cornice, C.beam, 0, height, 0));
    const band = new BoxGeometry(body + 0.16, 0.05, body + 0.16);
    const ring = new CylinderGeometry(0.4, 0.4, 0.06, 20);
    parts.gold.push(
        placePart(band, C.gold, 0, height - 0.12, 0),
        placePart(ring, C.gold, 0, 1.3, front + 0.03, Math.PI / 2),
    );
    const face = new CylinderGeometry(0.34, 0.34, 0.02, 20);
    parts.glow.push(placePart(face, C.clockFace, 0, 1.3, front + 0.07, Math.PI / 2));
    parts.wood.push(
        placePart(new BoxGeometry(0.045, 0.28, 0.02), C.iron, 0, 1.42, front + 0.09),
        placePart(new BoxGeometry(0.2, 0.045, 0.02), C.iron, 0.07, 1.35, front + 0.09, 0, 0, 0.45),
    );
    for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2;
        const dot = new SphereGeometry(0.035, 6, 4);
        const dx = Math.sin(angle) * 0.28;
        const dy = 1.3 + Math.cos(angle) * 0.28;
        parts.gold.push(placePart(dot, C.gold, dx, dy, front + 0.09));
    }
    const roof = new ConeGeometry(0.92, 1.4, 4);
    const cap = new ConeGeometry(0.5, 0.75, 4);
    parts.wood.push(
        placePart(roof, C.roof, 0, height + 0.78, 0, 0, Math.PI / 4),
        placePart(cap, C.snow, 0, height + 1.12, 0, 0, Math.PI / 4),
    );
    parts.gold.push(
        placePart(new SphereGeometry(0.1, 10, 8), C.gold, 0, height + 1.55, 0),
        placePart(new CylinderGeometry(0.025, 0.025, 0.55, 6), C.gold, 0, height + 1.85, 0),
    );
    return mergeHall(parts);
}

/** How far above the tower's foot its weather vane turns. */
export const VANE_HEIGHT = 4.2;

/** The weather vane: a golden fish, about its spindle. */
export function createVane(): BufferGeometry {
    const body = new SphereGeometry(0.22, 10, 6);
    body.scale(1.6, 0.7, 0.25);
    const tail = new ConeGeometry(0.15, 0.28, 3);
    tail.scale(1, 1, 0.3);
    return mergeParts([
        placePart(body, C.gold, 0.05, 0, 0),
        placePart(tail, C.gold, -0.4, 0, 0, 0, 0, Math.PI / 2),
        placePart(new ConeGeometry(0.05, 0.16, 6), C.gold, 0.45, 0, 0, 0, 0, -Math.PI / 2),
    ]);
}
