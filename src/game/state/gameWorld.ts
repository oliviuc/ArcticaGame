import type { BoothId, ProductionId, StorageSectionId } from "@/game/content/buildings";
import type { CashPileId } from "@/game/content/cashPiles";
import type { GatherSpotId } from "@/game/content/gatherSpots";
import type { MapLevel } from "@/game/content/mapLevels";
import type { PurchaseId } from "@/game/content/purchases";
import type { ResourceId } from "@/game/content/resources";
import type { WorkerId } from "@/game/content/workers";
import type { InventoryId } from "./gameState";
import type { Mover, RouteWalker } from "@/game/core/movement/mover";
import type { Rng } from "@/game/core/random/rng";

/**
 * Mutable per-step simulation data: positions, timers, queues, worker state machines.
 * Not saved (rebuilt on load) and never put in React state; renderers read it in useFrame.
 * Each slice is written only by the feature with the same name.
 */
export interface GameWorld {
    /** Simulation clock in seconds. Stops while the page is hidden. */
    time: number;
    skillChain: SkillChainWorld;
    groundLoot: GroundLootWorld;
    terrain: TerrainWorld;
    player: PlayerWorld;
    economy: EconomyWorld;
    gathering: GatheringWorld;
    storage: StorageWorld;
    marketplace: MarketplaceWorld;
    staff: StaffWorld;
    customers: CustomersWorld;
    purchases: PurchasesWorld;
    hunting: HuntingWorld;
    mining: MiningWorld;
    production: ProductionWorld;
}

/** Perfect reels in a row, and when the run lapses. */
export interface SkillChainWorld {
    chain: number;
    chainUntil: number;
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
    /** 1 for each standing golden pine, by tree index (`BALANCE.forest.golden`). */
    golden: Uint8Array;
    /** The map level `golden` was rolled for (0: not yet); the next step rolls it afresh. */
    goldenLevel: number;
    /** The golden pines' own seeded dice, so rolling them never shifts the game's other luck. */
    luck: Rng;
}

export type PlayerActivity =
    "idle" | "walking" | "fishing" | "chopping" | "hunting" | "mining" | "working" | "fainted";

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
    /** Health left (`BALANCE.player.health`); not saved, a reload finds it full. */
    health: number;
    /** Simulation time something last hurt them (health refills a while after). */
    hurtAt: number;
    /** While fainted, the simulation time they wake up at home; 0 while up. */
    faintedUntil: number;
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

/** Goods that can lie loose on the snow: what trees, bears and rocks break into. */
export type LootResource = "log" | "meat" | "metal";

/** One unclaimed piece. Where it lands is fixed as soon as it is dropped. */
export interface GroundItem {
    readonly resource: LootResource;
    /** Where it burst out of (the trunk, bear or rock), and how high. */
    readonly fromX: number;
    readonly fromZ: number;
    readonly fromY: number;
    readonly x: number;
    readonly z: number;
    readonly at: number;
    readonly heading: number;
}

export interface GroundLootWorld {
    items: GroundItem[];
    /** Simulation time from which the next loose piece can fly into the player's bag. */
    pickupAt: number;
}

export interface GatheringWorld {
    /** The free spot the player is standing at, if any. */
    playerSpot: GatherSpotId | null;
    /** Seconds towards the player's next catch. */
    playerProgress: number;
    /** Where this cast's timing zone starts (0..1 of the catch), or -1 until a cast begins. */
    reelStart: number;
    reelAttempted: boolean;
    perfectStreak: number;
    /** True while the player stands at a free fishing spot with a full inventory. */
    playerBlockedFull: boolean;
    /** The player has crossed the level 2 fence into the forest. */
    inForest: boolean;
    /** The tree (index at the current map level) the player is chopping, or -1. */
    choppingTree: number;
    /** Independent progress for each tree, indexed like the forest. */
    chops: TreeChop[];
    /**
     * 0..1 through the player's current swing: every tree in reach is cut in time with it, so
     * each blow lands on all of them at once.
     */
    swingPhase: number;
    /** Trees in the player's TIMBER chain (0: none running) and when it runs out. */
    timberChain: number;
    timberUntil: number;
}

/** The fish basket's drop pad (fish), the log crib's drop pad (logs), or a good's take pad. */
export type StoragePad = "drop" | "yardDrop" | ResourceId;

/**
 * Where in the storage a good lies: the shelter (the fish basket), the yard (the log crib), the
 * grill's steak table or the cannery's can pallet. One inventory, several places, each with its
 * own pads and worker slots.
 */
export type StorageSection = StorageSectionId;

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
    | "walkingToSpot"
    | "gathering"
    | "walkingToStorage"
    | "depositing"
    | "walkingToChair"
    | "sitting"
    /** Taking a bag of fish to the cannery's crate while it runs low, and emptying it there. */
    | "walkingToHopper"
    | "unloading";

export type SellerPhase =
    | "walkingToBooth"
    | "restocking"
    | "selling"
    | "walkingToStorage"
    | "collecting"
    | "waitingAtStorage";

export type ChopperPhase =
    "walkingToRest" | "resting" | "walkingToTree" | "chopping" | "walkingToStorage" | "depositing";

export type HunterPhase =
    /** Out through the gate to the woods. */
    | "walkingToForest"
    /** In the woods: after the nearest bear, bonking it once in reach (or waiting for one). */
    | "hunting"
    | "walkingToHopper"
    | "unloading"
    /** The grill's basket is full: waiting beside it for room. */
    | "waitingAtHopper";

export type MinerPhase =
    | "walkingToRock"
    | "mining"
    /** Every quarry rock is mined out: waiting there for the ore to grow back. */
    | "waitingForOre"
    | "walkingToHopper"
    | "unloading"
    | "waitingAtHopper";

