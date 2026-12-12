import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { addResource, getCount } from "@/game/features/inventory";
import { getPlayerActivity, setMoveIntent } from "@/game/features/player";
import {
    findNearestStandingTree,
    getForestTrees,
    getForestVersion,
    getTreeRegrowProgress,
    isTreeStanding,
    type Tree,
} from "@/game/features/terrain";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, AWAY, placePlayer, reachLevel2 } from "@/game/root/simulate";
import type { Game } from "@/game/state/game";
import {
    getPlayerChoppingTree,
    getTreeChops,
    isPlayerBlockedFull,
    isTreeChopActive,
} from "@/game/features/gathering";

const { chopSeconds, logsPerTree, regrowSeconds } = BALANCE.forest;
const RADIUS = BALANCE.player.radius;

/** A level 2 game with the player just east of a tree's trunk (its nearest tree). */
function besideTree(): { game: Game; tree: number; at: Tree } {
    const game = createGame();
    reachLevel2(game);
    const trees = getForestTrees(game);
    for (let index = 0; index < trees.length; index++) {
        const at = trees[index];
        if (!at) continue;
        const spot = { x: at.x + at.radius + RADIUS + 0.05, z: at.z };
        if (findNearestStandingTree(game, spot.x, spot.z) !== index) continue;
        placePlayer(game, spot);
        return { game, tree: index, at };
    }
    throw new Error("no tree with free ground east of it");
}

const logs = (game: Game) => getCount(game.store.getState(), "player", "log");

describe("chopping", () => {
    it("fells the tree the player stands by into two logs, with axe hits on the way", () => {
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
        expect(hits).toEqual([tree, tree]);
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

    it("chops while the player walks into the tree, but not while walking past", () => {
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

    it("takes only the logs that fit, and stops with a full bag", () => {
        const { game, tree } = besideTree();
        addResource(game, "player", "fish", BALANCE.player.carryCapacity - 1);
        advanceSeconds(game, chopSeconds + 0.1);
        expect(logs(game)).toBe(1);
        expect(isTreeStanding(game, tree)).toBe(false);

        const full = besideTree();
        const heard: unknown[] = [];
        full.game.events.on("inventoryFull", (event) => heard.push(event));
        addResource(full.game, "player", "fish", BALANCE.player.carryCapacity);
        advanceSeconds(full.game, chopSeconds * 2);
        expect(isTreeStanding(full.game, full.tree)).toBe(true);
        expect(isPlayerBlockedFull(full.game)).toBe(true);
        expect(heard).toEqual([{ inventory: "player" }]);
    });
});
