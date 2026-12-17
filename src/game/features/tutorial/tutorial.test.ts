import { describe, expect, it } from "vitest";
import { CASH_PILES } from "@/game/content/cashPiles";
import { MAP } from "@/game/content/map";
import { PURCHASES } from "@/game/content/purchases";
import { BALANCE } from "@/game/content/balance";
import { depositCash, earnMoney } from "@/game/features/economy";
import { addResource, getCount } from "@/game/features/inventory";
import { createGame } from "@/game/root/createGame";
import { getForestTrees } from "@/game/features/terrain";
import { advanceSeconds, AWAY, placePlayer, reachLevel2 } from "@/game/root/simulate";
import {
    getTutorialTarget,
    viaGate,
    guideTarget,
    trailTarget,
    toggleProject,
    nextProject,
} from "@/game/features/tutorial";

describe("tutorial", () => {
    it("routes both ways through the north gate and releases the target after crossing", () => {
        const tree = { x: -13, z: -28 };
        const cabin = { x: 2, z: -1 };
        expect(viaGate(cabin, tree).x).toBeCloseTo(MAP.gate.northX);
        expect(viaGate(tree, cabin).x).toBeCloseTo(MAP.gate.northX);
        expect(viaGate({ x: MAP.gate.northX, z: -24 }, tree)).toEqual(tree);
        expect(viaGate({ x: MAP.gate.northX, z: -17 }, cabin)).toEqual(cabin);
    });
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

    it("offers projects without forcing the trail and retires the pin after purchase", () => {
        const game = createGame();
        game.store.setState({ tutorial: { step: "hire_fisherman" } });
        earnMoney(game, 200);
        placePlayer(game, PURCHASES.fisherman_1.position);
        advanceSeconds(game, 3);
        expect(nextProject(game.store.getState())?.[0]).toBe("salesperson_1");
        expect(trailTarget(game)).toBeNull();
        toggleProject(game);
        const seller = guideTarget(game);
        expect(seller).not.toBeNull();
        expect(trailTarget(game)).toEqual(seller);
        if (!seller) throw new Error("expected the seller's plate");
        placePlayer(game, seller);
        advanceSeconds(game, 3);
        expect(nextProject(game.store.getState())?.[0]).toBe("market_2");
        expect(trailTarget(game)).toBeNull();
        expect(guideTarget(game)).not.toEqual(seller);
    });

    it("points somewhere at every step until the tutorial is done", () => {
        const game = createGame();
        expect(getTutorialTarget(game)).not.toBeNull();
        game.store.setState({ tutorial: { step: "done" } });
        expect(getTutorialTarget(game)).toBeNull();
    });

    it("picks up at level 2: chop logs, bring them to the lumber yard's plot, then pay for it", () => {
        const game = createGame();
        placePlayer(game, AWAY);
        game.store.setState({ tutorial: { step: "done" } });
        advanceSeconds(game, 0.05);
        expect(game.store.getState().tutorial.step).toBe("done");

        reachLevel2(game);
        game.store.setState((s) => ({ economy: { ...s.economy, money: 0 } }));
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

        const plate = PURCHASES.lumber_yard;
        const needed = plate.materials?.amount ?? 0;
        const bag = BALANCE.player.carryPerGood;
        const step = () => game.store.getState().tutorial.step;
        // A full bag of logs: off to the plate with them, then back to the trees for the rest.
        addResource(game, "player", "log", bag);
        advanceSeconds(game, 0.05);
        expect(step()).toBe("deliver_logs");
        expect(getTutorialTarget(game)).toEqual(plate.position);
        for (let brought = 0; brought < needed; brought += bag) {
            addResource(
                game,
                "player",
                "log",
                bag - getCount(game.store.getState(), "player", "log"),
            );
            placePlayer(game, plate.position);
            advanceSeconds(
                game,
                BALANCE.purchases.holdSeconds + bag * BALANCE.transfers.interval + 0.3,
            );
            placePlayer(game, AWAY);
            advanceSeconds(game, 0.05);
            if (brought + bag < needed) {
                expect(step()).toBe("deliver_logs");
                expect(getTutorialTarget(game)).not.toEqual(plate.position); // a tree
            }
        }
        // All the logs are in: now the money, earned first.
        expect(step()).toBe("build_yard");
        expect(getTutorialTarget(game)).not.toEqual(plate.position);
        earnMoney(game, plate.cost);
        expect(getTutorialTarget(game)).toEqual(plate.position);
        placePlayer(game, plate.position);
        advanceSeconds(game, BALANCE.purchases.holdSeconds + BALANCE.purchases.fillSeconds + 0.5);
        // The yard stands: the tutorial is over for good.
        expect(step()).toBe("finished");
        expect(getTutorialTarget(game)).toBeNull();
    });

    it("sends the player to unload only once they can't carry another log", () => {
        const game = createGame();
        placePlayer(game, AWAY);
        game.store.setState({ tutorial: { step: "done" } });
        reachLevel2(game);
        advanceSeconds(game, 0.05);
        // A bag full of fish still has room for logs: keep chopping.
        addResource(game, "player", "fish", BALANCE.player.carryPerGood);
        expect(getTutorialTarget(game)).not.toEqual(MAP.storage.dropPad);
        expect(getTutorialTarget(game)).not.toEqual(PURCHASES.lumber_yard.position);
        // All the logs they can carry go to the lumber yard's plate.
        addResource(game, "player", "log", BALANCE.player.carryPerGood);
        expect(getTutorialTarget(game)).toEqual(PURCHASES.lumber_yard.position);
    });
});
