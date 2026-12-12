import type { Point } from "@/game/core/math/vec2";

/**
 * A turned building's frame: `pivot` is its centre, `angle` its turn (radians, three's y
 * rotation: positive lifts the east end towards the north). The sawmill and the wood yard stand
 * side by side, each turned a little (the sawmill a little more) so the pair looks natural
 * rather than ruled.
 */
interface BuildingFrame {
    readonly pivot: Point;
    readonly angle: number;
}

const SAWMILL_FRAME: BuildingFrame = { pivot: { x: -24.7, z: -10.3 }, angle: 0.7 };
const WOOD_YARD_FRAME: BuildingFrame = { pivot: { x: -15.75, z: -14 }, angle: 0.2 };

/** A point in a building's frame (x east, z south of its centre, before the turn) in map metres. */
function onFrame({ pivot, angle }: BuildingFrame, x: number, z: number): Point {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return { x: pivot.x + x * cos + z * sin, z: pivot.z - x * sin + z * cos };
}
const onSawmill = (x: number, z: number) => onFrame(SAWMILL_FRAME, x, z);
const onWoodYard = (x: number, z: number) => onFrame(WOOD_YARD_FRAME, x, z);

/**
 * The inverse: where map `point` is relative to a turned building's `center`, in that building's
 * own frame (`angle` its turn), for drawing inside its turned group and for footprint checks.
 */
export function toBuildingFrame(point: Point, center: Point, angle: number): Point {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const dx = point.x - center.x;
    const dz = point.z - center.z;
    return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
}

/**
 * Layout in metres that every map level shares (per-level shapes: mapLevels.ts). x grows to the
 * right of the screen, z grows towards the camera (down the screen). The house is at the top, the
 * fishing pond in the bottom-left corner with the fish basket on its shore, and the market at
 * the bottom.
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

    /**
     * The fish basket: a big woven basket on the pond's north-east shore, just past the docks
     * on the way to the market, so the catch goes straight in.
     */
    storage: {
        center: { x: -9.85, z: 2.75 },
        /** The basket is round; it blocks the square around it. */
        halfWidth: 1.2,
        halfDepth: 1.2,
        /**
         * Player pads east of it, on the walk to the market: the drop pad unloads the fish
         * carried, the take pad hands it out.
         */
        dropPad: { x: -7.6, z: 1.7 },
        takePads: { fish: { x: -7.6, z: 3.8 } },
        padRadius: 0.95,
        /** Where each fisherman stands to unload (west side, towards the docks). */
        gathererSlots: [
            { x: -11.45, z: 2.5 },
            { x: -11.4, z: 3.35 },
            { x: -11.1, z: 4.1 },
        ],
        /** Where each salesperson stands to load up (south side, facing the market). */
        sellerSlots: [
            { x: -10.3, z: 4.45 },
            { x: -9.5, z: 4.55 },
            { x: -8.7, z: 4.5 },
        ],
    },

    /**
     * The sawmill (map level 2), north-west of the house on the way to the west and north
     * gates: a solid box with two plates on its front (south) face, logs in on the west and
     * planks out on the east. Its construction plate (purchases) sits on its plot. Inside its
     * open front, the waiting logs lie behind the input plate and the planks behind the output.
     * It and the wood yard are laid out together in one frame turned by `YARD_FRAME.angle`.
     */
    sawmill: {
        center: SAWMILL_FRAME.pivot,
        angle: SAWMILL_FRAME.angle,
        halfWidth: 3.8,
        halfDepth: 2,
        inputPad: onSawmill(-2.2, 3.25),
        outputPad: onSawmill(2.2, 3.25),
        padRadius: 0.95,
        logPile: onSawmill(-2.8, 1.15),
        plankPile: onSawmill(2.8, 1.15),
        /** The construction plate, in front of its plot. */
        plotPad: onSawmill(0, 3),
    },

    /**
     * The storage's wood yard (map level 2), just east of the sawmill and turned a little less: a fenced
     * square, solid, split down the middle into a log half (west, beside the sawmill's plank
     * plate) and a plank half (east). Along its front (south) face: a take pad in front of each
     * half and the drop pad between them, which unloads all the wood carried. The goods it keeps
     * are the keys of `piles`; everything else the storage keeps stays in the fish basket.
     */
    woodYard: {
        center: WOOD_YARD_FRAME.pivot,
        angle: WOOD_YARD_FRAME.angle,
        halfWidth: 3.6,
        halfDepth: 2,
        dropPad: onWoodYard(0, 3.25),
        takePads: { log: onWoodYard(-2.5, 3.25), plank: onWoodYard(2.5, 3.25) },
        padRadius: 0.95,
        /** The middle of each half, where its pile lies. */
        piles: { log: onWoodYard(-1.8, 0), plank: onWoodYard(1.8, 0) },
        /** Where each salesperson stands to load wood (east side, towards the market). */
        sellerSlots: [onWoodYard(4.2, -0.9), onWoodYard(4.2, 0), onWoodYard(4.2, 0.9)],
        /** Where each lumberjack stands to unload logs: at the front, either side of the drop pad. */
        chopperSlots: [onWoodYard(-1.25, 2.45), onWoodYard(1.25, 2.45)],
    },

    /**
     * The lumberjacks' camp (map level 2), west of the sawmill on the way to the west gate: a
     * campfire with a seat log either side (diagonally, so their status labels don't overlap),
     * where they sit while the wood yard is full (one rest spot on each log, facing the fire). Their hiring plate stands at the sawmill's front
     * west corner, in line with its plates. Visual only: nothing here is solid.
     */
    lumberCamp: {
        center: { x: -29.9, z: -4.5 },
        restSpots: [
            { x: -31.15, z: -5.3 },
            { x: -28.65, z: -3.7 },
        ],
        hirePad: { x: -26.8, z: -4.4 },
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

/** Arrival routes for new employees: the waypoints after the house door (mapLevels.ts) on their way to their workplace. */
export const ROUTES = {
    doorToPond: [{ x: 2.45, z: 0.6 }],
    doorToMarket: [{ x: 2.45, z: 1.8 }],
    /** West past the house and north of the pond, out to the lumber camp. */
    doorToCamp: [
        { x: 2.45, z: -1.2 },
        { x: -6.5, z: -0.5 },
        { x: -13.5, z: -0.3 },
        { x: -21, z: -1.5 },
    ],
} as const satisfies Record<string, readonly Point[]>;

export type RouteId = keyof typeof ROUTES;
