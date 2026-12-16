import { Frustum, Matrix4, Sphere, type Camera } from "three";

/**
 * Culls single instances of an instanced mesh spread over the whole map (the bears, the ore
 * rocks), which three.js can only cull as a whole. `update` once a frame with the camera, then
 * ask `sees` for each instance; an instance it doesn't see is not drawn, nor its shadow, so the
 * radius should cover the shadow reaching into the view too. Allocates nothing per frame.
 */
export interface ViewCuller {
    update(camera: Camera): void;
    sees(x: number, y: number, z: number, radius: number): boolean;
}

export function createViewCuller(): ViewCuller {
    const frustum = new Frustum();
    const matrix = new Matrix4();
    const sphere = new Sphere();
    return {
        update(camera) {
            matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
            frustum.setFromProjectionMatrix(matrix);
        },
        sees(x, y, z, radius) {
            sphere.center.set(x, y, z);
            sphere.radius = radius;
            return frustum.intersectsSphere(sphere);
        },
    };
}
