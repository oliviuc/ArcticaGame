import { BALANCE } from "@/game/content/balance";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { WORKER_TYPES, type GathererWorkerDef } from "@/game/content/workers";
import { faceTowards, followRoute, walkTo } from "@/game/core/movement/mover";
import { stepGathering } from "@/game/features/gathering";
import {
    getCount,
    getFreeSpaceFor,
    stepTransferStream,
    workerInventoryId,
} from "@/game/features/inventory";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import type { Game } from "@/game/state/game";
import type { GathererEntity } from "@/game/state/gameWorld";
import { pushPlayer } from "@/game/features/player";
import { sendToStorage, startAtStorage, startPhase } from "./workerRoutines";

function sendToSpot(entity: GathererEntity, def: GathererWorkerDef): void {
    entity.phase = "walkingToSpot";
    walkTo(entity, GATHER_SPOTS[def.spot].position);
}

/** Off to their chair behind their dock, to sit until the storage has room for their fish. */
function sendToChair(entity: GathererEntity, def: GathererWorkerDef): void {
    startPhase(entity, "walkingToChair");
    walkTo(entity, GATHER_SPOTS[def.spot].chair);
}

/** Dropping in at the hire stop: the touchdown shoves the player clear, then off to the dock. */
function stepArrival(game: Game, entity: GathererEntity, dt: number): void {
    const { landSeconds, arrivalSeconds, push } = BALANCE.hiring;
    const before = entity.timer;
    entity.timer += dt;
    if (before < landSeconds && entity.timer >= landSeconds) {
        game.events.emit("workerLanded", { worker: entity.id, x: entity.x, z: entity.z });
        pushPlayer(game, entity, push.distance, push.seconds);
    }
    if (entity.timer >= arrivalSeconds) startPhase(entity, "walkingToSpot");
}

/**
 * Fisherman cycle: walk to spot → gather until full → walk to storage → unload one by one →
 * back to the spot. Repeats forever. While the storage is full they sit on their chair behind
 * their dock, and go back to unload once it has room for everything they carry.
 */
export function stepGatherer(
    game: Game,
    entity: GathererEntity,
    def: GathererWorkerDef,
    dt: number,
): void {
    const type = WORKER_TYPES[def.type];
    const inventory = workerInventoryId(entity.id);
    const resource = GATHER_SPOTS[def.spot].resource;

    switch (entity.phase) {
        case "arriving": {
            stepArrival(game, entity, dt);
            return;
        }
        case "walkingToSpot": {
            if (!followRoute(entity, type.walkSpeed, dt)) return;
            startPhase(entity, "gathering");
            faceTowards(entity, GATHER_SPOTS[def.spot].source);
            return;
        }
        case "gathering": {
            const result = stepGathering(
                game,
                def.spot,
                inventory,
                entity.timer,
                dt,
                type.gatherInterval,
                type.catchAmount,
            );
            entity.timer = result.progress;
            if (!result.full) return;
            // No point carrying the catch to a full storage: straight to the chair.
            const room = getFreeSpaceFor(game.store.getState(), STORAGE_INVENTORY, resource);
            if (room === 0) sendToChair(entity, def);
            else sendToStorage(entity, def);
            return;
        }
        case "walkingToStorage": {
            if (followRoute(entity, type.walkSpeed, dt)) startAtStorage(entity, "depositing");
            return;
        }
        case "depositing": {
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
            if (result.blocked === "full") sendToChair(entity, def);
            else if (getCount(game.store.getState(), inventory, resource) === 0) {
                sendToSpot(entity, def);
            }
            return;
        }
        case "walkingToChair": {
            if (!followRoute(entity, type.walkSpeed, dt)) return;
            startPhase(entity, "sitting");
            faceTowards(entity, GATHER_SPOTS[def.spot].position); // like the chair: at their dock

            return;
        }
        case "sitting": {
            const state = game.store.getState();
            const carried = getCount(state, inventory, resource);
            if (getFreeSpaceFor(state, STORAGE_INVENTORY, resource) < Math.max(carried, 1)) return;
            if (carried > 0) sendToStorage(entity, def);
            else sendToSpot(entity, def);
            return;
        }
    }
}
