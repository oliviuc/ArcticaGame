import { cupCredit } from "@/game/features/freight/cup";
import { FREIGHT } from "@/game/content/freight";
import { activePerk } from "@/game/features/freight";
import { BALANCE } from "@/game/content/balance";
import {
    BOOTH_IDS,
    BOOTH_TYPE,
    BOOTHS,
    MARKET_LEVELS,
    type BoothId,
} from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import { getMapLevelDef, type MapLevel } from "@/game/content/mapLevels";
import { RESOURCE_IDS, RESOURCES, type ResourceId } from "@/game/content/resources";
import type { Point } from "@/game/core/math/vec2";
import {
    beginStep,
    createRouteWalker,
    followRoute,
    isAtTarget,
    moveTowards,
    NO_ROUTE,
    setRoute,
    takeStride,
} from "@/game/core/movement/mover";
import { recordFrom } from "@/game/core/records";
import { depositCash, getTotalEarned } from "@/game/features/economy";
import { acceptsResource, getCount, removeResource } from "@/game/features/inventory";
import {
    getBoothPoints,
    getBoothRuntime,
    getMarketLevel,
    getQueueSlotZ,
    isBoothBuilt,
    isBoothOpen,
    isBoothOperated,
    MARKET_INVENTORY,
} from "@/game/features/marketplace";
import { getMapLevel } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { GameState } from "@/game/state/gameState";
import type { CustomerEntity, CustomersWorld } from "@/game/state/gameWorld";
import { getLinePlaces, getLineZ, type LinePlace } from "./waitingLine";

const { entrance, exit, enterLaneZ, exitLaneZ } = MAP.customerRoad;

type BoothRoutes = Readonly<Record<BoothId, readonly Point[]>>;

/**
 * Static paths per map level (the market moves with it) and booth, so moving customers never
 * allocate. They go through the gate in the south fence (MAP.gate): in up the road, then
 * along a stretch at `z` to under the counter.
 */
const inRoutesAt = (level: MapLevel, z: number): BoothRoutes =>
    recordFrom(BOOTH_IDS, (booth) => [
        entrance,
        { x: entrance.x, z },
        { x: getBoothPoints(level, booth).front.x, z },
    ]);
const approachRoutesAt = (level: MapLevel): BoothRoutes =>
    inRoutesAt(level, enterLaneZ + getMapLevelDef(level).marketShift.z);
const APPROACH_ROUTES: { readonly [L in MapLevel]: BoothRoutes } = {
    1: approachRoutesAt(1),
    2: approachRoutesAt(2),
};
/** The same way in from the waiting line, which has its own stretch (`getLineZ`). */
const LINE_ROUTES: { readonly [L in MapLevel]: BoothRoutes } = {
    1: inRoutesAt(1, getLineZ(1)),
    2: inRoutesAt(2, getLineZ(2)),
};
/** The waypoint of a way in where the waiting line turns its corner. */
const LINE_CORNER_INDEX = 1;
/** From this waypoint of an approach route on, a customer is inside the fence, on the lane. */
const APPROACH_LANE_INDEX = 2;

const exitRoutesAt = (level: MapLevel): BoothRoutes => {
    const laneZ = exitLaneZ + getMapLevelDef(level).marketShift.z;
    return recordFrom(BOOTH_IDS, (booth) => {
        const lane = getBoothPoints(level, booth).exitLane;
        return [lane, { x: lane.x, z: laneZ }, { x: exit.x, z: laneZ }];
    });
};
const EXIT_ROUTES: { readonly [L in MapLevel]: BoothRoutes } = {
    1: exitRoutesAt(1),
    2: exitRoutesAt(2),
};
/** Past this many waypoints of an exit route, a customer is back on the road out. */
const EXIT_ROAD_INDEX = 3;

