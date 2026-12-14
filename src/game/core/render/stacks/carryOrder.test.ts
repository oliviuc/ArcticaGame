import { describe, expect, it } from "vitest";
import { addResource, removeResource } from "@/game/features/inventory";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { createGame } from "@/game/root/createGame";
import { getCarryOrder } from "./carryOrder";

describe("carry order", () => {
    it("stacks goods on the back in the order they were picked up", () => {
        const game = createGame();
        expect(getCarryOrder(game, PLAYER_INVENTORY)).toEqual([]);
        // The back stack reads the order every frame, so each pickup is seen as it happens.
        addResource(game, PLAYER_INVENTORY, "log", 2);
        expect(getCarryOrder(game, PLAYER_INVENTORY)).toEqual(["log"]);
        addResource(game, PLAYER_INVENTORY, "fish", 3);
        expect(getCarryOrder(game, PLAYER_INVENTORY)).toEqual(["log", "fish"]);
        // More of a good already carried keeps its place.
        addResource(game, PLAYER_INVENTORY, "log", 1);
        expect(getCarryOrder(game, PLAYER_INVENTORY)).toEqual(["log", "fish"]);
    });

    it("drops a good emptied out, and puts it on top when picked up again", () => {
        const game = createGame();
        addResource(game, PLAYER_INVENTORY, "fish", 2);
        getCarryOrder(game, PLAYER_INVENTORY);
        addResource(game, PLAYER_INVENTORY, "log", 2);
        expect(getCarryOrder(game, PLAYER_INVENTORY)).toEqual(["fish", "log"]);
        removeResource(game, PLAYER_INVENTORY, "fish", 2);
        expect(getCarryOrder(game, PLAYER_INVENTORY)).toEqual(["log"]);
        addResource(game, PLAYER_INVENTORY, "fish", 1);
        expect(getCarryOrder(game, PLAYER_INVENTORY)).toEqual(["log", "fish"]);
    });

    it("puts goods it first sees together (after a load) in content order", () => {
        const game = createGame();
        addResource(game, PLAYER_INVENTORY, "log", 2);
        addResource(game, PLAYER_INVENTORY, "fish", 3);
        expect(getCarryOrder(game, PLAYER_INVENTORY)).toEqual(["fish", "log"]);
    });

    it("keeps each game's carriers apart", () => {
        const first = createGame();
        const second = createGame();
        addResource(first, PLAYER_INVENTORY, "fish", 1);
        expect(getCarryOrder(first, PLAYER_INVENTORY)).toEqual(["fish"]);
        expect(getCarryOrder(second, PLAYER_INVENTORY)).toEqual([]);
    });
});
