import { createStore } from "zustand/vanilla";
import { BALANCE } from "@/game/content/balance";
import { BOOTH_IDS } from "@/game/content/buildings";
import { WORKER_IDS, workerCapacity } from "@/game/content/workers";
import { createEventBus } from "@/game/core/events/eventBus";
import { createRng } from "@/game/core/random/rng";
import { recordFrom } from "@/game/core/records";
import { createCustomersWorld, customersSystem } from "@/game/features/customers";
import {
    cashCollectionSystem,
    createEconomyState,
    createEconomyWorld,
} from "@/game/features/economy";
import { createGatheringWorld, playerGatheringSystem } from "@/game/features/gathering";
import { boothInventoryId, createInventory, workerInventoryId } from "@/game/features/inventory";
import {
    addBuiltBoothObstacles,
    BOOTH_CAPACITY,
    createMarketplaceState,
    createMarketplaceWorld,
    marketplaceSystem,
} from "@/game/features/marketplace";
import { restoreState, type CurrentSave } from "@/game/features/persistence";
import { createPlayerWorld, PLAYER_INVENTORY, playerMovementSystem } from "@/game/features/player";
import { createProgressionState, progressionSystem } from "@/game/features/progression";
import {
    createPurchasesState,
    createPurchasesWorld,
    purchasesSystem,
} from "@/game/features/purchases";
import {
    createStaffState,
    createStaffWorld,
    restoreWorkers,
    staffSystem,
} from "@/game/features/staff";
import {
    createStorageWorld,
    STORAGE_CAPACITY,
    STORAGE_INVENTORY,
    storageSystem,
} from "@/game/features/storage";
import { createTerrainState, createTerrainWorld } from "@/game/features/terrain";
import { createTutorialState, tutorialSystem } from "@/game/features/tutorial";
import type { Game, GameSystem } from "@/game/state/game";
import type { GameEvents } from "@/game/state/gameEvents";
import type { GameState, InventoriesState, InventoryId } from "@/game/state/gameState";
import type { GameWorld } from "@/game/state/gameWorld";

/**
 * Every system, in the order they run each fixed step. The player moves first, then the
 * player's interactions (collected cash is spendable on a pad in the same step), then
 * employees and customers react, then progress is checked.
 */
export const SYSTEMS: readonly GameSystem[] = [
    playerMovementSystem,
    playerGatheringSystem,
    storageSystem,
    marketplaceSystem,
    cashCollectionSystem,
    purchasesSystem,
    staffSystem,
    customersSystem,
    tutorialSystem,
    progressionSystem,
];

export function stepGame(game: Game, dt: number): void {
    game.world.time += dt;
    for (const system of SYSTEMS) system(game, dt);
}

function createInventories(): InventoriesState {
    const capacities = new Map<InventoryId, number>([
        [PLAYER_INVENTORY, BALANCE.player.carryCapacity],
        [STORAGE_INVENTORY, STORAGE_CAPACITY],
    ]);
    for (const booth of BOOTH_IDS) capacities.set(boothInventoryId(booth), BOOTH_CAPACITY);
    for (const worker of WORKER_IDS) {
        capacities.set(workerInventoryId(worker), workerCapacity(worker, 1));
    }
    return recordFrom([...capacities.keys()], (id) => createInventory(capacities.get(id) ?? 0));
}

/** State for a brand-new game: no money, one free booth, nobody hired. */
export function createNewGameState(): GameState {
    return {
        economy: createEconomyState(),
        inventories: createInventories(),
        purchases: createPurchasesState(),
        marketplace: createMarketplaceState(),
        staff: createStaffState(),
        tutorial: createTutorialState(),
        progression: createProgressionState(),
        terrain: createTerrainState(),
    };
}

function createWorld(): GameWorld {
    return {
        time: 0,
        terrain: createTerrainWorld(),
        player: createPlayerWorld(),
        economy: createEconomyWorld(),
        gathering: createGatheringWorld(),
        storage: createStorageWorld(),
        marketplace: createMarketplaceWorld(),
        staff: createStaffWorld(),
        customers: createCustomersWorld(),
        purchases: createPurchasesWorld(),
    };
}

export interface CreateGameOptions {
    readonly seed?: number;
    /** A validated save (see persistence.parseSave). Omit for a new game. */
    readonly save?: CurrentSave;
}

export function createGame(options: CreateGameOptions = {}): Game {
    const fresh = createNewGameState();
    const state = options.save ? restoreState(options.save, fresh) : fresh;
    const game: Game = {
        store: createStore<GameState>()(() => state),
        world: createWorld(),
        events: createEventBus<GameEvents>(),
        rng: createRng(options.seed ?? 1),
    };
    addBuiltBoothObstacles(game);
    restoreWorkers(game);
    return game;
}
