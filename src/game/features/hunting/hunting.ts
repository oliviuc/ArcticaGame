import { recordHarvest, skillHit } from "@/game/features/aurora";
import { BALANCE } from "@/game/content/balance";
import { MAP_LEVEL_IDS } from "@/game/content/mapLevels";
import { BEARS, type BearDef } from "@/game/content/wilds";
import type { Point } from "@/game/core/math/vec2";
import { addResource, getFreeSpaceFor } from "@/game/features/inventory";
import {
    damagePlayer,
    isDashing,
    isPlayerFainted,
    markPlayerWorkingAt,
    PLAYER_INVENTORY,
} from "@/game/features/player";
import {
    constrainWildlife,
    distanceFromSettlement,
    forestWildsUnlocked,
} from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";
import type { HuntingWorld } from "@/game/state/gameWorld";

const {
    bearHealth,
    hitSeconds,
    meatPerBear,
    reach,
    bearRadius,
    bodyRadius,
    fenceRadius,
    respawnSeconds,
    roam,
    knockback,
    dazeSeconds,
    aggroRadius,
    leash,
    chaseSpeed,
    returnSpeed,
    biteReach,
    biteSeconds,
    biteLand,
    lunge,
    biteDamage,
    restSeconds,
    missSeconds,
    meatFlight,
} = BALANCE.hunting;
const PLAYER_RADIUS = BALANCE.player.radius;

/** The most bears any map level has: the hunting state is sized once for all of them. */
export const MAX_BEARS = Math.max(...MAP_LEVEL_IDS.map((level) => BEARS[level].length));

/** Each bear starts its roaming loop somewhere else along it, so they never move in step. */
const ROAM_OFFSET = 4.3;
export function createHuntingWorld(): HuntingWorld {
    const roamClock = new Float64Array(MAX_BEARS);
    for (let i = 0; i < MAX_BEARS; i++) roamClock[i] = i * ROAM_OFFSET;
    return {
        health: new Uint8Array(MAX_BEARS).fill(bearHealth),
        respawnAt: new Float64Array(MAX_BEARS),
        hitAt: new Float64Array(MAX_BEARS).fill(Number.NEGATIVE_INFINITY),
        roam: roamClock,
        x: new Float64Array(MAX_BEARS).fill(Number.NaN),
        z: new Float64Array(MAX_BEARS).fill(Number.NaN),
        prevX: new Float64Array(MAX_BEARS).fill(Number.NaN),
        prevZ: new Float64Array(MAX_BEARS).fill(Number.NaN),
        heading: new Float64Array(MAX_BEARS),
        chasing: new Uint8Array(MAX_BEARS),
        bite: new Float64Array(MAX_BEARS),
        bitAt: new Float64Array(MAX_BEARS).fill(Number.NEGATIVE_INFINITY),
        restUntil: new Float64Array(MAX_BEARS),
        meatPops: 0,
        meatPopOf: 0,
        meatPopAt: 0,
        playerSwing: 0,
        playerBear: -1,
        playerBlockedFull: false,
    };
}

/** The current map level's bears, by index (about or not). */
export function getBears(game: Game): readonly BearDef[] {
    return BEARS[forestWildsUnlocked(game.store.getState()) ? 2 : 1];
}

/** The bear is in the woods (not knocked out). */
export function isBearAbout(game: Game, bear: number): boolean {
    return bear >= 0 && bear < getBears(game).length && game.world.hunting.health[bear] !== 0;
}

/**
 * Where a bear's roaming loop has it at a point of its clock: a figure-of-eight round its spot,
 * slowing almost to a stop twice a loop. Writes into `out` and returns it.
 */
export function bearPositionAt<T extends { x: number; z: number }>(
    bear: BearDef,
    clock: number,
    out: T,
): T {
    const angle = (clock / roam.seconds) * Math.PI * 2;
    const along = angle + 0.42 * Math.sin(2 * angle);
    const dx = (roam.size / 2) * Math.sin(along);
    const dz = (roam.size / 4) * Math.sin(2 * along);
    const c = Math.cos(bear.angle),
        s = Math.sin(bear.angle);
    out.x = bear.home.x + c * dx - s * dz;
    out.z = bear.home.z + s * dx + c * dz;
    return out;
}

const scratch = { x: 0, z: 0 };
const biteFrom = { x: 0, z: 0 };
/** A pounce that lands stops this far from the player's edge. */
const LANDING_GAP = 0.15;

/**
 * Where bear `index` of the current map level stands now (NaN before the hunting system first
 * places it). Writes into `out`.
 */
