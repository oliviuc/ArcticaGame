/**
 * Flat markers lying on the snow (pads, pay plates, progress rings). They share heights just
 * above the ground and a draw order in three's transparent pass, so they layer the same way
 * everywhere and always sit below see-through buildings (`SEE_THROUGH_RENDER_ORDER`). The
 * tutorial's guide is the exception: it stands clear of every floor and is drawn last, over
 * buildings too.
 */
export const GROUND_MARKER = {
    /** Lift above the snow, high enough to never z-fight with it (the guide: above the decks). */
    height: { pad: 0.03, plate: 0.03, ring: 0.04, guide: 0.13 },
    renderOrder: { padFill: 1, padEdge: 2, plate: 1, ringBase: 3, ringFill: 4, guide: 20 },
} as const;

/**
 * Pads and rings on a building's plank floor (the market's deck): above the planks, and drawn
 * after the see-through buildings, or the floor would paint over them.
 */
export const DECK_MARKER = {
    height: { pad: 0.075, ring: 0.085 },
    renderOrder: { padFill: 13, padEdge: 14, ringBase: 15, ringFill: 16 },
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
    /** Working a machine (the grill, the cannery) and feeding it. */
    work: "#ff8a3d",
} as const;
