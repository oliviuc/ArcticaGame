import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import type { Point } from "@/game/core/math/vec2";
import { addResource, getFreeSpace } from "@/game/features/inventory";
import { isPlayerHeldInPlace, markPlayerWorkingAt, PLAYER_INVENTORY } from "@/game/features/player";
import { fellTree, findNearestStandingTree, getForestTrees } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";
import type { TreeChop } from "@/game/state/gameWorld";

const { chopSeconds, chopHits, logsPerTree, chopReach } = BALANCE.forest;

/** Trees chopped at once: the player and both lumberjacks, and one spare. */
const CHOP_SLOTS = 4;

export function createTreeChops(): TreeChop[] {
    return Array.from({ length: CHOP_SLOTS }, () => ({ tree: -1, progress: 0, rate: 0, at: 0 }));
}

/** Was `chop` stepped just now (a chop that stopped is left behind)? */
export function isTreeChopActive(game: Game, chop: TreeChop): boolean {
    return chop.tree >= 0 && game.world.time - chop.at <= STEP_SECONDS * 1.5;
}

/** The trees being chopped, for their progress rings: check each with `isTreeChopActive`. */
export function getTreeChops(game: Game): readonly TreeChop[] {
    return game.world.gathering.chops;
}

/**
 * Notes `tree`'s progress for its ring: in its own slot, else a free or stopped one. Two
 * choppers at one tree show the furthest along.
 */
function recordChop(game: Game, tree: number, progress: number, rate: number): void {
    const { chops } = game.world.gathering;
    let slot: TreeChop | undefined;
    for (const chop of chops) {
        if (chop.tree === tree) {
            slot = chop;
            break;
        }
        if (!slot && !isTreeChopActive(game, chop)) slot = chop;
    }
    if (!slot) return;
    const now = game.world.time;
    if (slot.tree === tree && slot.at === now && slot.progress > progress) return;
    slot.tree = tree;
    slot.progress = progress;
    slot.rate = rate;
    slot.at = now;
}

/** Frees `tree`'s slot once it has fallen. */
function clearChop(game: Game, tree: number): void {
    for (const chop of game.world.gathering.chops) if (chop.tree === tree) chop.tree = -1;
}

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
            game.events.emit("treeChopHit", { tree, fromX: from.x, fromZ: from.z });
        }
        recordChop(game, tree, after / seconds, dt / seconds);
        return after;
    }
    const logs = Math.min(logsPerTree, getFreeSpace(game.store.getState(), inventory));
    if (logs <= 0 || !addResource(game, inventory, "log", logs).ok) return progress;
    fellTree(game, tree);
    clearChop(game, tree);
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