function createCustomer(slot: number): CustomerEntity {
    return {
        ...createRouteWalker(entrance.x, entrance.z),
        slot,
        serial: 0,
        phase: "inactive",
        booth: "booth_1",
        queueIndex: 0,
        order: recordFrom(RESOURCE_IDS, () => 0),
        remaining: recordFrom(RESOURCE_IDS, () => 0),
        waited: 0,
        promised: false,
        vip: false,
        leaveBy: Number.POSITIVE_INFINITY,
        servedAt: Number.NEGATIVE_INFINITY,
    };
}

export function createCustomersWorld(): CustomersWorld {
    return {
        slots: Array.from({ length: BALANCE.customers.maxActive }, (_, i) => createCustomer(i)),
        // Start "due" so the first customer appears as soon as a booth opens.
        spawnTimer: Number.POSITIVE_INFINITY,
        nextSerial: 1,
        queues: recordFrom(BOOTH_IDS, () => []),
        waitingLine: [],
        serveTimers: recordFrom(BOOTH_IDS, () => 0),
        streak: 0,
        streakAt: 0,
        streakTips: 0,
        rushSales: 0,
        rushUntil: 0,
    };
}

/** Rush hour is on: customers pour in (`BALANCE.customers.rush`). */
export function isRushHour(game: Game): boolean {
    return game.world.time < game.world.customers.rushUntil;
}

/** Seconds of rush hour left, 0 when there is none. */
export function getRushSecondsLeft(game: Game): number {
    return Math.max(0, game.world.customers.rushUntil - game.world.time);
}

/** A bigger market draws customers more often, and rush hour far more often still. */
function spawnInterval(game: Game): number {
    const interval = MARKET_LEVELS[getMarketLevel(game.store.getState())].spawnInterval;
    return isRushHour(game) ? interval * BALANCE.customers.rush.spawnFactor : interval;
}

/** The player's run of sales served in person, 0 when they have none going. */
export function getSaleStreak(game: Game): number {
    return game.world.customers.streak;
}

/** How many more sales in the market's streak ring in rush hour. */
export function getSalesToRush(game: Game): number {
    return BALANCE.customers.streak.rushEvery - game.world.customers.rushSales;
}

/** What a sale in a streak of `streak` sales (this one counted) tips, in or out of rush hour. */
export function streakTip(streak: number, rush: boolean): number {
    const { salesPerTip, maxTip } = BALANCE.customers.streak;
    const tip = Math.min(maxTip, Math.floor(streak / salesPerTip));
    return rush ? tip * BALANCE.customers.rush.tipFactor : tip;
}

/** The VIP customer about right now (there is never more than one), or null. */
export function findVip(game: Game): CustomerEntity | null {
    for (const customer of game.world.customers.slots) {
        if (customer.vip && customer.phase !== "inactive") return customer;
    }
    return null;
}

/**
 * Whether the next newcomer is a VIP: none before the first sale (the first customers teach the
 * loop), never two at once, else by chance.
 */
function rollVip(game: Game): boolean {
    if (getTotalEarned(game.store.getState()) === 0 || findVip(game)) return false;
    return game.rng.next() < BALANCE.customers.vip.chance;
}

/** Whether customers ask for `resource`: the counters sell it (the market's storage keeps it). */
function isOrderable(state: GameState, resource: ResourceId): boolean {
    return acceptsResource(state, MARKET_INVENTORY, resource);
}

/** Units of every good a customer asked for, or still wants. */
export function countUnits(goods: Readonly<Record<ResourceId, number>>): number {
    let total = 0;
    for (const resource of RESOURCE_IDS) total += goods[resource];
    return total;
}

/** How many of `weights` (index 0: one, 1: two, ...) comes up, by weight. */
function rollCount(game: Game, weights: readonly number[]): number {
    let total = 0;
    for (const weight of weights) total += weight;
    let roll = game.rng.next() * total;
    for (let i = 0; i < weights.length; i++) {
        roll -= weights[i] ?? 0;
        if (roll < 0) return i + 1;
    }
    return 1;
}

