import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { MAP_LEVEL_IDS } from "@/game/content/mapLevels";
import { MAP_SHAPES } from "@/game/features/terrain/mapShapes";
import { distanceFromSettlement } from "@/game/features/terrain/terrain";
import { FENCE, FENCE_LAYOUTS } from "./fenceLayout";

describe.each(MAP_LEVEL_IDS)("fence layout at level %i", (level) => {
    const layout = FENCE_LAYOUTS[level];
    const { gates } = MAP_SHAPES[level];
    const half = MAP.gate.halfWidth;

    it("stands outside the settlement, clear of the player", () => {
        const clearance = BALANCE.player.radius + FENCE.post.radius;
        for (const { x, z } of [...layout.stakes, ...layout.posts]) {
            expect(distanceFromSettlement(level, x, z)).toBeGreaterThan(clearance);
        }
    });

    it("follows the curve without gaps", () => {
        const pieces = [...layout.stakes, ...layout.posts];
        for (const stake of layout.stakes) {
            const nearest = Math.min(
                ...pieces
                    .filter((other) => other !== stake)
                    .map((other) => Math.hypot(other.x - stake.x, other.z - stake.z)),
            );
            expect(nearest).toBeLessThan(FENCE.stake.spacing * 1.2);
        }
    });

    it("leaves each gate open, between its two posts", () => {
        expect(layout.gates).toHaveLength(gates.length);
        const gatePosts = layout.posts.filter((p) => p.radius === FENCE.gatePost.radius);
        expect(gatePosts).toHaveLength(2 * gates.length);
        for (const gate of gates) {
            const near = (p: { x: number; z: number }) => Math.hypot(p.x - gate.x, p.z - gate.z);
            expect(layout.stakes.filter((stake) => near(stake) < half)).toHaveLength(0);
            // Its posts are halfWidth either side, in the gate's direction (out is to the right).
            const posts = layout.gates.find((g) => near(g.from) < half + 0.1);
            expect(posts).toBeDefined();
            if (!posts) continue;
            const along = (p: { x: number; z: number }) =>
                (p.x - gate.x) * gate.alongX + (p.z - gate.z) * gate.alongZ;
            expect(along(posts.from)).toBeCloseTo(-half, 1);
            expect(along(posts.to)).toBeCloseTo(half, 1);
            expect(gatePosts).toContain(posts.from);
            expect(gatePosts).toContain(posts.to);
        }
    });
});
