import { createCup, cupSystem } from "@/game/features/freight/cup";
import { createFreightState, freightSystem } from "@/game/features/freight";
import { createSkillChainWorld } from "@/game/features/skillChain";
import { createGroundLootWorld, groundLootSystem } from "@/game/features/groundLoot";
import { createStore } from "zustand/vanilla";
import { CONSTRUCTION_IDS, PRODUCTION_IDS } from "@/game/content/buildings";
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
import { createHuntingWorld, huntingSystem } from "@/game/features/hunting";
import {
    createInventory,
    hopperInventoryId,
    siteInventoryId,
    workerInventoryId,
} from "@/game/features/inventory";
import {
    createMarketInventory,
    createMarketplaceState,
    createMarketplaceWorld,
    MARKET_INVENTORY,
    marketplaceSystem,
    placeMarket,
} from "@/game/features/marketplace";
import { createMiningWorld, miningSystem } from "@/game/features/mining";
import { restoreState, type CurrentSave } from "@/game/features/persistence";
import {
    createPlayerInventory,
    createPlayerWorld,
    PLAYER_INVENTORY,
    playerMovementSystem,
} from "@/game/features/player";
import {
    addProductionObstacles,
    createHopperInventory,
    createProductionWorld,
    productionSystem,
} from "@/game/features/production";
import { createProgressionState, progressionSystem } from "@/game/features/progression";
import {
    createPurchasesState,
    createPurchasesWorld,
    createSiteInventory,
    purchasesSystem,
} from "@/game/features/purchases";
import {
    createStaffState,
    createStaffWorld,
    restoreWorkers,
    staffSystem,
} from "@/game/features/staff";
import {
    addWoodYardObstacle,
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
 * player's interactions (collected cash is spendable on a pad in the same step), then
 * employees react, the grill and the cannery work (with whoever is at them now), customers
 * buy, stumps grow back, then progress is checked.
 */
export const SYSTEMS: readonly GameSystem[] = [
    playerMovementSystem,
    playerGatheringSystem,
    playerChoppingSystem,
    miningSystem,
    huntingSystem,
    groundLootSystem,
    storageSystem,
    marketplaceSystem,
    cashCollectionSystem,
    purchasesSystem,
    staffSystem,
    productionSystem,
    customersSystem,
    forestSystem,
    tutorialSystem,
    progressionSystem,
    freightSystem,
    cupSystem,
];

export function stepGame(game: Game, dt: number): void {
    game.world.time += dt;
    for (const system of SYSTEMS) system(game, dt);
}

/** Every inventory, empty, for a new game at map level 1. */
function createInventories(): InventoriesState {
    const level = 1;
    const inventories = new Map<InventoryId, Inventory>([
        [PLAYER_INVENTORY, createPlayerInventory()],
        [STORAGE_INVENTORY, createStorageInventory()],
        [MARKET_INVENTORY, createMarketInventory(level, createMarketplaceState().level)],
    ]);
    for (const building of PRODUCTION_IDS) {
        inventories.set(hopperInventoryId(building), createHopperInventory(building, false));
    }
    for (const worker of WORKER_IDS) {
        inventories.set(workerInventoryId(worker), createInventory(workerCapacity(worker)));
    }
    for (const building of CONSTRUCTION_IDS) {
        inventories.set(siteInventoryId(building), createSiteInventory(building));
    }
    return recordFrom([...inventories.keys()], (id) => inventories.get(id) ?? createInventory(0));
}

/** State for a brand-new game: no money, the market at its first level, nobody hired. */
export function createNewGameState(seed = 1): GameState {
    return {
        batches: { grill: "idle", cannery: "idle" },
        freight: createFreightState(seed),
        cup: createCup(seed),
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

function createWorld(atDocks: boolean): GameWorld {
    return {
        time: 0,
        flightTime: 0,
        cupTime: 0,
        skillChain: createSkillChainWorld(),
        groundLoot: createGroundLootWorld(),
        terrain: createTerrainWorld(),
        player: createPlayerWorld(atDocks),
        economy: createEconomyWorld(),
        gathering: createGatheringWorld(),
        storage: createStorageWorld(),
        marketplace: createMarketplaceWorld(),
        staff: createStaffWorld(),
        customers: createCustomersWorld(),
        purchases: createPurchasesWorld(),
        hunting: createHuntingWorld(),
        mining: createMiningWorld(),
        production: createProductionWorld(),
    };
}

export interface CreateGameOptions {
    readonly seed?: number;
    /** A validated save (see persistence.parseSave). Omit for a new game. */
    readonly save?: CurrentSave;
}

export function createGame(options: CreateGameOptions = {}): Game {
    const fresh = createNewGameState(options.seed);
    const state = options.save ? restoreState(options.save, fresh) : fresh;
    const game: Game = {
        store: createStore<GameState>()(() => state),
        world: createWorld(state.tutorial.step === "catch_fish"),
        events: createEventBus<GameEvents>(),
        rng: createRng(options.seed ?? 1),
    };
    placeMarket(game);
    addWoodYardObstacle(game);
    addProductionObstacles(game);
    restoreWorkers(game);
    return game;
}
