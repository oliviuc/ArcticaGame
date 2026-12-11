import type { BoothId, ConstructionId } from "@/game/content/buildings";
import type { CashPileId } from "@/game/content/cashPiles";
import type { MapLevel } from "@/game/content/mapLevels";
import type { PurchaseId } from "@/game/content/purchases";
import type { ResourceId } from "@/game/content/resources";
import type { TutorialStepId } from "@/game/content/tutorial";
import type { WorkerId } from "@/game/content/workers";

/**
 * Discrete gameplay state held in the zustand game store. JSON-serializable.
 * Each slice is written only by the feature with the same name.
 */
export interface GameState {
    readonly economy: EconomyState;
    readonly inventories: InventoriesState;
    readonly purchases: PurchasesState;
    readonly marketplace: MarketplaceState;
    readonly staff: StaffState;
    readonly tutorial: TutorialState;
    readonly progression: ProgressionState;
    readonly terrain: TerrainState;
    readonly sawmill: SawmillState;
}

export interface EconomyState {
    /** The player's wallet: the only money that can be spent. */
    readonly money: number;
    /** Lifetime income, counted when it is earned (not when collected). Drives "first sale". */
    readonly totalEarned: number;
    /** Earned money waiting at each cash pile until the player walks over it. Never expires. */
    readonly cash: CashPiles;
}

export type CashPiles = { readonly [P in CashPileId]?: number };

export type ResourceCounts = { readonly [R in ResourceId]?: number };

export interface Inventory {
    /** Maximum total units across all resources. */
    readonly capacity: number;
    /**
     * Most of each resource it holds (storage, counters). A resource missing here can't be held
     * at all. Without limits, any resource fits up to `capacity` (bags).
     */
    readonly limits?: ResourceCounts;
    readonly items: ResourceCounts;
}

/**
 * Every container: the player's bag, the storage, each market counter, each employee's bag, the
 * sawmill's logs waiting to be sawn and its sawn planks, and the materials brought to each
 * construction's plot.
 */
export type InventoryId =
    | "player"
    | "storage"
    | `booth:${BoothId}`
    | `worker:${WorkerId}`
    | "sawmill:logs"
    | "sawmill:planks"
    | `site:${ConstructionId}`;

export type InventoriesState = { readonly [K in InventoryId]: Inventory };

export interface PurchasesState {
    /** Money already put towards each purchase. Complete when it reaches the cost. */
    readonly paid: { readonly [K in PurchaseId]?: number };
}

export interface MarketplaceState {
    readonly built: readonly BoothId[];
}

export interface StaffState {
    readonly hired: readonly WorkerId[];
    /** Level of each upgraded worker. Missing means level 1. */
    readonly levels: { readonly [W in WorkerId]?: number };
}

export interface TutorialState {
    readonly step: TutorialStepId;
}

export interface ProgressionState {
    readonly levelComplete: boolean;
}

export interface TerrainState {
    /** The map level (mapLevels.ts): the house, the fenced settlement and the world grow with it. */
    readonly level: MapLevel;
}

export interface SawmillState {
    /** Its construction (a purchase paid in logs and money) is complete. */
    readonly built: boolean;
}
