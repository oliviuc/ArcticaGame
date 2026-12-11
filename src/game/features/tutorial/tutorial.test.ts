import { describe, expect, it } from "vitest";
import { CASH_PILES } from "@/game/content/cashPiles";
import { MAP } from "@/game/content/map";
import { PURCHASES } from "@/game/content/purchases";
import { TUTORIAL_LOGS } from "@/game/content/tutorial";
import { depositCash, earnMoney } from "@/game/features/economy";
import { addResource, removeResource } from "@/game/features/inventory";
import { createGame } from "@/game/root/createGame";
import { getForestTrees } from "@/game/features/terrain";
import { advanceSeconds, AWAY, placePlayer, reachLevel2 } from "@/game/root/simulate";
import { getTutorialTarget } from ".";

describe("tutorial", () => {
    it("asks the player to collect their first earnings before hiring", () => {
        const game = createGame();
        placePlayer(game, AWAY);
        addResource(game, "player", "fish", 1);
        advanceSeconds(game, 0.05);
        expect(game.store.getState().tutorial.step).toBe("sell_fish");

        depositCash(game, "market", 50); // the first sale
        advanceSeconds(game, 0.05);
        let state = game.store.getState();
        expect(state.tutorial.step).toBe("collect_cash");
        expect(getTutorialTarget(game)).toEqual(CASH_PILES.market.position);

        placePlayer(game, CASH_PILES.market.position);
        advanceSeconds(game, 0.05);
        state = game.store.getState();
        expect(state.tutorial.step).toBe("hire_fisherman");
    });

    it("points at uncollected cash when it would pay for the next hire", () => {
        const game = createGame();
        placePlayer(game, AWAY);
        game.store.setState({ tutorial: { step: "hire_fisherman" } });
        depositCash(game, "market", 20);
        // Not enough yet: keep earning (fish, since nothing is carried or stocked).
        expect(getTutorialTarget(game)).not.toEqual(CASH_PILES.market.position);
        depositCash(game, "market", 30);
        expect(getTutorialTarget(game)).toEqual(CASH_PILES.market.position);

        placePlayer(game, CASH_PILES.market.position);
        advanceSeconds(game, 1.5);
        expect(getTutorialTarget(game)).toEqual(PURCHASES.fisherman_1.position);
    });

    it("ends once the first fisherman is hired", () => {
        const game = createGame();
        placePlayer(game, AWAY);
        game.store.setState({ tutorial: { step: "hire_fisherman" } });
        earnMoney(game, PURCHASES.fisherman_1.cost);
        placePlayer(game, PURCHASES.fisherman_1.position);
        advanceSeconds(game, 3);
        expect(game.store.getState().tutorial.step).toBe("done");
        expect(getTutorialTarget(game)).toBeNull();
    });

    it("points somewhere at every step until the tutorial is done", () => {
        const game = createGame();
        expect(getTutorialTarget(game)).not.toBeNull();
        game.store.setState({ tutorial: { step: "done" } });
        expect(getTutorialTarget(game)).toBeNull();
    });

    it("picks up at level 2: chop six logs, then bring them to the sawmill's plot", () => {
        const game = createGame();
        placePlayer(game, AWAY);
        game.store.setState({ tutorial: { step: "done" } });
        advanceSeconds(game, 0.05);
        expect(game.store.getState().tutorial.step).toBe("done");

        reachLevel2(game);
        advanceSeconds(game, 0.05);
        expect(game.store.getState().tutorial.step).toBe("chop_logs");
        // The arrow stands beside the trunk of a tree.
        const target = getTutorialTarget(game);
        if (!target) throw new Error("no target");
        const nearest = Math.min(
            ...getForestTrees(game).map(
                (t) => Math.hypot(t.x - target.x, t.z - target.z) - t.radius,
            ),
        );
        expect(nearest).toBeCloseTo(0.45, 1);

        addResource(game, "player", "log", TUTORIAL_LOGS);
        advanceSeconds(game, 0.05);
        expect(game.store.getState().tutorial.step).toBe("deliver_logs");
        expect(getTutorialTarget(game)).toEqual(PURCHASES.sawmill.position);

        placePlayer(game, PURCHASES.sawmill.position);
        advanceSeconds(game, 2);
        expect(game.store.getState().tutorial.step).toBe("finished");
        expect(getTutorialTarget(game)).toBeNull();
    });

    it("sends the player to unload when their bag is too full to chop", () => {
        const game = createGame();
        placePlayer(game, AWAY);
        game.store.setState({ tutorial: { step: "done" } });
        reachLevel2(game);
        advanceSeconds(game, 0.05);
        addResource(game, "player", "fish", 10);
        expect(getTutorialTarget(game)).toEqual(MAP.storage.dropPad);
        // Logs in the bag go to the wood yard by the sawmill instead.
        removeResource(game, "player", "fish", 1);
        addResource(game, "player", "log", 1);
        expect(getTutorialTarget(game)).toEqual(MAP.woodYard.dropPad);
    });
});
