import { describe, expect, it } from "vitest";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { getCount } from "@/game/features/inventory";
import { getMoney } from "@/game/features/economy";
import { getPlayerCatchProgress, getPlayerReelStart, reel } from "@/game/features/gathering";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, placePlayer } from "@/game/root/simulate";

describe("skill chains", () => {
    it("scores the displayed marker between two fixed simulation steps", () => {
        const game = createGame();
        placePlayer(game, GATHER_SPOTS.dock_1.position);
        advanceSeconds(game, 0.66);
        // The zone starts between this step and the next: only the marker as drawn is in it.
        game.world.gathering.reelStart = getPlayerCatchProgress(game, 0.4);
        reel(game, 0.75);
        expect(getCount(game.store.getState(), "player", "fish")).toBe(BALANCE.player.reel.double);
    });
    it("pays a growing tip for pulls in a row and resets on a miss", () => {
        const game = createGame();
        placePlayer(game, GATHER_SPOTS.dock_1.position);
        advanceSeconds(game, STEP_SECONDS);
        for (let i = 0; i < 2; i++) {
            const target = getPlayerReelStart(game) + BALANCE.player.reel.width / 2;
            while (getPlayerCatchProgress(game) < target) advanceSeconds(game, STEP_SECONDS);
            reel(game);
        }
        expect(getMoney(game.store.getState())).toBe(1);
        expect(game.world.skillChain.chain).toBe(2);
        reel(game);
        expect(game.world.skillChain.chainUntil).toBe(0);
        advanceSeconds(game, BALANCE.player.fishingInterval);
        expect(getCount(game.store.getState(), "player", "fish")).toBe(5);
    });
});
