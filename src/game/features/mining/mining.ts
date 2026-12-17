import { BALANCE } from "@/game/content/balance";
import { MAP_LEVEL_IDS } from "@/game/content/mapLevels";
import type { Point } from "@/game/core/math/vec2";
import { dropLoot } from "@/game/features/groundLoot";
import { addResource, getFreeSpaceFor } from "@/game/features/inventory";
import { isPlayerFainted, markPlayerWorkingAt, PLAYER_INVENTORY } from "@/game/features/player";
import { getOreRocks, oreUnlocked, type Clearing } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";
import type { MiningWorld } from "@/game/state/gameWorld";

const { hitSeconds, metalPerRock, reach, regrowSeconds } = BALANCE.mining;

/** The most ore rocks any map level has: the mining state is sized once for all of them. */
export const MAX_ROCKS = Math.max(...MAP_LEVEL_IDS.map((level) => getOreRocks(level).length));

export function createMiningWorld(): MiningWorld {
    return {
        metal: new Uint8Array(MAX_ROCKS).fill(metalPerRock),
        regrowAt: new Float64Array(MAX_ROCKS),
        hitAt: new Float64Array(MAX_ROCKS).fill(Number.NEGATIVE_INFINITY),
        playerSwing: 0,
        playerRock: -1,
        playerBlockedFull: false,
    };
}

/** The current map level's ore rocks, by index (solid circles), mined out or not. */
export function getRocks(game: Game): readonly Clearing[] {
    return getOreRocks(oreUnlocked(game.store.getState()) ? 2 : 1);
}

/** Metal still in a rock (0 while it grows its ore back). */
export function getRockMetal(game: Game, rock: number): number {
    return getRocks(game)[rock] ? (game.world.mining.metal[rock] ?? 0) : 0;
}

/** The rock has ore to mine. */
export function hasOre(game: Game, rock: number): boolean {
    return rock >= 0 && rock < getRocks(game).length && getRockMetal(game, rock) > 0;
}

/**
 * 0..1 of a mined-out rock's time to grow its ore back, or -1 for a rock with ore.
 */
export function getRockRegrowProgress(game: Game, rock: number): number {
    if (getRockMetal(game, rock) > 0) return -1;
    const left = (game.world.mining.regrowAt[rock] ?? 0) - game.world.time;
    return Math.min(Math.max(1 - left / regrowSeconds, 0), 1);
}

/** The nearest rock with ore whose edge is within the pickaxe's reach of `from`'s edge, or -1. */
export function findRockInReach(game: Game, from: Point, radius: number): number {
    const rocks = getRocks(game);
    const metal = game.world.mining.metal;
    let best = -1;
    let bestGap: number = reach;
    for (let i = 0; i < rocks.length; i++) {
        const rock = rocks[i];
        if (!rock || metal[i] === 0) continue;
        const gap = Math.hypot(rock.x - from.x, rock.z - from.z) - rock.radius - radius;
        if (gap <= bestGap) {
            bestGap = gap;
            best = i;
        }
    }
    return best;
}

/** The rock with ore nearest to `from`, or -1 when every one is mined out. */
export function findNearestOreRock(game: Game, from: Point): number {
    const rocks = getRocks(game);
    const metal = game.world.mining.metal;
    let best = -1;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let i = 0; i < rocks.length; i++) {
        const rock = rocks[i];
        if (!rock || metal[i] === 0) continue;
        const distance = Math.hypot(rock.x - from.x, rock.z - from.z);
        if (distance < bestDistance) {
            bestDistance = distance;
            best = i;
        }
    }
    return best;
}

/** The result of one step of swinging (`stepPickaxe`). Reused; read it right after the call. */
export interface PickaxeResult {
    /** The rock swung at (in reach), or -1. */
    target: number;
    /** Seconds into the swing after this step. */
    swing: number;
    /** A rock is in reach but the bag has no room for its metal. */
    full: boolean;
    /** Full, and a worker: they don't swing (the player swings on, and what won't fit drops). */
    blocked: boolean;
}

const pickResult: PickaxeResult = { target: -1, swing: 0, full: false, blocked: false };
/** Metal that doesn't fit bursts out of the rock from about this high. */
const METAL_DROP_HEIGHT = 0.7;

