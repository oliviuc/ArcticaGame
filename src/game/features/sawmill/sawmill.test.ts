import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { SAWMILL } from "@/game/content/buildings";
import { MAP, toBuildingFrame } from "@/game/content/map";
import { PURCHASES } from "@/game/content/purchases";
import { earnMoney } from "@/game/features/economy";
import { addResource, getCount } from "@/game/features/inventory";
import { setMoveIntent } from "@/game/features/player";
import {
    getMaterialsBrought,
    getRemainingCost,
    getRemainingMaterials,
    isPurchaseAvailable,
} from "@/game/features/purchases";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, AWAY, placePlayer, reachLevel2 } from "@/game/root/simulate";
import type { ResourceId } from "@/game/content/resources";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";
import { isSawmillBuilt, SAWMILL_LOGS, SAWMILL_PLANKS } from ".";

const PLOT = PURCHASES.sawmill;
const LOGS_NEEDED = PLOT.materials?.amount ?? 0;

function levelTwo(): Game {
    const game = createGame();
    reachLevel2(game);
    return game;
}

/** A level 2 game with the sawmill built (paid and supplied through its plate). */
function withSawmill(): Game {
    const game = levelTwo();
    earnMoney(game, PLOT.cost);
    addResource(game, "site:sawmill", "log", LOGS_NEEDED - 1);
    addResource(game, "player", "log", 1);
    placePlayer(game, PLOT.position);
    advanceSeconds(game, BALANCE.purchases.holdSeconds + BALANCE.purchases.fillSeconds + 0.5);
    placePlayer(game, AWAY);
    advanceSeconds(game, 0.05);
    if (!isSawmillBuilt(game.store.getState())) throw new Error("sawmill not built");
    return game;
}

const count = (game: Game, inventory: InventoryId, resource: ResourceId) =>
    getCount(game.store.getState(), inventory, resource);

describe("sawmill construction", () => {
    it("is offered once the house is upgraded", () => {
        const game = createGame();
        expect(isPurchaseAvailable(game.store.getState(), "sawmill")).toBe(false);
        reachLevel2(game);
        expect(isPurchaseAvailable(game.store.getState(), "sawmill")).toBe(true);
    });

    it("takes the player's logs one by one, even with no money to pay", () => {
        const game = levelTwo();
        game.store.setState((s) => ({ economy: { ...s.economy, money: 0 } }));
        addResource(game, "player", "log", 6);
        addResource(game, "player", "fish", 2);
        placePlayer(game, PLOT.position);
        advanceSeconds(game, BALANCE.purchases.holdSeconds + 0.3);
        const state = game.store.getState();
        expect(getMaterialsBrought(state, "sawmill")).toBeGreaterThan(0);
        advanceSeconds(game, 1);
        expect(getMaterialsBrought(game.store.getState(), "sawmill")).toBe(6);
        expect(count(game, "player", "log")).toBe(0);
        expect(count(game, "player", "fish")).toBe(2); // only logs go in
        expect(getRemainingMaterials(game.store.getState(), "sawmill")).toBe(LOGS_NEEDED - 6);
        expect(isSawmillBuilt(game.store.getState())).toBe(false);
    });

    it("is built only once both the money and all the logs are in", () => {
        const game = levelTwo();
        earnMoney(game, PLOT.cost);
        placePlayer(game, PLOT.position);
        advanceSeconds(game, BALANCE.purchases.holdSeconds + BALANCE.purchases.fillSeconds + 0.5);
        let state = game.store.getState();
        expect(getRemainingCost(state, "sawmill")).toBe(0);
        expect(isSawmillBuilt(state)).toBe(false);
        expect(isPurchaseAvailable(state, "sawmill")).toBe(true);

        const completed: unknown[] = [];
        game.events.on("purchaseCompleted", (event) => completed.push(event));
        addResource(game, "player", "log", BALANCE.player.carryCapacity);
        placePlayer(game, AWAY);
        advanceSeconds(game, 0.05);
        // Three trips' worth of logs.
        for (let trip = 0; trip < 3; trip++) {
            placePlayer(game, PLOT.position);
            advanceSeconds(game, BALANCE.purchases.holdSeconds + 2);
            placePlayer(game, AWAY);
            advanceSeconds(game, 0.05);
            addResource(
                game,
                "player",
                "log",
                BALANCE.player.carryCapacity - count(game, "player", "log"),
            );
        }
        state = game.store.getState();
        expect(isSawmillBuilt(state)).toBe(true);
        expect(getMaterialsBrought(state, "sawmill")).toBe(LOGS_NEEDED);
        expect(isPurchaseAvailable(state, "sawmill")).toBe(false);
        expect(completed).toEqual([{ purchase: "sawmill" }]);
    });

    it("stands solid once built", () => {
        const game = withSawmill();
        const { center, halfDepth, plotPad } = MAP.sawmill;
        // Walk from the front straight at the sawmill (it stands turned, so along its own axis).
        placePlayer(game, plotPad);
        setMoveIntent(game, center.x - plotPad.x, center.z - plotPad.z);
        advanceSeconds(game, 2);
        // It never gets in (it may slide along the wall: the walls are a row of boxes), and stays
        // outside its footprint, measured in the sawmill's own turned frame.
        const { x, z } = toBuildingFrame(game.world.player, center, MAP.sawmill.angle);
        const inside = Math.abs(x) < MAP.sawmill.halfWidth && Math.abs(z) < halfDepth;
        expect(inside).toBe(false);
    });
});

describe("sawmill", () => {
    it("saws the logs dropped on its input plate into planks on its output plate", () => {
        const game = withSawmill();
        addResource(game, "player", "log", 3);
        placePlayer(game, MAP.sawmill.inputPad);
        advanceSeconds(game, BALANCE.padStartDelay + 0.5);
        expect(count(game, "player", "log")).toBe(0);
        placePlayer(game, AWAY);
        advanceSeconds(game, 3 * SAWMILL.sawSeconds + 0.1);
        expect(count(game, SAWMILL_LOGS, "log")).toBe(0);
        expect(count(game, SAWMILL_PLANKS, "plank")).toBe(3 * SAWMILL.planksPerLog);

        placePlayer(game, MAP.sawmill.outputPad);
        advanceSeconds(game, BALANCE.padStartDelay + 1);
        expect(count(game, "player", "plank")).toBe(3 * SAWMILL.planksPerLog);
        expect(count(game, SAWMILL_PLANKS, "plank")).toBe(0);
    });

    it("stops sawing while the output plate has no room", () => {
        const game = withSawmill();
        addResource(game, SAWMILL_PLANKS, "plank", SAWMILL.plankCapacity - 1);
        addResource(game, SAWMILL_LOGS, "log", 2);
        advanceSeconds(game, 3 * SAWMILL.sawSeconds);
        expect(count(game, SAWMILL_LOGS, "log")).toBe(2);
        expect(count(game, SAWMILL_PLANKS, "plank")).toBe(SAWMILL.plankCapacity - 1);
    });

    it("does nothing before it is built", () => {
        const game = levelTwo();
        addResource(game, "player", "log", 3);
        placePlayer(game, MAP.sawmill.inputPad);
        advanceSeconds(game, 2);
        expect(count(game, "player", "log")).toBe(3);
    });
});
