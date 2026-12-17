import type { Point } from "@/game/core/math/vec2";
import { keysOf, recordFrom } from "@/game/core/records";
import { MAP } from "./map";
import type { ConstructionId, MarketLevel } from "./buildings";
import { atMarket, type MapLevel } from "./mapLevels";
import type { ResourceId } from "./resources";
import type { WorkerId } from "./workers";

/** Named moments in progression that can gate purchases. */
export type MilestoneId = "first_sale" | "level_1_complete";

export type PurchaseEffect =
    | { readonly kind: "hire"; readonly worker: WorkerId }
    /** Raises the market hall to `level`: bigger, grander, more storage, more customers. */
    | { readonly kind: "upgradeMarket"; readonly level: MarketLevel }
    /** Upgrades the house, which grows the map to `level` (mapLevels.ts). */
    | { readonly kind: "expand"; readonly level: MapLevel }
    /** Puts up a building paid for with materials as well as money. */
    | { readonly kind: "construct"; readonly building: ConstructionId }
    /** A bigger backpack: the player carries up to `perGood` of each good. */
    | { readonly kind: "carry"; readonly perGood: number };

export type PurchaseRequirement =
    { readonly purchase: PurchaseId } | { readonly milestone: MilestoneId };

export interface PurchaseDef {
    /** Money to pay. */
    readonly cost: number;
    /**
     * Resources to bring as well (constructions only): the player drops them on the plate, which
     * keeps them, while paying. The purchase completes once both are in.
     */
    readonly materials?: { readonly resource: ResourceId; readonly amount: number };
    /**
     * Centre of the pad the player stands on to pay, at map level 1: a pad `atMarket` moves
     * with the market (`purchasePosition`).
     */
    readonly position: Point;
    readonly atMarket?: boolean;
    readonly radius: number;
    /** The pad appears once all of these are met. */
    readonly requires: readonly PurchaseRequirement[];
    readonly effect: PurchaseEffect;
}

/** Where backpacks are bought: clear of the hut, the cabin and the paths to their doors. */
const BACKPACK_PAD = { x: 5.7, z: -0.7 };

