import { expect, it } from "vitest";
import { hitStop, stepHitStop } from "./hitStop";

it("holds the game for the time asked, capped, and never chains stops into slow motion", () => {
    expect(stepHitStop(0.5)).toBe(0.5);

    hitStop(0.05);
    expect(stepHitStop(0.016)).toBe(0);
    expect(stepHitStop(0.016)).toBe(0);
    // The rest of the stop is taken out of this frame; what is left of the frame plays.
    expect(stepHitStop(0.03)).toBeCloseTo(0.012);

    // Straight after a stop another is ignored...
    hitStop(0.05);
    expect(stepHitStop(0.016)).toBe(0.016);
    // ...and once the game has run on for a moment, one is taken again, capped.
    expect(stepHitStop(0.2)).toBe(0.2);
    hitStop(10);
    expect(stepHitStop(1)).toBeCloseTo(0.91);
});
