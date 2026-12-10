import { BALANCE } from "@/game/content/balance";
import { STORAGE } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import type { Point } from "@/game/core/math/vec2";
import { stepTransferStream } from "@/game/features/inventory";
import {
    facePlayerTowards,
    isPlayerWithin,
    markPlayerBusy,
    PLAYER_INVENTORY,
} from "@/game/features/player";
import type { Game } from "@/game/state/game";
import type { StoragePad, StorageWorld } from "@/game/state/gameWorld";

export const STORAGE_INVENTORY = "storage" as const;
export const STORAGE_CAPACITY = STORAGE.capacity;

export function createStorageWorld(): StorageWorld {
    return { activePad: null, dwell: 0, transferTimer: 0 };
}

export function getStoragePadPosition(pad: StoragePad): Point {
    return pad === "drop" ? MAP.storage.dropPad : MAP.storage.takePad;
}

/** Where a worker of the given kind stands to unload or load at storage. */
export function getStorageSlot(kind: "gatherer" | "seller", index: number): Point {
    const slots = kind === "gatherer" ? MAP.storage.gathererSlots : MAP.storage.sellerSlots;
    return slots[index] ?? MAP.storage.center;
}

function padUnderPlayer(game: Game): StoragePad | null {
    const radius = MAP.storage.padRadius;
    if (isPlayerWithin(game, MAP.storage.dropPad, radius)) return "drop";
    if (isPlayerWithin(game, MAP.storage.takePad, radius)) return "take";
    return null;
}

/** Player pads: the drop pad unloads the player into storage, the take pad loads them up. */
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
    const from = pad === "drop" ? PLAYER_INVENTORY : STORAGE_INVENTORY;
    const to = pad === "drop" ? STORAGE_INVENTORY : PLAYER_INVENTORY;
    const result = stepTransferStream(
        game,
        state.transferTimer,
        dt,
        BALANCE.transfers.interval,
        from,
        to,
        "fish",
    );
    state.transferTimer = result.timer;
    if (!result.blocked) {
        markPlayerBusy(game, "working");
        facePlayerTowards(game, MAP.storage.center);
    }
}
