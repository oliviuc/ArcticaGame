import { keysOf } from "@/game/core/records";
import type { BoothId } from "./buildings";
import type { GatherSpotId } from "./gatherSpots";
import type { RouteId } from "./map";
import type { MapLevel } from "./mapLevels";
import type { HunterRouteId } from "./wilds";

/** Gatherers collect a resource at a spot and carry it to central storage. */
export interface GathererTypeDef {
    readonly kind: "gatherer";
    readonly gatherInterval: number;
    /** Units caught every `gatherInterval`. */
    readonly catchAmount: number;
    /** Most units carried before walking to storage. */
    readonly capacity: number;
    readonly walkSpeed: number;
    /**
     * With a full bag they take it to the cannery's fish crate instead of the basket while the
     * crate holds this many fish or fewer (and has room for the whole bag).
     */
    readonly feedCanneryBelow: number;
}

/**
 * Sellers (the market's cashiers) serve customers at their counter and keep the market's storage
 * stocked from central storage.
 */
export interface SellerTypeDef {
    readonly kind: "seller";
    readonly capacity: number;
    /** Leave to restock once the market's storage holds this many of a good or fewer. */
    readonly restockThreshold: number;
    /**
     * While another salesperson stays selling, one also leaves to top the market's storage up
     * once it has room for a full bag of a good the central storage holds at least this many of.
     */
    readonly topUpMinimum: number;
    readonly walkSpeed: number;
}

/**
 * Choppers fell trees in the forest outside the fence and carry the logs to the log crib,
 * resting at their camp while it is full. Each tree gives `BALANCE.forest.logsPerTree` logs.
 */
export interface ChopperTypeDef {
    readonly kind: "chopper";
    /** Most logs carried before walking to the log crib. */
    readonly capacity: number;
    readonly walkSpeed: number;
}

/**
 * Hunters bonk the wild bears in the forest, with the same floating club as the
 * player, and carry the meat to the grill's basket, waiting there while it is full.
 */
export interface HunterTypeDef {
    readonly kind: "hunter";
    /** Most meat carried before walking back to the grill. */
    readonly capacity: number;
    readonly walkSpeed: number;
}

/**
 * Miners mine the ore rocks in the quarry (`QUARRY`), with the same floating pickaxe as the
 * player, and carry the metal to the cannery's hopper, waiting there while it is full.
 */
export interface MinerTypeDef {
    readonly kind: "miner";
    readonly capacity: number;
    readonly walkSpeed: number;
}

export const WORKER_TYPES = {
    fisherman: {
        kind: "gatherer",
        gatherInterval: 2,
        catchAmount: 1,
        capacity: 10,
        walkSpeed: 3.2,
        feedCanneryBelow: 20,
    },
    salesperson: {
        kind: "seller",
        capacity: 20,
        restockThreshold: 3,
        topUpMinimum: 10,
        walkSpeed: 3.4,
    },
    /** Same axe as the player, carrying five trees’ logs. */
    lumberjack: {
        kind: "chopper",
        capacity: 10,
        walkSpeed: 3.2,
    },
    /** Two bears' meat a trip. */
    hunter: { kind: "hunter", capacity: 8, walkSpeed: 3.6 },
    /** Two rocks' metal a trip. */
    miner: { kind: "miner", capacity: 6, walkSpeed: 3.4 },
} as const satisfies Record<
    string,
    GathererTypeDef | SellerTypeDef | ChopperTypeDef | HunterTypeDef | MinerTypeDef
>;

export type WorkerTypeId = keyof typeof WORKER_TYPES;

interface WorkerBase {
    /**
     * The map level it is hired at. Level 1's goal covers only the workers of level 1; a
     * worker of a later level is an extra.
     */
    readonly level: MapLevel;
    /**
     * Index into the storage slots for this worker's kind (MAP.storage / MAP.woodYard), or into
     * the supplier slots of the building they supply (MAP.grill / MAP.cannery).
     */
    readonly storageSlot: number;
}

export interface GathererWorkerDef extends WorkerBase {
    readonly type: "fisherman";
    readonly spot: GatherSpotId;
    /** Path from the hire stop to this dock. */
    readonly arrivalRoute: RouteId;
}

export interface SellerWorkerDef extends WorkerBase {
    readonly type: "salesperson";
    readonly booth: BoothId;
}

export interface ChopperWorkerDef extends WorkerBase {
    readonly type: "lumberjack";
    /** Their spot at the lumber camp (MAP.lumberCamp.restSpots). */
    readonly restSpot: number;
}

export interface HunterWorkerDef extends WorkerBase {
    readonly type: "hunter";
    /** The route to their stretch of forest. Their slot at the grill's basket is `storageSlot`. */
    readonly route: HunterRouteId;
}

export interface MinerWorkerDef extends WorkerBase {
    readonly type: "miner";
}

export type WorkerDef =
    GathererWorkerDef | SellerWorkerDef | ChopperWorkerDef | HunterWorkerDef | MinerWorkerDef;

/**
 * Every employee that can be hired. Each is permanent and has a fixed assignment. Fishermen
 * take the docks furthest from the market first, so the player keeps the closest free one.
 */
export const WORKERS = {
    fisherman_1: {
        level: 1,
        type: "fisherman",
        spot: "dock_3",
        storageSlot: 0,
        arrivalRoute: "stopToDock3",
    },
    fisherman_2: {
        level: 1,
        type: "fisherman",
        spot: "dock_2",
        storageSlot: 1,
        arrivalRoute: "stopToDock2",
    },
    fisherman_3: {
        level: 1,
        type: "fisherman",
        spot: "dock_1",
        storageSlot: 2,
        arrivalRoute: "stopToDock1",
    },
    salesperson_1: {
        level: 1,
        type: "salesperson",
        booth: "booth_1",
        storageSlot: 0,
    },
    salesperson_2: {
        level: 1,
        type: "salesperson",
        booth: "booth_2",
        storageSlot: 1,
    },
    /** Map level 2: three lumberjacks, hired at their camp once the map has grown. */
    lumberjack_1: {
        level: 2,
        type: "lumberjack",
        restSpot: 0,
        storageSlot: 0,
    },
    lumberjack_2: {
        level: 2,
        type: "lumberjack",
        restSpot: 1,
        storageSlot: 1,
    },
    lumberjack_3: {
        level: 2,
        type: "lumberjack",
        restSpot: 2,
        storageSlot: 2,
    },
    /** Map level 2, once the grill stands: three hunters (one per gate). */
    hunter_1: {
        level: 2,
        type: "hunter",
        route: "east",
        storageSlot: 0,
    },
    hunter_2: {
        level: 2,
        type: "hunter",
        route: "north",
        storageSlot: 1,
    },
    hunter_3: {
        level: 2,
        type: "hunter",
        route: "west",
        storageSlot: 2,
    },
    /** Once the cannery stands: three miners for the quarry. */
    miner_1: { level: 2, type: "miner", storageSlot: 0 },
    miner_2: { level: 2, type: "miner", storageSlot: 1 },
    miner_3: { level: 2, type: "miner", storageSlot: 2 },
} as const satisfies Record<string, WorkerDef>;

export type WorkerId = keyof typeof WORKERS;
export const WORKER_IDS = keysOf(WORKERS);

/** Most a worker carries. */
export function workerCapacity(worker: WorkerId): number {
    return WORKER_TYPES[WORKERS[worker].type].capacity;
}
