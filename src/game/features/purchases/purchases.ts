import { BALANCE } from "@/game/content/balance";
import { PURCHASE_IDS, PURCHASES, type PurchaseId } from "@/game/content/purchases";
import { amountPerStep, isWholeAmount } from "@/game/core/math/amount";
import { fail, OK, type Result } from "@/game/core/result";
import { getMoney, spendMoney } from "@/game/features/economy";
import { buildBooth, stockMarketGoods } from "@/game/features/marketplace";
import {
    facePlayerTowards,
    isPlayerWalking,
    isPlayerWithin,
    markPlayerBusy,
} from "@/game/features/player";
import { isMilestoneReached } from "@/game/features/progression";
import { hireWorker } from "@/game/features/staff";
import { upgradeStorage } from "@/game/features/storage";
import { expandMap } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { GameState, PurchasesState } from "@/game/state/gameState";
import type { PurchasesWorld } from "@/game/state/gameWorld";

export type PayFailure = "invalid_amount" | "unavailable" | "insufficient_funds" | "overpay";

export function createPurchasesState(): PurchasesState {
    return { paid: {} };
}

export function createPurchasesWorld(): PurchasesWorld {
    return { activePad: null, dwell: 0, justCompleted: null };
}

export function getPaid(state: GameState, purchase: PurchaseId): number {
    return state.purchases.paid[purchase] ?? 0;
}

export function getRemainingCost(state: GameState, purchase: PurchaseId): number {
    return Math.max(0, PURCHASES[purchase].cost - getPaid(state, purchase));
}

/** The money is all in. */
function isPurchaseComplete(state: GameState, purchase: PurchaseId): boolean {
    return getRemainingCost(state, purchase) === 0;
}

/** Shown in the world and payable: requirements met and not yet bought. */
export function isPurchaseAvailable(state: GameState, purchase: PurchaseId): boolean {
    if (isPurchaseComplete(state, purchase)) return false;
    for (const requirement of PURCHASES[purchase].requires) {
        const met =
            "purchase" in requirement
                ? isPurchaseComplete(state, requirement.purchase)
                : isMilestoneReached(state, requirement.milestone);
        if (!met) return false;
    }
    return true;
}

/**
 * Content guarantees each effect can apply (requirements chain each purchase after what it
 * needs, and a purchase completes only once), so their results are not checked here.
 */
function applyEffect(game: Game, purchase: PurchaseId): void {
    const effect = PURCHASES[purchase].effect;
    switch (effect.kind) {
        case "hire":
            hireWorker(game, effect.worker);
            return;
        case "build":
            buildBooth(game, effect.booth);
            return;
        case "expand":
            // The bigger settlement trades more: the storage keeps it and the market sells it.
            expandMap(game, effect.level);
            upgradeStorage(game, effect.level);
            stockMarketGoods(game, effect.level);
            return;
    }
}

/**
 * Puts `amount` towards a purchase. Never takes more than the remaining cost or the balance.
 * Partial payments are kept. Once the cost is covered the effect applies immediately.
 */
export function payTowardsPurchase(
    game: Game,
    purchase: PurchaseId,
    amount: number,
): Result<PayFailure> {
    const state = game.store.getState();
    if (!isWholeAmount(amount)) return fail("invalid_amount");
    if (!isPurchaseAvailable(state, purchase)) return fail("unavailable");
    if (amount > getRemainingCost(state, purchase)) return fail("overpay");
    const spent = spendMoney(game, amount);
    if (!spent.ok) return fail("insufficient_funds");
    const paid = getPaid(state, purchase) + amount;
    game.store.setState((s) => ({
        purchases: { paid: { ...s.purchases.paid, [purchase]: paid } },
    }));
    game.events.emit("purchasePaid", { purchase, amount });
    if (isPurchaseComplete(game.store.getState(), purchase)) {
        applyEffect(game, purchase);
        game.events.emit("purchaseCompleted", { purchase });
    }
    return OK;
}

function padUnderPlayer(game: Game, state: GameState): PurchaseId | null {
    for (const purchase of PURCHASE_IDS) {
        const def = PURCHASES[purchase];
        if (
            isPlayerWithin(game, def.position, def.radius) &&
            isPurchaseAvailable(state, purchase)
        ) {
            return purchase;
        }
    }
    return null;
}

/**
 * Standing still on a pad with money to spend loads it for `holdSeconds`, then drains money into
 * it a little each step. Walking resets the wait, so crossing a pad never pays. After a purchase
 * completes, nothing more is paid until the player steps off.
 */
export function purchasesSystem(game: Game, dt: number): void {
    const world = game.world.purchases;
    const state = game.store.getState();
    const pad = padUnderPlayer(game, state);
    if (pad !== world.activePad) {
        world.activePad = pad;
        world.dwell = 0;
    }
    const done = world.justCompleted;
    if (done) {
        if (isPlayerWithin(game, PURCHASES[done].position, PURCHASES[done].radius)) return;
        world.justCompleted = null;
    }
    if (!pad) return;
    const money = getMoney(state);
    if (isPlayerWalking(game) || money <= 0) {
        world.dwell = 0;
        return;
    }
    world.dwell += dt;
    if (world.dwell < BALANCE.purchases.holdSeconds) return;
    const rate = amountPerStep(PURCHASES[pad].cost, BALANCE.purchases.fillSeconds, dt);
    const amount = Math.min(rate, getRemainingCost(state, pad), money);
    if (!payTowardsPurchase(game, pad, amount).ok) return;
    markPlayerBusy(game, "working");
    facePlayerTowards(game, PURCHASES[pad].position);
    if (isPurchaseComplete(game.store.getState(), pad)) world.justCompleted = pad;
}

/** 0..1: how far the stand-still wait on a pad has loaded (1 while paying). */
export function getPurchaseHold(game: Game, purchase: PurchaseId): number {
    const world = game.world.purchases;
    if (world.activePad !== purchase || world.justCompleted) return 0;
    return Math.min(world.dwell / BALANCE.purchases.holdSeconds, 1);
}
