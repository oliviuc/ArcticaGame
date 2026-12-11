import { keysOf } from "@/game/core/records";
import type { Point } from "@/game/core/math/vec2";
import type { CashPileId } from "./cashPiles";

export interface StorageDef {
    readonly capacity: number;
}

/**
 * One cashier spot (counter) in the market. The market is one stall that starts with a single
 * counter and is extended, through a purchase, by a section with a second one.
 */
export interface BoothDef {
    /** Built when a new game starts (otherwise bought through a purchase). */
    readonly initiallyBuilt: boolean;
    /** Centre of the counter. Operator stands behind it (-z), customers in front (+z). */
    readonly position: Point;
    /** Where customers' payments pile up until the player collects them. */
    readonly cashPile: CashPileId;
}

/** Shared numbers for every booth (counter). */
export const BOOTH_TYPE = {
    capacity: 20,
    transactionSeconds: 0.5,
} as const;

export const STORAGE = {
    capacity: 100,
} as const satisfies StorageDef;

export const BOOTHS = {
    booth_1: {
        initiallyBuilt: true,
        position: { x: -6, z: 10.3 },
        cashPile: "market",
    },
    /** The market's extension, one stall section (`MARKET_SECTION_WIDTH`) east of the first. */
    booth_2: {
        initiallyBuilt: false,
        position: { x: -2.6, z: 10.3 },
        cashPile: "market",
    },
} as const satisfies Record<string, BoothDef>;

/** The market stall is built in sections this wide, one per counter, side by side. */
export const MARKET_SECTION_WIDTH = 3.4;

export type BoothId = keyof typeof BOOTHS;
export const BOOTH_IDS = keysOf(BOOTHS);
