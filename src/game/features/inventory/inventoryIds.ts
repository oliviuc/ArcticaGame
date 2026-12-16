import {
    CONSTRUCTION_IDS,
    PRODUCTION_IDS,
    type ConstructionId,
    type ProductionId,
} from "@/game/content/buildings";
import { WORKER_IDS, type WorkerId } from "@/game/content/workers";
import { recordFrom } from "@/game/core/records";
import type { InventoryId } from "@/game/state/gameState";

/**
 * Ids of the inventories owned by workers, construction plots and production buildings. Built
 * once, so hot paths never format strings; nothing else should spell out the `worker:` /
 * `site:` / `building:` format.
 */
const WORKER_INVENTORIES = recordFrom(WORKER_IDS, (worker): InventoryId => `worker:${worker}`);

export function workerInventoryId(worker: WorkerId): InventoryId {
    return WORKER_INVENTORIES[worker];
}

const SITE_INVENTORIES = recordFrom(
    CONSTRUCTION_IDS,
    (building): InventoryId => `site:${building}`,
);

/** Where the materials brought for a construction are kept. */
export function siteInventoryId(building: ConstructionId): InventoryId {
    return SITE_INVENTORIES[building];
}

const HOPPER_INVENTORIES = recordFrom(
    PRODUCTION_IDS,
    (building): InventoryId => `building:${building}`,
);

/** A production building's hopper: its input, waiting to be made into its output. */
export function hopperInventoryId(building: ProductionId): InventoryId {
    return HOPPER_INVENTORIES[building];
}
