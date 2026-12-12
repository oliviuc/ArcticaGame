import { BALANCE } from "@/game/content/balance";
import { CASH_PILE_IDS, cashPilePosition, type CashPileId } from "@/game/content/cashPiles";
import { getMapLevel } from "@/game/features/terrain";
import { amountPerStep, isWholeAmount } from "@/game/core/math/amount";
import { fail, OK, type Result } from "@/game/core/result";
import { isPlayerWithin } from "@/game/features/player";
import type { Game } from "@/game/state/game";
import type { GameState } from "@/game/state/gameState";
import type { EconomyWorld } from "@/game/state/gameWorld";

export type CollectFailure = "invalid_amount" | "insufficient_cash";

export function createEconomyWorld(): EconomyWorld {
    return { collectingPile: null, collectLeft: 0, collectRate: 0 };
}

/** Money waiting at one pile. */
export function getPileCash(state: GameState, pile: CashPileId): number {
    return state.economy.cash[pile] ?? 0;
}

/** Money waiting at every pile together (earned, not yet spendable). */
export function getUncollectedCash(state: GameState): number {
    let total = 0;
    for (const pile of CASH_PILE_IDS) total += getPileCash(state, pile);
    return total;
}

/** The pile holding the most uncollected cash, or null when every pile is empty. */
export function getFullestPile(state: GameState): CashPileId | null {
    let fullest: CashPileId | null = null;
    let most = 0;
    for (const pile of CASH_PILE_IDS) {
        const cash = getPileCash(state, pile);
        if (cash > most) {
            most = cash;
            fullest = pile;
        }
    }
    return fullest;
}

/**
 * A business earned `amount`: it lands on the business's cash pile (not the wallet) and
 * counts as income straight away. The pile keeps growing while nobody collects it.
 */
export function depositCash(
    game: Game,
    pile: CashPileId,
    amount: number,
): Result<"invalid_amount"> {
    if (!isWholeAmount(amount)) return fail("invalid_amount");
    game.store.setState((s) => ({
        economy: {
            ...s.economy,
            totalEarned: s.economy.totalEarned + amount,
            cash: { ...s.economy.cash, [pile]: getPileCash(s, pile) + amount },
        },
    }));
    game.events.emit("cashDeposited", { pile, amount });
    return OK;
}

/** Moves exactly `amount` from a pile to the wallet in one update, or nothing. */
export function collectCash(game: Game, pile: CashPileId, amount: number): Result<CollectFailure> {
    if (!isWholeAmount(amount)) return fail("invalid_amount");
    const state = game.store.getState();
    const available = getPileCash(state, pile);
    if (available < amount) return fail("insufficient_cash");
    const remaining = available - amount;
    game.store.setState({
        economy: {
            ...state.economy,
            money: state.economy.money + amount,
            cash: { ...state.economy.cash, [pile]: remaining },
        },
    });
    game.events.emit("cashCollected", { pile, amount, remaining });
    return OK;
}

/** Seconds a collection of `amount` should take (bigger piles take a little longer). */
function collectSeconds(amount: number): number {
    const { min, perDollar, max } = BALANCE.cash.collectSeconds;
    return Math.min(min + amount * perDollar, max);
}

function pileUnderPlayer(game: Game, state: GameState): CashPileId | null {
    const level = getMapLevel(state);
    for (const pile of CASH_PILE_IDS) {
        if (getPileCash(state, pile) <= 0) continue;
        if (isPlayerWithin(game, cashPilePosition(level, pile), BALANCE.cash.collectRadius))
            return pile;
    }
    return null;
}

/**
 * Walking into a pile with money collects it: no button, no delay. Everything on the pile at
 * that moment is moved at a steady amount per step (the stack shrinks as the wallet grows),
 * and the collection finishes even if the player walks on, so running past never leaves
 * part of it behind. Money that arrives meanwhile waits for the next visit.
 */
export function cashCollectionSystem(game: Game, dt: number): void {
    const world = game.world.economy;
    const state = game.store.getState();
    if (!world.collectingPile || world.collectLeft <= 0) {
        const pile = pileUnderPlayer(game, state);
        world.collectingPile = pile;
        world.collectLeft = pile ? getPileCash(state, pile) : 0;
        world.collectRate = amountPerStep(world.collectLeft, collectSeconds(world.collectLeft), dt);
    }
    const pile = world.collectingPile;
    if (!pile) return;
    const amount = Math.min(world.collectRate, world.collectLeft, getPileCash(state, pile));
    world.collectLeft = collectCash(game, pile, amount).ok ? world.collectLeft - amount : 0;
}
