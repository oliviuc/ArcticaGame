import { PURCHASES } from "@/game/content/purchases";
import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { GATHER_SPOT_IDS, GATHER_SPOTS } from "@/game/content/gatherSpots";
import { MAP } from "@/game/content/map";
import { MAP_LEVEL_IDS, MAP_LEVELS, type MapLevel } from "@/game/content/mapLevels";
import type { Point } from "@/game/core/math/vec2";
import { earnMoney } from "@/game/features/economy";
import { addResource } from "@/game/features/inventory";
import { setMoveIntent } from "@/game/features/player";
import { isPurchaseAvailable, payTowardsPurchase } from "@/game/features/purchases";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, placePlayer } from "@/game/root/simulate";
import {
    distanceFromPond,
    distanceFromSettlement,
    expandMap,
    getMapLevel,
    isTreeStanding,
} from "@/game/features/terrain";
import { growForest } from "./forest";
import { MAP_SHAPES, type GateFrame } from "./mapShapes";

const RADIUS = BALANCE.player.radius;
/** The fence's solid band, measured from the settlement's outline. */
const FENCE_OUTSIDE = 2 * MAP.fence.offset;

function gameAt(level: MapLevel) {
    const game = createGame();
    if (level > 1) expandMap(game, level);
    return game;
}

/** Walks the player from `from` in direction (dx, dz) for `seconds`; returns where they end up. */
function walk(level: MapLevel, from: Point, dx: number, dz: number, seconds: number): Point {
    const game = gameAt(level);
    placePlayer(game, from);
    setMoveIntent(game, dx, dz);
    advanceSeconds(game, seconds);
    return { x: game.world.player.x, z: game.world.player.z };
}

/** A point `along` metres along the fence from the gate's middle and `out` metres outwards. */
function nearGate(gate: GateFrame, along: number, out: number): Point {
    return {
        x: gate.x + gate.alongX * along + gate.outX * out,
        z: gate.z + gate.alongZ * along + gate.outZ * out,
    };
}

const sideGates = MAP_SHAPES[2].gates.filter((gate) => gate.side !== "south");

describe("pond", () => {
    it("stops the player at the shore instead of walking onto the water", () => {
        const game = createGame();
        const dock = GATHER_SPOTS.dock_2;
        placePlayer(game, dock.position);
        // Walk straight at the ice hole for a while.
        setMoveIntent(game, dock.source.x - dock.position.x, dock.source.z - dock.position.z);
        advanceSeconds(game, 3);
        const { x, z } = game.world.player;
        expect(distanceFromPond(x, z)).toBeGreaterThanOrEqual(RADIUS - 1e-6);
        // ...still close enough to keep fishing.
        expect(Math.hypot(x - dock.position.x, z - dock.position.z)).toBeLessThan(dock.radius);
    });

    it("lets every dock be reached on foot", () => {
        for (const spot of GATHER_SPOT_IDS) {
            const { position, source } = GATHER_SPOTS[spot];
            expect(distanceFromPond(position.x, position.z)).toBeGreaterThan(RADIUS);
            expect(distanceFromPond(source.x, source.z)).toBeLessThan(-1); // hole in open water
        }
    });
});

describe("map level", () => {
    it("grows to level 2 when the house is upgraded, offered once the first fisherman is hired", () => {
        const game = createGame();
        earnMoney(game, 2000);
        expect(getMapLevel(game.store.getState())).toBe(1);
        expect(isPurchaseAvailable(game.store.getState(), "house_level_2")).toBe(false);
        game.store.setState({ purchases: { paid: { fisherman_1: 50 } } });
        expect(isPurchaseAvailable(game.store.getState(), "house_level_2")).toBe(true);
        expect(payTowardsPurchase(game, "house_level_2", PURCHASES.house_level_2.cost)).toEqual({
            ok: true,
        });
        expect(getMapLevel(game.store.getState())).toBe(2);
    });

    it("announces the expansion once, with the level it grew from", () => {
        const game = createGame();
        const heard: unknown[] = [];
        game.events.on("mapExpanded", (event) => heard.push(event));
        expandMap(game, 2);
        expandMap(game, 2);
        expect(heard).toEqual([{ from: 1, level: 2 }]);
    });

    it("never shrinks or grows to the level it is already at", () => {
        const game = gameAt(2);
        expect(expandMap(game, 2)).toEqual({ ok: false, reason: "not_bigger" });
        expect(expandMap(game, 1)).toEqual({ ok: false, reason: "not_bigger" });
        expect(getMapLevel(game.store.getState())).toBe(2);
    });
});

