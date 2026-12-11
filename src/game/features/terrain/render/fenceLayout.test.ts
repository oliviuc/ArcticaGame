import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { distanceFromMapEdge } from "../terrain";
import { FENCE, FENCE_LAYOUT } from "./fenceLayout";

describe("fence layout", () => {
    const { gate, area } = MAP;

    it("stands outside the walkable area, clear of the player", () => {
        const clearance = BALANCE.player.radius + FENCE.post.radius;
        for (const { x, z } of [...FENCE_LAYOUT.stakes, ...FENCE_LAYOUT.posts]) {
            expect(distanceFromMapEdge(x, z)).toBeGreaterThan(clearance);
        }
    });

    it("follows the curve without gaps", () => {
        const pieces = [...FENCE_LAYOUT.stakes, ...FENCE_LAYOUT.posts];
        for (const stake of FENCE_LAYOUT.stakes) {
            const nearest = Math.min(
                ...pieces
                    .filter((other) => other !== stake)
                    .map((other) => Math.hypot(other.x - stake.x, other.z - stake.z)),
            );
            expect(nearest).toBeLessThan(FENCE.stake.spacing * 1.2);
        }
    });

    it("leaves the gate open, between its two posts", () => {
        const inGate = (x: number, z: number) =>
            z > area.center.z && Math.abs(x - gate.x) < gate.halfWidth;
        expect(FENCE_LAYOUT.stakes.filter((s) => inGate(s.x, s.z))).toHaveLength(0);
        const { west, east } = FENCE_LAYOUT.gate;
        expect(west.x).toBeCloseTo(gate.x - gate.halfWidth);
        expect(east.x).toBeCloseTo(gate.x + gate.halfWidth);
        const gatePosts = FENCE_LAYOUT.posts.filter((p) => p.radius === FENCE.gatePost.radius);
        expect(gatePosts).toEqual([west, east]);
    });
});
