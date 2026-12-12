import { DirectionalLight, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { aimSun, fitShadowBox, isInShadowBox, setShadowBox, SUN_OFFSET } from "./sunShadow";

/** A slab of ground 20 m wide and 50 m deep with things up to 8 m tall on it. */
const POINTS = [-10, 0, -30, 10, 0, -30, -10, 0, 20, 10, 0, 20, -10, 8, -30, 10, 8, 20];

describe("sun shadow box", () => {
    it("covers every point it is fitted to, and what lies between them", () => {
        const box = fitShadowBox(POINTS);
        for (let i = 0; i < POINTS.length; i += 3) {
            expect(isInShadowBox(box, POINTS[i] ?? 0, POINTS[i + 1] ?? 0, POINTS[i + 2] ?? 0)).toBe(
                true,
            );
        }
        expect(isInShadowBox(box, 0, 4, -5)).toBe(true);
        expect(isInShadowBox(box, 60, 0, 0)).toBe(false);
    });

    it("runs along the screen: a deep, narrow view gets a deep, narrow box", () => {
        const box = fitShadowBox(POINTS);
        const across = box.right - box.left;
        const up = box.top - box.bottom;
        expect(across).toBeLessThan(30);
        expect(up).toBeGreaterThan(48);
        expect(up).toBeLessThan(58);
    });

    it("sizes the shadow map to the box at the asked sharpness", () => {
        const light = new DirectionalLight();
        const box = { left: -10, right: 10, bottom: -20, top: 30 };
        setShadowBox(light, box, 40);
        expect(light.shadow.mapSize.x).toBe(800);
        expect(light.shadow.mapSize.y).toBe(2000);
        expect(light.shadow.camera.left).toBe(-10);
        expect(light.shadow.camera.top).toBe(30);
    });

    it("moves the shadow map in whole texels as the focus slides", () => {
        const light = new DirectionalLight();
        setShadowBox(light, { left: -10, right: 10, bottom: -20, top: 30 }, 40);
        const texel = 1 / 40;
        const sun = new Vector3(...SUN_OFFSET).normalize();
        const across = new Vector3(0, 0, -1).cross(sun).normalize();
        const up = sun.clone().cross(across);
        aimSun(light, new Vector3(3.1234, 0, -7.4321));
        const first = light.target.position.clone();
        // Sliding the focus by a fraction of a texel leaves the map where it is (the target
        // only slides along the sun's ray, which the map does not see).
        aimSun(light, new Vector3(3.1234 + texel * 0.2, 0, -7.4321));
        const nudged = light.target.position.clone().sub(first);
        expect(Math.abs(nudged.dot(across))).toBeLessThan(1e-9);
        expect(Math.abs(nudged.dot(up))).toBeLessThan(1e-9);
        // Sliding it further moves the map by whole texels only.
        aimSun(light, new Vector3(3.1234 + 1.37, 0, -7.4321 + 0.61));
        const moved = light.target.position.clone().sub(first);
        expect(moved.length()).toBeGreaterThan(1);
        for (const axis of [across, up]) {
            const texels = moved.dot(axis) / texel;
            expect(Math.abs(texels - Math.round(texels))).toBeLessThan(1e-6);
        }
        // And the sun stays the same way from its target.
        expect(light.position.clone().sub(light.target.position).toArray()).toEqual([
            ...SUN_OFFSET,
        ]);
    });
});