describe("fence", () => {
    it("keeps the player inside the rounded corners, sliding along the fence", () => {
        // Walk into the north-east corner, which the rounded fence cuts off.
        const end = walk(1, { x: 10, z: -4 }, 1, -1, 6);
        expect(distanceFromSettlement(1, end.x, end.z)).toBeLessThanOrEqual(-RADIUS + 1e-6);
        // Well short of the world's corner, which lies outside the fence.
        const { world } = MAP_LEVELS[1];
        expect(Math.hypot(world.maxX - end.x, world.minZ - end.z)).toBeGreaterThan(3);
    });

    it("never lets the player out through the south gate, which is for customers", () => {
        for (const level of MAP_LEVEL_IDS) {
            const end = walk(level, { x: MAP.gate.x, z: 15 }, 0, 1, 4);
            expect(end.z).toBeLessThanOrEqual(MAP_LEVELS[level].world.maxZ - RADIUS + 1e-6);
        }
    });

    it("has a gate in the middle of the west, north and east sides at level 2", () => {
        expect(sideGates.map((gate) => gate.side)).toEqual(["west", "north", "east"]);
        expect(MAP_SHAPES[1].gates.map((gate) => gate.side)).toEqual(["south"]);
    });

    it("lets the player out into the forest through each side gate, and back in", () => {
        for (const gate of sideGates) {
            const out = walk(2, nearGate(gate, 0.5, -4), gate.outX, gate.outZ, 2.5);
            expect(distanceFromSettlement(2, out.x, out.z)).toBeGreaterThan(FENCE_OUTSIDE);
            const back = walk(2, nearGate(gate, -0.5, 4), -gate.outX, -gate.outZ, 2.5);
            expect(distanceFromSettlement(2, back.x, back.z)).toBeLessThan(0);
        }
    });

    it("blocks the player beside a gate's posts, from inside and from outside", () => {
        const offset = MAP.fence.offset;
        // Beside a gate the fence is the gate's straight line; elsewhere, the outline's polygon
        // (within 5 mm of the curve). They meet within a centimetre.
        const tolerance = 0.01;
        for (const gate of sideGates) {
            for (const along of [-2.6, 2.6, 8]) {
                const fromInside = walk(2, nearGate(gate, along, -3), gate.outX, gate.outZ, 2);
                const inside = distanceFromSettlement(2, fromInside.x, fromInside.z);
                expect(inside).toBeCloseTo(-RADIUS, 1);
                expect(inside).toBeLessThanOrEqual(-RADIUS + tolerance);
                const outside = nearGate(gate, along, offset + RADIUS + 1.5);
                const fromOutside = walk(2, outside, -gate.outX, -gate.outZ, 2);
                const beyond = distanceFromSettlement(2, fromOutside.x, fromOutside.z);
                expect(beyond).toBeGreaterThanOrEqual(FENCE_OUTSIDE + RADIUS - tolerance);
            }
        }
    });
});

