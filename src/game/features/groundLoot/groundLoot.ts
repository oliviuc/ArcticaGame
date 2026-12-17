import { BALANCE } from "@/game/content/balance";
import { isWithin, type Point } from "@/game/core/math/vec2";
import { addResource, getFreeSpaceFor } from "@/game/features/inventory";
import { PLAYER_INVENTORY } from "@/game/features/player";
import type { Game } from "@/game/state/game";
import type { GroundLootWorld, LootResource } from "@/game/state/gameWorld";

const { lifetime, settle, pickupRadius, pickupInterval, distance, spread } = BALANCE.groundLoot;
/** Fixed steps may sum to just below an exact time. */
const EPSILON = 1e-9;

export function createGroundLootWorld(): GroundLootWorld {
    return { items: [], pickupAt: 0 };
}

/**
 * `count` pieces of `resource` that had no room in a bag burst out of what was broken (a trunk,
 * a bear, a rock: centre `origin`, `height` up, `clearance` in radius) and land fanned out
 * towards whoever broke it (`toward`), from where the player can pick them up.
 */
export function dropLoot(
    game: Game,
    resource: LootResource,
    count: number,
    origin: Point,
    height: number,
    clearance: number,
    toward: Point,
): void {
    if (count <= 0) return;
    const heading = Math.atan2(toward.x - origin.x, toward.z - origin.z);
    const reach = clearance + distance;
    for (let i = 0; i < count; i++) {
        const angle = heading + (2 * i - count + 1) * spread;
        game.world.groundLoot.items.push({
            resource,
            at: game.world.time,
            fromX: origin.x,
            fromZ: origin.z,
            fromY: height,
            x: origin.x + Math.sin(angle) * reach,
            z: origin.z + Math.cos(angle) * reach,
            heading: angle,
        });
    }
}

/**
 * Loose goods fly into the player's bag: the oldest one within `pickupRadius` that has lain
 * `settle` seconds and fits, one every `pickupInterval`. Expired ones go first; the list is
 * compacted in place, keeping any that stay.
 */
export function groundLootSystem(game: Game): void {
    const { groundLoot, player, time } = game.world;
    const items = groundLoot.items;
    if (!items.length) return;
    let ready = time >= groundLoot.pickupAt - EPSILON;
    let kept = 0;
    for (const item of items) {
        const age = time - item.at;
        if (age >= lifetime - EPSILON) continue;
        if (
            ready &&
            age >= settle - EPSILON &&
            isWithin(player.x, player.z, item, pickupRadius) &&
            getFreeSpaceFor(game.store.getState(), PLAYER_INVENTORY, item.resource) > 0 &&
            addResource(game, PLAYER_INVENTORY, item.resource, 1).ok
        ) {
            ready = false;
            groundLoot.pickupAt = time + pickupInterval;
            game.events.emit("lootPickedUp", { resource: item.resource, x: item.x, z: item.z });
        } else {
            items[kept++] = item;
        }
    }
    items.length = kept;
}

export function getGroundLoot(game: Game): readonly GroundLootWorld["items"][number][] {
    return game.world.groundLoot.items;
}
