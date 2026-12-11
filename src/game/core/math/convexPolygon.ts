import type { Point } from "./vec2";

/** One edge as a line: a point on it and its outward unit normal. */
interface Edge {
    readonly x: number;
    readonly z: number;
    readonly nx: number;
    readonly nz: number;
}

/** A convex polygon on the ground plane, prepared for distance queries. */
export interface ConvexPolygon {
    readonly points: readonly Point[];
    readonly edges: readonly Edge[];
}

/** Prepares a convex polygon (either winding). Throws on fewer than 3 points (a content bug). */
export function createConvexPolygon(points: readonly Point[]): ConvexPolygon {
    if (points.length < 3) throw new Error("A polygon needs at least 3 points");
    let cx = 0;
    let cz = 0;
    for (const p of points) {
        cx += p.x / points.length;
        cz += p.z / points.length;
    }
    const edges = points.map((a, i) => {
        const b = points[(i + 1) % points.length] ?? a;
        const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        let nx = (b.z - a.z) / length;
        let nz = -(b.x - a.x) / length;
        // Outward means away from the centre.
        if ((a.x - cx) * nx + (a.z - cz) * nz < 0) {
            nx = -nx;
            nz = -nz;
        }
        return { x: a.x, z: a.z, nx, nz };
    });
    return { points, edges };
}

/**
 * How far (x, z) is outside the polygon: negative inside (depth to the nearest edge), positive
 * outside. Outside, this is the distance to the nearest edge's line, which near a corner is a
 * little less than the true distance.
 */
export function signedDistance(polygon: ConvexPolygon, x: number, z: number): number {
    let distance = -Infinity;
    for (const edge of polygon.edges) {
        const d = (x - edge.x) * edge.nx + (z - edge.z) * edge.nz;
        if (d > distance) distance = d;
    }
    return distance;
}

/**
 * Pulls a circle at `point` back inside the polygon wherever it crosses an edge, so it slides
 * along the boundary. Changes nothing when the circle is fully inside. Allocation-free.
 */
export function keepCircleInside(
    polygon: ConvexPolygon,
    point: { x: number; z: number },
    radius: number,
): void {
    for (const edge of polygon.edges) {
        const d = (point.x - edge.x) * edge.nx + (point.z - edge.z) * edge.nz;
        if (d <= -radius) continue;
        point.x -= edge.nx * (d + radius);
        point.z -= edge.nz * (d + radius);
    }
}

/**
 * Pushes a circle at `point` out of the polygon, across the edge it overlaps least.
 * Changes nothing when the circle is clear of it. Allocation-free.
 */
export function pushCircleOut(
    polygon: ConvexPolygon,
    point: { x: number; z: number },
    radius: number,
): void {
    let depth = Infinity;
    let nx = 0;
    let nz = 0;
    for (const edge of polygon.edges) {
        const d = (point.x - edge.x) * edge.nx + (point.z - edge.z) * edge.nz;
        if (d >= radius) return;
        if (radius - d < depth) {
            depth = radius - d;
            nx = edge.nx;
            nz = edge.nz;
        }
    }
    point.x += nx * depth;
    point.z += nz * depth;
}
