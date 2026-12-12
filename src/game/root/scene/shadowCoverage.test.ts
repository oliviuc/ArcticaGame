import { describe, expect, it } from "vitest";
import { fitShadowBox, isInShadowBox } from "@/game/core/render/lighting/sunShadow";
import { visibleVolume } from "@/game/features/player/render/cameraView";
import { SHADOWED_HEIGHT } from "./SceneLighting";

/** Screen shapes the game is played in: tall phones to a desktop window. */
const ASPECTS = [0.41, 390 / 844, 0.56, 0.75, 1, 1.5];

describe("shadow coverage", () => {
    it.each(ASPECTS)("shadows reach every corner of a screen of aspect %f", (aspect) => {
        const box = fitShadowBox(visibleVolume(aspect, SHADOWED_HEIGHT));
        // Corners of the view at a few heights, and points along its edges.
        for (const height of [0, SHADOWED_HEIGHT / 2, SHADOWED_HEIGHT]) {
            const corners = visibleVolume(aspect, height).slice(12);
            for (let a = 0; a < 12; a += 3) {
                for (let b = 0; b < 12; b += 3) {
                    for (const t of [0, 0.5]) {
                        const x = (corners[a] ?? 0) * (1 - t) + (corners[b] ?? 0) * t;
                        const z = (corners[a + 2] ?? 0) * (1 - t) + (corners[b + 2] ?? 0) * t;
                        expect(isInShadowBox(box, x, height, z)).toBe(true);
                    }
                }
            }
        }
    });

    it("draws far less into the shadow map than a box around the whole view's diagonal", () => {
        // The first shadow box was 44 x 54 m whatever the screen: 2376 m².
        const box = fitShadowBox(visibleVolume(390 / 844, SHADOWED_HEIGHT));
        const area = (box.right - box.left) * (box.top - box.bottom);
        expect(area).toBeLessThan(1900);
    });
});
