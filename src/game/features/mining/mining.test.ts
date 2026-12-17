import { describe, expect, it } from "vitest";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { addResource, getCount } from "@/game/features/inventory";
import {
    getPlayerMiningRock,
    getRockMetal,
    getRockRegrowProgress,
    getRocks,
    hasOre,
    isPlayerMiningBlocked,
} from "@/game/features/mining";
import { constrainToTerrain } from "@/game/features/terrain";
import { setMoveIntent } from "@/game/features/player";
import { createGame } from "@/game/root/createGame";
import {
    advanceSeconds,
    placePlayer,
    reachCannery,
    reachGrill,
    reachLumberYard,
    reachLevel2,
} from "@/game/root/simulate";
import type { Game } from "@/game/state/game";

const { hitSeconds, metalPerRock, regrowSeconds } = BALANCE.mining;

/** The first rock standing on its own (no other rock in reach of it): the quarry's are close. */
function loneRock(game: Game): number {
    const rocks = getRocks(game);
    return rocks.findIndex((rock, i) =>
        rocks.every((other, j) => j === i || Math.hypot(other.x - rock.x, other.z - rock.z) > 5),
    );
}

/** A level 2 game with the player beside a lone rock (`rock`). */
function besideRock(): { game: Game; rock: number } {
    const game = createGame();
    reachCannery(game);
    const rock = loneRock(game);
    const at = getRocks(game)[rock];
    if (!at) throw new Error("no lone rock");
    placePlayer(game, { x: at.x + at.radius + BALANCE.player.radius + 0.2, z: at.z });
    return { game, rock };
}

const metal = (game: Game) => getCount(game.store.getState(), "player", "metal");

describe("mining", () => {
    it("has no invisible boulders before the cannery opens", () => {
        const locked = createGame();
        reachGrill(locked);
        const unlocked = createGame();
        reachCannery(unlocked);
        const rock = getRocks(unlocked)[0];
        if (!rock) throw new Error("no rock");
        for (const game of [locked, unlocked]) {
            placePlayer(game, rock);
            constrainToTerrain(game, game.world.player, BALANCE.player.radius);
            const gap = Math.hypot(game.world.player.x - rock.x, game.world.player.z - rock.z);
            expect(gap).toBeCloseTo(game === locked ? 0 : rock.radius + BALANCE.player.radius);
        }
    });

    it("reveals ore only once the cannery is built", () => {
        const game = createGame();
        expect(getRocks(game)).toHaveLength(0);
        const expanded = createGame();
        reachLevel2(expanded);
        expect(getRocks(expanded)).toHaveLength(0);
        const yard = createGame();
        reachLumberYard(yard);
        expect(getRocks(yard)).toHaveLength(0);
        expect(getRockMetal(yard, 0)).toBe(0);
        const grill = createGame();
        reachGrill(grill);
        expect(getRocks(grill)).toHaveLength(0);
        reachCannery(game);
        expect(getRocks(game).length).toBeGreaterThanOrEqual(10);
    });

    it("picks a metal off the rock beside the player at every swing, until it is mined out", () => {
        const { game, rock } = besideRock();
        const hits: number[] = [];
        game.events.on("rockHit", (e) => hits.push(e.left));
        advanceSeconds(game, hitSeconds + STEP_SECONDS);
        expect(metal(game)).toBe(1);
        expect(getPlayerMiningRock(game)).toBe(rock);
        advanceSeconds(game, hitSeconds * metalPerRock);
        expect(metal(game)).toBe(metalPerRock);
        expect(hits).toEqual([2, 1, 0]);
        expect(hasOre(game, rock)).toBe(false);
        expect(getPlayerMiningRock(game)).toBe(-1);
    });

    it("grows a mined-out rock's ore back", () => {
        const { game, rock } = besideRock();
        const regrown: number[] = [];
        game.events.on("rockRegrown", (e) => regrown.push(e.rock));
        advanceSeconds(game, hitSeconds * (metalPerRock + 1));
        expect(getRockMetal(game, rock)).toBe(0);
        placePlayer(game, { x: 0, z: 0 });
        advanceSeconds(game, regrowSeconds / 2);
        expect(getRockRegrowProgress(game, rock)).toBeCloseTo(0.5, 1);
        advanceSeconds(game, regrowSeconds / 2 + 0.2);
        expect(getRockMetal(game, rock)).toBe(metalPerRock);
        expect(getRockRegrowProgress(game, rock)).toBe(-1);
        expect(regrown).toEqual([rock]);
    });

    it("doesn't swing with a bag full of metal", () => {
        const { game, rock } = besideRock();
        addResource(game, "player", "metal", BALANCE.player.carryPerGood);
        advanceSeconds(game, hitSeconds * 3);
        expect(getRockMetal(game, rock)).toBe(metalPerRock);
        expect(isPlayerMiningBlocked(game)).toBe(true);
    });

    it("is solid: the player walks round a rock, not through it", () => {
        const { game, rock: index } = besideRock();
        const rock = getRocks(game)[index];
        if (!rock) throw new Error("no rock");
        setMoveIntent(game, -1, 0);
        advanceSeconds(game, 2);
        const { x, z } = game.world.player;
        expect(Math.hypot(x - rock.x, z - rock.z)).toBeGreaterThanOrEqual(
            rock.radius + BALANCE.player.radius - 1e-6,
        );
    });
});
