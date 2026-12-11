import { BALANCE } from "@/game/content/balance";
import { BOOTH_IDS, BOOTH_TYPE, BOOTHS, type BoothId } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import { RESOURCES } from "@/game/content/resources";
import type { Point } from "@/game/core/math/vec2";
import {
    beginStep,
    createRouteWalker,
    followRoute,
    isAtTarget,
    moveTowards,
    setRoute,
    takeStride,
} from "@/game/core/movement/mover";
import { recordFrom } from "@/game/core/records";
import { depositCash } from "@/game/features/economy";
import { boothInventoryId, getCount, removeResource } from "@/game/features/inventory";
import {
    countBuiltBooths,
    getBoothPoints,
    getQueueSlotZ,
    isBoothBuilt,
    isBoothOpen,
    isBoothOperated,
} from "@/game/features/marketplace";
import type { Game } from "@/game/state/game";
import type { CustomerEntity, CustomersWorld } from "@/game/state/gameWorld";

const { entrance, exit, enterLaneZ, exitLaneZ } = MAP.customerRoad;

/**
 * Static paths per booth, so moving customers never allocate. Both go through the gate in the
 * south fence (MAP.gate): in up the road and along the enter lane, out along the exit lane.
 */
const APPROACH_ROUTES = recordFrom(BOOTH_IDS, (booth): readonly Point[] => [
    entrance,
    { x: entrance.x, z: enterLaneZ },
    { x: getBoothPoints(booth).front.x, z: enterLaneZ },
]);

const EXIT_ROUTES = recordFrom(BOOTH_IDS, (booth): readonly Point[] => {
    const lane = getBoothPoints(booth).exitLane;
    return [lane, { x: lane.x, z: exitLaneZ }, { x: exit.x, z: exitLaneZ }];
});

function createCustomer(slot: number): CustomerEntity {
    return {
        ...createRouteWalker(entrance.x, entrance.z),
        slot,
        serial: 0,
        phase: "inactive",
        booth: "booth_1",
        queueIndex: 0,
        order: 0,
        remaining: 0,
        waited: 0,
    };
}

export function createCustomersWorld(): CustomersWorld {
    return {
        slots: Array.from({ length: BALANCE.customers.maxActive }, (_, i) => createCustomer(i)),
        // Start "due" so the first customer appears as soon as a booth opens.
        spawnTimer: Number.POSITIVE_INFINITY,
        nextSerial: 1,
        queues: recordFrom(BOOTH_IDS, () => []),
        serveTimers: recordFrom(BOOTH_IDS, () => 0),
    };
}

function spawnInterval(game: Game): number {
    const built = countBuiltBooths(game.store.getState());
    const table = BALANCE.customers.spawnIntervalByBooths;
    return table[Math.min(Math.max(built, 1), table.length) - 1] ?? table[0];
}

/**
 * Built booth with room in line; prefers short queues, booths someone operates and booths
 * that have stock. Customers come whether or not anyone is at the market.
 */
function chooseBooth(game: Game): BoothId | null {
    const { queues } = game.world.customers;
    const state = game.store.getState();
    let best: BoothId | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const booth of BOOTH_IDS) {
        if (!isBoothBuilt(state, booth)) continue;
        const length = queues[booth].length;
        if (length >= BALANCE.customers.maxQueue) continue;
        const stock = getCount(state, boothInventoryId(booth), "fish");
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

function trySpawn(game: Game): boolean {
    const world = game.world.customers;
    const customer = findFreeSlot(world);
    if (!customer) return false;
    const booth = chooseBooth(game);
    if (!booth) return false;
    const queue = world.queues[booth];
    customer.serial = world.nextSerial++;
    customer.phase = "approaching";
    customer.booth = booth;
    customer.queueIndex = queue.length;
    customer.order = game.rng.int(BALANCE.customers.orderMin, BALANCE.customers.orderMax);
    customer.remaining = customer.order;
    customer.waited = 0;
    customer.x = customer.prevX = entrance.x;
    customer.z = customer.prevZ = entrance.z;
    customer.heading = customer.prevHeading = Math.PI; // walking north, up the road
    setRoute(
        customer,
        APPROACH_ROUTES[booth],
        getBoothPoints(booth).front.x,
        getQueueSlotZ(booth, customer.queueIndex),
    );
    queue.push(customer.slot);
    return true;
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
    const queue = world.queues[booth];
    const slot = queue.shift();
    const customer = slot === undefined ? undefined : world.slots[slot];
    if (customer) {
        customer.phase = "leaving";
        setRoute(customer, EXIT_ROUTES[booth], exit.x, exit.z);
    }
    for (let i = 0; i < queue.length; i++) {
        const next = world.slots[queue[i] ?? -1];
        if (!next) continue;
        next.queueIndex = i;
        next.targetZ = getQueueSlotZ(booth, i);
    }
}

/** True while a transaction is running at the booth (salespeople finish it before leaving). */
export function isBoothServing(game: Game, booth: BoothId): boolean {
    return game.world.customers.serveTimers[booth] > 0;
}

/** Serves the customer at the front of each operated booth, one transaction at a time. */
function stepServing(game: Game, dt: number): void {
    const world = game.world.customers;
    const state = game.store.getState();
    for (const booth of BOOTH_IDS) {
        const front = world.slots[world.queues[booth][0] ?? -1];
        const inventory = boothInventoryId(booth);
        const stock = getCount(state, inventory, "fish");
        const ready =
            front !== undefined &&
            front.phase === "queued" &&
            isAtTarget(front) &&
            isBoothBuilt(state, booth) &&
            isBoothOperated(game, booth) &&
            stock > 0;
        if (!ready) {
            world.serveTimers[booth] = 0;
            // With nobody at the counter the line gives up one customer at a time, so people
            // keep coming and going.
            if (
                front &&
                front.phase === "queued" &&
                isAtTarget(front) &&
                !isBoothOperated(game, booth)
            ) {
                front.waited += dt;
                if (front.waited >= BALANCE.customers.patienceSeconds) leaveQueue(game, booth);
            }
            continue;
        }
        world.serveTimers[booth] += dt;
        if (world.serveTimers[booth] < BOOTH_TYPE.transactionSeconds) continue;
        world.serveTimers[booth] = 0;
        const quantity = Math.min(front.remaining, stock);
        if (!removeResource(game, inventory, "fish", quantity).ok) continue;
        const money = quantity * RESOURCES.fish.sellPrice;
        // The payment lands on the booth's cash pile; the player collects it from there.
        depositCash(game, BOOTHS[booth].cashPile, money);
        front.remaining -= quantity;
        game.events.emit("saleCompleted", { booth, customerSlot: front.slot, quantity, money });
        if (front.remaining === 0) leaveQueue(game, booth);
    }
}

export function customersSystem(game: Game, dt: number): void {
    for (const customer of game.world.customers.slots) {
        if (customer.phase !== "inactive") beginStep(customer);
    }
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