/** One more good on sale that isn't in the order yet, by `orderShares`; null if none is left. */
function pickNewGood(game: Game, order: Record<ResourceId, number>): ResourceId | null {
    const state = game.store.getState();
    const shares = BALANCE.customers.orderShares;
    let total = 0;
    for (const resource of RESOURCE_IDS) {
        if (order[resource] === 0 && isOrderable(state, resource)) total += shares[resource];
    }
    let roll = game.rng.next() * total;
    for (const resource of RESOURCE_IDS) {
        if (order[resource] > 0 || !isOrderable(state, resource) || shares[resource] <= 0) continue;
        roll -= shares[resource];
        if (roll < 0) return resource;
    }
    return null;
}

/**
 * Fills in what a newcomer wants: a mix of goods on sale, a few of each
 * (`BALANCE.customers.order`). A VIP wants every good on sale, up to the limit, and more of each.
 */
function rollOrder(game: Game, customer: CustomerEntity): void {
    const { order: rules, vip } = BALANCE.customers;
    for (const resource of RESOURCE_IDS) customer.order[resource] = 0;
    const goods = customer.vip ? rules.maxGoods : rollCount(game, rules.goodsWeights);
    const least = customer.vip ? vip.minEach : 1;
    for (let i = 0; i < goods; i++) {
        const resource = pickNewGood(game, customer.order);
        if (!resource) break;
        customer.order[resource] = game.rng.int(least, rules.maxEach);
    }
    // Nothing on sale yet: fish, the market's first good.
    if (countUnits(customer.order) === 0) customer.order.fish = game.rng.int(least, rules.maxEach);
    for (const resource of RESOURCE_IDS) customer.remaining[resource] = customer.order[resource];
}

/** The first good the customer still wants that the market has in stock, or null. */
function nextGoodInStock(state: GameState, customer: CustomerEntity): ResourceId | null {
    for (const resource of RESOURCE_IDS) {
        if (customer.remaining[resource] > 0 && getCount(state, MARKET_INVENTORY, resource) > 0)
            return resource;
    }
    return null;
}

/**
 * Built booth with room in line; prefers short queues and booths someone operates, and shuns
 * them all while the market has none of what the customer wants. Customers come whether or not
 * anyone is at the market.
 */
function chooseBooth(game: Game, customer: CustomerEntity): BoothId | null {
    const { queues } = game.world.customers;
    const state = game.store.getState();
    let best: BoothId | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    const inStock = nextGoodInStock(state, customer) !== null;
    for (const booth of BOOTH_IDS) {
        if (!isBoothBuilt(state, booth)) continue;
        const length = queues[booth].length;
        if (length >= BALANCE.customers.maxQueue) continue;
        const { emptyBoothPenalty, choiceJitter } = BALANCE.customers;
        const unavailable = !isBoothOpen(game, booth) || !inStock;
        const score =
            length + (unavailable ? emptyBoothPenalty : 0) + game.rng.next() * choiceJitter;
        if (score < bestScore) {
            bestScore = score;
            best = booth;
        }
    }
    return best;
}

function findFreeSlot(world: CustomersWorld): CustomerEntity | null {
    for (const customer of world.slots) if (customer.phase === "inactive") return customer;
    return null;
}

/** The waiting line's places for the counters built now. */
function linePlacesNow(state: GameState): readonly LinePlace[] {
    const counters = BOOTH_IDS.filter((booth) => isBoothBuilt(state, booth)).length;
    return getLinePlaces(getMapLevel(state), counters);
}

/** Sends a customer to the end of a booth's queue, along `route` from waypoint `from` on. */
function joinQueue(
    game: Game,
    customer: CustomerEntity,
    booth: BoothId,
    route: readonly Point[],
    from: number,
): void {
    const level = getMapLevel(game.store.getState());
    const queue = game.world.customers.queues[booth];
    customer.phase = "approaching";
    customer.booth = booth;
    customer.queueIndex = queue.length;
    setRoute(
        customer,
        route,
        getBoothPoints(level, booth).front.x,
        getQueueSlotZ(level, booth, customer.queueIndex),
    );
    customer.routeIndex = from;
    queue.push(customer.slot);
}

