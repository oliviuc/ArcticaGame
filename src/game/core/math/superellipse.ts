import type { Point } from "./vec2";

/**
 * A rounded box: |dx / halfWidth|^exponent + |dz / halfDepth|^exponent = 1 around `center`.
 * Exponent 2 is an ellipse; higher values are squarer, with flatter sides and tighter corners.
 * Always convex.
 */
export interface Superellipse {
    readonly center: Point;
    readonly halfWidth: number;
    readonly halfDepth: number;
    readonly exponent: number;
}

/**
 * `count` points around the outline, starting at its east end and going south first (clockwise
 * on screen, where z grows downwards). They are densest in the corners, where it bends most.
 */
export function superellipseOutline(shape: Superellipse, count: number): Point[] {
    const { center, halfWidth, halfDepth, exponent } = shape;
    const power = 2 / exponent;
    const points: Point[] = [];
    for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        points.push({
            x: center.x + halfWidth * Math.sign(cos) * Math.abs(cos) ** power,
            z: center.z + halfDepth * Math.sign(sin) * Math.abs(sin) ** power,
        });
    }
    return points;
}
