import { keysOf } from "@/game/core/records";
import type { Point } from "@/game/core/math/vec2";

/**
 * A place where a business drops the money it earns. The money waits there, saved, until
 * the player walks into it (radius in `BALANCE.cash`). Any business can own one.
 */
export interface CashPileDef {
    /** Centre of the pile on the ground. Piles are not obstacles. */
    readonly position: Point;
}

/**
 * The market's one pile, for both counters: beside the stall's west end on the operator's side
 * (the side the player comes from), where the stall never grows.
 */
export const CASH_PILES = {
    market: { position: { x: -9, z: 9.2 } },
} as const satisfies Record<string, CashPileDef>;

export type CashPileId = keyof typeof CASH_PILES;
export const CASH_PILE_IDS = keysOf(CASH_PILES);
