import { describe, expect, it } from "vitest";
import { createFixedStepLoop } from "./fixedStepLoop";

function makeLoop() {
    let steps = 0;
    const loop = createFixedStepLoop({
        stepSeconds: 0.05,
        maxFrameDelta: 0.25,
        maxStepsPerFrame: 5,
        step: () => steps++,
    });
    return { loop, steps: () => steps };
}

describe("fixed step loop", () => {
    it("runs whole steps and carries the remainder", () => {
        const { loop, steps } = makeLoop();
        loop.advance(0.016);
        expect(steps()).toBe(0);
        loop.advance(0.04);
        expect(steps()).toBe(1);
        expect(loop.alpha).toBeCloseTo(0.12, 5);
    });

    it("clamps long frames so a hitch can't spiral", () => {
        const { loop, steps } = makeLoop();
        expect(loop.advance(10)).toBe(5);
        expect(steps()).toBe(5);
        expect(loop.alpha).toBeLessThan(1);
    });

    it("ignores negative deltas", () => {
        const { loop, steps } = makeLoop();
        loop.advance(-1);
        expect(steps()).toBe(0);
    });
});
