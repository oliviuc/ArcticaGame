import { BALANCE } from "@/game/content/balance";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { MAP, ROUTES } from "@/game/content/map";
import { WORKER_TYPES, type GathererWorkerDef } from "@/game/content/workers";
import type { Point } from "@/game/core/math/vec2";
import { faceTowards, followRoute, setRoute, walkTo } from "@/game/core/movement/mover";
import { stepGathering } from "@/game/features/gathering";
import {
    acceptsResource,
    getCount,
    getFreeSpaceFor,
    hopperInventoryId,
    stepTransferStream,
    workerInventoryId,
} from "@/game/features/inventory";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import type { Game } from "@/game/state/game";
import type { GathererEntity } from "@/game/state/gameWorld";
import { sendToStorage, startAtStorage, startPhase } from "./workerRoutines";

function sendToSpot(entity: GathererEntity, def: GathererWorkerDef): void {
    entity.phase = "walkingToSpot";
    walkTo(entity, GATHER_SPOTS[def.spot].position);
}

/** The cannery's fish crate (its hopper keeps the fish it cans). */
const CRATE = hopperInventoryId("cannery");
const { fishCrate, fishSlots, fishWay } = MAP.cannery;

/**
 * Each fisherman's way between their dock and the crate: back along the way they first came
 * from the fishermen's stop, then on past it. Built once per fisherman.
 */
const CRATE_WAYS = new Map<string, { out: readonly Point[]; back: readonly Point[] }>();

function crateWay(def: GathererWorkerDef) {
    let way = CRATE_WAYS.get(def.arrivalRoute);
    if (!way) {
        const fromStop: readonly Point[] = ROUTES[def.arrivalRoute];
        way = {
            out: [...[...fromStop].reverse(), ...fishWay],
            back: [...[...fishWay].reverse(), ...fromStop],
        };
        CRATE_WAYS.set(def.arrivalRoute, way);
    }
    return way;
}

/**
 * The crate runs low and has room for the whole bag: this catch goes to the cannery. Never
 * before the cannery stands (its hopper takes nothing until then).
 */
function crateWantsFish(game: Game, def: GathererWorkerDef, carried: number): boolean {
    const state = game.store.getState();
    return (
        acceptsResource(state, CRATE, "fish") &&
        getCount(state, CRATE, "fish") <= WORKER_TYPES[def.type].feedCanneryBelow &&
        getFreeSpaceFor(state, CRATE, "fish") >= carried
    );
}

function sendToCrate(entity: GathererEntity, def: GathererWorkerDef): void {
    startPhase(entity, "walkingToHopper");
    const slot = fishSlots[def.storageSlot] ?? fishSlots[0];
    setRoute(entity, crateWay(def).out, slot.x, slot.z);
}

function sendBackFromCrate(entity: GathererEntity, def: GathererWorkerDef): void {
    entity.phase = "walkingToSpot";
    const { x, z } = GATHER_SPOTS[def.spot].position;
    setRoute(entity, crateWay(def).back, x, z);
}

/** Off to their chair behind their dock, to sit until the storage has room for their fish. */
function sendToChair(entity: GathererEntity, def: GathererWorkerDef): void {
    startPhase(entity, "walkingToChair");
    walkTo(entity, GATHER_SPOTS[def.spot].chair);
}

/**
 * Fisherman cycle: walk to spot → gather until full → walk to storage → unload one by one →
 * back to the spot. Repeats forever. While the storage is full they sit on their chair behind
 * their dock, and go back to unload once it has room for everything they carry. Once the
 * cannery stands, a full bag goes to its fish crate instead whenever that runs low; what does
 * not fit there after all goes on to the storage.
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
            const state = game.store.getState();
            if (crateWantsFish(game, def, getCount(state, inventory, resource))) {
                sendToCrate(entity, def);
                return;
            }
            // No point carrying the catch to a full storage: straight to the chair.
            const room = getFreeSpaceFor(state, STORAGE_INVENTORY, resource);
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
        case "walkingToHopper": {
            if (!followRoute(entity, type.walkSpeed, dt)) return;
            startPhase(entity, "unloading");
            faceTowards(entity, fishCrate);
            return;
        }
        case "unloading": {
            if (getCount(game.store.getState(), inventory, resource) === 0) {
                sendBackFromCrate(entity, def);
                return;
            }
            const result = stepTransferStream(
                game,
                entity.timer,
                dt,
                BALANCE.transfers.interval,
                inventory,
                CRATE,
                resource,
            );
            entity.timer = result.timer;
            // Someone else filled it meanwhile: the rest goes to the basket.
            if (result.blocked === "full") sendToStorage(entity, def);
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
