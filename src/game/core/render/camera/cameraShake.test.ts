import { Vector3 } from "three";
import { expect, it } from "vitest";
import { shakeCamera, stepCameraShake } from "./cameraShake";

it("keeps a cluster of falling trees as gentle as a single landing", () => {
    const offset = new Vector3();
    shakeCamera(0.2);
    const single = stepCameraShake(0, offset).clone();
    expect(single.length()).toBeGreaterThan(0);
    for (let tree = 0; tree < 8; tree++) shakeCamera(0.18);
    expect(stepCameraShake(0, offset)).toEqual(single);
    expect(stepCameraShake(0.08, offset).length()).toBe(0);
});
