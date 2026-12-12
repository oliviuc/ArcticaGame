import { keysOf } from "@/game/core/records";
import type { BoothId } from "./buildings";
import type { GatherSpotId } from "./gatherSpots";
import type { RouteId } from "./map";
import type { MapLevel } from "./mapLevels";

/** What a gatherer can do at one level. Upgrades (purchases) raise the level. */
export interface GathererLevelDef {
    /** Units caught every `gatherInterval`. */
    readonly catchAmount: number;
    /** Most units carried before walking to storage. */
    readonly capacity: number;
}

/** Gatherers collect a resource at a spot and carry it to central storage. */
export interface GathererTypeDef {
    readonly kind: "gatherer";
    readonly gatherInterval: number;
    /** Level 1 first. A newly hired gatherer is level 1. */
    readonly levels: readonly [GathererLevelDef, ...GathererLevelDef[]];
    readonly walkSpeed: number;
}

/** Sellers keep one booth stocked from central storage and serve its customers. */
export interface SellerTypeDef {
    readonly kind: "seller";
    readonly capacity: number;
    /** Leave to restock once the booth holds this many units or fewer. */
    readonly restockThreshold: number;
    readonly walkSpeed: number;
}

/**
 * Choppers fell trees in the forest outside the fence and carry the logs to the wood yard,
 * resting at their camp while it is full. Each tree gives `BALANCE.forest.logsPerTree` logs.
 */
export interface ChopperTypeDef {
    readonly kind: "chopper";
    /** Most logs carried before walking to the wood yard. */
    readonly capacity: number;
    /** Seconds to fell one tree. */
    readonly chopSeconds: number;
    readonly walkSpeed: number;
}

export const WORKER_TYPES = {
    fisherman: {
        kind: "gatherer",
        gatherInterval: 2,
        levels: [
            { catchAmount: 1, capacity: 5 },
            { catchAmount: 2, capacity: 10 },
            { catchAmount: 3, capacity: 30 },
        ],
        walkSpeed: 3.2,
    },
    salesperson: {
        kind: "seller",
        capacity: 20,
        restockThreshold: 3,
        walkSpeed: 3.4,
    },
    /** A little slower at a tree than the player, carrying three trees' logs. */
    lumberjack: {
        kind: "chopper",
        capacity: 6,
        chopSeconds: 2.5,
        walkSpeed: 3.2,
    },
} as const satisfies Record<string, GathererTypeDef | SellerTypeDef | ChopperTypeDef>;

export type WorkerTypeId = keyof typeof WORKER_TYPES;

interface WorkerBase {
    /**
     * The map level it is hired at. Level 1's goal covers only the workers of level 1; a
     * worker of a later level is an extra.
     */
    readonly level: MapLevel;
    /** Index into the storage slots for this worker's kind (MAP.storage / MAP.woodYard). */
    readonly storageSlot: number;
    /** Path from the house door to the workplace when first hired. */
    readonly arrivalRoute: RouteId;
}

export interface GathererWorkerDef extends WorkerBase {
    readonly type: "fisherman";
    readonly spot: GatherSpotId;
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

export type WorkerDef = GathererWorkerDef | SellerWorkerDef | ChopperWorkerDef;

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
        arrivalRoute: "doorToPond",
    },
    fisherman_2: {
        level: 1,
        type: "fisherman",
        spot: "dock_2",
        storageSlot: 1,
        arrivalRoute: "doorToPond",
    },
    fisherman_3: {
        level: 1,
        type: "fisherman",
        spot: "dock_1",
        storageSlot: 2,
        arrivalRoute: "doorToPond",
    },
    salesperson_1: {
        level: 1,
        type: "salesperson",
        booth: "booth_1",
        storageSlot: 0,
        arrivalRoute: "doorToMarket",
    },
    salesperson_2: {
        level: 1,
        type: "salesperson",
        booth: "booth_2",
        storageSlot: 1,
        arrivalRoute: "doorToMarket",
    },
    /** Map level 2: two lumberjacks, hired beside the sawmill once it stands. */
    lumberjack_1: {
        level: 2,
        type: "lumberjack",
        restSpot: 0,
        storageSlot: 0,
        arrivalRoute: "doorToCamp",
    },
    lumberjack_2: {
        level: 2,
        type: "lumberjack",
        restSpot: 1,
        storageSlot: 1,
        arrivalRoute: "doorToCamp",
    },
} as const satisfies Record<string, WorkerDef>;

export type WorkerId = keyof typeof WORKERS;
export const WORKER_IDS = keysOf(WORKERS);

/** Highest level a worker can reach. Sellers and choppers have a single level. */
export function maxWorkerLevel(worker: WorkerId): number {
    const type = WORKER_TYPES[WORKERS[worker].type];
    return type.kind === "gatherer" ? type.levels.length : 1;
}

/** A gatherer type's stats at a level (1-based), clamped to the levels it has. */
export function gathererLevel(type: GathererTypeDef, level: number): GathererLevelDef {
    const index = Math.min(Math.max(Math.floor(level), 1), type.levels.length) - 1;
    return type.levels[index] ?? type.levels[0];
}

/** How much a worker carries at a level (1-based). */
export function workerCapacity(worker: WorkerId, level: number): number {
    const type = WORKER_TYPES[WORKERS[worker].type];
    return type.kind === "gatherer" ? gathererLevel(type, level).capacity : type.capacity;
}
