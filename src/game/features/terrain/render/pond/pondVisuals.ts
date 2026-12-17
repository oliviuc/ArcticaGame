import { MAP } from "@/game/content/map";
import type { Point } from "@/game/core/math/vec2";
import { hashNoise } from "@/game/core/random/hashNoise";

/** The ice wall around the water reaches down to here (below the surface). */
export const POND_WALL_BOTTOM_Y = -0.55;

export const POND_COLORS = {
    shallow: "#66e6da",
    deep: "#084d89",
    /** Gradient from shallow to deep over this many metres from the shore. */
    shallowWidth: 4.8,
    wallTop: "#ffffff",
    wallBottom: "#8fd3ec",
    /** A bright icy lip on the snow around the water. */
    lip: "#e6f6fd",
    lipWidth: 0.45,
    /** Pale ice along the waterline, so the shore reads crisply on every side. */
    shoreIce: "#d2f1fb",
    shoreIceWidth: 0.28,
    floe: "#eef9ff",
    /** The floes' clear blue sides. */
    floeSide: "#56d7f8",
    fishShadow: "#123960",
} as const;

/** Deterministic noise so the shore is identical on every load. */
function hash(n: number): number {
    return hashNoise(n, 91.7, 47.3);
}

/** Cuts every corner (Chaikin), so the convex shore gets rounded ends. */
function smooth(points: readonly Point[], passes: number): Point[] {
    let result = [...points];
    for (let pass = 0; pass < passes; pass++) {
        const next: Point[] = [];
        result.forEach((a, i) => {
            const b = result[(i + 1) % result.length] ?? a;
            next.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 });
            next.push({ x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 });
        });
        result = next;
    }
    return result;
}

/** Evenly spaced points along a closed outline. */
function resample(points: readonly Point[], spacing: number): Point[] {
    const result: Point[] = [];
    let carry = 0;
    points.forEach((a, i) => {
        const b = points[(i + 1) % points.length] ?? a;
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        let t = carry;
        while (t < length) {
            result.push({
                x: a.x + ((b.x - a.x) * t) / length,
                z: a.z + ((b.z - a.z) * t) / length,
            });
            t += spacing;
        }
        carry = t - length;
    });
    return result;
}

export interface ShorePoint extends Point {
    /** Unit normal pointing away from the water. */
    readonly nx: number;
    readonly nz: number;
}

/**
 * The visible water's edge: the collision shore (MAP.pond.shore) with rounded ends and small
 * jagged ice teeth, never more than 0.12 m outside it, so nobody stands over the water.
 */
function buildShore(): ShorePoint[] {
    const outline = resample(smooth(MAP.pond.shore, 3), 0.42);
    let cx = 0;
    let cz = 0;
    for (const p of outline) {
        cx += p.x / outline.length;
        cz += p.z / outline.length;
    }
    return outline.map((p, i) => {
        const prev = outline[(i - 1 + outline.length) % outline.length] ?? p;
        const next = outline[(i + 1) % outline.length] ?? p;
        const tx = next.x - prev.x;
        const tz = next.z - prev.z;
        const length = Math.hypot(tx, tz) || 1;
        let nx = tz / length;
        let nz = -tx / length;
        if ((p.x - cx) * nx + (p.z - cz) * nz < 0) {
            nx = -nx;
            nz = -nz;
        }
        // Teeth: mostly bitten inwards, now and then a sliver sticking out.
        const bite = 0.12 - hash(i) * 0.34;
        return { x: p.x + nx * bite, z: p.z + nz * bite, nx, nz };
    });
}

export const POND_SHORE: readonly ShorePoint[] = buildShore();

export interface FloePlacement {
    readonly x: number;
    readonly z: number;
    readonly radius: number;
    readonly rotation: number;
}

/** How the floes rock on the water: metres up and down, radians of tilt and turn, speed. */
export const POND_FLOE_BOB = { height: 0.025, tilt: 0.035, turn: 0.06, speed: 1.1 } as const;

/** Ice floes drifting on the pond, clear of the fishing holes. */
export const POND_FLOES: readonly FloePlacement[] = [
    { x: -25.2, z: 2.2, radius: 1.3, rotation: 0.3 },
    { x: -24.6, z: 10.4, radius: 1.5, rotation: 1.1 },
    { x: -20.4, z: 11.8, radius: 0.9, rotation: 0.5 },
    { x: -14.4, z: 11.2, radius: 1.1, rotation: 2.2 },
    { x: -12.2, z: 9.2, radius: 0.55, rotation: 0.9 },
    { x: -18, z: 8.8, radius: 0.45, rotation: 1.7 },
    { x: -22.8, z: 6.6, radius: 0.7, rotation: 2.6 },
    { x: -16, z: 12.5, radius: 0.4, rotation: 0.2 },
    { x: -26.2, z: 6.2, radius: 0.5, rotation: 1.4 },
];

export interface FishLoop {
    readonly x: number;
    readonly z: number;
    readonly radiusX: number;
    readonly radiusZ: number;
    /** Radians per second around the loop; negative swims the other way. */
    readonly speed: number;
    readonly phase: number;
}

/** Fish shadows swimming in loops under the surface. */
export const POND_FISH: readonly FishLoop[] = [
    { x: -19.5, z: 8.6, radiusX: 3.2, radiusZ: 1.7, speed: 0.32, phase: 0 },
    { x: -23.6, z: 6.4, radiusX: 1.5, radiusZ: 2.3, speed: -0.42, phase: 2 },
    { x: -15.4, z: 9.8, radiusX: 2.1, radiusZ: 1.1, speed: 0.5, phase: 4 },
    { x: -21, z: 10.6, radiusX: 2.4, radiusZ: 1, speed: -0.28, phase: 1 },
    { x: -17.8, z: 6.6, radiusX: 1.4, radiusZ: 0.8, speed: 0.6, phase: 3 },
];

/** The wave streaks and shore waves moving over the water (see pondWater.ts). */
export const POND_SHIMMER = {
    /** Streak bands per metre across the pond. */
    bands: 1.1,
    /** A streak's width, as a share of the gap between bands. */
    lineWidth: 0.08,
    /** Higher leaves fewer, shorter dashes of each band (0..1). */
    dashFrom: 0.75,
    /** How white the streaks are. */
    streak: 0.17,
    /** White waves rolling in to the shore, in metres inside the collision shore (the visible edge and its ice lie within ~0.5 m). */
    foam: { far: 1.6, near: 0.5, width: 0.09, speed: 0.2, strength: 0.35 },
    /** How fast it all drifts. */
    speed: 1,
} as const;
