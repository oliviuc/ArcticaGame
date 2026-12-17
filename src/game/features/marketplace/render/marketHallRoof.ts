import {
    BoxGeometry,
    CircleGeometry,
    ConeGeometry,
    CylinderGeometry,
    ExtrudeGeometry,
    Shape,
    SphereGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { placePart } from "@/game/core/render/models/paintGeometry";
import { FESTIVE_COLORS, HALL, HALL_COLORS as C } from "./marketHallStyle";
import { slopeShape, slopeY, trimmed, type Hall, type Parts, type Slope } from "./marketHallParts";

/**
 * The market hall's roof: the striped canvas over its front, the snowy gable roof over the hall
 * or its upstairs, and what hangs off and stands on it (festoon lights, bunting, pennants).
 */

/** A slope's boards under a thick coat of snow. */
function addSnowySlope(parts: Parts, hall: Hall, slope: Slope): void {
    const { angle, length, ny, nz, y, z } = slopeShape(slope);
    const boards = new BoxGeometry(hall.width + 0.5, 0.12, length + 0.06);
    const snow = new RoundedBoxGeometry(hall.width + 0.42, 0.18, length - 0.04, 2, 0.08);
    parts.wood.push(
        placePart(boards, C.roof, 0, y, z, angle),
        placePart(snow, C.snow, 0, y + ny * 0.14, z + nz * 0.14, angle),
    );
}

/** A painted board along a slope's eave, snow heaped over it and icicles hanging off it. */
function addEave(parts: Parts, hall: Hall, slope: Slope): void {
    const span = hall.width + 0.52;
    const y = slope.baseY;
    const z = slope.eaveZ + 0.03;
    parts.wood.push(placePart(new BoxGeometry(span, 0.22, 0.08), C.fascia, 0, y - 0.08, z));
    const trim = trimmed(parts, hall.style, C.trim);
    trim.list.push(placePart(new BoxGeometry(span, 0.05, 0.09), trim.color, 0, y - 0.17, z + 0.01));
    const lumps = Math.max(2, Math.round(hall.width / 1.4));
    for (let i = 0; i < lumps; i++) {
        const lump = new SphereGeometry(0.32, 8, 5);
        lump.scale(1.5, 0.45, 0.6);
        const x = -hall.width / 2 + (hall.width / lumps) * (i + 0.5);
        parts.wood.push(placePart(lump, C.snow, x, y + 0.12, z + 0.02));
    }
    const icicles = Math.round(span / 0.38);
    for (let i = 0; i < icicles; i++) {
        const length = 0.16 + ((i * 7) % 5) * 0.06;
        const icicle = new ConeGeometry(0.05, length, 5);
        const x = -span / 2 + (span / icicles) * (i + 0.5);
        parts.wood.push(placePart(icicle, C.iceChunk, x, y - 0.19 - length / 2, z, Math.PI));
    }
}

/**
 * The striped canvas: boards, the canvas over them and its scalloped edge hanging below the
 * eave, with a rod along it (gold at the gold level).
 */
function addCanvas(parts: Parts, hall: Hall): void {
    const { stripes } = hall.style;
    const slope = hall.canvas;
    const { angle, length, ny, nz, y, z } = slopeShape(slope);
    const span = hall.width + 0.5;
    parts.wood.push(placePart(new BoxGeometry(span, 0.12, length + 0.06), C.roof, 0, y, z, angle));
    const count = Math.max(2, Math.round(span / HALL.canvas.stripe / 2) * 2);
    const stripe = span / count;
    const { valance } = HALL.canvas;
    const edgeZ = slope.eaveZ + 0.06;
    const height = slope.baseY;
    const [even, odd] = stripes;
    for (let i = 0; i < count; i++) {
        const x = -span / 2 + stripe * (i + 0.5);
        const color = i % 2 === 0 ? even : odd;
        const canvas = new BoxGeometry(stripe, 0.04, length + 0.1);
        const flap = new BoxGeometry(stripe, valance, 0.04);
        const scallop = new CircleGeometry(stripe / 2, 8, Math.PI, Math.PI);
        parts.wood.push(
            placePart(canvas, color, x, y + ny * 0.08, z + nz * 0.08, angle),
            placePart(flap, color, x, height - valance / 2, edgeZ),
            placePart(scallop, color, x, height - valance, edgeZ + 0.021),
        );
    }
    const rod = trimmed(parts, hall.style, C.trim);
    const bar = new BoxGeometry(span, 0.06, 0.08);
    rod.list.push(placePart(bar, rod.color, 0, height + 0.02, edgeZ));
}

/** Snow heaped along the ridge, drifting a little way down the front slope. */
function addRidgeSnow(parts: Parts, hall: Hall): void {
    const { front } = hall.roof;
    const { angle } = slopeShape(front);
    const ridge = new RoundedBoxGeometry(hall.width + 0.5, 0.26, 0.5, 2, 0.11);
    parts.wood.push(placePart(ridge, C.snow, 0, hall.ridgeY + 0.1, front.topZ));
    const drifts = Math.max(2, Math.round(hall.width / 1.3));
    for (let i = 0; i < drifts; i++) {
        const drift = new SphereGeometry(0.3, 8, 5);
        drift.scale(1.4, 0.4, 0.7);
        const x = -hall.width / 2 + (hall.width / drifts) * (i + 0.5);
        const down = 0.25 + (i % 2) * 0.1;
        const along = front.topZ + down * Math.cos(angle);
        const at = hall.ridgeY - down * Math.sin(angle) + 0.1;
        parts.wood.push(placePart(drift, C.snow, x, at, along, angle));
    }
}

/** End walls cut to the roof's outline (`outline`: z, y points), at both ends of the hall. */
function addGables(parts: Parts, hall: Hall, outline: readonly (readonly [number, number])[]) {
    const shape = new Shape();
    outline.forEach(([z, y], i) => (i === 0 ? shape.moveTo(z, y) : shape.lineTo(z, y)));
    shape.closePath();
    for (const side of [-1, 1]) {
        // The shape's x runs along the hall's z; turned a quarter about y, it stands at the end.
        const gable = new ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false });
        const x = side * hall.half + 0.1;
        parts.wood.push(placePart(gable, C.wallAlt, x, 0, 0, 0, -Math.PI / 2));
    }
}

