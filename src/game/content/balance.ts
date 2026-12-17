/** Seconds to catch a fish. */
const CATCH_SECONDS = 1.5;

/**
 * Global tuning numbers that don't belong to one building, worker or purchase.
 * Everything here is in seconds, metres, metres/second or money.
 */
export const BALANCE = {
    skill: {
        chainSeconds: 3.25,
        maxBonus: 5,
        bullseyeBonus: 4,
        bullseyeShare: 0.38,
        impactCooldown: 0.68,
        dashDamage: 3,
    },
    orders: {
        reach: 2.55,
        deliveriesPerFeast: 3,
        feastBonus: 60,
        requests: [
            { resource: "fish", amount: 4, price: 36 },
            { resource: "log", amount: 5, price: 32 },
            { resource: "steak", amount: 3, price: 65 },
            { resource: "can", amount: 3, price: 90 },
        ],
    },
    aurora: {
        capacity: 12,
        duration: 14,
        reward: 25,
        trailPrize: 100,
        speed: 1.25,
        points: { fish: 1, log: 1, meat: 2, metal: 2 },
    },
    simulation: {
        stepsPerSecond: 20,
        /** Frame deltas above this are clamped (tab switches, hitches). */
        maxFrameDelta: 0.25,
        maxStepsPerFrame: 5,
    },
    player: {
        walkSpeed: 5,
        dash: { speed: 15, seconds: 0.35, cooldown: 1.65 },
        /**
         * Time one pull per cast. Each cast's timing zone (`width` of the catch) lands at random
         * between `earliest` and `latest` (fractions of the catch). Consecutive perfect pulls land
         * a larger shoal.
         */
        reel: {
            width: 0.18,
            earliest: 0.3,
            latest: 0.92,
            double: 2,
            triple: 3,
            streakForTriple: 3,
        },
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
        /**
         * The player's health: bears' bites take it (`hunting.biteDamage`). It refills at
         * `regenPerSecond` once nothing has hurt them for `regenDelay`; at 0 they faint for
         * `faintSeconds` and wake up at home with full health, keeping what they carry.
         */
        health: { max: 10, regenDelay: 2.5, regenPerSecond: 3, faintSeconds: 1.6 },
    },
    /**
     * A new worker drops from the sky onto their hire pad: they touch down after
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
         * The pool of customers. Never what stops them coming: measured, at most 67 are about at
         * once (map level 2, top market, both counters serving through a full waiting line while
         * those served walk out).
         */
        maxActive: 70,
        walkSpeed: 3,
        /** Choosing a counter: queue length, plus this for one closed or out of their good... */
        emptyBoothPenalty: 1.5,
        /** ...plus up to this much randomness, so equal counters share customers. */
        choiceJitter: 0.1,
        /** How often each good is asked for, relative to the others on sale (0: never sold). */
        orderShares: { fish: 2, log: 1, meat: 0, steak: 2, metal: 0, can: 2 },
    },
    /** Chopping the forest's trees (map level 2). */
    forest: {
        /** Felling one tree: `chopHits` axe blows, evenly spread over this. */
        chopSeconds: 0.6,
        /** Overflow can be walked over until it fades from the snow. */
        dropLifetime: 30,
        pickupRadius: 1.45,
        dropDistance: 1.05,
        dropSpread: 0.44,
        logsPerTree: 2,
        /** Axe blows that fell a tree, for the player and lumberjacks alike. */
        chopHits: 2,
        /** A felled tree leaves a stump that grows back into a tree after this long. */
        regrowSeconds: 180,
        /** Gap from the player's edge to a trunk that the axe can bridge. */
        chopReach: 1.1,
    },
    /**
     * Fighting the polar bears after the grill opens with a big floating club: the
     * player and hunters swing at the nearest bear in reach whenever their bag has room for its
     * meat, each swing a hit of 1. A bear goes for the player once they come near it in the woods
     * and gives up at the fence. It is slower than the player, so walking off
     * always gets away. Quick fights, plenty of bears.
     */
    hunting: {
        /** One swing of the club, ending in a hit. */
        hitSeconds: 0.28,
        /** A bear's health: hits that knock it out. */
        bearHealth: 5,
        meatPerBear: 3,
        /** Gap from the swinger's edge to a bear's edge that the club bridges. */
        reach: 1.3,
        bearRadius: 0.75,
        /** A knocked-out bear lumbers back onto its trail after this long. */
        respawnSeconds: 10,
        /**
         * Bears roam round their spot in a loop this many metres across (along x; z half as
         * much), once every `seconds`, slowing almost to a stop to sniff about twice a loop.
         */
        roam: { size: 7.2, seconds: 22 },
        /** A hit bear reels back this far and stands dazed this long. */
        knockback: 0.35,
        dazeSeconds: 0.4,
        /**
         * A bear goes for the player once they are within `aggroRadius` of it and within
         * `leash` of its trail centre; it gives up when they leave or faint.
         */
        aggroRadius: 4.2,
        leash: 10,
        /** Walking speeds (m/s): chasing the player, and back to its spot. */
        chaseSpeed: 2.5,
        returnSpeed: 1.8,
        /**
         * Within `biteReach` of the player's edge a bear winds up a bite over `biteSeconds`,
         * which takes `biteDamage` of their health.
         */
        biteReach: 0.45,
        biteSeconds: 1.5,
        biteDamage: 1,
    },
    /**
     * Mining the ore rocks with a big floating pickaxe (map level 2): every swing at the
     * nearest rock in reach chips one metal off it, while the bag has room.
     */
    mining: {
        hitSeconds: 0.32,
        metalPerRock: 3,
        /** Gap from the miner's edge to a rock's edge that the pickaxe bridges. */
        reach: 1.3,
        /** A mined-out rock grows its ore back after this long. */
        regrowSeconds: 20,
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
