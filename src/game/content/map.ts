import type { Point } from "@/game/core/math/vec2";

/**
 * Layout in metres that every map level shares (per-level shapes: mapLevels.ts). x grows to the
 * right of the screen, z grows towards the camera (down the screen). The house is at the top, the
 * fishing pond in the bottom-left corner with the fish basket on its shore, and the market at
 * the bottom (in the south-east corner at level 2: `MapLevelDef.marketShift`).
 * A wooden fence runs around the settlement; customers come and go through its gate in the
 * middle of the bottom side.
 */
export const MAP = {
    /**
     * `x` is the south gate, used only by customers; `northX` the north one, on the way to the
     * log crib. Every gate is this wide.
     */
    gate: { x: 0, northX: -4.875, halfWidth: 1.8 },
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
    /** First view looks across the docks, one dash from the fishing pad. */
    arrival: { x: -11.05, z: -1.55 },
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
     * The fishermen's hire stop, on the snow west of the far dock: one pay plate that hires all
     * three in turn, under a stand with a lamp for each. A new fisherman drops in on the plate.
     */
    fisherStop: {
        pad: { x: -21.8, z: -0.9 },
        stand: { x: -21.8, z: -2.4 },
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
     * The wood yard (map level 2): the storage's logs, piled in a big timber log crib in the
     * north-west, between the lumber camp and the north gate the lumberjacks use. Solid. Its two
     * plates stand along its front (south) face: the drop plate unloads the logs carried, the
     * take plate hands them out. The goods it keeps are the keys of `piles`; everything else the
     * storage keeps stays in the fish basket.
     */
    woodYard: {
        center: { x: -14.5, z: -15.2 },
        halfWidth: 3,
        halfDepth: 1.55,
        dropPad: { x: -16, z: -12.4 },
        takePads: { log: { x: -13, z: -12.4 } },
        padRadius: 0.95,
        /** Where each good's pile lies. */
        piles: { log: { x: -14.5, z: -15.2 } },
        /** Where each salesperson stands to load logs: past the crib's front east corner. */
        sellerSlots: [
            { x: -11, z: -12.7 },
            { x: -10.2, z: -13.1 },
            { x: -10.4, z: -12.2 },
        ],
        /** Where each lumberjack stands to unload: along its east side, in from the north gate. */
        chopperSlots: [
            { x: -10.75, z: -16.1 },
            { x: -10.75, z: -15.2 },
            { x: -10.75, z: -14.3 },
        ],
        /**
         * South-east of the crib: lumberjacks walking between it and the camp go round it here,
         * passing south of its plates rather than over them.
         */
        corner: { x: -11, z: -10.9 },
    },

    /**
     * The lumberjacks' camp (map level 2), on a cobbled yard south-west of the log crib: a campfire
     * with three seat logs round it (north, south-east and south-south-west, two with plaid
     * blankets), where they sit while the crib is full, facing the fire. Stumps, a picnic table, a
     * chopping block and a pile of loose logs stand round it, clear of the ways in and out. Their
     * hiring plate stands at the yard's south-east corner. Visual only: nothing here is solid.
     */
    /**
     * The lumber yard (map level 2): the log crib (`woodYard`) and the lumber camp
     * (`lumberCamp`), built together. Until then, one rounded plot roped off round both, with a
     * small entrance at the front; its build plate lies inside, right in front of the BUILD sign
     * in the middle, and the logs brought for it pile up left of the sign.
     */
    lumberYard: {
        site: {
            center: { x: -18.2, z: -11.9 },
            halfWidth: 6.6,
            halfDepth: 4.6,
            cornerRadius: 1.8,
            pile: { x: -21.4, z: -10.4 },
        },
        buildPad: { x: -18.2, z: -9.4 },
    },

    lumberCamp: {
        /** The campfire. */
        center: { x: -19.9, z: -9.2 },
        /** The middle of each seat log, 2.15 m from the fire. */
        restSpots: [
            { x: -19.9, z: -11.35 },
            { x: -18.25, z: -7.82 },
            { x: -20.97, z: -7.34 },
        ],
        /**
         * A step back behind each seat, where its lumberjack gets up and sits down from. Walking
         * between there and `exit` goes round the fire and the other seats.
         */
        restApproaches: [
            { x: -19.9, z: -12.35 },
            { x: -17.49, z: -7.18 },
            { x: -21.47, z: -6.47 },
        ],
        /** Each seat log's length, lying across the way to the fire. */
        seatLength: 1.7,
        hirePad: { x: -15.9, z: -5.9 },
        /** Where lumberjacks leave and enter the camp's yard: its east side, towards the crib. */
        exit: { x: -15.95, z: -10.64 },
    },

    /**
     * The grill (map level 2), in the north-east: a big cartoon stove that cooks by itself,
     * with the raw meat basket (its hopper) at its east end and the steak table (the storage's
     * steaks) at its west end, all one solid block facing south. The player's plates lie in front
     * of the basket (drop the meat carried) and of the table (take steaks). Hunters unload past
     * the basket, salespeople load past the table.
     */
    grill: {
        center: { x: 13.6, z: -12.2 },
        halfWidth: 3.25,
        halfDepth: 1,
        /** The side its plates are on: +z (south, towards the camera) or -z. */
        front: "south",
        hopper: { x: 16, z: -12.2 },
        output: { x: 11.2, z: -12.2 },
        /** Height of the steak table's top, where the steaks lie. */
        outputTop: 1,
        dropPad: { x: 16, z: -9.9 },
        takePad: { x: 11.2, z: -9.9 },
        padRadius: 0.95,
        supplierSlots: [
            { x: 17.5, z: -12.8 },
            { x: 17.5, z: -12.2 },
            { x: 17.5, z: -11.6 },
        ],
        sellerSlots: [
            { x: 9.7, z: -12.8 },
            { x: 9.7, z: -12.2 },
            { x: 9.7, z: -11.6 },
        ],
        /** Salespeople's way from the steak table to the market hall's back corner (east of the house). */
        marketWay: [
            { x: 7.4, z: -7.4 },
            { x: 7.6, z: -1.4 },
        ],
        buildPad: { x: 13.6, z: -9.6 },
    },

    /**
     * The cannery (map level 2), just north of the fish basket so the fish hop straight in: a
     * can factory that runs by itself, with the metal hopper at its west end and the can pallet
     * (the storage's cans) at its east end, one solid block facing north, onto the west path,
     * where its plates lie (drop the metal carried; take cans). Miners unload past the hopper,
     * salespeople load past the pallet.
     */
    cannery: {
        center: { x: -11.6, z: -1.6 },
        halfWidth: 3.3,
        halfDepth: 1,
        front: "north",
        hopper: { x: -14.05, z: -1.6 },
        output: { x: -9.15, z: -1.6 },
        /** Height of the can pallet's top, where the cans lie. */
        outputTop: 0.2,
        dropPad: { x: -14, z: -3.9 },
        takePad: { x: -9.15, z: -3.9 },
        padRadius: 0.95,
        supplierSlots: [
            { x: -15.5, z: -2.2 },
            { x: -15.5, z: -1.6 },
            { x: -15.5, z: -1 },
        ],
        sellerSlots: [
            { x: -7.7, z: -2.2 },
            { x: -7.7, z: -1.6 },
            { x: -7.7, z: -1 },
        ],
        buildPad: { x: -11, z: -4.6 },
    },

    /**
     * The market hall (level-1 places; it moves with `MapLevelDef.marketShift`): counters along
     * its front facing the customers (+z), the operators' lane behind them, then the shelves its
     * storage is kept on and the hall itself, all one solid block. It grows east from `westX`,
     * one bay per shelf (`MARKET_LEVELS`). The lane is open at both ends; salespeople use its
     * west end.
     */
    market: {
        westX: -5.1,
        /** The counters' line (the z of every `BOOTHS` position). */
        counterZ: 10.3,
        bayWidth: 1.7,
        sideWall: 0.3,
        /** The shelves' front and the hall's back, from the counters' line. */
        shelvesOffsetZ: -2,
        backOffsetZ: -4.7,
        /** How far outside the west wall salespeople turn into the lane or round the hall's back. */
        entranceGap: 0.75,
        /** Counter collision box around each booth position. */
        counterHalfWidth: 1.3,
        counterHalfDepth: 0.55,
        /** Operator stands this far behind the counter (towards -z). */
        operatorOffsetZ: -1.45,
        operatorZoneRadius: 1.1,
        /** The first customer in line stands this far in front of the counter. */
        frontOffsetZ: 1.2,
        /**
         * Tight enough that a full queue (BALANCE.customers.maxQueue) ends before the lanes. The
         * line waiting for room in the queues (`MapLevelDef.customerLine`) is as tight.
         */
        queueSpacing: 1.25,
        /** Served customers leave down a lane this far to the side of their queue... */
        exitLaneOffsetX: 1.8,
        /** ...starting this far in front of where they were served. */
        exitLaneOffsetZ: 0.4,
    },

    /**
     * Customers arrive up the road south of the gate, walk in through its west half and along
     * `enterLaneZ` to their booth. Leaving, they walk along `exitLaneZ` and out through its east
     * half. The lanes move with the market (`MapLevelDef.marketShift`). Both ends are far enough down the road to be out of sight from anywhere on the map.
     */
    customerRoad: {
        entrance: { x: -0.7, z: 44 },
        enterLaneZ: 15.9,
        exitLaneZ: 17.1,
        exit: { x: 0.7, z: 44 },
        /**
         * While every counter's queue is full, customers wait in one line: from under the
         * counters' queues to the road, this far behind the exit lane (so those leaving pass
         * it by), then round the corner and down the road's west half.
         */
        lineOffsetZ: 1.15,
    },
} as const;

/**
 * Arrival routes for new employees: the waypoints on their way to their workplace from where
 * they appear (fishermen at their hire stop, everyone else at the house door, mapLevels.ts).
 */
export const ROUTES = {
    /** The far dock is right beside the hire stop. */
    stopToDock3: [],
    /** East past the far dock's chair, north of whoever fishes there. */
    stopToDock2: [{ x: -17.6, z: -0.9 }],
    stopToDock1: [
        { x: -17.6, z: -0.9 },
        { x: -14.6, z: 0.7 },
    ],
    /** Out in front of the house; then round the back of the market hall into its lane. */
    doorToMarket: [{ x: 2.45, z: 1.8 }],
    /** West in front of the cabin, past the sled, then up into the lumber camp's yard. */
    doorToCamp: [
        { x: 2.45, z: -1.6 },
        { x: -2.2, z: -1.6 },
        { x: -8.2, z: -3.6 },
        { x: -12.6, z: -5.2 },
        { x: -13.6, z: -8.6 },
        MAP.lumberCamp.exit,
    ],
    /** East past the snowman and the barrel, then round behind the grill. */
    doorToGrill: [
        { x: 2.45, z: -1.6 },
        { x: 5.2, z: -1.2 },
        { x: 5.6, z: -5.4 },
        { x: 7.4, z: -8.4 },
        { x: 9.4, z: -13.6 },
    ],
    /** West along the path to the cannery's north side, then past its hopper. */
    doorToCanneryNorth: [
        { x: 2.45, z: -1.6 },
        { x: -2.2, z: -1.6 },
        { x: -7.4, z: -3.4 },
        { x: -11.6, z: -3.9 },
        { x: -15.3, z: -3.4 },
    ],
    /** West to the fish basket's path, then along the cannery's south side. */
    doorToCannerySouth: [
        { x: 2.45, z: -1.6 },
        { x: -2.2, z: -1.6 },
        { x: -6.9, z: -3 },
        { x: -7.4, z: -0.1 },
    ],
} as const satisfies Record<string, readonly Point[]>;

export type RouteId = keyof typeof ROUTES;
