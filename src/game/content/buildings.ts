import { keysOf } from "@/game/core/records";
import type { Point } from "@/game/core/math/vec2";
import type { CashPileId } from "./cashPiles";
import { recordFrom } from "@/game/core/records";
import { atMarket, MAP_LEVELS, type MapLevel } from "./mapLevels";
import { MAP } from "./map";
import { isSold, RESOURCE_IDS, type ResourceId } from "./resources";

/** How many of each resource something can hold. */
export type ResourceLimits = { readonly [R in ResourceId]?: number };

/**
 * The market is one building, a market hall, bought up through four levels. Each level makes it
 * bigger (more shelf bays across, `MAP.market.bayWidth` each) and grander, keeps more goods in
 * its storage (the shelves behind the counters, which the counters sell from) and draws more
 * customers. Levels 1 and 2 belong to map level 1; levels 3 and 4 open once the map has grown.
 */
export interface MarketLevelDef {
    /** The map level from which it can be bought. Level 1's goal covers those of map level 1. */
    readonly mapLevel: MapLevel;
    /** Shelf bays across the hall: the building is this many bays wide, plus its side walls. */
    readonly bays: number;
    /** Bays at the hall's east end that keep logs, once the market sells them (map level 2). */
    readonly logBays: number;
    /** Most of each good its storage keeps, once it is on sale (a good without one never is). */
    readonly stock: ResourceLimits;
    /** Seconds between customers arriving. */
    readonly spawnInterval: number;
}

export const MARKET_LEVELS = {
    1: {
        mapLevel: 1,
        bays: 2,
        logBays: 1,
        stock: { fish: 50, log: 25, steak: 20, can: 20 },
        spawnInterval: 1.5,
    },
    2: {
        mapLevel: 1,
        bays: 4,
        logBays: 1,
        stock: { fish: 100, log: 50, steak: 40, can: 40 },
        spawnInterval: 1.1,
    },
    3: {
        mapLevel: 2,
        bays: 6,
        logBays: 2,
        stock: { fish: 150, log: 75, steak: 60, can: 60 },
        spawnInterval: 0.9,
    },
    4: {
        mapLevel: 2,
        bays: 8,
        logBays: 2,
        stock: { fish: 200, log: 100, steak: 80, can: 80 },
        spawnInterval: 0.75,
    },
} as const satisfies Record<number, MarketLevelDef>;

export type MarketLevel = keyof typeof MARKET_LEVELS;

/** In order, lowest first. */
export const MARKET_LEVEL_IDS: readonly MarketLevel[] = [1, 2, 3, 4];

export function isMarketLevel(level: number): level is MarketLevel {
    return MARKET_LEVEL_IDS.some((known) => known === level);
}

/**
 * One cashier spot (counter) along the front of the market hall. The first is there from the
 * start; the second opens with the market's second level.
 */
export interface BoothDef {
    /** The market level that opens it. */
    readonly marketLevel: MarketLevel;
    /**
     * Centre of the counter at map level 1 (the market moves with the level: `boothPosition`).
     * Operator stands behind it (-z), customers in front (+z).
     */
    readonly position: Point;
    /** Where customers' payments pile up until the player collects them. */
    readonly cashPile: CashPileId;
}

/** Shared numbers for every counter. */
export const BOOTH_TYPE = {
    /** One sale by a salesperson... */
    transactionSeconds: 0.5,
    /** ...and by the player, who is quicker: serving in person pays off. */
    playerTransactionSeconds: 0.3,
} as const;

/** Buildings put up through a purchase paid in materials (logs, metal) as well as money. */
export type ConstructionId = "lumber_yard" | ProductionId;
export const CONSTRUCTION_IDS: readonly ConstructionId[] = ["lumber_yard", "grill", "cannery"];

/**
 * A machine that turns one good into another by itself, one unit after another, whenever its
 * hopper has every ingredient and the storage has room for what it makes. The player drops the
 * ingredients on its plate, its suppliers (hunters, miners, fishermen) unload into the hopper;
 * what it makes goes into the storage (its own section, beside it), where salespeople fetch it.
 */
export interface ProductionDef {
    /** What goes in: brought to its hopper by the player and the workers that supply it. */
    readonly input: ResourceId;
    /** Most units of each ingredient the hopper holds. */
    readonly hopper: number;
    /**
     * A second ingredient for each unit made (fish for a can), if any: it is brought to the
     * hopper too, where it has its own crate.
     */
    readonly extra: ResourceId | null;
    readonly output: ResourceId;
    /** Seconds to make one unit. */
    readonly seconds: number;
}

/**
 * The grill cooks raw meat into steaks; the cannery cans the fish brought to it in the metal
 * brought to it. Both are built at map level 2 (purchases.ts).
 */
export const PRODUCTIONS = {
    grill: { input: "meat", hopper: 40, extra: null, output: "steak", seconds: 1.2 },
    cannery: { input: "metal", hopper: 40, extra: "fish", output: "can", seconds: 1.35 },
} as const satisfies Record<string, ProductionDef>;

export type ProductionId = keyof typeof PRODUCTIONS;
export const PRODUCTION_IDS = keysOf(PRODUCTIONS);

/**
 * The storage is one store in several places, each keeping its own goods with its own pads and
 * worker slots: the fish basket by the pond (the shelter, from the start), the log crib (the
 * yard, with the lumber yard), the steak table by the grill and the can pallet by the cannery.
 */
export type StorageSectionId = "shelter" | "yard" | "grill" | "cannery";

export interface StorageSectionDef {
    readonly goods: readonly ResourceId[];
    /** The building that opens it; null for one there from the start. */
    readonly building: ConstructionId | null;
}