/**
 * Sends a waiting customer to their place `index` in the line, through the line's turns when
 * their way there changes (joining it, stepping round a turn, the map growing).
 */
function walkToLinePlace(game: Game, customer: CustomerEntity, index: number): void {
    const place = linePlacesNow(game.store.getState())[index];
    if (!place) return;
    customer.queueIndex = index;
    if (customer.route === place.route) {
        customer.targetX = place.x;
        customer.targetZ = place.z;
    } else {
        setRoute(customer, place.route, place.x, place.z);
    }
}

/**
 * A newcomer appears down the road, out of sight, and heads for a booth's queue, or for the end
 * of the waiting line while every queue is full. Nobody jumps that line: while anyone waits in
 * it, newcomers join its end. False when there is no room even there (or no free slot).
 */
function trySpawn(game: Game): boolean {
    const world = game.world.customers;
    const customer = findFreeSlot(world);
    if (!customer) return false;
    const line = world.waitingLine;
    const capacity = linePlacesNow(game.store.getState()).length;
    if (line.length > 0 && line.length >= capacity) return false;
    customer.vip = rollVip(game);
    rollOrder(game, customer);
    const booth = line.length === 0 ? chooseBooth(game, customer) : null;
    if (!booth && line.length >= capacity) {
        customer.vip = false;
        return false;
    }
    customer.serial = world.nextSerial++;
    customer.leaveBy = customer.vip
        ? game.world.time + BALANCE.customers.vip.timeLimit
        : Number.POSITIVE_INFINITY;
    customer.waited = 0;
    customer.promised = false;
    customer.servedAt = Number.NEGATIVE_INFINITY;
    customer.x = customer.prevX = entrance.x;
    customer.z = customer.prevZ = entrance.z;
    customer.heading = customer.prevHeading = Math.PI; // walking north, up the road
    if (booth) {
        const level = getMapLevel(game.store.getState());
        joinQueue(game, customer, booth, APPROACH_ROUTES[level][booth], 0);
    } else {
        customer.phase = "waiting";
        customer.route = NO_ROUTE; // a new route to the line's end, whatever their last one was
        walkToLinePlace(game, customer, line.length);
        line.push(customer.slot);
    }
    if (customer.vip)
        game.events.emit("vipArrived", {
            customerSlot: customer.slot,
            seconds: BALANCE.customers.vip.timeLimit,
        });
    return true;
}

/**
 * While a booth's queue has room, the first in the waiting line walks on in to it, wherever they
 * are on the way to the line's first place, and everyone behind steps up a place.
 */
function stepWaitingLine(game: Game): void {
    const world = game.world.customers;
    const line = world.waitingLine;
    const level = getMapLevel(game.store.getState());
    for (;;) {
        const first = world.slots[line[0] ?? -1];
        if (!first) return;
        const booth = chooseBooth(game, first);
        if (!booth) return;
        line.shift();
        // Along the line's stretch to under the counter, round the corner first if still short.
        const short = first.routeIndex < first.route.length;
        const from = short ? LINE_CORNER_INDEX : APPROACH_LANE_INDEX;
        joinQueue(game, first, booth, LINE_ROUTES[level][booth], from);
        for (let i = 0; i < line.length; i++) {
            const next = world.slots[line[i] ?? -1];
            if (next) walkToLinePlace(game, next, i);
        }
    }
}

function stepSpawning(game: Game, dt: number): void {
    const world = game.world.customers;
    const interval = spawnInterval(game);
    world.spawnTimer = Math.min(world.spawnTimer + dt, interval);
    if (world.spawnTimer >= interval && trySpawn(game)) world.spawnTimer -= interval;
}

