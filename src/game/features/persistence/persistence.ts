import { BOOTHS, type BoothId } from "@/game/content/buildings";
import { CASH_PILES } from "@/game/content/cashPiles";
import { PURCHASES } from "@/game/content/purchases";
import { RESOURCES } from "@/game/content/resources";
import { TUTORIAL_STEPS, type TutorialStepId } from "@/game/content/tutorial";
import { WORKERS, type WorkerId } from "@/game/content/workers";
import { isKeyOf, keysOf, recordFrom } from "@/game/core/records";
import type {
    CashPiles,
    GameState,
    InventoriesState,
    Inventory,
    PurchasesState,
    ResourceCounts,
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
        staff: { hired: [...state.staff.hired] },
        tutorial: { step: state.tutorial.step },
        progression: { levelComplete: state.progression.levelComplete },
    };
}

function wholeNumber(value: number, max = Number.MAX_SAFE_INTEGER): number {
    return Math.min(Math.max(Math.floor(value), 0), max);
}

function restoreInventory(fresh: Inventory, saved: Record<string, number> | undefined): Inventory {
    if (!saved) return fresh;
    const items: { -readonly [K in keyof ResourceCounts]: number } = {};
    let free = fresh.capacity;
    for (const [resource, count] of Object.entries(saved)) {
        if (!isKeyOf(RESOURCES, resource)) continue;
        const kept = wholeNumber(count, free);
        items[resource] = kept;
        free -= kept;
    }
    return { capacity: fresh.capacity, items };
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

/** Uncollected money is kept in full (it never expires); unknown piles are dropped. */
function restoreCash(saved: Record<string, number>): CashPiles {
    const cash: { -readonly [K in keyof CashPiles]: number } = {};
    for (const [pile, amount] of Object.entries(saved)) {
        if (!isKeyOf(CASH_PILES, pile)) continue;
        const kept = wholeNumber(amount);
        if (kept > 0) cash[pile] = kept;
    }
    return cash;
}

function isTutorialStep(step: string): step is TutorialStepId {
    return TUTORIAL_STEPS.some((known) => known === step);
}

/**
 * Builds a consistent state from a validated save, on top of a fresh new-game state.
 * Unknown ids are dropped, numbers clamped to content limits (capacities and costs come from
 * content, never from the save), and completed purchases always have their effect applied.
 */
export function restoreState(save: CurrentSave, fresh: GameState): GameState {
    const inventories: InventoriesState = recordFrom(keysOf(fresh.inventories), (id) =>
        restoreInventory(fresh.inventories[id], save.inventories[id]),
    );

    const paid = restorePaid(save.purchases.paid);
    const isComplete = (purchase: keyof typeof PURCHASES) =>
        (paid[purchase] ?? 0) >= PURCHASES[purchase].cost;

    const built = new Set<BoothId>(fresh.marketplace.built);
    for (const booth of save.marketplace.built) if (isKeyOf(BOOTHS, booth)) built.add(booth);
    const hired = new Set<WorkerId>();
    for (const worker of save.staff.hired) if (isKeyOf(WORKERS, worker)) hired.add(worker);
    for (const purchase of keysOf(PURCHASES)) {
        if (!isComplete(purchase)) continue;
        const effect = PURCHASES[purchase].effect;
        if (effect.kind === "build") built.add(effect.booth);
        else hired.add(effect.worker);
    }

    return {
        economy: {
            money: wholeNumber(save.economy.money),
            totalEarned: wholeNumber(save.economy.totalEarned),
            cash: restoreCash(save.economy.cash),
        },
        inventories,
        purchases: { paid },
        marketplace: { built: [...built] },
        staff: { hired: [...hired] },
        tutorial: {
            step: isTutorialStep(save.tutorial.step) ? save.tutorial.step : fresh.tutorial.step,
        },
        progression: { levelComplete: save.progression.levelComplete },
    };
}
