import type { Vector3 } from "three";
import { BOOTHS } from "@/game/content/buildings";
import { GATHER_SPOTS, type GatherSpotId } from "@/game/content/gatherSpots";
import { MAP } from "@/game/content/map";
import { isKeyOf } from "@/game/core/records";
import { lerp } from "@/game/core/render/interpolate";
import { WORKERS } from "@/game/content/workers";
import { SOURCE_OFFSET_Z } from "@/game/features/gathering";
import { getWorkerEntity } from "@/game/features/staff";
import type { Game, RenderClock } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";

/** Heights where flying units land: a character's back, the pile, the counter. */
const BACK_HEIGHT = 1.6;
const STORAGE_HEIGHT = 0.9;
const COUNTER_HEIGHT = 1.3;

/**
 * Where each inventory "is" in the world right now, for transfer effects. Composes several
 * features' positions, so it lives in the game root.
 */
export function createAnchorResolver(game: Game, clock: RenderClock) {
    return (inventory: InventoryId, out: Vector3): boolean => {
        if (inventory === "player") {
            const p = game.world.player;
            out.set(lerp(p.prevX, p.x, clock.alpha), BACK_HEIGHT, lerp(p.prevZ, p.z, clock.alpha));
            return true;
        }
        if (inventory === "storage") {
            out.set(MAP.storage.center.x, STORAGE_HEIGHT, MAP.storage.center.z);
            return true;
        }
        const [kind, id] = inventory.split(":");
        if (kind === "booth" && id && isKeyOf(BOOTHS, id)) {
            const { x, z } = BOOTHS[id].position;
            out.set(x, COUNTER_HEIGHT, z);
            return true;
        }
        if (kind === "worker" && id && isKeyOf(WORKERS, id)) {
            const entity = getWorkerEntity(game, id);
            if (!entity) return false;
            out.set(
                lerp(entity.prevX, entity.x, clock.alpha),
                BACK_HEIGHT,
                lerp(entity.prevZ, entity.z, clock.alpha),
            );
            return true;
        }
        return false;
    };
}

/** The water in a fishing hole, where caught fish jump out. */
export function resolveSpotSource(spot: GatherSpotId, out: Vector3): void {
    const { x, z } = GATHER_SPOTS[spot].position;
    out.set(x, 0.2, z + SOURCE_OFFSET_Z);
}
