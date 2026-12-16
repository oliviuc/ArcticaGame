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
import { depositCash } from "@/game/features/economy";
import { acceptsResource, getCount, removeResource } from "@/game/features/inventory";
import {
    getBoothPoints,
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
        resource: "fish",
        order: 0,
        remaining: 0,
        waited: 0,
        promised: false,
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
    };
}

/** A bigger market draws customers more often. */
function spawnInterval(game: Game): number {
    return MARKET_LEVELS[getMarketLevel(game.store.getState())].spawnInterval;
}

/** Whether customers ask for `resource`: the counters sell it (the market's storage keeps it). */
function isOrderable(state: GameState, resource: ResourceId): boolean {
    return acceptsResource(state, MARKET_INVENTORY, resource);
}

/** What the next customer wants: one of the orderable goods, by their `orderShares`. */
function chooseOrder(game: Game): ResourceId {
    const state = game.store.getState();
    const shares = BALANCE.customers.orderShares;
    let total = 0;
    for (const resource of RESOURCE_IDS) {
        if (isOrderable(state, resource)) total += shares[resource];
    }
    let roll = game.rng.next() * total;
    for (const resource of RESOURCE_IDS) {
        if (!isOrderable(state, resource)) continue;
        roll -= shares[resource];
        if (roll < 0) return resource;
    }
    return "fish";
}

/**
 * Built booth with room in line; prefers short queues and booths someone operates, and shuns
 * them all while the market is out of what the customer wants. Customers come whether or not
 * anyone is at the market.
 */
function chooseBooth(game: Game, resource: ResourceId): BoothId | null {
    const { queues } = game.world.customers;
    const state = game.store.getState();
    let best: BoothId | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    const stock = getCount(state, MARKET_INVENTORY, resource);
    for (const booth of BOOTH_IDS) {
        if (!isBoothBuilt(state, booth)) continue;
        const length = queues[booth].length;
        if (length >= BALANCE.customers.maxQueue) continue;
        const { emptyBoothPenalty, choiceJitter } = BALANCE.customers;
        const unavailable = !isBoothOpen(game, booth) || stock <= 0;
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
    const resource = chooseOrder(game);
    const line = world.waitingLine;
    const booth = line.length === 0 ? chooseBooth(game, resource) : null;
    const capacity = linePlacesNow(game.store.getState()).length;
    if (!booth && line.length >= capacity) return false;
    customer.serial = world.nextSerial++;
    customer.resource = resource;
    customer.order = game.rng.int(BALANCE.customers.orderMin, BALANCE.customers.orderMax);
    customer.remaining = customer.order;
    customer.waited = 0;
    customer.promised = false;
    customer.x = customer.prevX = entrance.x;
    customer.z = customer.prevZ = entrance.z;
    customer.heading = customer.prevHeading = Math.PI; // walking north, up the road
    if (booth) {
        const level = getMapLevel(game.store.getState());
        joinQueue(game, customer, booth, APPROACH_ROUTES[level][booth], 0);
        return true;
    }
    customer.phase = "waiting";
    customer.route = NO_ROUTE; // a new route to the line's end, whatever their last one was
    walkToLinePlace(game, customer, line.length);
    line.push(customer.slot);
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
        const booth = chooseBooth(game, first.resource);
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

function moveCustomer(customer: CustomerEntity, dt: number): void {
    const speed = BALANCE.customers.walkSpeed;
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
            if (followRoute(customer, speed, dt)) customer.phase = "inactive";
            return;
        case "inactive":
            return;
    }
}

function leaveQueue(game: Game, booth: BoothId): void {
    const world = game.world.customers;
    const level = getMapLevel(game.store.getState());
    const queue = world.queues[booth];
    const slot = queue.shift();
    const customer = slot === undefined ? undefined : world.slots[slot];
    if (customer) {
        customer.phase = "leaving";
        setRoute(customer, EXIT_ROUTES[level][booth], exit.x, exit.z);
    }
    for (let i = 0; i < queue.length; i++) {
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
        // Every counter sells from the market's one storage, the shelves behind them.
        const stock = getCount(game.store.getState(), MARKET_INVENTORY, front.resource);
        if (!operated || stock <= 0) {
            world.serveTimers[booth] = 0;
            if (!operated && !front.promised) {
                front.waited += dt;
                if (front.waited >= BALANCE.customers.patienceSeconds) leaveQueue(game, booth);
            }
            continue;
        }
        world.serveTimers[booth] += dt;
        if (world.serveTimers[booth] < BOOTH_TYPE.transactionSeconds) continue;
        world.serveTimers[booth] = 0;
        const quantity = Math.min(front.remaining, stock);
        if (!removeResource(game, MARKET_INVENTORY, front.resource, quantity).ok) continue;
        const money = quantity * RESOURCES[front.resource].sellPrice;
        // The payment lands on the booth's cash pile; the player collects it from there.
        depositCash(game, BOOTHS[booth].cashPile, money);
        front.remaining -= quantity;
        game.events.emit("saleCompleted", {
            booth,
            from: MARKET_INVENTORY,
            customerSlot: front.slot,
            resource: front.resource,
            quantity,
            money,
        });
        if (front.remaining === 0) leaveQueue(game, booth);
    }
}

export function customersSystem(game: Game, dt: number): void {
    for (const customer of game.world.customers.slots) {
        if (customer.phase !== "inactive") beginStep(customer);
    }
    stepWaitingLine(game);
    stepSpawning(game, dt);
    for (const customer of game.world.customers.slots) {
        moveCustomer(customer, dt);
        if (customer.phase === "inactive") continue;
        const foot = takeStride(customer, BALANCE.strideLength);
        if (foot) game.events.emit("personStepped", { foot, x: customer.x, z: customer.z });
    }
    stepServing(game, dt);
}

/** 0..1 progress of the booth's running transaction, for the counter progress ring. */
export function getServeProgress(game: Game, booth: BoothId): number {
    return game.world.customers.serveTimers[booth] / BOOTH_TYPE.transactionSeconds;
}

export function countActiveCustomers(game: Game): number {
    let count = 0;
    for (const customer of game.world.customers.slots) if (customer.phase !== "inactive") count++;
    return count;
}
