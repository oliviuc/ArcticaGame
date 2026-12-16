import { currentTrail } from "@/game/features/aurora";
import { BOOTHS } from "@/game/content/buildings";
import { cashPilePosition } from "@/game/content/cashPiles";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { MAP } from "@/game/content/map";
import { purchasePosition, type PurchaseId } from "@/game/content/purchases";
import type { TutorialStepId } from "@/game/content/tutorial";
import { BALANCE } from "@/game/content/balance";
import type { ResourceId } from "@/game/content/resources";
import type { Point } from "@/game/core/math/vec2";
import {
    getFullestPile,
    getMoney,
    getTotalEarned,
    getUncollectedCash,
} from "@/game/features/economy";
import { findFreeGatherSpot } from "@/game/features/gathering";
import { findNearestBear, getBearPosition } from "@/game/features/hunting";
import { getCount, getFreeSpaceFor, hopperInventoryId } from "@/game/features/inventory";
import { getBoothPoints, MARKET_INVENTORY } from "@/game/features/marketplace";
import { findNearestOreRock, getRocks } from "@/game/features/mining";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getProductionRuntime, isProductionBuilt } from "@/game/features/production";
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
/**
 * The level 2 tutorial builds the lumber yard (logs from the trees, then money), the grill (logs
 * again) and the cannery (metal from the ore rocks).
 */
const YARD = "lumber_yard";
const GRILL = "grill";
const CANNERY = "cannery";
/** The constructions whose plots take logs, in the order the tutorial builds them. */
const LOG_SITES = [YARD, GRILL] as const;

/** Logs the lumber yard's plot still needs. */
function yardLogsMissing(state: GameState): number {
    return getRemainingMaterials(state, YARD);
}

/** The player carries all the `resource` they can: getting more is impossible, so go deliver. */
function isBagFull(state: GameState, resource: ResourceId = "log"): boolean {
    return getFreeSpaceFor(state, PLAYER_INVENTORY, resource) === 0;
}

/** Some of `resource` is anywhere a player can see it: carried, in the storage or the market. */
function existsAnywhere(state: GameState, resource: ResourceId): boolean {
    return (
        getCount(state, PLAYER_INVENTORY, resource) > 0 ||
        getCount(state, STORAGE_INVENTORY, resource) > 0 ||
        getCount(state, MARKET_INVENTORY, resource) > 0
    );
}

/** The first meat is in: carried, in the grill's basket, or already cooked. */
function hasMeat(game: Game): boolean {
    const state = game.store.getState();
    return (
        getCount(state, PLAYER_INVENTORY, "meat") > 0 ||
        getCount(state, hopperInventoryId(GRILL), "meat") > 0 ||
        getProductionRuntime(game, GRILL).loaded ||
        existsAnywhere(state, "steak")
    );
}

export function createTutorialState(): TutorialState {
    return { step: "catch_fish" };
}

