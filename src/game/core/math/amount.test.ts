import { describe, expect, it } from "vitest";
import { amountPerStep, isWholeAmount } from "./amount";

describe("amounts", () => {
    it("accepts only positive whole numbers", () => {
        expect(isWholeAmount(1)).toBe(true);
        expect(isWholeAmount(250)).toBe(true);
        for (const bad of [0, -3, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
            expect(isWholeAmount(bad)).toBe(false);
        }
    });

    it("splits a total so it moves in about the given time, at least 1 per step", () => {
        // $200 over 1 s at 20 steps/s: $10 a step.
        expect(amountPerStep(200, 1, 0.05)).toBe(10);
        // Rounds up, so it never takes longer than asked.
        expect(amountPerStep(210, 1, 0.05)).toBe(11);
        expect(amountPerStep(3, 1, 0.05)).toBe(1);
        expect(amountPerStep(0, 1, 0.05)).toBe(1);
    });
});
