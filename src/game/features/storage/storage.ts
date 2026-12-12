import { BALANCE } from "@/game/content/balance";
import { storageLimits, type ResourceLimits } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import type { MapLevel } from "@/game/content/mapLevels";
import { RESOURCE_IDS, type ResourceId } from "@/game/content/resources";
import type { Point } from "@/game/core/math/vec2";
import { keysOf } from "@/game/core/records";
import { fail, type Result } from "@/game/core/result";
import {
    acceptsResource,
    createLimitedInventory,
    setLimits,
    stepTransferAnyStream,
    stepTransferStream,
    type CapacityFailure,
} from "@/game/features/inventory";
import { facePlayerTowards, isPlayerWithin, PLAYER_INVENTORY } from "@/game/features/player";
import { addObstacle, boxAround, getMapLevel } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { GameState, Inventory } from "@/game/state/gameState";
import type { StoragePad, StorageSection, StorageWorld } from "@/game/state/gameWorld";

export const STORAGE_INVENTORY = "storage" as const;

const YARD_GOODS: readonly ResourceId[] = keysOf(MAP.woodYard.piles);
const SECTION_GOODS: Readonly<Record<StorageSection, readonly ResourceId[]>> = {
    shelter: RESOURCE_IDS.filter((resource) => !YARD_GOODS.includes(resource)),
    yard: YARD_GOODS,
};
const TAKE_PADS: Readonly<Record<ResourceId, Point>> = {
    ...MAP.storage.takePads,
    ...MAP.woodYard.takePads,
};

export function createStorageWorld(): StorageWorld {
    return { activePad: null, dwell: 0, transferTimer: 0 };
}

/**
 * What the storage keeps at `level`: the level's goods, but those of the log crib only once the
 * lumber yard is built (`yard`).
 */
function limitsAt(level: MapLevel, yard: boolean): ResourceLimits {
    const limits: { [R in ResourceId]?: number } = { ...storageLimits(level) };
    if (!yard) for (const resource of YARD_GOODS) delete limits[resource];
    return limits;
}

/** An empty storage at `level`, with the log crib if the lumber yard is built (`yard`). */
export function createStorageInventory(level: MapLevel, yard = false): Inventory {
    return createLimitedInventory(limitsAt(level, yard));
}

/** Whether the storage keeps `resource` (its take pad is open). */
export function storesResource(state: GameState, resource: ResourceId): boolean {
    return acceptsResource(state, STORAGE_INVENTORY, resource);
}

/**
 * The storage keeps logs: the lumber yard (the log crib and the lumber camp, map level 2) is
 * built.
 */
export function hasWoodYard(state: GameState): boolean {
    return SECTION_GOODS.yard.some((resource) => storesResource(state, resource));
}

/** The part of the storage where `resource` lies. */
export function storageSectionOf(resource: ResourceId): StorageSection {
    return YARD_GOODS.includes(resource) ? "yard" : "shelter";
}

/** The goods that lie in a part of the storage. */
export function getStorageSectionGoods(section: StorageSection): readonly ResourceId[] {
    return SECTION_GOODS[section];
}

/** The middle of the fish basket or the log crib. */
export function getStorageSectionCenter(section: StorageSection): Point {
    return section === "yard" ? MAP.woodYard.center : MAP.storage.center;
}

/** Where the take pad of `resource` is. */
export function getTakePad(resource: ResourceId): Point {
    return TAKE_PADS[resource];
}

/** Called once at game creation: a saved storage that keeps logs has its (solid) log crib. */
export function addWoodYardObstacle(game: Game): void {
    if (!hasWoodYard(game.store.getState())) return;
    const { center, halfWidth, halfDepth } = MAP.woodYard;
    addObstacle(game, boxAround(center.x, center.z, halfWidth, halfDepth));
}

/**
 * The map grew: the storage keeps the new level's goods too, those of the log crib once the
 * lumber yard is built.
 */
export function upgradeStorage(game: Game, level: MapLevel): Result<CapacityFailure> {
    const yard = hasWoodYard(game.store.getState());
    return setLimits(game, STORAGE_INVENTORY, limitsAt(level, yard));
}

/**
 * The lumber yard's construction is complete: the log crib stands (solid) and the storage keeps
 * logs in it.
 */
export function buildWoodYard(game: Game): Result<CapacityFailure | "already_built"> {
    const state = game.store.getState();
    if (hasWoodYard(state)) return fail("already_built");
    const result = setLimits(game, STORAGE_INVENTORY, limitsAt(getMapLevel(state), true));
    if (result.ok) addWoodYardObstacle(game);
    return result;
}

/** Where a worker of the given kind stands to unload or load at a part of the storage. */
export function getStorageSlot(
    kind: "gatherer" | "seller" | "chopper",
    index: number,
    section: StorageSection = "shelter",
): Point {
    const yardSlots = kind === "chopper" ? MAP.woodYard.chopperSlots : MAP.woodYard.sellerSlots;
    const shelterSlots = kind === "gatherer" ? MAP.storage.gathererSlots : MAP.storage.sellerSlots;
    const slots = section === "yard" ? yardSlots : shelterSlots;
    return slots[index] ?? getStorageSectionCenter(section);
}

function padUnderPlayer(game: Game): StoragePad | null {
    const { storage, woodYard } = MAP;
    if (isPlayerWithin(game, storage.dropPad, storage.padRadius)) return "drop";
    const state = game.store.getState();
    if (hasWoodYard(state) && isPlayerWithin(game, woodYard.dropPad, woodYard.padRadius)) {
        return "yardDrop";
    }
    for (const resource of RESOURCE_IDS) {
        if (!storesResource(state, resource)) continue;
        if (isPlayerWithin(game, TAKE_PADS[resource], storage.padRadius)) return resource;
    }
    return null;
}

function sectionOfPad(pad: StoragePad): StorageSection {
    if (pad === "drop") return "shelter";
    if (pad === "yardDrop") return "yard";
    return storageSectionOf(pad);
}

/**
 * Player pads: each drop pad unloads everything the player carries that lies there (fish in the
 * basket, logs in the crib), and each take pad loads them up with its good.
 */
export function storageSystem(game: Game, dt: number): void {
    const state = game.world.storage;
    const pad = padUnderPlayer(game);
    if (pad !== state.activePad) {
        state.activePad = pad;
        state.dwell = 0;
        state.transferTimer = 0;
    }
    if (!pad) return;
    state.dwell += dt;
    if (state.dwell < BALANCE.padStartDelay) return;
    const { interval } = BALANCE.transfers;
    const section = sectionOfPad(pad);
    const result =
        pad === "drop" || pad === "yardDrop"
            ? stepTransferAnyStream(
                  game,
                  state.transferTimer,
                  dt,
                  interval,
                  PLAYER_INVENTORY,
                  STORAGE_INVENTORY,
                  SECTION_GOODS[section],
              )
            : stepTransferStream(
                  game,
                  state.transferTimer,
                  dt,
                  interval,
                  STORAGE_INVENTORY,
                  PLAYER_INVENTORY,
                  pad,
              );
    state.transferTimer = result.timer;
    // Turns towards the storage but keeps the idle pose: no working animation at the pads.
    if (!result.blocked) facePlayerTowards(game, getStorageSectionCenter(section));
}
