import { keysOf } from "@/game/core/records";
import type { Point } from "@/game/core/math/vec2";
import type { CashPileId } from "./cashPiles";
import { recordFrom } from "@/game/core/records";
import { atMarket, MAP_LEVELS, type MapLevel } from "./mapLevels";
import type { ResourceId } from "./resources";

/** How many of each resource something can hold. */
export type ResourceLimits = { readonly [R in ResourceId]?: number };

export interface StorageDef {
    /** Most of each resource kept, once the map level trades it (`MapLevelDef.goods`). */
    readonly capacity: { readonly [R in ResourceId]: number };
}

/**
 * One cashier spot (counter) in the market. The market is one stall that starts with a single
 * counter and is extended, through purchases, by a section per further counter.
 */
export interface BoothDef {
    /**
     * The map level from which it can be bought. Level 1's goal covers only the counters of
     * level 1; a counter of a later level is an extra.
     */
    readonly level: MapLevel;
    /** Built when a new game starts (otherwise bought through a purchase). */
    readonly initiallyBuilt: boolean;
    /**
     * Centre of the counter at map level 1 (the market moves with the level: `boothPosition`).
     * Operator stands behind it (-z), customers in front (+z).
     */
    readonly position: Point;
    /** Where customers' payments pile up until the player collects them. */
    readonly cashPile: CashPileId;
}

/** Shared numbers for every booth (counter). */
export const BOOTH_TYPE = {
    /** Most of each good on sale a counter holds, once the map level trades it. */
    capacity: { fish: 40, log: 20 },
    transactionSeconds: 0.5,
} as const satisfies {
    capacity: { readonly [R in ResourceId]: number };
    transactionSeconds: number;
};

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

/** What one market counter holds at a map level: a limit for each good on sale. */
export function boothLimits(level: MapLevel): ResourceLimits {
    return limitsFor(MAP_LEVELS[level].goods, (resource) => BOOTH_TYPE.capacity[resource]);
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
        level: 1,
        initiallyBuilt: true,
        position: { x: -6, z: 10.3 },
        cashPile: "market",
    },
    /** The market's extension, one stall section (`MARKET_SECTION_WIDTH`) east of the first. */
    booth_2: {
        level: 1,
        initiallyBuilt: false,
        position: { x: -2.6, z: 10.3 },
        cashPile: "market",
    },
    /** The map's second level adds two more sections, each again one section east. */
    booth_3: {
        level: 2,
        initiallyBuilt: false,
        position: { x: 0.8, z: 10.3 },
        cashPile: "market",
    },
    booth_4: {
        level: 2,
        initiallyBuilt: false,
        position: { x: 4.2, z: 10.3 },
        cashPile: "market",
    },
} as const satisfies Record<string, BoothDef>;

/** The market stall is built in sections this wide, one per counter, side by side. */
export const MARKET_SECTION_WIDTH = 3.4;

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
