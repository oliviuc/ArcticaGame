import { describe, expect, it } from "vitest";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { BEAR_DENS, BEARS } from "@/game/content/wilds";
import {
    bearPositionAt,
    getBearPosition,
    getBears,
    getPlayerHuntTarget,
    isBearAbout,
    isPlayerHuntBlocked,
} from "@/game/features/hunting";
import { addResource, getCount } from "@/game/features/inventory";
import { getPlayerActivity, getPlayerHealth, isPlayerFainted } from "@/game/features/player";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, AWAY, placePlayer, reachLevel2 } from "@/game/root/simulate";
import type { Game } from "@/game/state/game";

const { bearHealth, hitSeconds, meatPerBear, respawnSeconds, roam, dazeSeconds, biteDamage } =
    BALANCE.hunting;
const HEALTH = BALANCE.player.health;

function levelTwo(): Game {
    const game = createGame();
    reachLevel2(game);
    return game;
}

/** Puts the player right beside bear 0 (where it stands now) and keeps them there. */
function besideBear(game: Game, bear = 0): void {
    const at = getBearPosition(game, bear, { x: 0, z: 0 });
    placePlayer(game, { x: at.x + 0.9, z: at.z });
}

const meat = (game: Game) => getCount(game.store.getState(), "player", "meat");

