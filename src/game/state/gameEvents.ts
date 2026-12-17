import type { BoothId, MarketLevel, ProductionId } from "@/game/content/buildings";
import type { CashPileId } from "@/game/content/cashPiles";
import type { GatherSpotId } from "@/game/content/gatherSpots";
import type { MapLevel } from "@/game/content/mapLevels";
import type { PurchaseId } from "@/game/content/purchases";
import type { ResourceId } from "@/game/content/resources";
import type { WorkerId } from "@/game/content/workers";
import type { Foot } from "@/game/core/movement/mover";
import type { InventoryId } from "./gameState";
import type { LootResource } from "./gameWorld";

/**
 * Things the simulation announces for feedback (effects, sound, tutorial hooks).
 * Gameplay outcomes never depend on who listens.
 */
export interface GameEvents {
    cupWon: { seconds: number; money: number };
    dispatched: {
        money: number;
        complete: boolean;
        port: import("@/game/content/freight").Port;
        streak: number;
    };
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
    /** A perfect reel or batch tap extends the player's chain; `bonus` money was paid for it. */
    skillHit: { chain: number; bonus: number };
    reelResult: { streak: number; caught: number };
    /** An employee's or customer's foot lands while walking (a much quieter step sound, heard only nearby). */
    personStepped: { foot: Foot; x: number; z: number };
    /** The player is at their spot but can't carry more. Fires once per stay. */
    inventoryFull: { inventory: InventoryId };
    /**
     * A customer bought `quantity` of `resource` at a counter, taken from `from` (the market's
     * storage): the goods fly from its shelves to the customer. `money` is everything paid onto
     * the cash pile, the `tip` included (a tip only when the player served in person; `streak`
     * is then their run of sales, this one counted, else 0). `vip`: a VIP paid a multiple.
     */
    saleCompleted: {
        booth: BoothId;
        from: InventoryId;
        customerSlot: number;
        resource: ResourceId;
        quantity: number;
        money: number;
        tip: number;
        streak: number;
        vip: boolean;
    };
    /** The player's sale streak ran out after `streak` sales that paid `tips` in all. */
    saleStreakEnded: { streak: number; tips: number };
    /** A VIP customer set off up the road, giving the market `seconds` to serve them. */
    vipArrived: { customerSlot: number; seconds: number };
    /** The VIP ran out of time before being fully served and walked out. */
    vipLeft: { customerSlot: number };
    /** Rush hour began (or was renewed): customers pour in for `seconds`. */
    rushStarted: { seconds: number };
    rushEnded: Record<string, never>;
    /** Earned money landed on a cash pile. */
    cashDeposited: { pile: CashPileId; amount: number };
    /** Money moved from a cash pile into the wallet; `remaining` is what's left on the pile. */
    cashCollected: { pile: CashPileId; amount: number; remaining: number };
    purchasePaid: { purchase: PurchaseId; amount: number };
    purchaseCompleted: { purchase: PurchaseId };
    levelCompleted: { level: number };
    /** A new worker starts dropping in at (`x`, `z`), their hire pad. Feedback only. */
    workerArriving: { worker: WorkerId; x: number; z: number };
    /** They touched down there. Feedback only. */
    workerLanded: { worker: WorkerId; x: number; z: number };
    /** The market hall went up a level (a purchase): it rebuilds itself bigger, with a celebration. */
    marketUpgraded: { from: MarketLevel; level: MarketLevel };
    /** The map grew (the house upgrade): the reveal, the camera's pull-back and the banner. */
    mapExpanded: { from: MapLevel; level: MapLevel };
    /**
     * An axe hit while chopping a tree (index at the current map level): its `hit`-th blow, of
     * the `BALANCE.forest.chopHits` that fell it (the last one is `treeFelled`). Feedback only.
     */
    treeChopHit: {
        tree: number;
        inventory: InventoryId;
        hit: number;
        fromX: number;
        fromZ: number;
    };
    /**
     * A tree came down. `amount` logs went straight into `inventory` (a lumberjack's bag; the
     * player's all burst out onto the snow and fly in from there), the rest fell onto the snow.
     * The chopper stood at (`fromX`, `fromZ`): it falls away from them. `golden`: it was a golden
     * pine, which paid its jackpot.
     */
    treeFelled: {
        tree: number;
        inventory: InventoryId;
        amount: number;
        golden: boolean;
        fromX: number;
        fromZ: number;
    };
    /** A loose piece of `resource` flew from this point on the snow into the player's bag. */
    lootPickedUp: { resource: LootResource; x: number; z: number };
    /**
     * The player felled a tree within the TIMBER chain's window: it is `chain` trees long now,
     * and `bonus` money went into the wallet (0 except at a milestone).
     */
    timberChain: { chain: number; bonus: number };
    /** The player's TIMBER chain ran out at `chain` trees. */
    timberChainEnded: { chain: number };
    /** A stump grew back into a tree. */
    treeRegrown: { tree: number };
    /** A club hit a bear (an index at the current map level). Feedback only. */
    bearHit: { bear: number; inventory: InventoryId; fromX: number; fromZ: number };
    /**
     * A bear was knocked out at (`x`, `z`) by a blow from (`fromX`, `fromZ`): `amount` meat went
     * into `inventory`. It is away until it trots back.
     */
    bearKnockedOut: {
        bear: number;
        inventory: InventoryId;
        amount: number;
        x: number;
        z: number;
        fromX: number;
        fromZ: number;
    };
    /** A knocked-out bear is back on its trail. */
    bearReturned: { bear: number };
    /** A bear at (`x`, `z`) reared up to pounce on the player: the warning before a bite. */
    bearRearing: { bear: number; x: number; z: number };
    /** A bear pounced on the player and bit them; it stands at (`x`, `z`) now. */
    bearBit: { bear: number; x: number; z: number };
    /** A bear's pounce missed, the player having got clear: it landed at (`x`, `z`), winded. */
    bearMissed: { bear: number; x: number; z: number };
    /**
     * A piece of the meat of a bear the player knocked out lands in their bag: piece `index`
     * (from 0) of `amount`. Feedback only: the bag had it all at the knockout.
     */
    meatLanded: { index: number; amount: number };
    /** Something at (`fromX`, `fromZ`) hurt the player by `amount`; `health` is what is left. */
    playerHurt: { amount: number; health: number; fromX: number; fromZ: number };
    /** The player ran out of health at (`x`, `z`) and fainted. */
    playerFainted: { x: number; z: number };
    /** The fainted player woke up at home (`x`, `z`) with full health. */
    playerRespawned: { x: number; z: number };
    /**
     * A pickaxe swung from (`fromX`, `fromZ`) hit an ore rock (an index at the current map level,
     * standing at `x`, `z`) and chipped metal into `inventory`; `left` is the metal still in
     * it (0: mined out).
     */
    rockHit: {
        amount: number;
        rock: number;
        inventory: InventoryId;
        left: number;
        x: number;
        z: number;
        fromX: number;
        fromZ: number;
    };
    /** A mined-out rock has its ore back. */
    rockRegrown: { rock: number };
    /**
     * A production building took a unit of its input from its hopper (and its extra ingredient
     * from the storage) onto the machine.
     */
    batchTapped: { building: ProductionId; hit: boolean };
    productionStarted: { building: ProductionId };
    /** It made `amount` of `resource`, which went into `inventory` (the storage, beside it). */
    productionFinished: {
        building: ProductionId;
        resource: ResourceId;
        amount: number;
        inventory: InventoryId;
    };
}
