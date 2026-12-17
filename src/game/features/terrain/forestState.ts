import { BALANCE } from "@/game/content/balance";
import { MAP_LEVEL_IDS } from "@/game/content/mapLevels";
import { createRng } from "@/game/core/random/rng";
import { fail, OK, type Result } from "@/game/core/result";
import type { Game } from "@/game/state/game";
import type { ForestWorld } from "@/game/state/gameWorld";
import type { Tree } from "./forest";
import { MAP_SHAPES } from "./mapShapes";

/** The most trees any map level has: the forest's flags are sized once for all of them. */
export const MAX_TREES = Math.max(...MAP_LEVEL_IDS.map((level) => MAP_SHAPES[level].trees.length));

export type FellFailure = "unknown_tree" | "already_felled";

/** The golden pines' dice start here in every game, like the forest's own seed. */
const GOLDEN_SEED = 20261217;

export function createForestWorld(): ForestWorld {
    return {
        felled: new Uint8Array(MAX_TREES),
        regrowAt: new Float64Array(MAX_TREES),
        felledList: [],
        version: 0,
        golden: new Uint8Array(MAX_TREES),
        goldenLevel: 0,
        luck: createRng(GOLDEN_SEED),
    };
}

/** A standing golden pine (`BALANCE.forest.golden`): felling it pays a jackpot. */
export function isTreeGolden(game: Game, tree: number): boolean {
    return game.world.terrain.forest.golden[tree] === 1 && isTreeStanding(game, tree);
}

/** Rolls which of the level's trees are golden, once per map level. */
function rollGoldenTrees(game: Game): void {
    const forest = game.world.terrain.forest;
    const level = game.store.getState().terrain.level;
    if (forest.goldenLevel === level) return;
    forest.goldenLevel = level;
    const count = getForestTrees(game).length;
    for (let i = 0; i < count; i++) {
        forest.golden[i] = forest.luck.next() < BALANCE.forest.golden.share ? 1 : 0;
    }
    forest.version++;
}

/** The current map level's trees, by index (standing or not). */
export function getForestTrees(game: Game): readonly Tree[] {
    return MAP_SHAPES[game.store.getState().terrain.level].trees;
}

export function isTreeStanding(game: Game, tree: number): boolean {
    return (
        tree >= 0 &&
        tree < getForestTrees(game).length &&
        game.world.terrain.forest.felled[tree] === 0
    );
}

/** The felled trees' indices, in no order. */
export function getFelledTrees(game: Game): readonly number[] {
    return game.world.terrain.forest.felledList;
}

/**
 * 0..1 of a felled tree's time to grow back (1 once due, even while the player stands in its
 * way), or -1 for a standing tree.
 */
export function getTreeRegrowProgress(game: Game, tree: number): number {
    if (isTreeStanding(game, tree)) return -1;
    const { regrowAt } = game.world.terrain.forest;
    const left = (regrowAt[tree] ?? 0) - game.world.time;
    return Math.min(Math.max(1 - left / BALANCE.forest.regrowSeconds, 0), 1);
}

/** Goes up whenever a tree falls or grows back. */
export function getForestVersion(game: Game): number {
    return game.world.terrain.forest.version;
}

/** Fells a standing tree: it becomes a stump that grows back after `BALANCE.forest.regrowSeconds`. */
export function fellTree(game: Game, tree: number): Result<FellFailure> {
    if (tree < 0 || tree >= getForestTrees(game).length) return fail("unknown_tree");
    const forest = game.world.terrain.forest;
    if (forest.felled[tree] === 1) return fail("already_felled");
    forest.felled[tree] = 1;
    forest.golden[tree] = 0;
    forest.regrowAt[tree] = game.world.time + BALANCE.forest.regrowSeconds;
    forest.felledList.push(tree);
    forest.version++;
    return OK;
}

/** Every tree stands again (the map grew: tree indices now mean the new level's trees). */
export function resetForest(game: Game): void {
    const forest = game.world.terrain.forest;
    forest.felled.fill(0);
    forest.felledList.length = 0;
    forest.golden.fill(0);
    forest.goldenLevel = 0;
    forest.version++;
}

/**
 * The standing tree whose solid edge is nearest (x, z), or -1 when none is within
 * `maxEdgeDistance` metres of its edge. Allocation-free.
 */
export function findNearestStandingTree(
    game: Game,
    x: number,
    z: number,
    maxEdgeDistance = Number.POSITIVE_INFINITY,
): number {
    const trees = getForestTrees(game);
    const felled = game.world.terrain.forest.felled;
    let best = -1;
    let bestDistance = maxEdgeDistance;
    for (let i = 0; i < trees.length; i++) {
        const tree = trees[i];
        if (!tree || felled[i] === 1) continue;
        const distance = Math.hypot(tree.x - x, tree.z - z) - tree.radius;
        if (distance <= bestDistance) {
            bestDistance = distance;
            best = i;
        }
    }
    return best;
}

/**
 * Stumps grow back once their time is up, unless the player stands where the tree would be
 * (it would trap them); those wait until the player moves off. A tree that grows back may come
 * up golden.
 */
export function forestSystem(game: Game): void {
    const forest = game.world.terrain.forest;
    rollGoldenTrees(game);
    const list = forest.felledList;
    if (list.length === 0) return;
    const trees = getForestTrees(game);
    const { x, z } = game.world.player;
    const reach = BALANCE.player.radius + 0.2;
    for (let i = list.length - 1; i >= 0; i--) {
        const index = list[i] ?? -1;
        const tree = trees[index];
        if (!tree || game.world.time < (forest.regrowAt[index] ?? 0)) continue;
        if (Math.hypot(tree.x - x, tree.z - z) < tree.radius + reach) continue;
        forest.felled[index] = 0;
        forest.golden[index] = forest.luck.next() < BALANCE.forest.golden.share ? 1 : 0;
        list[i] = list[list.length - 1] ?? index;
        list.pop();
        forest.version++;
        game.events.emit("treeRegrown", { tree: index });
    }
}
