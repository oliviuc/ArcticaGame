import { BALANCE } from "@/game/content/balance";
import { WORKER_TYPES, type SellerWorkerDef } from "@/game/content/workers";
import { followRoute, walkTo } from "@/game/core/movement/mover";
import { isBoothServing } from "@/game/features/customers";
import {
    boothInventoryId,
    getCount,
    getFreeSpace,
    stepTransferStream,
    workerInventoryId,
} from "@/game/features/inventory";
import { getBoothPoints, setSellerPresent } from "@/game/features/marketplace";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import type { Game } from "@/game/state/game";
import type { SellerEntity } from "@/game/state/gameWorld";
import { sendToStorage, startAtStorage, startPhase } from "./workerRoutines";

function sendToBooth(entity: SellerEntity, def: SellerWorkerDef): void {
    entity.phase = "walkingToBooth";
    walkTo(entity, getBoothPoints(def.booth).operator);
}

/**
 * Salesperson cycle: sell at the booth until stock falls to the restock threshold, finish the
 * current customer, fetch fish from storage, restock, repeat. If storage is empty they keep
 * selling what's left and wait at the booth (or at storage when both are empty).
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
    const carried = getCount(state, inventory, "fish");
    const stock = getCount(state, boothInventory, "fish");
    const boothSpace = getFreeSpace(state, boothInventory);
    const inStorage = getCount(state, STORAGE_INVENTORY, "fish");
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
            const result = stepTransferStream(
                game,
                entity.timer,
                dt,
                interval,
                inventory,
                boothInventory,
                "fish",
            );
            entity.timer = result.timer;
            if (result.blocked || carried - result.moved <= 0) startPhase(entity, "selling");
            break;
        }
        case "selling": {
            if (carried > 0 && boothSpace > 0) {
                startPhase(entity, "restocking");
            } else if (
                stock <= type.restockThreshold &&
                inStorage > 0 &&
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
            const wanted = Math.min(type.capacity, boothSpace) - carried;
            if (wanted <= 0) {
                sendToBooth(entity, def);
            } else if (inStorage === 0) {
                // Nothing to fetch: deliver what we have, or wait here if the booth is empty too.
                if (carried > 0 || stock > 0) sendToBooth(entity, def);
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
                    "fish",
                );
                entity.timer = result.timer;
                if (result.moved >= wanted) sendToBooth(entity, def);
            }
            break;
        }
    }
    setSellerPresent(game, def.booth, entity.phase === "selling" || entity.phase === "restocking");
}
