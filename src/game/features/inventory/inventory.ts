import { RESOURCE_IDS, type ResourceId } from "@/game/content/resources";
import { isWholeAmount } from "@/game/core/math/amount";
import { fail, OK, type Result } from "@/game/core/result";
import type { Game } from "@/game/state/game";
import type { GameState, Inventory, InventoryId, ResourceCounts } from "@/game/state/gameState";

export type AddFailure = "invalid_amount" | "full";
export type RemoveFailure = "invalid_amount" | "insufficient";
export type TransferFailure = AddFailure | RemoveFailure | "same_inventory";
export type CapacityFailure = "invalid_amount" | "below_contents";

/** An inventory holding up to `capacity` units in all; with `limits`, only those resources, each up to its limit. */
export function createInventory(
    capacity: number,
    items: ResourceCounts = {},
    limits?: ResourceCounts,
): Inventory {
    return limits ? { capacity, limits, items } : { capacity, items };
}

/** An inventory holding only the resources in `limits`, each up to its limit (capacity: their sum). */
export function createLimitedInventory(
    limits: ResourceCounts,
    items: ResourceCounts = {},
): Inventory {
    return createInventory(sumOf(limits), items, limits);
}

function sumOf(counts: ResourceCounts): number {
    let total = 0;
    for (const value of Object.values(counts)) total += value;
    return total;
}

export function getInventory(state: GameState, id: InventoryId): Inventory {
    return state.inventories[id];
}

function countOf(inventory: Inventory, resource: ResourceId): number {
    return inventory.items[resource] ?? 0;
}

function totalOf(inventory: Inventory): number {
    return sumOf(inventory.items);
}

function freeSpaceOf(inventory: Inventory): number {
    return inventory.capacity - totalOf(inventory);
}

/** Room for one more resource: the free space in all, and below that resource's limit. */
function roomFor(inventory: Inventory, resource: ResourceId): number {
    const free = freeSpaceOf(inventory);
    if (!inventory.limits) return free;
    return Math.min(free, (inventory.limits[resource] ?? 0) - countOf(inventory, resource));
}

export function getCount(state: GameState, id: InventoryId, resource: ResourceId): number {
    return countOf(state.inventories[id], resource);
}

/** Units of every resource together. */
export function getTotal(state: GameState, id: InventoryId): number {
    return totalOf(state.inventories[id]);
}

/** Free space in all, whatever the resource. */
export function getFreeSpace(state: GameState, id: InventoryId): number {
    return freeSpaceOf(state.inventories[id]);
}

/** How many more of `resource` fit (0 for a resource it doesn't hold). */
export function getFreeSpaceFor(state: GameState, id: InventoryId, resource: ResourceId): number {
    return Math.max(roomFor(state.inventories[id], resource), 0);
}

/** Most of `resource` the inventory can ever hold (its limit, or its whole capacity). */
export function getLimit(state: GameState, id: InventoryId, resource: ResourceId): number {
    const inventory = state.inventories[id];
    return inventory.limits ? (inventory.limits[resource] ?? 0) : inventory.capacity;
}

/** Whether the inventory holds `resource` at all (a counter sells it, the storage keeps it). */
export function acceptsResource(state: GameState, id: InventoryId, resource: ResourceId): boolean {
    return getLimit(state, id, resource) > 0;
}

function withCount(inventory: Inventory, resource: ResourceId, count: number): Inventory {
    return { ...inventory, items: { ...inventory.items, [resource]: count } };
}

/** Creates units from nothing (gathering). Fails without changes if they don't all fit. */
export function addResource(
    game: Game,
    id: InventoryId,
    resource: ResourceId,
    amount: number,
): Result<AddFailure> {
    if (!isWholeAmount(amount)) return fail("invalid_amount");
    const inventory = game.store.getState().inventories[id];
    if (roomFor(inventory, resource) < amount) return fail("full");
    game.store.setState((s) => ({
        inventories: {
            ...s.inventories,
            [id]: withCount(inventory, resource, countOf(inventory, resource) + amount),
        },
    }));
    return OK;
}

/** Destroys units (selling). Fails without changes if there aren't enough. */
export function removeResource(
    game: Game,
    id: InventoryId,
    resource: ResourceId,
    amount: number,
): Result<RemoveFailure> {
    if (!isWholeAmount(amount)) return fail("invalid_amount");
    const inventory = game.store.getState().inventories[id];
    const have = countOf(inventory, resource);
    if (have < amount) return fail("insufficient");
    game.store.setState((s) => ({
        inventories: { ...s.inventories, [id]: withCount(inventory, resource, have - amount) },
    }));
    return OK;
}

/**
 * Destroys one unit of `resources[i]` from `inventories[i]`, for every i (the ingredients a
 * production building takes). Atomic: fails without changes unless every one of them is there.
 * The pairs must be distinct; callers pass constant arrays, so nothing is allocated.
 */
export function removeEach(
    game: Game,
    inventories: readonly InventoryId[],
    resources: readonly ResourceId[],
): Result<RemoveFailure> {
    const state = game.store.getState();
    for (let i = 0; i < inventories.length; i++) {
        const id = inventories[i];
        const resource = resources[i];
        if (!id || !resource || countOf(state.inventories[id], resource) < 1) {
            return fail("insufficient");
        }
    }
    game.store.setState((s) => {
        const next = { ...s.inventories };
        for (let i = 0; i < inventories.length; i++) {
            const id = inventories[i];
            const resource = resources[i];
            if (!id || !resource) continue;
            const inventory = next[id];
            next[id] = withCount(inventory, resource, countOf(inventory, resource) - 1);
        }
        return { inventories: next };
    });
    return OK;
}

