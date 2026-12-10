import type { ResourceId } from "@/game/content/resources";
import { fail, OK, type Result } from "@/game/core/result";
import type { Game } from "@/game/state/game";
import type { GameState, Inventory, InventoryId, ResourceCounts } from "@/game/state/gameState";

export type AddFailure = "invalid_amount" | "full";
export type RemoveFailure = "invalid_amount" | "insufficient";
export type TransferFailure = AddFailure | RemoveFailure | "same_inventory";
export type CapacityFailure = "invalid_amount" | "below_contents";

export function createInventory(capacity: number, items: ResourceCounts = {}): Inventory {
    return { capacity, items };
}

export function getInventory(state: GameState, id: InventoryId): Inventory {
    return state.inventories[id];
}

export function countOf(inventory: Inventory, resource: ResourceId): number {
    return inventory.items[resource] ?? 0;
}

export function totalOf(inventory: Inventory): number {
    let total = 0;
    for (const value of Object.values(inventory.items)) total += value;
    return total;
}

export function freeSpaceOf(inventory: Inventory): number {
    return inventory.capacity - totalOf(inventory);
}

export function getCount(state: GameState, id: InventoryId, resource: ResourceId): number {
    return countOf(state.inventories[id], resource);
}

export function getFreeSpace(state: GameState, id: InventoryId): number {
    return freeSpaceOf(state.inventories[id]);
}

function isValidAmount(amount: number): boolean {
    return Number.isInteger(amount) && amount > 0;
}

function withCount(inventory: Inventory, resource: ResourceId, count: number): Inventory {
    return { capacity: inventory.capacity, items: { ...inventory.items, [resource]: count } };
}

/** Creates units from nothing (gathering). Fails without changes if they don't all fit. */
export function addResource(
    game: Game,
    id: InventoryId,
    resource: ResourceId,
    amount: number,
): Result<AddFailure> {
    if (!isValidAmount(amount)) return fail("invalid_amount");
    const inventory = game.store.getState().inventories[id];
    if (freeSpaceOf(inventory) < amount) return fail("full");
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
    if (!isValidAmount(amount)) return fail("invalid_amount");
    const inventory = game.store.getState().inventories[id];
    const have = countOf(inventory, resource);
    if (have < amount) return fail("insufficient");
    game.store.setState((s) => ({
        inventories: { ...s.inventories, [id]: withCount(inventory, resource, have - amount) },
    }));
    return OK;
}

/** Changes how much an inventory holds (upgrades). Never drops below what it already holds. */
export function setCapacity(
    game: Game,
    id: InventoryId,
    capacity: number,
): Result<CapacityFailure> {
    if (!Number.isInteger(capacity) || capacity < 0) return fail("invalid_amount");
    const inventory = game.store.getState().inventories[id];
    if (totalOf(inventory) > capacity) return fail("below_contents");
    game.store.setState((s) => ({
        inventories: { ...s.inventories, [id]: { capacity, items: inventory.items } },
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
    if (!isValidAmount(amount)) return fail("invalid_amount");
    if (from === to) return fail("same_inventory");
    const { inventories } = game.store.getState();
    const source = inventories[from];
    const target = inventories[to];
    const have = countOf(source, resource);
    if (have < amount) return fail("insufficient");
    if (freeSpaceOf(target) < amount) return fail("full");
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
    let t = timer + dt;
    streamResult.moved = 0;
    streamResult.blocked = null;
    while (t >= interval) {
        const result = transferResource(game, from, to, resource, 1);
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
