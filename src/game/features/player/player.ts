import { breakChain, rushing, dashCooldown } from "@/game/features/aurora";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { MAP } from "@/game/content/map";
import { RESOURCE_IDS } from "@/game/content/resources";
import type { Point } from "@/game/core/math/vec2";
import { isWithin } from "@/game/core/math/vec2";
import { beginStep, createMover, faceTowards, takeStride } from "@/game/core/movement/mover";
import { recordFrom } from "@/game/core/records";
import { fail, type Result } from "@/game/core/result";
import { createLimitedInventory, getLimit, setLimits } from "@/game/features/inventory";
import { constrainToTerrain } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { Inventory } from "@/game/state/gameState";
import type { PlayerActivity, PlayerWorld } from "@/game/state/gameWorld";

export const PLAYER_INVENTORY = "player" as const;

/** The player's bag: room for `perGood` of every good, each apart from the others. */
export function createPlayerInventory(perGood: number = BALANCE.player.carryPerGood): Inventory {
    return createLimitedInventory(recordFrom(RESOURCE_IDS, () => perGood));
}

/** A bigger backpack (a purchase): the bag takes `perGood` of every good. Never smaller. */
export function upgradeBag(
    game: Game,
    perGood: number,
): Result<"invalid_amount" | "below_contents" | "not_bigger"> {
    if (perGood <= getLimit(game.store.getState(), PLAYER_INVENTORY, "fish"))
        return fail("not_bigger");
    return setLimits(
        game,
        PLAYER_INVENTORY,
        recordFrom(RESOURCE_IDS, () => perGood),
    );
}

export function createPlayerWorld(atDocks = true): PlayerWorld {
    const { x, z } = atDocks ? MAP.arrival : MAP.playerSpawn;
    const dock = GATHER_SPOTS.dock_1.position;
    return {
        ...createMover(x, z, atDocks ? Math.atan2(dock.x - x, dock.z - z) : Math.PI),
        intentX: 0,
        intentZ: 0,
        dashAt: Number.NEGATIVE_INFINITY,
        dashHeading: 0,
        activity: "idle",
        pushX: 0,
        pushZ: 0,
        pushLeft: 0,
        health: HEALTH.max,
        hurtAt: Number.NEGATIVE_INFINITY,
        faintedUntil: 0,
    };
}

const HEALTH = BALANCE.player.health;
/** A bite bowls the player this far away from the biter, over this long. */
const HURT_PUSH = { distance: 1.3, seconds: 0.16 } as const;

/** The player is fainted (out of health), waiting to wake up at home. */
export function isPlayerFainted(game: Game): boolean {
    return game.world.player.faintedUntil > 0;
}

/** Health the player has left (`BALANCE.player.health.max` when unhurt). */
export function getPlayerHealth(game: Game): number {
    return game.world.player.health;
}

/**
 * Hurts the player by `amount` from `from` (a bear's bite): a little shove away from it, and at
 * no health left they faint. Nothing hurts a fainted player.
 */
export function damagePlayer(game: Game, amount: number, from: Point): void {
    const player = game.world.player;
    if (isPlayerFainted(game) || amount <= 0) return;
    player.health = Math.max(0, player.health - amount);
    player.hurtAt = game.world.time;
    const away = Math.hypot(player.x - from.x, player.z - from.z);
    const distance = away + HURT_PUSH.distance;
    pushPlayer(game, from, distance, HURT_PUSH.seconds);
    game.events.emit("playerHurt", {
        amount,
        health: player.health,
        fromX: from.x,
        fromZ: from.z,
    });
    if (player.health > 0) return;
    breakChain(game);
    player.dashAt = Number.NEGATIVE_INFINITY;
    player.faintedUntil = game.world.time + HEALTH.faintSeconds;
    player.pushLeft = 0;
    game.events.emit("playerFainted", { x: player.x, z: player.z });
}

/**
 * While fainted the player lies still; once the time is up they wake at home with full health.
 * Otherwise their health refills a while after the last hurt. Returns whether they are fainted.
 */
function stepHealth(game: Game, player: PlayerWorld, dt: number): boolean {
    if (player.faintedUntil > 0) {
        if (game.world.time < player.faintedUntil) return true;
        const { x, z } = MAP.playerSpawn;
        player.x = player.prevX = x;
        player.z = player.prevZ = z;
        player.heading = Math.PI;
        player.health = HEALTH.max;
        player.faintedUntil = 0;
        game.events.emit("playerRespawned", { x, z });
        return false;
    }
    if (game.world.time - player.hurtAt >= HEALTH.regenDelay) {
        player.health = Math.min(HEALTH.max, player.health + HEALTH.regenPerSecond * dt);
    }
    return false;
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

/** Start a short glide in the input direction, or straight ahead from a standstill. */
export function dash(game: Game): boolean {
    const p = game.world.player;
    if (isPlayerFainted(game) || game.world.time - p.dashAt < dashCooldown(game)) return false;
    p.dashAt = game.world.time;
    p.dashHeading =
        Math.hypot(p.intentX, p.intentZ) >= BALANCE.player.moveDeadzone
            ? Math.atan2(p.intentX, p.intentZ)
            : p.heading;
    game.events.emit("playerDashed", { heading: p.dashHeading });
    return true;
}

/** Only the moving portion of the dash carries an impact. */
export function isDashing(game: Game) {
    return game.world.time - game.world.player.dashAt <= BALANCE.player.dash.seconds + 1e-8;
}

/** First system each step: moves the player and resets their activity. */
export function playerMovementSystem(game: Game, dt: number): void {
    const player = game.world.player;
    beginStep(player);
    if (stepHealth(game, player, dt)) {
        player.activity = "fainted";
        return;
    }
    const pushed = stepPush(player, dt);
    const { speed } = BALANCE.player.dash;
    if (isDashing(game)) {
        player.activity = "walking";
        player.heading = player.dashHeading;
        // Keep every collision check as close together as on a normal walk.
        const steps = Math.ceil(speed / BALANCE.player.walkSpeed);
        const distance = (speed * dt) / steps;
        for (let i = 0; i < steps; i++) {
            player.x += Math.sin(player.heading) * distance;
            player.z += Math.cos(player.heading) * distance;
            constrainToTerrain(game, player, BALANCE.player.radius);
        }
        return;
    }
    const { intentX, intentZ } = player;
    const magnitude = Math.hypot(intentX, intentZ);
    if (magnitude < BALANCE.player.moveDeadzone) {
        player.activity = "idle";
        // The first step after setting off lands a half stride in, so walking answers at once.
        player.strideDistance = BALANCE.strideLength / 2;
        if (pushed) constrainToTerrain(game, player, BALANCE.player.radius);
        return;
    }
    const distance =
        BALANCE.player.walkSpeed * magnitude * dt * (rushing(game) ? BALANCE.aurora.speed : 1);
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

/** Work the player can be marked as doing (`markPlayerBusy`, `markPlayerWorkingAt`). */
type PlayerWork = Exclude<PlayerActivity, "walking" | "fainted">;

/** Interaction systems report work; walking keeps priority for animation. */
export function markPlayerBusy(game: Game, activity: PlayerWork): void {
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
export function markPlayerWorkingAt(game: Game, activity: PlayerWork, point: Point): void {
    if (!isPlayerHeldInPlace(game) || isPlayerFainted(game)) return;
    game.world.player.activity = activity;
    faceTowards(game.world.player, point);
}

/** Turns the player towards a point while they stand still and work. */
export function facePlayerTowards(game: Game, point: Point): void {
    if (!isPlayerWalking(game)) faceTowards(game.world.player, point);
}
