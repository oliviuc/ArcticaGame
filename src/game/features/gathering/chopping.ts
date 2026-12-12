import { BALANCE } from "@/game/content/balance";
import type { Point } from "@/game/core/math/vec2";
import { addResource, getFreeSpace } from "@/game/features/inventory";
import { isPlayerHeldInPlace, markPlayerWorkingAt, PLAYER_INVENTORY } from "@/game/features/player";
import { fellTree, findNearestStandingTree, getForestTrees } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";

const { chopSeconds, chopHits, logsPerTree, chopReach } = BALANCE.forest;

/** The tree the player can chop right now: one within reach while they stay put, else -1. */
function treeInReach(game: Game): number {
    if (!isPlayerHeldInPlace(game)) return -1;
    const { x, z } = game.world.player;
    return findNearestStandingTree(game, x, z, BALANCE.player.radius + chopReach);
}

/**
 * One step of chopping standing `tree` for `seconds` in all (`chopHits` axe hits), by whoever
 * stands at `from` and keeps the logs in `inventory`. Shared by the player and the lumberjacks.
 * Returns the progress so far, or -1 once the tree has fallen and its logs (as many as fit)
 * went into `inventory`. With no room for a single log it never falls.
 */
export function stepChopping(
    game: Game,
    tree: number,
    inventory: InventoryId,
    progress: number,
    dt: number,
    seconds: number,
    from: Point,
): number {
    const hitSeconds = seconds / chopHits;
    const after = progress + dt;
    if (after < seconds) {
        // One axe hit each time progress crosses a hit mark; the last one fells the tree.
        if (Math.floor(after / hitSeconds) > Math.floor(progress / hitSeconds)) {
            game.events.emit("treeChopHit", { tree });
        }
        return after;
    }
    const logs = Math.min(logsPerTree, getFreeSpace(game.store.getState(), inventory));
    if (logs <= 0 || !addResource(game, inventory, "log", logs).ok) return progress;
    fellTree(game, tree);
    game.events.emit("treeFelled", { tree, inventory, amount: logs, fromX: from.x, fromZ: from.z });
    return -1;
}

/**
 * The player chops a tree automatically while staying by it, standing still or walking into it.
 * After `chopSeconds` (with `chopHits` axe hits) it falls and its logs go in the player's bag
 * (fewer if fewer fit). Walking on, or a full bag, stops the chopping.
 */
export function playerChoppingSystem(game: Game, dt: number): void {
    const state = game.world.gathering;
    const tree = treeInReach(game);
    if (tree !== state.choppingTree) {
        // Stepping off a tree clears its "bag full" (fishing spots and trees never overlap).
        if (state.choppingTree !== -1) state.playerBlockedFull = false;
        state.choppingTree = tree;
        state.chopProgress = 0;
    }
    if (tree === -1) return;
    const target = getForestTrees(game)[tree];
    if (!target) return;
    const free = getFreeSpace(game.store.getState(), PLAYER_INVENTORY);
    if (free <= 0) {
        state.chopProgress = 0;
        if (!state.playerBlockedFull) {
            state.playerBlockedFull = true;
            game.events.emit("inventoryFull", { inventory: PLAYER_INVENTORY });
        }
        return;
    }
    state.playerBlockedFull = false;
    markPlayerWorkingAt(game, "chopping", target);
    const { player } = game.world;
    const progress = stepChopping(
        game,
        tree,
        PLAYER_INVENTORY,
        state.chopProgress,
        dt,
        chopSeconds,
        player,
    );
    if (progress >= 0) {
        state.chopProgress = progress;
        return;
    }
    state.choppingTree = -1;
    state.chopProgress = 0;
}

/** The tree the player is chopping right now, or -1. */
export function getPlayerChoppingTree(game: Game): number {
    return game.world.gathering.choppingTree;
}

/** 0..1 progress towards felling the player's current tree, for the progress ring. */
export function getPlayerChopProgress(game: Game): number {
    return game.world.gathering.chopProgress / chopSeconds;
}
