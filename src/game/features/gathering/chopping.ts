import { recordHarvest, skillHit } from "@/game/features/aurora";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { dropLogs, stepDroppedLogs } from "./droppedLogs";
import { distanceSq, type Point } from "@/game/core/math/vec2";
import { earnMoney } from "@/game/features/economy";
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
    isTreeGolden,
    isTreeStanding,
    MAX_TREES,
} from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";
import type { TreeChop } from "@/game/state/gameWorld";

const { chopSeconds, chopHits, logsPerTree, chopReach, timber, golden } = BALANCE.forest;
/** Fixed steps may sum to just below an exact hit boundary. */
const EPSILON = 1e-9;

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

/**
 * One continuous cut per tree, `rate` of it this step; a cut just begun starts at `start`. Two
 * choppers at one tree never hit or pay out twice a step. True once the tree is cut through.
 */
function advanceCut(
    game: Game,
    tree: number,
    inventory: InventoryId,
    from: Point,
    rate: number,
    start = 0,
): boolean {
    const now = game.world.time;
    const slot = game.world.gathering.chops[tree];
    if (!slot || slot.at === now) return false;
    const continuing = slot.tree === tree && now - slot.at <= STEP_SECONDS * 1.5;
    const before = continuing ? slot.progress : start;
    slot.tree = tree;
    slot.inventory = inventory;
    slot.at = now;
    slot.rate = rate;
    slot.progress = before + rate;
    if (slot.progress < 1 - EPSILON) {
        const hit = Math.floor(slot.progress * chopHits + EPSILON);
        if (hit > Math.floor(before * chopHits + EPSILON)) {
            game.events.emit("treeChopHit", {
                tree,
                inventory,
                hit,
                fromX: from.x,
                fromZ: from.z,
            });
        }
        return false;
    }
    slot.tree = -1;
    return true;
}

/** A lumberjack's tree comes down: its logs go into their bag, any that don't fit onto the snow. */
function fellIntoBag(game: Game, tree: number, inventory: InventoryId, from: Point): void {
    const amount = Math.min(logsPerTree, getFreeSpaceFor(game.store.getState(), inventory, "log"));
    if (amount > 0 && !addResource(game, inventory, "log", amount).ok) return;
    fellTree(game, tree);
    if (amount < logsPerTree) dropLogs(game, tree, from, logsPerTree - amount);
    recordHarvest(game, inventory, "log", amount);
    game.events.emit("treeFelled", {
        tree,
        inventory,
        amount,
        golden: false,
        fromX: from.x,
        fromZ: from.z,
    });
}

/**
 * The player's tree comes down: all its logs burst out onto the snow, from where they fly into
 * the bag (`stepDroppedLogs`). A golden pine bursts into many more and pays its cash, and every
 * tree adds to the TIMBER chain.
 */
function fellOntoSnow(game: Game, tree: number, from: Point): void {
    const jackpot = isTreeGolden(game, tree);
    if (!fellTree(game, tree).ok) return;
    dropLogs(game, tree, from, jackpot ? golden.logs : logsPerTree);
    if (jackpot) earnMoney(game, golden.cash);
    game.events.emit("treeFelled", {
        tree,
        inventory: PLAYER_INVENTORY,
        amount: 0,
        golden: jackpot,
        fromX: from.x,
        fromZ: from.z,
    });
    const { gathering, time } = game.world;
    gathering.timberChain = time < gathering.timberUntil ? gathering.timberChain + 1 : 1;
    gathering.timberUntil = time + timber.window;
    const chain = gathering.timberChain;
    const bonus =
        chain % timber.milestone === 0
            ? Math.min(timber.maxBonus, (timber.bonusPerTier * chain) / timber.milestone)
            : 0;
    if (bonus > 0) earnMoney(game, bonus);
    game.events.emit("timberChain", { chain, bonus });
}

/** Ends a TIMBER chain whose window has run out. */
function stepTimberChain(game: Game): void {
    const { gathering, time } = game.world;
    if (gathering.timberChain === 0 || time < gathering.timberUntil) return;
    game.events.emit("timberChainEnded", { chain: gathering.timberChain });
    gathering.timberChain = 0;
}

/** How much faster than a plain swing the player's axe is, by the trees in their chain. */
export function getTimberSpeed(game: Game): number {
    const chain = game.world.gathering.timberChain;
    return 1 + Math.min(timber.maxSpeedBonus, chain * timber.speedPerTree);
}

