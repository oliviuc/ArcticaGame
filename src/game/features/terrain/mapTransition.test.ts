import { describe, expect, it } from "vitest";
import { isMapLevel, MAP_LEVEL_IDS, MAP_LEVELS, type MapLevel } from "@/game/content/mapLevels";
import { createSquashMove } from "@/game/core/render/motion/squash";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds } from "@/game/root/simulate";
import { expandMap } from "./terrain";
import {
    arrivingAt,
    arrivingSize,
    followingSize,
    getMapGrowth,
    getMapTransitionTime,
    goneAt,
    isMapTransitionPlaying,
    leavingAt,
    leavingSize,
    MAP_TRANSITION,
    MAP_TRANSITION_IDLE,
    MAP_TRANSITION_SECONDS,
    moveInPlace,
    moveWithMap,
    moveWithMarket,
    transitionOrigin,
    transitionReach,
} from "./mapTransition";
import { MAP_SHAPES } from "./mapShapes";
import { WALL_ROCKS } from "./render/sceneryLayout";

/** A game whose map has just grown from level 1 to 2, `seconds` ago. */
function grownGame(seconds: number) {
    const game = createGame();
    expandMap(game, 2);
    advanceSeconds(game, seconds);
    return game;
}

const marketDelta = () => ({
    x: MAP_LEVELS[1].marketShift.x - MAP_LEVELS[2].marketShift.x,
    z: MAP_LEVELS[1].marketShift.z - MAP_LEVELS[2].marketShift.z,
});

describe("map transition timing", () => {
    it("never springs a new piece up where an old one is still going", () => {
        for (const level of MAP_LEVEL_IDS) {
            const from = level - 1;
            if (!isMapLevel(from)) continue;
            const origin = transitionOrigin(level);
            const leaveReach = transitionReach(from, origin);
            const arriveReach = transitionReach(level, origin);
            // Old pieces stand up to `leaveReach` from the origin; both ripples are linear.
            for (const distance of [0, leaveReach / 2, leaveReach]) {
                expect(arrivingAt(distance, arriveReach)).toBeGreaterThan(
                    goneAt(distance, leaveReach),
                );
            }
        }
        expect(arrivingSize(MAP_TRANSITION.placeStart, 0, 100)).toBe(0);
        expect(arrivingAt(0, 100)).toBe(MAP_TRANSITION.placeStart);
    });

    it("raises the new walls right behind the old ones, never on top of them", () => {
        const origin = transitionOrigin(2);
        const leaveReach = transitionReach(1, origin);
        for (const distance of [10, leaveReach / 2, leaveReach, leaveReach * 1.4]) {
            const gone = goneAt(Math.min(distance, leaveReach), leaveReach);
            expect(followingSize(gone, distance, leaveReach)).toBe(0);
            const settled = gone + MAP_TRANSITION.pop + 0.001;
            expect(followingSize(settled, distance, leaveReach)).toBe(1);
        }
    });

    it("leaves the ground round the house bare for only a moment", () => {
        const bare = MAP_TRANSITION.placeStart - goneAt(0, 1);
        expect(bare).toBeGreaterThan(0);
        expect(bare).toBeLessThan(0.11);
    });

    it("goes in half a second, springs up over the next one", () => {
        expect(goneAt(1, 1)).toBeCloseTo(0.5);
        expect(MAP_TRANSITION.placeStart).toBeCloseTo(0.5);
        expect(MAP_TRANSITION_SECONDS).toBeCloseTo(1.5);
        expect(MAP_TRANSITION.placeStart + MAP_TRANSITION.house).toBeLessThanOrEqual(
            MAP_TRANSITION_SECONDS,
        );
    });

    it("clears faster than it places", () => {
        expect(MAP_TRANSITION.leave).toBeLessThan(MAP_TRANSITION.pop);
        expect(MAP_TRANSITION.clearSpread).toBeLessThan(MAP_TRANSITION.placeSpread);
        expect(goneAt(1, 1)).toBeLessThan(MAP_TRANSITION.placeStart + MAP_TRANSITION.pop);
    });

    it("goes and springs up in a ripple out from the house", () => {
        expect(leavingAt(5, 50)).toBeLessThan(leavingAt(20, 50));
        expect(arrivingAt(5, 50)).toBeLessThan(arrivingAt(20, 50));
        const at = leavingAt(10, 50);
        expect(leavingSize(at, 10, 50)).toBe(1);
        // A small hop up before it drops away.
        expect(leavingSize(at + MAP_TRANSITION.leave * 0.4, 10, 50)).toBeGreaterThan(1);
    });

    it("lasts until the furthest tree and rock of every level has settled", () => {
        for (const level of MAP_LEVEL_IDS) {
            const origin = transitionOrigin(level);
            const pieces = [...MAP_SHAPES[level].trees, ...WALL_ROCKS[level]];
            const furthest = Math.max(
                ...pieces.map((p) => Math.hypot(p.x - origin.x, p.z - origin.z)),
            );
            const reach = transitionReach(level, origin);
            expect(furthest).toBeLessThanOrEqual(reach);
            expect(arrivingSize(MAP_TRANSITION_SECONDS, furthest, reach)).toBe(1);
        }
    });
});

