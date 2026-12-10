import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { BOOTH_IDS } from "@/game/content/buildings";
import { CASH_PILE_IDS, CASH_PILES, type CashPileId } from "@/game/content/cashPiles";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { MAP } from "@/game/content/map";
import { PURCHASES } from "@/game/content/purchases";
import type { Point } from "@/game/core/math/vec2";
import { getPileCash, getUncollectedCash } from "@/game/features/economy";
import { findFreeGatherSpot } from "@/game/features/gathering";
import { getCount, getFreeSpace } from "@/game/features/inventory";
import { boothInventoryId, getBoothPoints, getBoothRuntime } from "@/game/features/marketplace";
import { setMoveIntent } from "@/game/features/player";
import { getRemainingCost, isPurchaseAvailable, PURCHASE_IDS } from "@/game/features/purchases";
import type { Game } from "@/game/state/game";
import { createGame } from "./createGame";
import { STEP_SECONDS } from "./simulate";
import { stepGame } from "./createGame";

type Plan =
    | { kind: "fish" }
    | { kind: "sell"; booth: (typeof BOOTH_IDS)[number] }
    | { kind: "drop" }
    | { kind: "collect"; pile: CashPileId }
    | { kind: "buy"; purchase: (typeof PURCHASE_IDS)[number] };

function targetOf(game: Game, plan: Plan): Point {
    switch (plan.kind) {
        case "fish": {
            const spot = findFreeGatherSpot(game.store.getState());
            return spot ? GATHER_SPOTS[spot].position : MAP.storage.takePad;
        }
        case "sell":
            return getBoothPoints(plan.booth).operator;
        case "drop":
            return MAP.storage.dropPad;
        case "collect":
            return CASH_PILES[plan.pile].position;
        case "buy":
            return PURCHASES[plan.purchase].position;
    }
}

interface Rect {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
}

function grow(box: Rect, by: number): Rect {
    return { minX: box.minX - by, maxX: box.maxX + by, minZ: box.minZ - by, maxZ: box.maxZ + by };
}

/** Liang-Barsky: does the segment a→b pass through the box? */
function segmentHitsBox(a: Point, b: Point, box: Rect): boolean {
    let t0 = 0;
    let t1 = 1;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const edges: [number, number][] = [
        [-dx, a.x - box.minX],
        [dx, box.maxX - a.x],
        [-dz, a.z - box.minZ],
        [dz, box.maxZ - a.z],
    ];
    for (const [p, q] of edges) {
        if (p === 0) {
            if (q < 0) return false;
            continue;
        }
        const t = q / p;
        if (p < 0) t0 = Math.max(t0, t);
        else t1 = Math.min(t1, t);
        if (t0 > t1) return false;
    }
    return true;
}

/** Steers around buildings like a person would: head for the best free corner first. */
function nextWaypoint(game: Game, target: Point): Point {
    const player = game.world.player;
    for (const obstacle of game.world.terrain.obstacles) {
        const solid = grow(obstacle, BALANCE.player.radius + 0.1);
        if (!segmentHitsBox(player, target, solid)) continue;
        const ring = grow(obstacle, BALANCE.player.radius + 0.6);
        const corners: Point[] = [
            { x: ring.minX, z: ring.minZ },
            { x: ring.maxX, z: ring.minZ },
            { x: ring.minX, z: ring.maxZ },
            { x: ring.maxX, z: ring.maxZ },
        ];
        const cost = (c: Point) =>
            Math.hypot(c.x - player.x, c.z - player.z) + Math.hypot(target.x - c.x, target.z - c.z);
        // Prefer corners that can see the target, so the bot never oscillates between two.
        const seesTarget = (c: Point) => (segmentHitsBox(c, target, solid) ? 100 : 0);
        const reachable = corners
            .filter((c) => Math.hypot(c.x - player.x, c.z - player.z) > 0.3)
            .filter((c) => !segmentHitsBox(player, c, solid))
            .sort((a, b) => cost(a) + seesTarget(a) - (cost(b) + seesTarget(b)));
        if (reachable[0]) return reachable[0];
    }
    return target;
}

function fullestPile(game: Game): CashPileId | null {
    const state = game.store.getState();
    const piles = CASH_PILE_IDS.filter((pile) => getPileCash(state, pile) > 0);
    piles.sort((a, b) => getPileCash(state, b) - getPileCash(state, a));
    return piles[0] ?? null;
}

