import { describe, it, expect } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { FREIGHT, PORTS } from "@/game/content/freight";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { RESOURCES } from "@/game/content/resources";
import { setMoveIntent } from "@/game/features/player";
import { getMoney, getUncollectedCash } from "@/game/features/economy";
import { addResource, getCount } from "@/game/features/inventory";
import { createSave, parseSave } from "@/game/features/persistence";
import { createGame } from "@/game/root/createGame";
import {
    advanceSeconds,
    reachLevel2,
    reachCannery,
    placeAtBooth,
    placePlayer,
    AWAY,
} from "@/game/root/simulate";
import type { Game } from "@/game/state/game";
import {
    activePerk,
    available,
    dispatch,
    freightOpen,
    offers,
    shippingTier,
    tourPrize,
} from "./index";

function board(game: Game) {
    const s = game.store.getState();
    return offers(s.freight, shippingTier(s));
}

describe("Sky routes", () => {
    it("locks new games and quotes without consuming simulation randomness", () => {
        const game = createGame({ seed: 75 });
        const twin = createGame({ seed: 75 });
        expect(freightOpen(game.store.getState())).toBe(false);
        addResource(game, "player", "fish", 10);
        expect(dispatch(game, 0, 75)).toBe(false);
        expect(board(game)).toEqual(board(twin));
        expect(game.rng.next()).toBe(twin.rng.next());
        expect(available(game.store.getState(), "fish")).toBe(10);
    });

    it("fills one manifest from the bag, storage, then shop, and rejects a stale double click", () => {
        const game = createGame({ seed: 13 });
        reachLevel2(game);
        const quote = board(game)[0];
        const n = quote.cargo[0]!.amount;
        addResource(game, "player", "fish", 1);
        addResource(game, "storage", "fish", 2);
        addResource(game, "market", "fish", n + 10);
        expect(dispatch(game, 0, 13)).toBe(true);
        const s = game.store.getState();
        expect(getCount(s, "player", "fish")).toBe(0);
        expect(getCount(s, "storage", "fish")).toBe(0);
        expect(getCount(s, "market", "fish")).toBe(13);
        expect(getMoney(s)).toBe(quote.price);
        expect(activePerk(s)).toBe(quote.port.perk);
        expect(dispatch(game, 0, 13)).toBe(false);
        expect(game.store.getState()).toBe(s);
    });

    it("keeps every item if the last ingredient is missing", () => {
        const game = createGame();
        reachCannery(game);
        const mixed = board(game)[1];
        expect(mixed.cargo).toHaveLength(2);
        const first = mixed.cargo[0]!;
        expect(first.resource).toBe("can");
        addResource(game, "storage", first.resource, first.amount);
        const before = game.store.getState();
        expect(dispatch(game, 1, before.freight.seed)).toBe(false);
        expect(game.store.getState()).toBe(before);
    });

    it("pays for distinct six-stop tours indefinitely, keeping a starter route at max difficulty", () => {
        const game = createGame({ seed: 82 });
        reachCannery(game);
        for (let tour = 0; tour < 10; tour++) {
            const ports = new Set<string>();
            for (let leg = 0; leg < PORTS.length; leg++) {
                const s = game.store.getState();
                const flights = board(game);
                expect(flights[0].cargo[0]!.amount).toBeLessThanOrEqual(
                    BALANCE.player.carryPerGood,
                );
                expect(flights[1].cargo).toHaveLength(leg < 3 ? 2 : 3);
                const index = leg % 2 === 0 ? 0 : 1;
                const flight = flights[index];
                for (const item of flight.cargo)
                    expect(addResource(game, "storage", item.resource, item.amount).ok).toBe(true);
                ports.add(flight.port.id);
                expect(dispatch(game, index, s.freight.seed)).toBe(true);
                expect(getMoney(game.store.getState()) - getMoney(s)).toBe(flight.price);
                if (leg === 5) expect(flight.price).toBeGreaterThan(tourPrize(tour));
            }
            expect(ports.size).toBe(PORTS.length);
            expect(game.store.getState().freight.tours).toBe(tour + 1);
        }
    });

    it("keeps the destination bonus and best chain through reload and timer expiry", () => {
        const game = createGame();
        reachLevel2(game);
        addResource(game, "storage", "fish", 12);
        for (let i = 0; i < 2; i++)
            expect(dispatch(game, 0, game.store.getState().freight.seed)).toBe(true);
        advanceSeconds(game, 11);
        const s = game.store.getState();
        const save = parseSave(createSave(s));
        if (!save.ok) throw new Error(save.reason);
        const restored = createGame({ save: save.save });
        expect(board(restored)).toEqual(board(game));
        expect(restored.store.getState().freight.seconds).toBe(FREIGHT.expressSeconds - 11);
        advanceSeconds(restored, FREIGHT.expressSeconds - 11);
        const after = restored.store.getState();
        expect(after.freight).toMatchObject({ streak: 0, best: 2, seconds: 0 });
        expect(activePerk(after)).toBe(activePerk(s));
        expect(board(restored)[1].price).toBeLessThan(board(game)[1].price);
    });

    it("migrates pre-flight villages and cleans damaged stamp indices", () => {
        const village = createGame();
        reachCannery(village);
        const old = createSave(village.store.getState());
        const result = parseSave({ ...old, version: 9, freight: undefined });
        if (!result.ok) throw new Error(result.reason);
        const game = createGame({ save: result.save });
        expect(shippingTier(game.store.getState())).toBe(4);
        expect(game.store.getState().freight.visited).toEqual([]);
        const restored = createGame({
            save: {
                ...old,
                freight: { ...old.freight, visited: [1, 4, -2, 4, 99, 1.2], seconds: 200 },
            },
        });
        expect(restored.store.getState().freight).toMatchObject({
            visited: [1, 4],
            seconds: FREIGHT.expressSeconds,
        });
        expect(board(restored)).toHaveLength(2);
    });
});

