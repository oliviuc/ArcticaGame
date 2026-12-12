import { Object3D } from "three";
import { describe, expect, it } from "vitest";
import { applySquash, squashScale } from "./squash";

describe("squash", () => {
    it("stands as built at full size", () => {
        const object = new Object3D();
        squashScale(object, 1);
        expect(object.scale.toArray()).toEqual([1, 1, 1]);
    });

    it("lies low and wide while small, then shrinks to a point", () => {
        const object = new Object3D();
        squashScale(object, 0.4);
        expect(object.scale.y).toBeCloseTo(0.4);
        expect(object.scale.x).toBeGreaterThan(1);
        squashScale(object, 0.05);
        expect(object.scale.x).toBeLessThan(0.5);
        squashScale(object, 0);
        expect(object.scale.x).toBeLessThan(0.01);
    });

    it("is slender past full size, and hidden at nothing", () => {
        const group = new Object3D();
        applySquash(group, 1.1, 2, -3);
        expect(group.scale.x).toBeLessThan(1);
        expect(group.position.toArray()).toEqual([2, 0, -3]);
        expect(group.visible).toBe(true);
        applySquash(group, 0);
        expect(group.visible).toBe(false);
    });
});
