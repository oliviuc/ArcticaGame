import { BALANCE } from "@/game/content/balance";
import {
    marketBackCorner,
    marketLaneEntrance,
    STORAGE_SECTION_IDS,
} from "@/game/content/buildings";
import { RESOURCE_IDS, type ResourceId } from "@/game/content/resources";
import { WORKER_TYPES, type SellerWorkerDef } from "@/game/content/workers";
import { MAP } from "@/game/content/map";
import { getMapLevelDef, type MapLevel } from "@/game/content/mapLevels";
import type { Point } from "@/game/core/math/vec2";
import { followRoute, NO_ROUTE, setRoute } from "@/game/core/movement/mover";
import { recordFrom } from "@/game/core/records";
import { isBoothServing } from "@/game/features/customers";
import {
    acceptsResource,
    getCount,
    getFreeSpaceFor,
    getLimit,
    getTotal,
    stepTransferAnyStream,
    stepTransferStream,
    workerInventoryId,
} from "@/game/features/inventory";
import { getBoothPoints, MARKET_INVENTORY, setSellerPresent } from "@/game/features/marketplace";
import {
    getStorageSectionGoods,
    STORAGE_INVENTORY,
    storageSectionOf,
} from "@/game/features/storage";
import { getMapLevel } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { GameState, InventoryId } from "@/game/state/gameState";
import type {
    SellerEntity,
    SellerPhase,
    StorageSection,
    WorkerEntity,
} from "@/game/state/gameWorld";
import { sendToStorage, startAtStorage, startPhase } from "./workerRoutines";

type SectionRoutes = Readonly<Record<StorageSection, readonly Point[]>>;

/**
 * Each part of the storage's way out to the market hall's back corner (storage-to-market order):
 * round the level's village square, if it has one (the cannery's can pallet, just north of the
 * fish basket, goes the basket's way); the grill's steak table comes down east of the house.
 */
function sectionWays(level: MapLevel): SectionRoutes {
    const { plaza } = getMapLevelDef(level);
    const basket = plaza ? [plaza.passBasket] : [];
    return {
        shelter: basket,
        yard: plaza ? plaza.passNorth : [],
        grill: MAP.grill.marketWay,
        cannery: basket,
    };
}

/**
 * The ways between each part of the storage and the market hall's lane: its way out, then round
 * the back of the hall's west end and in at the lane's open end (the hall is solid between).
 * `toMarket` gives the way there, else the way back.
 */
function marketRoutes(level: MapLevel, toMarket: boolean): SectionRoutes {
    const ways = sectionWays(level);
    const hall = [marketBackCorner(level), marketLaneEntrance(level)];
    return recordFrom(STORAGE_SECTION_IDS, (section) => {
        const route = [...ways[section], ...hall];
        return toMarket ? route : route.reverse();
    });
}
const TO_MARKET: { readonly [L in MapLevel]: SectionRoutes } = {
    1: marketRoutes(1, true),
    2: marketRoutes(2, true),
};
const FROM_MARKET: { readonly [L in MapLevel]: SectionRoutes } = {
    1: marketRoutes(1, false),
    2: marketRoutes(2, false),
};

/**
 * The ways from one part of the storage to another: straight between those west of the house,
 * round by the ways out to the market to or from the grill's steak table, east of it.
 */
function switchRoutes(level: MapLevel): Readonly<Record<StorageSection, SectionRoutes>> {
    const ways = sectionWays(level);
    return recordFrom(STORAGE_SECTION_IDS, (from) =>
        recordFrom(STORAGE_SECTION_IDS, (to) =>
            from !== to && (from === "grill" || to === "grill")
                ? [...ways[from], ...[...ways[to]].reverse()]
                : [],
        ),
    );
}
const BETWEEN_SECTIONS = { 1: switchRoutes(1), 2: switchRoutes(2) } as const;

/**
 * A new salesperson's way from the house door: `fromDoor` (out in front of the house), then
 * round the back of the market hall and in at its lane.
 */
export function sellerArrivalRoute(level: MapLevel, fromDoor: readonly Point[]): Point[] {
    return [...fromDoor, marketBackCorner(level), marketLaneEntrance(level)];
}

