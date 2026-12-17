import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import {
    CAMERA_FOV,
    CAMERA_PITCH,
    distanceToFitDepth,
    followDistance,
    visibleVolume,
} from "./cameraView";

/** Where a real camera, placed as the rig places it, sees a screen corner at a height. */
function cornerSeenByCamera(aspect: number, sx: number, sy: number, height: number): Vector3 {
    const distance = followDistance(aspect);
    const camera = new PerspectiveCamera(CAMERA_FOV, aspect, 1, 500);
    camera.position.set(0, Math.sin(CAMERA_PITCH) * distance, Math.cos(CAMERA_PITCH) * distance);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const onRay = new Vector3(sx, sy, 0.5).unproject(camera);
    const direction = onRay.sub(camera.position).normalize();
    const t = (height - camera.position.y) / direction.y;
    return camera.position.clone().addScaledVector(direction, t);
}

describe("camera view", () => {
    it("keeps 16 m of ground across the screen on phones", () => {
        const aspect = 390 / 844;
        const width = 2 * followDistance(aspect) * Math.tan((CAMERA_FOV * Math.PI) / 360) * aspect;
        expect(width).toBeCloseTo(16, 5);
        // The view is 16 m wide through the point looked at: between its narrower near
        // edge and its wider far edge.
        const [nearLeft, , , nearRight, , , farLeft, , , farRight] = visibleVolume(aspect, 0);
        expect((nearRight ?? 0) - (nearLeft ?? 0)).toBeLessThan(16);
        expect((farRight ?? 0) - (farLeft ?? 0)).toBeGreaterThan(16);
    });

    it("fits a depth of ground between the screen's centre and its bottom edge, at any aspect", () => {
        const distance = distanceToFitDepth(60);
        for (const aspect of [0.4, 1.5]) {
            const camera = new PerspectiveCamera(CAMERA_FOV, aspect, 1, 1000);
            camera.position.set(
                0,
                Math.sin(CAMERA_PITCH) * distance,
                Math.cos(CAMERA_PITCH) * distance,
            );
            camera.lookAt(0, 0, 0);
            camera.updateMatrixWorld();
            const onRay = new Vector3(0, -1, 0.5).unproject(camera);
            const direction = onRay.sub(camera.position).normalize();
            const t = -camera.position.y / direction.y;
            const bottom = camera.position.clone().addScaledVector(direction, t);
            // The bottom edge is 30 m south (+z) of the point looked at.
            expect(bottom.z).toBeCloseTo(30, 3);
        }
    });

    it("stays within its distance limits on very tall and very wide screens", () => {
        expect(followDistance(0.2)).toBe(70);
        expect(followDistance(4)).toBe(20);
    });

    it.each([0.4, 390 / 844, 0.75, 1.5])(
        "matches what a real camera shows at aspect %f",
        (aspect) => {
            const height = 8;
            const points = visibleVolume(aspect, height);
            let i = 0;
            for (const level of [0, height]) {
                for (const sy of [-1, 1]) {
                    for (const sx of [-1, 1]) {
                        const expected = cornerSeenByCamera(aspect, sx, sy, level);
                        expect(points[i]).toBeCloseTo(expected.x, 3);
                        expect(points[i + 1]).toBeCloseTo(expected.y, 3);
                        expect(points[i + 2]).toBeCloseTo(expected.z, 3);
                        i += 3;
                    }
                }
            }
        },
    );
});
