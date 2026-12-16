import { recordHarvest } from "@/game/features/aurora";
import { BALANCE } from "@/game/content/balance";
import { isWithin, type Point } from "@/game/core/math/vec2";
import { addResource, getFreeSpaceFor } from "@/game/features/inventory";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getForestTrees } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";

const { dropDistance, dropSpread, dropLifetime, pickupRadius } = BALANCE.forest;

/** Fan overflow towards the cutter, clear of the stump and the falling crown. */
export function dropLogs(game: Game, tree: number, from: Point, count: number): void {
    const trunk = getForestTrees(game)[tree];
    if (!trunk) return;
    const heading = Math.atan2(from.x - trunk.x, from.z - trunk.z);
    for (let i = 0; i < count; i++) {
        const angle = heading + (2 * i - count + 1) * dropSpread;
        game.world.gathering.droppedLogs.push({
            tree,
            at: game.world.time,
            x: trunk.x + Math.sin(angle) * dropDistance,
            z: trunk.z + Math.cos(angle) * dropDistance,
            heading: angle,
        });
    }
}

/** Oldest first. Expire before collection and compact in place, keeping any that don't fit. */
export function stepDroppedLogs(game: Game): void {
    const { gathering, player, time } = game.world;
    const logs = gathering.droppedLogs;
    if (!logs.length) return;
    let free = getFreeSpaceFor(game.store.getState(), PLAYER_INVENTORY, "log");
    let kept = 0;
    for (const log of logs) {
        if (time - log.at >= dropLifetime - 1e-9) continue;
        if (
            free > 0 &&
            isWithin(player.x, player.z, log, pickupRadius) &&
            addResource(game, PLAYER_INVENTORY, "log", 1).ok
        ) {
            free--;
            recordHarvest(game, PLAYER_INVENTORY, "log", 1);
            game.events.emit("logPickedUp", { x: log.x, z: log.z });
        } else {
            logs[kept++] = log;
        }
    }
    logs.length = kept;
}
