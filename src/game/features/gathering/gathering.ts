import { BALANCE } from "@/game/content/balance";
import { GATHER_SPOTS, PLAYER_GATHER_SPOT, type GatherSpotId } from "@/game/content/gatherSpots";
import { addResource, getFreeSpace } from "@/game/features/inventory";
import {
    facePlayerTowards,
    isPlayerWithin,
    markPlayerBusy,
    PLAYER_INVENTORY,
} from "@/game/features/player";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";
import type { GatheringWorld } from "@/game/state/gameWorld";

/** The source (ice hole) sits this far north of where the gatherer stands. */
export const SOURCE_OFFSET_Z = -1.5;

export function createGatheringWorld(): GatheringWorld {
    return { playerProgress: 0, playerBlockedFull: false };
}

export interface GatherStepResult {
    progress: number;
    gathered: boolean;
    /** The inventory had no room, so nothing progressed. */
    full: boolean;
}

const stepResult: GatherStepResult = { progress: 0, gathered: false, full: false };

/**
 * Shared gathering mechanic for the player and gatherer workers: one unit of the spot's
 * resource every `interval` seconds into `inventory`. Sources never run out.
 * Returns a reused object; read it right after the call.
 */
export function stepGathering(
    game: Game,
    spot: GatherSpotId,
    inventory: InventoryId,
    progress: number,
    dt: number,
    interval: number,
): Readonly<GatherStepResult> {
    stepResult.gathered = false;
    stepResult.full = getFreeSpace(game.store.getState(), inventory) <= 0;
    if (stepResult.full) {
        stepResult.progress = 0;
        return stepResult;
    }
    let next = progress + dt;
    if (next >= interval) {
        const resource = GATHER_SPOTS[spot].resource;
        if (addResource(game, inventory, resource, 1).ok) {
            stepResult.gathered = true;
            game.events.emit("resourceGathered", { spot, inventory, resource });
        }
        next -= interval;
    }
    stepResult.progress = next;
    return stepResult;
}

/** The player fishes automatically while standing at their spot. */
export function playerGatheringSystem(game: Game, dt: number): void {
    const state = game.world.gathering;
    const spot = GATHER_SPOTS[PLAYER_GATHER_SPOT];
    if (!isPlayerWithin(game, spot.position, spot.radius)) {
        state.playerProgress = 0;
        state.playerBlockedFull = false;
        return;
    }
    const result = stepGathering(
        game,
        PLAYER_GATHER_SPOT,
        PLAYER_INVENTORY,
        state.playerProgress,
        dt,
        BALANCE.player.fishingInterval,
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
    facePlayerTowards(game, { x: spot.position.x, z: spot.position.z + SOURCE_OFFSET_Z });
}

/** 0..1 progress of the player's current catch, for the progress ring. */
export function getPlayerCatchProgress(game: Game): number {
    return game.world.gathering.playerProgress / BALANCE.player.fishingInterval;
}
