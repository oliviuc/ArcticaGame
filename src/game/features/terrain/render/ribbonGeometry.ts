import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Vector3 } from "three";
import { hashNoise } from "@/game/core/random/hashNoise";
import type { PathDef } from "./pathLayout";

const CAP_SEGMENTS = 10;
/** Vertices across the strip, so its edges can fade unevenly. */
const ACROSS = 8;
const STEP = 0.3;
/** How far in from its edge a path fades in from the snow, in metres. */
const SOFT_EDGE = 0.4;

function lattice(x: number, z: number, seed: number): number {
    return hashNoise(x * 157 + z * 311, 12.9898 + seed, 78.233);
}

/** Smooth 0..1 noise over the ground, with features about `scale` metres across. */
function groundNoise(x: number, z: number, scale: number, seed: number): number {
    const gx = x / scale;
    const gz = z / scale;
    const x0 = Math.floor(gx);
    const z0 = Math.floor(gz);
    const tx = (gx - x0) * (gx - x0) * (3 - 2 * (gx - x0));
    const tz = (gz - z0) * (gz - z0) * (3 - 2 * (gz - z0));
    const a = lattice(x0, z0, seed);
    const b = lattice(x0 + 1, z0, seed);
    const c = lattice(x0, z0 + 1, seed);
    const d = lattice(x0 + 1, z0 + 1, seed);
    return a + (b - a) * tx + (c - a + (a - b - c + d) * tx) * tz;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1);
    return t * t * (3 - 2 * t);
}

/**
 * How much of the path shows at a point `inside` metres in from its edge: it fades in from the
 * snow over an uneven border, and drifts of snow lie over it here and there.
 */
function coverage(x: number, z: number, inside: number): number {
    const ragged = (groundNoise(x, z, 0.7, 1) - 0.5) * SOFT_EDGE * 1.4;
    const edge = smoothstep(0, SOFT_EDGE, inside + ragged);
    const drift = smoothstep(0.62, 0.88, groundNoise(x, z, 1.8, 2));
    return edge * (1 - 0.45 * drift);
}

/**
 * A flat strip along a smooth curve through the path's points, with rounded ends. Its vertex
 * alpha fades it into the snow at the edges and under drifts, so it needs a transparent material
 * with vertex colours. UVs are world metres (x, -z) like the snow sheet's, so one tiling texture
 * runs unbroken across every path and the snow.
 */
export function createRibbonGeometry(path: PathDef): BufferGeometry {
    const curve = new CatmullRomCurve3(
        path.points.map((p) => new Vector3(p.x, 0, p.z)),
        false,
        "centripetal",
    );
    const steps = Math.max(2, Math.ceil(curve.getLength() / STEP));
    const half = path.width / 2;
    const positions: number[] = [];
    const alphas: number[] = [];
    const indices: number[] = [];
    const vertex = (x: number, z: number, inside: number) => {
        positions.push(x, 0, z);
        alphas.push(coverage(x, z, inside));
        return positions.length / 3 - 1;
    };
    // Wound so every face points up, whichever way the path runs.
    const triangle = (a: number, b: number, c: number) => {
        const ax = positions[a * 3] ?? 0;
        const az = positions[a * 3 + 2] ?? 0;
        const crossY =
            ((positions[b * 3 + 2] ?? 0) - az) * ((positions[c * 3] ?? 0) - ax) -
            ((positions[b * 3] ?? 0) - ax) * ((positions[c * 3 + 2] ?? 0) - az);
        indices.push(a, ...(crossY > 0 ? [b, c] : [c, b]));
    };
    const tangent = new Vector3();
    const cap = (t: number, outward: number) => {
        const p = curve.getPoint(t);
        curve.getTangent(t, tangent);
        const centre = vertex(p.x, p.z, half);
        let previous = -1;
        for (let k = 0; k <= CAP_SEGMENTS; k++) {
            // Half a circle from one side of the path round its end to the other.
            const a = (k / CAP_SEGMENTS) * Math.PI;
            const along = Math.sin(a) * outward;
            const across = Math.cos(a);
            const current = vertex(
                p.x + (tangent.x * along - tangent.z * across) * half,
                p.z + (tangent.z * along + tangent.x * across) * half,
                0,
            );
            if (previous >= 0) triangle(centre, previous, current);
            previous = current;
        }
    };
    let previousRow = -1;
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const p = curve.getPoint(t);
        curve.getTangent(t, tangent);
        const row = positions.length / 3;
        for (let j = 0; j <= ACROSS; j++) {
            // From the right of the direction of travel across to its left.
            const s = (j / ACROSS) * 2 - 1;
            vertex(
                p.x - tangent.z * half * s,
                p.z + tangent.x * half * s,
                (1 - Math.abs(s)) * half,
            );
        }
        if (previousRow >= 0) {
            for (let j = 0; j < ACROSS; j++) {
                const a = previousRow + j;
                const b = row + j;
                triangle(a, b, a + 1);
                triangle(a + 1, b, b + 1);
            }
        }
        previousRow = row;
    }
    cap(0, -1);
    cap(1, 1);
    const uvs: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    for (let i = 0; i < positions.length / 3; i++) {
        uvs.push(positions[i * 3] ?? 0, -(positions[i * 3 + 2] ?? 0));
        normals.push(0, 1, 0);
        colors.push(1, 1, 1, alphas[i] ?? 1);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 4));
    geometry.setIndex(indices);
    return geometry;
}
