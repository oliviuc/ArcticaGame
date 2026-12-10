import { keysOf } from "@/game/core/records";
import type { Point } from "@/game/core/math/vec2";
import type { CashPileId } from "./cashPiles";

export interface StorageDef {
    readonly name: string;
    readonly capacity: number;
}

export interface BoothDef {
    readonly name: string;
    /** Built when a new game starts (otherwise bought through a purchase). */
    readonly initiallyBuilt: boolean;
    /** Centre of the counter. Operator stands behind it (-z), customers in front (+z). */
    readonly position: Point;
    /** Where customers' payments pile up until the player collects them. */
    readonly cashPile: CashPileId;
}

/** Shared numbers for every booth. */
export const BOOTH_TYPE = {
    capacity: 20,
    transactionSeconds: 1,
} as const;

export const STORAGE = {
    name: "Fish Storage",
    capacity: 100,
} as const satisfies StorageDef;

export const BOOTHS = {
    booth_1: {
        name: "Booth #1",
        initiallyBuilt: true,
        position: { x: -6, z: 6.6 },
        cashPile: "booth_1",
    },
    booth_2: {
        name: "Booth #2",
        initiallyBuilt: false,
        position: { x: 0, z: 6.6 },
        cashPile: "booth_2",
    },
    booth_3: {
        name: "Booth #3",
        initiallyBuilt: false,
        position: { x: 6, z: 6.6 },
        cashPile: "booth_3",
    },
} as const satisfies Record<string, BoothDef>;

export type BoothId = keyof typeof BOOTHS;
export const BOOTH_IDS = keysOf(BOOTHS);
