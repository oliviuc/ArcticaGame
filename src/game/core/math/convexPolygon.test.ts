import { describe, expect, it } from "vitest";
import {
    createConvexPolygon,
    keepCircleInside,
    pushCircleOut,
    signedDistance,
} from "./convexPolygon";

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

    it("keeps a circle inside, in a corner too", () => {
        const polygon = createConvexPolygon(CLOCKWISE);
        const edge = { x: 2, z: 1.9 };
        keepCircleInside(polygon, edge, 0.5);
        expect(edge.x).toBeCloseTo(2);
        expect(edge.z).toBeCloseTo(1.5);
        const corner = { x: 5, z: -1 };
        keepCircleInside(polygon, corner, 0.5);
        expect(corner.x).toBeCloseTo(3.5);
        expect(corner.z).toBeCloseTo(0.5);
        const inside = { x: 1, z: 1 };
        keepCircleInside(polygon, inside, 0.5);
        expect(inside).toEqual({ x: 1, z: 1 });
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
