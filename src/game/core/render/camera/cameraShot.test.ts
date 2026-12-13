import { describe, expect, it } from "vitest";
import { getCameraShot, playCameraShot, stepCameraShot } from "./cameraShot";

const SHOT = { x: 1, z: 2, depth: 60, easeIn: 1, hold: 2, easeOut: 1 };

/** Steps the shot in 0.1 s frames; returns the weight after each. */
function run(seconds: number, cut = false): number[] {
    return Array.from({ length: Math.round(seconds * 10) }, () => stepCameraShot(0.1, cut));
}

describe("camera shot", () => {
    it("eases out to the shot, holds it, eases back and ends", () => {
        playCameraShot(SHOT);
        const easing = run(1);
        expect(easing[0]).toBeGreaterThan(0);
        expect(easing.every((w, i) => i === 0 || w >= (easing[i - 1] ?? 0))).toBe(true);
        expect(run(1.9).every((w) => w === 1)).toBe(true);
        const leaving = run(1.2);
        expect(leaving.every((w, i) => i === 0 || w <= (leaving[i - 1] ?? 1))).toBe(true);
        expect(leaving.at(-1)).toBe(0);
        expect(getCameraShot()).toBeNull();
    });

    it("eases straight back from where it is once the player walks", () => {
        playCameraShot(SHOT);
        run(2);
        const leaving = run(1.2, true);
        expect(leaving[0]).toBeLessThan(1);
        expect(leaving[0]).toBeGreaterThan(0.9);
        expect(leaving.at(-1)).toBe(0);
    });

    it("plays an unskippable shot to the end even while the player walks", () => {
        playCameraShot({ ...SHOT, skippable: false });
        run(1);
        expect(run(1.9, true).every((w) => w === 1)).toBe(true);
        const leaving = run(1.2, true);
        expect(leaving.at(-1)).toBe(0);
    });

    it("is idle with no shot playing", () => {
        expect(stepCameraShot(0.1, false)).toBe(0);
    });
});