/** Is the trunk of `tree` within an axe's reach of `from`? Returns the gap to it, or -1. */
function gapInReach(from: Point, x: number, z: number, radius: number): number {
    const d2 = distanceSq(from.x, from.z, x, z);
    const reach = BALANCE.player.radius + chopReach + radius;
    return d2 > reach * reach ? -1 : Math.max(0, Math.sqrt(d2) - radius);
}

/**
 * One step of a lumberjack's axe (`inventory`) standing at `from`: it chops the nearest standing
 * tree in reach, `chopHits` blows to fell it. Walking off to another tree starts that one afresh.
 * Golden pines are left for the player. Returns the tree chopped (even with a full bag: its
 * extra logs drop), or -1 with none in reach.
 */
export function stepAxe(game: Game, inventory: InventoryId, from: Point, dt: number): number {
    const trees = getForestTrees(game);
    let nearest = -1;
    let nearestGap = Infinity;
    for (let i = 0; i < trees.length; i++) {
        const tree = trees[i];
        if (!tree) continue;
        const gap = gapInReach(from, tree.x, tree.z, tree.radius);
        if (gap < 0 || gap >= nearestGap || !isTreeStanding(game, i) || isTreeGolden(game, i))
            continue;
        nearestGap = gap;
        nearest = i;
    }
    if (nearest >= 0 && advanceCut(game, nearest, inventory, from, dt / chopSeconds))
        fellIntoBag(game, nearest, inventory, from);
    return nearest;
}

/**
 * One step of the player's axe: a wide swing that cuts every standing tree in reach at once, all
 * in time with one swing (a tree that comes into reach mid-swing takes the blow it ends in), so
 * a row comes down in a wave. Their TIMBER chain speeds the axe up; a dash fells everything in
 * reach outright. Returns the nearest tree in reach (even one felled this step), or -1.
 */
function stepPlayerAxe(game: Game, dt: number): number {
    const { player, gathering } = game.world;
    const trees = getForestTrees(game);
    const impact =
        isDashing(game) && getFreeSpaceFor(game.store.getState(), PLAYER_INVENTORY, "log") > 0;
    const rate = impact ? 1 : (dt / chopSeconds) * getTimberSpeed(game);
    const start = gathering.swingPhase / chopHits;
    let nearest = -1;
    let nearestGap = Infinity;
    let felled = 0;
    for (let i = 0; i < trees.length; i++) {
        const tree = trees[i];
        if (!tree) continue;
        const gap = gapInReach(player, tree.x, tree.z, tree.radius);
        if (gap < 0 || !isTreeStanding(game, i)) continue;
        if (gap < nearestGap) {
            nearestGap = gap;
            nearest = i;
        }
        if (!advanceCut(game, i, PLAYER_INVENTORY, player, rate, start)) continue;
        fellOntoSnow(game, i, player);
        felled++;
    }
    if (nearest < 0 || impact) {
        gathering.swingPhase = 0;
    } else {
        const phase = gathering.swingPhase + rate * chopHits;
        gathering.swingPhase = Math.max(0, phase - Math.floor(phase + EPSILON));
    }
    // One reward per dash step, however many trees it takes down.
    if (impact && felled > 0) skillHit(game, "log");
    return nearest;
}

export function playerChoppingSystem(game: Game, dt: number): void {
    const { player, gathering } = game.world;
    stepDroppedLogs(game);
    stepTimberChain(game);
    gathering.inForest = isInForest(game, player);
    // Knocked out by a bear, the player's axe stays away.
    const chopping = gathering.inForest && !isPlayerFainted(game);
    const tree = chopping ? stepPlayerAxe(game, dt) : -1;
    if (!chopping) gathering.swingPhase = 0;
    const target = getForestTrees(game)[tree];
    gathering.choppingTree = isTreeStanding(game, tree) ? tree : -1;
    if (target) markPlayerWorkingAt(game, "chopping", target);
}

/** The nearest of the trees the player's axe is chopping, or -1. */
export function getPlayerChoppingTree(game: Game): number {
    return game.world.gathering.choppingTree;
}

/** Trees in the player's running TIMBER chain (0: none) and the seconds left to add to it. */
export function getTimberChain(game: Game): number {
    return game.world.gathering.timberChain;
}

export function getTimberTimeLeft(game: Game): number {
    return Math.max(0, game.world.gathering.timberUntil - game.world.time);
}
