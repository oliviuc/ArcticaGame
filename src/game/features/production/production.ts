import { cupCredit } from "@/game/features/freight/cup";
import { skillHit, breakChain } from "@/game/features/skillChain";
import { activePerk } from "@/game/features/freight";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { PRODUCTION_IDS, PRODUCTIONS, type ProductionId } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import type { ResourceId } from "@/game/content/resources";
import type { Point } from "@/game/core/math/vec2";
import { recordFrom } from "@/game/core/records";
import { fail, OK, type Result } from "@/game/core/result";
import {
    acceptsResource,
    addResource,
    createLimitedInventory,
    getCount,
    getFreeSpaceFor,
    hopperInventoryId,
    removeEach,
    setLimits,
    stepTransferAnyStream,
    type CapacityFailure,
} from "@/game/features/inventory";
import {
    facePlayerTowards,
    isPlayerWalking,
    isPlayerWithin,
    markPlayerBusy,
    PLAYER_INVENTORY,
} from "@/game/features/player";
import { openStorageSection, STORAGE_INVENTORY } from "@/game/features/storage";
import { addObstacle, boxAround } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { GameState, Inventory, InventoryId } from "@/game/state/gameState";
import type { ProductionRuntime, ProductionWorld } from "@/game/state/gameWorld";

/** Where each production building is: its block, plates, piles and workers' spots. */
export type ProductionPlace = (typeof MAP)[ProductionId];

const PLACES: Readonly<Record<ProductionId, ProductionPlace>> = {
    grill: MAP.grill,
    cannery: MAP.cannery,
};

export function getProductionPlace(building: ProductionId): ProductionPlace {
    return PLACES[building];
}

/** What a building is fed: its input, and its extra ingredient if it has one. */
export function getIngredients(building: ProductionId): readonly ResourceId[] {
    return INGREDIENTS[building].resources;
}

/**
 * What each building takes for one unit (constant, so starting one never allocates): its input
 * and its extra ingredient, if any, both from its hopper.
 */
const INGREDIENTS = recordFrom(PRODUCTION_IDS, (building) => {
    const { input, extra } = PRODUCTIONS[building];
    const resources: ResourceId[] = extra ? [input, extra] : [input];
    const inventories: InventoryId[] = resources.map(() => hopperInventoryId(building));
    return { inventories, resources };
});

/** What a standing building's hopper holds: `hopper` of each ingredient. */
function hopperLimits(building: ProductionId): { [R in ResourceId]?: number } {
    const limits: { [R in ResourceId]?: number } = {};
    for (const resource of INGREDIENTS[building].resources)
        limits[resource] = PRODUCTIONS[building].hopper;
    return limits;
}

function createRuntime(): ProductionRuntime {
    return {
        timer: 0,
        playerOnPlate: false,
        dwell: 0,
        transferTimer: 0,
    };
}

export function createProductionWorld(): ProductionWorld {
    return recordFrom(PRODUCTION_IDS, createRuntime);
}

/**
 * A building's hopper: nothing fits until it is built, then up to its `hopper` of each
 * ingredient.
 */
export function createHopperInventory(building: ProductionId, built: boolean): Inventory {
    return createLimitedInventory(built ? hopperLimits(building) : {});
}

/** The building stands (its hopper takes its input). */
export function isProductionBuilt(state: GameState, building: ProductionId): boolean {
    return acceptsResource(state, hopperInventoryId(building), PRODUCTIONS[building].input);
}

function addBuildingObstacle(game: Game, building: ProductionId): void {
    const place = PLACES[building];
    addObstacle(game, boxAround(place.center.x, place.center.z, place.halfWidth, place.halfDepth));
    if ("fishCrate" in place) {
        const { x, z, halfWidth, halfDepth } = place.fishCrate;
        addObstacle(game, boxAround(x, z, halfWidth, halfDepth));
    }
}

/** Called once at game creation: the buildings a save has built are solid. */
export function addProductionObstacles(game: Game): void {
    const state = game.store.getState();
    for (const building of PRODUCTION_IDS) {
        if (isProductionBuilt(state, building)) addBuildingObstacle(game, building);
    }
}

/**
 * The building's construction is complete: it stands (solid), its hopper takes its ingredients
 * and the storage keeps what it makes, beside it.
 */
export function buildProduction(
    game: Game,
    building: ProductionId,
): Result<CapacityFailure | "already_built"> {
    if (isProductionBuilt(game.store.getState(), building)) return fail("already_built");
    const sized = setLimits(game, hopperInventoryId(building), hopperLimits(building));
    if (!sized.ok) return sized;
    const opened = openStorageSection(game, building);
    if (!opened.ok) return opened;
    addBuildingObstacle(game, building);
    return OK;
}

export function getProductionRuntime(
    game: Game,
    building: ProductionId,
): Readonly<ProductionRuntime> {
    return game.world.production[building];
}

/** Where a worker who supplies the building (a hunter, a miner) stands to unload. */
export function getSupplierSlot(building: ProductionId, index: number): Point {
    const place = PLACES[building];
    return place.supplierSlots[index] ?? place.hopper;
}

