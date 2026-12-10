import { BALANCE } from "@/game/content/balance";
import { PURCHASES, type PurchaseId } from "@/game/content/purchases";
import { keysOf } from "@/game/core/records";
import { fail, OK, type Result } from "@/game/core/result";
import { spendMoney } from "@/game/features/economy";
import { buildBooth } from "@/game/features/marketplace";
import { facePlayerTowards, isPlayerWithin, markPlayerBusy } from "@/game/features/player";
import { isMilestoneReached } from "@/game/features/progression";
import { hireWorker } from "@/game/features/staff";
import type { Game } from "@/game/state/game";
import type { GameState, PurchasesState } from "@/game/state/gameState";
import type { PurchasesWorld } from "@/game/state/gameWorld";

export const PURCHASE_IDS = keysOf(PURCHASES);

export type PayFailure = "invalid_amount" | "unavailable" | "insufficient_funds" | "overpay";

export function createPurchasesState(): PurchasesState {
    return { paid: {} };
}

export function createPurchasesWorld(): PurchasesWorld {
    return { activePad: null, dwell: 0 };
}

export function getPaid(state: GameState, purchase: PurchaseId): number {
    return state.purchases.paid[purchase] ?? 0;
}

export function getRemainingCost(state: GameState, purchase: PurchaseId): number {
    return Math.max(0, PURCHASES[purchase].cost - getPaid(state, purchase));
}

export function isPurchaseComplete(state: GameState, purchase: PurchaseId): boolean {
    return getRemainingCost(state, purchase) === 0;
}

/** Shown in the world and payable: requirements met and not yet bought. */
export function isPurchaseAvailable(state: GameState, purchase: PurchaseId): boolean {
    if (isPurchaseComplete(state, purchase)) return false;
    return PURCHASES[purchase].requires.every((requirement) =>
        "purchase" in requirement
            ? isPurchaseComplete(state, requirement.purchase)
            : isMilestoneReached(state, requirement.milestone),
    );
}

function applyEffect(game: Game, purchase: PurchaseId): void {
    const effect = PURCHASES[purchase].effect;
    switch (effect.kind) {
        case "hire":
            hireWorker(game, effect.worker);
            return;
        case "build":
            buildBooth(game, effect.booth);
            return;
    }
}

/**
 * Puts `amount` towards a purchase. Never takes more than the remaining cost or the balance.
 * Partial payments are kept. When the cost is covered the effect applies immediately.
 */
export function payTowardsPurchase(
    game: Game,
    purchase: PurchaseId,
    amount: number,
): Result<PayFailure> {
    const state = game.store.getState();
    if (!Number.isInteger(amount) || amount <= 0) return fail("invalid_amount");
    if (!isPurchaseAvailable(state, purchase)) return fail("unavailable");
    if (amount > getRemainingCost(state, purchase)) return fail("overpay");
    const spent = spendMoney(game, amount);
    if (!spent.ok) return fail("insufficient_funds");
    const paid = getPaid(state, purchase) + amount;
    game.store.setState((s) => ({
        purchases: { paid: { ...s.purchases.paid, [purchase]: paid } },
    }));
    game.events.emit("purchasePaid", { purchase, amount });
    if (paid >= PURCHASES[purchase].cost) {
        applyEffect(game, purchase);
        game.events.emit("purchaseCompleted", { purchase });
    }
    return OK;
}

function padUnderPlayer(game: Game, state: GameState): PurchaseId | null {
    for (const purchase of PURCHASE_IDS) {
        const def = PURCHASES[purchase];
        if (
            isPurchaseAvailable(state, purchase) &&
            isPlayerWithin(game, def.position, def.radius)
        ) {
            return purchase;
        }
    }
    return null;
}

/** Standing on a pad drains money into it, a little each step, after a short delay. */
export function purchasesSystem(game: Game, dt: number): void {
    const world = game.world.purchases;
    const state = game.store.getState();
    const pad = padUnderPlayer(game, state);
    if (pad !== world.activePad) {
        world.activePad = pad;
        world.dwell = 0;
    }
    if (!pad) return;
    world.dwell += dt;
    if (world.dwell < BALANCE.padStartDelay) return;
    const cost = PURCHASES[pad].cost;
    const rate = Math.max(1, Math.ceil((cost * dt) / BALANCE.purchases.fillSeconds));
    const amount = Math.min(rate, getRemainingCost(state, pad), state.economy.money);
    if (amount <= 0) return;
    if (payTowardsPurchase(game, pad, amount).ok) {
        markPlayerBusy(game, "working");
        facePlayerTowards(game, PURCHASES[pad].position);
    }
}
