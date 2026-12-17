import { BALANCE } from "@/game/content/balance";
import { CONSTRUCTION_IDS, type ConstructionId } from "@/game/content/buildings";
import type { MapLevel } from "@/game/content/mapLevels";
import {
    PURCHASE_IDS,
    purchasePosition,
    PURCHASES,
    type PurchaseId,
} from "@/game/content/purchases";
import { amountPerStep, isWholeAmount } from "@/game/core/math/amount";
import { recordFrom } from "@/game/core/records";
import { fail, OK, type Result } from "@/game/core/result";
import { getMoney, spendMoney } from "@/game/features/economy";
import {
    createLimitedInventory,
    getCount,
    siteInventoryId,
    stepTransferStream,
} from "@/game/features/inventory";
import { moveCustomersWithMarket } from "@/game/features/customers";
import { placeMarket, stockMarketGoods, upgradeMarket } from "@/game/features/marketplace";
import {
    facePlayerTowards,
    isPlayerWalking,
    isPlayerWithin,
    markPlayerBusy,
    PLAYER_INVENTORY,
    upgradeBag,
} from "@/game/features/player";
import { isMilestoneReached } from "@/game/features/progression";
import { hireWorker, isHirePadOccupied, moveSellersWithMarket } from "@/game/features/staff";
import { buildProduction } from "@/game/features/production";
import { buildWoodYard } from "@/game/features/storage";
import { expandMap, getMapLevel } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { GameState, Inventory, InventoryId, PurchasesState } from "@/game/state/gameState";
import type { PurchasesWorld } from "@/game/state/gameWorld";

export type PayFailure = "invalid_amount" | "unavailable" | "insufficient_funds" | "overpay";

export function createPurchasesState(): PurchasesState {
    return { paid: {} };
}

export function createPurchasesWorld(): PurchasesWorld {
    return { activePad: null, dwell: 0, justCompleted: null, materialTimer: 0 };
}

/** The plot each purchase paid partly in materials keeps them in (constructions only). */
const SITES: { [K in PurchaseId]?: InventoryId } = {};
for (const purchase of PURCHASE_IDS) {
    const effect = PURCHASES[purchase].effect;
    if (effect.kind === "construct") SITES[purchase] = siteInventoryId(effect.building);
}

/** Each construction's materials, from the purchase that puts it up. */
const SITE_LIMITS = recordFrom(CONSTRUCTION_IDS, (building) => {
    for (const purchase of PURCHASE_IDS) {
        const { effect, materials } = PURCHASES[purchase];
        if (effect.kind === "construct" && effect.building === building && materials) {
            return { [materials.resource]: materials.amount };
        }
    }
    return {};
});

/** An empty construction plot: it takes up to the materials its building needs. */
export function createSiteInventory(building: ConstructionId): Inventory {
    return createLimitedInventory(SITE_LIMITS[building]);
}

export function getPaid(state: GameState, purchase: PurchaseId): number {
    return state.purchases.paid[purchase] ?? 0;
}

export function getRemainingCost(state: GameState, purchase: PurchaseId): number {
    return Math.max(0, PURCHASES[purchase].cost - getPaid(state, purchase));
}

/** Materials already brought to a purchase's plot (0 for purchases paid in money only). */
export function getMaterialsBrought(state: GameState, purchase: PurchaseId): number {
    const materials = PURCHASES[purchase].materials;
    const site = SITES[purchase];
    return materials && site ? getCount(state, site, materials.resource) : 0;
}

/** Materials still to bring before the purchase can complete. */
export function getRemainingMaterials(state: GameState, purchase: PurchaseId): number {
    const materials = PURCHASES[purchase].materials;
    if (!materials) return 0;
    return Math.max(0, materials.amount - getMaterialsBrought(state, purchase));
}

/** Both the money and the materials are in. */
function isPurchaseComplete(state: GameState, purchase: PurchaseId): boolean {
    return getRemainingCost(state, purchase) === 0 && getRemainingMaterials(state, purchase) === 0;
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
        case "upgradeMarket":
            upgradeMarket(game, effect.level);
            return;
        case "expand":
            // The bigger settlement trades more: the market sells it. The market moves along the
            // south side, and everyone at it with it.
            growMap(game, effect.level);
            return;
        case "construct":
            // The lumber yard: the log crib opens; the camp beside it shows with it. The grill
            // and the cannery: they stand, and the market sells what they make.
            if (effect.building === "lumber_yard") buildWoodYard(game);
            else buildProduction(game, effect.building);
            stockMarketGoods(game);
            return;
        case "carry":
            upgradeBag(game, effect.perGood);
            return;
    }
}

