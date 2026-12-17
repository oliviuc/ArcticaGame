import type { ConstructionId, MarketLevel, ProductionId } from "@/game/content/buildings";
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
    /** Each non-idle machine holds the ingredients already deducted from its hopper. */
    readonly batches: Readonly<Record<ProductionId, "idle" | "waiting" | "hit" | "miss">>;
    readonly freight: FreightState;
    readonly cup: CupState;
    readonly economy: EconomyState;
    readonly inventories: InventoriesState;
    readonly purchases: PurchasesState;
    readonly marketplace: MarketplaceState;
    readonly staff: StaffState;
    readonly tutorial: TutorialState;
    readonly progression: ProgressionState;
    readonly terrain: TerrainState;
}

export type CupEventId = "perfect" | "timber" | "orders" | "flights" | "batches";
export interface CupState {
    readonly seed: number;
    readonly rounds: number;
    readonly best: number | null;
    readonly last: number | null;
    /** Null between runs. The upcoming course is visible before committing. */
    readonly seconds: number | null;
    readonly goals: readonly { id: CupEventId; target: number; done: number }[];
}

export interface FreightState {
    readonly seed: number;
    readonly visited: readonly number[];
    readonly tours: number;
    readonly seconds: number;
    readonly streak: number;
    readonly best: number;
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
 * Every container: the player's bag, the storage, the market's storage (its counters sell from
 * it), each employee's bag, the materials brought to each construction's plot and each
 * production building's hopper (empty limits until it is built).
 */
export type InventoryId =
    | "player"
    | "storage"
    | "market"
    | `worker:${WorkerId}`
    | `site:${ConstructionId}`
    | `building:${ProductionId}`;

export type InventoriesState = { readonly [K in InventoryId]: Inventory };

export interface PurchasesState {
    /** Money already put towards each purchase. Complete when it reaches the cost. */
    readonly paid: { readonly [K in PurchaseId]?: number };
}

export interface MarketplaceState {
    /** The market hall's level: how big it is, how much it keeps, how many counters it has. */
    readonly level: MarketLevel;
}

export interface StaffState {
    readonly hired: readonly WorkerId[];
}

export interface TutorialState {
    readonly step: TutorialStepId;
    /** A manual waypoint, cleared when the project is built or play resumes from a save. */
    readonly pin?: PurchaseId | null;
}

export interface ProgressionState {
    readonly levelComplete: boolean;
}

export interface TerrainState {
    /** The map level (mapLevels.ts): the house, the fenced settlement and the world grow with it. */
    readonly level: MapLevel;
}