/**
 * One step of the floating pickaxe, for the player or a miner (`inventory`) standing at `from`
 * (`radius`: their size): a swing at the nearest rock with ore in reach while the bag has room,
 * every swing chipping one metal off it into the bag. `swing` is the caller's timer.
 */
export function stepPickaxe(
    game: Game,
    inventory: InventoryId,
    from: Point,
    radius: number,
    swing: number,
    dt: number,
): Readonly<PickaxeResult> {
    const target = findRockInReach(game, from, radius);
    pickResult.target = target;
    pickResult.full = false;
    pickResult.blocked = false;
    pickResult.swing = 0;
    if (target < 0) return pickResult;
    const free = getFreeSpaceFor(game.store.getState(), inventory, "metal");
    pickResult.full = free === 0;
    if (pickResult.full && inventory !== PLAYER_INVENTORY) {
        pickResult.blocked = true;
        return pickResult;
    }
    const world = game.world.mining;
    let time = swing + dt;
    if (time >= hitSeconds) {
        time -= hitSeconds;
        const available = world.metal[target] ?? 0;
        const chipped = Math.min(available, 1);
        const amount = Math.min(free, chipped);
        if (amount > 0 && !addResource(game, inventory, "metal", amount).ok) return pickResult;
        const rock = getRocks(game)[target];
        // A full bag: the chip drops on the snow beside the rock.
        if (rock)
            dropLoot(game, "metal", chipped - amount, rock, METAL_DROP_HEIGHT, rock.radius, from);
        const left = available - chipped;
        world.metal[target] = left;
        world.hitAt[target] = game.world.time;
        if (left === 0) world.regrowAt[target] = game.world.time + regrowSeconds;
        game.events.emit("rockHit", {
            rock: target,
            amount,
            inventory,
            left,
            x: rock?.x ?? from.x,
            z: rock?.z ?? from.z,
            fromX: from.x,
            fromZ: from.z,
        });
    }
    pickResult.swing = time;
    return pickResult;
}

const scratch = { x: 0, z: 0 };

/**
 * Mined-out rocks grow their ore back; the player's pickaxe swings at the nearest rock with ore
 * in reach (map level 2). Runs before the miners (staff), who mine the same rocks.
 */
export function miningSystem(game: Game, dt: number): void {
    const rocks = getRocks(game);
    if (rocks.length === 0) return;
    const world = game.world.mining;
    const now = game.world.time;
    for (let i = 0; i < rocks.length; i++) {
        if (world.metal[i] !== 0 || now < (world.regrowAt[i] ?? 0)) continue;
        world.metal[i] = metalPerRock;
        game.events.emit("rockRegrown", { rock: i });
    }
    const player = game.world.player;
    if (isPlayerFainted(game)) {
        // Knocked out by a bear: the pickaxe stays down.
        world.playerSwing = 0;
        world.playerRock = -1;
        world.playerBlockedFull = false;
        return;
    }
    const radius = BALANCE.player.radius;
    const result = stepPickaxe(game, PLAYER_INVENTORY, player, radius, world.playerSwing, dt);
    world.playerSwing = result.swing;
    world.playerRock = result.target;
    if (result.full && !world.playerBlockedFull) {
        game.events.emit("inventoryFull", { inventory: PLAYER_INVENTORY });
    }
    world.playerBlockedFull = result.full;
    const rock = rocks[world.playerRock];
    if (rock) {
        scratch.x = rock.x;
        scratch.z = rock.z;
        markPlayerWorkingAt(game, "mining", scratch);
    }
}

/** The rock the player's pickaxe is swinging at, or -1. */
export function getPlayerMiningRock(game: Game): number {
    return game.world.mining.playerRock;
}

/** 0..1 through the player's current swing. */
export function getPlayerPickaxeSwing(game: Game): number {
    return game.world.mining.playerSwing / hitSeconds;
}

/** The player mines a rock with all the metal they can carry: its chips drop on the snow. */
export function isPlayerMiningBlocked(game: Game): boolean {
    return game.world.mining.playerBlockedFull;
}
