import type { Point } from "@/game/core/math/vec2";

/**
 * Level 1 layout in metres. x grows to the right of the screen, z grows towards the camera
 * (down the screen). The base is at the top, the storage to its west, the fishing pond in the
 * bottom-left corner, the market at the bottom and customers use a road along the bottom edge.
 */
export const MAP = {
    /** The player is kept inside this rectangle (and out of the pond); rock walls stand just outside it. */
    bounds: { minX: -28.5, maxX: 15, minZ: -11, maxZ: 17 },
    /** In front of the base door. */
    playerSpawn: { x: 2.45, z: 0.3 },

    base: {
        center: { x: 1.2, z: -3.8 },
        halfWidth: 2.6,
        halfDepth: 2.6,
        /** New employees walk out of this door. */
        door: { x: 2.45, z: -0.8 },
    },

    pond: {
        /** Height of the open water, below the snow inside a short ice wall (visual only). */
        waterY: -0.3,
        /**
         * Open water: a convex polygon nobody walks into. Its north-east edge is a straight shore
         * 0.5 m beyond the docks (GATHER_SPOTS), so people fishing stand right at the water.
         */
        shore: [
            { x: -23.475, z: -1.217 },
            { x: -11.44, z: 5.73 },
            { x: -10.5, z: 7.6 },
            { x: -11, z: 10.6 },
            { x: -13.5, z: 12.8 },
            { x: -18, z: 13.4 },
            { x: -23.5, z: 12.4 },
            { x: -27, z: 8.5 },
            { x: -27.5, z: 3 },
            { x: -26, z: -0.5 },
        ],
    },

    /** West of the base and north-east of the docks, off the direct pond-to-market path. */
    storage: {
        center: { x: -10, z: -2.6 },
        halfWidth: 1.6,
        halfDepth: 1.3,
        /** Player pads on the east face: stand on one to drop fish off or pick fish up. */
        dropPad: { x: -7.4, z: -3.6 },
        takePad: { x: -7.4, z: -1.5 },
        padRadius: 0.95,
        /** Where each fisherman stands to unload (west side, towards the docks). */
        gathererSlots: [
            { x: -12.4, z: -3.6 },
            { x: -12.4, z: -2.8 },
            { x: -12.4, z: -2 },
            { x: -12.4, z: -1.2 },
        ],
        /** Where each salesperson stands to load up (south side, facing the market). */
        sellerSlots: [
            { x: -11, z: -0.6 },
            { x: -9.8, z: -0.6 },
            { x: -8.6, z: -0.6 },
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
        frontOffsetZ: 1.5,
        queueSpacing: 1.25,
        /** Served customers leave down a lane this far to the side of their queue... */
        exitLaneOffsetX: 1.8,
        /** ...starting this far in front of where they were served. */
        exitLaneOffsetZ: 0.4,
    },

    customerRoad: {
        /** Outside the west wall, out of sight: customers walk in through the gap in it. */
        entrance: { x: -36, z: 15.2 },
        /** Arriving customers walk along this line, leaving customers along `exitLaneZ`. */
        enterLaneZ: 15.2,
        exitLaneZ: 16.6,
        /** Outside the east wall. */
        exit: { x: 24, z: 16.6 },
    },
} as const;

/** Arrival routes for new employees, from the base door to their workplace. */
export const ROUTES = {
    doorToPond: [MAP.base.door, { x: 2.45, z: 0.6 }],
    doorToMarket: [MAP.base.door, { x: 2.45, z: 1.8 }],
} as const satisfies Record<string, readonly Point[]>;

export type RouteId = keyof typeof ROUTES;
