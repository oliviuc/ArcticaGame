import { distanceFromSettlement } from "@/game/features/terrain";
import { describe, expect, it } from "vitest";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { BEARS } from "@/game/content/wilds";
import {
    bearPositionAt,
    getBearPosition,
    getBears,
    isBearAbout,
    isPlayerHuntBlocked,
} from "@/game/features/hunting";
import { addResource, getCount, removeResource } from "@/game/features/inventory";
import { getPlayerActivity, getPlayerHealth, isPlayerFainted } from "@/game/features/player";
import { createGame } from "@/game/root/createGame";
import {
    advanceSeconds,
    AWAY,
    placePlayer,
    reachLevel2,
    reachLumberYard,
    reachGrill,
} from "@/game/root/simulate";
import type { Game } from "@/game/state/game";

const {
    bearHealth,
    hitSeconds,
    meatPerBear,
    respawnSeconds,
    roam,
    biteDamage,
    bearRadius,
    biteReach,
    biteSeconds,
    biteLand,
    missSeconds,
    meatFlight,
} = BALANCE.hunting;
const HEALTH = BALANCE.player.health;

function withGrill(): Game {
    const game = createGame();
    reachGrill(game);
    return game;
}

/** Puts the player right beside bear 0 (where it stands now) and keeps them there. */
function besideBear(game: Game, bear = 0): void {
    const at = getBearPosition(game, bear, { x: 0, z: 0 });
    placePlayer(game, { x: at.x + 0.9, z: at.z });
}

/** Stands the player west of bear 0 with `gap` metres between their edges. */
function standOff(game: Game, gap: number): void {
    const at = getBearPosition(game, 0, { x: 0, z: 0 });
    placePlayer(game, { x: at.x - bearRadius - BALANCE.player.radius - gap, z: at.z });
}

/**
 * Advances whole steps with the player's club held down (a step is shorter than a swing), so
 * only the bears act: the player swings at any bear in reach, bag full or not.
 */
function advanceUnarmed(game: Game, seconds: number, each?: () => void): void {
    for (let i = Math.round(seconds / STEP_SECONDS); i > 0; i--) {
        each?.();
        game.world.hunting.playerSwing = 0;
        advanceSeconds(game, STEP_SECONDS);
    }
}

const meat = (game: Game) => getCount(game.store.getState(), "player", "meat");

