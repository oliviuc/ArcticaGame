import { createCup } from "@/game/features/freight/cup";
import { PORTS, FREIGHT } from "@/game/content/freight";
import {
    CONSTRUCTION_IDS,
    isMarketLevel,
    PRODUCTION_IDS,
    type ConstructionId,
    type MarketLevel,
} from "@/game/content/buildings";
import { BALANCE } from "@/game/content/balance";
import { CASH_PILES, type CashPileId } from "@/game/content/cashPiles";
import { isMapLevel, type MapLevel } from "@/game/content/mapLevels";
import { PURCHASE_IDS, PURCHASES } from "@/game/content/purchases";
import { RESOURCE_IDS, RESOURCES } from "@/game/content/resources";
import { TUTORIAL_STEPS, type TutorialStepId } from "@/game/content/tutorial";
import { WORKERS, type WorkerId } from "@/game/content/workers";
import { isKeyOf, keysOf, recordFrom } from "@/game/core/records";
import { hopperInventoryId, siteInventoryId } from "@/game/features/inventory";
import { createMarketInventory, MARKET_INVENTORY } from "@/game/features/marketplace";
import { createPlayerInventory, PLAYER_INVENTORY } from "@/game/features/player";
import { createHopperInventory } from "@/game/features/production";
import { createStorageInventory, STORAGE_INVENTORY } from "@/game/features/storage";
import type {
    CashPiles,
    GameState,
    InventoriesState,
    Inventory,
    InventoryId,
    PurchasesState,
    ResourceCounts,
} from "@/game/state/gameState";
import { SAVE_VERSION, type CurrentSave } from "./saveFormat";

/** A loaded batch owns ingredients that have already left the inventory. */
export function createSave(state: GameState): CurrentSave {
    const { seed, rounds, last, best, seconds, goals } = state.cup;
    const inventories: Record<string, Record<string, number>> = {};
    for (const id of keysOf(state.inventories))
        inventories[id] = { ...state.inventories[id].items };
    return {
        version: SAVE_VERSION,
        batches: { ...state.batches },
        cup: { seed, rounds, last, best, seconds, counts: goals.map((g) => g.done) },
        freight: { ...state.freight, visited: [...state.freight.visited] },
        economy: {
            money: state.economy.money,
            totalEarned: state.economy.totalEarned,
            cash: { ...state.economy.cash },
        },
        inventories,
        purchases: { paid: { ...state.purchases.paid } },
        marketplace: { level: state.marketplace.level },
        staff: { hired: [...state.staff.hired] },
        tutorial: { step: state.tutorial.step },
        progression: { levelComplete: state.progression.levelComplete },
        terrain: { level: state.terrain.level },
    };
}

function wholeNumber(value: number, max = Number.MAX_SAFE_INTEGER): number {
    return Math.min(Math.max(Math.floor(value), 0), max);
}

/** The saved counts, kept within the fresh inventory's capacity and per-resource limits. */
function restoreInventory(fresh: Inventory, saved: Record<string, number> | undefined): Inventory {
    if (!saved) return fresh;
    const items: { -readonly [K in keyof ResourceCounts]: number } = {};
    let free = fresh.capacity;
    for (const [resource, count] of Object.entries(saved)) {
        if (!isKeyOf(RESOURCES, resource)) continue;
        const limit = fresh.limits ? (fresh.limits[resource] ?? 0) : free;
        const kept = wholeNumber(count, Math.min(free, limit));
        items[resource] = kept;
        free -= kept;
    }
    return { ...fresh, items };
}

function restorePaid(saved: Record<string, number>): PurchasesState["paid"] {
    const paid: { -readonly [K in keyof PurchasesState["paid"]]: number } = {};
    for (const [purchase, amount] of Object.entries(saved)) {
        if (!isKeyOf(PURCHASES, purchase)) continue;
        const kept = wholeNumber(amount, PURCHASES[purchase].cost);
        if (kept > 0) paid[purchase] = kept;
    }
    return paid;
}

/** Piles that no longer exist, and the pile now holding their money. */
const RETIRED_CASH_PILES: Readonly<Record<string, CashPileId>> = {
    // Each booth used to have its own pile; the one market now shares a single pile.
    booth_1: "market",
    booth_2: "market",
    booth_3: "market",
};

/**
 * Uncollected money is kept in full (it never expires): a retired pile's money moves to the pile
 * that replaced it, and unknown piles are dropped.
 */
function restoreCash(saved: Record<string, number>): CashPiles {
    const cash: { -readonly [K in keyof CashPiles]: number } = {};
    for (const [id, amount] of Object.entries(saved)) {
        const pile = isKeyOf(CASH_PILES, id) ? id : RETIRED_CASH_PILES[id];
        if (!pile) continue;
        const kept = (cash[pile] ?? 0) + wholeNumber(amount);
        if (kept > 0) cash[pile] = kept;
    }
    return cash;
}

function isTutorialStep(step: string): step is TutorialStepId {
    return TUTORIAL_STEPS.some((known) => known === step);
}

/** Steps the tutorial no longer has, and where a save at one of them carries on. */
const RETIRED_TUTORIAL_STEPS: Readonly<Record<string, TutorialStepId>> = {
    // The tutorial used to go on to the first salesperson; it now ends at the first fisherman.
    hire_salesperson: "done",
    // It used to go on to the grill and the cannery; it now ends once the lumber yard stands.
    build_grill: "finished",
    hunt_meat: "finished",
    cook_meat: "finished",
    build_cannery: "finished",
    complete: "finished",
};

