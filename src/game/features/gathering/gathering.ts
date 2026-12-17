import { breakChain, recordHarvest, skillHit } from "@/game/features/aurora";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { GATHER_SPOT_IDS, GATHER_SPOTS, type GatherSpotId } from "@/game/content/gatherSpots";
import { WORKER_IDS, WORKERS, type WorkerId } from "@/game/content/workers";
import {
    acceptsResource,
    hopperInventoryId,
    addResource,
    getFreeSpaceFor,
} from "@/game/features/inventory";
import {
    facePlayerTowards,
    getPlayerActivity,
    isPlayerWalking,
    isPlayerWithin,
    markPlayerBusy,
    PLAYER_INVENTORY,
} from "@/game/features/player";
import { createTreeChops } from "./chopping";
import type { Game } from "@/game/state/game";
import type { GameState, InventoryId } from "@/game/state/gameState";
import type { GatheringWorld } from "@/game/state/gameWorld";

/** The worker each spot belongs to (content), if any. */
const SPOT_OWNERS: Partial<Record<GatherSpotId, WorkerId>> = {};
for (const worker of WORKER_IDS) {
    const def = WORKERS[worker];
    if (def.type === "fisherman") SPOT_OWNERS[def.spot] = worker;
}

export function createGatheringWorld(): GatheringWorld {
    return {
        droppedLogs: [],
        playerSpot: null,
        playerProgress: 0,
        reelStart: -1,
        reelAttempted: false,
        perfectStreak: 0,
        playerBlockedFull: false,
        inForest: false,
        choppingTree: -1,
        chops: createTreeChops(),
    };
}

/** The worker whose workplace the spot is, if any. */
export function getSpotOwner(spot: GatherSpotId): WorkerId | undefined {
    return SPOT_OWNERS[spot];
}

/**
 * A spot is free for the player until the worker it belongs to is hired. Reads the hired list
 * directly: staff depends on gathering, so it can't use staff's queries.
 */
export function isGatherSpotFree(state: GameState, spot: GatherSpotId): boolean {
    if (spot === "pier") return acceptsResource(state, hopperInventoryId("cannery"), "metal");
    const owner = SPOT_OWNERS[spot];
    return owner === undefined || !state.staff.hired.includes(owner);
}

/** The first free spot in content order (nearest the market), or null once all are taken. */
export function findFreeGatherSpot(state: GameState): GatherSpotId | null {
    for (const spot of GATHER_SPOT_IDS) if (isGatherSpotFree(state, spot)) return spot;
    return null;
}

export interface GatherStepResult {
    progress: number;
    gathered: boolean;
    /** The inventory had no room, so nothing progressed. */
    full: boolean;
}

const stepResult: GatherStepResult = { progress: 0, gathered: false, full: false };

/**
 * Shared gathering mechanic for the player and gatherer workers: `amount` units of the spot's
 * resource every `interval` seconds into `inventory` (fewer if only fewer fit). Sources never
 * run out. Returns a reused object; read it right after the call.
 */
export function stepGathering(
    game: Game,
    spot: GatherSpotId,
    inventory: InventoryId,
    progress: number,
    dt: number,
    interval: number,
    amount: number,
): Readonly<GatherStepResult> {
    stepResult.gathered = false;
    const resource = GATHER_SPOTS[spot].resource;
    const free = getFreeSpaceFor(game.store.getState(), inventory, resource);
    stepResult.full = free <= 0;
    if (stepResult.full) {
        stepResult.progress = 0;
        return stepResult;
    }
    let next = progress + dt;
    if (next >= interval) {
        const caught = Math.min(amount, free);
        if (addResource(game, inventory, resource, caught).ok) {
            stepResult.gathered = true;
            if (resource === "fish") recordHarvest(game, inventory, "fish", caught);
            game.events.emit("resourceGathered", { spot, inventory, resource, amount: caught });
        }
        next -= interval;
    }
    stepResult.progress = next;
    return stepResult;
}

/** The free spot the player stands at, if any. Spots never overlap. */
function spotUnderPlayer(game: Game): GatherSpotId | null {
    const state = game.store.getState();
    for (const spot of GATHER_SPOT_IDS) {
        const { position, radius } = GATHER_SPOTS[spot];
        if (isPlayerWithin(game, position, radius) && isGatherSpotFree(state, spot)) return spot;
    }
    return null;
}

