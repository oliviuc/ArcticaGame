import { expect, it } from "vitest";
import { createTransformScratch } from "@/game/core/render/instancing/transformScratch";
import { createFlightPool } from "@/game/core/render/motion/arcFlights";
import { poseFish } from "./fishFlight";

it("shows a large broadside catch at the crest, returning to the stack at the end", () => {
    const [flight] = createFlightPool(1, () => null);
    if (!flight) throw new Error("missing flight");
    const scratch = createTransformScratch();
    flight.t = 0.5;
    poseFish(flight, true, scratch);
    expect(scratch.scale.x).toBeGreaterThan(1.8);
    expect(scratch.position.x).toBeLessThan(-1);
    expect(Math.abs(scratch.euler.y)).toBeLessThan(0.4);
    scratch.position.set(2, 3, 4);
    flight.t = 1;
    poseFish(flight, true, scratch);
    expect(scratch.position.x).toBeCloseTo(2);
    expect(scratch.scale.x).toBeLessThan(1);
});