/**
 * The roof: the striped canvas, and the gable roof over the hall (whose front slope the canvas
 * is) or, from level 3, over the upstairs behind it, snowy both sides, with end walls cut to fit.
 */
export function addRoof(parts: Parts, hall: Hall): void {
    const { roof, canvas, roofBase } = hall;
    const height = hall.style.wallHeight;
    addCanvas(parts, hall);
    addSnowySlope(parts, hall, roof.back);
    if (hall.style.upperFloor) {
        addSnowySlope(parts, hall, roof.front);
        addEave(parts, hall, roof.front);
        const { frontZ } = HALL.upper;
        addGables(parts, hall, [
            [HALL.wallFront, height],
            [frontZ, height],
            [frontZ, slopeY(canvas, frontZ)],
            [HALL.wallFront, slopeY(canvas, HALL.wallFront)],
        ]);
    }
    addRidgeSnow(parts, hall);
    addGables(parts, hall, [
        [roof.wallZ, roofBase],
        [HALL.back, roofBase],
        [HALL.back, slopeY(roof.back, HALL.back)],
        [roof.front.topZ, hall.ridgeY - 0.03],
        [roof.wallZ, slopeY(roof.front, roof.wallZ)],
    ]);
}

/** One bulb of the string lights, in the hall's space, west to east. */
export interface HallBulb {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly color: string;
}

/** The string lights' bulbs are this big (drawn one by one, so they can twinkle and chase). */
export const BULB_RADIUS = 0.095;

/**
 * Festoons of coloured bulbs sagging along the canvas's striped edge under the eave: the wires
 * go into the hall's mesh, the bulbs are returned, west to east, to be drawn lit one by one.
 */
export function addStringLights(parts: Parts, hall: Hall): HallBulb[] {
    const fromY = hall.canvas.baseY - HALL.canvas.valance - 0.06;
    const z = hall.canvas.eaveZ + 0.12;
    const span = hall.width + 0.3;
    const festoons = Math.max(2, Math.round(span / 2.4));
    const length = span / festoons;
    const sag = 0.34;
    const bulbs = 7;
    const wires = 10;
    const lit: HallBulb[] = [];
    const yAt = (t: number) => fromY - sag * 4 * t * (1 - t);
    for (let f = 0; f < festoons; f++) {
        const start = -span / 2 + length * f;
        for (let j = 0; j < bulbs; j++) {
            const t = (j + 0.5) / bulbs;
            const color = FESTIVE_COLORS[(j + f * 2) % FESTIVE_COLORS.length] ?? C.bulb;
            lit.push({ x: start + length * t, y: yAt(t) - 0.06, z, color });
        }
        for (let j = 0; j < wires; j++) {
            const a = j / wires;
            const b = (j + 1) / wires;
            const dx = length * (b - a);
            const dy = yAt(b) - yAt(a);
            const wire = new CylinderGeometry(0.012, 0.012, Math.hypot(dx, dy), 4);
            const x = start + (length * (a + b)) / 2;
            const y = (yAt(a) + yAt(b)) / 2;
            parts.wood.push(placePart(wire, C.iron, x, y, z, 0, 0, Math.atan2(-dx, dy)));
        }
    }
    return lit;
}

/** A flagpole on each gable end with a pennant streaming out, gold balls on top. */
export function addFlags(parts: Parts, hall: Hall): void {
    const foot = hall.ridgeY - 0.1;
    const top = foot + 1.5;
    const z = hall.roof.front.topZ;
    for (const side of [-1, 1]) {
        const x = side * (hall.half - 0.15);
        const pole = new CylinderGeometry(0.035, 0.045, top - foot, 6);
        parts.wood.push(placePart(pole, C.iron, x, (top + foot) / 2, z));
        parts.gold.push(placePart(new SphereGeometry(0.075, 8, 6), C.gold, x, top + 0.05, z));
        const pennant = new ConeGeometry(0.22, 0.85, 3);
        pennant.scale(1, 1, 0.15);
        const color = side < 0 ? hall.style.stripes[0] : C.gold;
        const turn = -side * (Math.PI / 2 - 0.12);
        parts.wood.push(placePart(pennant, color, x + side * 0.45, top - 0.25, z, 0, 0, turn));
    }
}

/** Coloured pennants hanging along the gable roof's front eave. */
export function addBunting(parts: Parts, hall: Hall): void {
    const { front } = hall.roof;
    const y = front.baseY - 0.2;
    const z = front.eaveZ + 0.1;
    const span = hall.width;
    const count = Math.floor(span / 0.42);
    parts.wood.push(placePart(new BoxGeometry(span, 0.015, 0.015), C.iron, 0, y, z));
    for (let i = 0; i < count; i++) {
        const flag = new ConeGeometry(0.15, 0.3, 3);
        flag.scale(1, 1, 0.2);
        const x = -span / 2 + (span / count) * (i + 0.5);
        const color = FESTIVE_COLORS[i % FESTIVE_COLORS.length] ?? C.bulb;
        parts.wood.push(placePart(flag, color, x, y - 0.16, z, Math.PI));
    }
}
