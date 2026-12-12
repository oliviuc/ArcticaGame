import { BALANCE } from "@/game/content/balance";
import {
    BOOTH_IDS,
    BOOTH_TYPE,
    boothLimits,
    boothPosition,
    BOOTHS,
    type BoothId,
} from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import type { MapLevel } from "@/game/content/mapLevels";
import type { Point } from "@/game/core/math/vec2";
import { recordFrom } from "@/game/core/records";
import { fail, OK, type Result } from "@/game/core/result";
import {
    boothInventoryId,
    createLimitedInventory,
    setLimits,
    stepTransferAnyStream,
    type CapacityFailure,
} from "@/game/features/inventory";
import { isPlayerWithin, markPlayerBusy, PLAYER_INVENTORY } from "@/game/features/player";
import { addObstacle, boxAround, getMapLevel, removeObstacle } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { GameState, Inventory, MarketplaceState } from "@/game/state/gameState";
import type { BoothRuntime, MarketplaceWorld } from "@/game/state/gameWorld";

/** Most of each good on sale one counter holds. */
export const BOOTH_CAPACITY = BOOTH_TYPE.capacity;

/** An empty counter for a new game at `level`. */
export function createBoothInventory(level: MapLevel): Inventory {
    return createLimitedInventory(boothLimits(level));
}

/** The map grew: every counter (built or not) also sells the new level's goods. */
export function stockMarketGoods(game: Game, level: MapLevel): Result<CapacityFailure> {
    const limits = boothLimits(level);
    for (const booth of BOOTH_IDS) {
        const result = setLimits(game, boothInventoryId(booth), limits);
        if (!result.ok) return result;
    }
    return OK;
}

export function createMarketplaceState(): MarketplaceState {
    return { built: BOOTH_IDS.filter((id) => BOOTHS[id].initiallyBuilt) };
}

function createBoothRuntime(): BoothRuntime {
    return { staffed: false, playerOperating: false, sellerPresent: false, restockTimer: 0 };
}

export function createMarketplaceWorld(): MarketplaceWorld {
    return { booths: recordFrom(BOOTH_IDS, createBoothRuntime), counters: {} };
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

export function isBoothBuilt(state: GameState, booth: BoothId): boolean {
    return state.marketplace.built.includes(booth);
}

export function countBuiltBooths(state: GameState): number {
    return state.marketplace.built.length;
}

/** Makes a built booth's counter solid where the market stands now. */
function placeCounter(game: Game, booth: BoothId): void {
    const { counters } = game.world.marketplace;
    const old = counters[booth];
    if (old) removeObstacle(game, old);
    const { x, z } = boothPosition(getMapLevel(game.store.getState()), booth);
    const box = boxAround(x, z, MAP.market.counterHalfWidth, MAP.market.counterHalfDepth);
    counters[booth] = box;
    addObstacle(game, box);
}

/**
 * Makes every built booth's counter solid where the market stands at the current map level:
 * once at game creation, and again when the map grows and the market moves.
 */
export function placeMarket(game: Game): void {
    for (const booth of game.store.getState().marketplace.built) placeCounter(game, booth);
}

export function buildBooth(game: Game, booth: BoothId): Result<"already_built"> {
    const state = game.store.getState();
    if (isBoothBuilt(state, booth)) return fail("already_built");
    game.store.setState({ marketplace: { built: [...state.marketplace.built, booth] } });
    placeCounter(game, booth);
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
 * Player operating booths: restock the counter with everything they carry that it sells while
 * standing behind it.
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
            boothInventoryId(booth),
        );
        runtime.restockTimer = result.timer;
    }
}
