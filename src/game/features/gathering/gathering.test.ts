import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { getCount } from "@/game/features/inventory";
import { setMoveIntent } from "@/game/features/player";
import { hireWorker } from "@/game/features/staff";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, placePlayer } from "@/game/root/simulate";
import { findFreeGatherSpot, getPlayerFishingSpot, isGatherSpotFree } from ".";

function carried(game: ReturnType<typeof createGame>) {
    return getCount(game.store.getState(), "player", "fish");
}

describe("player fishing", () => {
    it("works at any dock whose fisherman isn't hired", () => {
        const game = createGame();
        placePlayer(game, GATHER_SPOTS.dock_3.position);
        advanceSeconds(game, BALANCE.player.fishingInterval * 2 + 0.1);
        expect(carried(game)).toBe(2);
        expect(getPlayerFishingSpot(game)).toBe("dock_3");
    });

    it("only works while standing still", () => {
        const game = createGame();
        const dock = GATHER_SPOTS.dock_2;
        placePlayer(game, dock.position);
        // Pushing towards the water keeps the player on the dock, but walking.
        setMoveIntent(game, dock.source.x - dock.position.x, dock.source.z - dock.position.z);
        advanceSeconds(game, BALANCE.player.fishingInterval * 3);
        expect(carried(game)).toBe(0);
        expect(getPlayerFishingSpot(game)).toBeNull();

        setMoveIntent(game, 0, 0);
        advanceSeconds(game, BALANCE.player.fishingInterval + 0.1);
        expect(carried(game)).toBe(1);
    });

    it("starts the catch over after moving", () => {
        const game = createGame();
        const dock = GATHER_SPOTS.dock_2;
        placePlayer(game, dock.position);
        advanceSeconds(game, BALANCE.player.fishingInterval * 0.8);
        setMoveIntent(game, dock.source.x - dock.position.x, dock.source.z - dock.position.z);
        advanceSeconds(game, 0.1);
        setMoveIntent(game, 0, 0);
        advanceSeconds(game, BALANCE.player.fishingInterval * 0.8);
        expect(carried(game)).toBe(0);
        advanceSeconds(game, BALANCE.player.fishingInterval * 0.3);
        expect(carried(game)).toBe(1);
    });

    it("stops at a dock once its fisherman is hired", () => {
        const game = createGame();
        hireWorker(game, "fisherman_1"); // works dock 4
        expect(isGatherSpotFree(game.store.getState(), "dock_4")).toBe(false);
        placePlayer(game, GATHER_SPOTS.dock_4.position);
        advanceSeconds(game, BALANCE.player.fishingInterval * 3);
        expect(carried(game)).toBe(0);
        expect(getPlayerFishingSpot(game)).toBeNull();
    });

    it("points the player at the free dock nearest the market, none once all are taken", () => {
        const game = createGame();
        expect(findFreeGatherSpot(game.store.getState())).toBe("dock_1");
        hireWorker(game, "fisherman_4"); // works dock 1
        expect(findFreeGatherSpot(game.store.getState())).toBe("dock_2");
        for (const worker of ["fisherman_1", "fisherman_2", "fisherman_3"] as const) {
            hireWorker(game, worker);
        }
        expect(findFreeGatherSpot(game.store.getState())).toBeNull();
    });
});
