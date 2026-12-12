import { ShaderLib } from "three";
import { describe, expect, it } from "vitest";
import { patchRevealFadeShader, patchRevealShader, REVEAL_ANCHORS } from "./revealMaterial";

const count = (text: string, part: string) => text.split(part).length - 1;

describe("reveal materials", () => {
    it("find their anchors in three's shaders and patch the motion in after them", () => {
        for (const lib of [ShaderLib.standard, ShaderLib.basic]) {
            expect(count(lib.vertexShader, REVEAL_ANCHORS.declarations)).toBe(1);
            expect(count(lib.vertexShader, REVEAL_ANCHORS.grow)).toBe(1);
            expect(count(lib.fragmentShader, REVEAL_ANCHORS.declarations)).toBe(1);
            expect(count(lib.fragmentShader, REVEAL_ANCHORS.fade)).toBe(1);

            const grow = { ...lib, uniforms: {} };
            patchRevealShader(grow, true);
            const size = grow.vertexShader.indexOf("float size");
            expect(size).toBeGreaterThan(grow.vertexShader.indexOf(REVEAL_ANCHORS.grow));
            expect(grow.uniforms).toHaveProperty("revealLeaving", { value: 1 });
            expect(grow.uniforms).toHaveProperty("revealElapsed");

            const fade = { ...lib, uniforms: {} };
            patchRevealFadeShader(fade, false);
            const alpha = fade.fragmentShader.indexOf("diffuseColor.a *=");
            expect(alpha).toBeGreaterThan(fade.fragmentShader.indexOf(REVEAL_ANCHORS.fade));
            expect(fade.vertexShader).toContain("vRevealAt =");
            expect(fade.uniforms).toHaveProperty("revealLeaving", { value: 0 });
        }
    });
});
