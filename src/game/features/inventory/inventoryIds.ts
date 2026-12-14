import type { ConstructionId } from "@/game/content/buildings";
import { WORKER_IDS, type WorkerId } from "@/game/content/workers";
import { recordFrom } from "@/game/core/records";
import type { InventoryId } from "@/game/state/gameState";

/**
 * Ids of the inventories owned by workers and construction plots. Built once, so hot paths never
 * format strings; nothing else should spell out the `worker:` / `site:` format.
 */
const WORKER_INVENTORIES = recordFrom(WORKER_IDS, (worker): InventoryId => `worker:${worker}`);

export function workerInventoryId(worker: WorkerId): InventoryId {
    return WORKER_INVENTORIES[worker];
}

const SITE_INVENTORIES: Readonly<Record<ConstructionId, InventoryId>> = {
    lumber_yard: "site:lumber_yard",
};

/** Where the materials brought for a construction are kept. */
export function siteInventoryId(building: ConstructionId): InventoryId {
    return SITE_INVENTORIES[building];
}
