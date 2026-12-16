import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { getMoney } from "@/game/features/economy";
import { findFreeGatherSpot } from "@/game/features/gathering";
import { hireWorker } from "@/game/features/staff";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, placePlayer, reachCannery, reachLevel2 } from "@/game/root/simulate";
import { currentTrail, dashCooldown, recordHarvest, rushing } from "@/game/features/aurora";

describe("Aurora Rush", () => {
    it("only credits hand gathering in the expanded village and lets the burst expire", () => {
        const game = createGame();
        recordHarvest(game, "player", "fish", 4);
        reachLevel2(game);
        recordHarvest(game, "worker:fisherman_1", "fish", 4);
        expect(game.world.aurora.charge).toBe(0);
        recordHarvest(game, "player", "log", 10);
        recordHarvest(game, "player", "fish", 3);
        expect(game.world.aurora.charge).toBe(1);
        expect(game.world.aurora.collected).toBe(0);
        expect(getMoney(game.store.getState())).toBe(BALANCE.aurora.reward);
        expect(rushing(game)).toBe(true);
        expect(dashCooldown(game)).toBe(BALANCE.player.dash.cooldown / 2);
        advanceSeconds(game, BALANCE.aurora.duration + 0.05);
        expect(rushing(game)).toBe(false);
        expect(dashCooldown(game)).toBe(BALANCE.player.dash.cooldown);
    });
    it("keeps the full loop playable even after all three docks are staffed", () => {
        const game = createGame();
        for (const id of ["fisherman_1", "fisherman_2", "fisherman_3"] as const)
            hireWorker(game, id);
        expect(findFreeGatherSpot(game.store.getState())).toBeNull();
        reachCannery(game);
        expect(findFreeGatherSpot(game.store.getState())).toBe("pier");
        placePlayer(game, GATHER_SPOTS.pier.position);
        advanceSeconds(game, BALANCE.player.fishingInterval * 8 + 0.1);
        expect(currentTrail(game).resource).toBe("log");
        expect(getMoney(game.store.getState())).toBe(BALANCE.aurora.trailPrize);
        recordHarvest(game, "player", "log", 10);
        recordHarvest(game, "player", "meat", 6);
        recordHarvest(game, "player", "metal", 6);
        expect(game.world.aurora.trail).toBe(4);
        expect(currentTrail(game).resource).toBe("fish");
        expect(getMoney(game.store.getState())).toBe(
            4 * BALANCE.aurora.trailPrize + 3 * BALANCE.aurora.reward,
        );
    });
});