function moveCustomer(customer: CustomerEntity, speed: number, dt: number): void {
    switch (customer.phase) {
        case "approaching":
            if (followRoute(customer, speed, dt)) {
                customer.phase = "queued";
                customer.heading = Math.PI; // face the counter (-z)
            }
            return;
        case "waiting":
            // To their place in line, through its turns; they stand facing up it, as they walked.
            if (!isAtTarget(customer)) followRoute(customer, speed, dt);
            return;
        case "queued":
            if (!isAtTarget(customer)) {
                moveTowards(customer, customer.targetX, customer.targetZ, speed * dt);
                if (isAtTarget(customer)) customer.heading = Math.PI;
            }
            return;
        case "leaving":
            if (followRoute(customer, speed, dt)) {
                customer.phase = "inactive";
                customer.vip = false;
                customer.leaveBy = Number.POSITIVE_INFINITY;
            }
            return;
        case "inactive":
            return;
    }
}

/** The way back down the road from the waiting line, out of sight. */
const ROAD_OUT: readonly Point[] = [entrance];

/** The customer at `index` in a booth's queue leaves the market; those behind step up. */
function leaveQueue(game: Game, booth: BoothId, index = 0): void {
    const world = game.world.customers;
    const level = getMapLevel(game.store.getState());
    const queue = world.queues[booth];
    const slot = queue.splice(index, 1)[0];
    const customer = slot === undefined ? undefined : world.slots[slot];
    if (customer) {
        customer.phase = "leaving";
        setRoute(customer, EXIT_ROUTES[level][booth], exit.x, exit.z);
    }
    for (let i = index; i < queue.length; i++) {
        const next = world.slots[queue[i] ?? -1];
        if (!next) continue;
        next.queueIndex = i;
        next.targetZ = getQueueSlotZ(level, booth, i);
    }
}

/**
 * Whether a customer is at the market (in a queue, or on the lanes to and from it), and so
 * moves with it, rather than out on the road.
 */
export function isCustomerAtMarket(customer: CustomerEntity): boolean {
    if (customer.phase === "inactive" || customer.phase === "waiting") return false;
    return customer.phase === "leaving"
        ? customer.routeIndex < EXIT_ROAD_INDEX
        : customer.phase === "queued" || customer.routeIndex >= APPROACH_LANE_INDEX;
}

/**
 * The map grew from `from` and the market moved: everyone at it (in a
 * queue, or on the lanes to and from it) moves with it, and whoever is on the road walks on to
 * where their counter stands now. Those waiting walk on to their place in the line there.
 */
export function moveCustomersWithMarket(game: Game, from: MapLevel): void {
    const level = getMapLevel(game.store.getState());
    const to = getMapLevelDef(level).marketShift;
    const was = getMapLevelDef(from).marketShift;
    for (const customer of game.world.customers.slots) {
        if (customer.phase === "inactive") continue;
        if (customer.phase === "waiting") {
            walkToLinePlace(game, customer, customer.queueIndex);
            continue;
        }
        const leaving = customer.phase === "leaving";
        if (isCustomerAtMarket(customer)) {
            customer.x += to.x - was.x;
            customer.prevX += to.x - was.x;
            customer.z += to.z - was.z;
            customer.prevZ += to.z - was.z;
        }
        if (leaving) {
            customer.route = EXIT_ROUTES[level][customer.booth];
            continue;
        }
        if (customer.phase === "approaching") {
            const fromLine = customer.route === LINE_ROUTES[from][customer.booth];
            customer.route = (fromLine ? LINE_ROUTES : APPROACH_ROUTES)[level][customer.booth];
        }
        customer.targetX = getBoothPoints(level, customer.booth).front.x;
        customer.targetZ = getQueueSlotZ(level, customer.booth, customer.queueIndex);
    }
}

/**
 * Seconds one sale takes at the booth right now: the player, serving in person, is quicker than
 * a salesperson.
 */