export function getBearPosition<T extends { x: number; z: number }>(
    game: Game,
    index: number,
    out: T,
): T {
    const world = game.world.hunting;
    out.x = world.x[index] ?? Number.NaN;
    out.z = world.z[index] ?? Number.NaN;
    return out;
}

/** The result of one step of swinging (`stepClub`). Reused; read it right after the call. */
export interface SwingResult {
    /** The target swung at (in reach), or -1. */
    target: number;
    /** Seconds into the swing after this step. */
    swing: number;
    /** A target is in reach but the bag has no room for what it gives. */
    blocked: boolean;
}

const swingResult: SwingResult = { target: -1, swing: 0, blocked: false };

/** The nearest bear about whose edge is within the club's reach of `from`'s edge, or -1. */
export function findBearInReach(game: Game, from: Point, radius: number): number {
    const bears = getBears(game);
    const health = game.world.hunting.health;
    let best = -1;
    let bestDistance = radius + reach + bearRadius;
    for (let i = 0; i < bears.length; i++) {
        if (health[i] === 0) continue;
        getBearPosition(game, i, scratch);
        const distance = Math.hypot(scratch.x - from.x, scratch.z - from.z);
        if (distance <= bestDistance) {
            bestDistance = distance;
            best = i;
        }
    }
    return best;
}

/** The bear about nearest to `from` (wherever it is), or -1 when none is. */
export function findNearestBear(game: Game, from: Point): number {
    const health = game.world.hunting.health;
    let best = -1;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let i = 0; i < getBears(game).length; i++) {
        if (health[i] === 0) continue;
        getBearPosition(game, i, scratch);
        const distance = Math.hypot(scratch.x - from.x, scratch.z - from.z);
        if (distance < bestDistance) {
            bestDistance = distance;
            best = i;
        }
    }
    return best;
}

function keepInWoods(game: Game, bear: number): void {
    const world = game.world.hunting;
    getBearPosition(game, bear, scratch);
    constrainWildlife(game, scratch, bodyRadius, fenceRadius);
    world.x[bear] = scratch.x;
    world.z[bear] = scratch.z;
}

/** Walks a bear up to `step` metres towards (`x`, `z`), turning that way. */
function walkTowards(world: HuntingWorld, bear: number, x: number, z: number, step: number) {
    const fromX = world.x[bear] ?? x;
    const fromZ = world.z[bear] ?? z;
    const dx = x - fromX;
    const dz = z - fromZ;
    const distance = Math.hypot(dx, dz);
    if (distance < 1e-6) return;
    const share = Math.min(1, step / distance);
    world.x[bear] = fromX + dx * share;
    world.z[bear] = fromZ + dz * share;
    world.heading[bear] = Math.atan2(dx, dz);
}

/** A bear is knocked out: its meat (what fits) goes into `inventory`; it comes back later. */
function knockOut(game: Game, bear: number, inventory: InventoryId, from: Point): void {
    const world = game.world.hunting;
    const amount = Math.min(meatPerBear, getFreeSpaceFor(game.store.getState(), inventory, "meat"));
    if (amount > 0) addResource(game, inventory, "meat", amount);
    world.health[bear] = 0;
    world.chasing[bear] = 0;
    world.bite[bear] = 0;
    world.respawnAt[bear] = game.world.time + respawnSeconds;
    if (inventory === PLAYER_INVENTORY && amount > 0) {
        world.meatPops = world.meatPopOf = amount;
        world.meatPopAt = game.world.time + meatFlight.first;
    }
    getBearPosition(game, bear, scratch);
    recordHarvest(game, inventory, "meat", amount);
    game.events.emit("bearKnockedOut", {
        bear,
        inventory,
        amount,
        x: scratch.x,
        z: scratch.z,
        fromX: from.x,
        fromZ: from.z,
    });
}

/**
 * A club blow from `from`: the bear is knocked back, out of any pounce it was rearing up for,
 * and, hit by the player, goes for them.
 */
function hitBear(
    game: Game,
    bear: number,
    inventory: InventoryId,
    from: Point,
    damage: number,
): void {
    const world = game.world.hunting;
    world.hitAt[bear] = game.world.time;
    world.bite[bear] = 0;
    world.health[bear] = Math.max(0, (world.health[bear] ?? 1) - damage);
    if (inventory === PLAYER_INVENTORY) world.chasing[bear] = 1;
    const x = world.x[bear] ?? from.x;
    const z = world.z[bear] ?? from.z;
    const away = Math.hypot(x - from.x, z - from.z) || 1;
    world.x[bear] = x + ((x - from.x) / away) * knockback;
    world.z[bear] = z + ((z - from.z) / away) * knockback;
    world.heading[bear] = Math.atan2(from.x - x, from.z - z);
    keepInWoods(game, bear);
    game.events.emit("bearHit", { bear, inventory, fromX: from.x, fromZ: from.z });
    if (world.health[bear] === 0) knockOut(game, bear, inventory, from);
}

