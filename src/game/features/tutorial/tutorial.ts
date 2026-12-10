import { GATHER_SPOTS, PLAYER_GATHER_SPOT } from "@/game/content/gatherSpots";
import { MAP } from "@/game/content/map";
import { PURCHASES, type PurchaseId } from "@/game/content/purchases";
import { TUTORIAL_HINTS, type TutorialStepId } from "@/game/content/tutorial";
import type { Point } from "@/game/core/math/vec2";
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
            return state.economy.totalEarned > 0 ? "hire_fisherman" : null;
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

export function getTutorialHint(state: GameState): string | null {
    return TUTORIAL_HINTS[state.tutorial.step];
}

/** Where to go to earn money right now: fish, fetch, or sell. */
function earningTarget(state: GameState): Point {
    const booth = getBoothPoints(FIRST_BOOTH).operator;
    if (getCount(state, PLAYER_INVENTORY, "fish") > 0) return booth;
    if (getCount(state, boothInventoryId(FIRST_BOOTH), "fish") > 0) return booth;
    if (getCount(state, STORAGE_INVENTORY, "fish") > 0) return MAP.storage.takePad;
    return GATHER_SPOTS[PLAYER_GATHER_SPOT].position;
}

function purchaseTarget(state: GameState, purchase: PurchaseId): Point {
    const affordable =
        isPurchaseAvailable(state, purchase) &&
        state.economy.money >= getRemainingCost(state, purchase);
    return affordable ? PURCHASES[purchase].position : earningTarget(state);
}

/** The point the guide arrow shows, or null once the tutorial is over. */
export function getTutorialTarget(state: GameState): Point | null {
    switch (state.tutorial.step) {
        case "catch_fish":
            return GATHER_SPOTS[PLAYER_GATHER_SPOT].position;
        case "sell_fish":
            return earningTarget(state);
        case "hire_fisherman":
            return purchaseTarget(state, "fisherman_1");
        case "hire_salesperson":
            return purchaseTarget(state, "salesperson_1");
        case "done":
            return null;
    }
}
