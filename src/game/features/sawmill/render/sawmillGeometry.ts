import {
    BoxGeometry,
    CircleGeometry,
    ConeGeometry,
    CylinderGeometry,
    ExtrudeGeometry,
    Shape,
    type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { MAP } from "@/game/content/map";
import { mergeParts, placePart } from "@/game/core/render/paintGeometry";

const { halfWidth, halfDepth } = MAP.sawmill;

/** Kenney palette wood tones (as the market stall), steel for the saw and a red motor. */
export const SAWMILL_COLORS = {
    deck: "#9c6b45",
    deckAlt: "#8d603e",
    log: "#8a5a3c",
    logAlt: "#7a4c32",
    logEnd: "#e3b47e",
    roof: "#6e4430",
    roofAlt: "#7a4c32",
    beam: "#5e361f",
    snow: "#ffffff",
    table: "#b77b4f",
    tableLeg: "#7a4c32",
    steel: "#d6dee3",
    steelDark: "#7c8a94",
    motor: "#e0473c",
    sawdust: "#ecc893",
} as const;

/**
 * The sawmill in its local space: its centre at the origin, its open front towards +z (the
 * plates and the camera). A log lean-to fills the back half: log walls on three sides under a
 * snowy board roof that slopes down towards the front but stops short of the saw, so the camera
 * (south, above) always sees it work. The front half is an open deck with the saw bench in the
 * middle, the waiting logs on the left and the sawn planks on the right.
 */
export const SAWMILL_SHAPE = {
    /** Wall logs: radius, and the front end of the side walls (where the roof's front beam is). */
    logRadius: 0.165,
    shedFrontZ: 0.2,
    /** The roof's high back edge and low front edge (heights and z). */
    roof: { backZ: -halfDepth - 0.2, frontZ: 0.45, top: 3.1, low: 2.55, boards: 7, snowShare: 0.5 },
    /** The saw bench: centre z, table size and top, and the blade's radius. */
    bench: { z: 0.75, width: 1.8, depth: 0.72, top: 0.9, bladeRadius: 0.44 },
} as const;

/** The shed, deck and saw bench (everything that never moves), as one geometry. */
export function createSawmillGeometry(): BufferGeometry {
    const parts: BufferGeometry[] = [];
    addDeck(parts);
    addLogWalls(parts);
    addRoof(parts);
    addBench(parts);
    return mergeParts(parts);
}

function addDeck(parts: BufferGeometry[]): void {
    const planks = 7;
    const width = (halfWidth * 2) / planks;
    for (let i = 0; i < planks; i++) {
        const plank = new BoxGeometry(width - 0.03, 0.06, halfDepth * 2);
        const color = i % 2 === 0 ? SAWMILL_COLORS.deck : SAWMILL_COLORS.deckAlt;
        parts.push(placePart(plank, color, -halfWidth + width * (i + 0.5), 0.03, 0));
    }
}

/** Height of the underside of the roof boards above `z`. */
function roofUndersideAt(z: number): number {
    const { backZ, frontZ, top, low } = SAWMILL_SHAPE.roof;
    return top - ((z - backZ) / (frontZ - backZ)) * (top - low) - 0.05;
}

/**
 * Log-cabin walls: logs stacked along the back up to the roof, and along each side from the
 * back to the shed's front, their front ends showing light cut faces to the camera. Above the
 * side logs, a board gable closes the gap under the sloping roof.
 */
function addLogWalls(parts: BufferGeometry[]): void {
    const { logRadius: r, shedFrontZ } = SAWMILL_SHAPE;
    const course = r * 2;
    const backZ = -halfDepth + r;
    const sideX = halfWidth - r;
    const sideLength = shedFrontZ - backZ + course;
    const sideZ = (shedFrontZ + backZ) / 2;
    const backCourses = Math.floor(roofUndersideAt(backZ) / course);
    const sideCourses = Math.floor(roofUndersideAt(shedFrontZ + r) / course);
    for (let i = 0; i < backCourses; i++) {
        const y = r + i * course;
        const color = i % 2 === 0 ? SAWMILL_COLORS.log : SAWMILL_COLORS.logAlt;
        const backLog = new CylinderGeometry(r, r, halfWidth * 2 + 0.25, 8);
        parts.push(placePart(backLog, color, 0, y, backZ, 0, 0, Math.PI / 2));
        if (i >= sideCourses) continue;
        for (const side of [-1, 1]) {
            const sideColor = i % 2 === 0 ? SAWMILL_COLORS.logAlt : SAWMILL_COLORS.log;
            const sideLog = new CylinderGeometry(r, r, sideLength, 8);
            parts.push(placePart(sideLog, sideColor, side * sideX, y, sideZ, Math.PI / 2));
            const end = new CircleGeometry(r * 0.82, 8);
            const endZ = sideZ + sideLength / 2 + 0.005;
            parts.push(placePart(end, SAWMILL_COLORS.logEnd, side * sideX, y, endZ));
        }
    }
    // The gable: a triangle of boards (drawn in the z-y plane) on top of each side wall.
    const wallTop = sideCourses * course;
    const back = backZ - r;
    const front = shedFrontZ + r;
    for (const side of [-1, 1]) {
        const triangle = new Shape();
        triangle.moveTo(back, wallTop);
        triangle.lineTo(front, wallTop);
        triangle.lineTo(back, roofUndersideAt(back));
        triangle.closePath();
        const gable = new ExtrudeGeometry(triangle, { depth: 0.12, bevelEnabled: false });
        const x = side * sideX + 0.06;
        parts.push(placePart(gable, SAWMILL_COLORS.roofAlt, x, 0, 0, 0, -Math.PI / 2));
    }
}

/** Boards sloping from the back wall to past the shed's front, a beam under them and snow. */
function addRoof(parts: BufferGeometry[]): void {
    const { backZ, frontZ, top, low, boards } = SAWMILL_SHAPE.roof;
    const run = frontZ - backZ;
    const angle = Math.atan2(top - low, run);
    const length = Math.hypot(top - low, run);
    const y = (top + low) / 2;
    const z = (backZ + frontZ) / 2;
    const width = (halfWidth * 2 + 0.4) / boards;
    for (let i = 0; i < boards; i++) {
        const board = new BoxGeometry(width - 0.02, 0.08, length);
        const color = i % 2 === 0 ? SAWMILL_COLORS.roof : SAWMILL_COLORS.roofAlt;
        parts.push(placePart(board, color, -halfWidth - 0.2 + width * (i + 0.5), y, z, angle));
    }
    const beam = new BoxGeometry(halfWidth * 2 + 0.3, 0.18, 0.18);
    const beamZ = SAWMILL_SHAPE.shedFrontZ;
    const beamY = low + ((frontZ - beamZ) / run) * (top - low) - 0.14;
    parts.push(placePart(beam, SAWMILL_COLORS.beam, 0, beamY, beamZ));
    // Snow on the upper part of the roof, its lower edge drifted unevenly, so the boards still
    // show at the front.
    const snowLength = length * SAWMILL_SHAPE.roof.snowShare;
    const along = (distance: number, lift: number) => ({
        y: top - Math.sin(angle) * distance + lift,
        z: backZ + Math.cos(angle) * distance,
    });
    const blanket = along(snowLength / 2, 0.1);
    const snow = new RoundedBoxGeometry(halfWidth * 2 + 0.3, 0.16, snowLength, 2, 0.07);
    parts.push(placePart(snow, SAWMILL_COLORS.snow, 0, blanket.y, blanket.z, angle));
    const drifts = [0.35, 0.6, 0.25, 0.5, 0.3, 0.55];
    const driftWidth = (halfWidth * 2 + 0.2) / drifts.length;
    drifts.forEach((reach, i) => {
        const drift = along(snowLength + reach / 2 - 0.1, 0.08);
        const lump = new RoundedBoxGeometry(driftWidth + 0.08, 0.13, reach, 2, 0.06);
        const x = -halfWidth - 0.1 + driftWidth * (i + 0.5);
        parts.push(placePart(lump, SAWMILL_COLORS.snow, x, drift.y, drift.z, angle));
    });
}

/** The bench the saw runs in: a table on four legs, the motor under it and a heap of sawdust. */
function addBench(parts: BufferGeometry[]): void {
    const { z, width, depth, top } = SAWMILL_SHAPE.bench;
    parts.push(
        placePart(new BoxGeometry(width, 0.08, depth), SAWMILL_COLORS.table, 0, top - 0.04, z),
    );
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const leg = new BoxGeometry(0.1, top - 0.08, 0.1);
            const x = sx * (width / 2 - 0.1);
            const legZ = z + sz * (depth / 2 - 0.1);
            parts.push(placePart(leg, SAWMILL_COLORS.tableLeg, x, (top - 0.08) / 2, legZ));
        }
    }
    const rail = new BoxGeometry(width - 0.2, 0.08, 0.06);
    for (const sz of [-1, 1]) {
        const railZ = z + sz * (depth / 2 - 0.1);
        parts.push(placePart(rail.clone(), SAWMILL_COLORS.tableLeg, 0, 0.3, railZ));
    }
    rail.dispose();
    const motor = new RoundedBoxGeometry(0.46, 0.36, 0.4, 2, 0.05);
    parts.push(placePart(motor, SAWMILL_COLORS.motor, 0, 0.5, z - 0.05));
    const housing = new BoxGeometry(0.16, 0.22, 0.34);
    parts.push(placePart(housing, SAWMILL_COLORS.steelDark, 0, top - 0.17, z));
    const sawdust = new ConeGeometry(0.3, 0.16, 7);
    parts.push(placePart(sawdust, SAWMILL_COLORS.sawdust, 0.45, 0.14, z + depth / 2 + 0.2));
    const sawdustSmall = new ConeGeometry(0.16, 0.09, 6);
    parts.push(placePart(sawdustSmall, SAWMILL_COLORS.sawdust, 0.05, 0.1, z + depth / 2 + 0.35));
}

/** The circular saw blade (its teeth and hub), facing +z, centred on the origin. */
export function createSawBladeGeometry(): BufferGeometry {
    const { bladeRadius } = SAWMILL_SHAPE.bench;
    const teeth = 18;
    const shape = new Shape();
    for (let i = 0; i < teeth; i++) {
        const a = (i / teeth) * Math.PI * 2;
        const b = ((i + 0.75) / teeth) * Math.PI * 2;
        const inner = bladeRadius * 0.84;
        if (i === 0) shape.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        else shape.lineTo(Math.cos(a) * inner, Math.sin(a) * inner);
        shape.lineTo(Math.cos(b) * bladeRadius, Math.sin(b) * bladeRadius);
    }
    shape.closePath();
    const blade = new ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false });
    blade.translate(0, 0, -0.015);
    const hub = new CylinderGeometry(0.08, 0.08, 0.07, 10);
    return mergeParts([
        placePart(blade, SAWMILL_COLORS.steel, 0, 0, 0),
        placePart(hub, SAWMILL_COLORS.steelDark, 0, 0, 0, Math.PI / 2),
    ]);
}
