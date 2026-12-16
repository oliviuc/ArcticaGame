import { STEP_SECONDS } from "@/game/content/balance";
import type { BoothId } from "@/game/content/buildings";
import { PURCHASES, type PurchaseId } from "@/game/content/purchases";
import type { Point } from "@/game/core/math/vec2";
import { earnMoney } from "@/game/features/economy";
import { addResource, getCount, siteInventoryId } from "@/game/features/inventory";
import { getBoothPoints } from "@/game/features/marketplace";
import { payTowardsPurchase } from "@/game/features/purchases";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";
import { stepGame } from "./createGame";

/** Shortcuts for tests and tools only: gameplay walks, steps and reads through the systems. */

/** A spot near the base that is clear of every pad, pile, dock and counter. */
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
    placePlayer(game, getBoothPoints(game.store.getState().terrain.level, booth).operator);
}

/** Fish held by an inventory. */
export function fishIn(game: Game, inventory: InventoryId): number {
    return getCount(game.store.getState(), inventory, "fish");
}

/**
 * Buys the house upgrade (on top of a paid first fisherman), so the map, the storage and the
 * market grow to level 2 as in play. Leaves the wallet as it was.
 */
export function reachLevel2(game: Game): void {
    const { paid } = game.store.getState().purchases;
    game.store.setState({
        purchases: { paid: { ...paid, fisherman_1: PURCHASES.fisherman_1.cost } },
    });
    const cost = PURCHASES.house_level_2.cost;
    earnMoney(game, cost);
    const result = payTowardsPurchase(game, "house_level_2", cost);
    if (!result.ok) throw new Error(`house upgrade failed: ${result.reason}`);
}

/**
 * On top of `reachLevel2`, builds the lumber yard (its logs on the plot, then its price), so
 * the log crib and the lumber camp stand as in play. Leaves the wallet as it was.
 */
export function reachLumberYard(game: Game): void {
    reachLevel2(game);
    construct(game, "lumber_yard");
}

/** Brings a construction's materials to its plot and pays its price, as in play. */
function construct(game: Game, purchase: PurchaseId): void {
    const { cost, materials, effect } = PURCHASES[purchase];
    if (materials && effect.kind === "construct")
        addResource(game, siteInventoryId(effect.building), materials.resource, materials.amount);
    earnMoney(game, cost);
    const result = payTowardsPurchase(game, purchase, cost);
    if (!result.ok) throw new Error(`${purchase} failed: ${result.reason}`);
}

/**
 * On top of `reachLumberYard`, builds the grill: it stands, its crate takes meat and the storage
 * keeps steaks. Leaves the wallet as it was.
 */
export function reachGrill(game: Game): void {
    reachLumberYard(game);
    construct(game, "grill");
}

/**
 * On top of `reachGrill`, builds the cannery: it stands, its hopper takes metal and the storage
 * keeps cans. Leaves the wallet as it was.
 */
export function reachCannery(game: Game): void {
    reachGrill(game);
    construct(game, "cannery");
}
