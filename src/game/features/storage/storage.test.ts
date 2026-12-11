import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { addResource, getCount, getLimit } from "@/game/features/inventory";
import { setMoveIntent } from "@/game/features/player";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, AWAY, placePlayer, reachLevel2 } from "@/game/root/simulate";
import type { Game } from "@/game/state/game";
import { storesResource } from ".";

const { dropPad, takePads, woodPiles, woodPileHalfWidth } = MAP.storage;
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
        expect(getLimit(state, "storage", "log")).toBe(100);
        expect(getLimit(state, "storage", "plank")).toBe(200);
    });

    it("unloads everything carried that it keeps on the drop plate", () => {
        const game = createGame();
        addResource(game, "player", "fish", 2);
        addResource(game, "player", "log", 3);
        standOn(game, dropPad, 5);
        expect(count(game, "storage", "fish")).toBe(2);
        expect(count(game, "player", "log")).toBe(3); // level 1 keeps no logs

        reachLevel2(game);
        standOn(game, dropPad, 3);
        expect(count(game, "storage", "log")).toBe(3);
        expect(count(game, "player", "log")).toBe(0);
    });

    it("hands out each good on its own take plate, once it keeps that good", () => {
        const game = createGame();
        reachLevel2(game);
        addResource(game, "storage", "fish", 4);
        addResource(game, "storage", "log", 4);
        addResource(game, "storage", "plank", 4);
        standOn(game, takePads.log, 4);
        expect(count(game, "player", "log")).toBe(4);
        expect(count(game, "player", "fish")).toBe(0);
        standOn(game, takePads.plank, 4);
        expect(count(game, "player", "plank")).toBe(4);
        expect(count(game, "storage", "fish")).toBe(4);
    });

    it("has solid wood piles beside the take plates at level 2 only", () => {
        const start = { x: woodPiles.log.x + woodPileHalfWidth + 1, z: woodPiles.log.z };
        const walkWest = (game: Game) => {
            placePlayer(game, start);
            setMoveIntent(game, -1, 0);
            advanceSeconds(game, 1);
            return game.world.player.x;
        };
        const levelOne = createGame();
        expect(walkWest(levelOne)).toBeLessThan(woodPiles.log.x);
        const levelTwo = createGame();
        reachLevel2(levelTwo);
        expect(walkWest(levelTwo)).toBeGreaterThanOrEqual(
            woodPiles.log.x + woodPileHalfWidth + BALANCE.player.radius - 1e-6,
        );
    });
});
