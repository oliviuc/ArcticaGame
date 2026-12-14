import type { BoothId } from "@/game/content/buildings";
import type { CashPileId } from "@/game/content/cashPiles";
import type { GatherSpotId } from "@/game/content/gatherSpots";
import type { MapLevel } from "@/game/content/mapLevels";
import type { PurchaseId } from "@/game/content/purchases";
import type { ResourceId } from "@/game/content/resources";
import type { WorkerId } from "@/game/content/workers";
import type { InventoryId } from "./gameState";
import type { Mover, RouteWalker } from "@/game/core/movement/mover";

/**
 * Mutable per-step simulation data: positions, timers, queues, worker state machines.
 * Not saved (rebuilt on load) and never put in React state; renderers read it in useFrame.
 * Each slice is written only by the feature with the same name.
 */
export interface GameWorld {
    /** Simulation clock in seconds. Stops while the page is hidden. */
    time: number;
    terrain: TerrainWorld;
    player: PlayerWorld;
    economy: EconomyWorld;
    gathering: GatheringWorld;
    storage: StorageWorld;
    marketplace: MarketplaceWorld;
    staff: StaffWorld;
    customers: CustomersWorld;
    purchases: PurchasesWorld;
}

/** Axis-aligned rectangle on the ground plane. */
export interface Box {
    readonly minX: number;
    readonly maxX: number;
    readonly minZ: number;
    readonly maxZ: number;
}

export interface TerrainWorld {
    /** Solid boxes the player can't walk into (the storage, the market hall and its counters; the house is per map level). */
    obstacles: Box[];
    forest: ForestWorld;
    /** When the map last grew in this session, for its transition; null if it has not. Not saved. */
    growth: MapGrowth | null;
}

export interface MapGrowth {
    /** The level it grew from. */
    readonly from: MapLevel;
    /** Simulation time it grew at. */
    readonly at: number;
}

/**
 * Which of the current map level's trees (`MAP_SHAPES[level].trees`, by index) are felled. A
 * felled tree is a stump until it grows back. Not saved: a reload finds every tree standing.
 */
export interface ForestWorld {
    /** 1 for each felled tree, by tree index. */
    felled: Uint8Array;
    /** Simulation time each felled tree grows back at, by tree index. */
    regrowAt: Float64Array;
    /** Felled trees' indices, in no order. */
    felledList: number[];
    /** Goes up by one whenever a tree falls or grows back (renderers redraw the forest). */
    version: number;
}

export type PlayerActivity = "idle" | "walking" | "fishing" | "chopping" | "working";

export interface PlayerWorld extends Mover {
    /** Movement input, each axis -1..1 (set by the input layer). */
    intentX: number;
    intentZ: number;
    /** What the player is doing this step; drives animation. */
    activity: PlayerActivity;
    /** A shove in progress (something landed where they stood): its velocity and time left. */
    pushX: number;
    pushZ: number;
    pushLeft: number;
}

export interface EconomyWorld {
    /** Cash pile being collected, if any. */
    collectingPile: CashPileId | null;
    /** Money still to move in this collection (what the pile held when it started). */
    collectLeft: number;
    /** Money moved to the wallet per step, fixed when the collection starts. */
    collectRate: number;
}

/** A tree someone is chopping (player or lumberjack), kept for its progress ring. */
export interface TreeChop {
    inventory: InventoryId;
    /** Tree index at the current map level, or -1 for a free slot. */
    tree: number;
    /** 0..1 towards felling it, as of the last step it was chopped. */
    progress: number;
    /** Progress one step adds (renderers draw between steps with it). */
    rate: number;
    /** Simulation time it was last chopped; a chop not stepped since has stopped. */
    at: number;
}

/** One unclaimed log. Its final location is fixed as soon as its tree falls. */
export interface DroppedLog {
    readonly tree: number;
    readonly x: number;
    readonly z: number;
    readonly at: number;
    readonly heading: number;
}

export interface GatheringWorld {
    droppedLogs: DroppedLog[];
    /** The free spot the player is standing at, if any. */
    playerSpot: GatherSpotId | null;
    /** Seconds towards the player's next catch. */
    playerProgress: number;
    /** True while the player stands at a free fishing spot with a full inventory. */
    playerBlockedFull: boolean;
    /** The player has crossed the level 2 fence into the forest. */
    axesDeployed: boolean;
    /** The tree (index at the current map level) the player is chopping, or -1. */
    choppingTree: number;
    /** Independent progress for each tree, indexed like the forest. */
    chops: TreeChop[];
}

/** The fish basket's drop pad (fish), the log crib's drop pad (logs), or a good's take pad. */
export type StoragePad = "drop" | "yardDrop" | ResourceId;