export function getServeSeconds(game: Game, booth: BoothId): number {
    return getBoothRuntime(game, booth).playerOperating
        ? BOOTH_TYPE.playerTransactionSeconds
        : BOOTH_TYPE.transactionSeconds;
}

/**
 * A sale at any operated counter (the player's or a cashier's): it adds to the market's streak,
 * which pays a tip and, every so many sales, rings in rush hour. Returns the tip.
 */
function extendStreak(game: Game): number {
    const world = game.world.customers;
    const { rushEvery } = BALANCE.customers.streak;
    world.streak++;
    world.streakAt = game.world.time;
    // Rush hour is earned afresh each time: sales made during one don't count towards the next.
    if (!isRushHour(game) && ++world.rushSales >= rushEvery) {
        const { seconds } = BALANCE.customers.rush;
        world.rushSales = 0;
        world.rushUntil = game.world.time + seconds;
        game.events.emit("rushStarted", { seconds });
    }
    const tip = streakTip(world.streak, isRushHour(game));
    world.streakTips += tip;
    return tip;
}

/** Ends the streak once no sale has followed its last one in time, and rush hour on time. */
function stepStreak(game: Game): void {
    const world = game.world.customers;
    const { time } = game.world;
    if (world.streak > 0 && time - world.streakAt > BALANCE.customers.streak.graceSeconds) {
        game.events.emit("saleStreakEnded", { streak: world.streak, tips: world.streakTips });
        world.streak = 0;
        world.streakTips = 0;
        world.rushSales = 0;
    }
    if (world.rushUntil > 0 && time >= world.rushUntil) {
        world.rushUntil = 0;
        game.events.emit("rushEnded", {});
    }
}

/**
 * A VIP still not fully served by their deadline walks out, from wherever they are: the waiting
 * line, the way in or a queue (a sale running for them is dropped).
 */
function stepVipDeadline(game: Game): void {
    const vip = findVip(game);
    if (!vip || vip.phase === "leaving" || game.world.time < vip.leaveBy) return;
    const world = game.world.customers;
    if (vip.phase === "waiting") {
        const index = world.waitingLine.indexOf(vip.slot);
        if (index >= 0) world.waitingLine.splice(index, 1);
        for (let i = Math.max(index, 0); i < world.waitingLine.length; i++) {
            const next = world.slots[world.waitingLine[i] ?? -1];
            if (next) walkToLinePlace(game, next, i);
        }
        vip.phase = "leaving";
        setRoute(vip, ROAD_OUT, entrance.x, entrance.z);
    } else {
        const queue = world.queues[vip.booth];
        const index = queue.indexOf(vip.slot);
        if (index === 0) world.serveTimers[vip.booth] = 0;
        if (index >= 0) leaveQueue(game, vip.booth, index);
    }
    game.events.emit("vipLeft", { customerSlot: vip.slot });
}

/** Seconds until the VIP about walks out (0 once they have), or null while there is none. */
export function getVipSecondsLeft(game: Game): number | null {
    const vip = findVip(game);
    if (!vip || vip.phase === "leaving") return null;
    return Math.max(0, vip.leaveBy - game.world.time);
}

/** The customer waiting at the front of a booth's counter, or null. */
export function getFrontCustomer(game: Game, booth: BoothId): CustomerEntity | null {
    const world = game.world.customers;
    const front = world.slots[world.queues[booth][0] ?? -1];
    return front !== undefined && front.phase === "queued" && isAtTarget(front) ? front : null;
}

/**
 * Whether the counter can't sell the customer at its front anything: they still want goods,
 * and the market's storage has none of any of them.
 */
export function isFrontCustomerStuck(game: Game, booth: BoothId): boolean {
    const front = getFrontCustomer(game, booth);
    if (!front || countUnits(front.remaining) === 0) return false;
    return nextGoodInStock(game.store.getState(), front) === null;
}

/** True while a transaction is running at the booth (salespeople finish it before leaving). */
export function isBoothServing(game: Game, booth: BoothId): boolean {
    return game.world.customers.serveTimers[booth] > 0;
}

