import type { BoothId } from "@/game/content/buildings";
import type { GatherSpotId } from "@/game/content/gatherSpots";
import type { PurchaseId } from "@/game/content/purchases";
import type { ResourceId } from "@/game/content/resources";
import type { InventoryId } from "./gameState";

/**
 * Things the simulation announces for feedback (effects, sound, tutorial hooks).
 * Gameplay outcomes never depend on who listens.
 */
export interface GameEvents {
    resourceGathered: { spot: GatherSpotId; inventory: InventoryId; resource: ResourceId };
    resourceTransferred: {
        from: InventoryId;
        to: InventoryId;
        resource: ResourceId;
        amount: number;
    };
    /** The player is at their spot but can't carry more. Fires once per stay. */
    inventoryFull: { inventory: InventoryId };
    saleCompleted: { booth: BoothId; customerSlot: number; quantity: number; money: number };
    purchasePaid: { purchase: PurchaseId; amount: number };
    purchaseCompleted: { purchase: PurchaseId };
    levelCompleted: { level: number };
}