interface WorkerEntityBase extends RouteWalker {
    readonly id: WorkerId;
    /** Seconds accumulated towards the phase's next action (catch, transfer). */
    timer: number;
}

export interface GathererEntity extends WorkerEntityBase {
    readonly kind: "gatherer";
    phase: GathererPhase | "arriving";
}

export interface SellerEntity extends WorkerEntityBase {
    readonly kind: "seller";
    phase: SellerPhase | "arriving";
    /** The part of the storage they are heading to or loading at. */
    section: StorageSection;
}

export interface ChopperEntity extends WorkerEntityBase {
    readonly kind: "chopper";
    phase: ChopperPhase | "arriving";
    inForest: boolean;
    /** The tree they are walking to or chopping (a forest index), or -1. */
    tree: number;
}

export interface HunterEntity extends WorkerEntityBase {
    readonly kind: "hunter";
    phase: HunterPhase | "arriving";
    /** The bear they are after (an index at the current map level), or -1. */
    bear: number;
    /** Seconds into their current swing at it. */
    swing: number;
}

export interface MinerEntity extends WorkerEntityBase {
    readonly kind: "miner";
    phase: MinerPhase | "arriving";
    /** The rock they are walking to or mining (an index at the current map level), or -1. */
    rock: number;
    /** Seconds into their current swing at it. */
    swing: number;
}

export type WorkerEntity =
    GathererEntity | SellerEntity | ChopperEntity | HunterEntity | MinerEntity;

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
    /** What they came to buy: how many of each good (0 for goods they don't want). */
    readonly order: Record<ResourceId, number>;
    /** Units of each good still wanted. */
    readonly remaining: Record<ResourceId, number>;
    /** Seconds spent at the front of a counter nobody operates (they give up after a while). */
    waited: number;
    /**
     * Someone behind the counter has seen them at the front: from then on they wait for their
     * order however long it takes, even while the counter is left to fetch it.
     */
    promised: boolean;
    /** A VIP: orders big and pays a multiple (`BALANCE.customers.vip`). At most one is about. */
    vip: boolean;
    /** Simulation time a VIP walks out by if not fully served; Infinity for everyone else. */
    leaveBy: number;
    /** Simulation time of the last sale to them (they hop for joy as they leave); -Infinity before. */
    servedAt: number;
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
    /**
     * The market's sale streak: sales in a row at any operated counter (the player's or a
     * cashier's), each within `BALANCE.customers.streak.graceSeconds` of the last. Not saved.
     */
    streak: number;
    /** Simulation time of the streak's last sale. */
    streakAt: number;
    /** Tips the streak has paid so far. */
    streakTips: number;
    /** The streak's sales that count towards its next rush hour (those outside one). */
    rushSales: number;
    /** Simulation time rush hour ends at; 0 while there is none. */
    rushUntil: number;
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

/**
 * The wild bears of the current map level (`BEARS`), by index. Not saved: a reload finds every
 * bear back in the woods.
 */
export interface HuntingWorld {
    /** Health each bear has left; 0 while it is knocked out. */
    health: Uint8Array;
    /** Simulation time each knocked-out bear comes back. */
    respawnAt: Float64Array;
    /** Simulation time each bear was last hit (it flinches, for the show). */
    hitAt: Float64Array;
    /** Each bear's own roaming clock (it runs while the bear walks its loop). */
    roam: Float64Array;
    /** Where each bear stands, now and a step ago (NaN until first placed), and its facing. */
    x: Float64Array;
    z: Float64Array;
    prevX: Float64Array;
    prevZ: Float64Array;
    heading: Float64Array;
    /** 1 while a bear goes for the player. */
    chasing: Uint8Array;
    /** Seconds into each bear's bite wind-up (reared up), and when it last pounced. */
    bite: Float64Array;
    bitAt: Float64Array;
    /** Simulation time until which each bear stands catching its breath after a pounce. */
    restUntil: Float64Array;
    /**
     * The player's last knockout: pieces of its meat still to be announced as landing in their
     * bag (`meatLanded`), of how many, and when the next one does.
     */
    meatPops: number;
    meatPopOf: number;
    meatPopAt: number;
    /** The player's swing: seconds into it, and the bear it is aimed at (-1: none in reach). */
    playerSwing: number;
    playerBear: number;
    /** The player is in reach of a bear with no room for its meat. */
    playerBlockedFull: boolean;
}

/**
 * The ore rocks of the current map level (`WILDS`), by index. Not saved: a reload finds every
 * rock whole.
 */
export interface MiningWorld {
    /** Metal left in each rock; 0 while it grows its ore back. */
    metal: Uint8Array;
    /** Simulation time each mined-out rock is whole again. */
    regrowAt: Float64Array;
    /** Simulation time each rock was last hit. */
    hitAt: Float64Array;
    /** The player's swing: seconds into it, and the rock it is aimed at (-1: none in reach). */
    playerSwing: number;
    playerRock: number;
    playerBlockedFull: boolean;
}

/** One production building's work in progress. */
export interface ProductionRuntime {
    /** A unit of its input is on the machine, being made into its output. */
    loaded: boolean;
    /** Seconds into making it. */
    timer: number;
    /** The player is on its drop plate (past the pad's start delay). */
    playerOnPlate: boolean;
    /** Seconds the player has stood on its drop plate. */
    dwell: number;
    /** Timer for unloading the player's bag into its hopper, one unit at a time. */
    transferTimer: number;
}

export type ProductionWorld = Record<ProductionId, ProductionRuntime>;