function nextStep(game: Game): TutorialStepId | null {
    const state = game.store.getState();
    if (isProductionBuilt(state, CANNERY) && state.tutorial.step !== "complete") return "complete";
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
            return "build_grill";
        case "build_grill":
            return isProductionBuilt(state, GRILL) ? "hunt_meat" : null;
        case "hunt_meat":
            return hasMeat(game) ? "cook_meat" : null;
        case "cook_meat":
            return existsAnywhere(state, "steak") ? "build_cannery" : null;
        case "build_cannery":
            return isProductionBuilt(state, CANNERY) ? "complete" : null;
        case "complete":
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

/**
 * Where logs go: the build plate of the lumber yard, then of the grill, while its plot needs
 * some, else the log crib.
 */
function logDropTarget(state: GameState): Point {
    for (const site of LOG_SITES) {
        if (isPurchaseAvailable(state, site) && getRemainingMaterials(state, site) > 0)
            return purchasePosition(getMapLevel(state), site);
    }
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

/**
 * Logs for the grill's plot: to its plate once the bag holds what it needs (or all it can), else
 * from the log crib while it has some, else from the trees. Then its money.
 */
function grillTarget(game: Game): Point {
    const state = game.store.getState();
    const missing = getRemainingMaterials(state, GRILL);
    if (missing === 0) return purchaseTarget(state, GRILL);
    const carried = getCount(state, PLAYER_INVENTORY, "log");
    if (carried >= missing || isBagFull(state)) return purchasePosition(getMapLevel(state), GRILL);
    if (getCount(state, STORAGE_INVENTORY, "log") > 0) return MAP.woodYard.takePads.log;
    return choppingTarget(game);
}

/** Where the guide stands at a bear, reused so the per-frame guide never allocates. */
const bearSpot = { x: 0, z: 0 };

/** The bear nearest the player (it roams, so the arrow follows it), else the grill. */
function huntingTarget(game: Game): Point {
    const bear = findNearestBear(game, game.world.player);
    return bear < 0 ? MAP.grill.dropPad : getBearPosition(game, bear, bearSpot);
}

/** The grill's drop plate while the player carries meat or its basket has some, else a bear. */
function cookingTarget(game: Game): Point {
    const state = game.store.getState();
    const meat =
        getCount(state, PLAYER_INVENTORY, "meat") +
        getCount(state, hopperInventoryId(GRILL), "meat");
    return meat > 0 || getProductionRuntime(game, GRILL).loaded
        ? MAP.grill.dropPad
        : huntingTarget(game);
}

/** Where the guide stands beside an ore rock, reused so the per-frame guide never allocates. */
const rockSide = { x: 0, z: 0 };

/**
 * Metal for the cannery's plot: to its plate once the bag holds what it needs (or all it can),
 * else the side of the ore rock nearest the player facing them. Then its money.
 */
function canneryTarget(game: Game): Point {
    const state = game.store.getState();
    const missing = getRemainingMaterials(state, CANNERY);
    if (missing === 0) return purchaseTarget(state, CANNERY);
    const carried = getCount(state, PLAYER_INVENTORY, "metal");
    const plate = purchasePosition(getMapLevel(state), CANNERY);
    if (carried >= missing || isBagFull(state, "metal")) return plate;
    return oreTarget(game, carried > 0 ? plate : MAP.cannery.buildPad);
}
function oreTarget(game: Game, fallback: Point): Point {
    const { x, z } = game.world.player;
    const rock = getRocks(game)[findNearestOreRock(game, game.world.player)];
    if (!rock) return fallback;
    const dx = x - rock.x;
    const dz = z - rock.z;
    const distance = Math.hypot(dx, dz) || 1;
    const reach = rock.radius + BALANCE.player.radius;
    rockSide.x = rock.x + (dx / distance) * reach;
    rockSide.z = rock.z + (dz / distance) * reach;
    return rockSide;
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
        case "build_grill":
            return grillTarget(game);
        case "hunt_meat":
            return huntingTarget(game);
        case "cook_meat":
            return cookingTarget(game);
        case "build_cannery":
            return canneryTarget(game);
        case "done":
        case "finished":
        case "complete":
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

/** Optional goals between the two tutorials and the repeating challenges after construction. */
export function guideTarget(game: Game): Point | null {
    const state = game.store.getState();
    if (state.tutorial.step === "done" && state.terrain.level === 1) {
        for (const id of ["salesperson_1", "market_2", "house_level_2"] as const)
            if (isPurchaseAvailable(state, id)) return purchaseTarget(state, id);
    }
    if (state.tutorial.step === "complete") {
        switch (currentTrail(game).resource) {
            case "fish":
                return isBagFull(state, "fish") ? MAP.storage.dropPad : fishingTarget(state);
            case "log":
                return choppingTarget(game);
            case "meat":
                return isBagFull(state, "meat") ? MAP.grill.dropPad : huntingTarget(game);
            case "metal":
                return isBagFull(state, "metal")
                    ? MAP.cannery.dropPad
                    : oreTarget(game, MAP.cannery.dropPad);
        }
    }
    return getTutorialTarget(game);
}
