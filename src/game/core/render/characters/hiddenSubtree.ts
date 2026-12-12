import type { Object3D } from "three";

const skipping = new WeakSet<Object3D>();

/**
 * Makes three skip `object` and everything under it while it is hidden. three recomputes the
 * world matrix of every object in the scene each frame, visible or not, which for a pooled
 * character is its whole skeleton (measured: 500 of 1 270 objects were hidden pool members).
 * Becoming visible again needs nothing: its matrices are recomputed on the next frame.
 */
export function skipMatricesWhileHidden(object: Object3D): void {
    if (skipping.has(object)) return;
    skipping.add(object);
    const update = object.updateMatrixWorld;
    object.updateMatrixWorld = function (force) {
        if (this.visible) update.call(this, force);
    };
}