const PURCHASE_DATA = {
    /* Fishermen are all hired on one pad, at their stop beside the far dock. */
    fisherman_1: {
        cost: 50,
        position: MAP.fisherStop.pad,
        radius: 1,
        requires: [{ milestone: "first_sale" }],
        effect: { kind: "hire", worker: "fisherman_1" },
    },
    /*
     * Salespeople are hired on one pad, beside the hall's front west corner where the camera
     * always sees it: the second takes it over once the first is hired and the market has its
     * second counter, for the same price.
     */
    salesperson_1: {
        cost: 100,
        position: { x: -5.9, z: 11.7 },
        atMarket: true,
        radius: 0.95,
        requires: [{ purchase: "fisherman_1" }],
        effect: { kind: "hire", worker: "salesperson_1" },
    },
    fisherman_2: {
        cost: 150,
        position: MAP.fisherStop.pad,
        radius: 1,
        requires: [{ purchase: "fisherman_1" }],
        effect: { kind: "hire", worker: "fisherman_2" },
    },
    /**
     * Raises the market hall a level. Each plate stands on the plot the hall grows onto, east of
     * it (`marketExtension`): the second level (a second counter) at map level 1, the third and
     * fourth once the map has grown.
     */
    market_2: {
        cost: 200,
        position: { x: 0.6, z: 9.3 },
        atMarket: true,
        radius: 1.4,
        requires: [{ purchase: "fisherman_1" }],
        effect: { kind: "upgradeMarket", level: 2 },
    },
    market_3: {
        cost: 800,
        position: { x: 4, z: 9.3 },
        atMarket: true,
        radius: 1.4,
        requires: [{ purchase: "house_level_2" }, { purchase: "market_2" }],
        effect: { kind: "upgradeMarket", level: 3 },
    },
    market_4: {
        cost: 1200,
        position: { x: 7.4, z: 9.3 },
        atMarket: true,
        radius: 1.4,
        requires: [{ purchase: "market_3" }],
        effect: { kind: "upgradeMarket", level: 4 },
    },
    salesperson_2: {
        cost: 100,
        position: { x: -5.9, z: 11.7 },
        atMarket: true,
        radius: 0.95,
        requires: [{ purchase: "salesperson_1" }, { purchase: "market_2" }],
        effect: { kind: "hire", worker: "salesperson_2" },
    },
    fisherman_3: {
        cost: 500,
        position: MAP.fisherStop.pad,
        radius: 1,
        requires: [{ purchase: "fisherman_2" }],
        effect: { kind: "hire", worker: "fisherman_3" },
    },
    /**
     * The lumber yard (the log crib and the lumber camp), built in front of its plot
     * (MAP.lumberYard) once the map has grown: ten trees' logs and some money. The level 2
     * tutorial walks the player through it.
     */
    lumber_yard: {
        cost: 250,
        materials: { resource: "log", amount: 20 },
        position: MAP.lumberYard.buildPad,
        radius: 1.2,
        requires: [{ purchase: "house_level_2" }],
        effect: { kind: "construct", building: "lumber_yard" },
    },
    /*
     * Lumberjacks are hired on one plate at the lumber camp's yard (MAP.lumberCamp) once the lumber
     * yard stands; each next one takes it over once the one before is hired.
     */
    lumberjack_1: {
        cost: 300,
        position: MAP.lumberCamp.hirePad,
        radius: 1,
        requires: [{ purchase: "lumber_yard" }],
        effect: { kind: "hire", worker: "lumberjack_1" },
    },
    lumberjack_2: {
        cost: 500,
        position: MAP.lumberCamp.hirePad,
        radius: 1,
        requires: [{ purchase: "lumberjack_1" }],
        effect: { kind: "hire", worker: "lumberjack_2" },
    },
    lumberjack_3: {
        cost: 800,
        position: MAP.lumberCamp.hirePad,
        radius: 1,
        requires: [{ purchase: "lumberjack_2" }],
        effect: { kind: "hire", worker: "lumberjack_3" },
    },
    /**
     * The grill, built on its plot in the north-east (MAP.grill) once the lumber yard stands:
     * a few trees' logs and a little money. The level 2 tutorial goes on to it.
     */
    grill: {
        cost: 200,
        materials: { resource: "log", amount: 12 },
        position: MAP.grill.buildPad,
        radius: 1.2,
        requires: [{ purchase: "lumber_yard" }],
        effect: { kind: "construct", building: "grill" },
    },
    /* Hunters are hired on one plate in front of the grill, each next one once the one before is. */
    hunter_1: {
        cost: 200,
        position: { x: 16.4, z: -3.6 },
        radius: 1,
        requires: [{ purchase: "grill" }],
        effect: { kind: "hire", worker: "hunter_1" },
    },
    hunter_2: {
        cost: 300,
        position: { x: 16.4, z: -3.6 },
        radius: 1,
        requires: [{ purchase: "hunter_1" }],
        effect: { kind: "hire", worker: "hunter_2" },
    },
    hunter_3: {
        cost: 450,
        position: { x: 16.4, z: -3.6 },
        radius: 1,
        requires: [{ purchase: "hunter_2" }],
        effect: { kind: "hire", worker: "hunter_3" },
    },
    /**
     * The cannery, built beside the west gate (MAP.cannery) once the grill stands: logs and
     * some money. The ore rocks it needs metal from show up only once it is built.
     */
    cannery: {
        cost: 300,
        materials: { resource: "log", amount: 16 },
        position: MAP.cannery.buildPad,
        radius: 1.2,
        requires: [{ purchase: "grill" }],
        effect: { kind: "construct", building: "cannery" },
    },
    /* Miners are hired on one plate south of the factory, each next one once the one before is. */
    miner_1: {
        cost: 200,
        position: { x: -26.7, z: -0.6 },
        radius: 1,
        requires: [{ purchase: "cannery" }],
        effect: { kind: "hire", worker: "miner_1" },
    },
    miner_2: {
        cost: 300,
        position: { x: -26.7, z: -0.6 },
        radius: 1,
        requires: [{ purchase: "miner_1" }],
        effect: { kind: "hire", worker: "miner_2" },
    },
    miner_3: {
        cost: 450,
        position: { x: -26.7, z: -0.6 },
        radius: 1,
        requires: [{ purchase: "miner_2" }],
        effect: { kind: "hire", worker: "miner_3" },
    },
    /*
     * Backpacks are bought on one plate east of the house's door, each next one once the one
     * before is bought: 15, 20, then (once the map has grown) 25 of every good instead of
     * `BALANCE.player.carryPerGood`.
     */
    backpack_1: {
        cost: 120,
        position: BACKPACK_PAD,
        radius: 1,
        requires: [{ purchase: "fisherman_1" }],
        effect: { kind: "carry", perGood: 15 },
    },
    backpack_2: {
        cost: 350,
        position: BACKPACK_PAD,
        radius: 1,
        requires: [{ purchase: "backpack_1" }],
        effect: { kind: "carry", perGood: 20 },
    },
    backpack_3: {
        cost: 800,
        position: BACKPACK_PAD,
        radius: 1,
        requires: [{ purchase: "backpack_2" }, { purchase: "house_level_2" }],
        effect: { kind: "carry", perGood: 25 },
    },
    /** Beside the hut's west wall. Offered as soon as the tutorial ends (first fisherman hired). */
    house_level_2: {
        cost: 500,
        position: { x: -2.9, z: -2.5 },
        radius: 1,
        requires: [{ purchase: "fisherman_1" }],
        effect: { kind: "expand", level: 2 },
    },
} as const;

export type PurchaseId = keyof typeof PURCHASE_DATA;

/**
 * Everything the player can buy, with pads placed in the world. Hires and the market's second
 * level complete level 1; the house upgrade (once the first fisherman is hired) opens map
 * level 2, with the market's last two levels and the lumber yard, built in logs and money, where
 * lumberjacks are hired; then the grill (logs and money; its hunters) and the cannery
 * (logs and money; its miners, and the ore they mine). Backpacks, from the first fisherman on,
 * let the player carry more.
 */
export const PURCHASES: { readonly [K in PurchaseId]: PurchaseDef } = PURCHASE_DATA;

export const PURCHASE_IDS = keysOf(PURCHASES);

const padPositionsAt = (level: MapLevel) =>
    recordFrom(PURCHASE_IDS, (id) => {
        const { position, atMarket: moves } = PURCHASES[id];
        return moves ? atMarket(level, position) : position;
    });
const PAD_POSITIONS: { readonly [L in MapLevel]: Readonly<Record<PurchaseId, Point>> } = {
    1: padPositionsAt(1),
    2: padPositionsAt(2),
};

/** Centre of a purchase's pad at a map level. */
export function purchasePosition(level: MapLevel, purchase: PurchaseId): Point {
    return PAD_POSITIONS[level][purchase];
}
