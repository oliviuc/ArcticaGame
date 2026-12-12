import { BOOTH_IDS, type BoothId } from "@/game/content/buildings";
import { WORKER_IDS, type WorkerId } from "@/game/content/workers";
import { recordFrom } from "@/game/core/records";
import type { InventoryId } from "@/game/state/gameState";

/**
 * Ids of the inventories owned by booths and workers. Built once, so hot paths never format
 * strings; nothing else should spell out the `booth:` / `worker:` format.
 */
const BOOTH_INVENTORIES = recordFrom(BOOTH_IDS, (booth): InventoryId => `booth:${booth}`);
const WORKER_INVENTORIES = recordFrom(WORKER_IDS, (worker): InventoryId => `worker:${worker}`);

export function boothInventoryId(booth: BoothId): InventoryId {
    return BOOTH_INVENTORIES[booth];
}

export function workerInventoryId(worker: WorkerId): InventoryId {
    return WORKER_INVENTORIES[worker];
}
