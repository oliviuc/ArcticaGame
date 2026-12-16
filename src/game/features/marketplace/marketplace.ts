import { BALANCE } from "@/game/content/balance";
import {
    BOOTH_IDS,
    BOOTHS,
    boothPosition,
    marketHallBox,
    MARKET_LEVELS,
    marketStockLimits,
    type BoothId,
    type MarketLevel,
} from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import type { MapLevel } from "@/game/content/mapLevels";
import { RESOURCE_IDS, type ResourceId } from "@/game/content/resources";
import type { Point } from "@/game/core/math/vec2";
import { recordFrom } from "@/game/core/records";
import { fail, OK, type Result } from "@/game/core/result";
import {
    createLimitedInventory,
    getLimit,
    setLimits,
    stepTransferAnyStream,
    type CapacityFailure,
} from "@/game/features/inventory";
import { isPlayerWithin, markPlayerBusy, PLAYER_INVENTORY } from "@/game/features/player";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import { addObstacle, boxAround, getMapLevel, removeObstacle } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { GameState, Inventory, InventoryId, MarketplaceState } from "@/game/state/gameState";
import type { BoothRuntime, MarketplaceWorld } from "@/game/state/gameWorld";

/**
 * The market's storage: the shelves behind its counters. Every counter sells from it, and the
 * player and salespeople restock it from behind the counters.
 */
export const MARKET_INVENTORY: InventoryId = "market";

/**
 * An empty market storage for a game at `level` with the market at `market`, selling what the
 * storage keeps (`stored`) as well as what the map level trades.
 */
export function createMarketInventory(
    level: MapLevel,
    market: MarketLevel,
    stored: readonly ResourceId[] = [],
): Inventory {
    return createLimitedInventory(marketStockLimits(level, market, stored));
}

/** The goods the storage keeps (steaks and cans once their buildings stand). */
function storedGoods(state: GameState): ResourceId[] {
    return RESOURCE_IDS.filter((resource) => getLimit(state, STORAGE_INVENTORY, resource) > 0);
}

/**
 * Sizes the market's storage for the current map level and market level: called when the map
 * grows (it also keeps the new level's goods), when the market goes up a level and when a
 * building opens a new good in the storage (the grill's steaks, the cannery's cans).
 */
export function stockMarketGoods(game: Game): Result<CapacityFailure> {
    const state = game.store.getState();
    const limits = marketStockLimits(getMapLevel(state), getMarketLevel(state), storedGoods(state));
    return setLimits(game, MARKET_INVENTORY, limits);
}

export function createMarketplaceState(): MarketplaceState {
    return { level: 1 };
}

function createBoothRuntime(): BoothRuntime {
    return { staffed: false, playerOperating: false, sellerPresent: false, restockTimer: 0 };
}

export function createMarketplaceWorld(): MarketplaceWorld {
    return { booths: recordFrom(BOOTH_IDS, createBoothRuntime), obstacles: [] };
}

/** Positions around a booth at a map level, derived from its counter position there. */
export interface BoothPoints {
    readonly counter: Point;
    /** Where the operator (player or salesperson) stands, behind the counter. */
    readonly operator: Point;
    /** Where the customer being served stands. */
    readonly front: Point;
    /** Where served customers walk off, beside the queue. */
    readonly exitLane: Point;
}

const boothPointsAt = (level: MapLevel) =>
    recordFrom(BOOTH_IDS, (id): BoothPoints => {
        const { x, z } = boothPosition(level, id);
        const { operatorOffsetZ, frontOffsetZ, exitLaneOffsetX, exitLaneOffsetZ } = MAP.market;
        return {
            counter: { x, z },
            operator: { x, z: z + operatorOffsetZ },
            front: { x, z: z + frontOffsetZ },
            exitLane: { x: x + exitLaneOffsetX, z: z + frontOffsetZ + exitLaneOffsetZ },
        };
    });
const BOOTH_POINTS: { readonly [L in MapLevel]: Readonly<Record<BoothId, BoothPoints>> } = {
    1: boothPointsAt(1),
    2: boothPointsAt(2),
};

/** The market moves with the map level (`MapLevelDef.marketShift`), so its points do too. */
export function getBoothPoints(level: MapLevel, booth: BoothId): BoothPoints {
    return BOOTH_POINTS[level][booth];
}