describe("forest", () => {
    const { forest, world } = MAP_LEVELS[2];
    const { trees, settlement, gates, clearings } = MAP_SHAPES[2];

    it("grows the same trees in every game, only beyond level 1", () => {
        expect(MAP_SHAPES[1].trees).toHaveLength(0);
        // The bear dens and the ore rocks out in the forest take the room of some trees.
        expect(trees.length).toBeGreaterThan(140);
        expect(growForest(forest, world, settlement, gates, clearings)).toEqual(trees);
    });

    it("grows no tree in a bear den or on the ground round an ore rock", () => {
        expect(clearings.length).toBeGreaterThan(0);
        for (const tree of trees) {
            for (const clearing of clearings) {
                const distance = Math.hypot(tree.x - clearing.x, tree.z - clearing.z);
                expect(distance).toBeGreaterThanOrEqual(clearing.radius);
            }
        }
    });

    it("leaves a walk round the fence, paths from the side gates and the world's edge free", () => {
        for (const tree of trees) {
            const fromSettlement = distanceFromSettlement(2, tree.x, tree.z);
            expect(fromSettlement).toBeGreaterThanOrEqual(
                FENCE_OUTSIDE + forest.clearing + tree.radius,
            );
            expect(tree.x - tree.radius).toBeGreaterThanOrEqual(world.minX + forest.edgeMargin);
            expect(tree.x + tree.radius).toBeLessThanOrEqual(world.maxX - forest.edgeMargin);
            expect(tree.z - tree.radius).toBeGreaterThanOrEqual(world.minZ + forest.edgeMargin);
            expect(tree.z + tree.radius).toBeLessThanOrEqual(world.maxZ - forest.edgeMargin);
            for (const gate of sideGates) {
                const along = (tree.x - gate.x) * gate.alongX + (tree.z - gate.z) * gate.alongZ;
                const out = (tree.x - gate.x) * gate.outX + (tree.z - gate.z) * gate.outZ;
                if (out > 0) {
                    expect(Math.abs(along)).toBeGreaterThanOrEqual(
                        forest.pathWidth / 2 + tree.radius,
                    );
                }
            }
        }
    });

    it("lets the player walk a gate's path to the edge of the world", () => {
        for (const gate of sideGates) {
            const end = walk(2, nearGate(gate, 0, -2), gate.outX, gate.outZ, 8);
            const { world: edge } = MAP_LEVELS[2];
            const reached =
                gate.side === "west"
                    ? end.x - edge.minX
                    : gate.side === "east"
                      ? edge.maxX - end.x
                      : end.z - edge.minZ;
            expect(reached).toBeCloseTo(RADIUS, 6);
        }
    });

    it("blocks movement until the tree falls, even when the bag is full", () => {
        // One with no other tree in the way of walking up to it from the east.
        const index = trees.findIndex((at) =>
            trees.every(
                (other) => other === at || Math.hypot(other.x - at.x - 2, other.z - at.z) > 4,
            ),
        );
        const tree = trees[index];
        if (!tree) throw new Error("no trees");
        const reach = tree.radius + RADIUS;
        for (const full of [false, true]) {
            const game = gameAt(2);
            if (full) addResource(game, "player", "fish", BALANCE.player.carryPerGood);
            placePlayer(game, { x: tree.x + reach + 0.5, z: tree.z });
            setMoveIntent(game, -1, 0);
            const player = game.world.player;
            const distance = () => Math.hypot(player.x - tree.x, player.z - tree.z);
            advanceSeconds(game, 0.5);
            expect(isTreeStanding(game, index)).toBe(true);
            expect(distance()).toBeGreaterThanOrEqual(reach - 1e-6);
            advanceSeconds(game, 0.5);
            expect(isTreeStanding(game, index)).toBe(false);
            expect(distance()).toBeLessThan(reach);
        }
    });
});

describe("house", () => {
    it("is solid at every level, right behind its door", () => {
        for (const level of MAP_LEVEL_IDS) {
            const { center, halfDepth } = MAP_LEVELS[level].house;
            const end = walk(level, MAP.playerSpawn, 0, -1, 2);
            expect(end.z).toBeCloseTo(center.z + halfDepth + RADIUS, 6);
        }
    });
});