/** Whether the building can take on another unit right now (it has all it needs and room). */
export function canStartUnit(state: GameState, building: ProductionId): boolean {
    const hopper = hopperInventoryId(building);
    for (const resource of INGREDIENTS[building].resources)
        if (getCount(state, hopper, resource) === 0) return false;
    return getFreeSpaceFor(state, STORAGE_INVENTORY, PRODUCTIONS[building].output) > 0;
}

/** The player's drop plate: unloads the ingredients they carry into the hopper, one by one. */
function stepWorkPlate(game: Game, building: ProductionId, runtime: ProductionRuntime, dt: number) {
    const place = PLACES[building];
    if (!isPlayerWithin(game, place.dropPad, place.padRadius)) {
        runtime.dwell = 0;
        runtime.transferTimer = 0;
        runtime.playerOnPlate = false;
        return;
    }
    runtime.dwell += dt;
    runtime.playerOnPlate = runtime.dwell >= BALANCE.padStartDelay;
    if (!runtime.playerOnPlate) return;
    const result = stepTransferAnyStream(
        game,
        runtime.transferTimer,
        dt,
        BALANCE.transfers.interval,
        PLAYER_INVENTORY,
        hopperInventoryId(building),
        INGREDIENTS[building].resources,
    );
    runtime.transferTimer = result.timer;
    markPlayerBusy(game, "working");
    facePlayerTowards(game, place.center);
}

function setBatch(game: Game, building: ProductionId, status: GameState["batches"][ProductionId]) {
    game.store.setState((s) => ({ batches: { ...s.batches, [building]: status } }));
}

/** Finishes the unit on the machine once its time is up, if the storage has room for it. */
function finishUnit(game: Game, building: ProductionId, runtime: ProductionRuntime): void {
    const { output, seconds } = PRODUCTIONS[building];
    if (runtime.timer < seconds) return;
    const state = game.store.getState();
    const amount = Math.min(
        1 + Number(activePerk(state) === "harvest") + Number(state.batches[building] === "hit"),
        getFreeSpaceFor(state, STORAGE_INVENTORY, output),
    );
    if (!amount || !addResource(game, STORAGE_INVENTORY, output, amount).ok) return;
    setBatch(game, building, "idle");
    runtime.timer -= seconds;
    cupCredit(game, "batches");
    game.events.emit("productionFinished", {
        building,
        resource: output,
        amount,
        inventory: STORAGE_INVENTORY,
    });
}

/** Takes the next unit's ingredients onto the machine, once all are there. */
function startUnit(game: Game, building: ProductionId, runtime: ProductionRuntime): void {
    if (game.store.getState().batches[building] !== "idle") return;
    if (!canStartUnit(game.store.getState(), building)) {
        runtime.timer = 0;
        return;
    }
    const { inventories, resources } = INGREDIENTS[building];
    if (!removeEach(game, inventories, resources).ok) return;
    setBatch(game, building, "waiting");
    game.events.emit("productionStarted", { building });
}

/**
 * The grill and the cannery work by themselves: whenever a building's hopper has every
 * ingredient (and the storage room for what it makes), it takes a unit onto the machine and
 * makes it, one after another; what it makes goes into the storage beside it. The player feeds
 * a hopper from its drop plate; hunters, miners and fishermen from beside it.
 */
export function productionSystem(game: Game, dt: number): void {
    const state = game.store.getState();
    for (const building of PRODUCTION_IDS) {
        const runtime = game.world.production[building];
        if (!isProductionBuilt(state, building)) continue;
        stepWorkPlate(game, building, runtime, dt);
        if (state.batches[building] !== "idle") {
            runtime.timer = Math.min(runtime.timer + dt, PRODUCTIONS[building].seconds);
            finishUnit(game, building, runtime);
        }
        startUnit(game, building, runtime);
    }
}

/** 0..1 through making the unit on the machine, or -1 with none on it. */
export function getProductionProgress(game: Game, building: ProductionId, alpha = 0): number {
    const runtime = game.world.production[building];
    if (game.store.getState().batches[building] === "idle") return -1;
    return Math.min((runtime.timer + alpha * STEP_SECONDS) / PRODUCTIONS[building].seconds, 1);
}

/** Players can join a running machine anywhere along its front, leaving the
 * transfer pads free. Automation also runs unattended and on missed taps. */
export function nearbyBatch(game: Game): ProductionId | null {
    if (isPlayerWalking(game)) return null;
    const state = game.store.getState();
    for (const building of PRODUCTION_IDS) {
        if (state.batches[building] === "idle") continue;
        const free = getFreeSpaceFor(state, STORAGE_INVENTORY, PRODUCTIONS[building].output);
        if (free <= 1 + Number(activePerk(state) === "harvest")) continue;
        const { center } = PLACES[building];
        if (game.world.player.z > center.z && isPlayerWithin(game, center, BALANCE.craft.reach))
            return building;
    }
    return null;
}

export function tapBatch(game: Game, alpha = 0) {
    const building = nearbyBatch(game);
    if (!building) return;
    if (game.store.getState().batches[building] !== "waiting") return;
    const start = BALANCE.craft.start[building];
    const progress = getProductionProgress(game, building, alpha);
    const hit = progress >= start && progress < start + BALANCE.craft.width;
    setBatch(game, building, hit ? "hit" : "miss");
    if (hit) skillHit(game);
    else breakChain(game);
    game.events.emit("batchTapped", { building, hit });
}