/** Phases out on a run to the storage and back, when the counter is left to the others. */
const AWAY_PHASES: readonly SellerPhase[] = [
    "walkingToStorage",
    "collecting",
    "waitingAtStorage",
    "walkingToBooth",
];

/** Heads back to the counter: in at the hall's lane, round the square from the storage. */
export function sendToBooth(game: Game, entity: SellerEntity, def: SellerWorkerDef): void {
    const level = getMapLevel(game.store.getState());
    const { operator } = getBoothPoints(level, def.booth);
    const inLane = entity.phase === "selling" || entity.phase === "restocking";
    entity.phase = "walkingToBooth";
    setRoute(entity, inLane ? NO_ROUTE : TO_MARKET[level][entity.section], operator.x, operator.z);
}

/** Whether the salesperson carries anything the market's storage has room for. */
function canUnload(state: GameState, carrier: InventoryId): boolean {
    for (const resource of RESOURCE_IDS) {
        if (
            getCount(state, carrier, resource) > 0 &&
            getFreeSpaceFor(state, MARKET_INVENTORY, resource) > 0
        )
            return true;
    }
    return false;
}

/** Some good the market sells has run down to `threshold` and the storage has more of it. */
function isRunningLow(state: GameState, threshold: number): boolean {
    for (const resource of RESOURCE_IDS) {
        if (!acceptsResource(state, MARKET_INVENTORY, resource)) continue;
        if (getCount(state, MARKET_INVENTORY, resource) > threshold) continue;
        if (getCount(state, STORAGE_INVENTORY, resource) > 0) return true;
    }
    return false;
}

/**
 * The market has room for a whole bag of a good the storage holds at least `minimum` of, worth a
 * run while someone else keeps selling.
 */
function hasRoomForLoad(state: GameState, load: number, minimum: number): boolean {
    for (const resource of RESOURCE_IDS) {
        if (getFreeSpaceFor(state, MARKET_INVENTORY, resource) < load) continue;
        if (getCount(state, STORAGE_INVENTORY, resource) >= minimum) return true;
    }
    return false;
}

/**
 * The good to take from storage next: of those the storage has (among `among`), the one the
 * market is shortest of beyond what the salesperson already carries, as a share of what it keeps
 * of that good (it keeps more fish than wood); null when none is wanted.
 */
function goodToFetch(
    state: GameState,
    carrier: InventoryId,
    among: readonly ResourceId[] = RESOURCE_IDS,
): ResourceId | null {
    let best: ResourceId | null = null;
    let bestShort = 0;
    for (const resource of among) {
        if (getCount(state, STORAGE_INVENTORY, resource) === 0) continue;
        const limit = getLimit(state, MARKET_INVENTORY, resource);
        if (limit === 0) continue;
        const missing =
            getFreeSpaceFor(state, MARKET_INVENTORY, resource) - getCount(state, carrier, resource);
        const short = missing / limit;
        if (short > bestShort) {
            best = resource;
            bestShort = short;
        }
    }
    return best;
}

/** The market's storage is empty and the central storage has none of what it sells. */
export function isSellerOutOfStock(state: GameState): boolean {
    if (getTotal(state, MARKET_INVENTORY) > 0) return false;
    for (const resource of RESOURCE_IDS) {
        if (
            acceptsResource(state, MARKET_INVENTORY, resource) &&
            getCount(state, STORAGE_INVENTORY, resource)
        )
            return false;
    }
    return true;
}

/** How the other salespeople are doing: is one out on a run, is one behind a counter. */
function colleagues(game: Game, self: SellerEntity): { away: boolean; selling: boolean } {
    let away = false;
    let selling = false;
    const { workers } = game.world.staff;
    for (let i = 0; i < workers.length; i++) {
        const other: WorkerEntity | undefined = workers[i];
        if (!other || other === self || other.kind !== "seller") continue;
        if (AWAY_PHASES.includes(other.phase)) away = true;
        else selling = true;
    }
    return { away, selling };
}

/**
 * Whether to leave the counter for the storage, once no sale is running: never while a colleague
 * is already out fetching (someone stays to sell). Otherwise when a good runs low, or, with a
 * colleague left selling, to top the market's shelves up with a whole bag.
 */
