import { BOOTH_IDS, BOOTHS, CONSTRUCTION_IDS, type BoothId } from "@/game/content/buildings";
import { CASH_PILES, type CashPileId } from "@/game/content/cashPiles";
import { isMapLevel, type MapLevel } from "@/game/content/mapLevels";
import { PURCHASE_IDS, PURCHASES } from "@/game/content/purchases";
import { RESOURCES } from "@/game/content/resources";
import { TUTORIAL_STEPS, type TutorialStepId } from "@/game/content/tutorial";
import { maxWorkerLevel, workerCapacity, WORKERS, type WorkerId } from "@/game/content/workers";
import { isKeyOf, keysOf, recordFrom } from "@/game/core/records";
import { boothInventoryId, siteInventoryId, workerInventoryId } from "@/game/features/inventory";
import { createBoothInventory } from "@/game/features/marketplace";
import { createStorageInventory, STORAGE_INVENTORY } from "@/game/features/storage";
import type {
    CashPiles,
    GameState,
    InventoriesState,
    Inventory,
    InventoryId,
    PurchasesState,
    ResourceCounts,
    StaffState,
} from "@/game/state/gameState";
import { SAVE_VERSION, type CurrentSave } from "./saveFormat";

/** Snapshot of the persistent game state. Transient world data is not saved. */
export function createSave(state: GameState): CurrentSave {
    const inventories: Record<string, Record<string, number>> = {};
    for (const id of keysOf(state.inventories))
        inventories[id] = { ...state.inventories[id].items };
    return {
        version: SAVE_VERSION,
        economy: {
            money: state.economy.money,
            totalEarned: state.economy.totalEarned,
            cash: { ...state.economy.cash },
        },
        inventories,
        purchases: { paid: { ...state.purchases.paid } },
        marketplace: { built: [...state.marketplace.built] },
        staff: { hired: [...state.staff.hired], levels: { ...state.staff.levels } },
        tutorial: { step: state.tutorial.step },
        progression: { levelComplete: state.progression.levelComplete },
        terrain: { level: state.terrain.level },
        sawmill: { built: state.sawmill.built },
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

    const built = new Set<BoothId>(fresh.marketplace.built);
    for (const booth of save.marketplace.built) if (isKeyOf(BOOTHS, booth)) built.add(booth);
    const hired = new Set<WorkerId>();
    for (const worker of save.staff.hired) if (isKeyOf(WORKERS, worker)) hired.add(worker);
    const levels = new Map<WorkerId, number>();
    const raiseLevel = (worker: WorkerId, level: number) => {
        const kept = Math.min(wholeNumber(level), maxWorkerLevel(worker));
        if (kept > (levels.get(worker) ?? 1)) levels.set(worker, kept);
    };
    for (const [worker, level] of Object.entries(save.staff.levels)) {
        if (isKeyOf(WORKERS, worker)) raiseLevel(worker, level);
    }
    // An unknown map level is ignored; the house upgrades bought set the level anyway.
    let mapLevel: MapLevel = isMapLevel(save.terrain.level) ? save.terrain.level : 1;
    let sawmillBuilt = save.sawmill.built;
    for (const purchase of PURCHASE_IDS) {
        if (!isComplete(purchase)) continue;
        const effect = PURCHASES[purchase].effect;
        switch (effect.kind) {
            case "build":
                built.add(effect.booth);
                break;
            case "hire":
                hired.add(effect.worker);
                break;
            case "upgrade":
                raiseLevel(effect.worker, effect.level);
                break;
            case "expand":
                if (effect.level > mapLevel) mapLevel = effect.level;
                break;
            case "construct":
                sawmillBuilt = true;
                break;
        }
    }
    // Only hired workers keep a level. Upgraded ones carry more, and the storage and the
    // counters keep more goods on a bigger map, so they are all sized before restoring what
    // they hold.
    const staffLevels: { -readonly [W in keyof StaffState["levels"]]: number } = {};
    const sized = new Map<InventoryId, Inventory>();
    for (const [worker, level] of levels) {
        if (!hired.has(worker)) continue;
        staffLevels[worker] = level;
        const id = workerInventoryId(worker);
        sized.set(id, { ...fresh.inventories[id], capacity: workerCapacity(worker, level) });
    }
    sized.set(STORAGE_INVENTORY, createStorageInventory(mapLevel));
    for (const booth of BOOTH_IDS)
        sized.set(boothInventoryId(booth), createBoothInventory(mapLevel));
    const inventories: InventoriesState = recordFrom(keysOf(fresh.inventories), (id) => {
        const site = sites.get(id);
        if (site) return site;
        return restoreInventory(sized.get(id) ?? fresh.inventories[id], save.inventories[id]);
    });

    return {
        economy: {
            money: wholeNumber(save.economy.money),
            totalEarned: wholeNumber(save.economy.totalEarned),
            cash: restoreCash(save.economy.cash),
        },
        inventories,
        purchases: { paid },
        marketplace: { built: [...built] },
        staff: { hired: [...hired], levels: staffLevels },
        tutorial: {
            step: restoreTutorialStep(save.tutorial.step, fresh.tutorial.step),
        },
        progression: { levelComplete: save.progression.levelComplete },
        terrain: { level: mapLevel },
        sawmill: { built: sawmillBuilt },
    };
}
