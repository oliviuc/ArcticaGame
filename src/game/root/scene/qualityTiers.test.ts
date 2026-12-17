import { describe, expect, it } from "vitest";
import { pixelRatioFor, tierAt, TOP_TIER_INDEX } from "./qualityTiers";

const high = tierAt(TOP_TIER_INDEX);
const low = tierAt(0);

describe("quality tiers", () => {
    it("draws at full sharpness (up to 2x) on the top tier, whatever the window's size", () => {
        expect(pixelRatioFor(high, 390, 844, 3)).toBe(2);
        expect(pixelRatioFor(high, 1512, 982, 2)).toBe(2);
    });

    it("never draws more pixels than the screen has", () => {
        expect(pixelRatioFor(high, 390, 844, 1)).toBe(1);
    });

    it("keeps a big window within a lower tier's pixel budget", () => {
        const medium = tierAt(TOP_TIER_INDEX - 1);
        const ratio = pixelRatioFor(medium, 1512, 982, 2);
        expect(1512 * 982 * ratio * ratio).toBeLessThanOrEqual(medium.maxPixels);
        expect(ratio).toBeGreaterThanOrEqual(1);
    });

    it("does not go below 0.75x however big the window", () => {
        expect(pixelRatioFor(low, 3840, 2160, 2)).toBe(0.75);
    });

    it("draws fewer pixels on each lower tier", () => {
        let last = Infinity;
        for (let index = TOP_TIER_INDEX; index >= 0; index--) {
            const ratio = pixelRatioFor(tierAt(index), 412, 915, 2.625);
            expect(ratio).toBeLessThanOrEqual(last);
            last = ratio;
        }
        expect(pixelRatioFor(low, 412, 915, 2.625)).toBeLessThan(
            pixelRatioFor(high, 412, 915, 2.625),
        );
    });
});
