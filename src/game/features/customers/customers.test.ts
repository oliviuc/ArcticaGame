import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { getPileCash } from "@/game/features/economy";
import { addResource } from "@/game/features/inventory";
import { distanceFromSettlement } from "@/game/features/terrain";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, AWAY, fishIn, placeAtBooth, placePlayer } from "@/game/root/simulate";
import { countActiveCustomers } from ".";

function operatingGame() {
    const game = createGame({ seed: 7 });
    placeAtBooth(game, "booth_1");
    return game;
}

describe("customers", () => {
    it("don't come while no booth is open", () => {
        const game = createGame();
        advanceSeconds(game, 30);
        expect(countActiveCustomers(game)).toBe(0);
    });

    it("walk to the booth the player operates and queue there", () => {
        const game = operatingGame();
        advanceSeconds(game, 0.1);
        expect(countActiveCustomers(game)).toBe(1);
        expect(game.world.customers.queues.booth_1).toHaveLength(1);
        advanceSeconds(game, 15);
        const front = game.world.customers.slots[game.world.customers.queues.booth_1[0] ?? -1];
        expect(front?.phase).toBe("queued");
    });

    it("cap queues at the maximum and stop spawning when every queue is full", () => {
        const game = operatingGame();
        advanceSeconds(game, 60); // no stock, so nobody gets served
        expect(game.world.customers.queues.booth_1).toHaveLength(BALANCE.customers.maxQueue);
        expect(countActiveCustomers(game)).toBe(BALANCE.customers.maxQueue);
    });

    it("are served only when someone operates the booth and it has stock", () => {
        const game = operatingGame();
        advanceSeconds(game, 15); // let a queue form
        addResource(game, "booth:booth_1", "fish", 20);
        placePlayer(game, AWAY); // walk away: no operator
        advanceSeconds(game, 5);
        expect(game.store.getState().economy.totalEarned).toBe(0);

        placeAtBooth(game, "booth_1");
        advanceSeconds(game, 10);
        const state = game.store.getState();
        const sold = 20 - fishIn(game, "booth:booth_1");
        expect(sold).toBeGreaterThan(0);
        // Payments wait on the booth's cash pile; the wallet only grows when collected.
        expect(getPileCash(state, "booth_1")).toBe(sold * 5);
        expect(state.economy.money).toBe(0);
    });

    it("leave after buying their full order and despawn off the map", () => {
        const game = operatingGame();
        addResource(game, "booth:booth_1", "fish", 20);
        let sales = 0;
        game.events.on("saleCompleted", () => sales++);
        advanceSeconds(game, 18); // the first customer walks in up the road from the gate
        expect(sales).toBeGreaterThan(0);
        placePlayer(game, AWAY);
        advanceSeconds(game, 60); // booth closed: queued customers wait, served ones leave
        const leaving = game.world.customers.slots.filter((c) => c.phase === "leaving");
        expect(leaving).toHaveLength(0);
        // Everybody left is still waiting in line.
        expect(countActiveCustomers(game)).toBe(game.world.customers.queues.booth_1.length);
    });

    it("come in and go out only through the gate in the south fence", () => {
        const game = operatingGame();
        addResource(game, "booth:booth_1", "fish", 20);
        const { gate } = MAP;
        let outsideOffRoad = 0;
        let leftThroughGate = 0;
        for (let t = 0; t < 40; t += 0.1) {
            advanceSeconds(game, 0.1);
            for (const customer of game.world.customers.slots) {
                if (customer.phase === "inactive") continue;
                const onRoad = Math.abs(customer.x - gate.x) < gate.halfWidth;
                const inside = distanceFromSettlement(1, customer.x, customer.z) <= 0;
                if (!inside && !onRoad) outsideOffRoad++;
                if (customer.phase === "leaving" && !inside) leftThroughGate++;
            }
        }
        expect(outsideOffRoad).toBe(0);
        expect(leftThroughGate).toBeGreaterThan(0);
    });

    it("buy what is left when stock runs short, then wait for the rest", () => {
        const game = operatingGame();
        advanceSeconds(game, 15);
        const front = game.world.customers.slots[game.world.customers.queues.booth_1[0] ?? -1];
        expect(front).toBeDefined();
        if (!front) return;
        front.order = front.remaining = 3;
        addResource(game, "booth:booth_1", "fish", 1);
        advanceSeconds(game, 1.2);
        expect(front.remaining).toBe(2);
        expect(front.phase).toBe("queued");
        expect(getPileCash(game.store.getState(), "booth_1")).toBe(5);
    });
});
