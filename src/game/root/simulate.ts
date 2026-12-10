import { BALANCE } from "@/game/content/balance";
import type { Point } from "@/game/core/math/vec2";
import type { Game } from "@/game/state/game";
import { stepGame } from "./createGame";

export const STEP_SECONDS = 1 / BALANCE.simulation.stepsPerSecond;

/** Runs whole fixed steps covering `seconds` of simulation time (tests and tools). */
export function advanceSeconds(game: Game, seconds: number): void {
    const steps = Math.round(seconds / STEP_SECONDS);
    for (let i = 0; i < steps; i++) stepGame(game, STEP_SECONDS);
}

/** Puts the player on a point instantly (tests and tools only; gameplay walks). */
export function placePlayer(game: Game, point: Point): void {
    const player = game.world.player;
    player.x = player.prevX = point.x;
    player.z = player.prevZ = point.z;
}
