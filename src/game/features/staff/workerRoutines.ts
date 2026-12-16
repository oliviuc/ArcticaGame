import type { WorkerDef } from "@/game/content/workers";
import { faceTowards, walkTo } from "@/game/core/movement/mover";
import { getStorageSectionCenter, getStorageSlot } from "@/game/features/storage";
import type {
    GathererEntity,
    SellerEntity,
    StorageSection,
    WorkerEntity,
} from "@/game/state/gameWorld";

/** Moves shared by every worker's cycle (gathererWorker.ts, sellerWorker.ts). */

/** Enters `phase` with a fresh timer. */
export function startPhase<E extends WorkerEntity>(entity: E, phase: E["phase"]): void {
    entity.phase = phase;
    entity.timer = 0;
}

/** Heads for the worker's own slot at a part of the storage (the shelter unless told). */
export function sendToStorage(
    entity: GathererEntity | SellerEntity,
    def: WorkerDef,
    section: StorageSection = "shelter",
): void {
    startPhase(entity, "walkingToStorage");
    walkTo(entity, getStorageSlot(entity.kind, def.storageSlot, section));
}

/** Arrived at storage: faces the pile and starts loading or unloading. */
export function startAtStorage<E extends WorkerEntity>(
    entity: E,
    phase: E["phase"],
    section: StorageSection = "shelter",
): void {
    startPhase(entity, phase);
    faceTowards(entity, getStorageSectionCenter(section));
}
