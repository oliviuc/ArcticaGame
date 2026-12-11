import { MAP } from "@/game/content/map";
import type { WorkerDef } from "@/game/content/workers";
import { faceTowards, walkTo } from "@/game/core/movement/mover";
import { getStorageSlot } from "@/game/features/storage";
import type { WorkerEntity } from "@/game/state/gameWorld";

/** Moves shared by every worker's cycle (gathererWorker.ts, sellerWorker.ts). */

/** Enters `phase` with a fresh timer. */
export function startPhase<E extends WorkerEntity>(entity: E, phase: E["phase"]): void {
    entity.phase = phase;
    entity.timer = 0;
}

/** Heads for the worker's own slot at storage. */
export function sendToStorage(entity: WorkerEntity, def: WorkerDef): void {
    startPhase(entity, "walkingToStorage");
    walkTo(entity, getStorageSlot(entity.kind, def.storageSlot));
}

/** Arrived at storage: faces the pile and starts loading or unloading. */
export function startAtStorage<E extends WorkerEntity>(entity: E, phase: E["phase"]): void {
    startPhase(entity, phase);
    faceTowards(entity, MAP.storage.center);
}
