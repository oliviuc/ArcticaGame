import type { Point } from "@/game/core/math/vec2";

export type { Point };

/**
 * Level 1 layout in metres. x grows to the right of the screen, z grows towards the camera
 * (down the screen). The lake is at the top, the base in the middle, the market at the bottom
 * and customers use a road along the bottom edge.
 */
export const MAP = {
    /** The player is kept inside this rectangle. */
    bounds: { minX: -15, maxX: 15, minZ: -24, maxZ: 17 },
    /** In front of the base door. */
    playerSpawn: { x: 2.45, z: 0.3 },

    base: {
        center: { x: 1.2, z: -3.8 },
        halfWidth: 2.6,
        halfDepth: 2.6,
        /** New employees walk out of this door. */
        door: { x: 2.45, z: -0.8 },
    },

    lake: { center: { x: 0, z: -17 }, radiusX: 12.5, radiusZ: 7.5 },

    /** West of the base, off the direct lake-to-market path so walking past doesn't trigger it. */
    storage: {
        center: { x: -10, z: -2.6 },
        halfWidth: 1.6,
        halfDepth: 1.3,
        /** Player pads on the east face: stand on one to drop fish off or pick fish up. */
        dropPad: { x: -7.4, z: -3.6 },
        takePad: { x: -7.4, z: -1.5 },
        padRadius: 0.95,
        /** Where each fisherman stands to unload (north side, facing the lake). */
        gathererSlots: [
            { x: -11.2, z: -4.6 },
            { x: -10, z: -4.6 },
            { x: -8.8, z: -4.6 },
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
        /** Served customers leave down a lane this far to the side of their queue. */
        exitLaneOffsetX: 1.8,
    },

    customerRoad: {
        entrance: { x: -17, z: 15.2 },
        /** Arriving customers walk along this line, leaving customers along `exitLaneZ`. */
        enterLaneZ: 15.2,
        exitLaneZ: 16.6,
        exit: { x: 17, z: 16.6 },
    },
} as const;

/** Arrival routes for new employees, from the base door to their workplace. */
export const ROUTES = {
    doorToWestLake: [MAP.base.door, { x: -2.2, z: -0.8 }, { x: -2.2, z: -7.2 }],
    doorToEastLake: [MAP.base.door, { x: 4.6, z: -0.8 }, { x: 4.6, z: -7.2 }],
    doorToMarket: [MAP.base.door, { x: 2.45, z: 1.8 }],
} as const satisfies Record<string, readonly Point[]>;

export type RouteId = keyof typeof ROUTES;
