import type { Vector3 } from "three";
import { BOOTH_IDS, BOOTHS, type BoothId } from "@/game/content/buildings";
import { GATHER_SPOTS, type GatherSpotId } from "@/game/content/gatherSpots";
import { MAP } from "@/game/content/map";
import { WORKER_IDS, type WorkerId } from "@/game/content/workers";
import type { Mover } from "@/game/core/movement/mover";
import { interpolateMover, type GroundPose } from "@/game/core/render/interpolate";
import { boothInventoryId, workerInventoryId } from "@/game/features/inventory";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getWorkerEntity } from "@/game/features/staff";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import type { Game, RenderClock } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";

/** Heights where flying units land: a character's back, the pile, the counter. */
const BACK_HEIGHT = 1.6;
const STORAGE_HEIGHT = 0.9;
const COUNTER_HEIGHT = 1.3;

const BOOTH_BY_INVENTORY = new Map<InventoryId, BoothId>(
    BOOTH_IDS.map((booth) => [boothInventoryId(booth), booth]),
);
const WORKER_BY_INVENTORY = new Map<InventoryId, WorkerId>(
    WORKER_IDS.map((worker) => [workerInventoryId(worker), worker]),
);

/**
 * Where each inventory "is" in the world right now, for transfer effects. Composes several
 * features' positions, so it lives in the game root. Allocation-free per call.
 */
export function createAnchorResolver(game: Game, clock: RenderClock) {
    const pose: GroundPose = { x: 0, z: 0, heading: 0 };
    const onBack = (mover: Mover, out: Vector3) => {
        interpolateMover(mover, clock.alpha, pose);
        out.set(pose.x, BACK_HEIGHT, pose.z);
    };
    return (inventory: InventoryId, out: Vector3): boolean => {
        if (inventory === PLAYER_INVENTORY) {
            onBack(game.world.player, out);
            return true;
        }
        if (inventory === STORAGE_INVENTORY) {
            out.set(MAP.storage.center.x, STORAGE_HEIGHT, MAP.storage.center.z);
            return true;
        }
        const booth = BOOTH_BY_INVENTORY.get(inventory);
        if (booth) {
            const { x, z } = BOOTHS[booth].position;
            out.set(x, COUNTER_HEIGHT, z);
            return true;
        }
        const worker = WORKER_BY_INVENTORY.get(inventory);
        const entity = worker && getWorkerEntity(game, worker);
        if (!entity) return false;
        onBack(entity, out);
        return true;
    };
}

/** The water in a fishing hole, where caught fish jump out. */
export function resolveSpotSource(spot: GatherSpotId, out: Vector3): void {
    const { x, z } = GATHER_SPOTS[spot].source;
    out.set(x, 0, z);
}
