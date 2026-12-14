/** Seconds to catch a fish. */
const CATCH_SECONDS = 1.5;

/**
 * Global tuning numbers that don't belong to one building, worker or purchase.
 * Everything here is in seconds, metres, metres/second or money.
 */
export const BALANCE = {
    simulation: {
        stepsPerSecond: 20,
        /** Frame deltas above this are clamped (tab switches, hitches). */
        maxFrameDelta: 0.25,
        maxStepsPerFrame: 5,
    },
    player: {
        walkSpeed: 5,
        /**
         * The player's bag holds up to this many of each good, each apart from the others: 10
         * fish and 10 logs at once. (Employees' bags are shared by every good.)
         */
        carryPerGood: 10,
        fishingInterval: CATCH_SECONDS,
        /** Fish caught every `fishingInterval`. */
        catchAmount: 1,
        /** Collision radius against buildings. */
        radius: 0.45,
        /** Joystick/keyboard input below this strength counts as standing still. */
        moveDeadzone: 0.05,
    },
    /**
     * A hired fisherman drops out of the sky at their hire stop: they touch down after
     * `landSeconds` and set off after `arrivalSeconds`. Landing shoves a player standing there
     * out to `push.distance` metres from the spot, over `push.seconds`.
     */
    hiring: { landSeconds: 0.7, arrivalSeconds: 1.7, push: { distance: 1.7, seconds: 0.2 } },
    /** Metres anyone walks between footsteps (one foot at a time). */
    strideLength: 1.3,
    /** One unit moves between inventories every `interval` seconds. */
    transfers: { interval: 0.1 },
    /** Time the player must stand on a storage pad before it reacts. */
    padStartDelay: 0.3,
    purchases: {
        /**
         * The player must stand still on a pay plate this long (it visibly loads) before any
         * money moves, so walking across one never buys by accident.
         */
        holdSeconds: 0.5,
        /** A full price drains in about this many seconds (at least $1 per step). */
        fillSeconds: 1.6,
    },
    customers: {
        orderMin: 1,
        orderMax: 3,
        maxQueue: 5,
        /** At the front of a counter nobody operates, a customer gives up and leaves after this long. */
        patienceSeconds: 5,
        /**
         * The pool of customers. Never what stops them coming: measured, at most 63 are about at
         * once (map level 2, top market, both counters serving through a full waiting line while
         * those served walk out).
         */
        maxActive: 70,
        walkSpeed: 3,
        /** Choosing a counter: queue length, plus this for one closed or out of their good... */
        emptyBoothPenalty: 1.5,
        /** ...plus up to this much randomness, so equal counters share customers. */
        choiceJitter: 0.1,
        /** How often each good is asked for, relative to the others on sale. */
        orderShares: { fish: 2, log: 1 },
    },
    /** Chopping the forest's trees (map level 2). */
    forest: {
        /** One complete pass of the player's orbiting axes. */
        chopSeconds: 0.6,
        /** Overflow can be walked over until it fades from the snow. */
        dropLifetime: 30,
        pickupRadius: 1.45,
        dropDistance: 1.05,
        dropSpread: 0.44,
        logsPerTree: 2,
        /** One orbiting axe per hit, for the player and lumberjacks alike. */
        chopHits: 3,
        /** A felled tree leaves a stump that grows back into a tree after this long. */
        regrowSeconds: 180,
        /** Gap from the player's edge to a trunk that the blades can bridge. */
        chopReach: 2.1,
    },
    cash: {
        /** The player picks up a cash pile's money within this distance of its centre. */
        collectRadius: 1.3,
        /**
         * A pile empties in `min + amount * perDollar` seconds, at most `max`, so big piles
         * take a little longer (and sound better) without ever being slow.
         */
        collectSeconds: { min: 0.35, perDollar: 0.003, max: 1.2 },
    },
    /** Sim seconds between automatic saves. */
    autosaveInterval: 3,
} as const;

/** Length of one fixed simulation step, in seconds. */
export const STEP_SECONDS = 1 / BALANCE.simulation.stepsPerSecond;