function growMap(game: Game, level: MapLevel): void {
    const from = getMapLevel(game.store.getState());
    if (!expandMap(game, level).ok) return;
    stockMarketGoods(game);
    placeMarket(game);
    moveCustomersWithMarket(game, from);
    moveSellersWithMarket(game, from);
}

/** Applies the purchase's effect once its money and materials are all in. */
function completeIfDone(game: Game, purchase: PurchaseId): void {
    if (!isPurchaseComplete(game.store.getState(), purchase)) return;
    applyEffect(game, purchase);
    game.events.emit("purchaseCompleted", { purchase });
}

/**
 * Puts `amount` towards a purchase. Never takes more than the remaining cost or the balance.
 * Partial payments are kept. Once the cost is covered (and any materials brought) the effect
 * applies immediately.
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
    completeIfDone(game, purchase);
    return OK;
}

/** The player carries some of the materials the purchase still needs. */
function canDeliver(state: GameState, purchase: PurchaseId): boolean {
    const materials = PURCHASES[purchase].materials;
    return (
        materials !== undefined &&
        getRemainingMaterials(state, purchase) > 0 &&
        getCount(state, PLAYER_INVENTORY, materials.resource) > 0
    );
}

/**
 * Drops the purchase's materials from the player's bag on its plot, one every transfer
 * interval, and completes the purchase once they and the money are all in. Returns whether
 * anything was dropped.
 */
function stepDelivery(game: Game, purchase: PurchaseId, dt: number): boolean {
    const world = game.world.purchases;
    const materials = PURCHASES[purchase].materials;
    const site = SITES[purchase];
    if (!materials || !site) return false;
    const result = stepTransferStream(
        game,
        world.materialTimer,
        dt,
        BALANCE.transfers.interval,
        PLAYER_INVENTORY,
        site,
        materials.resource,
    );
    world.materialTimer = result.timer;
    if (result.moved > 0) completeIfDone(game, purchase);
    return result.moved > 0;
}

function padUnderPlayer(game: Game, state: GameState): PurchaseId | null {
    const level = getMapLevel(state);
    for (const purchase of PURCHASE_IDS) {
        const position = purchasePosition(level, purchase);
        if (
            isPlayerWithin(game, position, PURCHASES[purchase].radius) &&
            isPurchaseAvailable(state, purchase) &&
            (PURCHASES[purchase].effect.kind !== "hire" || !isHirePadOccupied(game, position))
        ) {
            return purchase;
        }
    }
    return null;
}

/**
 * Standing still on a pad with money to spend (or materials to bring) loads it for
 * `holdSeconds`, then drains money into it a little each step and drops the materials one by
 * one. Walking resets the wait, so crossing a pad never pays. After a purchase completes,
 * nothing more is paid until the player steps off.
 */
export function purchasesSystem(game: Game, dt: number): void {
    const world = game.world.purchases;
    const state = game.store.getState();
    const pad = padUnderPlayer(game, state);
    if (pad !== world.activePad) {
        world.activePad = pad;
        world.dwell = 0;
        world.materialTimer = 0;
    }
    const done = world.justCompleted;
    if (done) {
        const position = purchasePosition(getMapLevel(state), done);
        if (isPlayerWithin(game, position, PURCHASES[done].radius)) return;
        world.justCompleted = null;
    }
    if (!pad) return;
    const money = getMoney(state);
    const paying = money > 0 && getRemainingCost(state, pad) > 0;
    const delivering = canDeliver(state, pad);
    if (isPlayerWalking(game) || (!paying && !delivering)) {
        world.dwell = 0;
        world.materialTimer = 0;
        return;
    }
    world.dwell += dt;
    if (world.dwell < BALANCE.purchases.holdSeconds) return;
    let worked = false;
    if (paying) {
        const rate = amountPerStep(PURCHASES[pad].cost, BALANCE.purchases.fillSeconds, dt);
        const amount = Math.min(rate, getRemainingCost(state, pad), money);
        worked = payTowardsPurchase(game, pad, amount).ok;
    }
    if (delivering && isPurchaseAvailable(game.store.getState(), pad)) {
        worked = stepDelivery(game, pad, dt) || worked || world.materialTimer > 0;
    }
    if (!worked) return;
    markPlayerBusy(game, "working");
    facePlayerTowards(game, purchasePosition(getMapLevel(state), pad));
    if (isPurchaseComplete(game.store.getState(), pad)) world.justCompleted = pad;
}

/** 0..1: how far the stand-still wait on a pad has loaded (1 while paying). */
export function getPurchaseHold(game: Game, purchase: PurchaseId): number {
    const world = game.world.purchases;
    if (world.activePad !== purchase || world.justCompleted) return 0;
    return Math.min(world.dwell / BALANCE.purchases.holdSeconds, 1);
}
