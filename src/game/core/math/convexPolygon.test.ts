import { describe, expect, it } from "vitest";
import { createConvexPolygon, pushCircleOut, signedDistance } from "./convexPolygon";

// A 4 x 2 rectangle, listed clockwise and anticlockwise.
const CLOCKWISE = [
    { x: 0, z: 0 },
    { x: 4, z: 0 },
    { x: 4, z: 2 },
    { x: 0, z: 2 },
];

describe("convex polygon", () => {
    it("measures signed distance the same for either winding", () => {
        for (const points of [CLOCKWISE, [...CLOCKWISE].reverse()]) {
            const polygon = createConvexPolygon(points);
            expect(signedDistance(polygon, 2, 1)).toBeCloseTo(-1); // centre: 1 from the long sides
            expect(signedDistance(polygon, 2, -0.5)).toBeCloseTo(0.5);
            expect(signedDistance(polygon, 5, 1)).toBeCloseTo(1);
        }
    });

    it("pushes an overlapping circle out across the nearest edge", () => {
        const polygon = createConvexPolygon(CLOCKWISE);
        const point = { x: 1, z: 0.2 };
        pushCircleOut(polygon, point, 0.5);
        expect(point.x).toBeCloseTo(1);
        expect(point.z).toBeCloseTo(-0.5);
    });

    it("leaves a circle that only touches the edge where it is", () => {
        const polygon = createConvexPolygon(CLOCKWISE);
        const point = { x: 2, z: 2.5 };
        pushCircleOut(polygon, point, 0.5);
        expect(point).toEqual({ x: 2, z: 2.5 });
    });
});
