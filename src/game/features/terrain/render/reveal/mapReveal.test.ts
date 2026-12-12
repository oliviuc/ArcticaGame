import { ShaderLib } from "three";
import { describe, expect, it } from "vitest";
import { MAP_LEVEL_IDS } from "@/game/content/mapLevels";
import { MAP_SHAPES } from "@/game/features/terrain/mapShapes";
import {
    advanceReveal,
    createRevealClock,
    REVEAL,
    REVEAL_IDLE,
    revealArrival,
    revealOrigin,
    revealReach,
    revealScale,
    revealSeconds,
    startReveal,
} from "./mapReveal";
import { patchRevealShader, REVEAL_ANCHORS } from "./revealMaterial";
import { WALL_ROCKS } from "@/game/features/terrain/render/sceneryLayout";

const count = (text: string, part: string) => text.split(part).length - 1;

describe("map reveal", () => {
    it("springs a piece up once the wave reaches it, and sinks the old ones just ahead", () => {
        const at = revealArrival(20);
        expect(revealScale("pop", at - 0.01, 20)).toBe(0);
        expect(revealScale("rise", at + REVEAL.pop, 20)).toBe(1);
        expect(revealScale("pop", at + REVEAL.pop * 0.4, 20)).toBeGreaterThan(1);
        expect(revealScale("sink", at - REVEAL.sinkLead, 20)).toBe(1);
        expect(revealScale("sink", at - REVEAL.sinkLead + REVEAL.sink, 20)).toBe(0);
        // Nearer pieces go first.
        expect(revealArrival(5)).toBeLessThan(at);
    });

    it("lasts until the furthest tree and rock of every level has settled", () => {
        for (const level of MAP_LEVEL_IDS) {
            const origin = revealOrigin(level);
            const pieces = [...MAP_SHAPES[level].trees, ...WALL_ROCKS[level]];
            const furthest = Math.max(
                ...pieces.map((p) => Math.hypot(p.x - origin.x, p.z - origin.z)),
            );
            expect(furthest).toBeLessThanOrEqual(revealReach(level));
            const end = revealSeconds(revealReach(level));
            expect(revealScale("pop", end, furthest)).toBe(1);
        }
    });

    it("runs its clock from the new house and stops it at the end", () => {
        const clock = createRevealClock();
        expect(clock.elapsed).toBe(REVEAL_IDLE);
        startReveal(clock, 2);
        expect(clock).toEqual({ elapsed: 0, originX: 1.2, originZ: -5.4 });
        expect(advanceReveal(clock, 1, 2)).toBe(true);
        expect(advanceReveal(clock, 1.5, 2)).toBe(false);
        expect(clock.elapsed).toBe(REVEAL_IDLE);
    });

    it("finds its anchors in three's vertex shaders and patches the growth in after them", () => {
        for (const lib of [ShaderLib.standard, ShaderLib.basic]) {
            expect(count(lib.vertexShader, REVEAL_ANCHORS.declarations)).toBe(1);
            expect(count(lib.vertexShader, REVEAL_ANCHORS.grow)).toBe(1);
            const shader = { uniforms: {}, vertexShader: lib.vertexShader };
            patchRevealShader(shader, true);
            const grow = shader.vertexShader.indexOf("float arrival");
            expect(grow).toBeGreaterThan(shader.vertexShader.indexOf(REVEAL_ANCHORS.grow));
            expect(shader.uniforms).toHaveProperty("revealSink", { value: 1 });
            expect(shader.uniforms).toHaveProperty("revealElapsed");
        }
    });
});
