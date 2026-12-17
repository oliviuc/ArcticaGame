import { BOOTHS } from "@/game/content/buildings";
import { cashPilePosition } from "@/game/content/cashPiles";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { MAP } from "@/game/content/map";
import { purchasePosition, type PurchaseId } from "@/game/content/purchases";
import type { TutorialStepId } from "@/game/content/tutorial";
import { BALANCE } from "@/game/content/balance";
import type { Point } from "@/game/core/math/vec2";
import {
    getFullestPile,
    getMoney,
    getTotalEarned,
    getUncollectedCash,
} from "@/game/features/economy";
import { findFreeGatherSpot } from "@/game/features/gathering";
import { getCount, getFreeSpaceFor } from "@/game/features/inventory";
import { getBoothPoints, MARKET_INVENTORY } from "@/game/features/marketplace";
import { PLAYER_INVENTORY } from "@/game/features/player";
import {
    getRemainingCost,
    getRemainingMaterials,
    isPurchaseAvailable,
} from "@/game/features/purchases";
import { isWorkerHired } from "@/game/features/staff";
import { hasWoodYard, STORAGE_INVENTORY } from "@/game/features/storage";
import {
    getGateFrames,
    distanceFromSettlement,
    findNearestStandingTree,
    getForestTrees,
    getMapLevel,
} from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { GameState, TutorialState } from "@/game/state/gameState";

const FIRST_BOOTH = "booth_1";
/** The level 2 tutorial builds the lumber yard: logs from the trees, then money. */
const YARD = "lumber_yard";

/** Logs the lumber yard's plot still needs. */
function yardLogsMissing(state: GameState): number {
    return getRemainingMaterials(state, YARD);
}

/** The player carries all the logs they can: chopping more is pointless, so go deliver. */
function isBagFull(state: GameState): boolean {
    return getFreeSpaceFor(state, PLAYER_INVENTORY, "log") === 0;
}

export function createTutorialState(): TutorialState {
    return { step: "catch_fish" };
}

function nextStep(game: Game): TutorialStepId | null {
    const state = game.store.getState();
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
            return getMapLevel(state) >= 2 ? "chop_logs" : null;
        case "chop_logs":
            return getCount(state, PLAYER_INVENTORY, "log") >= yardLogsMissing(state) ||
                isBagFull(state)
                ? "deliver_logs"
                : null;
        case "deliver_logs":
            return yardLogsMissing(state) === 0 ? "build_yard" : null;
        case "build_yard":
            return hasWoodYard(state) ? "finished" : null;
        case "finished":
            return null;
    }
}

/** Advances the tutorial when the current step's goal is reached. Progress is saved. */
export function tutorialSystem(game: Game): void {
    let step = nextStep(game);
    while (step) {
        game.store.setState({ tutorial: { step } });
        step = nextStep(game);
    }
}

/** The dock to fish at: the free one nearest the market (fishermen fill the far ones first). */
function fishingTarget(state: GameState): Point {
    const spot = findFreeGatherSpot(state);
    return spot ? GATHER_SPOTS[spot].position : MAP.storage.takePads.fish;
}

/** Where to go to earn money right now: fish, fetch, or sell. */
function earningTarget(state: GameState): Point {
    const booth = getBoothPoints(getMapLevel(state), FIRST_BOOTH).operator;
    if (getCount(state, PLAYER_INVENTORY, "fish") > 0) return booth;
    if (getCount(state, MARKET_INVENTORY, "fish") > 0) return booth;
    if (getCount(state, STORAGE_INVENTORY, "fish") > 0) return MAP.storage.takePads.fish;
    return fishingTarget(state);
}

/** Where the most uncollected cash waits, if any pile has some. */
function fullestPile(state: GameState): Point | null {
    const pile = getFullestPile(state);
    return pile ? cashPilePosition(getMapLevel(state), pile) : null;
}

/** The pad when affordable, else the cash that would make it affordable, else earn more. */
function purchaseTarget(state: GameState, purchase: PurchaseId): Point {
    const cost = getRemainingCost(state, purchase);
    const money = getMoney(state);
    if (isPurchaseAvailable(state, purchase) && money >= cost)
        return purchasePosition(getMapLevel(state), purchase);
    if (
        money + getUncollectedCash(state) >= cost ||
        (isWorkerHired(state, "salesperson_1") && getUncollectedCash(state) > 0)
    )
        return fullestPile(state) ?? earningTarget(state);
    return earningTarget(state);
}

/** Where the guide stands beside a tree, reused so the per-frame guide never allocates. */
const treeSide = { x: 0, z: 0 };

/** Where logs go: the lumber yard's build plate while its plot needs some, else the log crib. */
function logDropTarget(state: GameState): Point {
    if (isPurchaseAvailable(state, YARD) && getRemainingMaterials(state, YARD) > 0)
        return purchasePosition(getMapLevel(state), YARD);
    return MAP.woodYard.dropPad;
}

