import type { TransformScratch } from "@/game/core/render/instancing/transformScratch";
import type { ArcFlight } from "@/game/core/render/motion/arcFlights";

/** Kick out to the side of the rod, show the flank at the crest, then dive onto the stack. */
export function poseFish(flight: ArcFlight, leap: boolean, scratch: TransformScratch) {
    const { t, spin } = flight;
    const lift = Math.sin(t * Math.PI);
    const flick = Math.sin(5 * Math.PI * t + spin) * lift;
    if (leap) scratch.position.x -= 1.25 * lift;
    const size = leap ? 0.66 + 1.32 * Math.sqrt(lift) : 0.84 + 0.37 * lift;
    scratch.scale.set(size * (1 + flick * 0.055), size, size * (1 - flick * 0.08));
    // The model lies flat in XZ. Tip its side towards the follow camera and pitch the nose.
    const pitch = leap ? 1.12 * (1 - t) ** 3 + 0.15 * flick - 0.48 * t ** 4 : 0.35 * (1 - 2 * t);
    scratch.euler.set(0.61 * lift + 0.18 * flick, pitch, 0.22 * flick);
}
