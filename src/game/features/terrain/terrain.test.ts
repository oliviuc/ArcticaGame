import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { GATHER_SPOT_IDS, GATHER_SPOTS } from "@/game/content/gatherSpots";
import { MAP } from "@/game/content/map";
import { setMoveIntent } from "@/game/features/player";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, placePlayer } from "@/game/root/simulate";
import { distanceFromMapEdge, distanceFromPond } from ".";

describe("pond", () => {
    it("stops the player at the shore instead of walking onto the water", () => {
        const game = createGame();
        const dock = GATHER_SPOTS.dock_2;
        placePlayer(game, dock.position);
        // Walk straight at the ice hole for a while.
        setMoveIntent(game, dock.source.x - dock.position.x, dock.source.z - dock.position.z);
        advanceSeconds(game, 3);
        const { x, z } = game.world.player;
        expect(distanceFromPond(x, z)).toBeGreaterThanOrEqual(BALANCE.player.radius - 1e-6);
        // ...still close enough to keep fishing.
        expect(Math.hypot(x - dock.position.x, z - dock.position.z)).toBeLessThan(dock.radius);
    });

    it("lets every dock be reached on foot", () => {
        for (const spot of GATHER_SPOT_IDS) {
            const { position, source } = GATHER_SPOTS[spot];
            expect(distanceFromPond(position.x, position.z)).toBeGreaterThan(BALANCE.player.radius);
            expect(distanceFromPond(source.x, source.z)).toBeLessThan(-1); // hole in open water
        }
    });
});

describe("map edge", () => {
    it("keeps the player inside the rounded corners, sliding along the edge", () => {
        const game = createGame();
        placePlayer(game, { x: 10, z: -4 });
        // Walk into the north-east corner, which the rounded edge cuts off.
        setMoveIntent(game, 1, -1);
        advanceSeconds(game, 6);
        const { x, z } = game.world.player;
        expect(distanceFromMapEdge(x, z)).toBeLessThanOrEqual(-BALANCE.player.radius + 1e-6);
        // Well short of the bounding box's corner, which lies outside the fence.
        const { bounds } = MAP;
        expect(Math.hypot(bounds.maxX - x, bounds.minZ - z)).toBeGreaterThan(3);
    });
});
