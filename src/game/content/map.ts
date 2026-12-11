import type { Point } from "@/game/core/math/vec2";

/**
 * The sawmill and the wood yard stand side by side in one frame, turned a little so the pair
 * looks natural rather than ruled: `pivot` is the sawmill's centre, `angle` the turn (radians,
 * three's y rotation: positive lifts the east end towards the north).
 */
export const YARD_FRAME = { pivot: { x: -23, z: -12.4 }, angle: 0.2 } as const;

/** A point in the yard frame (x east, z south of the pivot, before the turn) in map metres. */
function onYard(x: number, z: number): Point {
    const { pivot, angle } = YARD_FRAME;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return { x: pivot.x + x * cos + z * sin, z: pivot.z - x * sin + z * cos };
}

/** The inverse: a map point as an offset in the yard frame, for drawing inside its turned group. */
export function toYardFrame(point: Point): Point {
    const { pivot, angle } = YARD_FRAME;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const dx = point.x - pivot.x;
    const dz = point.z - pivot.z;
    return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
}

/** Where `point` is relative to a yard-frame building's `center`, in that building's turned frame. */
export function toBuildingFrame(point: Point, center: Point): Point {
    const at = toYardFrame(point);
    const origin = toYardFrame(center);
    return { x: at.x - origin.x, z: at.z - origin.z };
}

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
     * It and the wood yard are laid out together in one frame turned by `YARD_FRAME.angle`.
     */
    sawmill: {
        center: onYard(0, 0),
        angle: YARD_FRAME.angle,
        halfWidth: 2.8,
        halfDepth: 1.6,
        inputPad: onYard(-1.6, 2.8),
        outputPad: onYard(1.6, 2.8),
        padRadius: 0.95,
        logPile: onYard(-1.9, 0.85),
        plankPile: onYard(1.95, 0.85),
        /** The construction plate, in front of its plot. */
        plotPad: onYard(0, 2.6),
    },

    /**
     * The storage's wood yard (map level 2), just east of the sawmill and turned with it: a fenced
     * square, solid, split down the middle into a log half (west, beside the sawmill's plank
     * plate) and a plank half (east). Along its front (south) face: a take pad in front of each
     * half and the drop pad between them, which unloads all the wood carried. The goods it keeps
     * are the keys of `piles`; everything else the storage keeps stays in the shelter.
     */
    woodYard: {
        center: onYard(7.2, 0),
        angle: YARD_FRAME.angle,
        halfWidth: 3,
        halfDepth: 1.6,
        dropPad: onYard(7.2, 2.8),
        takePads: { log: onYard(5.1, 2.8), plank: onYard(9.3, 2.8) },
        padRadius: 0.95,
        /** The middle of each half, where its pile lies. */
        piles: { log: onYard(5.7, 0), plank: onYard(8.7, 0) },
        /** Where each salesperson stands to load wood (east side, towards the market). */
        sellerSlots: [onYard(10.75, -0.8), onYard(10.75, 0), onYard(10.75, 0.8)],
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
