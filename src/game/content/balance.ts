/** Seconds to catch a fish. */
const CATCH_SECONDS = 2.25;

/**
 * Global tuning numbers that don't belong to one building, worker or purchase.
 * Everything here is in seconds, metres, metres/second or money.
 */
export const BALANCE = {
    skill: {
        chainSeconds: 3.25,
        maxBonus: 5,
    },
    craft: {
        reach: 4.25,
        // As a fraction of the entire batch, including the inbound hop.
        start: { grill: 0.54, cannery: 0.45 },
        width: 0.25,
    },
    simulation: {
        stepsPerSecond: 20,
        /** Frame deltas above this are clamped (tab switches, hitches). */
        maxFrameDelta: 0.25,
        maxStepsPerFrame: 5,
    },
    player: {
        walkSpeed: 5,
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
        health: { max: 10, regenDelay: 3.5, regenPerSecond: 2, faintSeconds: 1.6 },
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
        /**
         * What one customer asks for: a mix of up to `maxGoods` different goods on sale (one,
         * two or three by `goodsWeights`, so small orders are the most common), 1..`maxEach` of
         * each.
         */
        order: { maxGoods: 3, maxEach: 3, goodsWeights: [3, 2, 1] },
        maxQueue: 5,
        /** At the front of a counter nobody operates, a customer gives up and leaves after this long. */
        patienceSeconds: 5,
        /**
         * The pool of customers. Never what stops them coming: measured, at most 72 are about at
         * once (map level 2, top market, the player serving one counter and a cashier the other
         * through back-to-back rush hours and a full waiting line while those served walk out).
         */
        maxActive: 80,
        walkSpeed: 3,
        /** Choosing a counter: queue length, plus this for one closed or out of their good... */
        emptyBoothPenalty: 1.5,
        /** ...plus up to this much randomness, so equal counters share customers. */
        choiceJitter: 0.1,
        /** How often each good is asked for, relative to the others on sale (0: never sold). */
        orderShares: { fish: 2, log: 1, meat: 0, steak: 2, metal: 0, can: 2 },
        /**
         * Selling is a game: every sale (one customer's transaction, whatever it holds) at any
         * operated counter, the player's or a cashier's, within `graceSeconds` of the last one
         * adds to the market's streak, and each pays a tip on top of the price, $1 more for every
         * `salesPerTip` sales in the streak, up to `maxTip`. Every `rushEvery` sales of one
         * streak made outside rush hour ring one in (`rush`).
         */
        streak: { graceSeconds: 2.5, salesPerTip: 3, maxTip: 3, rushEvery: 12 },
        /**
         * VIPs are part of the market from the start (nothing to buy): once the first sale is
         * made, `chance` of each newcomer is one, one at a time. They want as many different goods
         * as are on sale (up to `order.maxGoods`), `minEach`..`order.maxEach` of each, and pay
         * `payMultiplier` times the price, but only give the market `timeLimit` seconds from
         * setting off: whatever is still unserved by then, they walk out.
         */
        vip: { chance: 0.12, minEach: 2, payMultiplier: 3, timeLimit: 40 },
        /**
         * Rush hour, for `seconds`: customers arrive `spawnFactor` of the market's interval apart
         * and walk `walkFactor` as fast, and the streak's tips are multiplied by `tipFactor`.
         */
        rush: { seconds: 12, spawnFactor: 0.4, walkFactor: 1.35, tipFactor: 2 },
    },
    /**
     * Goods on the snow: every log the player fells, and the meat and metal that a full bag
     * has no room for. They land `distance` beyond the edge of what broke (fanned `spread`
     * radians apart) and lie `lifetime` seconds. They fly into the player's bag from within
     * `pickupRadius` once they have lain `settle` seconds (the burst and the bounce), one every
     * `pickupInterval`, oldest first.
     */
    groundLoot: {
        lifetime: 30,
        settle: 0.4,
        pickupRadius: 4.5,
        pickupInterval: 0.1,
        distance: 1.15,
        spread: 0.44,
    },
    /** Chopping the forest's trees (map level 2). */
    forest: {
        /** Felling one tree: `chopHits` axe blows, evenly spread over this. */
        chopSeconds: 0.9,
        logsPerTree: 2,
        /** Axe blows that fell a tree, for the player and lumberjacks alike. */
        chopHits: 3,
        /** A felled tree leaves a stump that grows back into a tree after this long. */
        regrowSeconds: 180,
        /** Gap from the player's edge to a trunk that the axe can bridge. */
        chopReach: 1.1,
        /**
         * The TIMBER chain: every tree the player fells within `window` seconds of the last one
         * adds to it. Each tree in the chain makes their axe `speedPerTree` faster, up to
         * `maxSpeedBonus`, and every `milestone` trees pay `bonusPerTier` times the milestones
         * reached so far, up to `maxBonus`, straight into the wallet.
         */
        timber: {
            window: 2.5,
            milestone: 5,
            bonusPerTier: 4,
            maxBonus: 20,
            speedPerTree: 0.02,
            maxSpeedBonus: 0.3,
        },
        /**
         * Golden pines: `share` of the trees (rolled again whenever one grows back) wear a gold
         * star. Felling one bursts into `logs` logs and pays `cash` into the wallet. Lumberjacks
         * leave them for the player.
         */
        golden: { share: 0.04, logs: 6, cash: 30 },
    },
    /**
     * Fighting the polar bears after the grill opens with a big floating club: the player and
     * hunters swing at the nearest bear in reach whenever their bag has room for its meat, each
     * heavy swing a hit of 1, two hits a knockout. A bear goes for the player once they come near
     * it in the woods and gives up at the fence: it stops short of the club's reach, rears up
     * (the warning) and pounces. Getting clear in time makes it miss and leaves it winded; a
     * blow landed first stops the pounce. It is slower than the player, so walking off always
     * gets away.
     */
    hunting: {
        /** One heavy swing of the club, ending in a hit. */
        hitSeconds: 0.5,
        /** A bear's health: hits that knock it out (2.5 s of clubbing). */
        bearHealth: 5,
        meatPerBear: 4,
        /** Gap from the swinger's edge to a bear's edge that the club bridges. */
        reach: 1.3,
        /**
         * A bear counts as `bearRadius` round for clubs and bites, and is drawn `bearScale`
         * times its model's size; it squeezes between trunks and rocks as if only `bodyRadius`
         * round (half its width), or a big bear would wedge fast among the trees, and keeps
         * `fenceRadius` (half its length) clear of the fence, so its nose never pokes through.
         */
        bearRadius: 1.15,
        bodyRadius: 0.85,
        fenceRadius: 2.3,
        bearScale: 1.55,
        /** A knocked-out bear lumbers back onto its trail after this long. */
        respawnSeconds: 12,
        /**
         * Bears roam round their spot in a loop this many metres across (along x; z half as
         * much), once every `seconds`, slowing almost to a stop to sniff about twice a loop.
         */
        roam: { size: 7.2, seconds: 22 },
        /**
         * A bear goes for the player once they are within `aggroRadius` of it and within
         * `leash` of its trail centre; it gives up when they leave or faint.
         */
        aggroRadius: 5.5,
        leash: 12,
        /** Walking speeds (m/s): chasing the player, and back to its spot. */
        chaseSpeed: 3.4,
        returnSpeed: 1.8,
        /**
         * The bite. With the player's edge within `biteReach` of its own (further than the club
         * reaches) a bear stops and rears up for `biteSeconds`, then pounces up to `lunge` metres
         * at them: it lands, taking `biteDamage` of their health, if their edge is then within
         * `biteLand` of where it stood; else it misses. It catches its breath for `restSeconds`
         * after a bite and lies winded for `missSeconds` after a miss.
         */
        biteReach: 1.5,
        biteSeconds: 0.85,
        biteLand: 1.8,
        lunge: 1.7,
        biteDamage: 3,
        restSeconds: 0.7,
        missSeconds: 1.2,
        /**
         * A knocked-out bear's meat flies to the player's bag piece by piece: the first lands
         * after `first` seconds and the rest `apart` seconds apart (feedback only: the bag has it
         * all at once).
         */
        meatFlight: { first: 0.45, apart: 0.1 },
    },
    /**
     * Mining the ore rocks with a big floating pickaxe (map level 2): every swing at the
     * nearest rock in reach chips one metal off it, while the bag has room.
     */
    mining: {
        hitSeconds: 0.48,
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