function restoreTutorialStep(step: string, fresh: TutorialStepId): TutorialStepId {
    if (isTutorialStep(step)) return step;
    return RETIRED_TUTORIAL_STEPS[step] ?? fresh;
}

/**
 * Builds a consistent state from a validated save, on top of a fresh new-game state.
 * Unknown ids are dropped, numbers clamped to content limits (capacities and costs come from
 * content, never from the save), and completed purchases always have their effect applied.
 */
export function restoreState(save: CurrentSave, fresh: GameState): GameState {
    const paid = restorePaid(save.purchases.paid);
    // The materials on each construction's plot decide, with the money, whether it is complete.
    const sites = new Map<InventoryId, Inventory>();
    for (const building of CONSTRUCTION_IDS) {
        const id = siteInventoryId(building);
        sites.set(id, restoreInventory(fresh.inventories[id], save.inventories[id]));
    }
    const isComplete = (purchase: keyof typeof PURCHASES) => {
        const { cost, materials, effect } = PURCHASES[purchase];
        if ((paid[purchase] ?? 0) < cost) return false;
        if (!materials || effect.kind !== "construct") return true;
        const site = sites.get(siteInventoryId(effect.building));
        return (site?.items[materials.resource] ?? 0) >= materials.amount;
    };

    // An unknown market level is ignored; the market purchases bought set it anyway.
    let marketLevel: MarketLevel = isMarketLevel(save.marketplace.level)
        ? save.marketplace.level
        : fresh.marketplace.level;
    const hired = new Set<WorkerId>();
    for (const worker of save.staff.hired) if (isKeyOf(WORKERS, worker)) hired.add(worker);
    // An unknown map level is ignored; the house upgrades bought set the level anyway.
    let mapLevel: MapLevel = isMapLevel(save.terrain.level) ? save.terrain.level : 1;
    const built: ConstructionId[] = [];
    let carryPerGood: number = BALANCE.player.carryPerGood;
    for (const purchase of PURCHASE_IDS) {
        if (!isComplete(purchase)) continue;
        const effect = PURCHASES[purchase].effect;
        switch (effect.kind) {
            case "upgradeMarket":
                if (effect.level > marketLevel) marketLevel = effect.level;
                break;
            case "hire":
                hired.add(effect.worker);
                break;
            case "expand":
                if (effect.level > mapLevel) mapLevel = effect.level;
                break;
            case "construct":
                built.push(effect.building);
                break;
            case "carry":
                carryPerGood = Math.max(carryPerGood, effect.perGood);
                break;
        }
    }
    // The storage keeps more goods as buildings stand (logs with the lumber yard, steaks with
    // the grill, cans with the cannery), the market sells those and what the map level trades,
    // more at each of its levels, and a building's hopper takes its input once it stands: all
    // are sized before restoring what they hold.
    const sized = new Map<InventoryId, Inventory>();
    const storage = createStorageInventory(built);
    const stored = RESOURCE_IDS.filter((resource) => (storage.limits?.[resource] ?? 0) > 0);
    sized.set(STORAGE_INVENTORY, storage);
    // The player's bag is as big as the best backpack bought.
    sized.set(PLAYER_INVENTORY, createPlayerInventory(carryPerGood));
    sized.set(MARKET_INVENTORY, createMarketInventory(mapLevel, marketLevel, stored));
    for (const building of PRODUCTION_IDS) {
        const hopper = createHopperInventory(building, built.includes(building));
        sized.set(hopperInventoryId(building), hopper);
    }
    const inventories: InventoriesState = recordFrom(keysOf(fresh.inventories), (id) => {
        const site = sites.get(id);
        if (site) return site;
        return restoreInventory(sized.get(id) ?? fresh.inventories[id], save.inventories[id]);
    });

    const f = save.freight;
    const visited = [
        ...new Set(f.visited.slice(0, PORTS.length).filter((n) => Number.isInteger(n) && PORTS[n])),
    ];
    const seconds = wholeNumber(f.seconds, FREIGHT.expressSeconds);
    const streak = seconds ? wholeNumber(f.streak) : 0;
    return {
        batches: recordFrom(PRODUCTION_IDS, (id) =>
            built.includes(id) ? (save.batches?.[id] ?? "idle") : "idle",
        ),
        cup:
            save.cup && mapLevel === 2 && inventories.storage.limits?.can && f.tours > 0
                ? createCup(save.cup.seed, save.cup)
                : createCup(save.cup?.seed ?? f.seed),
        freight:
            mapLevel === 2 || hired.has("fisherman_1")
                ? {
                      seed: f.seed >>> 0,
                      visited,
                      seconds,
                      streak,
                      best: Math.max(streak, wholeNumber(f.best)),
                      tours: wholeNumber(f.tours),
                  }
                : fresh.freight,
        economy: {
            money: wholeNumber(save.economy.money),
            totalEarned: wholeNumber(save.economy.totalEarned),
            cash: restoreCash(save.economy.cash),
        },
        inventories,
        purchases: { paid },
        marketplace: { level: marketLevel },
        staff: { hired: [...hired] },
        tutorial: {
            step: restoreTutorialStep(save.tutorial.step, fresh.tutorial.step),
        },
        progression: { levelComplete: save.progression.levelComplete },
        terrain: { level: mapLevel },
    };
}
