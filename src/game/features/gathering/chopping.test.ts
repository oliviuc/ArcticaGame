import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { addResource, getCount, removeResource } from "@/game/features/inventory";
import { getMoney } from "@/game/features/economy";
import { damagePlayer, dash, getPlayerActivity, setMoveIntent } from "@/game/features/player";
import {
    findNearestStandingTree,
    getForestTrees,
    getForestVersion,
    getGateFrames,
    getTreeRegrowProgress,
    isTreeGolden,
    isTreeStanding,
    type Tree,
} from "@/game/features/terrain";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, AWAY, placePlayer, reachLevel2 } from "@/game/root/simulate";
import type { Game } from "@/game/state/game";
import {
    getPlayerChoppingTree,
    getTimberChain,
    getTreeChops,
    isTreeChopActive,
    stepAxe,
} from "@/game/features/gathering";

const { chopSeconds, chopHits, logsPerTree, regrowSeconds, dropSettle, pickupInterval, timber } =
    BALANCE.forest;
const { golden } = BALANCE.forest;
const RADIUS = BALANCE.player.radius;
/** Long enough for `count` loose logs beside the player to settle and fly into the bag. */
const collectSeconds = (count: number) => dropSettle + (count + 1) * pickupInterval;

/** A level 2 game with the player just east of a tree's trunk (its nearest tree). */
function besideTree(nearby = 1): { game: Game; tree: number; at: Tree } {
    const game = createGame();
    reachLevel2(game);
    // The golden pines are rolled on the first step at the new level.
    advanceSeconds(game, 0.05);
    const trees = getForestTrees(game);
    for (let index = 0; index < trees.length; index++) {
        const at = trees[index];
        if (!at) continue;
        const spot = { x: at.x + at.radius + RADIUS + 0.05, z: at.z };
        if (findNearestStandingTree(game, spot.x, spot.z) !== index) continue;
        const inReach = trees.filter(
            (t) =>
                Math.hypot(t.x - spot.x, t.z - spot.z) <=
                t.radius + RADIUS + BALANCE.forest.chopReach,
        );
        if (inReach.length !== nearby) continue;
        if (inReach.some((t) => isTreeGolden(game, trees.indexOf(t)))) continue;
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

function createGameAtLevel2(): Game {
    const game = createGame();
    reachLevel2(game);
    return game;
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

    it("cuts every tree in reach in time with one swing, so they come down together", () => {
        const { game, tree } = besideTree(3);
        const felled: number[] = [];
        const hits: number[] = [];
        game.events.on("treeFelled", (e) => felled.push(e.tree));
        game.events.on("treeChopHit", (e) => hits.push(e.hit));
        advanceSeconds(game, chopSeconds / 2);
        const cutting = getTreeChops(game).filter((c) => isTreeChopActive(game, c));
        expect(cutting).toHaveLength(3);
        for (const cut of cutting) expect(cut.progress).toBeCloseTo(0.5);
        // The nearest is still the one the axe is aimed at.
        expect(getPlayerChoppingTree(game)).toBe(tree);
        expect(felled).toEqual([]);
        advanceSeconds(game, chopSeconds / 2);
        expect(felled).toHaveLength(3);
        expect(new Set(felled).size).toBe(3);
        // Every blow landed on all three at once.
        expect(hits).toEqual(
            Array.from({ length: 3 * (chopHits - 1) }, (_, i) => Math.floor(i / 3) + 1),
        );
        // Their logs burst out onto the snow and fly into the bag from there.
        expect(logs(game)).toBe(0);
        expect(game.world.gathering.droppedLogs).toHaveLength(3 * logsPerTree);
        advanceSeconds(game, collectSeconds(3 * logsPerTree));
        expect(logs(game)).toBe(3 * logsPerTree);
        expect(game.world.gathering.droppedLogs).toHaveLength(0);
    });

    it("lands the swing's blow on a tree that comes into reach halfway through it", () => {
        const { game, tree } = besideTree();
        // Halfway to the first of the three blows already.
        game.world.gathering.swingPhase = 0.5;
        const hits: number[] = [];
        game.events.on("treeChopHit", (e) => hits.push(e.tree));
        advanceSeconds(game, chopSeconds / chopHits / 2);
        expect(hits).toEqual([tree]);
    });

    it("keeps cutting while walking past the trees east of the north gate", () => {
        const game = createGame();
        reachLevel2(game);
        placePlayer(game, { x: -1.5, z: -26.55 });
        setMoveIntent(game, 0, -0.6);
        const felled: number[] = [];
        game.events.on("treeFelled", (e) => felled.push(e.tree));
        advanceSeconds(game, chopSeconds);
        expect(getPlayerActivity(game)).toBe("walking");
        expect(game.world.player.z).toBeCloseTo(
            -26.55 - BALANCE.player.walkSpeed * 0.6 * chopSeconds,
        );
        expect(felled.length).toBeGreaterThan(0);
        // The logs catch up with them as they walk on.
        advanceSeconds(game, dropSettle + pickupInterval);
        expect(logs(game)).toBeGreaterThan(0);
    });

    it("fells the tree the player stands by into two logs, with axe hits on the way", () => {
        const { game, tree } = besideTree();
        const hits: number[] = [];
        const felled: unknown[] = [];
        const picked: unknown[] = [];
        game.events.on("treeChopHit", (event) => hits.push(event.hit));
        game.events.on("treeFelled", (event) => felled.push(event));
        game.events.on("logPickedUp", (event) => picked.push(event));

        advanceSeconds(game, chopSeconds - 0.1);
        expect(getPlayerActivity(game)).toBe("chopping");
        expect(getPlayerChoppingTree(game)).toBe(tree);
        expect(isTreeStanding(game, tree)).toBe(true);
        advanceSeconds(game, 0.15);
        expect(isTreeStanding(game, tree)).toBe(false);
        // Every blow but the last, which fells it.
        expect(hits).toEqual(Array.from({ length: chopHits - 1 }, (_, i) => i + 1));
        expect(felled).toEqual([
            {
                tree,
                inventory: "player",
                amount: 0,
                golden: false,
                fromX: game.world.player.x,
                fromZ: game.world.player.z,
            },
        ]);
        // The logs lie where they burst out until they have settled, then fly in one by one.
        expect(logs(game)).toBe(0);
        expect(game.world.gathering.droppedLogs).toHaveLength(logsPerTree);
        advanceSeconds(game, dropSettle - 0.1);
        expect(logs(game)).toBe(0);
        advanceSeconds(game, 0.05);
        expect(logs(game)).toBe(1);
        advanceSeconds(game, pickupInterval);
        expect(logs(game)).toBe(logsPerTree);
        expect(picked).toHaveLength(logsPerTree);
    });

    it("fells everything in reach outright with a dash, for one skill hit", () => {
        const { game } = besideTree(3);
        const felled: number[] = [];
        const skill: string[] = [];
        game.events.on("treeFelled", (e) => felled.push(e.tree));
        game.events.on("skillHit", (e) => skill.push(e.kind));
        setMoveIntent(game, -1, 0);
        dash(game);
        advanceSeconds(game, 0.05);
        expect(felled).toHaveLength(3);
        expect(skill).toEqual(["log"]);
    });

    it("builds a TIMBER chain that speeds the axe up, pays at milestones and runs out", () => {
        const { game, tree } = besideTree();
        const chains: unknown[] = [];
        const ended: unknown[] = [];
        game.events.on("timberChain", (e) => chains.push(e));
        game.events.on("timberChainEnded", (e) => ended.push(e));
        // Four trees into a chain: the fifth is a milestone.
        game.world.gathering.timberChain = timber.milestone - 1;
        game.world.gathering.timberUntil = game.world.time + timber.window;
        const money = getMoney(game.store.getState());
        const speed = 1 + (timber.milestone - 1) * timber.speedPerTree;
        advanceSeconds(game, Math.ceil((chopSeconds / speed) * 20) / 20);
        expect(isTreeStanding(game, tree)).toBe(false);
        expect(chains).toEqual([{ chain: timber.milestone, bonus: timber.bonusPerTier }]);
        expect(getMoney(game.store.getState())).toBe(money + timber.bonusPerTier);
        expect(getTimberChain(game)).toBe(timber.milestone);

        placePlayer(game, AWAY);
        advanceSeconds(game, timber.window - 0.1);
        expect(ended).toEqual([]);
        advanceSeconds(game, 0.15);
        expect(ended).toEqual([{ chain: timber.milestone }]);
        expect(getTimberChain(game)).toBe(0);
    });

    it("pays a golden pine's jackpot to the player, and lumberjacks leave it standing", () => {
        const { game, tree } = besideTree();
        game.world.terrain.forest.golden[tree] = 1;
        expect(isTreeGolden(game, tree)).toBe(true);
        const spot = { ...game.world.player };
        placePlayer(game, AWAY);
        expect(stepAxe(game, "worker:lumberjack_1", spot, 0.05)).toBe(-1);

        const felled: boolean[] = [];
        game.events.on("treeFelled", (e) => felled.push(e.golden));
        const money = getMoney(game.store.getState());
        placePlayer(game, spot);
        advanceSeconds(game, chopSeconds);
        expect(felled).toEqual([true]);
        expect(isTreeGolden(game, tree)).toBe(false);
        expect(getMoney(game.store.getState())).toBe(money + golden.cash);
        expect(game.world.gathering.droppedLogs).toHaveLength(golden.logs);
        advanceSeconds(game, collectSeconds(golden.logs));
        expect(logs(game)).toBe(golden.logs);
    });

    it("rolls a few golden pines for the forest, the same in every game", () => {
        const pines = () => {
            const game = createGame();
            reachLevel2(game);
            advanceSeconds(game, 0.05);
            return getForestTrees(game)
                .map((_, i) => i)
                .filter((i) => isTreeGolden(game, i));
        };
        const first = pines();
        expect(first.length).toBeGreaterThan(3);
        expect(first.length).toBeLessThan(getForestTrees(createGameAtLevel2()).length / 10);
        expect(pines()).toEqual(first);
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
        advanceSeconds(game, collectSeconds(logsPerTree));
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

    it("leaves the log that doesn't fit on the snow when the bag has room for just one more", () => {
        const { game, tree } = besideTree();
        addResource(game, "player", "log", BALANCE.player.carryPerGood - 1);
        advanceSeconds(game, chopSeconds + collectSeconds(logsPerTree));
        expect(logs(game)).toBe(BALANCE.player.carryPerGood);
        expect(isTreeStanding(game, tree)).toBe(false);
        expect(game.world.gathering.droppedLogs).toHaveLength(1);
    });

    it("keeps room for logs however many fish the player carries", () => {
        const { game, tree } = besideTree();
        addResource(game, "player", "fish", BALANCE.player.carryPerGood);
        advanceSeconds(game, chopSeconds + collectSeconds(logsPerTree));
        expect(isTreeStanding(game, tree)).toBe(false);
        expect(logs(game)).toBe(logsPerTree);
        expect(game.world.gathering.droppedLogs).toHaveLength(0);
        expect(getCount(game.store.getState(), "player", "fish")).toBe(BALANCE.player.carryPerGood);
    });

    it("cuts through a full bag, and the logs fly in from a distance once there is room", () => {
        const { game, tree, at } = besideTree();
        const capacity = BALANCE.player.carryPerGood;
        const picked: unknown[] = [];
        game.events.on("logPickedUp", (e) => picked.push(e));
        addResource(game, "player", "log", capacity);
        advanceSeconds(game, chopSeconds + collectSeconds(logsPerTree));
        expect(isTreeStanding(game, tree)).toBe(false);
        const dropped = game.world.gathering.droppedLogs;
        expect(dropped).toHaveLength(logsPerTree);
        expect(picked).toHaveLength(0);
        expect(logs(game)).toBe(capacity);

        // Out of their reach nothing comes, room or not.
        placePlayer(game, AWAY);
        removeResource(game, "player", "log", 1);
        advanceSeconds(game, 1);
        expect(dropped).toHaveLength(logsPerTree);

        // A few metres off is near enough: one flies in, and the bag is full again.
        placePlayer(game, { x: at.x + BALANCE.forest.pickupRadius - 1.5, z: at.z });
        advanceSeconds(game, 0.5);
        expect(logs(game)).toBe(capacity);
        expect(picked).toHaveLength(1);
        expect(dropped).toHaveLength(logsPerTree - 1);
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
