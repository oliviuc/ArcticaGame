import { recordHarvest, skillHit } from "@/game/features/aurora";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { dropLogs, stepDroppedLogs } from "./droppedLogs";
import { distanceSq, type Point } from "@/game/core/math/vec2";
import { addResource, getFreeSpaceFor } from "@/game/features/inventory";
import {
    isDashing,
    isPlayerFainted,
    markPlayerWorkingAt,
    PLAYER_INVENTORY,
} from "@/game/features/player";
import {
    distanceFromSettlement,
    fellTree,
    getForestTrees,
    getMapLevel,
    isTreeStanding,
    MAX_TREES,
} from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";
import type { TreeChop } from "@/game/state/gameWorld";

const { chopSeconds, chopHits, logsPerTree, chopReach } = BALANCE.forest;

/** A slot per trunk, so every chopper's tree keeps its own progress. */
export function createTreeChops(): TreeChop[] {
    return Array.from({ length: MAX_TREES }, () => ({
        tree: -1,
        progress: 0,
        rate: 0,
        at: 0,
        inventory: PLAYER_INVENTORY,
    }));
}

export function isTreeChopActive(game: Game, chop: TreeChop): boolean {
    return chop.tree >= 0 && chop.at === game.world.time;
}

export function getTreeChops(game: Game): readonly TreeChop[] {
    return game.world.gathering.chops;
}

/**
 * True for the player or a lumberjack once their centre passes the level 2 palisade: out among
 * the trees, where their axe comes out for any tree in reach.
 */
export function isInForest(game: Game, from: Point): boolean {
    const level = getMapLevel(game.store.getState());
    return level === 2 && distanceFromSettlement(level, from.x, from.z) > MAP.fence.offset;
}

/** One continuous cut per tree. Two choppers at one tree never hit or pay out twice a step. */
function advanceCut(
    game: Game,
    tree: number,
    inventory: InventoryId,
    from: Point,
    dt: number,
): void {
    const now = game.world.time;
    const slot = game.world.gathering.chops[tree];
    if (!slot || slot.at === now) return;
    const continuing = slot.tree === tree && now - slot.at <= STEP_SECONDS * 1.5;
    const before = continuing ? slot.progress : 0;
    slot.tree = tree;
    slot.inventory = inventory;
    slot.at = now;
    const impact =
        inventory === PLAYER_INVENTORY &&
        isDashing(game) &&
        getFreeSpaceFor(game.store.getState(), inventory, "log") > 0;
    slot.rate = impact ? 1 : dt / chopSeconds;
    slot.progress = before + slot.rate;
    // Fixed steps may sum to just below an exact hit boundary.
    const epsilon = 1e-9;
    if (slot.progress < 1 - epsilon) {
        if (
            Math.floor(slot.progress * chopHits + epsilon) > Math.floor(before * chopHits + epsilon)
        ) {
            game.events.emit("treeChopHit", { tree, inventory, fromX: from.x, fromZ: from.z });
        }
        return;
    }
    slot.tree = -1;
    const amount = Math.min(logsPerTree, getFreeSpaceFor(game.store.getState(), inventory, "log"));
    if (amount > 0 && !addResource(game, inventory, "log", amount).ok) return;
    fellTree(game, tree);
    if (amount < logsPerTree) dropLogs(game, tree, from, logsPerTree - amount);
    if (impact && amount > 0) skillHit(game, "log");
    recordHarvest(game, inventory, "log", amount);
    game.events.emit("treeFelled", { tree, inventory, amount, fromX: from.x, fromZ: from.z });
}

/**
 * One step of the axe for the player or a lumberjack (`inventory`) standing at `from`: it chops
 * the nearest standing tree in reach, `chopHits` blows to fell it. Walking off to another tree
 * starts that one afresh. Returns the tree chopped (even with a full bag: its extra logs drop),
 * or -1 with none in reach.
 */
export function stepAxe(game: Game, inventory: InventoryId, from: Point, dt: number): number {
    const trees = getForestTrees(game);
    let nearest = -1;
    let nearestGap = Infinity;
    for (let i = 0; i < trees.length; i++) {
        const tree = trees[i];
        if (!tree) continue;
        const d2 = distanceSq(from.x, from.z, tree.x, tree.z);
        const reach = BALANCE.player.radius + chopReach + tree.radius;
        if (d2 > reach * reach || !isTreeStanding(game, i)) continue;
        const gap = Math.sqrt(d2) - tree.radius;
        if (gap < nearestGap) {
            nearestGap = gap;
            nearest = i;
        }
    }
    if (nearest >= 0) advanceCut(game, nearest, inventory, from, dt);
    return nearest;
}

export function playerChoppingSystem(game: Game, dt: number): void {
    const { player, gathering } = game.world;
    stepDroppedLogs(game);
    gathering.inForest = isInForest(game, player);
    // Knocked out by a bear, the player's axe stays away.
    const chopping = gathering.inForest && !isPlayerFainted(game);
    const tree = chopping ? stepAxe(game, PLAYER_INVENTORY, player, dt) : -1;
    const target = getForestTrees(game)[tree];
    gathering.choppingTree = isTreeStanding(game, tree) ? tree : -1;
    if (target) markPlayerWorkingAt(game, "chopping", target);
}

/** The tree the player's axe is chopping, or -1. */
export function getPlayerChoppingTree(game: Game): number {
    return game.world.gathering.choppingTree;
}