describe("map transition clock", () => {
    it("plays nothing on a map that has not grown in this session", () => {
        const game = createGame();
        expect(getMapGrowth(game)).toBeNull();
        expect(getMapTransitionTime(game, 0)).toBe(MAP_TRANSITION_IDLE);
        expect(isMapTransitionPlaying(game, 0)).toBe(false);
    });

    it("runs on the simulation's clock from the moment the map grows", () => {
        const game = grownGame(0.5);
        expect(getMapGrowth(game)?.from).toBe(1);
        expect(getMapTransitionTime(game, 0)).toBeCloseTo(0.5, 5);
        expect(getMapTransitionTime(game, 0.5)).toBeGreaterThan(0.5);
        expect(isMapTransitionPlaying(game, 0)).toBe(true);
        advanceSeconds(game, MAP_TRANSITION_SECONDS);
        expect(isMapTransitionPlaying(game, 0)).toBe(false);
    });
});

describe("moving with the map", () => {
    it("shows the market at its old place while the ground clears, then pops it at the new", () => {
        const move = createSquashMove();
        const delta = marketDelta();
        const clearing = grownGame(MAP_TRANSITION.clearStart + 0.05);
        moveWithMarket(clearing, 0, 10, 5, move);
        expect(move.offsetX).toBeCloseTo(delta.x);
        expect(move.offsetZ).toBeCloseTo(delta.z);
        expect(move.size).toBeGreaterThan(0);

        const cleared = grownGame(MAP_TRANSITION.placeStart - 0.02);
        moveWithMarket(cleared, 0, 10, 5, move);
        expect(move.size).toBe(0);

        const placed = grownGame(MAP_TRANSITION_SECONDS);
        moveWithMarket(placed, 0, 10, 5, move);
        expect(move).toEqual({ size: 1, offsetX: 0, offsetZ: 0 });
    });

    it("keeps what stays where it is, and shows what is new only once the ground is clear", () => {
        const move = createSquashMove();
        const game = grownGame(MAP_TRANSITION.clearStart + 0.2);
        const spot = { x: 3, z: 4 };
        moveWithMap(game, 0, () => spot, move);
        expect(move).toEqual({ size: 1, offsetX: 0, offsetZ: 0 });
        const newAt2 = (level: MapLevel) => (level === 2 ? spot : null);
        moveWithMap(game, 0, newAt2, move);
        expect(move.size).toBe(0);
        advanceSeconds(game, MAP_TRANSITION_SECONDS);
        moveWithMap(game, 0, newAt2, move);
        expect(move.size).toBe(1);
    });

    it("hides what stays in place with the rest for a moment, without moving it", () => {
        const move = createSquashMove();
        const game = grownGame(MAP_TRANSITION.placeStart - 0.02);
        moveInPlace(game, 0, 0, 10, move);
        expect(move).toEqual({ size: 0, offsetX: 0, offsetZ: 0 });
        advanceSeconds(game, MAP_TRANSITION_SECONDS);
        moveInPlace(game, 0, 0, 10, move);
        expect(move.size).toBe(1);
    });

    it("stands still on a map loaded already big", () => {
        const game = createGame();
        game.store.setState({ terrain: { level: 2 } });
        const move = createSquashMove();
        moveWithMarket(game, 0, 10, 5, move);
        expect(move).toEqual({ size: 1, offsetX: 0, offsetZ: 0 });
    });
});
