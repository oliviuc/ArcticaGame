import { STEP_SECONDS } from "@/game/content/balance";
import type { BoothId } from "@/game/content/buildings";
import type { Point } from "@/game/core/math/vec2";
import { getCount } from "@/game/features/inventory";
import { getBoothPoints } from "@/game/features/marketplace";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";
import { stepGame } from "./createGame";

/** Shortcuts for tests and tools only: gameplay walks, steps and reads through the systems. */

/** A spot near the base that is clear of every pad, pile, dock and booth. */
export const AWAY: Point = { x: 0, z: 0 };

/** Runs whole fixed steps covering `seconds` of simulation time. */
export function advanceSeconds(game: Game, seconds: number): void {
    const steps = Math.round(seconds / STEP_SECONDS);
    for (let i = 0; i < steps; i++) stepGame(game, STEP_SECONDS);
}

/** Puts the player on a point instantly. */
export function placePlayer(game: Game, point: Point): void {
    const player = game.world.player;
    player.x = player.prevX = point.x;
    player.z = player.prevZ = point.z;
}

/** Puts the player behind a booth's counter, which opens it to customers. */
export function placeAtBooth(game: Game, booth: BoothId): void {
    placePlayer(game, getBoothPoints(booth).operator);
}

/** Fish held by an inventory. */
export function fishIn(game: Game, inventory: InventoryId): number {
    return getCount(game.store.getState(), inventory, "fish");
}