/** The drop pad that unloads what the player carries: where logs go, if they carry logs. */
function unloadTarget(state: GameState): Point {
    return getCount(state, PLAYER_INVENTORY, "log") > 0
        ? logDropTarget(state)
        : MAP.storage.dropPad;
}

/**
 * The standing tree nearest the player, or rather the side of its trunk facing them (where they
 * chop it). A drop pad while their bag holds all the logs it can.
 */
function choppingTarget(game: Game): Point {
    const state = game.store.getState();
    if (isBagFull(state)) return unloadTarget(state);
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

/** Where logs go while the player carries some, else back to the trees for more. */
function deliveryTarget(game: Game): Point {
    const state = game.store.getState();
    if (getCount(state, PLAYER_INVENTORY, "log") > 0) return logDropTarget(state);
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
            return (
                fullestPile(state) ??
                cashPilePosition(getMapLevel(state), BOOTHS[FIRST_BOOTH].cashPile)
            );
        case "hire_fisherman":
            return purchaseTarget(state, "fisherman_1");
        case "chop_logs":
            return choppingTarget(game);
        case "deliver_logs":
            return deliveryTarget(game);
        case "build_yard":
            return purchaseTarget(state, YARD);
        case "done":
        case "finished":
            return null;
    }
}

const gates = getGateFrames(2).filter((g) => g.side !== "south");
const waypoint = { x: 0, z: 0 };

/** Approach the opening squarely before aiming through it. Otherwise the arrows can lead
 * diagonally into the stakes, especially on the return from a tree beside the fence. */
export function viaGate(player: Point, target: Point): Point {
    const d = distanceFromSettlement(2, player.x, player.z);
    const headingOut = distanceFromSettlement(2, target.x, target.z) > MAP.fence.offset;
    const sign = headingOut ? 1 : -1;
    if ((d - MAP.fence.offset) * sign >= MAP.fence.offset + BALANCE.player.radius - 0.01)
        return target;
    let best = Infinity;
    let gate;
    for (const g of gates) {
        const cost =
            Math.hypot(g.x - player.x, g.z - player.z) + Math.hypot(g.x - target.x, g.z - target.z);
        if (cost < best) {
            best = cost;
            gate = g;
        }
    }
    if (
        !gate ||
        ((d - MAP.fence.offset) * sign >= 0 && Math.hypot(player.x - gate.x, player.z - gate.z) > 4)
    )
        return target;
    const across = Math.abs((player.x - gate.x) * gate.alongX + (player.z - gate.z) * gate.alongZ);
    const depth = ((player.x - gate.x) * gate.outX + (player.z - gate.z) * gate.outZ) * sign;
    const offset = sign * (across > 1.15 && depth < -MAP.fence.offset ? -2.4 : 3.6);
    waypoint.x = gate.x + gate.outX * offset;
    waypoint.z = gate.z + gate.outZ * offset;
    return waypoint;
}

/** Suggestions leave all other purchases available. Expand production before
 * filling the remaining jobs. Only a deliberate pin turns on the ground trail. */
const PROJECTS = [
    ["salesperson_1", "seller"],
    ["market_2", "market"],
    ["house_level_2", "cabin"],
    ["lumberjack_1", "logger"],
    ["grill", "fire"],
    ["hunter_1", "hunter"],
    ["cannery", "factory"],
    ["miner_1", "miner"],
    ["backpack_1", "bag"],
    ["salesperson_2", "seller"],
    ["fisherman_2", "angler"],
    ["market_3", "market"],
    ["backpack_2", "bag"],
    ["lumberjack_2", "logger"],
    ["hunter_2", "hunter"],
    ["miner_2", "miner"],
    ["market_4", "market"],
    ["backpack_3", "bag"],
    ["fisherman_3", "angler"],
    ["lumberjack_3", "logger"],
    ["hunter_3", "hunter"],
    ["miner_3", "miner"],
] as const satisfies readonly (readonly [PurchaseId, string])[];

export function nextProject(s: GameState) {
    if (s.tutorial.step !== "done" && s.tutorial.step !== "finished") return null;
    return PROJECTS.find(([id]) => isPurchaseAvailable(s, id)) ?? null;
}

export function toggleProject(game: Game) {
    const state = game.store.getState();
    const project = nextProject(state);
    if (!project) return;
    const { tutorial } = state;
    const pin = tutorial.pin === project[0] ? null : project[0];
    game.store.setState({ tutorial: { ...tutorial, pin } });
}

export function trailTarget(game: Game): Point | null {
    const state = game.store.getState();
    const pin = state.tutorial.pin;
    return pin && isPurchaseAvailable(state, pin)
        ? purchasePosition(getMapLevel(state), pin)
        : getTutorialTarget(game);
}

export function guideTarget(game: Game): Point | null {
    const state = game.store.getState();
    const project = nextProject(state);
    return project ? purchasePosition(getMapLevel(state), project[0]) : getTutorialTarget(game);
}
