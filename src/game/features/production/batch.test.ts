import { describe, it, expect } from "vitest";
import { MAP } from "@/game/content/map";
import { PRODUCTION_IDS, PRODUCTIONS, STORAGE } from "@/game/content/buildings";
import { addResource, getCount, hopperInventoryId } from "@/game/features/inventory";
import { createSave, parseSave } from "@/game/features/persistence";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, placePlayer, reachCannery, reachGrill } from "@/game/root/simulate";
import { getIngredients, nearbyBatch, tapBatch } from "./production";

describe("workshop timing", () => {
    it.each(PRODUCTION_IDS)(
        "accepts one perfect tap on the %s and saves a partially finished batch",
        (building) => {
            const game = createGame();
            reachCannery(game);
            const { output } = PRODUCTIONS[building];
            const hopper = hopperInventoryId(building);
            for (const resource of getIngredients(building)) addResource(game, hopper, resource, 1);
            placePlayer(game, MAP[building].dropPad);
            advanceSeconds(game, 0.8);
            expect(nearbyBatch(game)).toBe(building);
            tapBatch(game);
            tapBatch(game);
            expect(game.world.skillChain.chain).toBe(1);
            const parsed = parseSave(createSave(game.store.getState()));
            if (!parsed.ok) throw new Error(parsed.reason);
            const restored = createGame({ save: parsed.save });
            expect(restored.store.getState().batches[building]).toBe("hit");
            advanceSeconds(restored, 1.5);
            expect(getCount(restored.store.getState(), "storage", output)).toBe(2);
            advanceSeconds(restored, 2);
            expect(getCount(restored.store.getState(), "storage", output)).toBe(2);
        },
    );

    it("a miss cannot be retried and never costs the base steak", () => {
        const game = createGame();
        reachGrill(game);
        addResource(game, "building:grill", "meat", 1);
        placePlayer(game, MAP.grill.dropPad);
        advanceSeconds(game, 0.15);
        tapBatch(game);
        advanceSeconds(game, 0.65);
        tapBatch(game);
        expect(game.store.getState().batches.grill).toBe("miss");
        advanceSeconds(game, 0.5);
        expect(getCount(game.store.getState(), "storage", "steak")).toBe(1);
    });

    it("stacks Bounty with a skill hit and skips the prompt when storage cannot fit a bonus", () => {
        const game = createGame();
        reachGrill(game);
        const s = game.store.getState();
        game.store.setState({ freight: { ...s.freight, visited: [1] } });
        addResource(game, "storage", "steak", STORAGE.capacity.steak - 4);
        addResource(game, "building:grill", "meat", 2);
        placePlayer(game, MAP.grill.dropPad);
        advanceSeconds(game, 0.8);
        tapBatch(game);
        advanceSeconds(game, 0.6);
        expect(getCount(game.store.getState(), "storage", "steak")).toBe(
            STORAGE.capacity.steak - 1,
        );
        expect(nearbyBatch(game)).toBe(null);
        advanceSeconds(game, 1.2);
        expect(getCount(game.store.getState(), "storage", "steak")).toBe(STORAGE.capacity.steak);
    });
});
