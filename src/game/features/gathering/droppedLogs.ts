import { recordHarvest } from "@/game/features/aurora";
import { BALANCE } from "@/game/content/balance";
import { isWithin, type Point } from "@/game/core/math/vec2";
import { addResource, getFreeSpaceFor } from "@/game/features/inventory";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getForestTrees } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";

const { dropDistance, dropSpread, dropLifetime, dropSettle, pickupRadius, pickupInterval } =
    BALANCE.forest;
/** Fixed steps may sum to just below an exact time. */
const EPSILON = 1e-9;

/** Fan the logs out towards the cutter, clear of the stump and the falling crown. */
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

/**
 * Loose logs fly into the player's bag: the oldest one within `pickupRadius` that has lain
 * `dropSettle` seconds and fits, one every `pickupInterval`. Expired ones go first; the list is
 * compacted in place, keeping any that stay.
 */
export function stepDroppedLogs(game: Game): void {
    const { gathering, player, time } = game.world;
    const logs = gathering.droppedLogs;
    if (!logs.length) return;
    let ready =
        time >= gathering.pickupAt - EPSILON &&
        getFreeSpaceFor(game.store.getState(), PLAYER_INVENTORY, "log") > 0;
    let kept = 0;
    for (const log of logs) {
        const age = time - log.at;
        if (age >= dropLifetime - EPSILON) continue;
        if (
            ready &&
            age >= dropSettle - EPSILON &&
            isWithin(player.x, player.z, log, pickupRadius) &&
            addResource(game, PLAYER_INVENTORY, "log", 1).ok
        ) {
            ready = false;
            gathering.pickupAt = time + pickupInterval;
            recordHarvest(game, PLAYER_INVENTORY, "log", 1);
            game.events.emit("logPickedUp", { x: log.x, z: log.z });
        } else {
            logs[kept++] = log;
        }
    }
    logs.length = kept;
}