/**
 * A simple player: buys what it can afford, collects cash when that makes something
 * affordable, otherwise fishes and sells by hand (collecting on the way to the pond).
 * It skips the optional fisherman upgrades, so this measures the level's own route.
 */
function decide(game: Game): Plan {
    const state = game.store.getState();
    const available = PURCHASE_IDS.filter(
        (id) => PURCHASES[id].effect.kind !== "upgrade" && isPurchaseAvailable(state, id),
    ).sort((a, b) => getRemainingCost(state, a) - getRemainingCost(state, b));
    const affordable = available.filter((id) => state.economy.money >= getRemainingCost(state, id));
    if (affordable[0]) return { kind: "buy", purchase: affordable[0] };
    const pile = fullestPile(game);
    const cheapest = available[0];
    const wealth = state.economy.money + getUncollectedCash(state);
    if (pile && cheapest && wealth >= getRemainingCost(state, cheapest)) {
        return { kind: "collect", pile };
    }
    const carried = getCount(state, "player", "fish");
    const unstaffed = BOOTH_IDS.find(
        (b) => state.marketplace.built.includes(b) && !getBoothRuntime(game, b).staffed,
    );
    if (carried > 0) return unstaffed ? { kind: "sell", booth: unstaffed } : { kind: "drop" };
    if (unstaffed && getCount(state, boothInventoryId(unstaffed), "fish") > 0) {
        return { kind: "sell", booth: unstaffed };
    }
    return pile ? { kind: "collect", pile } : { kind: "fish" };
}

function isPlanDone(game: Game, plan: Plan): boolean {
    const state = game.store.getState();
    switch (plan.kind) {
        case "fish":
            return getFreeSpace(state, "player") === 0;
        case "sell":
            return (
                getCount(state, "player", "fish") === 0 &&
                getCount(state, boothInventoryId(plan.booth), "fish") === 0
            );
        case "drop":
            return getCount(state, "player", "fish") === 0 || getFreeSpace(state, "storage") === 0;
        case "collect":
            return getPileCash(state, plan.pile) === 0;
        case "buy":
            return !isPurchaseAvailable(state, plan.purchase) || state.economy.money === 0;
    }
}

describe("level 1 playthrough", () => {
    it("goes from zero money to a fully automated fishing business", () => {
        const game = createGame({ seed: 42 });
        const milestones: string[] = [];
        game.events.on("purchaseCompleted", ({ purchase }) =>
            milestones.push(`${purchase}@${Math.round(game.world.time)}s`),
        );
        let completedAt = -1;
        game.events.on("levelCompleted", () => (completedAt = game.world.time));

        let plan = decide(game);
        const limit = 20 * 60;
        while (completedAt < 0 && game.world.time < limit) {
            const target = targetOf(game, plan);
            const player = game.world.player;
            const waypoint = nextWaypoint(game, target);
            const dx = waypoint.x - player.x;
            const dz = waypoint.z - player.z;
            const distance = Math.hypot(target.x - player.x, target.z - player.z);
            if (distance > 0.25) setMoveIntent(game, dx, dz);
            else {
                setMoveIntent(game, 0, 0);
                if (isPlanDone(game, plan)) plan = decide(game);
            }
            stepGame(game, STEP_SECONDS);
        }

        const report = `completed at ${Math.round(completedAt)}s: ${milestones.join(", ")}`;
        expect(completedAt, report).toBeGreaterThan(0);
        // A tireless bot finishes in ~8 minutes; people take a bit longer (target 8-12).
        expect(completedAt, report).toBeGreaterThan(6 * 60);
        expect(completedAt, report).toBeLessThan(11 * 60);

        // Every dollar earned is in the wallet, on a pile, or was spent on a purchase.
        const final = game.store.getState();
        const spent = PURCHASE_IDS.reduce((sum, id) => sum + (final.purchases.paid[id] ?? 0), 0);
        expect(final.economy.money + getUncollectedCash(final) + spent).toBe(
            final.economy.totalEarned,
        );

        // Then it runs on its own: money keeps piling up at the booths with the player idle.
        setMoveIntent(game, 0, 0);
        const before = game.store.getState().economy;
        for (let i = 0; i < 120 * 20; i++) stepGame(game, STEP_SECONDS);
        const after = game.store.getState().economy;
        expect(after.totalEarned - before.totalEarned).toBeGreaterThan(200);
        expect(getUncollectedCash(game.store.getState())).toBeGreaterThan(200);
        expect(after.money).toBe(before.money); // nothing reaches the wallet uncollected
    });
});