describe("hunting", () => {
    it("opens the forest to wildlife only after the grill is built", () => {
        const game = createGame();
        expect(getBears(game)).toHaveLength(0);
        reachLevel2(game);
        expect(getBears(game)).toHaveLength(0);
        const yard = createGame();
        reachLumberYard(yard);
        expect(getBears(yard)).toHaveLength(0);
        expect(getBears(withGrill())).toEqual(BEARS[2]);
        expect(BEARS[2].length).toBeGreaterThanOrEqual(8);
    });

    it("moves through the woods on all three sides without entering the village", () => {
        const game = withGrill();
        placePlayer(game, AWAY);
        advanceSeconds(game, 0.1);
        const starts = getBears(game).map((_, i) => getBearPosition(game, i, { x: 0, z: 0 }));
        const distance = starts.map(() => 0);
        expect(starts.some((p) => p.x < -33 && p.z > 5)).toBe(true);
        expect(starts.some((p) => p.x > 30 && p.z > 5)).toBe(true);
        expect(starts.some((p) => p.z < -30)).toBe(true);
        for (let t = 0; t < roam.seconds; t += 0.5) {
            advanceSeconds(game, 0.5);
            starts.forEach((start, i) => {
                const at = getBearPosition(game, i, { x: 0, z: 0 });
                expect(distanceFromSettlement(2, at.x, at.z)).toBeGreaterThanOrEqual(
                    2 * MAP.fence.offset + BALANCE.hunting.fenceRadius - 1e-5,
                );
                distance[i] = Math.max(
                    distance[i] ?? 0,
                    Math.hypot(at.x - start.x, at.z - start.z),
                );
            });
        }
        expect(Math.min(...distance)).toBeGreaterThan(1);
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
        const game = withGrill();
        const hitEvents: number[] = [];
        const knockouts: number[] = [];
        const bites: number[] = [];
        const landed: number[] = [];
        game.events.on("bearHit", (e) => hitEvents.push(e.bear));
        game.events.on("bearKnockedOut", (e) => knockouts.push(e.amount));
        game.events.on("bearBit", (e) => bites.push(e.bear));
        game.events.on("meatLanded", (e) => landed.push(e.index));
        // Stay beside the bear: blows don't push it away.
        for (let i = 0; i < 100 && knockouts.length === 0; i++) {
            besideBear(game);
            advanceSeconds(game, STEP_SECONDS);
        }
        expect(hitEvents).toHaveLength(bearHealth);
        expect(knockouts).toEqual([meatPerBear]);
        expect(meat(game)).toBe(meatPerBear);
        expect(isBearAbout(game, 0)).toBe(false);
        // Five blows (2.5 s of clubbing): long enough for the bear to bite back, never enough
        // bites to knock the player out.
        expect(bearHealth * hitSeconds).toBeCloseTo(2.5);
        expect(bites.length).toBeGreaterThan(0);
        expect(bites.length * biteDamage).toBeLessThan(HEALTH.max);
        expect(isPlayerFainted(game)).toBe(false);
        // The meat is in the bag at once; its pieces are announced one by one as they land.
        expect(landed).toEqual([]);
        advanceSeconds(game, meatFlight.first + meatFlight.apart * meatPerBear);
        expect(landed).toEqual(Array.from({ length: meatPerBear }, (_, i) => i));
    });

    it("rears up as a warning beyond the club's reach, then pounces and bites", () => {
        const game = withGrill();
        const events: string[] = [];
        game.events.on("bearRearing", (e) => e.bear === 0 && events.push("rearing"));
        game.events.on("bearBit", (e) => e.bear === 0 && events.push("bit"));
        game.events.on("bearMissed", (e) => e.bear === 0 && events.push("missed"));
        game.events.on("bearHit", (e) => e.bear === 0 && events.push("hit"));
        // Out of the club's reach, so only standing there decides it.
        expect(biteReach).toBeGreaterThan(BALANCE.hunting.reach);
        advanceSeconds(game, STEP_SECONDS);
        standOff(game, biteReach - 0.1);
        advanceUnarmed(game, biteSeconds - 0.1);
        expect(events).toEqual(["rearing"]);
        expect(getPlayerHealth(game)).toBe(HEALTH.max);
        advanceUnarmed(game, 0.2);
        expect(events).toEqual(["rearing", "bit"]);
        expect(getPlayerHealth(game)).toBe(HEALTH.max - biteDamage);
        // A few bites, not many, knock the player out.
        expect(Math.ceil(HEALTH.max / biteDamage)).toBeLessThanOrEqual(4);
    });

    it("misses a player who gets clear of the pounce, and lies winded", () => {
        const game = withGrill();
        const missed: number[] = [];
        let hurt = 0;
        game.events.on("bearMissed", (e) => missed.push(e.bear));
        game.events.on("playerHurt", () => hurt++);
        advanceSeconds(game, STEP_SECONDS);
        standOff(game, biteReach - 0.1);
        advanceUnarmed(game, biteSeconds - 0.1);
        // Reared up it is rooted to the spot: stepping back out of its pounce is enough.
        const reared = getBearPosition(game, 0, { x: 0, z: 0 });
        standOff(game, biteLand + 0.2);
        advanceUnarmed(game, 0.2);
        expect(missed).toEqual([0]);
        expect(hurt).toBe(0);
        expect(getPlayerHealth(game)).toBe(HEALTH.max);
        // It pounced all the same, and stays where it landed while it gets its breath back.
        const landedAt = getBearPosition(game, 0, { x: 0, z: 0 });
        expect(landedAt.x).toBeLessThan(reared.x - 1);
        advanceUnarmed(game, missSeconds - 0.3);
        expect(getBearPosition(game, 0, { x: 0, z: 0 })).toEqual(landedAt);
        expect(missed).toEqual([0]);
    });

    it("stands its ground when hit, and a pounce it rears up for still comes", () => {
        const game = withGrill();
        const events: string[] = [];
        game.events.on("bearHit", (e) => e.bear === 0 && events.push("hit"));
        game.events.on("bearRearing", (e) => e.bear === 0 && events.push("rearing"));
        game.events.on("bearBit", (e) => e.bear === 0 && events.push("bit"));
        advanceSeconds(game, STEP_SECONDS);
        besideBear(game);
        advanceSeconds(game, STEP_SECONDS);
        const start = getBearPosition(game, 0, { x: 0, z: 0 });
        for (let i = 0; i < 100 && !events.includes("bit"); i++) {
            besideBear(game);
            advanceSeconds(game, STEP_SECONDS);
            if (events.includes("hit") && !events.includes("bit")) {
                // Not an inch back for the blow.
                const at = getBearPosition(game, 0, { x: 0, z: 0 });
                expect(Math.hypot(at.x - start.x, at.z - start.z)).toBeLessThan(1e-6);
            }
        }
        // Clubbed while it reared up, and it bit all the same.
        expect(events.indexOf("rearing")).toBeLessThan(events.indexOf("hit"));
        expect(events.indexOf("hit")).toBeLessThan(events.indexOf("bit"));
        expect(getPlayerHealth(game)).toBe(HEALTH.max - biteDamage);
    });

    it("brings a knocked-out bear back to its trail after a while", () => {
        const game = withGrill();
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

    it("clubs on with a bag full of meat, dropping the meat on the snow, and says so once", () => {
        const game = withGrill();
        const capacity = BALANCE.player.carryPerGood;
        addResource(game, "player", "meat", capacity);
        let full = 0;
        const knockouts: number[] = [];
        game.events.on("inventoryFull", () => full++);
        game.events.on("bearKnockedOut", (e) => knockouts.push(e.amount));
        for (let i = 0; i < 100 && knockouts.length === 0; i++) {
            besideBear(game);
            advanceSeconds(game, STEP_SECONDS);
        }
        expect(knockouts).toEqual([0]);
        expect(full).toBe(1);
        // The FULL tag shows while they club on.
        expect(isPlayerHuntBlocked(game)).toBe(true);
        const loose = game.world.groundLoot.items;
        expect(loose.map((item) => item.resource)).toEqual(Array(meatPerBear).fill("meat"));
        expect(meat(game)).toBe(capacity);
        // Room in the bag: the meat flies in off the snow, one piece at a time.
        removeResource(game, "player", "meat", meatPerBear);
        advanceSeconds(game, BALANCE.groundLoot.settle + 1);
        expect(meat(game)).toBe(capacity);
        expect(loose).toHaveLength(0);
    });

    it("goes for a player who comes near in the woods, and bites them till they faint", () => {
        const game = withGrill();
        // The club held down: nothing stops the bites.
        const bites: number[] = [];
        const hurt: number[] = [];
        game.events.on("bearBit", (e) => bites.push(e.bear));
        game.events.on("playerHurt", (e) => hurt.push(e.health));
        let fainted = 0;
        game.events.on("playerFainted", () => fainted++);
        for (let i = 0; i < 1200 && !isPlayerFainted(game); i++) {
            advanceUnarmed(game, STEP_SECONDS, () => besideBear(game));
        }
        expect(isPlayerFainted(game)).toBe(true);
        expect(fainted).toBe(1);
        expect(getPlayerHealth(game)).toBe(0);
        expect(hurt).toHaveLength(Math.ceil(HEALTH.max / biteDamage));
        expect(hurt.at(-1)).toBe(0);
        expect(bites).toHaveLength(hurt.length);
        expect(bites).toContain(0);
        advanceSeconds(game, STEP_SECONDS);
        expect(getPlayerActivity(game)).toBe("fainted");
    });

    it("wakes a fainted player at home with full health, keeping what they carry", () => {
        const game = withGrill();
        addResource(game, "player", "meat", BALANCE.player.carryPerGood);
        const woke: unknown[] = [];
        game.events.on("playerRespawned", (e) => woke.push(e));
        for (let i = 0; i < 1200 && !isPlayerFainted(game); i++) {
            advanceUnarmed(game, STEP_SECONDS, () => besideBear(game));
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
        const game = withGrill();
        let bitten = false;
        game.events.on("bearBit", () => {
            bitten = true;
        });
        for (let i = 0; i < 400 && !bitten; i++) {
            advanceUnarmed(game, STEP_SECONDS, () => besideBear(game));
        }
        expect(getPlayerHealth(game)).toBe(HEALTH.max - biteDamage);
        placePlayer(game, AWAY);
        advanceSeconds(game, HEALTH.regenDelay - 0.2);
        expect(getPlayerHealth(game)).toBe(HEALTH.max - biteDamage);
        advanceSeconds(game, 0.2 + biteDamage / HEALTH.regenPerSecond + 0.1);
        expect(getPlayerHealth(game)).toBe(HEALTH.max);
    });

    it("gives up the chase at the village and stays outside the fence", () => {
        const game = withGrill();

        for (let i = 0; i < 10; i++) {
            besideBear(game);
            advanceSeconds(game, STEP_SECONDS);
        }
        expect(game.world.hunting.chasing[0]).toBe(1);
        // Out past its reach, walking away (bears are slower than the player).
        expect(BALANCE.hunting.chaseSpeed).toBeLessThan(BALANCE.player.walkSpeed);
        placePlayer(game, AWAY);
        advanceSeconds(game, 0.65);
        expect(game.world.hunting.chasing[0]).toBe(0);
        for (let i = 0; i < 100; i++) {
            advanceSeconds(game, 0.1);
            for (let i = 0; i < getBears(game).length; i++) {
                const at = getBearPosition(game, i, { x: 0, z: 0 });
                expect(distanceFromSettlement(2, at.x, at.z)).toBeGreaterThanOrEqual(
                    2 * MAP.fence.offset + BALANCE.hunting.fenceRadius - 1e-5,
                );
            }
        }
    });
});
