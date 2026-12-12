import { ShaderLib } from "three";
import { describe, expect, it } from "vitest";
import { patchWaterShader, WATER_ANCHORS } from "./pondWater";

const count = (text: string, part: string) => text.split(part).length - 1;

describe("pond water", () => {
    it("finds its anchors in three's standard shaders and patches the streaks and shore waves in after them", () => {
        const lib = ShaderLib.standard;
        expect(count(lib.vertexShader, WATER_ANCHORS.vertexDeclarations)).toBe(1);
        expect(count(lib.vertexShader, WATER_ANCHORS.vertexPosition)).toBe(1);
        expect(count(lib.fragmentShader, WATER_ANCHORS.fragmentDeclarations)).toBe(1);
        expect(count(lib.fragmentShader, WATER_ANCHORS.fragmentColor)).toBe(1);
        const shader = {
            uniforms: {},
            vertexShader: lib.vertexShader,
            fragmentShader: lib.fragmentShader,
        };
        patchWaterShader(shader);
        expect(shader.vertexShader.indexOf("vWaterAt = transformed.xz")).toBeGreaterThan(
            shader.vertexShader.indexOf(WATER_ANCHORS.vertexPosition),
        );
        expect(shader.fragmentShader.indexOf("float streak")).toBeGreaterThan(
            shader.fragmentShader.indexOf(WATER_ANCHORS.fragmentColor),
        );
        expect(shader.uniforms).toHaveProperty("waterTime");
    });
});
