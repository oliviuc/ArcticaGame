import { BOOTHS } from "@/game/content/buildings";
import { CASH_PILES } from "@/game/content/cashPiles";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { MAP } from "@/game/content/map";
import { PURCHASES, type PurchaseId } from "@/game/content/purchases";
import { TUTORIAL_LOGS, type TutorialStepId } from "@/game/content/tutorial";
import { BALANCE } from "@/game/content/balance";
import type { Point } from "@/game/core/math/vec2";
import {
    getFullestPile,
    getMoney,
    getTotalEarned,
    getUncollectedCash,
} from "@/game/features/economy";
import { findFreeGatherSpot } from "@/game/features/gathering";
import { boothInventoryId, getCount, getFreeSpace } from "@/game/features/inventory";
import { getBoothPoints } from "@/game/features/marketplace";
import { PLAYER_INVENTORY } from "@/game/features/player";
import {
    getMaterialsBrought,
    getRemainingCost,
    isPurchaseAvailable,
} from "@/game/features/purchases";
import { isSawmillBuilt } from "@/game/features/sawmill";
import { isWorkerHired } from "@/game/features/staff";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import { findNearestStandingTree, getForestTrees, getMapLevel } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { GameState, TutorialState } from "@/game/state/gameState";

const FIRST_BOOTH = "booth_1";
/** The purchase the level 2 tutorial brings logs to. */
const SAWMILL_PURCHASE = "sawmill";

/** Logs the player carries plus those already on the sawmill's plot. */
function logsGathered(state: GameState): number {
    return getCount(state, PLAYER_INVENTORY, "log") + getMaterialsBrought(state, SAWMILL_PURCHASE);
}

/** The player's bag is full with some logs in it: chopping more is impossible, so go deliver. */
function isBagFullOfLogs(state: GameState): boolean {
    return (
        getFreeSpace(state, PLAYER_INVENTORY) === 0 && getCount(state, PLAYER_INVENTORY, "log") > 0
    );
}

export function createTutorialState(): TutorialState {
    return { step: "catch_fish" };
}

function nextStep(state: GameState): TutorialStepId | null {
    switch (state.tutorial.step) {
        case "catch_fish":
            return getCount(state, PLAYER_INVENTORY, "fish") > 0 || getTotalEarned(state) > 0
                ? "sell_fish"
                : null;
        case "sell_fish":
            return getTotalEarned(state) > 0 ? "collect_cash" : null;
        case "collect_cash":
            return getMoney(state) > 0 || isWorkerHired(state, "fisherman_1")
                ? "hire_fisherman"
                : null;
        case "hire_fisherman":
            return isWorkerHired(state, "fisherman_1") ? "done" : null;
        case "done":
            if (getMapLevel(state) < 2) return null;
            return isSawmillBuilt(state) ? "finished" : "chop_logs";
        case "chop_logs":
            if (isSawmillBuilt(state)) return "finished";
            return logsGathered(state) >= TUTORIAL_LOGS || isBagFullOfLogs(state)
                ? "deliver_logs"
                : null;
        case "deliver_logs":
            return isSawmillBuilt(state) ||
                getMaterialsBrought(state, SAWMILL_PURCHASE) >= TUTORIAL_LOGS
                ? "finished"
                : null;
        case "finished":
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

/** The dock to fish at: the free one nearest the market (fishermen fill the far ones first). */
function fishingTarget(state: GameState): Point {
    const spot = findFreeGatherSpot(state);
    return spot ? GATHER_SPOTS[spot].position : MAP.storage.takePads.fish;
}

/** Where to go to earn money right now: fish, fetch, or sell. */
function earningTarget(state: GameState): Point {
    const booth = getBoothPoints(FIRST_BOOTH).operator;
    if (getCount(state, PLAYER_INVENTORY, "fish") > 0) return booth;
    if (getCount(state, boothInventoryId(FIRST_BOOTH), "fish") > 0) return booth;
    if (getCount(state, STORAGE_INVENTORY, "fish") > 0) return MAP.storage.takePads.fish;
    return fishingTarget(state);
}

/** Where the most uncollected cash waits, if any pile has some. */
function fullestPile(state: GameState): Point | null {
    const pile = getFullestPile(state);
    return pile ? CASH_PILES[pile].position : null;
}

/** The pad when affordable, else the cash that would make it affordable, else earn more. */
function purchaseTarget(state: GameState, purchase: PurchaseId): Point {
    const cost = getRemainingCost(state, purchase);
    const money = getMoney(state);
    if (isPurchaseAvailable(state, purchase) && money >= cost) return PURCHASES[purchase].position;
    if (money + getUncollectedCash(state) >= cost)
        return fullestPile(state) ?? earningTarget(state);
    return earningTarget(state);
}

/** Where the guide stands beside a tree, reused so the per-frame guide never allocates. */
const treeSide = { x: 0, z: 0 };

/** The drop pad that unloads what the player carries: the wood yard's if they carry logs. */
function unloadTarget(state: GameState): Point {
    return getCount(state, PLAYER_INVENTORY, "log") > 0
        ? MAP.woodYard.dropPad
        : MAP.storage.dropPad;
}

/**
 * The standing tree nearest the player, or rather the side of its trunk facing them (where they
 * chop it). A drop pad while their bag is too full to take a log.
 */
function choppingTarget(game: Game): Point {
    const state = game.store.getState();
    if (getFreeSpace(state, PLAYER_INVENTORY) === 0) return unloadTarget(state);
    const { x, z } = game.world.player;
    const tree = getForestTrees(game)[findNearestStandingTree(game, x, z)];
    if (!tree) return MAP.storage.dropPad;
    const dx = x - tree.x;
    const dz = z - tree.z;
    const distance = Math.hypot(dx, dz) || 1;
    const reach = tree.radius + BALANCE.player.radius;
    treeSide.x = tree.x + (dx / distance) * reach;
    treeSide.z = tree.z + (dz / distance) * reach;
    return treeSide;
}

/** The sawmill's plot while the player carries logs, else back to the trees for more. */
function deliveryTarget(game: Game): Point {
    const state = game.store.getState();
    if (getCount(state, PLAYER_INVENTORY, "log") > 0) return PURCHASES[SAWMILL_PURCHASE].position;
    return choppingTarget(game);
}

/** The point the guide arrow shows, or null between the tutorial's parts and once it is over. */
export function getTutorialTarget(game: Game): Point | null {
    const state = game.store.getState();
    switch (state.tutorial.step) {
        case "catch_fish":
            return fishingTarget(state);
        case "sell_fish":
            return earningTarget(state);
        case "collect_cash":
            return fullestPile(state) ?? CASH_PILES[BOOTHS[FIRST_BOOTH].cashPile].position;
        case "hire_fisherman":
            return purchaseTarget(state, "fisherman_1");
        case "chop_logs":
            return choppingTarget(game);
        case "deliver_logs":
            return deliveryTarget(game);
        case "done":
        case "finished":
            return null;
    }
}
