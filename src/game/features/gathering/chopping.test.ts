import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { addResource, getCount, removeResource } from "@/game/features/inventory";
import { damagePlayer, getPlayerActivity, setMoveIntent } from "@/game/features/player";
import {
    findNearestStandingTree,
    getForestTrees,
    getForestVersion,
    getGateFrames,
    getTreeRegrowProgress,
    isTreeStanding,
    type Tree,
} from "@/game/features/terrain";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, AWAY, placePlayer, reachLevel2 } from "@/game/root/simulate";
import type { Game } from "@/game/state/game";
import { getPlayerChoppingTree, getTreeChops, isTreeChopActive } from "@/game/features/gathering";

const { chopSeconds, logsPerTree, regrowSeconds } = BALANCE.forest;
const RADIUS = BALANCE.player.radius;

/** A level 2 game with the player just east of a tree's trunk (its nearest tree). */
function besideTree(nearby = 1): { game: Game; tree: number; at: Tree } {
    const game = createGame();
    reachLevel2(game);
    const trees = getForestTrees(game);
    for (let index = 0; index < trees.length; index++) {
        const at = trees[index];
        if (!at) continue;
        const spot = { x: at.x + at.radius + RADIUS + 0.05, z: at.z };
        if (findNearestStandingTree(game, spot.x, spot.z) !== index) continue;
        const count = trees.filter(
            (t) =>
                Math.hypot(t.x - spot.x, t.z - spot.z) <=
                t.radius + RADIUS + BALANCE.forest.chopReach,
        ).length;
        if (count !== nearby) continue;
        placePlayer(game, spot);
        return { game, tree: index, at };
    }
    throw new Error("no tree with free ground east of it");
}

const logs = (game: Game) => getCount(game.store.getState(), "player", "log");

/** The spot `besideTree` puts the player on for `tree`. */
function besideTreeSpot(game: Game, tree: number) {
    const at = getForestTrees(game)[tree];
    if (!at) throw new Error("no tree");
    return { x: at.x + at.radius + RADIUS + 0.05, z: at.z };
}

