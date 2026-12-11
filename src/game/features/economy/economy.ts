import { isWholeAmount } from "@/game/core/math/amount";
import { fail, OK, type Result } from "@/game/core/result";
import type { Game } from "@/game/state/game";
import type { EconomyState, GameState } from "@/game/state/gameState";

export type SpendFailure = "invalid_amount" | "insufficient_funds";

export function createEconomyState(money = 0, totalEarned = 0): EconomyState {
    return { money, totalEarned, cash: {} };
}

/** The wallet: what the player can spend. Uncollected cash is not included. */
export function getMoney(state: GameState): number {
    return state.economy.money;
}

/** Lifetime income, counted when earned (deposited), not when collected. */
export function getTotalEarned(state: GameState): number {
    return state.economy.totalEarned;
}

/**
 * Credits the wallet directly (rewards, tools and tests). Businesses don't use this: their
 * income goes to a cash pile (`depositCash`) and reaches the wallet when collected.
 */
export function earnMoney(game: Game, amount: number): void {
    if (!isWholeAmount(amount)) return;
    game.store.setState((s) => ({
        economy: {
            ...s.economy,
            money: s.economy.money + amount,
            totalEarned: s.economy.totalEarned + amount,
        },
    }));
}

/** Deducts exactly `amount` or nothing. */
export function spendMoney(game: Game, amount: number): Result<SpendFailure> {
    if (!isWholeAmount(amount)) return fail("invalid_amount");
    const { economy } = game.store.getState();
    if (economy.money < amount) return fail("insufficient_funds");
    game.store.setState({ economy: { ...economy, money: economy.money - amount } });
    return OK;
}
