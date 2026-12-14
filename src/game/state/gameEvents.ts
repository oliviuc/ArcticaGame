import type { BoothId, MarketLevel } from "@/game/content/buildings";
import type { CashPileId } from "@/game/content/cashPiles";
import type { GatherSpotId } from "@/game/content/gatherSpots";
import type { MapLevel } from "@/game/content/mapLevels";
import type { PurchaseId } from "@/game/content/purchases";
import type { ResourceId } from "@/game/content/resources";
import type { WorkerId } from "@/game/content/workers";
import type { Foot } from "@/game/core/movement/mover";
import type { InventoryId } from "./gameState";

/**
 * Things the simulation announces for feedback (effects, sound, tutorial hooks).
 * Gameplay outcomes never depend on who listens.
 */
export interface GameEvents {
    resourceGathered: {
        spot: GatherSpotId;
        inventory: InventoryId;
        resource: ResourceId;
        amount: number;
    };
    resourceTransferred: {
        from: InventoryId;
        to: InventoryId;
        resource: ResourceId;
        amount: number;
    };
    /** The player's foot lands while walking (sound and snow effects). */
    playerStepped: { foot: Foot };
    /** An employee's or customer's foot lands while walking (a much quieter step sound, heard only nearby). */
    personStepped: { foot: Foot; x: number; z: number };
    /** The player is at their spot but can't carry more. Fires once per stay. */
    inventoryFull: { inventory: InventoryId };
    /**
     * A customer bought `quantity` of `resource` at a counter, taken from `from` (the market's
     * storage): the goods fly from its shelves to the customer.
     */
    saleCompleted: {
        booth: BoothId;
        from: InventoryId;
        customerSlot: number;
        resource: ResourceId;
        quantity: number;
        money: number;
    };
    /** Earned money landed on a cash pile. */
    cashDeposited: { pile: CashPileId; amount: number };
    /** Money moved from a cash pile into the wallet; `remaining` is what's left on the pile. */
    cashCollected: { pile: CashPileId; amount: number; remaining: number };
    purchasePaid: { purchase: PurchaseId; amount: number };
    purchaseCompleted: { purchase: PurchaseId };
    levelCompleted: { level: number };
    /** A hired fisherman starts dropping in at (`x`, `z`), their hire stop. Feedback only. */
    workerArriving: { worker: WorkerId; x: number; z: number };
    /** They touched down there. Feedback only. */
    workerLanded: { worker: WorkerId; x: number; z: number };
    /** The market hall went up a level (a purchase): it rebuilds itself bigger, with a celebration. */
    marketUpgraded: { from: MarketLevel; level: MarketLevel };
    /** The map grew (the house upgrade): the reveal, the camera's pull-back and the banner. */
    mapExpanded: { from: MapLevel; level: MapLevel };
    /** An axe hit while chopping a tree (index at the current map level). Feedback only. */
    treeChopHit: { tree: number; inventory: InventoryId; fromX: number; fromZ: number };
    /**
     * A tree came down. Only `amount` fit in `inventory`, the rest fell onto the snow. The chopper stood at
     * (`fromX`, `fromZ`): it falls away from them.
     */
    treeFelled: {
        tree: number;
        inventory: InventoryId;
        amount: number;
        fromX: number;
        fromZ: number;
    };
    /** The player took a loose log from this point on the snow. */
    logPickedUp: { x: number; z: number };
    /** A stump grew back into a tree. */
    treeRegrown: { tree: number };
}