/**
 * Where in the storage a good lies: the shelter (the fish basket) or the yard (the log crib).
 * One inventory, two places, each with its own pads and worker slots.
 */
export type StorageSection = "shelter" | "yard";

export interface StorageWorld {
    activePad: StoragePad | null;
    /** Seconds on the current pad. */
    dwell: number;
    transferTimer: number;
}

export interface BoothRuntime {
    /** A salesperson is assigned (hired), even if currently away restocking. */
    staffed: boolean;
    /** The player stands in the operator spot this step. */
    playerOperating: boolean;
    /** The salesperson is behind the counter this step. */
    sellerPresent: boolean;
    /** Timer for the player's own restocking while operating. */
    restockTimer: number;
}

export interface MarketplaceWorld {
    booths: Record<BoothId, BoothRuntime>;
    /** The hall's and its open counters' solid boxes, where the market stands now. */
    obstacles: Box[];
}

export type GathererPhase =
    /** Just hired: dropping in at the hire stop (`BALANCE.hiring`). */
    | "arriving"
    | "walkingToSpot"
    | "gathering"
    | "walkingToStorage"
    | "depositing"
    | "walkingToChair"
    | "sitting";

export type SellerPhase =
    | "walkingToBooth"
    | "restocking"
    | "selling"
    | "walkingToStorage"
    | "collecting"
    | "waitingAtStorage";

export type ChopperPhase =
    "walkingToRest" | "resting" | "walkingToTree" | "chopping" | "walkingToStorage" | "depositing";

interface WorkerEntityBase extends RouteWalker {
    readonly id: WorkerId;
    /** Seconds accumulated towards the phase's next action (catch, transfer). */
    timer: number;
}

export interface GathererEntity extends WorkerEntityBase {
    readonly kind: "gatherer";
    phase: GathererPhase;
}

export interface SellerEntity extends WorkerEntityBase {
    readonly kind: "seller";
    phase: SellerPhase;
    /** The part of the storage they are heading to or loading at. */
    section: StorageSection;
}

export interface ChopperEntity extends WorkerEntityBase {
    readonly kind: "chopper";
    phase: ChopperPhase;
    axesDeployed: boolean;
    /** The tree they are walking to or chopping (a forest index), or -1. */
    tree: number;
}

export type WorkerEntity = GathererEntity | SellerEntity | ChopperEntity;

export interface StaffWorld {
    /** Hired workers in hiring order. */
    workers: WorkerEntity[];
}

/** `waiting`: in the line that forms while every counter's queue is full (`waitingLine`). */
export type CustomerPhase = "inactive" | "waiting" | "approaching" | "queued" | "leaving";

export interface CustomerEntity extends RouteWalker {
    /** Fixed pool index; also picks the look. */
    readonly slot: number;
    /** Increments every time the slot is reused. */
    serial: number;
    phase: CustomerPhase;
    booth: BoothId;
    /** Position in the booth's queue (0 = being served next), or in the waiting line. */
    queueIndex: number;
    /** What they came to buy, and how many. */
    resource: ResourceId;
    order: number;
    /** Units still wanted. */
    remaining: number;
    /** Seconds spent at the front of a counter nobody operates (they give up after a while). */
    waited: number;
    /**
     * Someone behind the counter has seen them at the front: from then on they wait for their
     * order however long it takes, even while the counter is left to fetch it.
     */
    promised: boolean;
}

export interface CustomersWorld {
    /** Fixed pool, so customers are reused rather than created and destroyed. */
    slots: CustomerEntity[];
    spawnTimer: number;
    nextSerial: number;
    /** Customer slots per booth, front first (includes customers still walking there). */
    queues: Record<BoothId, number[]>;
    /**
     * Customer slots waiting for room in a queue (`MapLevelDef.customerLine`), first first;
     * includes those still walking up to it. No booth is chosen until they leave it.
     */
    waitingLine: number[];
    /** Seconds into the booth's current transaction; 0 when none is running. */
    serveTimers: Record<BoothId, number>;
}

export interface PurchasesWorld {
    /** Pad the player is standing on, if any. */
    activePad: PurchaseId | null;
    /** Seconds standing still (with money to spend) on the current pad. */
    dwell: number;
    /**
     * The purchase just completed, until the player steps off its pad. Nothing is paid
     * meanwhile, so the next pad in the same place (the next hire after a hire) never starts
     * in the same stay.
     */
    justCompleted: PurchaseId | null;
    /** Timer for dropping materials (logs) onto the current plate, one at a time. */
    materialTimer: number;
}
