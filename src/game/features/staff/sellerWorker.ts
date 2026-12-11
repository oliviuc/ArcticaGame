import { BALANCE } from "@/game/content/balance";
import { RESOURCE_IDS, type ResourceId } from "@/game/content/resources";
import { WORKER_TYPES, type SellerWorkerDef } from "@/game/content/workers";
import { followRoute, walkTo } from "@/game/core/movement/mover";
import { isBoothServing } from "@/game/features/customers";
import {
    acceptsResource,
    boothInventoryId,
    getCount,
    getFreeSpaceFor,
    getTotal,
    stepTransferAnyStream,
    stepTransferStream,
    workerInventoryId,
} from "@/game/features/inventory";
import { getBoothPoints, setSellerPresent } from "@/game/features/marketplace";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import type { Game } from "@/game/state/game";
import type { GameState, InventoryId } from "@/game/state/gameState";
import type { SellerEntity } from "@/game/state/gameWorld";
import { sendToStorage, startAtStorage, startPhase } from "./workerRoutines";

function sendToBooth(entity: SellerEntity, def: SellerWorkerDef): void {
    entity.phase = "walkingToBooth";
    walkTo(entity, getBoothPoints(def.booth).operator);
}

/** Whether the salesperson carries anything the counter has room for. */
function canUnload(state: GameState, carrier: InventoryId, booth: InventoryId): boolean {
    for (const resource of RESOURCE_IDS) {
        if (getCount(state, carrier, resource) > 0 && getFreeSpaceFor(state, booth, resource) > 0)
            return true;
    }
    return false;
}

/** Some good the counter sells has run down to `threshold` and the storage has more of it. */
function isRunningLow(state: GameState, booth: InventoryId, threshold: number): boolean {
    for (const resource of RESOURCE_IDS) {
        if (!acceptsResource(state, booth, resource)) continue;
        if (getCount(state, booth, resource) > threshold) continue;
        if (getCount(state, STORAGE_INVENTORY, resource) > 0) return true;
    }
    return false;
}

/**
 * The good to take from storage next: of those the storage has, the one the counter has most room
 * for beyond what the salesperson already carries; null when none is wanted.
 */
function goodToFetch(
    state: GameState,
    carrier: InventoryId,
    booth: InventoryId,
): ResourceId | null {
    let best: ResourceId | null = null;
    let bestShort = 0;
    for (const resource of RESOURCE_IDS) {
        if (getCount(state, STORAGE_INVENTORY, resource) === 0) continue;
        const short = getFreeSpaceFor(state, booth, resource) - getCount(state, carrier, resource);
        if (short > bestShort) {
            best = resource;
            bestShort = short;
        }
    }
    return best;
}

/** The counter is empty and the storage has none of what it sells. */
export function isSellerOutOfStock(state: GameState, def: SellerWorkerDef): boolean {
    const booth = boothInventoryId(def.booth);
    if (getTotal(state, booth) > 0) return false;
    for (const resource of RESOURCE_IDS) {
        if (acceptsResource(state, booth, resource) && getCount(state, STORAGE_INVENTORY, resource))
            return false;
    }
    return true;
}

/**
 * Salesperson cycle: sell at the booth until a good on sale falls to the restock threshold,
 * finish the current customer, fetch goods from storage (what the counter is shortest of first),
 * restock, repeat. If storage is empty they keep selling what's left and wait at the booth (or at
 * storage when both are empty).
 */
export function stepSeller(
    game: Game,
    entity: SellerEntity,
    def: SellerWorkerDef,
    dt: number,
): void {
    const type = WORKER_TYPES[def.type];
    const inventory = workerInventoryId(entity.id);
    const boothInventory = boothInventoryId(def.booth);
    const state = game.store.getState();
    const carried = getTotal(state, inventory);
    const interval = BALANCE.transfers.interval;

    switch (entity.phase) {
        case "walkingToBooth": {
            if (followRoute(entity, type.walkSpeed, dt)) {
                startPhase(entity, carried > 0 ? "restocking" : "selling");
                entity.heading = 0; // face the customers (+z)
            }
            break;
        }
        case "restocking": {
            const result = stepTransferAnyStream(
                game,
                entity.timer,
                dt,
                interval,
                inventory,
                boothInventory,
            );
            entity.timer = result.timer;
            if (result.blocked || carried - result.moved <= 0) startPhase(entity, "selling");
            break;
        }
        case "selling": {
            if (canUnload(state, inventory, boothInventory)) {
                startPhase(entity, "restocking");
            } else if (
                isRunningLow(state, boothInventory, type.restockThreshold) &&
                !isBoothServing(game, def.booth)
            ) {
                sendToStorage(entity, def);
            }
            break;
        }
        case "walkingToStorage": {
            if (followRoute(entity, type.walkSpeed, dt)) startAtStorage(entity, "collecting");
            break;
        }
        case "collecting":
        case "waitingAtStorage": {
            const good =
                carried < type.capacity ? goodToFetch(state, inventory, boothInventory) : null;
            if (!good) {
                // Nothing (more) to fetch: deliver what we have, or wait here if the booth is empty too.
                if (carried > 0 || getTotal(state, boothInventory) > 0) sendToBooth(entity, def);
                else entity.phase = "waitingAtStorage";
            } else {
                entity.phase = "collecting";
                const result = stepTransferStream(
                    game,
                    entity.timer,
                    dt,
                    interval,
                    STORAGE_INVENTORY,
                    inventory,
                    good,
                );
                entity.timer = result.timer;
            }
            break;
        }
    }
    setSellerPresent(game, def.booth, entity.phase === "selling" || entity.phase === "restocking");
}
