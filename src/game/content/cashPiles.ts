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

/** One pile per booth, beside the counter on the operator's side (the side the player uses). */
export const CASH_PILES = {
    booth_1: { position: { x: -3.4, z: 6.8 } },
    booth_2: { position: { x: 2.6, z: 6.8 } },
    booth_3: { position: { x: 8.6, z: 6.8 } },
} as const satisfies Record<string, CashPileDef>;

export type CashPileId = keyof typeof CASH_PILES;
export const CASH_PILE_IDS = keysOf(CASH_PILES);
