import { BALANCE } from "@/game/content/balance";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { gathererLevel, WORKER_TYPES, type GathererWorkerDef } from "@/game/content/workers";
import { faceTowards, followRoute, walkTo } from "@/game/core/movement/mover";
import { stepGathering } from "@/game/features/gathering";
import { getCount, stepTransferStream, workerInventoryId } from "@/game/features/inventory";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import type { Game } from "@/game/state/game";
import type { GathererEntity } from "@/game/state/gameWorld";
import { getWorkerLevel } from "./staffState";
import { sendToStorage, startAtStorage, startPhase } from "./workerRoutines";

function sendToSpot(entity: GathererEntity, def: GathererWorkerDef): void {
    entity.phase = "walkingToSpot";
    walkTo(entity, GATHER_SPOTS[def.spot].position);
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
    const inventory = workerInventoryId(entity.id);

    switch (entity.phase) {
        case "walkingToSpot": {
            if (!followRoute(entity, type.walkSpeed, dt)) return;
            startPhase(entity, "gathering");
            faceTowards(entity, GATHER_SPOTS[def.spot].source);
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
            if (followRoute(entity, type.walkSpeed, dt)) startAtStorage(entity, "depositing");
            return;
        }
        case "depositing":
        case "waitingForSpace": {
            const resource = GATHER_SPOTS[def.spot].resource;
            if (getCount(game.store.getState(), inventory, resource) === 0) {
                sendToSpot(entity, def);
                return;
            }
            const result = stepTransferStream(
                game,
                entity.timer,
                dt,
                BALANCE.transfers.interval,
                inventory,
                STORAGE_INVENTORY,
                resource,
            );
            entity.timer = result.timer;
            if (result.blocked === "full") entity.phase = "waitingForSpace";
            else if (result.moved > 0) entity.phase = "depositing";
            if (getCount(game.store.getState(), inventory, resource) === 0) sendToSpot(entity, def);
            return;
        }
    }
}