/**
 * One step of the floating club, for the player or a hunter (`inventory`) standing at `from`
 * (`radius`: their size): a heavy swing at the nearest bear in reach while the bag has room for
 * its meat, every swing a hit, `bearHealth` hits a knockout. `swing` is the caller's timer.
 */
export function stepClub(
    game: Game,
    inventory: InventoryId,
    from: Point,
    radius: number,
    swing: number,
    dt: number,
): Readonly<SwingResult> {
    const target = findBearInReach(game, from, radius);
    swingResult.target = target;
    swingResult.blocked = false;
    swingResult.swing = 0;
    if (target < 0) return swingResult;
    if (getFreeSpaceFor(game.store.getState(), inventory, "meat") === 0) {
        swingResult.blocked = true;
        return swingResult;
    }
    let time = swing + dt;
    const impact =
        inventory === PLAYER_INVENTORY &&
        isDashing(game) &&
        (game.world.hunting.hitAt[target] ?? -Infinity) <= game.world.player.dashAt;
    if (impact || time >= hitSeconds) {
        time = impact ? 0 : time - hitSeconds;
        hitBear(game, target, inventory, from, impact ? BALANCE.skill.dashDamage : 1);
        if (impact) skillHit(game, "bear");
    }
    swingResult.swing = time;
    return swingResult;
}

/** The player is near bear `bear` in the woods: it goes (or keeps going) for them. */
function wantsPlayer(game: Game, world: HuntingWorld, bear: number, def: BearDef): boolean {
    if (isPlayerFainted(game)) return false;
    const player = game.world.player;
    if (
        Math.hypot(player.x - def.home.x, player.z - def.home.z) > leash ||
        distanceFromSettlement(2, player.x, player.z) <= 0
    )
        return false;
    if (world.chasing[bear] === 1) return true;
    const x = world.x[bear] ?? 0;
    const z = world.z[bear] ?? 0;
    return Math.hypot(player.x - x, player.z - z) <= aggroRadius;
}

/**
 * Goes for the player: up to `biteReach` of them, where it stops and rears up; once reared up
 * for `biteSeconds` it pounces at them, whether or not they are still there. It bites if they
 * are within `biteLand`, else it lands in the snow, winded.
 */
function chase(game: Game, world: HuntingWorld, bear: number, dt: number): void {
    const player = game.world.player;
    const x = world.x[bear] ?? player.x;
    const z = world.z[bear] ?? player.z;
    const away = Math.hypot(player.x - x, player.z - z);
    const gap = away - bearRadius - PLAYER_RADIUS;
    const reared = world.bite[bear] ?? 0;
    if (reared === 0 && gap > biteReach) {
        const step = Math.min(chaseSpeed * dt, gap - biteReach * 0.8);
        if (step > 0) walkTowards(world, bear, player.x, player.z, step);
        return;
    }
    // Rooted to the spot, turning to keep them in front of it.
    if (away > 1e-6) world.heading[bear] = Math.atan2(player.x - x, player.z - z);
    if (reared === 0) game.events.emit("bearRearing", { bear, x, z });
    if (reared + dt < biteSeconds) {
        world.bite[bear] = reared + dt;
        return;
    }
    const lands = gap <= biteLand;
    // The pounce carries it up to their side, or as far as it goes.
    const leap = Math.min(lunge, Math.max(0, gap - LANDING_GAP));
    const heading = world.heading[bear] ?? 0;
    const landX = x + Math.sin(heading) * leap;
    const landZ = z + Math.cos(heading) * leap;
    world.x[bear] = landX;
    world.z[bear] = landZ;
    world.bite[bear] = 0;
    world.bitAt[bear] = game.world.time;
    world.restUntil[bear] = game.world.time + (lands ? restSeconds : missSeconds);
    if (!lands) {
        game.events.emit("bearMissed", { bear, x: landX, z: landZ });
        return;
    }
    game.events.emit("bearBit", { bear, x: landX, z: landZ });
    biteFrom.x = landX;
    biteFrom.z = landZ;
    damagePlayer(game, biteDamage, biteFrom);
}