describe("destination bonuses", () => {
    function withPerk(perk: (typeof PORTS)[number]["perk"]) {
        const game = createGame({ seed: 7 });
        game.store.setState((s) => ({
            freight: { ...s.freight, visited: [PORTS.findIndex((p) => p.perk === perk)] },
        }));
        return game;
    }

    it("Tailwind scales travel while preserving the same fixed step", () => {
        const game = withPerk("wind");
        placePlayer(game, AWAY);
        setMoveIntent(game, 1, 0);
        advanceSeconds(game, 0.2);
        expect(game.world.player.x).toBeCloseTo(BALANCE.player.walkSpeed * FREIGHT.speed * 0.2);
        expect(game.world.time).toBeCloseTo(0.2);
    });

    it("Bounty adds one to an automatic catch and respects the last bag slot", () => {
        const game = withPerk("harvest");
        placePlayer(game, GATHER_SPOTS.dock_1.position);
        advanceSeconds(game, BALANCE.player.fishingInterval + 0.1);
        expect(getCount(game.store.getState(), "player", "fish")).toBe(2);
        addResource(game, "player", "fish", 7);
        advanceSeconds(game, BALANCE.player.fishingInterval + 0.1);
        expect(getCount(game.store.getState(), "player", "fish")).toBe(10);
    });

    it("Market day boosts the basket price before the tip and leaves the payout for collection", () => {
        const game = withPerk("trade");
        placeAtBooth(game, "booth_1");
        addResource(game, "market", "fish", 40);
        let paid = 0;
        game.events.on("saleCompleted", ({ quantity, tip, vip, money }) => {
            const price = Math.round(quantity * RESOURCES.fish.sellPrice * FREIGHT.saleMultiplier);
            expect(money).toBe(price * (vip ? BALANCE.customers.vip.payMultiplier : 1) + tip);
            paid += money;
        });
        advanceSeconds(game, 20);
        expect(paid).toBeGreaterThan(0);
        expect(getUncollectedCash(game.store.getState())).toBe(paid);
        expect(getMoney(game.store.getState())).toBe(0);
    });
});