describe("chopping", () => {
    it("takes the axe out only beyond a level 2 gate, and in again on the way back", () => {
        const game = createGame();
        advanceSeconds(game, 0.1);
        expect(game.world.gathering.inForest).toBe(false);
        reachLevel2(game);
        for (const gate of getGateFrames(2)) {
            if (gate.side === "south") continue;
            placePlayer(game, { x: gate.x - gate.outX, z: gate.z - gate.outZ });
            advanceSeconds(game, 0.05);
            expect(game.world.gathering.inForest).toBe(false);
            setMoveIntent(game, gate.outX, gate.outZ);
            advanceSeconds(game, 0.4);
            expect(game.world.gathering.inForest).toBe(true);
            expect(getPlayerChoppingTree(game)).toBe(-1);
            setMoveIntent(game, -gate.outX, -gate.outZ);
            advanceSeconds(game, 0.4);
            expect(game.world.gathering.inForest).toBe(false);
            setMoveIntent(game, 0, 0);
        }
    });

    it("chops only the nearest of three trees in reach, then the next one", () => {
        const { game, tree } = besideTree(3);
        const felled: number[] = [];
        game.events.on("treeFelled", (e) => felled.push(e.tree));
        advanceSeconds(game, chopSeconds / 2);
        const cutting = getTreeChops(game).filter((c) => isTreeChopActive(game, c));
        expect(cutting).toHaveLength(1);
        expect(cutting[0]?.tree).toBe(tree);
        expect(cutting[0]?.progress).toBeCloseTo(0.5);
        advanceSeconds(game, chopSeconds / 2);
        expect(felled).toEqual([tree]);
        expect(logs(game)).toBe(logsPerTree);
        advanceSeconds(game, chopSeconds * 2);
        expect(felled).toHaveLength(3);
        expect(new Set(felled).size).toBe(3);
        expect(logs(game)).toBe(3 * logsPerTree);
    });

    it("keeps cutting while walking past the trees east of the north gate", () => {
        const game = createGame();
        reachLevel2(game);
        placePlayer(game, { x: -1.5, z: -26.55 });
        setMoveIntent(game, 0, -0.6);
        advanceSeconds(game, chopSeconds);
        expect(getPlayerActivity(game)).toBe("walking");
        expect(game.world.player.z).toBeCloseTo(
            -26.55 - BALANCE.player.walkSpeed * 0.6 * chopSeconds,
        );
        expect(logs(game)).toBe(logsPerTree);
        // On to the next tree along the way.
        advanceSeconds(game, 0.1);
        const next = getTreeChops(game).find((c) => isTreeChopActive(game, c));
        expect(next?.progress).toBeGreaterThan(0);
        expect(next?.progress).toBeLessThan(1);
    });

    it("fells the tree the player stands by into two logs, with an axe hit on the way", () => {
        const { game, tree } = besideTree();
        const hits: number[] = [];
        const felled: unknown[] = [];
        game.events.on("treeChopHit", (event) => hits.push(event.tree));
        game.events.on("treeFelled", (event) => felled.push(event));

        advanceSeconds(game, chopSeconds - 0.1);
        expect(getPlayerActivity(game)).toBe("chopping");
        expect(getPlayerChoppingTree(game)).toBe(tree);
        expect(logs(game)).toBe(0);
        advanceSeconds(game, 0.15);
        expect(logs(game)).toBe(logsPerTree);
        expect(isTreeStanding(game, tree)).toBe(false);
        // Every blow but the last, which fells it.
        expect(hits).toEqual(Array.from({ length: BALANCE.forest.chopHits - 1 }, () => tree));
        expect(felled).toEqual([
            {
                tree,
                inventory: "player",
                amount: logsPerTree,
                fromX: game.world.player.x,
                fromZ: game.world.player.z,
            },
        ]);
    });

    it("doesn't chop while the player lies knocked out beside a tree", () => {
        const { game, tree } = besideTree();
        damagePlayer(game, BALANCE.player.health.max, { x: game.world.player.x + 1, z: 0 });
        placePlayer(game, besideTreeSpot(game, tree));
        advanceSeconds(game, BALANCE.player.health.faintSeconds - 0.1);
        expect(isTreeStanding(game, tree)).toBe(true);
        expect(getTreeChops(game).some((c) => isTreeChopActive(game, c))).toBe(false);
    });

    it("shows the chop's progress at the tree while it lasts, and drops it when it stops", () => {
        const { game, tree } = besideTree();
        const active = () => getTreeChops(game).filter((chop) => isTreeChopActive(game, chop));
        advanceSeconds(game, chopSeconds / 2);
        expect(active()).toHaveLength(1);
        expect(active()[0]?.tree).toBe(tree);
        expect(active()[0]?.progress).toBeCloseTo(0.5, 1);

        // Walking off stops it.
        placePlayer(game, AWAY);
        advanceSeconds(game, 0.2);
        expect(active()).toHaveLength(0);

        // Felled: its slot is freed.
        const other = besideTree();
        advanceSeconds(other.game, chopSeconds + 0.1);
        expect(getTreeChops(other.game).some((chop) => chop.tree === other.tree)).toBe(false);
    });

    it("chops while pushing into the tree and cancels when walking out of reach", () => {
        const { game, tree } = besideTree();
        setMoveIntent(game, -1, 0); // into the trunk: held in place
        advanceSeconds(game, chopSeconds + 0.1);
        expect(isTreeStanding(game, tree)).toBe(false);
        expect(logs(game)).toBe(logsPerTree);

        const passer = besideTree();
        setMoveIntent(passer.game, 1, 0); // away from it
        advanceSeconds(passer.game, chopSeconds + 0.1);
        expect(isTreeStanding(passer.game, passer.tree)).toBe(true);
    });

    it("leaves a stump to walk over, which grows back once the player is off it", () => {
        const { game, tree, at } = besideTree();
        const version = getForestVersion(game);
        advanceSeconds(game, chopSeconds + 0.1);
        expect(getForestVersion(game)).toBe(version + 1);

        // Nothing stops the player crossing the stump.
        placePlayer(game, { x: at.x + 1, z: at.z });
        setMoveIntent(game, -1, 0);
        advanceSeconds(game, 0.2);
        setMoveIntent(game, 0, 0);
        expect(game.world.player.x).toBeLessThan(at.x + 0.1);

        // Its regrowth shows how far along it is; standing on it holds it back.
        expect(getTreeRegrowProgress(game, tree)).toBeLessThan(0.01);
        advanceSeconds(game, regrowSeconds / 2);
        expect(getTreeRegrowProgress(game, tree)).toBeCloseTo(0.5, 2);
        advanceSeconds(game, regrowSeconds / 2);
        expect(isTreeStanding(game, tree)).toBe(false);
        expect(getTreeRegrowProgress(game, tree)).toBe(1);
        const regrown: number[] = [];
        game.events.on("treeRegrown", (event) => regrown.push(event.tree));
        placePlayer(game, AWAY);
        advanceSeconds(game, 0.1);
        expect(isTreeStanding(game, tree)).toBe(true);
        expect(regrown).toEqual([tree]);
        expect(getTreeRegrowProgress(game, tree)).toBe(-1);
    });

    it("drops the remaining log when the bag has room for just one more log", () => {
        const { game, tree } = besideTree();
        addResource(game, "player", "log", BALANCE.player.carryPerGood - 1);
        advanceSeconds(game, chopSeconds);
        expect(logs(game)).toBe(BALANCE.player.carryPerGood);
        expect(isTreeStanding(game, tree)).toBe(false);
        expect(game.world.gathering.droppedLogs).toHaveLength(1);
    });

    it("keeps room for logs however many fish the player carries", () => {
        const { game, tree } = besideTree();
        addResource(game, "player", "fish", BALANCE.player.carryPerGood);
        advanceSeconds(game, chopSeconds);
        expect(isTreeStanding(game, tree)).toBe(false);
        expect(logs(game)).toBe(logsPerTree);
        expect(game.world.gathering.droppedLogs).toHaveLength(0);
        expect(getCount(game.store.getState(), "player", "fish")).toBe(BALANCE.player.carryPerGood);
    });

    it("cuts through a full bag and lets the player walk back for one log at a time", () => {
        const { game, tree, at } = besideTree();
        const capacity = BALANCE.player.carryPerGood;
        const picked: unknown[] = [];
        game.events.on("logPickedUp", (e) => picked.push(e));
        addResource(game, "player", "log", capacity);
        advanceSeconds(game, chopSeconds);
        expect(isTreeStanding(game, tree)).toBe(false);
        const dropped = game.world.gathering.droppedLogs;
        expect(dropped).toHaveLength(2);
        placePlayer(game, at);
        advanceSeconds(game, 0.1);
        expect(picked).toHaveLength(0);
        expect(logs(game)).toBe(capacity);
        placePlayer(game, AWAY);
        removeResource(game, "player", "log", 1);
        advanceSeconds(game, 1);
        expect(dropped).toHaveLength(2);
        placePlayer(game, at);
        advanceSeconds(game, 0.1);
        expect(logs(game)).toBe(capacity);
        expect(picked).toHaveLength(1);
        expect(dropped).toHaveLength(1);
        removeResource(game, "player", "log", 2);
        advanceSeconds(game, 0.15);
        expect(logs(game)).toBe(capacity - 1);
        expect(picked).toHaveLength(2);
        expect(dropped).toHaveLength(0);
    });

    it("expires unclaimed logs at exactly 30 game seconds, before pickup", () => {
        const { game, at } = besideTree();
        addResource(game, "player", "log", BALANCE.player.carryPerGood);
        advanceSeconds(game, chopSeconds);
        placePlayer(game, AWAY);
        advanceSeconds(game, 29.95);
        expect(game.world.gathering.droppedLogs).toHaveLength(2);
        removeResource(game, "player", "log", 2);
        placePlayer(game, at);
        advanceSeconds(game, 0.05);
        expect(game.world.gathering.droppedLogs).toHaveLength(0);
        expect(logs(game)).toBe(BALANCE.player.carryPerGood - 2);
    });
});