/** Walks a bear back to its loop, then along it. */
function wander(world: HuntingWorld, bear: number, def: BearDef, dt: number): void {
    world.bite[bear] = 0;
    const clock = world.roam[bear] ?? 0;
    // Move the destination even when a trunk blocks the direct path.
    world.roam[bear] = clock + dt;
    bearPositionAt(def, clock + dt, scratch);
    walkTowards(world, bear, scratch.x, scratch.z, returnSpeed * dt);
}

/** Puts a bear on its loop, as when it first appears or comes back. */
function place(world: HuntingWorld, bear: number, def: BearDef): void {
    bearPositionAt(def, world.roam[bear] ?? 0, scratch);
    world.x[bear] = world.prevX[bear] = scratch.x;
    world.z[bear] = world.prevZ[bear] = scratch.z;
    world.chasing[bear] = 0;
    world.bite[bear] = 0;
    world.restUntil[bear] = 0;
}

/**
 * Bears roam their loops; one the player comes near in the woods goes for them, rearing up and
 * pouncing until they leave or faint; a hit one is knocked back and stands dazed a moment, one
 * that just pounced catches its breath; knocked-out ones come back once their time is up.
 */
function stepBears(game: Game, world: HuntingWorld, dt: number): void {
    const now = game.world.time;
    const bears = getBears(game);
    for (let i = 0; i < bears.length; i++) {
        const def = bears[i];
        if (!def) continue;
        if (Number.isNaN(world.x[i] ?? Number.NaN)) {
            place(world, i, def);
            keepInWoods(game, i);
        }
        world.prevX[i] = world.x[i] ?? 0;
        world.prevZ[i] = world.z[i] ?? 0;
        if (world.health[i] === 0) {
            if (now < (world.respawnAt[i] ?? 0)) continue;
            world.health[i] = bearHealth;
            place(world, i, def);
            keepInWoods(game, i);
            game.events.emit("bearReturned", { bear: i });
            continue;
        }
        if (now - (world.hitAt[i] ?? Number.NEGATIVE_INFINITY) < dazeSeconds) continue;
        if (now < (world.restUntil[i] ?? 0)) continue;
        world.chasing[i] = wantsPlayer(game, world, i, def) ? 1 : 0;
        if (world.chasing[i] === 1) chase(game, world, i, dt);
        else wander(world, i, def, dt);
        keepInWoods(game, i);
    }
}

/** Announces each piece of the player's last knockout as its flight lands in their bag. */
function stepMeatPops(game: Game, world: HuntingWorld): void {
    while (world.meatPops > 0 && game.world.time >= world.meatPopAt) {
        const index = world.meatPopOf - world.meatPops;
        world.meatPops--;
        world.meatPopAt += meatFlight.apart;
        game.events.emit("meatLanded", { index, amount: world.meatPopOf });
    }
}

/**
 * Bears roam the forest and fight the player; the player's club swings at the nearest one in
 * reach (map level 2). Runs before the hunters (staff), who swing at the same bears.
 */
export function huntingSystem(game: Game, dt: number): void {
    const world = game.world.hunting;
    if (getBears(game).length === 0) return;
    stepBears(game, world, dt);
    stepMeatPops(game, world);
    if (isPlayerFainted(game)) {
        world.playerSwing = 0;
        world.playerBear = -1;
        world.playerBlockedFull = false;
        return;
    }
    const player = game.world.player;
    const result = stepClub(game, PLAYER_INVENTORY, player, PLAYER_RADIUS, world.playerSwing, dt);
    world.playerSwing = result.swing;
    world.playerBear = result.blocked ? -1 : result.target;
    const blocked = result.blocked;
    if (blocked && !world.playerBlockedFull) {
        game.events.emit("inventoryFull", { inventory: PLAYER_INVENTORY });
    }
    world.playerBlockedFull = blocked;
    if (world.playerBear >= 0) {
        markPlayerWorkingAt(game, "hunting", getBearPosition(game, world.playerBear, scratch));
    }
}

/** The bear the player's club is swinging at, or -1. */
export function getPlayerHuntTarget(game: Game): number {
    return game.world.hunting.playerBear;
}

/** 0..1 through the player's current swing. */
export function getPlayerClubSwing(game: Game): number {
    return game.world.hunting.playerSwing / hitSeconds;
}

/** The player stands by a bear but carries all the meat they can. */
export function isPlayerHuntBlocked(game: Game): boolean {
    return game.world.hunting.playerBlockedFull;
}
