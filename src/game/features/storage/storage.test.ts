import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { MAP, toBuildingFrame } from "@/game/content/map";
import { addResource, getCount, getLimit } from "@/game/features/inventory";
import { setMoveIntent } from "@/game/features/player";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, AWAY, placePlayer, reachLevel2 } from "@/game/root/simulate";
import type { Game } from "@/game/state/game";
import { storesResource } from ".";

const { dropPad } = MAP.storage;
const yard = MAP.woodYard;
const count = (game: Game, inventory: "player" | "storage", resource: "fish" | "log" | "plank") =>
    getCount(game.store.getState(), inventory, resource);

/** Stands on a pad long enough to move `units` one by one. */
function standOn(game: Game, pad: { x: number; z: number }, units: number): void {
    placePlayer(game, pad);
    advanceSeconds(game, BALANCE.padStartDelay + units * BALANCE.transfers.interval + 0.2);
    placePlayer(game, AWAY);
    advanceSeconds(game, 0.05);
}

describe("storage", () => {
    it("keeps only fish until the map grows, then logs and planks too", () => {
        const game = createGame();
        expect(storesResource(game.store.getState(), "log")).toBe(false);
        reachLevel2(game);
        const state = game.store.getState();
        expect(getLimit(state, "storage", "fish")).toBe(100);
        expect(getLimit(state, "storage", "log")).toBe(200);
        expect(getLimit(state, "storage", "plank")).toBe(200);
    });

    it("unloads fish at the shelter and wood at the yard, each on its own drop plate", () => {
        const game = createGame();
        addResource(game, "player", "fish", 2);
        addResource(game, "player", "log", 3);
        standOn(game, dropPad, 5);
        expect(count(game, "storage", "fish")).toBe(2);
        expect(count(game, "player", "log")).toBe(3); // level 1 keeps no logs

        reachLevel2(game);
        addResource(game, "player", "fish", 2);
        standOn(game, dropPad, 5);
        expect(count(game, "player", "log")).toBe(3); // the shelter takes only fish
        expect(count(game, "storage", "fish")).toBe(4);

        addResource(game, "player", "fish", 1);
        standOn(game, yard.dropPad, 3);
        expect(count(game, "storage", "log")).toBe(3);
        expect(count(game, "player", "log")).toBe(0);
        expect(count(game, "player", "fish")).toBe(1); // the yard takes only wood
    });

    it("hands out each good on its own take plate, once it keeps that good", () => {
        const game = createGame();
        reachLevel2(game);
        addResource(game, "storage", "fish", 4);
        addResource(game, "storage", "log", 4);
        addResource(game, "storage", "plank", 4);
        standOn(game, yard.takePads.log, 4);
        expect(count(game, "player", "log")).toBe(4);
        expect(count(game, "player", "fish")).toBe(0);
        standOn(game, yard.takePads.plank, 4);
        expect(count(game, "player", "plank")).toBe(4);
        expect(count(game, "storage", "fish")).toBe(4);
    });

    it("has a solid fenced wood yard by the sawmill at level 2", () => {
        const game = createGame();
        reachLevel2(game);
        // From the front of the yard (it stands turned), walk straight at its middle.
        const start = yard.dropPad;
        placePlayer(game, start);
        setMoveIntent(game, yard.center.x - start.x, yard.center.z - start.z);
        advanceSeconds(game, 2);
        const { x, z } = toBuildingFrame(game.world.player, yard.center, yard.angle);
        expect(Math.abs(x) < yard.halfWidth && Math.abs(z) < yard.halfDepth).toBe(false);
        expect(z).toBeGreaterThan(0.3);
    });
});
