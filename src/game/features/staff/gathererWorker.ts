import { BALANCE } from "@/game/content/balance";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { gathererLevel, WORKER_TYPES, type GathererWorkerDef } from "@/game/content/workers";
import { MAP } from "@/game/content/map";
import { followRoute, headingTowards, setRoute } from "@/game/core/movement/mover";
import { stepGathering } from "@/game/features/gathering";
import { countOf, getInventory, stepTransferStream } from "@/game/features/inventory";
import { getStorageSlot, STORAGE_INVENTORY } from "@/game/features/storage";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";
import type { GathererEntity } from "@/game/state/gameWorld";
import { getWorkerLevel } from "./workerLevels";

const NO_WAYPOINTS = [] as const;

export function workerInventoryId(entity: { id: GathererEntity["id"] }): InventoryId {
    return `worker:${entity.id}`;
}

export function carriedFish(game: Game, inventory: InventoryId): number {
    return countOf(getInventory(game.store.getState(), inventory), "fish");
}

export function sendGathererToSpot(entity: GathererEntity, def: GathererWorkerDef): void {
    const { position } = GATHER_SPOTS[def.spot];
    entity.phase = "walkingToSpot";
    setRoute(entity, NO_WAYPOINTS, position.x, position.z);
}

function sendToStorage(entity: GathererEntity, def: GathererWorkerDef): void {
    const slot = getStorageSlot("gatherer", def.storageSlot);
    entity.phase = "walkingToStorage";
    entity.timer = 0;
    setRoute(entity, NO_WAYPOINTS, slot.x, slot.z);
}

/**
 * Fisherman cycle: walk to spot → gather until full → walk to storage → unload one by one
 * (waiting if storage is full) → back to the spot. Repeats forever.
 */
export function stepGatherer(
    game: Game,
    entity: GathererEntity,
    def: GathererWorkerDef,
    dt: number,
): void {
    const type = WORKER_TYPES[def.type];
    const inventory = workerInventoryId(entity);

    switch (entity.phase) {
        case "walkingToSpot": {
            if (!followRoute(entity, type.walkSpeed, dt)) return;
            const { source } = GATHER_SPOTS[def.spot];
            entity.phase = "gathering";
            entity.timer = 0;
            entity.heading = headingTowards(entity.x, entity.z, source.x, source.z);
            return;
        }
        case "gathering": {
            const level = gathererLevel(type, getWorkerLevel(game.store.getState(), entity.id));
            const result = stepGathering(
                game,
                def.spot,
                inventory,
                entity.timer,
                dt,
                type.gatherInterval,
                level.catchAmount,
            );
            entity.timer = result.progress;
            if (result.full) sendToStorage(entity, def);
            return;
        }
        case "walkingToStorage": {
            if (!followRoute(entity, type.walkSpeed, dt)) return;
            entity.phase = "depositing";
            entity.timer = 0;
            entity.heading = headingTowards(
                entity.x,
                entity.z,
                MAP.storage.center.x,
                MAP.storage.center.z,
            );
            return;
        }
        case "depositing":
        case "waitingForSpace": {
            if (carriedFish(game, inventory) === 0) {
                sendGathererToSpot(entity, def);
                return;
            }
            const result = stepTransferStream(
                game,
                entity.timer,
                dt,
                BALANCE.transfers.interval,
                inventory,
                STORAGE_INVENTORY,
                "fish",
            );
            entity.timer = result.timer;
            if (result.blocked === "full") entity.phase = "waitingForSpace";
            else if (result.moved > 0) entity.phase = "depositing";
            if (carriedFish(game, inventory) === 0) sendGathererToSpot(entity, def);
            return;
        }
    }
}
