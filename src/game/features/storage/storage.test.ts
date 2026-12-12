import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { PURCHASES } from "@/game/content/purchases";
import { earnMoney } from "@/game/features/economy";
import { addResource, getCount, getLimit } from "@/game/features/inventory";
import { setMoveIntent } from "@/game/features/player";
import { createGame } from "@/game/root/createGame";
import {
    advanceSeconds,
    AWAY,
    placePlayer,
    reachLevel2,
    reachLumberYard,
} from "@/game/root/simulate";
import type { Game } from "@/game/state/game";
import { hasWoodYard, storesResource } from "@/game/features/storage";

const { dropPad } = MAP.storage;
const yard = MAP.woodYard;
const count = (game: Game, inventory: "player" | "storage", resource: "fish" | "log") =>
    getCount(game.store.getState(), inventory, resource);

/** Stands on a pad long enough to move `units` one by one. */
function standOn(game: Game, pad: { x: number; z: number }, units: number): void {
    placePlayer(game, pad);
    advanceSeconds(game, BALANCE.padStartDelay + units * BALANCE.transfers.interval + 0.2);
    placePlayer(game, AWAY);
    advanceSeconds(game, 0.05);
}

describe("storage", () => {
    it("keeps only fish until the lumber yard is built at level 2, then 500 logs too", () => {
        const game = createGame();
        expect(storesResource(game.store.getState(), "log")).toBe(false);
        reachLevel2(game);
        expect(storesResource(game.store.getState(), "log")).toBe(false);
        expect(hasWoodYard(game.store.getState())).toBe(false);
        // Building the yard (logs and money on its plate) opens the log crib.
        const yardMaterials = PURCHASES.lumber_yard.materials?.amount ?? 0;
        addResource(game, "player", "log", BALANCE.player.carryCapacity);
        earnMoney(game, PURCHASES.lumber_yard.cost);
        for (let brought = 0; brought < yardMaterials; brought += BALANCE.player.carryCapacity) {
            addResource(
                game,
                "player",
                "log",
                BALANCE.player.carryCapacity - count(game, "player", "log"),
            );
            standOn(game, PURCHASES.lumber_yard.position, BALANCE.player.carryCapacity + 10);
        }
        const state = game.store.getState();
        expect(hasWoodYard(state)).toBe(true);
        expect(getLimit(state, "storage", "fish")).toBe(100);
        expect(getLimit(state, "storage", "log")).toBe(500);
    });

    it("unloads fish at the basket and logs at the crib, each on its own drop plate", () => {
        const game = createGame();
        addResource(game, "player", "fish", 2);
        addResource(game, "player", "log", 3);
        standOn(game, dropPad, 5);
        expect(count(game, "storage", "fish")).toBe(2);
        expect(count(game, "player", "log")).toBe(3); // level 1 keeps no logs

        reachLumberYard(game);
        addResource(game, "player", "fish", 2);
        standOn(game, dropPad, 5);
        expect(count(game, "player", "log")).toBe(3); // the basket takes only fish
        expect(count(game, "storage", "fish")).toBe(4);

        addResource(game, "player", "fish", 1);
        standOn(game, yard.dropPad, 3);
        expect(count(game, "storage", "log")).toBe(3);
        expect(count(game, "player", "log")).toBe(0);
        expect(count(game, "player", "fish")).toBe(1); // the crib takes only logs
    });

    it("hands out each good on its own take plate, once it keeps that good", () => {
        const game = createGame();
        reachLumberYard(game);
        addResource(game, "storage", "fish", 4);
        addResource(game, "storage", "log", 4);
        standOn(game, yard.takePads.log, 4);
        expect(count(game, "player", "log")).toBe(4);
        expect(count(game, "player", "fish")).toBe(0);
        expect(count(game, "storage", "fish")).toBe(4);
    });

    it("has a solid log crib once the lumber yard is built", () => {
        const game = createGame();
        reachLumberYard(game);
        // From its drop plate, walk straight at its middle: the player stops at its front.
        const start = yard.dropPad;
        placePlayer(game, start);
        setMoveIntent(game, yard.center.x - start.x, yard.center.z - start.z);
        advanceSeconds(game, 2);
        const { x, z } = game.world.player;
        expect(
            Math.abs(x - yard.center.x) < yard.halfWidth &&
                Math.abs(z - yard.center.z) < yard.halfDepth,
        ).toBe(false);
        expect(z).toBeGreaterThan(yard.center.z + yard.halfDepth - 0.1);
    });
});