/** Where a new cast's timing zone starts: anywhere it fits between `earliest` and `latest`. */
function rollReelStart(game: Game): number {
    const { width, earliest, latest } = BALANCE.player.reel;
    return earliest + game.rng.next() * (latest - width - earliest);
}

/** One try per cast. A mistimed pull leaves the normal automatic catch intact. */
export function reel(game: Game, alpha = 0): void {
    const spot = getPlayerFishingSpot(game);
    const state = game.world.gathering;
    if (!spot || state.reelAttempted) return;
    const progress = getPlayerCatchProgress(game, alpha);
    const rule = BALANCE.player.reel;
    if (progress < state.reelStart || progress >= state.reelStart + rule.width) {
        state.reelAttempted = true;
        state.perfectStreak = 0;
        breakChain(game);
        game.events.emit("reelResult", { streak: 0, caught: 0 });
        return;
    }
    const streak = state.perfectStreak + 1;
    const size = streak >= rule.streakForTriple ? rule.triple : rule.double;
    const caught = Math.min(size, getFreeSpaceFor(game.store.getState(), PLAYER_INVENTORY, "fish"));
    if (caught <= 0 || !addResource(game, PLAYER_INVENTORY, "fish", caught).ok) return;
    const center = state.reelStart + rule.width / 2;
    const gold = Math.abs(progress - center) <= (rule.width * BALANCE.skill.bullseyeShare) / 2;
    skillHit(game, gold ? "bullseye" : "reel");
    state.playerProgress = 0;
    state.reelStart = rollReelStart(game);
    state.perfectStreak = streak;
    recordHarvest(game, PLAYER_INVENTORY, "fish", caught);
    game.events.emit("resourceGathered", {
        spot,
        inventory: PLAYER_INVENTORY,
        resource: "fish",
        amount: caught,
    });
    game.events.emit("reelResult", { streak, caught });
}

/** The player fishes automatically while standing still at any free spot. */
export function playerGatheringSystem(game: Game, dt: number): void {
    const state = game.world.gathering;
    const spot = spotUnderPlayer(game);
    if (spot !== state.playerSpot || isPlayerWalking(game)) {
        state.reelStart = -1;
        state.reelAttempted = false;
        state.perfectStreak = 0;
        state.playerSpot = spot;
        state.playerProgress = 0;
        state.playerBlockedFull = false;
    }
    if (!spot || isPlayerWalking(game)) return;
    const result = stepGathering(
        game,
        spot,
        PLAYER_INVENTORY,
        state.playerProgress,
        dt,
        BALANCE.player.fishingInterval,
        BALANCE.player.catchAmount,
    );
    state.playerProgress = result.progress;
    if (result.gathered || result.full) {
        state.reelStart = -1;
        state.reelAttempted = false;
        state.perfectStreak = 0;
    }
    if (result.full) {
        if (!state.playerBlockedFull) {
            state.playerBlockedFull = true;
            game.events.emit("inventoryFull", { inventory: PLAYER_INVENTORY });
        }
        return;
    }
    state.playerBlockedFull = false;
    // Rolled once a cast is really under way, so walking or a full bag don't spend the RNG.
    if (state.reelStart < 0) state.reelStart = rollReelStart(game);
    markPlayerBusy(game, "fishing");
    facePlayerTowards(game, GATHER_SPOTS[spot].source);
}

/** The spot the player is fishing at right now, if any. */
export function getPlayerFishingSpot(game: Game): GatherSpotId | null {
    return getPlayerActivity(game) === "fishing" ? game.world.gathering.playerSpot : null;
}

/** The player stands at a fishing spot but can't catch anything: their bag is full. */
export function isPlayerBlockedFull(game: Game): boolean {
    return game.world.gathering.playerBlockedFull;
}

/** Where the current cast's timing zone starts (0..1 of the catch); it spans `reel.width`. */
export function getPlayerReelStart(game: Game): number {
    return game.world.gathering.reelStart;
}

/** Use the same fraction of a step for the meter and the pull, including on slow frames. */
export function getPlayerCatchProgress(game: Game, alpha = 0): number {
    return (
        (game.world.gathering.playerProgress + Math.min(1, Math.max(0, alpha)) * STEP_SECONDS) /
        BALANCE.player.fishingInterval
    );
}
