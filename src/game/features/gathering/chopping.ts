import { BALANCE } from "@/game/content/balance";
import { addResource, getFreeSpace } from "@/game/features/inventory";
import { isPlayerHeldInPlace, markPlayerWorkingAt, PLAYER_INVENTORY } from "@/game/features/player";
import { fellTree, findNearestStandingTree, getForestTrees } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";

const { chopSeconds, chopHits, logsPerTree, chopReach } = BALANCE.forest;

/** The tree the player can chop right now: one within reach while they stay put, else -1. */
function treeInReach(game: Game): number {
    if (!isPlayerHeldInPlace(game)) return -1;
    const { x, z } = game.world.player;
    return findNearestStandingTree(game, x, z, BALANCE.player.radius + chopReach);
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
    const hitSeconds = chopSeconds / chopHits;
    const before = state.chopProgress;
    const after = before + dt;
    if (after < chopSeconds) {
        // One axe hit each time progress crosses a hit mark; the last one fells the tree.
        if (Math.floor(after / hitSeconds) > Math.floor(before / hitSeconds)) {
            game.events.emit("treeChopHit", { tree });
        }
        state.chopProgress = after;
        return;
    }
    const logs = Math.min(logsPerTree, free);
    if (!addResource(game, PLAYER_INVENTORY, "log", logs).ok) return;
    fellTree(game, tree);
    game.events.emit("treeFelled", { tree, inventory: PLAYER_INVENTORY, amount: logs });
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