/**
 * Serves the customer at the front of each operated booth, one transaction at a time, with what
 * they asked for. Once someone behind the counter has seen them they wait for it however long it
 * takes; a customer nobody came to serve gives up after a while, so people keep coming and going
 * while the market is left alone.
 */
function stepServing(game: Game, dt: number): void {
    const world = game.world.customers;
    const state = game.store.getState();
    for (const booth of BOOTH_IDS) {
        const front = world.slots[world.queues[booth][0] ?? -1];
        const waiting =
            front !== undefined &&
            front.phase === "queued" &&
            isAtTarget(front) &&
            isBoothBuilt(state, booth);
        if (!front || !waiting) {
            world.serveTimers[booth] = 0;
            continue;
        }
        const operated = isBoothOperated(game, booth);
        if (operated) front.promised = true;
        // Every counter sells from the market's one storage, the shelves behind them: one good of
        // the order per transaction, the next the shelves have.
        const resource = nextGoodInStock(state, front);
        if (!operated || !resource) {
            world.serveTimers[booth] = 0;
            if (!operated && !front.promised) {
                front.waited += dt;
                if (front.waited >= BALANCE.customers.patienceSeconds) leaveQueue(game, booth);
            }
            continue;
        }
        world.serveTimers[booth] += dt;
        if (world.serveTimers[booth] < getServeSeconds(game, booth)) continue;
        world.serveTimers[booth] = 0;
        const stock = getCount(game.store.getState(), MARKET_INVENTORY, resource);
        const quantity = Math.min(front.remaining[resource], stock);
        if (!removeResource(game, MARKET_INVENTORY, resource, quantity).ok) continue;
        const price = Math.round(
            quantity *
                RESOURCES[resource].sellPrice *
                (activePerk(state) === "trade" ? FREIGHT.saleMultiplier : 1),
        );
        // Every sale counts towards the market's streak and tips, cashier's or player's.
        const tip = extendStreak(game);
        const money = price * (front.vip ? BALANCE.customers.vip.payMultiplier : 1) + tip;
        // The payment lands on the booth's cash pile; the player collects it from there.
        depositCash(game, BOOTHS[booth].cashPile, money);
        front.remaining[resource] -= quantity;
        cupCredit(game, "orders", quantity);
        front.servedAt = game.world.time;
        game.events.emit("saleCompleted", {
            booth,
            from: MARKET_INVENTORY,
            customerSlot: front.slot,
            resource,
            quantity,
            money,
            tip,
            streak: world.streak,
            vip: front.vip,
        });
        if (countUnits(front.remaining) === 0) leaveQueue(game, booth);
    }
}

export function customersSystem(game: Game, dt: number): void {
    for (const customer of game.world.customers.slots) {
        if (customer.phase !== "inactive") beginStep(customer);
    }
    stepStreak(game);
    stepWaitingLine(game);
    stepSpawning(game, dt);
    const { walkSpeed, rush } = BALANCE.customers;
    const speed = isRushHour(game) ? walkSpeed * rush.walkFactor : walkSpeed;
    for (const customer of game.world.customers.slots) {
        moveCustomer(customer, speed, dt);
        if (customer.phase === "inactive") continue;
        const foot = takeStride(customer, BALANCE.strideLength);
        if (foot) game.events.emit("personStepped", { foot, x: customer.x, z: customer.z });
    }
    stepVipDeadline(game);
    stepServing(game, dt);
}

/** 0..1 progress of the booth's running transaction, for the counter progress ring. */
export function getServeProgress(game: Game, booth: BoothId): number {
    return Math.min(game.world.customers.serveTimers[booth] / getServeSeconds(game, booth), 1);
}

export function countActiveCustomers(game: Game): number {
    let count = 0;
    for (const customer of game.world.customers.slots) if (customer.phase !== "inactive") count++;
    return count;
}
