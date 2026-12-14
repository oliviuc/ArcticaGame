import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { displayedUnits, stackPosition, type StackLayout } from "./stackLayout";

describe("stock displays", () => {
    it.each([
        [30, 100],
        [20, 40],
        [156, 500],
    ])("shows the first bag one at a time and fills %i slots at %i units", (slots, limit) => {
        let previous = 0;
        for (let n = 0; n <= limit; n++) {
            const shown = displayedUnits(n, slots, limit);
            if (n <= 10) expect(shown).toBe(n);
            expect(shown - previous).toBeGreaterThanOrEqual(0);
            expect(shown - previous).toBeLessThanOrEqual(1);
            if (n < limit) expect(shown).toBeLessThan(slots);
            previous = shown;
        }
        expect(previous).toBe(slots);
    });

    it("fills rows and layers head to tail without moving earlier fish", () => {
        const layout: StackLayout = {
            columns: 2,
            rows: 2,
            spacingX: 1,
            spacingZ: 0.5,
            origin: [0, 1, 0],
            alternate: true,
        };
        const out = new Vector3();
        expect(stackPosition(out, layout, 0, 0.25)).toBe(0);
        expect(out.toArray()).toEqual([-0.5, 1, -0.25]);
        expect(stackPosition(out, layout, 3, 0.25)).toBe(Math.PI);
        expect(out.toArray()).toEqual([0.5, 1, 0.25]);
        expect(stackPosition(out, layout, 4, 0.25)).toBe(Math.PI);
        expect(out.toArray()).toEqual([-0.5, 1.25, -0.25]);
        stackPosition(out, layout, 0, 0.25);
        expect(out.toArray()).toEqual([-0.5, 1, -0.25]);
    });
});
