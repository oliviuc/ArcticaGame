/**
 * Flat markers lying on the snow (pads, pay plates, progress rings). They share heights just
 * above the ground and a draw order in three's transparent pass, so they layer the same way
 * everywhere and always sit below see-through buildings (`SEE_THROUGH_RENDER_ORDER`).
 */
export const GROUND_MARKER = {
    /** Lift above the snow, high enough to never z-fight with it. */
    height: { pad: 0.03, plate: 0.03, ring: 0.04, guide: 0.05 },
    renderOrder: { padFill: 1, padEdge: 2, plate: 1, ringBase: 3, ringFill: 4, guide: 5 },
} as const;

/** Marker colours by what happens there. */
export const MARKER_COLORS = {
    /** Fishing spots and dropping fish into storage. */
    fish: "#3fb0ff",
    /** Taking fish out of storage. */
    take: "#ffb340",
    /** Selling at a booth. */
    sell: "#5ee38a",
    /** Chopping a tree. */
    chop: "#ffd45c",
    /** A felled tree growing back. */
    regrow: "#7fdc6a",
} as const;
