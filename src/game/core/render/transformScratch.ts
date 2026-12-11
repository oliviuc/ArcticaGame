import { Euler, Matrix4, Quaternion, Vector3 } from "three";

/** Reusable objects for composing instance matrices without allocating every frame. */
export function createTransformScratch() {
    return {
        position: new Vector3(),
        euler: new Euler(),
        quaternion: new Quaternion(),
        scale: new Vector3(1, 1, 1),
        matrix: new Matrix4(),
    };
}

export type TransformScratch = ReturnType<typeof createTransformScratch>;
