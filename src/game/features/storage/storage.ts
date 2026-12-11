import { BALANCE } from "@/game/content/balance";
import { storageLimits } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import type { MapLevel } from "@/game/content/mapLevels";
import { RESOURCE_IDS, type ResourceId } from "@/game/content/resources";
import type { Point } from "@/game/core/math/vec2";
import type { Result } from "@/game/core/result";
import {
    acceptsResource,
    createLimitedInventory,
    setLimits,
    stepTransferAnyStream,
    stepTransferStream,
    type CapacityFailure,
} from "@/game/features/inventory";
import { facePlayerTowards, isPlayerWithin, PLAYER_INVENTORY } from "@/game/features/player";
import { addObstacle } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { GameState, Inventory } from "@/game/state/gameState";
import type { Box, StoragePad, StorageWorld } from "@/game/state/gameWorld";

export const STORAGE_INVENTORY = "storage" as const;

export function createStorageWorld(): StorageWorld {
    return { activePad: null, dwell: 0, transferTimer: 0 };
}

/** An empty storage for a new game at `level`. */
export function createStorageInventory(level: MapLevel): Inventory {
    return createLimitedInventory(storageLimits(level));
}

/** Whether the storage keeps `resource` (its take pad is open). */
export function storesResource(state: GameState, resource: ResourceId): boolean {
    return acceptsResource(state, STORAGE_INVENTORY, resource);
}

/** The storage keeps logs or planks, so their open piles stand beside it. */
export function hasWoodPiles(state: GameState): boolean {
    return storesResource(state, "log") || storesResource(state, "plank");
}

/** Both wood piles together, solid. */
function woodPilesBox(): Box {
    const { woodPiles, woodPileHalfWidth, woodPileHalfDepth } = MAP.storage;
    const { log, plank } = woodPiles;
    return {
        minX: Math.min(log.x, plank.x) - woodPileHalfWidth,
        maxX: Math.max(log.x, plank.x) + woodPileHalfWidth,
        minZ: Math.min(log.z, plank.z) - woodPileHalfDepth,
        maxZ: Math.max(log.z, plank.z) + woodPileHalfDepth,
    };
}

/** Called once at game creation: a saved storage that keeps wood has its piles. */
export function addWoodPileObstacle(game: Game): void {
    if (hasWoodPiles(game.store.getState())) addObstacle(game, woodPilesBox());
}

/** The map grew: the storage keeps the new level's goods too (logs and planks at level 2). */
export function upgradeStorage(game: Game, level: MapLevel): Result<CapacityFailure> {
    const hadWood = hasWoodPiles(game.store.getState());
    const result = setLimits(game, STORAGE_INVENTORY, storageLimits(level));
    if (result.ok && !hadWood) addWoodPileObstacle(game);
    return result;
}

/** Where a worker of the given kind stands to unload or load at storage. */
export function getStorageSlot(kind: "gatherer" | "seller", index: number): Point {
    const slots = kind === "gatherer" ? MAP.storage.gathererSlots : MAP.storage.sellerSlots;
    return slots[index] ?? MAP.storage.center;
}

function padUnderPlayer(game: Game): StoragePad | null {
    const { dropPad, takePads, padRadius } = MAP.storage;
    if (isPlayerWithin(game, dropPad, padRadius)) return "drop";
    const state = game.store.getState();
    for (const resource of RESOURCE_IDS) {
        if (!storesResource(state, resource)) continue;
        if (isPlayerWithin(game, takePads[resource], padRadius)) return resource;
    }
    return null;
}

/**
 * Player pads: the drop pad unloads everything the player carries that the storage keeps, and
 * each take pad loads them up with its resource.
 */
export function storageSystem(game: Game, dt: number): void {
    const state = game.world.storage;
    const pad = padUnderPlayer(game);
    if (pad !== state.activePad) {
        state.activePad = pad;
        state.dwell = 0;
        state.transferTimer = 0;
    }
    if (!pad) return;
    state.dwell += dt;
    if (state.dwell < BALANCE.padStartDelay) return;
    const { interval } = BALANCE.transfers;
    const result =
        pad === "drop"
            ? stepTransferAnyStream(
                  game,
                  state.transferTimer,
                  dt,
                  interval,
                  PLAYER_INVENTORY,
                  STORAGE_INVENTORY,
              )
            : stepTransferStream(
                  game,
                  state.transferTimer,
                  dt,
                  interval,
                  STORAGE_INVENTORY,
                  PLAYER_INVENTORY,
                  pad,
              );
    state.transferTimer = result.timer;
    // Turns towards the storage but keeps the idle pose: no working animation at the pads.
    if (!result.blocked) facePlayerTowards(game, MAP.storage.center);
}
