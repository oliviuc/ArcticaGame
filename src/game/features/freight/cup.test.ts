import { describe, expect, it } from "vitest";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, reachCannery } from "@/game/root/simulate";
import { earnMoney, getMoney } from "@/game/features/economy";
import { createSave, parseSave } from "@/game/features/persistence";
import { CUP, createCup, cupCredit, startCup } from "./cup";

function village() {
    const game = createGame({ seed: 42 });
    reachCannery(game);
    const { freight } = game.store.getState();
    game.store.setState({ freight: { ...freight, tours: 1 } });
    return game;
}

describe("Polar Cup", () => {
    it("requires a first tour, a cannery and the entry fee; starts once", () => {
        const game = createGame();
        earnMoney(game, 500);
        expect(startCup(game)).toBe(false);
        reachCannery(game);
        expect(startCup(game)).toBe(false);
        const ready = village();
        expect(startCup(ready)).toBe(false);
        earnMoney(ready, CUP.entry * 2);
        expect(startCup(ready)).toBe(true);
        expect(startCup(ready)).toBe(false);
        expect(getMoney(ready.store.getState())).toBe(CUP.entry);
    });
    it("generates distinct targets, always including a player skill and a business", () => {
        for (let seed = 1; seed <= 500; seed++) {
            const ids = createCup(seed).goals.map((g) => g.id);
            expect(new Set(ids).size).toBe(3);
            expect(["perfect", "timber"]).toContain(ids[0]);
            expect(["flights", "orders"]).toContain(ids[1]);
        }
    });
    it("restores partial goals, pays a gold finish once and keeps the record after a slower lap", () => {
        let game = village();
        earnMoney(game, CUP.entry);
        startCup(game);
        const c = game.store.getState().cup;
        cupCredit(game, c.goals[0]!.id, 2);
        advanceSeconds(game, 12);
        const saved = parseSave(createSave(game.store.getState()));
        if (!saved.ok) throw new Error(saved.reason);
        game = createGame({ save: saved.save });
        expect(game.store.getState().cup.seconds).toBe(12);
        expect(game.store.getState().cup.goals[0]?.done).toBe(2);
        for (const g of c.goals) cupCredit(game, g.id, g.target);
        expect(getMoney(game.store.getState())).toBe(CUP.first);
        expect(game.store.getState().cup).toMatchObject({ best: 13, rounds: 1, seconds: null });
        for (const g of c.goals) cupCredit(game, g.id, g.target);
        expect(getMoney(game.store.getState())).toBe(CUP.first);
        expect(startCup(game)).toBe(true);
        advanceSeconds(game, 130);
        for (const g of game.store.getState().cup.goals) cupCredit(game, g.id, g.target);
        expect(getMoney(game.store.getState())).toBe(CUP.first - CUP.entry + CUP.finish);
        expect(game.store.getState().cup).toMatchObject({ best: 13, last: 131, rounds: 2 });
    });
});
