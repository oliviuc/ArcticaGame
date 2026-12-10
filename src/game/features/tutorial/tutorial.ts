import { BOOTHS } from "@/game/content/buildings";
import { CASH_PILE_IDS, CASH_PILES } from "@/game/content/cashPiles";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { MAP } from "@/game/content/map";
import { PURCHASES, type PurchaseId } from "@/game/content/purchases";
import type { TutorialHintStep, TutorialStepId } from "@/game/content/tutorial";
import type { Point } from "@/game/core/math/vec2";
import { getPileCash, getUncollectedCash } from "@/game/features/economy";
import { findFreeGatherSpot } from "@/game/features/gathering";
import { getCount } from "@/game/features/inventory";
import { boothInventoryId, getBoothPoints } from "@/game/features/marketplace";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getRemainingCost, isPurchaseAvailable } from "@/game/features/purchases";
import { isWorkerHired } from "@/game/features/staff";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import type { Game } from "@/game/state/game";
import type { GameState, TutorialState } from "@/game/state/gameState";

const FIRST_BOOTH = "booth_1";

export function createTutorialState(): TutorialState {
    return { step: "catch_fish" };
}

function nextStep(state: GameState): TutorialStepId | null {
    switch (state.tutorial.step) {
        case "catch_fish":
            return getCount(state, PLAYER_INVENTORY, "fish") > 0 || state.economy.totalEarned > 0
                ? "sell_fish"
                : null;
        case "sell_fish":
            return state.economy.totalEarned > 0 ? "collect_cash" : null;
        case "collect_cash":
            return state.economy.money > 0 || isWorkerHired(state, "fisherman_1")
                ? "hire_fisherman"
                : null;
        case "hire_fisherman":
            return isWorkerHired(state, "fisherman_1") ? "hire_salesperson" : null;
        case "hire_salesperson":
            return isWorkerHired(state, "salesperson_1") ? "done" : null;
        case "done":
            return null;
    }
}

/** Advances the tutorial when the current step's goal is reached. Progress is saved. */
export function tutorialSystem(game: Game): void {
    let step = nextStep(game.store.getState());
    while (step) {
        game.store.setState({ tutorial: { step } });
        step = nextStep(game.store.getState());
    }
}

/** The step whose hint line should show (text lives in the locale catalogs), or null when done. */
export function getTutorialHintStep(state: GameState): TutorialHintStep | null {
    const { step } = state.tutorial;
    return step === "done" ? null : step;
}

/** The dock to fish at: the free one nearest the market (fishermen fill the far ones first). */
function fishingTarget(state: GameState): Point {
    const spot = findFreeGatherSpot(state);
    return spot ? GATHER_SPOTS[spot].position : MAP.storage.takePad;
}

/** Where to go to earn money right now: fish, fetch, or sell. */
function earningTarget(state: GameState): Point {
    const booth = getBoothPoints(FIRST_BOOTH).operator;
    if (getCount(state, PLAYER_INVENTORY, "fish") > 0) return booth;
    if (getCount(state, boothInventoryId(FIRST_BOOTH), "fish") > 0) return booth;
    if (getCount(state, STORAGE_INVENTORY, "fish") > 0) return MAP.storage.takePad;
    return fishingTarget(state);
}

/** The pile holding the most uncollected cash, if any has some. */
function fullestPile(state: GameState): Point | null {
    let best: Point | null = null;
    let most = 0;
    for (const pile of CASH_PILE_IDS) {
        const cash = getPileCash(state, pile);
        if (cash > most) {
            most = cash;
            best = CASH_PILES[pile].position;
        }
    }
    return best;
}

/** The pad when affordable, else the cash that would make it affordable, else earn more. */
function purchaseTarget(state: GameState, purchase: PurchaseId): Point {
    const cost = getRemainingCost(state, purchase);
    const { money } = state.economy;
    if (isPurchaseAvailable(state, purchase) && money >= cost) return PURCHASES[purchase].position;
    if (money + getUncollectedCash(state) >= cost)
        return fullestPile(state) ?? earningTarget(state);
    return earningTarget(state);
}

/** The point the guide arrow shows, or null once the tutorial is over. */
export function getTutorialTarget(state: GameState): Point | null {
    switch (state.tutorial.step) {
        case "catch_fish":
            return fishingTarget(state);
        case "sell_fish":
            return earningTarget(state);
        case "collect_cash":
            return fullestPile(state) ?? CASH_PILES[BOOTHS[FIRST_BOOTH].cashPile].position;
        case "hire_fisherman":
            return purchaseTarget(state, "fisherman_1");
        case "hire_salesperson":
            return purchaseTarget(state, "salesperson_1");
        case "done":
            return null;
    }
}
