import type { BoothId } from "./buildings";
import type { GatherSpotId } from "./gatherSpots";
import type { RouteId } from "./map";

/** Gatherers collect a resource at a spot and carry it to central storage. */
export interface GathererTypeDef {
    readonly kind: "gatherer";
    readonly gatherInterval: number;
    readonly capacity: number;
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

export const WORKER_TYPES = {
    fisherman: {
        kind: "gatherer",
        gatherInterval: 2,
        capacity: 5,
        walkSpeed: 3.2,
    },
    salesperson: {
        kind: "seller",
        capacity: 20,
        restockThreshold: 3,
        walkSpeed: 3.4,
    },
} as const satisfies Record<string, GathererTypeDef | SellerTypeDef>;

export type WorkerTypeId = keyof typeof WORKER_TYPES;

interface WorkerBase {
    /** Index into the storage slots for this worker's kind (MAP.storage.*Slots). */
    readonly storageSlot: number;
    /** Path from the base door to the workplace when first hired. */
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

export type WorkerDef = GathererWorkerDef | SellerWorkerDef;

/**
 * Every employee that can be hired. Each is permanent and has a fixed assignment. Fishermen
 * take the docks furthest from the market first, so the player keeps the closest free one.
 */
export const WORKERS = {
    fisherman_1: {
        type: "fisherman",
        spot: "dock_4",
        storageSlot: 0,
        arrivalRoute: "doorToPond",
    },
    fisherman_2: {
        type: "fisherman",
        spot: "dock_3",
        storageSlot: 1,
        arrivalRoute: "doorToPond",
    },
    fisherman_3: {
        type: "fisherman",
        spot: "dock_2",
        storageSlot: 2,
        arrivalRoute: "doorToPond",
    },
    fisherman_4: {
        type: "fisherman",
        spot: "dock_1",
        storageSlot: 3,
        arrivalRoute: "doorToPond",
    },
    salesperson_1: {
        type: "salesperson",
        booth: "booth_1",
        storageSlot: 0,
        arrivalRoute: "doorToMarket",
    },
    salesperson_2: {
        type: "salesperson",
        booth: "booth_2",
        storageSlot: 1,
        arrivalRoute: "doorToMarket",
    },
    salesperson_3: {
        type: "salesperson",
        booth: "booth_3",
        storageSlot: 2,
        arrivalRoute: "doorToMarket",
    },
} as const satisfies Record<string, WorkerDef>;

export type WorkerId = keyof typeof WORKERS;
