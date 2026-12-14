import { keysOf } from "@/game/core/records";
import type { Point } from "@/game/core/math/vec2";
import type { CashPileId } from "./cashPiles";
import { recordFrom } from "@/game/core/records";
import { atMarket, MAP_LEVELS, type MapLevel } from "./mapLevels";
import { MAP } from "./map";
import type { ResourceId } from "./resources";

/** How many of each resource something can hold. */
export type ResourceLimits = { readonly [R in ResourceId]?: number };

export interface StorageDef {
    /** Most of each resource kept, once the map level trades it (`MapLevelDef.goods`). */
    readonly capacity: { readonly [R in ResourceId]: number };
}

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
    /** Most of each good its storage keeps, once the map level trades it. */
    readonly stock: { readonly [R in ResourceId]: number };
    /** Seconds between customers arriving. */
    readonly spawnInterval: number;
}

export const MARKET_LEVELS = {
    1: { mapLevel: 1, bays: 2, logBays: 1, stock: { fish: 50, log: 25 }, spawnInterval: 1.5 },
    2: { mapLevel: 1, bays: 4, logBays: 1, stock: { fish: 100, log: 50 }, spawnInterval: 1.1 },
    3: { mapLevel: 2, bays: 6, logBays: 2, stock: { fish: 150, log: 75 }, spawnInterval: 0.9 },
    4: { mapLevel: 2, bays: 8, logBays: 2, stock: { fish: 200, log: 100 }, spawnInterval: 0.75 },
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
    transactionSeconds: 0.5,
} as const;

/**
 * Fish in the basket by the pond; from map level 2, once the lumber yard is built, logs in the
 * log crib by the lumber camp.
 */
export const STORAGE = {
    capacity: { fish: 100, log: 500 },
} as const satisfies StorageDef;

/** What the storage keeps at a map level: a limit for each good the settlement trades. */
export function storageLimits(level: MapLevel): ResourceLimits {
    return limitsFor(MAP_LEVELS[level].goods, (resource) => STORAGE.capacity[resource]);
}

/** What the market's storage keeps at a map level and market level: a limit per good on sale. */
export function marketStockLimits(level: MapLevel, market: MarketLevel): ResourceLimits {
    return limitsFor(MAP_LEVELS[level].goods, (resource) => MARKET_LEVELS[market].stock[resource]);
}

function limitsFor(
    goods: readonly ResourceId[],
    limit: (resource: ResourceId) => number,
): ResourceLimits {
    const limits: { [R in ResourceId]?: number } = {};
    for (const resource of goods) limits[resource] = limit(resource);
    return limits;
}

/** Buildings put up through a purchase paid in materials (logs) as well as money. */
export type ConstructionId = "lumber_yard";
export const CONSTRUCTION_IDS: readonly ConstructionId[] = ["lumber_yard"];

export const BOOTHS = {
    booth_1: {
        marketLevel: 1,
        position: { x: -6, z: 10.3 },
        cashPile: "market",
    },
    /** One counter further east, opened by the market's second level. */
    booth_2: {
        marketLevel: 2,
        position: { x: -2.6, z: 10.3 },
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
