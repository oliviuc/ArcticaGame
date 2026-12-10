import { BALANCE } from "@/game/content/balance";
import { GATHER_SPOTS, type GatherSpotId } from "@/game/content/gatherSpots";
import { WORKERS, type WorkerId } from "@/game/content/workers";
import { keysOf } from "@/game/core/records";
import { addResource, getFreeSpace } from "@/game/features/inventory";
import {
    facePlayerTowards,
    isPlayerWithin,
    markPlayerBusy,
    PLAYER_INVENTORY,
} from "@/game/features/player";
import type { Game } from "@/game/state/game";
import type { GameState, InventoryId } from "@/game/state/gameState";
import type { GatheringWorld } from "@/game/state/gameWorld";

/** Spots in content order, which is also the order the player is guided to them. */
export const GATHER_SPOT_IDS = keysOf(GATHER_SPOTS);

/** The worker each spot belongs to (content), if any. */
const SPOT_OWNERS: Partial<Record<GatherSpotId, WorkerId>> = {};
for (const worker of keysOf(WORKERS)) {
    const def = WORKERS[worker];
    if (def.type === "fisherman") SPOT_OWNERS[def.spot] = worker;
}

export function createGatheringWorld(): GatheringWorld {
    return { playerSpot: null, playerProgress: 0, playerBlockedFull: false };
}

/**
 * A spot is free for the player until the worker it belongs to is hired. Reads the hired list
 * directly: staff depends on gathering, so it can't use staff's queries.
 */
export function isGatherSpotFree(state: GameState, spot: GatherSpotId): boolean {
    const owner = SPOT_OWNERS[spot];
    return owner === undefined || !state.staff.hired.includes(owner);
}

/** The first free spot in content order (nearest the market), or null once all are taken. */
export function findFreeGatherSpot(state: GameState): GatherSpotId | null {
    return GATHER_SPOT_IDS.find((spot) => isGatherSpotFree(state, spot)) ?? null;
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
    const free = getFreeSpace(game.store.getState(), inventory);
    stepResult.full = free <= 0;
    if (stepResult.full) {
        stepResult.progress = 0;
        return stepResult;
    }
    let next = progress + dt;
    if (next >= interval) {
        const resource = GATHER_SPOTS[spot].resource;
        const caught = Math.min(amount, free);
        if (addResource(game, inventory, resource, caught).ok) {
            stepResult.gathered = true;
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

/** The player fishes automatically while standing still at any free spot. */
export function playerGatheringSystem(game: Game, dt: number): void {
    const state = game.world.gathering;
    const spot = spotUnderPlayer(game);
    if (spot !== state.playerSpot) {
        state.playerSpot = spot;
        state.playerProgress = 0;
        state.playerBlockedFull = false;
    }
    if (!spot) return;
    if (game.world.player.activity === "walking") {
        // Fishing needs the player to stand still; moving restarts the catch.
        state.playerProgress = 0;
        return;
    }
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
    if (result.full) {
        if (!state.playerBlockedFull) {
            state.playerBlockedFull = true;
            game.events.emit("inventoryFull", { inventory: PLAYER_INVENTORY });
        }
        return;
    }
    state.playerBlockedFull = false;
    markPlayerBusy(game, "fishing");
    facePlayerTowards(game, GATHER_SPOTS[spot].source);
}

/** The spot the player is fishing at right now, if any. */
export function getPlayerFishingSpot(game: Game): GatherSpotId | null {
    return game.world.player.activity === "fishing" ? game.world.gathering.playerSpot : null;
}

/** 0..1 progress of the player's current catch, for the progress ring. */
export function getPlayerCatchProgress(game: Game): number {
    return game.world.gathering.playerProgress / BALANCE.player.fishingInterval;
}
