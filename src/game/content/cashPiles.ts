import { keysOf, recordFrom } from "@/game/core/records";
import { atMarket, type MapLevel } from "./mapLevels";
import type { Point } from "@/game/core/math/vec2";

/**
 * A place where a business drops the money it earns. The money waits there, saved, until
 * the player walks into it (radius in `BALANCE.cash`). Any business can own one.
 */
export interface CashPileDef {
    /**
     * Centre of the pile on the ground at map level 1 (it moves with the market:
     * `cashPilePosition`). Piles are not obstacles.
     */
    readonly position: Point;
}

/**
 * The market's one pile, for both counters: beside the hall's west end, by the operators' lane
 * (the side the player comes from), where the hall never grows.
 */
export const CASH_PILES = {
    market: { position: { x: -6.6, z: 8.7 } },
} as const satisfies Record<string, CashPileDef>;

export type CashPileId = keyof typeof CASH_PILES;
export const CASH_PILE_IDS = keysOf(CASH_PILES);

const pilePositionsAt = (level: MapLevel) =>
    recordFrom(CASH_PILE_IDS, (pile) => atMarket(level, CASH_PILES[pile].position));
const PILE_POSITIONS: { readonly [L in MapLevel]: Readonly<Record<CashPileId, Point>> } = {
    1: pilePositionsAt(1),
    2: pilePositionsAt(2),
};

/** Centre of a pile at a map level. */
export function cashPilePosition(level: MapLevel, pile: CashPileId): Point {
    return PILE_POSITIONS[level][pile];
}
