import { describe, expect, it } from "vitest";
import { CASH_PILES } from "@/game/content/cashPiles";
import { PURCHASES } from "@/game/content/purchases";
import { depositCash } from "@/game/features/economy";
import { addResource } from "@/game/features/inventory";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, placePlayer } from "@/game/root/simulate";
import { getTutorialHintStep, getTutorialTarget } from ".";

const AWAY = { x: 0, z: 0 };

describe("tutorial", () => {
    it("asks the player to collect their first earnings before hiring", () => {
        const game = createGame();
        placePlayer(game, AWAY);
        addResource(game, "player", "fish", 1);
        advanceSeconds(game, 0.05);
        expect(game.store.getState().tutorial.step).toBe("sell_fish");

        depositCash(game, "booth_1", 50); // the first sale
        advanceSeconds(game, 0.05);
        let state = game.store.getState();
        expect(state.tutorial.step).toBe("collect_cash");
        expect(getTutorialHintStep(state)).toBe("collect_cash");
        expect(getTutorialTarget(state)).toEqual(CASH_PILES.booth_1.position);

        placePlayer(game, CASH_PILES.booth_1.position);
        advanceSeconds(game, 0.05);
        state = game.store.getState();
        expect(state.tutorial.step).toBe("hire_fisherman");
    });

    it("points at uncollected cash when it would pay for the next hire", () => {
        const game = createGame();
        placePlayer(game, AWAY);
        game.store.setState({ tutorial: { step: "hire_fisherman" } });
        depositCash(game, "booth_1", 20);
        // Not enough yet: keep earning (fish, since nothing is carried or stocked).
        expect(getTutorialTarget(game.store.getState())).not.toEqual(CASH_PILES.booth_1.position);
        depositCash(game, "booth_1", 30);
        expect(getTutorialTarget(game.store.getState())).toEqual(CASH_PILES.booth_1.position);

        placePlayer(game, CASH_PILES.booth_1.position);
        advanceSeconds(game, 1.5);
        expect(getTutorialTarget(game.store.getState())).toEqual(PURCHASES.fisherman_1.position);
    });

    it("shows a hint for every step until the tutorial is done", () => {
        const game = createGame();
        expect(getTutorialHintStep(game.store.getState())).toBe("catch_fish");
        game.store.setState({ tutorial: { step: "done" } });
        expect(getTutorialHintStep(game.store.getState())).toBeNull();
        expect(getTutorialTarget(game.store.getState())).toBeNull();
    });
});