describe("hunting", () => {
    it("has no bears in the village, and bears round every den out in the forest at level 2", () => {
        const game = createGame();
        expect(getBears(game)).toHaveLength(0);
        reachLevel2(game);
        expect(getBears(game).length).toBe(BEARS[2].length);
        expect(BEARS[2].length).toBeGreaterThanOrEqual(8);
    });

    it("roams each bear on a loop round its spot, never far from it", () => {
        const bear = BEARS[2][0];
        if (!bear) throw new Error("no bear");
        const at = { x: 0, z: 0 };
        for (let t = 0; t < roam.seconds; t += 0.25) {
            bearPositionAt(bear, t, at);
            expect(Math.hypot(at.x - bear.home.x, at.z - bear.home.z)).toBeLessThanOrEqual(
                roam.size / 2 + 1e-9,
            );
        }
        // A whole loop brings it back to where it started.
        const start = bearPositionAt(bear, 0, { x: 0, z: 0 });
        const end = bearPositionAt(bear, roam.seconds, { x: 0, z: 0 });
        expect(end.x).toBeCloseTo(start.x);
        expect(end.z).toBeCloseTo(start.z);
    });

    it("clubs the bear beside the player: its health in hits knocks it out for its meat", () => {
        const game = levelTwo();
        const hitEvents: number[] = [];
        const knockouts: number[] = [];
        game.events.on("bearHit", (e) => hitEvents.push(e.bear));
        game.events.on("bearKnockedOut", (e) => knockouts.push(e.amount));
        // Follow the bear: it stops, dazed, after each hit.
        for (let i = 0; i < 100 && knockouts.length === 0; i++) {
            besideBear(game);
            advanceSeconds(game, STEP_SECONDS);
        }
        expect(hitEvents).toHaveLength(bearHealth);
        expect(knockouts).toEqual([meatPerBear]);
        expect(meat(game)).toBe(meatPerBear);
        expect(isBearAbout(game, 0)).toBe(false);
        // Swing by swing, quickly.
        expect(bearHealth * hitSeconds).toBeLessThan(2);
    });

    it("stops a hit bear in its tracks for a moment", () => {
        const game = levelTwo();
        const before = { x: 0, z: 0 };
        let hit = false;
        game.events.on("bearHit", () => {
            hit = true;
        });
        for (let i = 0; i < 40 && !hit; i++) {
            besideBear(game);
            advanceSeconds(game, STEP_SECONDS);
        }
        expect(hit).toBe(true);
        getBearPosition(game, 0, before);
        placePlayer(game, { x: 0, z: 0 }); // walk off: no more hits
        advanceSeconds(game, dazeSeconds - 0.1);
        const after = getBearPosition(game, 0, { x: 0, z: 0 });
        expect(after).toEqual(before);
        advanceSeconds(game, 0.5);
        expect(getBearPosition(game, 0, { x: 0, z: 0 })).not.toEqual(before);
    });

    it("brings a knocked-out bear back to its den after a while", () => {
        const game = levelTwo();
        const returned: number[] = [];
        game.events.on("bearReturned", (e) => returned.push(e.bear));
        for (let i = 0; i < 100 && isBearAbout(game, 0); i++) {
            besideBear(game);
            advanceSeconds(game, STEP_SECONDS);
        }
        expect(isBearAbout(game, 0)).toBe(false);
        placePlayer(game, { x: 0, z: 0 });
        advanceSeconds(game, respawnSeconds - 0.5);
        expect(isBearAbout(game, 0)).toBe(false);
        advanceSeconds(game, 1);
        expect(isBearAbout(game, 0)).toBe(true);
        expect(returned).toEqual([0]);
    });

    it("doesn't swing with a bag full of meat, and says so once", () => {
        const game = levelTwo();
        addResource(game, "player", "meat", BALANCE.player.carryPerGood);
        let full = 0;
        let hit = 0;
        game.events.on("inventoryFull", () => full++);
        game.events.on("bearHit", () => hit++);
        for (let i = 0; i < 40; i++) {
            besideBear(game);
            advanceSeconds(game, STEP_SECONDS);
        }
        expect(hit).toBe(0);
        expect(full).toBe(1);
        expect(isPlayerHuntBlocked(game)).toBe(true);
        expect(getPlayerHuntTarget(game)).toBe(-1);
    });

    it("goes for a player who comes near in its den, and bites them till they faint", () => {
        const game = levelTwo();
        // A full bag: the club stays down, so nothing stops the bites.
        addResource(game, "player", "meat", BALANCE.player.carryPerGood);
        const bites: number[] = [];
        const hurt: number[] = [];
        game.events.on("bearBit", (e) => bites.push(e.bear));
        game.events.on("playerHurt", (e) => hurt.push(e.health));
        let fainted = 0;
        game.events.on("playerFainted", () => fainted++);
        for (let i = 0; i < 1200 && !isPlayerFainted(game); i++) {
            besideBear(game);
            advanceSeconds(game, STEP_SECONDS);
        }
        expect(isPlayerFainted(game)).toBe(true);
        expect(fainted).toBe(1);
        expect(getPlayerHealth(game)).toBe(0);
        expect(hurt).toHaveLength(HEALTH.max / biteDamage);
        expect(hurt.at(-1)).toBe(0);
        expect(bites).toHaveLength(hurt.length);
        expect(bites).toContain(0);
        advanceSeconds(game, STEP_SECONDS);
        expect(getPlayerActivity(game)).toBe("fainted");
    });

    it("wakes a fainted player at home with full health, keeping what they carry", () => {
        const game = levelTwo();
        addResource(game, "player", "meat", BALANCE.player.carryPerGood);
        const woke: unknown[] = [];
        game.events.on("playerRespawned", (e) => woke.push(e));
        for (let i = 0; i < 1200 && !isPlayerFainted(game); i++) {
            besideBear(game);
            advanceSeconds(game, STEP_SECONDS);
        }
        const bitesWhileOut: number[] = [];
        game.events.on("bearBit", (e) => bitesWhileOut.push(e.bear));
        advanceSeconds(game, HEALTH.faintSeconds - 0.1);
        expect(isPlayerFainted(game)).toBe(true);
        expect(bitesWhileOut).toEqual([]);
        advanceSeconds(game, 0.2);
        expect(isPlayerFainted(game)).toBe(false);
        expect(woke).toEqual([MAP.playerSpawn]);
        expect(game.world.player.x).toBeCloseTo(MAP.playerSpawn.x);
        expect(game.world.player.z).toBeCloseTo(MAP.playerSpawn.z);
        expect(getPlayerHealth(game)).toBe(HEALTH.max);
        expect(meat(game)).toBe(BALANCE.player.carryPerGood);
    });

    it("heals the player a while after the last bite", () => {
        const game = levelTwo();
        addResource(game, "player", "meat", BALANCE.player.carryPerGood);
        let bitten = false;
        game.events.on("bearBit", () => {
            bitten = true;
        });
        for (let i = 0; i < 400 && !bitten; i++) {
            besideBear(game);
            advanceSeconds(game, STEP_SECONDS);
        }
        expect(getPlayerHealth(game)).toBe(HEALTH.max - biteDamage);
        placePlayer(game, AWAY);
        advanceSeconds(game, HEALTH.regenDelay - 0.2);
        expect(getPlayerHealth(game)).toBe(HEALTH.max - biteDamage);
        advanceSeconds(game, 0.2 + biteDamage / HEALTH.regenPerSecond + 0.1);
        expect(getPlayerHealth(game)).toBe(HEALTH.max);
    });

    it("gives up the chase once the player leaves its den, and never leaves it", () => {
        const game = levelTwo();
        const den = BEAR_DENS[BEARS[2][0]?.den ?? "east"];
        for (let i = 0; i < 10; i++) {
            besideBear(game);
            advanceSeconds(game, STEP_SECONDS);
        }
        expect(game.world.hunting.chasing[0]).toBe(1);
        // Out past the den's edge, walking away (bears are slower than the player).
        expect(BALANCE.hunting.chaseSpeed).toBeLessThan(BALANCE.player.walkSpeed);
        placePlayer(game, AWAY);
        advanceSeconds(game, dazeSeconds + 0.1);
        expect(game.world.hunting.chasing[0]).toBe(0);
        for (let i = 0; i < 100; i++) {
            advanceSeconds(game, 0.1);
            const at = getBearPosition(game, 0, { x: 0, z: 0 });
            expect(Math.hypot(at.x - den.center.x, at.z - den.center.z)).toBeLessThanOrEqual(
                den.radius,
            );
        }
    });
});