export const STORAGE_SECTIONS: { readonly [S in StorageSectionId]: StorageSectionDef } = {
    shelter: { goods: ["fish"], building: null },
    yard: { goods: ["log"], building: "lumber_yard" },
    grill: { goods: ["steak"], building: "grill" },
    cannery: { goods: ["can"], building: "cannery" },
};

export const STORAGE_SECTION_IDS = keysOf(STORAGE_SECTIONS);

/** The storage: most of each good it keeps, once the section keeping it is open. */
export const STORAGE = {
    capacity: { fish: 100, log: 500, steak: 80, can: 80 },
} as const satisfies { readonly capacity: ResourceLimits };

/** What the storage keeps once the buildings `isBuilt` accepts stand: a limit per good. */
export function storageLimits(isBuilt: (building: ConstructionId) => boolean): ResourceLimits {
    const capacity: ResourceLimits = STORAGE.capacity;
    const limits: { [R in ResourceId]?: number } = {};
    for (const section of STORAGE_SECTION_IDS) {
        const { goods, building } = STORAGE_SECTIONS[section];
        if (building && !isBuilt(building)) continue;
        for (const resource of goods) limits[resource] = capacity[resource] ?? 0;
    }
    return limits;
}

/**
 * What the market's storage keeps at a map level and market level: a limit per good on sale,
 * which is every good with a price that the map level trades or the storage keeps (`stored`:
 * steaks and cans once their buildings stand).
 */
export function marketStockLimits(
    level: MapLevel,
    market: MarketLevel,
    stored: readonly ResourceId[] = [],
): ResourceLimits {
    const traded: readonly ResourceId[] = MAP_LEVELS[level].goods;
    const stock: ResourceLimits = MARKET_LEVELS[market].stock;
    const limits: { [R in ResourceId]?: number } = {};
    for (const resource of RESOURCE_IDS) {
        if (!isSold(resource)) continue;
        if (!traded.includes(resource) && !stored.includes(resource)) continue;
        const limit = stock[resource] ?? 0;
        if (limit > 0) limits[resource] = limit;
    }
    return limits;
}

export const BOOTHS = {
    booth_1: {
        marketLevel: 1,
        position: { x: -3, z: 10.3 },
        cashPile: "market",
    },
    /** One counter further east, opened by the market's second level. */
    booth_2: {
        marketLevel: 2,
        position: { x: 0.4, z: 10.3 },
        cashPile: "market",
    },
} as const satisfies Record<string, BoothDef>;

export type BoothId = keyof typeof BOOTHS;
export const BOOTH_IDS = keysOf(BOOTHS);

const boothPositionsAt = (level: MapLevel) =>
    recordFrom(BOOTH_IDS, (booth) => atMarket(level, BOOTHS[booth].position));
const BOOTH_POSITIONS: { readonly [L in MapLevel]: Readonly<Record<BoothId, Point>> } = {
    1: boothPositionsAt(1),
    2: boothPositionsAt(2),
};

/** Centre of a counter at a map level. */
export function boothPosition(level: MapLevel, booth: BoothId): Point {
    return BOOTH_POSITIONS[level][booth];
}

/** An axis-aligned box on the ground. */
export interface GroundBox {
    readonly minX: number;
    readonly maxX: number;
    readonly minZ: number;
    readonly maxZ: number;
}

/** Width of the market hall at a market level: its bays and two side walls. */
export function marketWidth(market: MarketLevel): number {
    return MARKET_LEVELS[market].bays * MAP.market.bayWidth + 2 * MAP.market.sideWall;
}

/**
 * The market hall's solid part at a map level and market level: its shelves and the hall behind
 * them, from wall to wall. Its counters are solid too (`MAP.market.counter*`); the operators'
 * lane between them and the shelves is open at both ends.
 */
export function marketHallBox(level: MapLevel, market: MarketLevel): GroundBox {
    const { westX, counterZ, shelvesOffsetZ, backOffsetZ } = MAP.market;
    const { x, z } = MAP_LEVELS[level].marketShift;
    return {
        minX: westX + x,
        maxX: westX + marketWidth(market) + x,
        minZ: counterZ + backOffsetZ + z,
        maxZ: counterZ + shelvesOffsetZ + z,
    };
}

/** The ground the market's `market`-th level adds east of the level before (its plot). */
export function marketExtension(level: MapLevel, market: MarketLevel): GroundBox {
    const hall = marketHallBox(level, market);
    const previous = MARKET_LEVEL_IDS[MARKET_LEVEL_IDS.indexOf(market) - 1];
    const before = previous ? marketWidth(previous) : 0;
    return {
        minX: hall.minX + before,
        maxX: hall.maxX,
        minZ: hall.minZ,
        maxZ: hall.maxZ - MAP.market.shelvesOffsetZ + MAP.market.counterHalfDepth,
    };
}

/**
 * The market's own frame at a map level: its west wall's x and its counters' line z. The hall,
 * its shelves and its counters are laid out from here.
 */
export function marketOrigin(level: MapLevel): Point {
    return atMarket(level, { x: MAP.market.westX, z: MAP.market.counterZ });
}

/** Where salespeople walk into and out of the operators' lane: its open west end. */
export function marketLaneEntrance(level: MapLevel): Point {
    const { westX, counterZ, operatorOffsetZ, entranceGap } = MAP.market;
    return atMarket(level, { x: westX - entranceGap, z: counterZ + operatorOffsetZ });
}

/** Behind the hall's west end: salespeople go round it here between the lane and the storage. */
export function marketBackCorner(level: MapLevel): Point {
    const { westX, counterZ, backOffsetZ, entranceGap } = MAP.market;
    return atMarket(level, { x: westX - entranceGap, z: counterZ + backOffsetZ - entranceGap });
}
