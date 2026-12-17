import { describe, expect, it } from "vitest";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { setMoveIntent } from "@/game/features/player";
import { hireWorker } from "@/game/features/staff";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, fishIn, placePlayer } from "@/game/root/simulate";
import {
    findFreeGatherSpot,
    getPlayerCatchProgress,
    getPlayerFishingSpot,
    getPlayerReelStart,
    reel,
    isGatherSpotFree,
} from "@/game/features/gathering";
import type { Game } from "@/game/state/game";

/** Steps until the catch enters this cast's timing zone (at once if nobody is fishing). */
function waitForReelZone(game: Game): void {
    do advanceSeconds(game, STEP_SECONDS);
    while (getPlayerCatchProgress(game) < getPlayerReelStart(game));
}

describe("player fishing", () => {
    it("works at any dock whose fisherman isn't hired", () => {
        const game = createGame();
        placePlayer(game, GATHER_SPOTS.dock_3.position);
        advanceSeconds(game, BALANCE.player.fishingInterval * 2 + 0.1);
        expect(fishIn(game, "player")).toBe(2);
        expect(getPlayerFishingSpot(game)).toBe("dock_3");
    });

    it("only works while standing still", () => {
        const game = createGame();
        const dock = GATHER_SPOTS.dock_2;
        placePlayer(game, dock.position);
        // Pushing towards the water keeps the player on the dock, but walking.
        setMoveIntent(game, dock.source.x - dock.position.x, dock.source.z - dock.position.z);
        advanceSeconds(game, BALANCE.player.fishingInterval * 3);
        expect(fishIn(game, "player")).toBe(0);
        expect(getPlayerFishingSpot(game)).toBeNull();

        setMoveIntent(game, 0, 0);
        advanceSeconds(game, BALANCE.player.fishingInterval + 0.1);
        expect(fishIn(game, "player")).toBe(1);
    });

    it("starts the catch over after moving", () => {
        const game = createGame();
        const dock = GATHER_SPOTS.dock_2;
        placePlayer(game, dock.position);
        advanceSeconds(game, BALANCE.player.fishingInterval * 0.8);
        setMoveIntent(game, dock.source.x - dock.position.x, dock.source.z - dock.position.z);
        advanceSeconds(game, 0.1);
        setMoveIntent(game, 0, 0);
        advanceSeconds(game, BALANCE.player.fishingInterval * 0.8);
        expect(fishIn(game, "player")).toBe(0);
        advanceSeconds(game, BALANCE.player.fishingInterval * 0.3);
        expect(fishIn(game, "player")).toBe(1);
    });

    it("stops at a dock once its fisherman is hired", () => {
        const game = createGame();
        hireWorker(game, "fisherman_1"); // works dock 3
        expect(isGatherSpotFree(game.store.getState(), "dock_3")).toBe(false);
        placePlayer(game, GATHER_SPOTS.dock_3.position);
        advanceSeconds(game, BALANCE.player.fishingInterval * 3);
        expect(fishIn(game, "player")).toBe(0);
        expect(getPlayerFishingSpot(game)).toBeNull();
    });

    it("points the player at the free dock nearest the market, none once all are taken", () => {
        const game = createGame();
        expect(findFreeGatherSpot(game.store.getState())).toBe("dock_1");
        hireWorker(game, "fisherman_3"); // works dock 1
        expect(findFreeGatherSpot(game.store.getState())).toBe("dock_2");
        for (const worker of ["fisherman_1", "fisherman_2"] as const) hireWorker(game, worker);
        expect(findFreeGatherSpot(game.store.getState())).toBeNull();
    });
});

describe("active fishing", () => {
    it("pays doubles then triples, with the flights capped to remaining bag space", () => {
        const game = createGame();
        const catches: number[] = [];
        game.events.on("resourceGathered", (event) => catches.push(event.amount));
        placePlayer(game, GATHER_SPOTS.dock_1.position);
        for (let pull = 0; pull < 5; pull++) {
            waitForReelZone(game);
            reel(game);
        }
        expect(catches).toEqual([2, 2, 3, 3]);
        expect(fishIn(game, "player")).toBe(BALANCE.player.carryPerGood);
        expect(getPlayerFishingSpot(game)).toBeNull();
    });
    it("allows only one try per cast and keeps the automatic catch after a miss", () => {
        const game = createGame();
        placePlayer(game, GATHER_SPOTS.dock_1.position);
        advanceSeconds(game, 0.3);
        reel(game);
        advanceSeconds(game, 0.7);
        reel(game);
        expect(fishIn(game, "player")).toBe(0);
        advanceSeconds(game, BALANCE.player.fishingInterval - 1 + 0.05); // the cast runs out
        expect(fishIn(game, "player")).toBe(1);
        for (let pull = 0; pull < 4; pull++) {
            waitForReelZone(game);
            reel(game);
        }
        expect(fishIn(game, "player")).toBe(10);
    });
    it("resets the streak if you leave, even before the next fish bites", () => {
        const game = createGame();
        placePlayer(game, GATHER_SPOTS.dock_1.position);
        waitForReelZone(game);
        reel(game);
        expect(game.world.gathering.perfectStreak).toBe(1);
        setMoveIntent(game, 1, 0);
        advanceSeconds(game, 0.1);
        expect(game.world.gathering.perfectStreak).toBe(0);
        reel(game);
        expect(fishIn(game, "player")).toBe(2);
    });
    it("places each cast's smaller timing zone somewhere new", () => {
        const game = createGame();
        const { width, earliest, latest } = BALANCE.player.reel;
        const starts: number[] = [];
        placePlayer(game, GATHER_SPOTS.dock_1.position);
        for (let cast = 0; cast < 4; cast++) {
            waitForReelZone(game);
            starts.push(getPlayerReelStart(game));
            reel(game);
        }
        for (const start of starts) {
            expect(start).toBeGreaterThanOrEqual(earliest);
            expect(start + width).toBeLessThanOrEqual(latest);
        }
        expect(new Set(starts).size).toBe(starts.length);
    });
    it("misses a pull just before or after the zone", () => {
        const { width } = BALANCE.player.reel;
        for (const offset of [-0.05, width + 0.01]) {
            const game = createGame();
            placePlayer(game, GATHER_SPOTS.dock_1.position);
            advanceSeconds(game, STEP_SECONDS);
            const at = getPlayerReelStart(game) + offset;
            while (getPlayerCatchProgress(game) < at) advanceSeconds(game, STEP_SECONDS);
            reel(game);
            expect(game.world.gathering.reelAttempted).toBe(true);
            expect(fishIn(game, "player")).toBe(0);
        }
    });
});