/** World z of queue place `index` (0 = front) at a booth; x is `front.x`. */
export function getQueueSlotZ(level: MapLevel, booth: BoothId, index: number): number {
    return BOOTH_POINTS[level][booth].front.z + index * MAP.market.queueSpacing;
}

export function getMarketLevel(state: GameState): MarketLevel {
    return state.marketplace.level;
}

/** A counter is there once the market has reached the level that opens it. */
export function isBoothBuilt(state: GameState, booth: BoothId): boolean {
    return getMarketLevel(state) >= BOOTHS[booth].marketLevel;
}

/**
 * Makes the market solid where it stands at the current map level and market level: the hall
 * (shelves and all) and its open counters. Once at game creation, and again whenever the map
 * grows (the market moves) or the market goes up a level (it grows).
 */
export function placeMarket(game: Game): void {
    const { obstacles } = game.world.marketplace;
    for (const box of obstacles) removeObstacle(game, box);
    obstacles.length = 0;
    const state = game.store.getState();
    const level = getMapLevel(state);
    obstacles.push({ ...marketHallBox(level, getMarketLevel(state)) });
    for (const booth of BOOTH_IDS) {
        if (!isBoothBuilt(state, booth)) continue;
        const { x, z } = boothPosition(level, booth);
        obstacles.push(boxAround(x, z, MAP.market.counterHalfWidth, MAP.market.counterHalfDepth));
    }
    for (const box of obstacles) addObstacle(game, box);
}

/**
 * Raises the market hall to `level`: it grows (and turns solid where it now stands), its storage
 * keeps more and the counters it opens start serving.
 */
export function upgradeMarket(
    game: Game,
    level: MarketLevel,
): Result<"not_higher" | "wrong_map_level" | CapacityFailure> {
    const state = game.store.getState();
    const from = getMarketLevel(state);
    if (level <= from) return fail("not_higher");
    if (MARKET_LEVELS[level].mapLevel > getMapLevel(state)) return fail("wrong_map_level");
    game.store.setState({ marketplace: { level } });
    const sized = stockMarketGoods(game);
    if (!sized.ok) {
        game.store.setState({ marketplace: { level: from } });
        return sized;
    }
    placeMarket(game);
    game.events.emit("marketUpgraded", { from, level });
    return OK;
}

export function getBoothRuntime(game: Game, booth: BoothId): Readonly<BoothRuntime> {
    return game.world.marketplace.booths[booth];
}

/** Staff command: a salesperson now works at this booth. */
export function setBoothStaffed(game: Game, booth: BoothId): void {
    game.world.marketplace.booths[booth].staffed = true;
}

/** Staff command, each step: whether the salesperson is behind the counter. */
export function setSellerPresent(game: Game, booth: BoothId, present: boolean): void {
    game.world.marketplace.booths[booth].sellerPresent = present;
}

/** Someone is behind the counter to serve customers. */
export function isBoothOperated(game: Game, booth: BoothId): boolean {
    const runtime = game.world.marketplace.booths[booth];
    return runtime.playerOperating || runtime.sellerPresent;
}

/** Customers only head to booths that are built and staffed or currently run by the player. */
export function isBoothOpen(game: Game, booth: BoothId): boolean {
    const runtime = game.world.marketplace.booths[booth];
    return (
        isBoothBuilt(game.store.getState(), booth) && (runtime.staffed || runtime.playerOperating)
    );
}

/**
 * Player operating booths: while standing behind a counter, everything they carry that the
 * market sells goes onto its shelves.
 */
export function marketplaceSystem(game: Game, dt: number): void {
    const state = game.store.getState();
    const points = BOOTH_POINTS[getMapLevel(state)];
    for (const booth of BOOTH_IDS) {
        const runtime = game.world.marketplace.booths[booth];
        const operating =
            isBoothBuilt(state, booth) &&
            isPlayerWithin(game, points[booth].operator, MAP.market.operatorZoneRadius);
        if (!operating) {
            runtime.playerOperating = false;
            runtime.restockTimer = 0;
            continue;
        }
        runtime.playerOperating = true;
        markPlayerBusy(game, "working");
        const result = stepTransferAnyStream(
            game,
            runtime.restockTimer,
            dt,
            BALANCE.transfers.interval,
            PLAYER_INVENTORY,
            MARKET_INVENTORY,
        );
        runtime.restockTimer = result.timer;
    }
}
