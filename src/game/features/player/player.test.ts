import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { MAP_LEVELS } from "@/game/content/mapLevels";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, placeAtBooth, placePlayer } from "@/game/root/simulate";
import { hireWorker } from "@/game/features/staff";
import type { Game } from "@/game/state/game";
import { dash, damagePlayer, setMoveIntent } from "@/game/features/player";

function countSteps(game: Game) {
    const feet: string[] = [];
    game.events.on("playerStepped", ({ foot }) => feet.push(foot));
    return feet;
}

describe("footsteps", () => {
    it("steps once per stride walked, alternating feet", () => {
        const game = createGame();
        placePlayer(game, { x: 0, z: 0.5 });
        const feet = countSteps(game);
        setMoveIntent(game, 1, 0);
        advanceSeconds(game, 2); // 10 m at 5 m/s
        const strides = 10 / BALANCE.strideLength;
        expect(feet.length).toBeGreaterThanOrEqual(Math.floor(strides));
        expect(feet.length).toBeLessThanOrEqual(Math.ceil(strides) + 1);
        feet.forEach((foot, i) => expect(foot).toBe(i % 2 === 0 ? "left" : "right"));
    });

    it("is silent while standing still", () => {
        const game = createGame();
        const feet = countSteps(game);
        advanceSeconds(game, 3);
        expect(feet).toEqual([]);
    });

    it("is silent while pushing against the map edge without moving", () => {
        const game = createGame();
        placePlayer(game, { x: MAP_LEVELS[1].world.minX + BALANCE.player.radius, z: 5 });
        advanceSeconds(game, 0.1); // settle against the edge
        const feet = countSteps(game);
        setMoveIntent(game, -1, 0);
        advanceSeconds(game, 2);
        expect(feet).toEqual([]);
    });
});

describe("footsteps of other people", () => {
    it("a walking employee steps, and one at their post doesn't", () => {
        const game = createGame();
        const steps: string[] = [];
        // Only the employee's own steps count (customers walk about the market too).
        game.events.on("personStepped", ({ foot, x, z }) => {
            const worker = game.world.staff.workers[0];
            if (worker && Math.hypot(worker.x - x, worker.z - z) < 0.01) steps.push(foot);
        });
        hireWorker(game, "fisherman_1"); // drops in, then walks over to the dock
        advanceSeconds(game, BALANCE.hiring.arrivalSeconds + 1);
        expect(steps.length).toBeGreaterThanOrEqual(2);
        advanceSeconds(game, 10); // arrived and fishing in place
        steps.length = 0;
        advanceSeconds(game, 1);
        expect(game.world.staff.workers[0]?.phase).toBe("gathering");
        expect(steps).toEqual([]);
    });

    it("customers step as they walk in", () => {
        const game = createGame({ seed: 7 });
        placeAtBooth(game, "booth_1"); // an open booth brings customers
        let steps = 0;
        game.events.on("personStepped", () => steps++);
        advanceSeconds(game, 30);
        expect(steps).toBeGreaterThan(10);
    });
});

describe("dash", () => {
    it("lands a new player on the first dock, then needs to recharge", () => {
        const game = createGame();
        expect(dash(game)).toBe(true);
        expect(dash(game)).toBe(false);
        advanceSeconds(game, BALANCE.player.dash.seconds + 0.1);
        expect(game.world.gathering.playerSpot).toBe("dock_1");
        expect(game.world.player.activity).toBe("fishing");
        expect(dash(game)).toBe(false);
        advanceSeconds(game, BALANCE.player.dash.cooldown);
        expect(dash(game)).toBe(true);
    });

    it("uses movement input, respects solid walls and can't start while fainted", () => {
        const game = createGame();
        const house = MAP_LEVELS[1].house;
        placePlayer(game, house.door);
        setMoveIntent(game, 0, -1);
        dash(game);
        advanceSeconds(game, BALANCE.player.dash.seconds);
        expect(game.world.player.z).toBeCloseTo(
            house.center.z + house.halfDepth + BALANCE.player.radius,
        );
        advanceSeconds(game, BALANCE.player.dash.cooldown);
        damagePlayer(game, BALANCE.player.health.max, house.door);
        expect(dash(game)).toBe(false);
    });
});
