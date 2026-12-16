import { BALANCE } from "@/game/content/balance";
import {
    STORAGE_SECTION_IDS,
    STORAGE_SECTIONS,
    storageLimits,
    type ConstructionId,
    type ResourceLimits,
    type StorageSectionId,
} from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import { RESOURCE_IDS, type ResourceId } from "@/game/content/resources";
import type { Point } from "@/game/core/math/vec2";
import { recordFrom } from "@/game/core/records";
import { fail, type Result } from "@/game/core/result";
import {
    acceptsResource,
    createLimitedInventory,
    getLimit,
    setLimits,
    stepTransferAnyStream,
    stepTransferStream,
    type CapacityFailure,
} from "@/game/features/inventory";
import { facePlayerTowards, isPlayerWithin, PLAYER_INVENTORY } from "@/game/features/player";
import { addObstacle, boxAround } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { GameState, Inventory } from "@/game/state/gameState";
import type { StoragePad, StorageSection, StorageWorld } from "@/game/state/gameWorld";

export const STORAGE_INVENTORY = "storage" as const;

/** The part of the storage each good lies in (goods no part keeps: the shelter). */
const SECTION_OF = recordFrom(RESOURCE_IDS, (resource): StorageSection => {
    for (const section of STORAGE_SECTION_IDS) {
        if (STORAGE_SECTIONS[section].goods.includes(resource)) return section;
    }
    return "shelter";
});

/** Where each part of the storage is: its pile, its take pads and its workers' slots. */
interface SectionPlace {
    readonly center: Point;
    readonly takePads: { readonly [R in ResourceId]?: Point };
    readonly sellerSlots: readonly Point[];
}

const SECTION_PLACES: Readonly<Record<StorageSectionId, SectionPlace>> = {
    shelter: MAP.storage,
    yard: MAP.woodYard,
    grill: {
        center: MAP.grill.output,
        takePads: { steak: MAP.grill.takePad },
        sellerSlots: MAP.grill.sellerSlots,
    },
    cannery: {
        center: MAP.cannery.output,
        takePads: { can: MAP.cannery.takePad },
        sellerSlots: MAP.cannery.sellerSlots,
    },
};

const TAKE_PADS: { [R in ResourceId]?: Point } = {};
for (const section of STORAGE_SECTION_IDS)
    Object.assign(TAKE_PADS, SECTION_PLACES[section].takePads);

export function createStorageWorld(): StorageWorld {
    return { activePad: null, dwell: 0, transferTimer: 0 };
}

/** What the storage keeps once the buildings in `built` stand. */
function limitsWith(built: readonly ConstructionId[]): ResourceLimits {
    return storageLimits((building) => built.includes(building));
}

/** An empty storage with the parts the buildings in `built` open (the basket alone at first). */
export function createStorageInventory(built: readonly ConstructionId[] = []): Inventory {
    return createLimitedInventory(limitsWith(built));
}

/** Whether the storage keeps `resource` (its take pad is open). */
export function storesResource(state: GameState, resource: ResourceId): boolean {
    return acceptsResource(state, STORAGE_INVENTORY, resource);
}

/** Whether a part of the storage is open: there from the start, or its building stands. */
export function isStorageSectionOpen(state: GameState, section: StorageSection): boolean {
    return STORAGE_SECTIONS[section].goods.some((resource) => storesResource(state, resource));
}

/**
 * The storage keeps logs: the lumber yard (the log crib and the lumber camp, map level 2) is
 * built.
 */
export function hasWoodYard(state: GameState): boolean {
    return isStorageSectionOpen(state, "yard");
}

/** The part of the storage where `resource` lies. */
export function storageSectionOf(resource: ResourceId): StorageSection {
    return SECTION_OF[resource];
}

/** The goods that lie in a part of the storage. */
export function getStorageSectionGoods(section: StorageSection): readonly ResourceId[] {
    return STORAGE_SECTIONS[section].goods;
}

/** The middle of a part of the storage: the fish basket, the log crib, a building's pile. */
export function getStorageSectionCenter(section: StorageSection): Point {
    return SECTION_PLACES[section].center;
}

/** Where the take pad of `resource` is, if the storage has one for it. */
export function getTakePad(resource: ResourceId): Point | undefined {
    return TAKE_PADS[resource];
}

/** Called once at game creation: a saved storage that keeps logs has its (solid) log crib. */
export function addWoodYardObstacle(game: Game): void {
    if (!hasWoodYard(game.store.getState())) return;
    const { center, halfWidth, halfDepth } = MAP.woodYard;
    addObstacle(game, boxAround(center.x, center.z, halfWidth, halfDepth));
}

/**
 * `building` was just built: the storage opens the part it brings (the log crib with the lumber
 * yard, a steak table with the grill...) and keeps its goods from now on.
 */
export function openStorageSection(
    game: Game,
    building: ConstructionId,
): Result<CapacityFailure | "already_built"> {
    const state = game.store.getState();
    const built: ConstructionId[] = [building];
    for (const section of STORAGE_SECTION_IDS) {
        const opener = STORAGE_SECTIONS[section].building;
        if (!opener || !isStorageSectionOpen(state, section)) continue;
        if (opener === building) return fail("already_built");
        built.push(opener);
    }
    return setLimits(game, STORAGE_INVENTORY, limitsWith(built));
}

/**
 * The lumber yard's construction is complete: the log crib stands (solid) and the storage keeps
 * logs in it.
 */
export function buildWoodYard(game: Game): Result<CapacityFailure | "already_built"> {
    const result = openStorageSection(game, "lumber_yard");
    if (result.ok) addWoodYardObstacle(game);
    return result;
}

/** Where a worker of the given kind stands to unload or load at a part of the storage. */
export function getStorageSlot(
    kind: "gatherer" | "seller" | "chopper",
    index: number,
    section: StorageSection = "shelter",
): Point {
    const slots =
        kind === "chopper"
            ? MAP.woodYard.chopperSlots
            : kind === "gatherer"
              ? MAP.storage.gathererSlots
              : SECTION_PLACES[section].sellerSlots;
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
        const pad = TAKE_PADS[resource];
        if (!pad || getLimit(state, STORAGE_INVENTORY, resource) === 0) continue;
        if (isPlayerWithin(game, pad, storage.padRadius)) return resource;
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
                  STORAGE_SECTIONS[section].goods,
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
