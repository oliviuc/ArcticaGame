import { createStore } from "zustand/vanilla";
import { BALANCE } from "@/game/content/balance";
import { BOOTH_IDS, CONSTRUCTION_IDS } from "@/game/content/buildings";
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
import {
    createGatheringWorld,
    playerChoppingSystem,
    playerGatheringSystem,
} from "@/game/features/gathering";
import {
    boothInventoryId,
    createInventory,
    siteInventoryId,
    workerInventoryId,
} from "@/game/features/inventory";
import {
    addBuiltBoothObstacles,
    createBoothInventory,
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
    createSiteInventory,
    purchasesSystem,
} from "@/game/features/purchases";
import {
    addBuiltSawmillObstacle,
    createSawmillLogsInventory,
    createSawmillPlanksInventory,
    createSawmillState,
    createSawmillWorld,
    SAWMILL_LOGS,
    SAWMILL_PLANKS,
    sawmillSystem,
} from "@/game/features/sawmill";
import {
    createStaffState,
    createStaffWorld,
    restoreWorkers,
    staffSystem,
} from "@/game/features/staff";
import {
    addWoodPileObstacle,
    createStorageInventory,
    createStorageWorld,
    STORAGE_INVENTORY,
    storageSystem,
} from "@/game/features/storage";
import { createTerrainState, createTerrainWorld, forestSystem } from "@/game/features/terrain";
import { createTutorialState, tutorialSystem } from "@/game/features/tutorial";
import type { Game, GameSystem } from "@/game/state/game";
import type { GameEvents } from "@/game/state/gameEvents";
import type { GameState, InventoriesState, Inventory, InventoryId } from "@/game/state/gameState";
import type { GameWorld } from "@/game/state/gameWorld";

/**
 * Every system, in the order they run each fixed step. The player moves first, then the
 * player's interactions (collected cash is spendable on a pad in the same step), then the
 * sawmill, employees and customers react, stumps grow back, then progress is checked.
 */
export const SYSTEMS: readonly GameSystem[] = [
    playerMovementSystem,
    playerGatheringSystem,
    playerChoppingSystem,
    storageSystem,
    marketplaceSystem,
    cashCollectionSystem,
    purchasesSystem,
    sawmillSystem,
    staffSystem,
    customersSystem,
    forestSystem,
    tutorialSystem,
    progressionSystem,
];

export function stepGame(game: Game, dt: number): void {
    game.world.time += dt;
    for (const system of SYSTEMS) system(game, dt);
}

/** Every inventory, empty, for a new game at map level 1. */
function createInventories(): InventoriesState {
    const level = 1;
    const inventories = new Map<InventoryId, Inventory>([
        [PLAYER_INVENTORY, createInventory(BALANCE.player.carryCapacity)],
        [STORAGE_INVENTORY, createStorageInventory(level)],
        [SAWMILL_LOGS, createSawmillLogsInventory()],
        [SAWMILL_PLANKS, createSawmillPlanksInventory()],
    ]);
    for (const booth of BOOTH_IDS)
        inventories.set(boothInventoryId(booth), createBoothInventory(level));
    for (const worker of WORKER_IDS) {
        inventories.set(workerInventoryId(worker), createInventory(workerCapacity(worker, 1)));
    }
    for (const building of CONSTRUCTION_IDS) {
        inventories.set(siteInventoryId(building), createSiteInventory(building));
    }
    return recordFrom([...inventories.keys()], (id) => inventories.get(id) ?? createInventory(0));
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
        sawmill: createSawmillState(),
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
        sawmill: createSawmillWorld(),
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
    addBuiltSawmillObstacle(game);
    addWoodPileObstacle(game);
    restoreWorkers(game);
    return game;
}
