import type { Point } from "@/game/core/math/vec2";

/**
 * Layout in metres that every map level shares (per-level shapes: mapLevels.ts). x grows to the
 * right of the screen, z grows towards the camera (down the screen). The house is at the top, the
 * storage to its west, the fishing pond in the bottom-left corner and the market at the bottom.
 * A wooden fence runs around the settlement; customers come and go through its gate in the
 * middle of the bottom side.
 */
export const MAP = {
    /** The fence's south gate, used only by customers. Every gate is this wide. */
    gate: { x: 0, halfWidth: 1.8 },
    fence: {
        /**
         * The fence line runs this far outside the settlement's outline. Whoever walks beside it
         * keeps this far from the line on either side, so the player (radius 0.45) never
         * touches it.
         */
        offset: 1.15,
        /** Gate posts: walking through a gate keeps clear of them. */
        gatePostRadius: 0.32,
    },
    /** In front of the house door. */
    playerSpawn: { x: 2.45, z: 0.3 },
    /** New employees walk out of this door (the house's footprint grows backwards from it). */
    houseDoor: { x: 2.45, z: -0.8 },

    pond: {
        /** Height of the open water, below the snow inside a short ice wall (visual only). */
        waterY: -0.3,
        /**
         * Open water: a convex polygon nobody walks into. Its north-east edge is a straight shore
         * 0.5 m beyond the docks (GATHER_SPOTS), so people fishing stand right at the water.
         */
        shore: [
            { x: -20.4, z: 0.54 },
            { x: -11.44, z: 5.73 },
            { x: -10.5, z: 7.6 },
            { x: -11, z: 10.6 },
            { x: -13, z: 13.6 },
            { x: -17, z: 15.6 },
            { x: -22.5, z: 15.2 },
            { x: -26.5, z: 11.8 },
            { x: -28, z: 7 },
            { x: -27.8, z: 3 },
            { x: -25, z: 0.9 },
        ],
    },

    /** West of the base and north-east of the docks, off the direct pond-to-market path. */
    storage: {
        center: { x: -10, z: -2.6 },
        halfWidth: 1.6,
        halfDepth: 1.3,
        /** Player pads east of it: the drop pad unloads the fish carried, the take pad hands it out. */
        dropPad: { x: -7.4, z: -3.6 },
        takePads: { fish: { x: -7.4, z: -1.5 } },
        padRadius: 0.95,
        /** Where each fisherman stands to unload (west side, towards the docks). */
        gathererSlots: [
            { x: -12.4, z: -3.6 },
            { x: -12.4, z: -2.8 },
            { x: -12.4, z: -2 },
        ],
        /** Where each salesperson stands to load up (south side, facing the market). */
        sellerSlots: [
            { x: -11, z: -0.6 },
            { x: -9.8, z: -0.6 },
            { x: -8.6, z: -0.6 },
        ],
    },

    /**
     * The sawmill (map level 2), north-west of the storage on the way to the west and north
     * gates: a solid box with two plates on its front (south) face, logs in on the west and
     * planks out on the east. Its construction plate (purchases) sits on its plot. Inside its
     * open front, the waiting logs lie behind the input plate and the planks behind the output.
     */
    sawmill: {
        center: { x: -20, z: -12.4 },
        halfWidth: 2.8,
        halfDepth: 1.6,
        inputPad: { x: -21.6, z: -9.6 },
        outputPad: { x: -18.4, z: -9.6 },
        padRadius: 0.95,
        logPile: { x: -21.9, z: -11.55 },
        plankPile: { x: -18.05, z: -11.55 },
    },

    /**
     * The storage's wood yard (map level 2), just east of the sawmill: a fenced square, solid,
     * split down the middle into a log half (west, beside the sawmill's plank plate) and a plank
     * half (east). Along its front (south) face: a take pad in front of each half and the drop pad
     * between them, which unloads all the wood carried. The goods it keeps are the keys of
     * `piles`; everything else the storage keeps stays in the shelter.
     */
    woodYard: {
        center: { x: -12.8, z: -12.4 },
        halfWidth: 3,
        halfDepth: 1.6,
        dropPad: { x: -12.8, z: -9.6 },
        takePads: { log: { x: -14.9, z: -9.6 }, plank: { x: -10.7, z: -9.6 } },
        padRadius: 0.95,
        /** The middle of each half, where its pile lies. */
        piles: { log: { x: -14.3, z: -12.4 }, plank: { x: -11.3, z: -12.4 } },
        /** Where each salesperson stands to load wood (east side, towards the market). */
        sellerSlots: [
            { x: -9.25, z: -13.2 },
            { x: -9.25, z: -12.4 },
            { x: -9.25, z: -11.6 },
        ],
    },

    market: {
        /** Counter collision box around each booth position. */
        counterHalfWidth: 1.3,
        counterHalfDepth: 0.55,
        /** Operator stands this far behind the counter (towards -z). */
        operatorOffsetZ: -1.45,
        operatorZoneRadius: 1.1,
        /** The first customer in line stands this far in front of the counter. */
        frontOffsetZ: 1.2,
        /** Tight enough that a full queue (BALANCE.customers.maxQueue) ends before the lanes. */
        queueSpacing: 1.25,
        /** Served customers leave down a lane this far to the side of their queue... */
        exitLaneOffsetX: 1.8,
        /** ...starting this far in front of where they were served. */
        exitLaneOffsetZ: 0.4,
    },

    /**
     * Customers arrive up the road south of the gate, walk in through its west half and along
     * `enterLaneZ` to their booth. Leaving, they walk along `exitLaneZ` and out through its east
     * half. Both ends are far enough down the road to be out of sight from anywhere on the map.
     */
    customerRoad: {
        entrance: { x: -0.7, z: 44 },
        enterLaneZ: 15.9,
        exitLaneZ: 17.1,
        exit: { x: 0.7, z: 44 },
    },
} as const;

/** Arrival routes for new employees, from the house door to their workplace. */
export const ROUTES = {
    doorToPond: [MAP.houseDoor, { x: 2.45, z: 0.6 }],
    doorToMarket: [MAP.houseDoor, { x: 2.45, z: 1.8 }],
} as const satisfies Record<string, readonly Point[]>;

export type RouteId = keyof typeof ROUTES;
