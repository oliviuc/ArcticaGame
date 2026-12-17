import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { PRODUCTIONS } from "@/game/content/buildings";
import { acceptsResource, addResource, getCount } from "@/game/features/inventory";
import { createSave, parseSave } from "@/game/features/persistence";
import { canStartUnit, getProductionProgress, isProductionBuilt } from "@/game/features/production";
import { constrainToTerrain } from "@/game/features/terrain";
import { createMover } from "@/game/core/movement/mover";
import { createGame } from "@/game/root/createGame";
import {
    advanceSeconds,
    AWAY,
    placePlayer,
    reachCannery,
    reachGrill,
    reachLumberYard,
} from "@/game/root/simulate";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";

const count = (game: Game, inventory: InventoryId, resource: Parameters<typeof getCount>[2]) =>
    getCount(game.store.getState(), inventory, resource);

/** Long enough on a plate to start it and stream `units` across. */
const onPlate = (units: number) => BALANCE.padStartDelay + units * BALANCE.transfers.interval + 0.2;

describe("production", () => {
    it("stands only once built: the grill's basket takes meat, the storage steaks, the market sells them", () => {
        const game = createGame();
        reachLumberYard(game);
        const state = () => game.store.getState();
        expect(isProductionBuilt(state(), "grill")).toBe(false);
        expect(acceptsResource(state(), "building:grill", "meat")).toBe(false);
        expect(acceptsResource(state(), "storage", "steak")).toBe(false);
        expect(acceptsResource(state(), "market", "steak")).toBe(false);
        const obstacles = game.world.terrain.obstacles.length;

        const built = createGame();
        reachGrill(built);
        const state2 = () => built.store.getState();
        expect(isProductionBuilt(state2(), "grill")).toBe(true);
        expect(acceptsResource(state2(), "building:grill", "meat")).toBe(true);
        expect(acceptsResource(state2(), "storage", "steak")).toBe(true);
        expect(acceptsResource(state2(), "market", "steak")).toBe(true);
        expect(built.world.terrain.obstacles.length).toBe(obstacles + 1);
        // Customers never get raw meat or metal.
        for (const raw of ["meat", "metal"] as const) {
            expect(acceptsResource(state2(), "market", raw)).toBe(false);
            expect(acceptsResource(state2(), "storage", raw)).toBe(false);
        }
    });

    it("cooks the meat the player drops in, steak after steak", () => {
        const game = createGame();
        reachGrill(game);
        const steaks: number[] = [];
        game.events.on("productionFinished", (e) => steaks.push(e.amount));
        addResource(game, "player", "meat", 6);
        placePlayer(game, MAP.grill.dropPad);
        advanceSeconds(game, onPlate(6) + 6 * PRODUCTIONS.grill.seconds);
        expect(count(game, "player", "meat")).toBe(0);
        expect(count(game, "building:grill", "meat")).toBe(0);
        expect(count(game, "storage", "steak")).toBe(6);
        expect(steaks).toEqual([1, 1, 1, 1, 1, 1]);
        expect(getProductionProgress(game, "grill")).toBe(-1);
    });

    it("keeps cooking the basket's meat by itself once the player walks off", () => {
        const game = createGame();
        reachGrill(game);
        addResource(game, "player", "meat", 4);
        placePlayer(game, MAP.grill.dropPad);
        advanceSeconds(game, onPlate(4));
        expect(count(game, "player", "meat")).toBe(0);
        placePlayer(game, AWAY);
        advanceSeconds(game, PRODUCTIONS.grill.seconds * 4 + 0.2);
        expect(count(game, "storage", "steak")).toBe(4);
        expect(count(game, "building:grill", "meat")).toBe(0);
        expect(getProductionProgress(game, "grill")).toBe(-1);
    });

    it("starts on meat put in its basket with nobody on its plate", () => {
        const game = createGame();
        reachGrill(game);
        placePlayer(game, AWAY);
        addResource(game, "building:grill", "meat", 1);
        advanceSeconds(game, 0.1);
        expect(getProductionProgress(game, "grill")).toBeGreaterThanOrEqual(0);
    });

    it("cans the fish and the metal dropped on its plate, never fish from the basket", () => {
        const game = createGame();
        reachCannery(game);
        addResource(game, "building:cannery", "metal", 4);
        // A basket full of fish is no use to it: the fish must be brought to its crate.
        addResource(game, "storage", "fish", 30);
        expect(canStartUnit(game.store.getState(), "cannery")).toBe(false);
        placePlayer(game, AWAY);
        advanceSeconds(game, 2);
        expect(count(game, "storage", "can")).toBe(0);
        expect(count(game, "storage", "fish")).toBe(30);

        // The plate takes both ingredients from the bag, and nothing else.
        addResource(game, "player", "fish", 3);
        addResource(game, "player", "metal", 2);
        addResource(game, "player", "log", 5);
        placePlayer(game, MAP.cannery.dropPad);
        advanceSeconds(game, onPlate(5) + 4 * PRODUCTIONS.cannery.seconds);
        expect(count(game, "player", "fish")).toBe(0);
        expect(count(game, "player", "metal")).toBe(0);
        expect(count(game, "player", "log")).toBe(5);
        expect(count(game, "storage", "can")).toBe(3);
        expect(count(game, "storage", "fish")).toBe(30);
        expect(count(game, "building:cannery", "fish")).toBe(0);
        expect(count(game, "building:cannery", "metal")).toBe(3);
        expect(acceptsResource(game.store.getState(), "market", "can")).toBe(true);
    });

    it("keeps its fish crate solid beside the machine", () => {
        const before = createGame();
        reachGrill(before);
        const game = createGame();
        reachCannery(game);
        expect(game.world.terrain.obstacles.length).toBe(before.world.terrain.obstacles.length + 2);
        const crate = MAP.cannery.fishCrate;
        const mover = createMover(crate.x, crate.z + 0.1);
        constrainToTerrain(game, mover, BALANCE.player.radius);
        expect(mover.z).toBeCloseTo(crate.z + crate.halfDepth + BALANCE.player.radius);
    });

    it("waits with a full storage of what it makes", () => {
        const game = createGame();
        reachGrill(game);
        addResource(game, "storage", "steak", 80);
        addResource(game, "building:grill", "meat", 3);
        placePlayer(game, MAP.grill.dropPad);
        advanceSeconds(game, 3);
        expect(count(game, "storage", "steak")).toBe(80);
        expect(count(game, "building:grill", "meat")).toBe(3);
    });

    it("keeps a save's buildings standing with what their hoppers and piles hold", () => {
        const game = createGame();
        reachCannery(game);
        addResource(game, "building:grill", "meat", 7);
        addResource(game, "building:cannery", "metal", 9);
        addResource(game, "building:cannery", "fish", 5);
        addResource(game, "storage", "steak", 11);
        addResource(game, "storage", "can", 12);
        addResource(game, "market", "steak", 3);
        const parsed = parseSave(JSON.parse(JSON.stringify(createSave(game.store.getState()))));
        if (!parsed.ok) throw new Error(parsed.reason);
        const restored = createGame({ save: parsed.save });
        const state = restored.store.getState();
        expect(isProductionBuilt(state, "grill")).toBe(true);
        expect(isProductionBuilt(state, "cannery")).toBe(true);
        expect(state.inventories["building:grill"].items.meat).toBe(7);
        expect(state.inventories["building:cannery"].items).toMatchObject({ metal: 9, fish: 5 });
        expect(state.inventories.storage.items).toMatchObject({ steak: 11, can: 12 });
        expect(state.inventories.market.items.steak).toBe(3);
        expect(acceptsResource(state, "market", "can")).toBe(true);
        expect(restored.world.terrain.obstacles.length).toBe(game.world.terrain.obstacles.length);
    });
});
