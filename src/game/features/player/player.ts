import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import type { Point } from "@/game/core/math/vec2";
import { isWithin } from "@/game/core/math/vec2";
import { beginStep, createMover, faceTowards, takeStride } from "@/game/core/movement/mover";
import { constrainToTerrain } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { PlayerActivity, PlayerWorld } from "@/game/state/gameWorld";

export const PLAYER_INVENTORY = "player" as const;

export function createPlayerWorld(): PlayerWorld {
    const { x, z } = MAP.playerSpawn;
    return {
        ...createMover(x, z, Math.PI),
        intentX: 0,
        intentZ: 0,
        activity: "idle",
        pushX: 0,
        pushZ: 0,
        pushLeft: 0,
    };
}

/** Input layer command. Values are clamped to a unit circle. */
export function setMoveIntent(game: Game, x: number, z: number): void {
    const length = Math.hypot(x, z);
    const scale = length > 1 ? 1 / length : 1;
    game.world.player.intentX = x * scale;
    game.world.player.intentZ = z * scale;
}

/**
 * Slides a player standing within `distance` metres of `from` out to that distance over
 * `seconds` (something landed there), turning to watch unless they are walking. They can still
 * steer meanwhile.
 */
export function pushPlayer(game: Game, from: Point, distance: number, seconds: number): void {
    const player = game.world.player;
    const dx = player.x - from.x;
    const dz = player.z - from.z;
    const away = Math.hypot(dx, dz);
    if (away >= distance) return;
    // Dead centre: off to the west, away from the docks.
    const speed = (distance - away) / seconds;
    player.pushX = away > 0.1 ? (dx / away) * speed : -speed;
    player.pushZ = away > 0.1 ? (dz / away) * speed : 0;
    player.pushLeft = seconds;
    if (!isPlayerWalking(game)) faceTowards(player, from);
}

/** Moves the player along a shove in progress. Returns whether there was one. */
function stepPush(player: PlayerWorld, dt: number): boolean {
    if (player.pushLeft <= 0) return false;
    const time = Math.min(dt, player.pushLeft);
    player.x += player.pushX * time;
    player.z += player.pushZ * time;
    player.pushLeft -= time;
    return true;
}

/** First system each step: moves the player and resets their activity. */
export function playerMovementSystem(game: Game, dt: number): void {
    const player = game.world.player;
    beginStep(player);
    const pushed = stepPush(player, dt);
    const { intentX, intentZ } = player;
    const magnitude = Math.hypot(intentX, intentZ);
    if (magnitude < BALANCE.player.moveDeadzone) {
        player.activity = "idle";
        // The first step after setting off lands a half stride in, so walking answers at once.
        player.strideDistance = BALANCE.strideLength / 2;
        if (pushed) constrainToTerrain(game, player, BALANCE.player.radius);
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

/** What the player did this step (systems mark work after movement). */
export function getPlayerActivity(game: Game): PlayerActivity {
    return game.world.player.activity;
}

export function isPlayerWalking(game: Game): boolean {
    return game.world.player.activity === "walking";
}

export function isPlayerWithin(game: Game, point: Point, radius: number): boolean {
    const { x, z } = game.world.player;
    return isWithin(x, z, point, radius);
}

/** Interaction systems report work; walking keeps priority for animation. */
export function markPlayerBusy(game: Game, activity: Exclude<PlayerActivity, "walking">): void {
    if (game.world.player.activity === "idle") game.world.player.activity = activity;
}

/** Moving less than this share of a full step's walk counts as held in place. */
const HELD_SHARE = 0.35;

/**
 * The player stays put this step: standing still, or walking into something solid (a tree)
 * and getting nowhere.
 */
export function isPlayerHeldInPlace(game: Game): boolean {
    const { x, z, prevX, prevZ } = game.world.player;
    return Math.hypot(x - prevX, z - prevZ) < BALANCE.player.walkSpeed * STEP_SECONDS * HELD_SHARE;
}

/**
 * Work done against something the player may be pushing into (chopping a tree): while held in
 * place, marks the activity even over walking, and turns the player to `point`.
 */
export function markPlayerWorkingAt(
    game: Game,
    activity: Exclude<PlayerActivity, "walking">,
    point: Point,
): void {
    if (!isPlayerHeldInPlace(game)) return;
    game.world.player.activity = activity;
    faceTowards(game.world.player, point);
}

/** Turns the player towards a point while they stand still and work. */
export function facePlayerTowards(game: Game, point: Point): void {
    if (!isPlayerWalking(game)) faceTowards(game.world.player, point);
}