function shouldFetch(game: Game, entity: SellerEntity, def: SellerWorkerDef): boolean {
    if (isBoothServing(game, def.booth)) return false;
    const state = game.store.getState();
    const type = WORKER_TYPES[def.type];
    const { away, selling } = colleagues(game, entity);
    if (away) return false;
    if (isRunningLow(state, type.restockThreshold)) return true;
    return selling && hasRoomForLoad(state, type.capacity, type.topUpMinimum);
}

/**
 * Heads for the part of the storage where the good the market needs most lies: the fish basket
 * for fish, the log crib for logs.
 */
function sendToFetch(
    game: Game,
    entity: SellerEntity,
    def: SellerWorkerDef,
    good: ResourceId | null,
): void {
    // From the counter they go out of the hall's lane and round the village square; between
    // parts of the storage, straight, or round the house to or from the grill.
    const fromBooth = entity.phase === "selling";
    const from = entity.section;
    entity.section = good ? storageSectionOf(good) : "shelter";
    sendToStorage(entity, def, entity.section);
    const level = getMapLevel(game.store.getState());
    const route = fromBooth
        ? FROM_MARKET[level][entity.section]
        : BETWEEN_SECTIONS[level][from][entity.section];
    setRoute(entity, route, entity.targetX, entity.targetZ);
}

/**
 * Salesperson cycle: sell at the counter until it is time to fetch more (`shouldFetch`), finish
 * the current customer, fetch goods from storage (what the market is shortest of first, from the
 * fish basket or the log crib, wherever it lies; then whatever else lies there), put them on the
 * market's shelves from behind the counter, repeat. If storage is empty they keep selling what's
 * left and wait at the counter (or at storage when both are empty, moving to the other part of it
 * when what the market needs turns up there).
 */
export function stepSeller(
    game: Game,
    entity: SellerEntity,
    def: SellerWorkerDef,
    dt: number,
): void {
    const type = WORKER_TYPES[def.type];
    const inventory = workerInventoryId(entity.id);
    const state = game.store.getState();
    const carried = getTotal(state, inventory);
    const interval = BALANCE.transfers.interval;

    switch (entity.phase) {
        case "walkingToBooth": {
            if (followRoute(entity, type.walkSpeed, dt)) {
                startPhase(entity, carried > 0 ? "restocking" : "selling");
                entity.heading = 0; // face the customers (+z)
            }
            break;
        }
        case "restocking": {
            const result = stepTransferAnyStream(
                game,
                entity.timer,
                dt,
                interval,
                inventory,
                MARKET_INVENTORY,
            );
            entity.timer = result.timer;
            if (result.blocked || carried - result.moved <= 0) startPhase(entity, "selling");
            break;
        }
        case "selling": {
            if (canUnload(state, inventory)) {
                startPhase(entity, "restocking");
            } else if (shouldFetch(game, entity, def)) {
                sendToFetch(game, entity, def, goodToFetch(state, inventory));
            }
            break;
        }
        case "walkingToStorage": {
            if (followRoute(entity, type.walkSpeed, dt)) {
                startAtStorage(entity, "collecting", entity.section);
            }
            break;
        }
        case "collecting":
        case "waitingAtStorage": {
            const here = getStorageSectionGoods(entity.section);
            const good = carried < type.capacity ? goodToFetch(state, inventory, here) : null;
            if (!good) {
                // Nothing (more) to fetch here: deliver what we have, go where the market's
                // goods are now, or wait here if its shelves are empty too.
                const elsewhere = goodToFetch(state, inventory);
                if (carried > 0 || getTotal(state, MARKET_INVENTORY) > 0)
                    sendToBooth(game, entity, def);
                else if (elsewhere) sendToFetch(game, entity, def, elsewhere);
                else entity.phase = "waitingAtStorage";
            } else {
                entity.phase = "collecting";
                const result = stepTransferStream(
                    game,
                    entity.timer,
                    dt,
                    interval,
                    STORAGE_INVENTORY,
                    inventory,
                    good,
                );
                entity.timer = result.timer;
            }
            break;
        }
    }
    setSellerPresent(game, def.booth, entity.phase === "selling" || entity.phase === "restocking");
}
