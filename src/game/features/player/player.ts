import { BALANCE } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import type { Point } from "@/game/core/math/vec2";
import { isWithin } from "@/game/core/math/vec2";
import { beginStep, createMover, takeStride } from "@/game/core/movement/mover";
import { constrainToTerrain } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { PlayerActivity, PlayerWorld } from "@/game/state/gameWorld";

export const PLAYER_INVENTORY = "player" as const;

export function createPlayerWorld(): PlayerWorld {
    const { x, z } = MAP.playerSpawn;
    return { ...createMover(x, z, Math.PI), intentX: 0, intentZ: 0, activity: "idle" };
}

/** Input layer command. Values are clamped to a unit circle. */
export function setMoveIntent(game: Game, x: number, z: number): void {
    const length = Math.hypot(x, z);
    const scale = length > 1 ? 1 / length : 1;
    game.world.player.intentX = x * scale;
    game.world.player.intentZ = z * scale;
}

/** First system each step: moves the player and resets their activity. */
export function playerMovementSystem(game: Game, dt: number): void {
    const player = game.world.player;
    beginStep(player);
    const { intentX, intentZ } = player;
    const magnitude = Math.hypot(intentX, intentZ);
    if (magnitude < 0.05) {
        player.activity = "idle";
        // The first step after setting off lands a half stride in, so walking answers at once.
        player.strideDistance = BALANCE.strideLength / 2;
        return;
    }
    const distance = BALANCE.player.walkSpeed * magnitude * dt;
    player.x += (intentX / magnitude) * distance;
    player.z += (intentZ / magnitude) * distance;
    player.heading = Math.atan2(intentX, intentZ);
    constrainToTerrain(game, player, BALANCE.player.radius);
    player.activity = "walking";
    const foot = takeStride(player, BALANCE.strideLength);
    if (foot) game.events.emit("playerStepped", { foot });
}

export function isPlayerWithin(game: Game, point: Point, radius: number): boolean {
    const { x, z } = game.world.player;
    return isWithin(x, z, point, radius);
}

/** Interaction systems report work; walking keeps priority for animation. */
export function markPlayerBusy(game: Game, activity: Exclude<PlayerActivity, "walking">): void {
    if (game.world.player.activity === "idle") game.world.player.activity = activity;
}

/** Turns the player towards a point while they stand still and work. */
export function facePlayerTowards(game: Game, point: Point): void {
    const player = game.world.player;
    if (player.activity === "walking") return;
    player.heading = Math.atan2(point.x - player.x, point.z - player.z);
}