/**
 * Changes which resources an inventory holds and how many of each (the storage and the counters
 * as the map grows); its capacity becomes their sum. Never below what it already holds.
 */
export function setLimits(
    game: Game,
    id: InventoryId,
    limits: ResourceCounts,
): Result<CapacityFailure> {
    for (const limit of Object.values(limits)) {
        if (!Number.isInteger(limit) || limit < 0) return fail("invalid_amount");
    }
    const capacity = sumOf(limits);
    const inventory = game.store.getState().inventories[id];
    for (const resource of RESOURCE_IDS) {
        if (countOf(inventory, resource) > (limits[resource] ?? 0)) return fail("below_contents");
    }
    game.store.setState((s) => ({
        inventories: { ...s.inventories, [id]: { capacity, limits, items: inventory.items } },
    }));
    return OK;
}

/**
 * The only way to move units between inventories. Atomic: validates both sides first,
 * then applies both, so units are never duplicated, lost, negative or over capacity.
 */
export function transferResource(
    game: Game,
    from: InventoryId,
    to: InventoryId,
    resource: ResourceId,
    amount: number,
): Result<TransferFailure> {
    if (!isWholeAmount(amount)) return fail("invalid_amount");
    if (from === to) return fail("same_inventory");
    const { inventories } = game.store.getState();
    const source = inventories[from];
    const target = inventories[to];
    const have = countOf(source, resource);
    if (have < amount) return fail("insufficient");
    if (roomFor(target, resource) < amount) return fail("full");
    game.store.setState((s) => ({
        inventories: {
            ...s.inventories,
            [from]: withCount(source, resource, have - amount),
            [to]: withCount(target, resource, countOf(target, resource) + amount),
        },
    }));
    game.events.emit("resourceTransferred", { from, to, resource, amount });
    return OK;
}

export interface TransferStreamResult {
    /** The caller's timer after this step. */
    timer: number;
    moved: number;
    /** Why the stream stopped this step, if it did. */
    blocked: TransferFailure | null;
}

/** Reused to keep the per-step hot path allocation-free; read it right after the call. */
const streamResult: TransferStreamResult = { timer: 0, moved: 0, blocked: null };

/**
 * Moves one unit every `interval` seconds while called each step. `timer` is the caller's
 * accumulator. Stops (and resets the timer) when a transfer fails.
 */
export function stepTransferStream(
    game: Game,
    timer: number,
    dt: number,
    interval: number,
    from: InventoryId,
    to: InventoryId,
    resource: ResourceId,
): Readonly<TransferStreamResult> {
    return stepStream(game, timer, dt, interval, from, to, resource, RESOURCE_IDS);
}

/**
 * Like `stepTransferStream`, for whatever `from` holds that `to` takes: one unit at a time,
 * resources in content order (unloading a mixed bag into the storage or onto a counter).
 * `among` limits it to some goods (the storage's log crib takes only logs).
 */
export function stepTransferAnyStream(
    game: Game,
    timer: number,
    dt: number,
    interval: number,
    from: InventoryId,
    to: InventoryId,
    among: readonly ResourceId[] = RESOURCE_IDS,
): Readonly<TransferStreamResult> {
    return stepStream(game, timer, dt, interval, from, to, null, among);
}

/** The first of `among` that `from` holds and that fits in `to`, if any. */
function movableResource(
    state: GameState,
    from: InventoryId,
    to: InventoryId,
    among: readonly ResourceId[],
): ResourceId | null {
    const source = state.inventories[from];
    const target = state.inventories[to];
    for (const resource of among) {
        if (countOf(source, resource) > 0 && roomFor(target, resource) > 0) return resource;
    }
    return null;
}

/** Whether `inventory` holds any of `among`. */
function holdsAny(inventory: Inventory, among: readonly ResourceId[]): boolean {
    for (const resource of among) if (countOf(inventory, resource) > 0) return true;
    return false;
}

function stepStream(
    game: Game,
    timer: number,
    dt: number,
    interval: number,
    from: InventoryId,
    to: InventoryId,
    only: ResourceId | null,
    among: readonly ResourceId[],
): Readonly<TransferStreamResult> {
    let t = timer + dt;
    streamResult.moved = 0;
    streamResult.blocked = null;
    while (t >= interval) {
        const state = game.store.getState();
        const resource = only ?? movableResource(state, from, to, among);
        const result = resource
            ? transferResource(game, from, to, resource, 1)
            : fail(holdsAny(state.inventories[from], among) ? "full" : "insufficient");
        if (!result.ok) {
            streamResult.blocked = result.reason;
            t = 0;
            break;
        }
        t -= interval;
        streamResult.moved++;
    }
    streamResult.timer = t;
    return streamResult;
}

/** Load a manifest from the bag, then surplus in storage, then the shop. Work on
 * a private snapshot so even a short final line cannot consume a partial order. */
export function removeCargo(
    game: Game,
    cargo: readonly { resource: ResourceId; amount: number }[],
): Result<RemoveFailure> {
    const inventories = { ...game.store.getState().inventories };
    for (const { resource, amount } of cargo) {
        if (!isWholeAmount(amount)) return fail("invalid_amount");
        let left = amount;
        for (const id of ["player", "storage", "market"] as const) {
            const inventory = inventories[id];
            const have = countOf(inventory, resource);
            const take = Math.min(left, have);
            if (take) inventories[id] = withCount(inventory, resource, have - take);
            left -= take;
            if (!left) break;
        }
        if (left) return fail("insufficient");
    }
    game.store.setState({ inventories });
    return OK;
}
