import { describe, expect, it } from "vitest";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { addResource, getCount } from "@/game/features/inventory";
import { getMoney } from "@/game/features/economy";
import { getPlayerCatchProgress, getPlayerReelStart, reel } from "@/game/features/gathering";
import { getBearPosition } from "@/game/features/hunting";
import { getRocks, getRockMetal } from "@/game/features/mining";
import { dash, setMoveIntent } from "@/game/features/player";
import { getForestTrees, isTreeStanding } from "@/game/features/terrain";
import { createGame } from "@/game/root/createGame";
import {
    advanceSeconds,
    placePlayer,
    reachCannery,
    reachGrill,
    reachLevel2,
} from "@/game/root/simulate";
import { boardPosition, currentOrder, dashCooldown, fillOrder, rushing } from "./index";

describe("town orders", () => {
    it("only takes the requested amount on an explicit delivery at the board", () => {
        const game = createGame();
        addResource(game, "player", "fish", 5);
        placePlayer(game, boardPosition);
        expect(fillOrder(game)).toBe(false);
        reachLevel2(game);
        placePlayer(game, { x: 0, z: 1 });
        expect(fillOrder(game)).toBe(false);
        placePlayer(game, boardPosition);
        advanceSeconds(game, 3);
        expect(getCount(game.store.getState(), "player", "fish")).toBe(5);
        expect(fillOrder(game)).toBe(true);
        expect(getCount(game.store.getState(), "player", "fish")).toBe(1);
        expect(currentOrder(game).resource).toBe("log");
        addResource(game, "player", "log", 4);
        expect(fillOrder(game)).toBe(false);
        expect(getCount(game.store.getState(), "player", "log")).toBe(4);
        expect(getMoney(game.store.getState())).toBe(36);
        addResource(game, "player", "log", 1);
        expect(fillOrder(game)).toBe(true);
        expect(currentOrder(game).resource).toBe("fish");
        expect(game.world.aurora.charge).toBe(0);
    });

    it("includes cooked goods once available and grants a feast every third delivery", () => {
        const game = createGame();
        reachCannery(game);
        placePlayer(game, boardPosition);
        let money = 0;
        for (const request of BALANCE.orders.requests) {
            expect(currentOrder(game)).toEqual(request);
            addResource(game, "player", request.resource, request.amount);
            expect(fillOrder(game)).toBe(true);
            money += request.price;
            if (request.resource === "steak") {
                expect(rushing(game)).toBe(true);
                money += BALANCE.orders.feastBonus;
            }
            expect(getMoney(game.store.getState())).toBe(money);
        }
        expect(currentOrder(game).resource).toBe("fish");
        advanceSeconds(game, BALANCE.aurora.duration + 0.1);
        expect(rushing(game)).toBe(false);
    });
});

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
        expect(game.world.aurora.chain).toBe(2);
        reel(game);
        expect(game.world.aurora.chainUntil).toBe(0);
        advanceSeconds(game, BALANCE.player.fishingInterval);
        expect(getCount(game.store.getState(), "player", "fish")).toBe(5);
    });

    it("cuts on impact and refunds cooldown for a follow-up dash", () => {
        const game = createGame();
        reachLevel2(game);
        const tree = getForestTrees(game)[0]!;
        placePlayer(game, { x: tree.x + tree.radius + 0.54, z: tree.z });
        setMoveIntent(game, -1, 0);
        dash(game);
        advanceSeconds(game, STEP_SECONDS);
        expect(isTreeStanding(game, 0)).toBe(false);
        // The logs of every tree in reach burst out onto the snow, to fly into the bag from there.
        expect(game.world.gathering.droppedLogs.length).toBeGreaterThanOrEqual(
            BALANCE.forest.logsPerTree,
        );
        expect(dashCooldown(game)).toBe(BALANCE.skill.impactCooldown);
        expect(dash(game)).toBe(false);
        advanceSeconds(game, BALANCE.skill.impactCooldown);
        expect(dash(game)).toBe(true);
        expect(dashCooldown(game)).toBe(BALANCE.player.dash.cooldown);
    });

    it.each([0, 9, 10])("chips only what fits when starting with %i metal", (start) => {
        const game = createGame();
        reachCannery(game);
        const index = getRocks(game).findIndex((p) => p.z < -25);
        const rock = getRocks(game)[index]!;
        if (start) addResource(game, "player", "metal", start);
        placePlayer(game, { x: rock.x + rock.radius + 0.7, z: rock.z });
        setMoveIntent(game, -1, 0);
        dash(game);
        advanceSeconds(game, STEP_SECONDS);
        const amount = Math.min(10 - start, BALANCE.mining.metalPerRock);
        expect(getCount(game.store.getState(), "player", "metal")).toBe(start + amount);
        expect(getRockMetal(game, index)).toBe(BALANCE.mining.metalPerRock - amount);
        expect(game.world.aurora.charge).toBe(amount * 2);
    });

    it("lands a single heavy hit per bear while passing through", () => {
        const game = createGame();
        reachGrill(game);
        advanceSeconds(game, 0.1);
        const at = getBearPosition(game, 0, { x: 0, z: 0 });
        placePlayer(game, { x: at.x + 1.6, z: at.z });
        setMoveIntent(game, -1, 0);
        dash(game);
        advanceSeconds(game, 0.2);
        expect(game.world.hunting.health[0]).toBe(
            BALANCE.hunting.bearHealth - BALANCE.skill.dashDamage,
        );
    });
});
