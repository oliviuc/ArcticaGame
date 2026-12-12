import { describe, expect, it } from "vitest";
import { popScale } from "./popIn";

describe("popScale", () => {
    it("starts at nothing and lands exactly on full size", () => {
        expect(popScale(-1)).toBe(0);
        expect(popScale(0)).toBe(0);
        expect(popScale(1)).toBe(1);
        expect(popScale(3)).toBe(1);
    });

    it("shoots past full size, dips back under it and settles", () => {
        const samples = Array.from({ length: 101 }, (_, i) => popScale(i / 100));
        const peak = Math.max(...samples);
        expect(peak).toBeGreaterThan(1.1);
        expect(peak).toBeLessThan(1.25);
        expect(samples.indexOf(peak)).toBeLessThan(50);
        expect(Math.min(...samples.slice(50))).toBeLessThan(1);
        expect(Math.abs((samples[99] ?? 0) - 1)).toBeLessThan(0.02);
    });
});
